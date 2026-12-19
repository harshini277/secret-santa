"""Tests verifying MatchingRepository compatibility with the shared single-table DynamoDB schema."""

from __future__ import annotations

import copy
import json
import unittest
from typing import Any, Dict, List, Mapping

from backend.functions.matching.handlers import generate_handler, get_my_assignment_handler
from backend.functions.matching.models import DrawStatus
from backend.functions.matching.repository import ClientError, MatchingRepository


class FakeSharedSingleTable:
    """In-memory single-table DynamoDB double matching contracts/dynamodb-schema.md."""

    def __init__(self, table_name: str = "SecretSantaSortedTable") -> None:
        self.table_name = table_name
        self.items: Dict[tuple[str, str], Dict[str, Any]] = {}

    def seed(self, item: Mapping[str, Any]) -> None:
        self.items[(str(item["PK"]), str(item["SK"]))] = copy.deepcopy(dict(item))

    def get_item(self, Key: Mapping[str, Any], ConsistentRead: bool = False) -> Dict[str, Any]:
        del ConsistentRead
        item = self.items.get((str(Key["PK"]), str(Key["SK"])))
        return {"Item": copy.deepcopy(item)} if item is not None else {}

    def query(self, **kwargs: Any) -> Dict[str, Any]:
        expr = kwargs.get("KeyConditionExpression")
        pk = next(iter(expr.values())) if isinstance(expr, dict) else expr._values[1]
        matched = [
            copy.deepcopy(v)
            for (item_pk, _), v in self.items.items()
            if item_pk == pk
        ]
        return {"Items": matched}

    def put_item(self, Item: Mapping[str, Any], **kwargs: Any) -> Dict[str, Any]:
        key = (str(Item["PK"]), str(Item["SK"]))
        if "attribute_not_exists(SK)" in kwargs.get("ConditionExpression", "") and key in self.items:
            raise ClientError(
                {"Error": {"Code": "ConditionalCheckFailedException", "Message": "Exists"}},
                "PutItem",
            )
        self.items[key] = copy.deepcopy(dict(Item))
        return {}

    def update_item(self, Key: Mapping[str, Any], **kwargs: Any) -> Dict[str, Any]:
        key = (str(Key["PK"]), str(Key["SK"]))
        vals = kwargs.get("ExpressionAttributeValues", {})
        existing = self.items.get(key)
        if "#st = :in_progress" in kwargs.get("ConditionExpression", ""):
            if not existing or existing.get("status") != vals.get(":in_progress"):
                raise ClientError(
                    {"Error": {"Code": "ConditionalCheckFailedException", "Message": "Bad status"}},
                    "UpdateItem",
                )
        updated = copy.deepcopy(existing or dict(Key))
        if ":drawn" in vals:
            updated["status"] = vals[":drawn"]
            updated["drawn_at"] = vals[":dt"]
            updated["drawn_by"] = vals[":by"]
            updated["participant_count"] = vals[":cnt"]
            updated["drawId"] = vals[":draw_id"]
        if ":target_status" in vals:
            updated["status"] = vals[":target_status"]
            updated["drawId"] = vals[":draw_id"]
            updated["version"] = vals[":new_ver"]
            updated["updatedAt"] = vals[":updated_at"]
        self.items[key] = updated
        return {}

    def delete_item(self, Key: Mapping[str, Any], **kwargs: Any) -> Dict[str, Any]:
        del kwargs
        self.items.pop((str(Key["PK"]), str(Key["SK"])), None)
        return {}

    @staticmethod
    def _decode(raw: Mapping[str, Mapping[str, Any]]) -> Dict[str, Any]:
        out: Dict[str, Any] = {}
        for k, av in raw.items():
            if "S" in av:
                out[k] = av["S"]
            elif "N" in av:
                out[k] = int(av["N"])
        return out

    def transact_write_items(self, TransactItems: List[Mapping[str, Any]]) -> Dict[str, Any]:
        staged = copy.deepcopy(self.items)
        for entry in TransactItems:
            if "Put" in entry:
                item = self._decode(entry["Put"]["Item"])
                key = (item["PK"], item["SK"])
                if key in staged:
                    raise ClientError(
                        {"Error": {"Code": "TransactionCanceledException", "Message": "Exists"}},
                        "TransactWriteItems",
                    )
                staged[key] = item
            elif "Update" in entry:
                upd = entry["Update"]
                key_dict = self._decode(upd["Key"])
                key = (key_dict["PK"], key_dict["SK"])
                vals = self._decode(upd.get("ExpressionAttributeValues", {}))
                current = staged.get(key)
                if current is None:
                    raise ClientError(
                        {"Error": {"Code": "TransactionCanceledException", "Message": "Missing"}},
                        "TransactWriteItems",
                    )
                if ":expected_ver" in vals and current.get("version") != vals[":expected_ver"]:
                    raise ClientError(
                        {"Error": {"Code": "TransactionCanceledException", "Message": "Version mismatch"}},
                        "TransactWriteItems",
                    )
                if ":drawn" in vals:
                    current["status"] = vals[":drawn"]
                    current["drawn_at"] = vals[":dt"]
                    current["drawn_by"] = vals[":by"]
                    current["participant_count"] = vals[":cnt"]
                    current["drawId"] = vals[":draw_id"]
                    current["entityType"] = vals[":etype"]
                elif ":target_status" in vals:
                    current["status"] = vals[":target_status"]
                    current["drawId"] = vals[":draw_id"]
                    current["version"] = vals[":new_ver"]
                    current["updatedAt"] = vals[":updated_at"]
                staged[key] = current
        self.items = staged
        return {}


class SingleTableCompatibilityTests(unittest.TestCase):
    def _jwt(self, sub: str, method: str = "GET") -> dict[str, Any]:
        return {
            "pathParameters": {"eventId": "evt-shared"},
            "requestContext": {
                "http": {"method": method},
                "authorizer": {"jwt": {"claims": {"sub": sub}}},
            },
        }

    def test_single_table_writes_forward_reverse_index_draw_meta_and_event_version(self) -> None:
        table = FakeSharedSingleTable()
        table.seed(
            {
                "PK": "EVENT#evt-shared",
                "SK": "METADATA",
                "entityType": "EVENT",
                "eventId": "evt-shared",
                "organizerId": "u1",
                "status": "OPEN",
                "version": 1,
                "drawId": None,
            }
        )
        for uid, name in [("u1", "Alice"), ("u2", "Bob"), ("u3", "Carol"), ("u4", "Dave")]:
            table.seed(
                {
                    "PK": "EVENT#evt-shared",
                    "SK": f"PARTICIPANT#{uid}",
                    "entityType": "PARTICIPANT",
                    "eventId": "evt-shared",
                    "userId": uid,
                    "displayName": name,
                    "role": "ORGANIZER" if uid == "u1" else "PARTICIPANT",
                    "status": "ACTIVE",
                }
            )
        table.seed(
            {
                "PK": "EVENT#evt-shared",
                "SK": "EXCLUSION#u1#u2",
                "entityType": "EXCLUSION",
                "eventId": "evt-shared",
                "giverId": "u1",
                "blockedRecipientId": "u2",
            }
        )

        repo = MatchingRepository(
            single_table=table,
            table_name="SecretSantaSortedTable",
            dynamodb_client=table,
        )

        gen_resp = generate_handler(self._jwt("u1", "POST"), repository=repo)
        self.assertEqual(gen_resp["statusCode"], 201)

        meta = table.items[("EVENT#evt-shared", "METADATA")]
        self.assertEqual(meta["status"], "MATCHED")
        self.assertEqual(meta["version"], 2)
        self.assertIsNotNone(meta["drawId"])

        draw_meta = table.items[("EVENT#evt-shared", "DRAW_META")]
        self.assertEqual(draw_meta["status"], DrawStatus.DRAWN.value)
        self.assertEqual(draw_meta["entityType"], "DRAW_META")

        for uid in ("u1", "u2", "u3", "u4"):
            fwd = table.items[("EVENT#evt-shared", f"ASSIGNMENT#{uid}")]
            self.assertEqual(fwd["entityType"], "ASSIGNMENT")
            self.assertEqual(fwd["status"], "ACTIVE")
            rev = table.items[("EVENT#evt-shared", f"RECIPIENT_INDEX#{fwd['recipientId']}")]
            self.assertEqual(rev["entityType"], "RECIPIENT_INDEX")
            self.assertEqual(rev["giverId"], uid)

        u1_assignment = json.loads(get_my_assignment_handler(self._jwt("u1", "GET"), repository=repo)["body"])
        self.assertNotEqual(u1_assignment["assignment"]["recipientId"], "u2")
        self.assertNotEqual(u1_assignment["assignment"]["recipientId"], "u1")

    def test_single_table_over_48_participants_uses_fallback_with_reverse_indexes(self) -> None:
        table = FakeSharedSingleTable()
        table.seed(
            {
                "PK": "EVENT#evt-shared",
                "SK": "METADATA",
                "entityType": "EVENT",
                "eventId": "evt-shared",
                "organizerId": "u0",
                "status": "OPEN",
                "version": 1,
            }
        )
        for i in range(52):
            table.seed(
                {
                    "PK": "EVENT#evt-shared",
                    "SK": f"PARTICIPANT#u{i}",
                    "entityType": "PARTICIPANT",
                    "eventId": "evt-shared",
                    "userId": f"u{i}",
                    "displayName": f"User {i}",
                    "status": "ACTIVE",
                }
            )

        repo = MatchingRepository(
            single_table=table,
            table_name="SecretSantaSortedTable",
            dynamodb_client=table,
        )
        gen_resp = generate_handler(self._jwt("u0", "POST"), repository=repo)
        self.assertEqual(gen_resp["statusCode"], 201)
        for i in range(52):
            self.assertIn(("EVENT#evt-shared", f"ASSIGNMENT#u{i}"), table.items)
            self.assertIn(("EVENT#evt-shared", f"RECIPIENT_INDEX#u{i}"), table.items)


if __name__ == "__main__":
    unittest.main()
