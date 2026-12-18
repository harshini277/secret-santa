"""In-memory DynamoDB double supporting atomic TransactWriteItems with rollback."""

from __future__ import annotations

import copy
import threading
from typing import Any

import pytest
from botocore.exceptions import ClientError


def _tx_canceled(reason: str = "ConditionalCheckFailed") -> ClientError:
    return ClientError(
        {
            "Error": {
                "Code": "TransactionCanceledException",
                "Message": f"Transaction cancelled: {reason}",
            },
            "CancellationReasons": [{"Code": reason}],
        },
        "TransactWriteItems",
    )


class FakeSingleTableDB:
    """Thread-safe fake DynamoDB backing both `resource.Table` and `client.transact_write_items`."""

    def __init__(self, table_name: str = "secret-santa-test") -> None:
        self.table_name = table_name
        self._lock = threading.Lock()
        self._items: dict[tuple[str, str], dict[str, Any]] = {}
        self.tx_hook: Any = None  # Optional callable invoked inside lock before commit

    def seed(self, item: dict[str, Any]) -> None:
        with self._lock:
            self._items[(item["PK"], item["SK"])] = copy.deepcopy(item)

    def get_raw(self, pk: str, sk: str) -> dict[str, Any] | None:
        with self._lock:
            item = self._items.get((pk, sk))
            return copy.deepcopy(item) if item is not None else None

    def list_prefix(self, pk: str, prefix: str) -> list[dict[str, Any]]:
        with self._lock:
            return [
                copy.deepcopy(v)
                for (item_pk, item_sk), v in self._items.items()
                if item_pk == pk and item_sk.startswith(prefix)
            ]

    def get_item(self, Key: dict[str, str], ConsistentRead: bool = False) -> dict[str, Any]:
        with self._lock:
            item = self._items.get((Key["PK"], Key["SK"]))
            return {"Item": copy.deepcopy(item)} if item is not None else {}

    def query(
        self,
        KeyConditionExpression: str,
        ExpressionAttributeValues: dict[str, Any],
        ConsistentRead: bool = False,
        ExclusiveStartKey: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        pk = ExpressionAttributeValues[":pk"]
        prefix = ExpressionAttributeValues[":prefix"]
        return {"Items": self.list_prefix(pk, prefix)}

    def transact_write_items(self, TransactItems: list[dict[str, Any]]) -> dict[str, Any]:
        if len(TransactItems) > 100:
            raise _tx_canceled("ValidationError: Too many items")

        with self._lock:
            if callable(self.tx_hook):
                hook = self.tx_hook
                self.tx_hook = None
                hook(self)

            # Stage onto a deep copy so any failure rolls back completely.
            staged = copy.deepcopy(self._items)

            for op in TransactItems:
                if "Update" in op:
                    req = op["Update"]
                    key = (req["Key"]["PK"], req["Key"]["SK"])
                    current = staged.get(key)
                    cond = req.get("ConditionExpression", "")
                    vals = req.get("ExpressionAttributeValues", {})

                    if current is None:
                        raise _tx_canceled()
                    if "#version = :expected_version" in cond and current.get("version") != vals[":expected_version"]:
                        raise _tx_canceled()
                    if "#status = :expected_status" in cond and current.get("status") != vals[":expected_status"]:
                        raise _tx_canceled()
                    if "#status = :active" in cond and current.get("status") != vals[":active"]:
                        raise _tx_canceled()

                    updated = copy.deepcopy(current)
                    if ":new_status" in vals:
                        updated["status"] = vals[":new_status"]
                        updated["version"] = vals[":new_version"]
                        updated["drawId"] = vals[":new_draw_id"]
                        updated["participantCount"] = vals[":new_count"]
                        updated["updatedAt"] = vals[":updated_at"]
                    elif ":withdrawn" in vals:
                        updated["status"] = vals[":withdrawn"]
                        updated["withdrawnAt"] = vals[":withdrawn_at"]
                        updated["withdrawReason"] = vals[":reason"]
                        updated["updatedAt"] = vals[":withdrawn_at"]
                    staged[key] = updated

                elif "Delete" in op:
                    req = op["Delete"]
                    key = (req["Key"]["PK"], req["Key"]["SK"])
                    staged.pop(key, None)

                elif "Put" in op:
                    req = op["Put"]
                    item = req["Item"]
                    staged[(item["PK"], item["SK"])] = copy.deepcopy(item)

            self._items = staged
        return {}


def seed_matched_event(
    db: FakeSingleTableDB,
    *,
    event_id: str,
    participants: list[str],
    assignments: dict[str, str],
    exclusions: dict[str, set[str]] | None = None,
    min_participants: int = 3,
    status: str = "MATCHED",
    version: int = 2,
    draw_id: str | None = "draw-1",
) -> None:
    db.seed(
        {
            "PK": f"EVENT#{event_id}",
            "SK": "METADATA",
            "entityType": "EVENT",
            "eventId": event_id,
            "name": "Holiday Exchange",
            "status": status,
            "version": version,
            "drawId": draw_id,
            "participantCount": len(participants),
            "minParticipants": min_participants,
        }
    )
    for uid in participants:
        db.seed(
            {
                "PK": f"EVENT#{event_id}",
                "SK": f"PARTICIPANT#{uid}",
                "entityType": "PARTICIPANT",
                "eventId": event_id,
                "userId": uid,
                "displayName": uid.capitalize(),
                "status": "ACTIVE",
            }
        )
    for giver, recipient in assignments.items():
        db.seed(
            {
                "PK": f"EVENT#{event_id}",
                "SK": f"ASSIGNMENT#{giver}",
                "entityType": "ASSIGNMENT",
                "eventId": event_id,
                "giverId": giver,
                "recipientId": recipient,
                "drawId": draw_id,
                "status": "ACTIVE",
            }
        )
        db.seed(
            {
                "PK": f"EVENT#{event_id}",
                "SK": f"RECIPIENT_INDEX#{recipient}",
                "entityType": "RECIPIENT_INDEX",
                "eventId": event_id,
                "recipientId": recipient,
                "giverId": giver,
                "drawId": draw_id,
            }
        )
    for giver, blocked_set in (exclusions or {}).items():
        for blocked in blocked_set:
            db.seed(
                {
                    "PK": f"EVENT#{event_id}",
                    "SK": f"EXCLUSION#{giver}#{blocked}",
                    "entityType": "EXCLUSION",
                    "eventId": event_id,
                    "giverId": giver,
                    "blockedRecipientId": blocked,
                }
            )


@pytest.fixture
def fake_db() -> FakeSingleTableDB:
    return FakeSingleTableDB()
