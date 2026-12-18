"""DynamoDB repository for the wishlist module.

Conforms strictly to contracts/dynamodb-schema.md:
- PK = EVENT#{eventId}
- SK = METADATA | PARTICIPANT#{userId} | WISHLIST#{userId} | ASSIGNMENT#{giverId}
"""

from __future__ import annotations

import os
from typing import Any, Optional

from botocore.exceptions import ClientError

try:
    from .errors import ConflictError, NotFoundError
except ImportError:  # pragma: no cover
    from errors import ConflictError, NotFoundError


def _is_conditional_check_failed(exc: ClientError) -> bool:
    code = exc.response.get("Error", {}).get("Code", "")
    return code == "ConditionalCheckFailedException"


def _event_pk(event_id: str) -> str:
    return f"EVENT#{event_id}"


class WishlistRepository:
    """Encapsulates all DynamoDB reads and conditional writes for wishlists."""

    def __init__(self, table: Any) -> None:
        self._table = table

    @classmethod
    def from_env(cls) -> "WishlistRepository":
        import boto3  # Imported lazily so unit tests run without AWS credentials.

        table_name = os.environ.get("TABLE_NAME", "").strip()
        if not table_name:
            raise RuntimeError("TABLE_NAME environment variable must be set.")
        dynamodb = boto3.resource("dynamodb")
        return cls(dynamodb.Table(table_name))

    def get_event(self, event_id: str) -> Optional[dict[str, Any]]:
        resp = self._table.get_item(
            Key={"PK": _event_pk(event_id), "SK": "METADATA"},
            ConsistentRead=True,
        )
        return resp.get("Item")

    def get_participant(self, event_id: str, user_id: str) -> Optional[dict[str, Any]]:
        resp = self._table.get_item(
            Key={"PK": _event_pk(event_id), "SK": f"PARTICIPANT#{user_id}"},
            ConsistentRead=True,
        )
        return resp.get("Item")

    def get_wishlist(self, event_id: str, user_id: str) -> Optional[dict[str, Any]]:
        resp = self._table.get_item(
            Key={"PK": _event_pk(event_id), "SK": f"WISHLIST#{user_id}"},
            ConsistentRead=True,
        )
        return resp.get("Item")

    def get_assignment_for_giver(self, event_id: str, giver_id: str) -> Optional[dict[str, Any]]:
        resp = self._table.get_item(
            Key={"PK": _event_pk(event_id), "SK": f"ASSIGNMENT#{giver_id}"},
            ConsistentRead=True,
        )
        return resp.get("Item")

    def create_wishlist(self, item: dict[str, Any]) -> dict[str, Any]:
        record = {
            "PK": _event_pk(item["eventId"]),
            "SK": f"WISHLIST#{item['userId']}",
            "entityType": "WISHLIST",
            **item,
        }
        try:
            self._table.put_item(
                Item=record,
                ConditionExpression="attribute_not_exists(PK) AND attribute_not_exists(SK)",
            )
        except ClientError as exc:
            if _is_conditional_check_failed(exc):
                raise ConflictError("A wishlist already exists for this event. Use PUT to update it.") from exc
            raise
        return record

    def update_wishlist(
        self,
        *,
        event_id: str,
        user_id: str,
        gift_preferences: list[str],
        hobbies: list[str],
        interests: list[str],
        notes: str,
        updated_at: str,
        expected_version: Optional[int] = None,
    ) -> dict[str, Any]:
        condition_expr = "attribute_exists(PK) AND attribute_exists(SK)"
        expr_values: dict[str, Any] = {
            ":prefs": gift_preferences,
            ":hobbies": hobbies,
            ":interests": interests,
            ":notes": notes,
            ":updated_at": updated_at,
            ":inc": 1,
        }
        expr_names: dict[str, str] = {}

        if expected_version is not None:
            condition_expr += " AND #version = :expected_version"
            expr_names["#version"] = "version"
            expr_values[":expected_version"] = expected_version

        kwargs: dict[str, Any] = {
            "Key": {"PK": _event_pk(event_id), "SK": f"WISHLIST#{user_id}"},
            "UpdateExpression": (
                "SET giftPreferences = :prefs, "
                "hobbies = :hobbies, "
                "interests = :interests, "
                "notes = :notes, "
                "updatedAt = :updated_at, "
                "version = if_not_exists(version, :inc) + :inc"
            ),
            "ConditionExpression": condition_expr,
            "ExpressionAttributeValues": expr_values,
            "ReturnValues": "ALL_NEW",
        }
        if expr_names:
            kwargs["ExpressionAttributeNames"] = expr_names

        try:
            resp = self._table.update_item(**kwargs)
        except ClientError as exc:
            if _is_conditional_check_failed(exc):
                if expected_version is not None:
                    existing = self.get_wishlist(event_id, user_id)
                    if existing is None:
                        raise NotFoundError("Wishlist not found. Create one with POST first.") from exc
                    raise ConflictError(
                        "Wishlist was modified by another request. Please refresh and retry."
                    ) from exc
                raise NotFoundError("Wishlist not found. Create one with POST first.") from exc
            raise
        return resp["Attributes"]
