"""DynamoDB repository for atomic dropout handling via TransactWriteItems."""

from __future__ import annotations

import os
from typing import Any, Optional

from botocore.exceptions import ClientError

try:
    from .errors import ConflictError
except ImportError:  # pragma: no cover
    from errors import ConflictError

MAX_TRANSACTION_ITEMS = 100


def _event_pk(event_id: str) -> str:
    return f"EVENT#{event_id}"


def _is_transaction_canceled(exc: ClientError) -> bool:
    code = exc.response.get("Error", {}).get("Code", "")
    return code in ("TransactionCanceledException", "ConditionalCheckFailedException")


class DropoutRepository:
    """Strongly consistent reads and single-transaction atomic commits."""

    def __init__(self, client: Any, table_name: str, table: Any) -> None:
        self._client = client
        self._table_name = table_name
        self._table = table

    @classmethod
    def from_env(cls) -> "DropoutRepository":
        import boto3  # Imported lazily so tests run without AWS credentials.

        table_name = os.environ.get("TABLE_NAME", "").strip()
        if not table_name:
            raise RuntimeError("TABLE_NAME environment variable must be set.")
        dynamodb = boto3.resource("dynamodb")
        client = boto3.client("dynamodb")
        return cls(client=client, table_name=table_name, table=dynamodb.Table(table_name))

    def _query_by_sk_prefix(self, event_id: str, prefix: str) -> list[dict[str, Any]]:
        items: list[dict[str, Any]] = []
        last_key: Optional[dict[str, Any]] = None
        while True:
            kwargs: dict[str, Any] = {
                "KeyConditionExpression": "PK = :pk AND begins_with(SK, :prefix)",
                "ExpressionAttributeValues": {
                    ":pk": _event_pk(event_id),
                    ":prefix": prefix,
                },
                "ConsistentRead": True,
            }
            if last_key:
                kwargs["ExclusiveStartKey"] = last_key
            resp = self._table.query(**kwargs)
            items.extend(resp.get("Items", []))
            last_key = resp.get("LastEvaluatedKey")
            if not last_key:
                break
        return items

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

    def list_active_participants(self, event_id: str) -> list[dict[str, Any]]:
        participants = self._query_by_sk_prefix(event_id, "PARTICIPANT#")
        return [p for p in participants if p.get("status") == "ACTIVE"]

    def list_exclusions(self, event_id: str) -> dict[str, set[str]]:
        items = self._query_by_sk_prefix(event_id, "EXCLUSION#")
        exclusions: dict[str, set[str]] = {}
        for item in items:
            giver = item.get("giverId")
            blocked = item.get("blockedRecipientId")
            if isinstance(giver, str) and isinstance(blocked, str):
                exclusions.setdefault(giver, set()).add(blocked)
        return exclusions

    def list_assignments(self, event_id: str) -> dict[str, str]:
        items = self._query_by_sk_prefix(event_id, "ASSIGNMENT#")
        return {
            str(item["giverId"]): str(item["recipientId"])
            for item in items
            if item.get("status") == "ACTIVE"
        }

    def list_recipient_indexes(self, event_id: str) -> dict[str, str]:
        items = self._query_by_sk_prefix(event_id, "RECIPIENT_INDEX#")
        return {
            str(item["recipientId"]): str(item["giverId"])
            for item in items
            if item.get("recipientId") and item.get("giverId")
        }

    def commit_withdrawal_transaction(
        self,
        *,
        event_id: str,
        user_id: str,
        expected_version: int,
        expected_status: str,
        new_event_status: str,
        new_draw_id: Optional[str],
        new_participant_count: int,
        withdrawn_at: str,
        withdraw_reason: Optional[str],
        assignment_puts: dict[str, str],
        recipient_index_puts: dict[str, str],
        assignment_deletes: list[str],
        recipient_index_deletes: list[str],
        notifications: list[dict[str, Any]],
    ) -> None:
        transact_items: list[dict[str, Any]] = [
            # 1. Optimistic lock on Event metadata prevents concurrent draw / withdraw races.
            {
                "Update": {
                    "TableName": self._table_name,
                    "Key": {"PK": _event_pk(event_id), "SK": "METADATA"},
                    "UpdateExpression": (
                        "SET #status = :new_status, "
                        "#version = :new_version, "
                        "drawId = :new_draw_id, "
                        "participantCount = :new_count, "
                        "updatedAt = :updated_at"
                    ),
                    "ConditionExpression": "#version = :expected_version AND #status = :expected_status",
                    "ExpressionAttributeNames": {
                        "#status": "status",
                        "#version": "version",
                    },
                    "ExpressionAttributeValues": {
                        ":new_status": new_event_status,
                        ":new_version": expected_version + 1,
                        ":new_draw_id": new_draw_id,
                        ":new_count": new_participant_count,
                        ":updated_at": withdrawn_at,
                        ":expected_version": expected_version,
                        ":expected_status": expected_status,
                    },
                }
            },
            # 2. Mark withdrawing participant WITHDRAWN only if currently ACTIVE.
            {
                "Update": {
                    "TableName": self._table_name,
                    "Key": {"PK": _event_pk(event_id), "SK": f"PARTICIPANT#{user_id}"},
                    "UpdateExpression": (
                        "SET #status = :withdrawn, "
                        "withdrawnAt = :withdrawn_at, "
                        "withdrawReason = :reason, "
                        "updatedAt = :withdrawn_at"
                    ),
                    "ConditionExpression": "#status = :active",
                    "ExpressionAttributeNames": {"#status": "status"},
                    "ExpressionAttributeValues": {
                        ":withdrawn": "WITHDRAWN",
                        ":active": "ACTIVE",
                        ":withdrawn_at": withdrawn_at,
                        ":reason": withdraw_reason,
                    },
                }
            },
        ]

        for giver_id in assignment_deletes:
            transact_items.append(
                {
                    "Delete": {
                        "TableName": self._table_name,
                        "Key": {"PK": _event_pk(event_id), "SK": f"ASSIGNMENT#{giver_id}"},
                    }
                }
            )

        for recipient_id in recipient_index_deletes:
            transact_items.append(
                {
                    "Delete": {
                        "TableName": self._table_name,
                        "Key": {"PK": _event_pk(event_id), "SK": f"RECIPIENT_INDEX#{recipient_id}"},
                    }
                }
            )

        for giver_id, recipient_id in assignment_puts.items():
            transact_items.append(
                {
                    "Put": {
                        "TableName": self._table_name,
                        "Item": {
                            "PK": _event_pk(event_id),
                            "SK": f"ASSIGNMENT#{giver_id}",
                            "entityType": "ASSIGNMENT",
                            "eventId": event_id,
                            "giverId": giver_id,
                            "recipientId": recipient_id,
                            "drawId": new_draw_id,
                            "status": "ACTIVE",
                            "assignedAt": withdrawn_at,
                            "updatedAt": withdrawn_at,
                        },
                    }
                }
            )

        for recipient_id, giver_id in recipient_index_puts.items():
            transact_items.append(
                {
                    "Put": {
                        "TableName": self._table_name,
                        "Item": {
                            "PK": _event_pk(event_id),
                            "SK": f"RECIPIENT_INDEX#{recipient_id}",
                            "entityType": "RECIPIENT_INDEX",
                            "eventId": event_id,
                            "recipientId": recipient_id,
                            "giverId": giver_id,
                            "drawId": new_draw_id,
                            "updatedAt": withdrawn_at,
                        },
                    }
                }
            )

        for notification in notifications:
            transact_items.append(
                {
                    "Put": {
                        "TableName": self._table_name,
                        "Item": notification,
                    }
                }
            )

        if len(transact_items) > MAX_TRANSACTION_ITEMS:
            raise ConflictError(
                "This withdrawal requires more updates than can be committed atomically "
                f"in a single DynamoDB transaction ({len(transact_items)} > {MAX_TRANSACTION_ITEMS})."
            )

        try:
            self._client.transact_write_items(TransactItems=transact_items)
        except ClientError as exc:
            if _is_transaction_canceled(exc):
                raise ConflictError(
                    "Event state changed concurrently (e.g., matching or another withdrawal). "
                    "Please refresh and try again."
                ) from exc
            raise
