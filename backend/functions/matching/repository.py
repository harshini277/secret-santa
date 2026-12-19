"""DynamoDB repository layer for the Secret Santa matching module."""

from __future__ import annotations

import os
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Mapping, Optional, Sequence, Tuple

from .models import (
    DRAW_META_GIVER_ID,
    EVENT_META_USER_ID,
    AlreadyDrawnError,
    Assignment,
    ConcurrentDrawError,
    DrawStatus,
    EventDrawState,
    EventNotFoundError,
    InvalidEventStateError,
    InvalidParticipantStateError,
    MatchingError,
    Participant,
    ParticipantNotFoundError,
    is_reserved_id,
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


ELIGIBLE_STATUSES = frozenset({"ACTIVE", "JOINED", "ACCEPTED", "CONFIRMED"})
BLOCKED_EVENT_STATUSES = frozenset({"CANCELLED", "CANCELED", "CLOSED", "ARCHIVED", "COMPLETED"})
DRAWN_EVENT_STATUSES = frozenset({"DRAWN", "MATCHED"})
DEFAULT_LOCK_TIMEOUT_SECONDS = 120


@dataclass(frozen=True)
class LoadedEventContext:
    """Authoritative event context loaded from Participants and optional Events metadata."""

    all_participants: List[Participant]
    active_participants: List[Participant]
    restricted_pairs: List[Tuple[str, str]]
    authoritative_organizer_id: Optional[str]
    event_status: Optional[str]
    event_marked_drawn: bool


class RollbackIncompleteError(MatchingError):
    """Raised when partial fallback writes could not be fully rolled back."""

    status_code = 500
    error_code = "ROLLBACK_INCOMPLETE"


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _utc_now_iso() -> str:
    return _utc_now().isoformat()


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
        lock_timeout_seconds: int = DEFAULT_LOCK_TIMEOUT_SECONDS,
    ) -> None:
        self._participants_table_name = participants_table_name or os.environ.get(
            "PARTICIPANTS_TABLE", "Participants"
        )
        self._assignments_table_name = assignments_table_name or os.environ.get(
            "ASSIGNMENTS_TABLE", "Assignments"
        )
        self._events_table_name = events_table_name or os.environ.get("EVENTS_TABLE")
        self._lock_timeout_seconds = lock_timeout_seconds

        self._participants_pk = os.environ.get("PARTICIPANTS_PK", "event_id")
        self._participants_sk = os.environ.get("PARTICIPANTS_SK", "user_id")
        self._assignments_pk = os.environ.get("ASSIGNMENTS_PK", "event_id")
        self._assignments_sk = os.environ.get("ASSIGNMENTS_SK", "giver_id")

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

    def load_event_context(self, event_id: str) -> LoadedEventContext:
        """Load event metadata, organizer authority, restrictions, and participants."""
        authoritative_organizer_id: Optional[str] = None
        event_status: Optional[str] = None
        event_marked_drawn = False
        restricted_pairs: List[Tuple[str, str]] = []

        if self.events_table is not None:
            event_resp = self.events_table.get_item(Key={"event_id": event_id})
            event_item = event_resp.get("Item")
            if not isinstance(event_item, Mapping):
                raise EventNotFoundError("Event not found.")

            raw_org = event_item.get("organizer_id") or event_item.get("creator_id")
            if isinstance(raw_org, str) and raw_org.strip():
                authoritative_organizer_id = raw_org.strip()

            raw_status = event_item.get("status")
            if isinstance(raw_status, str) and raw_status.strip():
                event_status = raw_status.strip().upper()

            draw_status_val = str(event_item.get("draw_status") or "").strip().upper()
            if (
                event_status in DRAWN_EVENT_STATUSES
                or draw_status_val in DRAWN_EVENT_STATUSES
                or bool(event_item.get("is_drawn"))
            ):
                event_marked_drawn = True

            restricted_pairs.extend(_extract_restricted_pairs_from_item(event_item))

        items: List[Dict[str, Any]] = []
        query_kwargs: Dict[str, Any] = {}
        if Key is not None:
            query_kwargs["KeyConditionExpression"] = Key(self._participants_pk).eq(event_id)
        else:  # pragma: no cover - fallback only for custom test fakes
            query_kwargs["KeyConditionExpression"] = {self._participants_pk: event_id}

        while True:
            response = self.participants_table.query(**query_kwargs)
            items.extend(response.get("Items", []))
            last_key = response.get("LastEvaluatedKey")
            if not last_key:
                break
            query_kwargs["ExclusiveStartKey"] = last_key

        all_participants: List[Participant] = []
        active_participants: List[Participant] = []

        for item in items:
            uid = str(item.get(self._participants_sk) or item.get("participant_id") or "").strip()
            if not uid:
                raise InvalidParticipantStateError("Participant record is missing user_id.")

            if uid == EVENT_META_USER_ID:
                raw_org = item.get("organizer_id") or item.get("creator_id")
                if authoritative_organizer_id is None and isinstance(raw_org, str) and raw_org.strip():
                    authoritative_organizer_id = raw_org.strip()
                if event_status is None and isinstance(item.get("status"), str):
                    event_status = str(item["status"]).strip().upper()
                if bool(item.get("is_drawn")) or str(item.get("draw_status") or "").upper() in DRAWN_EVENT_STATUSES:
                    event_marked_drawn = True
                restricted_pairs.extend(_extract_restricted_pairs_from_item(item))
                continue

            if is_reserved_id(uid):
                raise InvalidParticipantStateError(
                    f"Participant ID '{uid}' collides with a reserved internal identifier."
                )

            status_raw = str(item.get("status") or "ACTIVE").strip().upper()
            role_raw = str(item.get("role") or "").strip().upper()

            if authoritative_organizer_id is not None:
                is_org = uid == authoritative_organizer_id
            else:
                is_org = bool(item.get("is_organizer")) or role_raw == "ORGANIZER"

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

        return LoadedEventContext(
            all_participants=all_participants,
            active_participants=active_participants,
            restricted_pairs=restricted_pairs,
            authoritative_organizer_id=authoritative_organizer_id,
            event_status=event_status,
            event_marked_drawn=event_marked_drawn,
        )

    def load_event_participants(
        self, event_id: str
    ) -> Tuple[List[Participant], List[Participant], List[Tuple[str, str]], Optional[str]]:
        """Backward-compatible wrapper returning participant tuple."""
        ctx = self.load_event_context(event_id)
        return (
            ctx.all_participants,
            ctx.active_participants,
            ctx.restricted_pairs,
            ctx.authoritative_organizer_id,
        )

    def get_draw_metadata(self, event_id: str) -> Optional[Dict[str, Any]]:
        """Read only the draw metadata sentinel record (never scans or lists assignments)."""
        resp = self.assignments_table.get_item(
            Key={self._assignments_pk: event_id, self._assignments_sk: DRAW_META_GIVER_ID}
        )
        item = resp.get("Item")
        return dict(item) if isinstance(item, Mapping) else None

    def acquire_draw_lock(self, event_id: str, drawn_by: str) -> str:
        """Atomically acquire an IN_PROGRESS lock in Assignments (reclaiming stale crashed locks)."""
        now = _utc_now()
        now_iso = now.isoformat()
        stale_before_iso = (now - timedelta(seconds=self._lock_timeout_seconds)).isoformat()
        try:
            self.assignments_table.put_item(
                Item={
                    self._assignments_pk: event_id,
                    self._assignments_sk: DRAW_META_GIVER_ID,
                    "item_type": "DRAW_META",
                    "status": DrawStatus.IN_PROGRESS.value,
                    "drawn_by": drawn_by,
                    "started_at": now_iso,
                },
                ConditionExpression=(
                    f"attribute_not_exists({self._assignments_sk}) "
                    "OR (#st = :in_progress AND started_at < :stale_before)"
                ),
                ExpressionAttributeNames={"#st": "status"},
                ExpressionAttributeValues={
                    ":in_progress": DrawStatus.IN_PROGRESS.value,
                    ":stale_before": stale_before_iso,
                },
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
                Key={self._assignments_pk: event_id, self._assignments_sk: DRAW_META_GIVER_ID},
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
                    self._assignments_pk: event_id,
                    self._assignments_sk: assignment.giver_id,
                    "item_type": "ASSIGNMENT",
                    "recipient_id": assignment.recipient_id,
                    "recipient_name": assignment.recipient_name,
                    "created_at": completed_at,
                }
                if assignment.recipient_email:
                    item["recipient_email"] = assignment.recipient_email

                self.assignments_table.put_item(
                    Item=item,
                    ConditionExpression=f"attribute_not_exists({self._assignments_sk})",
                )
                written_givers.append(assignment.giver_id)

            self.assignments_table.update_item(
                Key={self._assignments_pk: event_id, self._assignments_sk: DRAW_META_GIVER_ID},
                UpdateExpression="SET #st = :drawn, drawn_at = :dt, drawn_by = :by, participant_count = :cnt, item_type = :itype",
                ConditionExpression="#st = :in_progress",
                ExpressionAttributeNames={"#st": "status"},
                ExpressionAttributeValues={
                    ":drawn": DrawStatus.DRAWN.value,
                    ":dt": completed_at,
                    ":by": drawn_by,
                    ":cnt": len(assignments),
                    ":itype": "DRAW_META",
                    ":in_progress": DrawStatus.IN_PROGRESS.value,
                },
            )
        except Exception as write_exc:
            rollback_errors: List[Exception] = []
            for giver_id in written_givers:
                try:
                    self.assignments_table.delete_item(
                        Key={self._assignments_pk: event_id, self._assignments_sk: giver_id},
                        ConditionExpression="created_at = :dt",
                        ExpressionAttributeValues={":dt": completed_at},
                    )
                except Exception as del_exc:
                    rollback_errors.append(del_exc)

            if rollback_errors:
                raise RollbackIncompleteError(
                    "Partial assignment write failed and rollback was incomplete."
                ) from write_exc

            if isinstance(write_exc, ClientError) and _is_conditional_failure(write_exc):
                raise AlreadyDrawnError(
                    "Assignments could not be saved because existing or concurrent assignment data conflicted."
                ) from write_exc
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
                self._assignments_pk: {"S": event_id},
                self._assignments_sk: {"S": assignment.giver_id},
                "item_type": {"S": "ASSIGNMENT"},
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
                        "ConditionExpression": f"attribute_not_exists({self._assignments_sk})",
                    }
                }
            )

        transact_items.append(
            {
                "Update": {
                    "TableName": self._assignments_table_name,
                    "Key": {
                        self._assignments_pk: {"S": event_id},
                        self._assignments_sk: {"S": DRAW_META_GIVER_ID},
                    },
                    "UpdateExpression": "SET #st = :drawn, drawn_at = :dt, drawn_by = :by, participant_count = :cnt, item_type = :itype",
                    "ConditionExpression": "#st = :in_progress",
                    "ExpressionAttributeNames": {"#st": "status"},
                    "ExpressionAttributeValues": {
                        ":drawn": {"S": DrawStatus.DRAWN.value},
                        ":dt": {"S": completed_at},
                        ":by": {"S": drawn_by},
                        ":cnt": {"N": str(len(assignments))},
                        ":itype": {"S": "DRAW_META"},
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
        if not caller_user_id or is_reserved_id(caller_user_id):
            raise ParticipantNotFoundError("Invalid participant identifier.")

        resp = self.assignments_table.get_item(
            Key={self._assignments_pk: event_id, self._assignments_sk: caller_user_id}
        )
        item = resp.get("Item")
        if not isinstance(item, Mapping):
            return None
        if item.get("item_type") == "DRAW_META" or "recipient_id" not in item:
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
    draw_meta: Optional[Mapping[str, Any]],
    *,
    is_feasible: bool,
    feasibility_reason: Optional[str],
    event_marked_drawn: bool = False,
) -> EventDrawState:
    """Build safe draw readiness/status metadata without leaking assignment details."""
    if (draw_meta and draw_meta.get("status") == DrawStatus.DRAWN.value) or event_marked_drawn:
        return EventDrawState(
            event_id=event_id,
            status=DrawStatus.DRAWN,
            participant_count=len(active_participants),
            is_ready=True,
            readiness_reason=None,
            drawn_at=str(draw_meta.get("drawn_at")) if draw_meta and draw_meta.get("drawn_at") else None,
            drawn_by=str(draw_meta.get("drawn_by")) if draw_meta and draw_meta.get("drawn_by") else None,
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
