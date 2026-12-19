"""DynamoDB repository layer for the Secret Santa matching module."""

from __future__ import annotations

import os
from datetime import datetime, timezone
from typing import Any, Dict, List, Mapping, Optional, Sequence, Tuple

from .models import (
    RESERVED_GIVER_IDS,
    AlreadyDrawnError,
    Assignment,
    ConcurrentDrawError,
    DrawStatus,
    EventDrawState,
    Participant,
    ParticipantNotFoundError,
)

try:
    import boto3
    from boto3.dynamodb.conditions import Key
    from botocore.exceptions import ClientError
except ImportError:  # pragma: no cover - allows pure-algorithm tests if boto3 isn't installed
    boto3 = None  # type: ignore[assignment]
    Key = None  # type: ignore[assignment]

    class ClientError(Exception):  # type: ignore[no-redef]
        def __init__(self, error_response: Dict[str, Any], operation_name: str) -> None:
            super().__init__(str(error_response))
            self.response = error_response
            self.operation_name = operation_name


DRAW_META_GIVER_ID = "__DRAW_META__"
ELIGIBLE_STATUSES = frozenset({"ACTIVE", "JOINED", "ACCEPTED", "CONFIRMED"})


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _extract_restricted_pairs_from_item(item: Mapping[str, Any]) -> List[Tuple[str, str]]:
    pairs: List[Tuple[str, str]] = []
    raw = item.get("restricted_pairs") or item.get("exclusions") or []
    if not isinstance(raw, list):
        return pairs

    for entry in raw:
        if isinstance(entry, (list, tuple)) and len(entry) == 2:
            a, b = str(entry[0]).strip(), str(entry[1]).strip()
            if a and b:
                pairs.append((a, b))
        elif isinstance(entry, Mapping):
            a = str(
                entry.get("giver_id")
                or entry.get("participant_id")
                or entry.get("user_a")
                or entry.get("from")
                or ""
            ).strip()
            b = str(
                entry.get("recipient_id")
                or entry.get("excluded_id")
                or entry.get("user_b")
                or entry.get("to")
                or ""
            ).strip()
            if a and b:
                pairs.append((a, b))
    return pairs


def _extract_participant_restrictions(item: Mapping[str, Any]) -> Tuple[str, ...]:
    raw = item.get("restricted_with") or item.get("exclusions") or item.get("restricted_ids") or []
    if not isinstance(raw, (list, tuple, set)):
        return ()
    result: List[str] = []
    for entry in raw:
        if isinstance(entry, Mapping):
            uid = str(entry.get("user_id") or entry.get("participant_id") or "").strip()
        else:
            uid = str(entry).strip()
        if uid:
            result.append(uid)
    return tuple(result)


def _is_conditional_failure(exc: ClientError) -> bool:
    code = exc.response.get("Error", {}).get("Code", "")
    return code in {"ConditionalCheckFailedException", "TransactionCanceledException"}


class MatchingRepository:
    """Encapsulates DynamoDB operations over the existing Participants and Assignments tables."""

    def __init__(
        self,
        *,
        participants_table: Any = None,
        assignments_table: Any = None,
        events_table: Any = None,
        dynamodb_client: Any = None,
        participants_table_name: Optional[str] = None,
        assignments_table_name: Optional[str] = None,
        events_table_name: Optional[str] = None,
    ) -> None:
        self._participants_table_name = participants_table_name or os.environ.get(
            "PARTICIPANTS_TABLE", "Participants"
        )
        self._assignments_table_name = assignments_table_name or os.environ.get(
            "ASSIGNMENTS_TABLE", "Assignments"
        )
        self._events_table_name = events_table_name or os.environ.get("EVENTS_TABLE")

        self._participants_table = participants_table
        self._assignments_table = assignments_table
        self._events_table = events_table
        self._dynamodb_client = dynamodb_client
        self._resource: Any = None

    def _get_resource(self) -> Any:
        if self._resource is None:
            if boto3 is None:
                raise RuntimeError("boto3 is required for DynamoDB access.")
            self._resource = boto3.resource("dynamodb")
        return self._resource

    @property
    def participants_table(self) -> Any:
        if self._participants_table is None:
            self._participants_table = self._get_resource().Table(self._participants_table_name)
        return self._participants_table

    @property
    def assignments_table(self) -> Any:
        if self._assignments_table is None:
            self._assignments_table = self._get_resource().Table(self._assignments_table_name)
        return self._assignments_table

    @property
    def events_table(self) -> Any:
        if self._events_table is None and self._events_table_name:
            self._events_table = self._get_resource().Table(self._events_table_name)
        return self._events_table

    @property
    def dynamodb_client(self) -> Any:
        if self._dynamodb_client is None:
            if boto3 is None:
                raise RuntimeError("boto3 is required for DynamoDB transactions.")
            self._dynamodb_client = boto3.client("dynamodb")
        return self._dynamodb_client

    def load_event_participants(
        self, event_id: str
    ) -> Tuple[List[Participant], List[Participant], List[Tuple[str, str]], Optional[str]]:
        """Load all participant records, active eligible participants, restrictions, and organizer_id."""
        items: List[Dict[str, Any]] = []
        query_kwargs: Dict[str, Any] = {}
        if Key is not None:
            query_kwargs["KeyConditionExpression"] = Key("event_id").eq(event_id)
        else:  # pragma: no cover - fallback only for custom test fakes
            query_kwargs["KeyConditionExpression"] = {"event_id": event_id}

        while True:
            response = self.participants_table.query(**query_kwargs)
            items.extend(response.get("Items", []))
            last_key = response.get("LastEvaluatedKey")
            if not last_key:
                break
            query_kwargs["ExclusiveStartKey"] = last_key

        organizer_id: Optional[str] = None
        restricted_pairs: List[Tuple[str, str]] = []

        # Optional event-level metadata if Events table exists or event meta item is stored.
        if self.events_table is not None:
            event_resp = self.events_table.get_item(Key={"event_id": event_id})
            event_item = event_resp.get("Item")
            if isinstance(event_item, Mapping):
                raw_org = event_item.get("organizer_id") or event_item.get("creator_id")
                if isinstance(raw_org, str) and raw_org.strip():
                    organizer_id = raw_org.strip()
                restricted_pairs.extend(_extract_restricted_pairs_from_item(event_item))

        all_participants: List[Participant] = []
        active_participants: List[Participant] = []

        for item in items:
            uid = str(item.get("user_id") or item.get("participant_id") or "").strip()
            if not uid or uid in RESERVED_GIVER_IDS:
                if uid == "__EVENT_META__":
                    raw_org = item.get("organizer_id") or item.get("creator_id")
                    if isinstance(raw_org, str) and raw_org.strip():
                        organizer_id = organizer_id or raw_org.strip()
                    restricted_pairs.extend(_extract_restricted_pairs_from_item(item))
                continue

            status_raw = str(item.get("status") or "ACTIVE").strip().upper()
            role_raw = str(item.get("role") or "").strip().upper()
            is_org = bool(item.get("is_organizer")) or role_raw == "ORGANIZER" or (
                organizer_id is not None and uid == organizer_id
            )
            if is_org and organizer_id is None:
                organizer_id = uid

            display_name = str(
                item.get("display_name") or item.get("name") or item.get("email") or uid
            ).strip()
            email_val = item.get("email")
            email = str(email_val).strip() if isinstance(email_val, str) and email_val.strip() else None

            participant = Participant(
                user_id=uid,
                display_name=display_name,
                email=email,
                is_organizer=is_org,
                status=status_raw,
                restricted_with=_extract_participant_restrictions(item),
            )
            all_participants.append(participant)
            if status_raw in ELIGIBLE_STATUSES:
                active_participants.append(participant)

        return all_participants, active_participants, restricted_pairs, organizer_id

    def get_participant(self, event_id: str, user_id: str) -> Optional[Participant]:
        """Look up a single participant record by composite key."""
        resp = self.participants_table.get_item(
            Key={"event_id": event_id, "user_id": user_id}
        )
        item = resp.get("Item")
        if not isinstance(item, Mapping):
            return None

        status_raw = str(item.get("status") or "ACTIVE").strip().upper()
        role_raw = str(item.get("role") or "").strip().upper()
        is_org = bool(item.get("is_organizer")) or role_raw == "ORGANIZER"
        display_name = str(
            item.get("display_name") or item.get("name") or item.get("email") or user_id
        ).strip()
        email_val = item.get("email")
        email = str(email_val).strip() if isinstance(email_val, str) and email_val.strip() else None

        return Participant(
            user_id=user_id,
            display_name=display_name,
            email=email,
            is_organizer=is_org,
            status=status_raw,
            restricted_with=_extract_participant_restrictions(item),
        )

    def get_draw_metadata(self, event_id: str) -> Optional[Dict[str, Any]]:
        """Read only the draw metadata sentinel record (never scans or lists assignments)."""
        resp = self.assignments_table.get_item(
            Key={"event_id": event_id, "giver_id": DRAW_META_GIVER_ID}
        )
        item = resp.get("Item")
        return dict(item) if isinstance(item, Mapping) else None

    def acquire_draw_lock(self, event_id: str, drawn_by: str) -> str:
        """Atomically acquire an IN_PROGRESS lock in Assignments to prevent concurrent/duplicate draws."""
        now_iso = _utc_now_iso()
        try:
            self.assignments_table.put_item(
                Item={
                    "event_id": event_id,
                    "giver_id": DRAW_META_GIVER_ID,
                    "status": DrawStatus.IN_PROGRESS.value,
                    "drawn_by": drawn_by,
                    "started_at": now_iso,
                },
                ConditionExpression="attribute_not_exists(giver_id)",
            )
            return now_iso
        except ClientError as exc:
            if not _is_conditional_failure(exc):
                raise
            existing = self.get_draw_metadata(event_id)
            if existing and existing.get("status") == DrawStatus.IN_PROGRESS.value:
                raise ConcurrentDrawError(
                    "A Secret Santa draw is already in progress for this event."
                ) from exc
            raise AlreadyDrawnError(
                "Secret Santa assignments have already been generated for this event."
            ) from exc

    def release_draw_lock(self, event_id: str) -> None:
        """Release an IN_PROGRESS draw lock after a pre-commit failure (never deletes DRAWN state)."""
        try:
            self.assignments_table.delete_item(
                Key={"event_id": event_id, "giver_id": DRAW_META_GIVER_ID},
                ConditionExpression="#st = :in_progress",
                ExpressionAttributeNames={"#st": "status"},
                ExpressionAttributeValues={":in_progress": DrawStatus.IN_PROGRESS.value},
            )
        except ClientError as exc:
            if not _is_conditional_failure(exc):
                raise

    def save_assignments(
        self,
        event_id: str,
        assignments: Sequence[Assignment],
        *,
        drawn_by: str,
        drawn_at: Optional[str] = None,
    ) -> str:
        """Persist validated assignments atomically and finalize the draw metadata record."""
        completed_at = drawn_at or _utc_now_iso()

        if len(assignments) <= 99 and self._can_use_transact_write():
            self._save_via_transaction(
                event_id, assignments, drawn_by=drawn_by, completed_at=completed_at
            )
            return completed_at

        written_givers: List[str] = []
        try:
            for assignment in assignments:
                item: Dict[str, Any] = {
                    "event_id": event_id,
                    "giver_id": assignment.giver_id,
                    "recipient_id": assignment.recipient_id,
                    "recipient_name": assignment.recipient_name,
                    "created_at": completed_at,
                }
                if assignment.recipient_email:
                    item["recipient_email"] = assignment.recipient_email

                self.assignments_table.put_item(
                    Item=item,
                    ConditionExpression="attribute_not_exists(giver_id)",
                )
                written_givers.append(assignment.giver_id)

            self.assignments_table.update_item(
                Key={"event_id": event_id, "giver_id": DRAW_META_GIVER_ID},
                UpdateExpression="SET #st = :drawn, drawn_at = :dt, drawn_by = :by, participant_count = :cnt",
                ConditionExpression="#st = :in_progress",
                ExpressionAttributeNames={"#st": "status"},
                ExpressionAttributeValues={
                    ":drawn": DrawStatus.DRAWN.value,
                    ":dt": completed_at,
                    ":by": drawn_by,
                    ":cnt": len(assignments),
                    ":in_progress": DrawStatus.IN_PROGRESS.value,
                },
            )
        except Exception:
            for giver_id in written_givers:
                try:
                    self.assignments_table.delete_item(
                        Key={"event_id": event_id, "giver_id": giver_id}
                    )
                except Exception:
                    pass
            raise

        return completed_at

    def _can_use_transact_write(self) -> bool:
        return self._dynamodb_client is not None or boto3 is not None

    def _save_via_transaction(
        self,
        event_id: str,
        assignments: Sequence[Assignment],
        *,
        drawn_by: str,
        completed_at: str,
    ) -> None:
        transact_items: List[Dict[str, Any]] = []
        for assignment in assignments:
            item: Dict[str, Dict[str, str]] = {
                "event_id": {"S": event_id},
                "giver_id": {"S": assignment.giver_id},
                "recipient_id": {"S": assignment.recipient_id},
                "recipient_name": {"S": assignment.recipient_name},
                "created_at": {"S": completed_at},
            }
            if assignment.recipient_email:
                item["recipient_email"] = {"S": assignment.recipient_email}

            transact_items.append(
                {
                    "Put": {
                        "TableName": self._assignments_table_name,
                        "Item": item,
                        "ConditionExpression": "attribute_not_exists(giver_id)",
                    }
                }
            )

        transact_items.append(
            {
                "Update": {
                    "TableName": self._assignments_table_name,
                    "Key": {
                        "event_id": {"S": event_id},
                        "giver_id": {"S": DRAW_META_GIVER_ID},
                    },
                    "UpdateExpression": "SET #st = :drawn, drawn_at = :dt, drawn_by = :by, participant_count = :cnt",
                    "ConditionExpression": "#st = :in_progress",
                    "ExpressionAttributeNames": {"#st": "status"},
                    "ExpressionAttributeValues": {
                        ":drawn": {"S": DrawStatus.DRAWN.value},
                        ":dt": {"S": completed_at},
                        ":by": {"S": drawn_by},
                        ":cnt": {"N": str(len(assignments))},
                        ":in_progress": {"S": DrawStatus.IN_PROGRESS.value},
                    },
                }
            }
        )

        try:
            self.dynamodb_client.transact_write_items(TransactItems=transact_items)
        except ClientError as exc:
            if _is_conditional_failure(exc):
                raise AlreadyDrawnError(
                    "Assignments could not be saved because the draw state changed concurrently."
                ) from exc
            raise

    def get_my_assignment(self, event_id: str, caller_user_id: str) -> Optional[Assignment]:
        """Fetch ONLY the authenticated caller's single assignment record by exact key lookup."""
        if not caller_user_id or caller_user_id in RESERVED_GIVER_IDS:
            raise ParticipantNotFoundError("Invalid participant identifier.")

        resp = self.assignments_table.get_item(
            Key={"event_id": event_id, "giver_id": caller_user_id}
        )
        item = resp.get("Item")
        if not isinstance(item, Mapping):
            return None

        return Assignment(
            event_id=event_id,
            giver_id=caller_user_id,
            recipient_id=str(item["recipient_id"]),
            recipient_name=str(item.get("recipient_name") or item["recipient_id"]),
            recipient_email=(
                str(item["recipient_email"]) if item.get("recipient_email") else None
            ),
            created_at=str(item.get("created_at") or ""),
        )


def build_event_draw_state(
    event_id: str,
    active_participants: Sequence[Participant],
    restricted_pairs: Sequence[Tuple[str, str]],
    draw_meta: Optional[Mapping[str, Any]],
    *,
    is_feasible: bool,
    feasibility_reason: Optional[str],
) -> EventDrawState:
    """Build safe draw readiness/status metadata without leaking assignment details."""
    if draw_meta and draw_meta.get("status") == DrawStatus.DRAWN.value:
        return EventDrawState(
            event_id=event_id,
            status=DrawStatus.DRAWN,
            participant_count=len(active_participants),
            is_ready=True,
            readiness_reason=None,
            drawn_at=str(draw_meta.get("drawn_at")) if draw_meta.get("drawn_at") else None,
            drawn_by=str(draw_meta.get("drawn_by")) if draw_meta.get("drawn_by") else None,
        )

    if draw_meta and draw_meta.get("status") == DrawStatus.IN_PROGRESS.value:
        return EventDrawState(
            event_id=event_id,
            status=DrawStatus.IN_PROGRESS,
            participant_count=len(active_participants),
            is_ready=False,
            readiness_reason="Secret Santa draw is currently being generated.",
        )

    return EventDrawState(
        event_id=event_id,
        status=DrawStatus.NOT_DRAWN,
        participant_count=len(active_participants),
        is_ready=is_feasible,
        readiness_reason=feasibility_reason,
    )
