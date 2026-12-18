"""In-memory DynamoDB Table double for unit testing wishlist Lambda without AWS."""

from __future__ import annotations

import copy
from typing import Any

import pytest
from botocore.exceptions import ClientError


def _conditional_error(operation: str) -> ClientError:
    return ClientError(
        {
            "Error": {
                "Code": "ConditionalCheckFailedException",
                "Message": "The conditional request failed",
            }
        },
        operation,
    )


class FakeDynamoTable:
    """Thread-safe-enough single-table fake supporting conditional put/update."""

    def __init__(self) -> None:
        self._items: dict[tuple[str, str], dict[str, Any]] = {}

    def seed(self, item: dict[str, Any]) -> None:
        self._items[(item["PK"], item["SK"])] = copy.deepcopy(item)

    def get_raw(self, pk: str, sk: str) -> dict[str, Any] | None:
        item = self._items.get((pk, sk))
        return copy.deepcopy(item) if item is not None else None

    def get_item(self, Key: dict[str, str], ConsistentRead: bool = False) -> dict[str, Any]:
        item = self._items.get((Key["PK"], Key["SK"]))
        if item is None:
            return {}
        return {"Item": copy.deepcopy(item)}

    def put_item(
        self,
        Item: dict[str, Any],
        ConditionExpression: str | None = None,
    ) -> dict[str, Any]:
        key = (Item["PK"], Item["SK"])
        if ConditionExpression == "attribute_not_exists(PK) AND attribute_not_exists(SK)":
            if key in self._items:
                raise _conditional_error("PutItem")
        self._items[key] = copy.deepcopy(Item)
        return {}

    def update_item(
        self,
        Key: dict[str, str],
        UpdateExpression: str,
        ConditionExpression: str | None = None,
        ExpressionAttributeValues: dict[str, Any] | None = None,
        ExpressionAttributeNames: dict[str, str] | None = None,
        ReturnValues: str = "NONE",
    ) -> dict[str, Any]:
        key = (Key["PK"], Key["SK"])
        values = ExpressionAttributeValues or {}
        if ConditionExpression and "attribute_exists(PK) AND attribute_exists(SK)" in ConditionExpression:
            if key not in self._items:
                raise _conditional_error("UpdateItem")
        existing = self._items.get(key)
        if ConditionExpression and "#version = :expected_version" in ConditionExpression:
            if existing is None or existing.get("version") != values.get(":expected_version"):
                raise _conditional_error("UpdateItem")

        assert existing is not None
        updated = copy.deepcopy(existing)
        updated["giftPreferences"] = copy.deepcopy(values[":prefs"])
        updated["hobbies"] = copy.deepcopy(values[":hobbies"])
        updated["interests"] = copy.deepcopy(values[":interests"])
        updated["notes"] = values[":notes"]
        updated["updatedAt"] = values[":updated_at"]
        updated["version"] = int(updated.get("version", 0)) + int(values[":inc"])
        self._items[key] = updated
        if ReturnValues == "ALL_NEW":
            return {"Attributes": copy.deepcopy(updated)}
        return {}


@pytest.fixture
def fake_table() -> FakeDynamoTable:
    table = FakeDynamoTable()
    table.seed(
        {
            "PK": "EVENT#evt-1",
            "SK": "METADATA",
            "entityType": "EVENT",
            "eventId": "evt-1",
            "name": "Winter Office Swap",
            "status": "OPEN",
            "version": 1,
            "drawId": None,
            "participantCount": 3,
            "minParticipants": 3,
        }
    )
    for uid, name in [("alice", "Alice"), ("bob", "Bob"), ("carol", "Carol")]:
        table.seed(
            {
                "PK": "EVENT#evt-1",
                "SK": f"PARTICIPANT#{uid}",
                "entityType": "PARTICIPANT",
                "eventId": "evt-1",
                "userId": uid,
                "displayName": name,
                "status": "ACTIVE",
            }
        )
    return table
