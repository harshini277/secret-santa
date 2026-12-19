"""DynamoDB repository for Secret Santa Sorted Event Management."""

from decimal import Decimal
import os
from typing import Any, Dict, List, Optional, Protocol, Tuple

from .config import get_settings
from .exceptions import ConflictError, ForbiddenError, NotFoundError
from .models import EventRecord, EventStatus, Participant, ParticipantRole

try:
    import boto3
    from boto3.dynamodb.conditions import Key
    from botocore.exceptions import ClientError
except ImportError:  # pragma: no cover - allows importing in environments without boto3
    boto3 = None  # type: ignore[assignment]
    Key = None  # type: ignore[assignment]

    class ClientError(Exception):  # type: ignore[no-redef]
        def __init__(self, error_response: Dict[str, Any], operation_name: str) -> None:
            super().__init__(operation_name)
            self.response = error_response


class EventRepositoryProtocol(Protocol):
    """Repository interface for event persistence (supports DynamoDB and test doubles)."""

    def create_event(self, event: EventRecord, organizer: Participant) -> None: ...

    def get_event_with_participants(
        self, event_id: str
    ) -> Optional[Tuple[EventRecord, List[Participant]]]: ...

    def get_event_by_invite_code(self, invite_code: str) -> Optional[str]: ...

    def list_events_for_user(self, user_id: str) -> List[EventRecord]: ...

    def update_event(
        self,
        event_id: str,
        *,
        organizer_id: str,
        updates: Dict[str, Any],
        updated_at: str,
    ) -> EventRecord: ...

    def join_event(
        self,
        *,
        event_id: str,
        participant: Participant,
        invite_code: str,
        updated_at: str,
    ) -> EventRecord: ...

    def leave_event(
        self,
        *,
        event_id: str,
        user_id: str,
        updated_at: str,
        revert_to_open: bool,
    ) -> EventRecord: ...


def _event_pk(event_id: str) -> str:
    return f"EVENT#{event_id}"


def _participant_sk(user_id: str) -> str:
    return f"PARTICIPANT#{user_id}"


def _user_pk(user_id: str) -> str:
    return f"USER#{user_id}"


def _user_event_sk(event_id: str) -> str:
    return f"EVENT#{event_id}"


def _invite_pk(invite_code: str) -> str:
    return f"INVITE#{invite_code}"


def _item_to_event(item: Dict[str, Any]) -> EventRecord:
    return EventRecord(
        event_id=str(item["eventId"]),
        name=str(item["name"]),
        description=str(item.get("description", "")),
        budget=Decimal(str(item["budget"])),
        exchange_date=str(item["exchangeDate"]),
        max_participants=int(item["maxParticipants"]),
        participant_count=int(item["participantCount"]),
        status=EventStatus(str(item["status"])),
        organizer_id=str(item["organizerId"]),
        invite_code=str(item["inviteCode"]),
        created_at=str(item["createdAt"]),
        updated_at=str(item["updatedAt"]),
    )


def _item_to_participant(item: Dict[str, Any]) -> Participant:
    return Participant(
        event_id=str(item["eventId"]),
        user_id=str(item["userId"]),
        display_name=str(item["displayName"]),
        email=str(item.get("email", "")),
        role=ParticipantRole(str(item["role"])),
        joined_at=str(item["joinedAt"]),
    )


class DynamoDBEventRepository:
    """DynamoDB single-table implementation of EventRepositoryProtocol."""

    def __init__(
        self,
        table_name: Optional[str] = None,
        dynamodb_resource: Any = None,
    ) -> None:
        settings = get_settings()
        self.table_name = table_name or settings.table_name
        if dynamodb_resource is None:
            if boto3 is None:
                raise RuntimeError("boto3 is required to use DynamoDBEventRepository.")
            region = os.environ.get("AWS_REGION") or os.environ.get("AWS_DEFAULT_REGION")
            dynamodb_resource = (
                boto3.resource("dynamodb", region_name=region)
                if region
                else boto3.resource("dynamodb")
            )
        self._dynamodb = dynamodb_resource
        self._client = dynamodb_resource.meta.client
        self._table = dynamodb_resource.Table(self.table_name)

    def create_event(self, event: EventRecord, organizer: Participant) -> None:
        event_item = {
            "PK": _event_pk(event.event_id),
            "SK": "METADATA",
            "entityType": "EVENT",
            "eventId": event.event_id,
            "name": event.name,
            "description": event.description,
            "budget": event.budget,
            "exchangeDate": event.exchange_date,
            "maxParticipants": event.max_participants,
            "participantCount": event.participant_count,
            "status": event.status.value,
            "organizerId": event.organizer_id,
            "inviteCode": event.invite_code,
            "createdAt": event.created_at,
            "updatedAt": event.updated_at,
        }
        participant_item = {
            "PK": _event_pk(event.event_id),
            "SK": _participant_sk(organizer.user_id),
            "entityType": "PARTICIPANT",
            "eventId": organizer.event_id,
            "userId": organizer.user_id,
            "displayName": organizer.display_name,
            "email": organizer.email,
            "role": organizer.role.value,
            "joinedAt": organizer.joined_at,
        }
        user_link_item = {
            "PK": _user_pk(organizer.user_id),
            "SK": _user_event_sk(event.event_id),
            "entityType": "USER_EVENT",
            "eventId": event.event_id,
            "userId": organizer.user_id,
            "role": organizer.role.value,
            "joinedAt": organizer.joined_at,
        }
        invite_item = {
            "PK": _invite_pk(event.invite_code),
            "SK": "METADATA",
            "entityType": "INVITE",
            "eventId": event.event_id,
            "inviteCode": event.invite_code,
            "createdAt": event.created_at,
        }

        try:
            self._client.transact_write_items(
                TransactItems=[
                    {
                        "Put": {
                            "TableName": self.table_name,
                            "Item": event_item,
                            "ConditionExpression": "attribute_not_exists(PK)",
                        }
                    },
                    {
                        "Put": {
                            "TableName": self.table_name,
                            "Item": participant_item,
                            "ConditionExpression": "attribute_not_exists(PK)",
                        }
                    },
                    {
                        "Put": {
                            "TableName": self.table_name,
                            "Item": user_link_item,
                            "ConditionExpression": "attribute_not_exists(PK)",
                        }
                    },
                    {
                        "Put": {
                            "TableName": self.table_name,
                            "Item": invite_item,
                            "ConditionExpression": "attribute_not_exists(PK)",
                        }
                    },
                ]
            )
        except ClientError as exc:
            code = exc.response.get("Error", {}).get("Code", "")
            if code == "TransactionCanceledException":
                raise ConflictError("Event or invite code collision occurred. Please retry.") from exc
            raise

    def get_event_with_participants(
        self, event_id: str
    ) -> Optional[Tuple[EventRecord, List[Participant]]]:
        items: List[Dict[str, Any]] = []
        last_key: Optional[Dict[str, Any]] = None

        while True:
            query_kwargs: Dict[str, Any] = {
                "KeyConditionExpression": Key("PK").eq(_event_pk(event_id)),
                "ConsistentRead": True,
            }
            if last_key:
                query_kwargs["ExclusiveStartKey"] = last_key
            response = self._table.query(**query_kwargs)
            items.extend(response.get("Items", []))
            last_key = response.get("LastEvaluatedKey")
            if not last_key:
                break

        event_item: Optional[Dict[str, Any]] = None
        participants: List[Participant] = []

        for item in items:
            sk = str(item.get("SK", ""))
            if sk == "METADATA":
                event_item = item
            elif sk.startswith("PARTICIPANT#"):
                participants.append(_item_to_participant(item))

        if event_item is None:
            return None

        participants.sort(
            key=lambda p: (0 if p.role == ParticipantRole.ORGANIZER else 1, p.joined_at)
        )
        return _item_to_event(event_item), participants

    def get_event_by_invite_code(self, invite_code: str) -> Optional[str]:
        response = self._table.get_item(
            Key={"PK": _invite_pk(invite_code), "SK": "METADATA"},
            ConsistentRead=True,
        )
        item = response.get("Item")
        if not item:
            return None
        return str(item["eventId"])

    def list_events_for_user(self, user_id: str) -> List[EventRecord]:
        links: List[Dict[str, Any]] = []
        last_key: Optional[Dict[str, Any]] = None

        while True:
            query_kwargs: Dict[str, Any] = {
                "KeyConditionExpression": Key("PK").eq(_user_pk(user_id))
                & Key("SK").begins_with("EVENT#"),
            }
            if last_key:
                query_kwargs["ExclusiveStartKey"] = last_key
            response = self._table.query(**query_kwargs)
            links.extend(response.get("Items", []))
            last_key = response.get("LastEvaluatedKey")
            if not last_key:
                break

        if not links:
            return []

        events: List[EventRecord] = []
        event_ids = [str(link["eventId"]) for link in links]
        for start in range(0, len(event_ids), 100):
            chunk = event_ids[start : start + 100]
            keys = [{"PK": _event_pk(eid), "SK": "METADATA"} for eid in chunk]
            response = self._dynamodb.batch_get_item(
                RequestItems={self.table_name: {"Keys": keys}}
            )
            for item in response.get("Responses", {}).get(self.table_name, []):
                events.append(_item_to_event(item))

        events.sort(key=lambda e: (e.exchange_date, e.created_at))
        return events

    def update_event(
        self,
        event_id: str,
        *,
        organizer_id: str,
        updates: Dict[str, Any],
        updated_at: str,
    ) -> EventRecord:
        expr_parts = ["updatedAt = :updatedAt"]
        expr_names: Dict[str, str] = {}
        expr_values: Dict[str, Any] = {
            ":updatedAt": updated_at,
            ":organizerId": organizer_id,
        }

        for idx, (attr, value) in enumerate(updates.items()):
            name_placeholder = f"#attr{idx}"
            val_placeholder = f":val{idx}"
            expr_names[name_placeholder] = attr
            expr_values[val_placeholder] = value
            expr_parts.append(f"{name_placeholder} = {val_placeholder}")

        update_kwargs: Dict[str, Any] = {
            "Key": {"PK": _event_pk(event_id), "SK": "METADATA"},
            "UpdateExpression": "SET " + ", ".join(expr_parts),
            "ConditionExpression": "attribute_exists(PK) AND organizerId = :organizerId",
            "ExpressionAttributeValues": expr_values,
            "ReturnValues": "ALL_NEW",
        }
        if expr_names:
            update_kwargs["ExpressionAttributeNames"] = expr_names

        try:
            response = self._table.update_item(**update_kwargs)
        except ClientError as exc:
            code = exc.response.get("Error", {}).get("Code", "")
            if code == "ConditionalCheckFailedException":
                raise ForbiddenError("Only the event organizer can update this event.") from exc
            raise

        return _item_to_event(response["Attributes"])

    def join_event(
        self,
        *,
        event_id: str,
        participant: Participant,
        invite_code: str,
        updated_at: str,
    ) -> EventRecord:
        participant_item = {
            "PK": _event_pk(event_id),
            "SK": _participant_sk(participant.user_id),
            "entityType": "PARTICIPANT",
            "eventId": participant.event_id,
            "userId": participant.user_id,
            "displayName": participant.display_name,
            "email": participant.email,
            "role": participant.role.value,
            "joinedAt": participant.joined_at,
        }
        user_link_item = {
            "PK": _user_pk(participant.user_id),
            "SK": _user_event_sk(event_id),
            "entityType": "USER_EVENT",
            "eventId": event_id,
            "userId": participant.user_id,
            "role": participant.role.value,
            "joinedAt": participant.joined_at,
        }

        try:
            self._client.transact_write_items(
                TransactItems=[
                    {
                        "Put": {
                            "TableName": self.table_name,
                            "Item": participant_item,
                            "ConditionExpression": "attribute_not_exists(PK)",
                        }
                    },
                    {
                        "Put": {
                            "TableName": self.table_name,
                            "Item": user_link_item,
                            "ConditionExpression": "attribute_not_exists(PK)",
                        }
                    },
                    {
                        "Update": {
                            "TableName": self.table_name,
                            "Key": {"PK": _event_pk(event_id), "SK": "METADATA"},
                            "UpdateExpression": (
                                "SET participantCount = participantCount + :one, "
                                "updatedAt = :updatedAt"
                            ),
                            "ConditionExpression": (
                                "attribute_exists(PK) AND #status = :openStatus "
                                "AND participantCount < maxParticipants AND inviteCode = :inviteCode"
                            ),
                            "ExpressionAttributeNames": {"#status": "status"},
                            "ExpressionAttributeValues": {
                                ":one": 1,
                                ":updatedAt": updated_at,
                                ":openStatus": EventStatus.OPEN.value,
                                ":inviteCode": invite_code,
                            },
                        }
                    },
                ]
            )
        except ClientError as exc:
            code = exc.response.get("Error", {}).get("Code", "")
            if code == "TransactionCanceledException":
                reasons = exc.response.get("CancellationReasons", [])
                if len(reasons) >= 1 and reasons[0].get("Code") == "ConditionalCheckFailed":
                    raise ConflictError(
                        "You have already joined this event.",
                        code="ALREADY_JOINED",
                    ) from exc
                raise ConflictError(
                    "Unable to join event due to event state, capacity, or invite code."
                ) from exc
            raise

        fetched = self.get_event_with_participants(event_id)
        if fetched is None:
            raise NotFoundError("Event not found.")
        return fetched[0]

    def leave_event(
        self,
        *,
        event_id: str,
        user_id: str,
        updated_at: str,
        revert_to_open: bool,
    ) -> EventRecord:
        update_expr = "SET participantCount = participantCount - :one, updatedAt = :updatedAt"
        expr_values: Dict[str, Any] = {
            ":one": 1,
            ":zero": 0,
            ":updatedAt": updated_at,
            ":uid": user_id,
            ":openStatus": EventStatus.OPEN.value,
            ":readyStatus": EventStatus.READY.value,
        }
        if revert_to_open:
            update_expr += ", #status = :openStatus"

        try:
            self._client.transact_write_items(
                TransactItems=[
                    {
                        "Delete": {
                            "TableName": self.table_name,
                            "Key": {"PK": _event_pk(event_id), "SK": _participant_sk(user_id)},
                            "ConditionExpression": "attribute_exists(PK)",
                        }
                    },
                    {
                        "Delete": {
                            "TableName": self.table_name,
                            "Key": {"PK": _user_pk(user_id), "SK": _user_event_sk(event_id)},
                        }
                    },
                    {
                        "Update": {
                            "TableName": self.table_name,
                            "Key": {"PK": _event_pk(event_id), "SK": "METADATA"},
                            "UpdateExpression": update_expr,
                            "ConditionExpression": (
                                "attribute_exists(PK) AND organizerId <> :uid "
                                "AND (#status = :openStatus OR #status = :readyStatus) "
                                "AND participantCount > :zero"
                            ),
                            "ExpressionAttributeNames": {"#status": "status"},
                            "ExpressionAttributeValues": expr_values,
                        }
                    },
                ]
            )
        except ClientError as exc:
            code = exc.response.get("Error", {}).get("Code", "")
            if code == "TransactionCanceledException":
                raise ConflictError("Unable to leave event in its current state.") from exc
            raise

        fetched = self.get_event_with_participants(event_id)
        if fetched is None:
            raise NotFoundError("Event not found.")
        return fetched[0]
