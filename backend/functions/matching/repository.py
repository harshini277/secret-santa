"""DynamoDB repository layer for the Secret Santa matching module.

Supports both:
1. Shared single-table schema (`TABLE_NAME`, `PK = EVENT#{eventId}`, `SK = METADATA | PARTICIPANT#... | EXCLUSION#... | ASSIGNMENT#... | RECIPIENT_INDEX#... | DRAW_META`).
2. Legacy/dedicated Participants + Assignments (+ optional Events) table configuration.
"""

from __future__ import annotations

import os
import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Mapping, Optional, Sequence, Tuple

from .models import (
    AlreadyDrawnError,
    Assignment,
    ConcurrentDrawError,
    DrawStatus,
    EventDrawState,
    InvalidParticipantStateError,
    MatchingError,
    Participant,
    ParticipantNotFoundError,
)

DRAW_META_GIVER_ID = "__DRAW_META__"
EVENT_META_USER_ID = "__EVENT_META__"
RESERVED_PREFIX = "__"
RESERVED_SENTINEL_IDS = frozenset({DRAW_META_GIVER_ID, EVENT_META_USER_ID})


def is_reserved_id(identifier: str) -> bool:
    """Return True if an identifier uses the internal sentinel namespace."""
    stripped = identifier.strip()
    return stripped in RESERVED_SENTINEL_IDS or stripped.startswith(RESERVED_PREFIX)


class EventNotFoundError(MatchingError):
    """Raised when the target event does not exist."""

    status_code = 404
    error_code = "EVENT_NOT_FOUND"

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
SINGLE_TABLE_DRAW_META_SK = "DRAW_META"


@dataclass(frozen=True)
class LoadedEventContext:
    """Authoritative event context loaded from single-table or dedicated tables."""

    all_participants: List[Participant]
    active_participants: List[Participant]
    restricted_pairs: List[Tuple[str, str]]
    authoritative_organizer_id: Optional[str]
    event_status: Optional[str]
    event_marked_drawn: bool
    event_version: Optional[int] = None


class RollbackIncompleteError(MatchingError):
    """Raised when partial fallback writes could not be fully rolled back."""

    status_code = 500
    error_code = "ROLLBACK_INCOMPLETE"


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _utc_now_iso() -> str:
    return _utc_now().isoformat().replace("+00:00", "Z")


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
                or entry.get("giverId")
                or entry.get("participant_id")
                or entry.get("user_a")
                or entry.get("from")
                or ""
            ).strip()
            b = str(
                entry.get("recipient_id")
                or entry.get("blockedRecipientId")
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
            uid = str(
                entry.get("user_id") or entry.get("userId") or entry.get("participant_id") or ""
            ).strip()
        else:
            uid = str(entry).strip()
        if uid:
            result.append(uid)
    return tuple(result)


def _is_conditional_failure(exc: ClientError) -> bool:
    code = exc.response.get("Error", {}).get("Code", "")
    return code in {"ConditionalCheckFailedException", "TransactionCanceledException"}


class MatchingRepository:
    """Encapsulates DynamoDB operations for Secret Santa matching."""

    def __init__(
        self,
        *,
        single_table: Any = None,
        table_name: Optional[str] = None,
        participants_table: Any = None,
        assignments_table: Any = None,
        events_table: Any = None,
        dynamodb_client: Any = None,
        participants_table_name: Optional[str] = None,
        assignments_table_name: Optional[str] = None,
        events_table_name: Optional[str] = None,
        lock_timeout_seconds: int = DEFAULT_LOCK_TIMEOUT_SECONDS,
    ) -> None:
        env_table_name = os.environ.get("TABLE_NAME", "").strip() or None
        has_legacy_table_doubles = participants_table is not None or assignments_table is not None

        resolved_single_table_name = table_name or (None if has_legacy_table_doubles else env_table_name)
        self._single_table_mode = single_table is not None or resolved_single_table_name is not None
        self._single_table_name = resolved_single_table_name or "SecretSantaSortedTable"
        self._single_table = single_table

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
        self._cached_event_version: Dict[str, Optional[int]] = {}

    def _get_resource(self) -> Any:
        if self._resource is None:
            if boto3 is None:
                raise RuntimeError("boto3 is required for DynamoDB access.")
            self._resource = boto3.resource("dynamodb")
        return self._resource

    @property
    def single_table(self) -> Any:
        if self._single_table is None:
            self._single_table = self._get_resource().Table(self._single_table_name)
        return self._single_table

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

    @staticmethod
    def _event_pk(event_id: str) -> str:
        return f"EVENT#{event_id}"

    def load_event_context(self, event_id: str) -> LoadedEventContext:
        """Load event metadata, organizer authority, restrictions, and participants."""
        if self._single_table_mode:
            return self._load_single_table_context(event_id)

        authoritative_organizer_id: Optional[str] = None
        event_status: Optional[str] = None
        event_marked_drawn = False
        restricted_pairs: List[Tuple[str, str]] = []

        if self.events_table is not None:
            event_resp = self.events_table.get_item(Key={"event_id": event_id})
            event_item = event_resp.get("Item")
            if not isinstance(event_item, Mapping):
                raise EventNotFoundError("Event not found.")

            raw_org = (
                event_item.get("organizer_id")
                or event_item.get("organizerId")
                or event_item.get("creator_id")
                or event_item.get("createdBy")
            )
            if isinstance(raw_org, str) and raw_org.strip():
                authoritative_organizer_id = raw_org.strip()

            raw_status = event_item.get("status")
            if isinstance(raw_status, str) and raw_status.strip():
                event_status = raw_status.strip().upper()

            draw_status_val = str(
                event_item.get("draw_status") or event_item.get("drawStatus") or ""
            ).strip().upper()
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
            uid = str(
                item.get(self._participants_sk)
                or item.get("userId")
                or item.get("participant_id")
                or ""
            ).strip()
            if not uid:
                raise InvalidParticipantStateError("Participant record is missing user_id.")

            if uid == EVENT_META_USER_ID:
                raw_org = (
                    item.get("organizer_id")
                    or item.get("organizerId")
                    or item.get("creator_id")
                    or item.get("createdBy")
                )
                if authoritative_organizer_id is None and isinstance(raw_org, str) and raw_org.strip():
                    authoritative_organizer_id = raw_org.strip()
                if event_status is None and isinstance(item.get("status"), str):
                    event_status = str(item["status"]).strip().upper()
                if (
                    bool(item.get("is_drawn"))
                    or str(item.get("draw_status") or "").upper() in DRAWN_EVENT_STATUSES
                ):
                    event_marked_drawn = True
                restricted_pairs.extend(_extract_restricted_pairs_from_item(item))
                continue

            if is_reserved_id(uid):
                raise InvalidParticipantStateError(
                    f"Participant ID '{uid}' collides with a reserved internal identifier."
                )

            participant = self._parse_participant_item(uid, item, authoritative_organizer_id)
            all_participants.append(participant)
            if participant.status in ELIGIBLE_STATUSES:
                active_participants.append(participant)

        return LoadedEventContext(
            all_participants=all_participants,
            active_participants=active_participants,
            restricted_pairs=restricted_pairs,
            authoritative_organizer_id=authoritative_organizer_id,
            event_status=event_status,
            event_marked_drawn=event_marked_drawn,
        )

    def _load_single_table_context(self, event_id: str) -> LoadedEventContext:
        pk = self._event_pk(event_id)
        items: List[Dict[str, Any]] = []
        last_key: Optional[Dict[str, Any]] = None

        while True:
            query_kwargs: Dict[str, Any] = {
                "ConsistentRead": True,
            }
            if Key is not None:
                query_kwargs["KeyConditionExpression"] = Key("PK").eq(pk)
            else:  # pragma: no cover
                query_kwargs["KeyConditionExpression"] = {"PK": pk}
            if last_key:
                query_kwargs["ExclusiveStartKey"] = last_key
            response = self.single_table.query(**query_kwargs)
            items.extend(response.get("Items", []))
            last_key = response.get("LastEvaluatedKey")
            if not last_key:
                break

        metadata_item: Optional[Mapping[str, Any]] = None
        participant_items: List[Tuple[str, Mapping[str, Any]]] = []
        restricted_pairs: List[Tuple[str, str]] = []

        for item in items:
            sk = str(item.get("SK") or "")
            if sk == "METADATA":
                metadata_item = item
            elif sk.startswith("PARTICIPANT#"):
                uid = str(item.get("userId") or item.get("user_id") or sk[len("PARTICIPANT#"):]).strip()
                if not uid:
                    raise InvalidParticipantStateError("Participant record is missing userId.")
                if is_reserved_id(uid):
                    raise InvalidParticipantStateError(
                        f"Participant ID '{uid}' collides with a reserved internal identifier."
                    )
                participant_items.append((uid, item))
            elif sk.startswith("EXCLUSION#"):
                giver = str(item.get("giverId") or item.get("giver_id") or "").strip()
                blocked = str(
                    item.get("blockedRecipientId") or item.get("blocked_recipient_id") or ""
                ).strip()
                if giver and blocked:
                    restricted_pairs.append((giver, blocked))

        if metadata_item is None:
            raise EventNotFoundError("Event not found.")

        raw_org = (
            metadata_item.get("organizerId")
            or metadata_item.get("organizer_id")
            or metadata_item.get("createdBy")
            or metadata_item.get("creator_id")
        )
        authoritative_organizer_id = (
            raw_org.strip() if isinstance(raw_org, str) and raw_org.strip() else None
        )
        raw_status = metadata_item.get("status")
        event_status = (
            raw_status.strip().upper() if isinstance(raw_status, str) and raw_status.strip() else None
        )
        raw_version = metadata_item.get("version")
        event_version = int(raw_version) if isinstance(raw_version, int) else None
        self._cached_event_version[event_id] = event_version

        draw_status_val = str(
            metadata_item.get("drawStatus") or metadata_item.get("draw_status") or ""
        ).strip().upper()
        event_marked_drawn = (
            event_status in DRAWN_EVENT_STATUSES
            or draw_status_val in DRAWN_EVENT_STATUSES
            or bool(metadata_item.get("is_drawn"))
        )
        restricted_pairs.extend(_extract_restricted_pairs_from_item(metadata_item))

        all_participants: List[Participant] = []
        active_participants: List[Participant] = []
        for uid, item in participant_items:
            participant = self._parse_participant_item(uid, item, authoritative_organizer_id)
            all_participants.append(participant)
            if participant.status in ELIGIBLE_STATUSES:
                active_participants.append(participant)

        return LoadedEventContext(
            all_participants=all_participants,
            active_participants=active_participants,
            restricted_pairs=restricted_pairs,
            authoritative_organizer_id=authoritative_organizer_id,
            event_status=event_status,
            event_marked_drawn=event_marked_drawn,
            event_version=event_version,
        )

    @staticmethod
    def _parse_participant_item(
        uid: str,
        item: Mapping[str, Any],
        authoritative_organizer_id: Optional[str],
    ) -> Participant:
        status_raw = str(item.get("status") or "ACTIVE").strip().upper()
        role_raw = str(item.get("role") or "").strip().upper()

        if authoritative_organizer_id is not None:
            is_org = uid == authoritative_organizer_id
        else:
            is_org = bool(item.get("is_organizer")) or role_raw == "ORGANIZER"

        display_name = str(
            item.get("displayName")
            or item.get("display_name")
            or item.get("name")
            or item.get("email")
            or uid
        ).strip()
        email_val = item.get("email")
        email = str(email_val).strip() if isinstance(email_val, str) and email_val.strip() else None

        return Participant(
            user_id=uid,
            display_name=display_name,
            email=email,
            is_organizer=is_org,
            status=status_raw,
            restricted_with=_extract_participant_restrictions(item),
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
        if self._single_table_mode:
            resp = self.single_table.get_item(
                Key={"PK": self._event_pk(event_id), "SK": SINGLE_TABLE_DRAW_META_SK},
                ConsistentRead=True,
            )
            item = resp.get("Item")
            return dict(item) if isinstance(item, Mapping) else None

        resp = self.assignments_table.get_item(
            Key={self._assignments_pk: event_id, self._assignments_sk: DRAW_META_GIVER_ID}
        )
        item = resp.get("Item")
        return dict(item) if isinstance(item, Mapping) else None

    def acquire_draw_lock(self, event_id: str, drawn_by: str) -> str:
        """Atomically acquire an IN_PROGRESS lock (reclaiming stale crashed locks)."""
        now = _utc_now()
        now_iso = now.isoformat().replace("+00:00", "Z")
        stale_before_iso = (
            (now - timedelta(seconds=self._lock_timeout_seconds))
            .isoformat()
            .replace("+00:00", "Z")
        )
        target_table = self.single_table if self._single_table_mode else self.assignments_table
        pk_attr = "PK" if self._single_table_mode else self._assignments_pk
        sk_attr = "SK" if self._single_table_mode else self._assignments_sk
        pk_val = self._event_pk(event_id) if self._single_table_mode else event_id
        sk_val = SINGLE_TABLE_DRAW_META_SK if self._single_table_mode else DRAW_META_GIVER_ID

        lock_item: Dict[str, Any] = {
            pk_attr: pk_val,
            sk_attr: sk_val,
            "item_type": "DRAW_META",
            "status": DrawStatus.IN_PROGRESS.value,
            "drawn_by": drawn_by,
            "started_at": now_iso,
        }
        if self._single_table_mode:
            lock_item["entityType"] = "DRAW_META"
            lock_item["eventId"] = event_id

        try:
            target_table.put_item(
                Item=lock_item,
                ConditionExpression=(
                    f"attribute_not_exists({sk_attr}) "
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
        target_table = self.single_table if self._single_table_mode else self.assignments_table
        key = (
            {"PK": self._event_pk(event_id), "SK": SINGLE_TABLE_DRAW_META_SK}
            if self._single_table_mode
            else {self._assignments_pk: event_id, self._assignments_sk: DRAW_META_GIVER_ID}
        )
        try:
            target_table.delete_item(
                Key=key,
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
        if self._single_table_mode:
            return self._save_single_table_assignments(
                event_id, assignments, drawn_by=drawn_by, completed_at=completed_at
            )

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

    def _save_single_table_assignments(
        self,
        event_id: str,
        assignments: Sequence[Assignment],
        *,
        drawn_by: str,
        completed_at: str,
    ) -> str:
        draw_id = f"draw-{uuid.uuid4().hex[:12]}"
        target_event_status = os.environ.get("DRAWN_EVENT_STATUS", "MATCHED").strip().upper() or "MATCHED"
        pk = self._event_pk(event_id)
        expected_version = self._cached_event_version.get(event_id)

        if len(assignments) <= 48 and self._can_use_transact_write():
            transact_items: List[Dict[str, Any]] = []
            for assignment in assignments:
                fwd_item: Dict[str, Dict[str, str]] = {
                    "PK": {"S": pk},
                    "SK": {"S": f"ASSIGNMENT#{assignment.giver_id}"},
                    "entityType": {"S": "ASSIGNMENT"},
                    "item_type": {"S": "ASSIGNMENT"},
                    "eventId": {"S": event_id},
                    "giverId": {"S": assignment.giver_id},
                    "recipientId": {"S": assignment.recipient_id},
                    "recipientName": {"S": assignment.recipient_name},
                    "drawId": {"S": draw_id},
                    "status": {"S": "ACTIVE"},
                    "assignedAt": {"S": completed_at},
                    "created_at": {"S": completed_at},
                    "updatedAt": {"S": completed_at},
                }
                if assignment.recipient_email:
                    fwd_item["recipientEmail"] = {"S": assignment.recipient_email}

                rev_item: Dict[str, Dict[str, str]] = {
                    "PK": {"S": pk},
                    "SK": {"S": f"RECIPIENT_INDEX#{assignment.recipient_id}"},
                    "entityType": {"S": "RECIPIENT_INDEX"},
                    "item_type": {"S": "RECIPIENT_INDEX"},
                    "eventId": {"S": event_id},
                    "recipientId": {"S": assignment.recipient_id},
                    "giverId": {"S": assignment.giver_id},
                    "drawId": {"S": draw_id},
                    "updatedAt": {"S": completed_at},
                }

                transact_items.append(
                    {
                        "Put": {
                            "TableName": self._single_table_name,
                            "Item": fwd_item,
                            "ConditionExpression": "attribute_not_exists(SK)",
                        }
                    }
                )
                transact_items.append(
                    {
                        "Put": {
                            "TableName": self._single_table_name,
                            "Item": rev_item,
                            "ConditionExpression": "attribute_not_exists(SK)",
                        }
                    }
                )

            transact_items.append(
                {
                    "Update": {
                        "TableName": self._single_table_name,
                        "Key": {"PK": {"S": pk}, "SK": {"S": SINGLE_TABLE_DRAW_META_SK}},
                        "UpdateExpression": (
                            "SET #st = :drawn, drawn_at = :dt, drawn_by = :by, "
                            "participant_count = :cnt, drawId = :draw_id, entityType = :etype, item_type = :itype"
                        ),
                        "ConditionExpression": "#st = :in_progress",
                        "ExpressionAttributeNames": {"#st": "status"},
                        "ExpressionAttributeValues": {
                            ":drawn": {"S": DrawStatus.DRAWN.value},
                            ":dt": {"S": completed_at},
                            ":by": {"S": drawn_by},
                            ":cnt": {"N": str(len(assignments))},
                            ":draw_id": {"S": draw_id},
                            ":etype": {"S": "DRAW_META"},
                            ":itype": {"S": "DRAW_META"},
                            ":in_progress": {"S": DrawStatus.IN_PROGRESS.value},
                        },
                    }
                }
            )

            meta_expr_values: Dict[str, Dict[str, str]] = {
                ":target_status": {"S": target_event_status},
                ":draw_id": {"S": draw_id},
                ":updated_at": {"S": completed_at},
                ":new_ver": {"N": str((expected_version or 1) + 1)},
            }
            meta_condition = "attribute_exists(SK)"
            if expected_version is not None:
                meta_condition += " AND #ver = :expected_ver"
                meta_expr_values[":expected_ver"] = {"N": str(expected_version)}

            transact_items.append(
                {
                    "Update": {
                        "TableName": self._single_table_name,
                        "Key": {"PK": {"S": pk}, "SK": {"S": "METADATA"}},
                        "UpdateExpression": (
                            "SET #st = :target_status, drawId = :draw_id, "
                            "#ver = :new_ver, updatedAt = :updated_at"
                        ),
                        "ConditionExpression": meta_condition,
                        "ExpressionAttributeNames": {"#st": "status", "#ver": "version"},
                        "ExpressionAttributeValues": meta_expr_values,
                    }
                }
            )

            try:
                self.dynamodb_client.transact_write_items(TransactItems=transact_items)
                return completed_at
            except ClientError as exc:
                if _is_conditional_failure(exc):
                    raise AlreadyDrawnError(
                        "Assignments could not be saved because the event or draw state changed concurrently."
                    ) from exc
                raise

        written_sks: List[str] = []
        try:
            for assignment in assignments:
                fwd: Dict[str, Any] = {
                    "PK": pk,
                    "SK": f"ASSIGNMENT#{assignment.giver_id}",
                    "entityType": "ASSIGNMENT",
                    "item_type": "ASSIGNMENT",
                    "eventId": event_id,
                    "giverId": assignment.giver_id,
                    "recipientId": assignment.recipient_id,
                    "recipientName": assignment.recipient_name,
                    "drawId": draw_id,
                    "status": "ACTIVE",
                    "assignedAt": completed_at,
                    "created_at": completed_at,
                    "updatedAt": completed_at,
                }
                if assignment.recipient_email:
                    fwd["recipientEmail"] = assignment.recipient_email

                self.single_table.put_item(
                    Item=fwd,
                    ConditionExpression="attribute_not_exists(SK)",
                )
                written_sks.append(fwd["SK"])

                rev: Dict[str, Any] = {
                    "PK": pk,
                    "SK": f"RECIPIENT_INDEX#{assignment.recipient_id}",
                    "entityType": "RECIPIENT_INDEX",
                    "item_type": "RECIPIENT_INDEX",
                    "eventId": event_id,
                    "recipientId": assignment.recipient_id,
                    "giverId": assignment.giver_id,
                    "drawId": draw_id,
                    "updatedAt": completed_at,
                }
                self.single_table.put_item(
                    Item=rev,
                    ConditionExpression="attribute_not_exists(SK)",
                )
                written_sks.append(rev["SK"])

            self.single_table.update_item(
                Key={"PK": pk, "SK": SINGLE_TABLE_DRAW_META_SK},
                UpdateExpression=(
                    "SET #st = :drawn, drawn_at = :dt, drawn_by = :by, "
                    "participant_count = :cnt, drawId = :draw_id, entityType = :etype, item_type = :itype"
                ),
                ConditionExpression="#st = :in_progress",
                ExpressionAttributeNames={"#st": "status"},
                ExpressionAttributeValues={
                    ":drawn": DrawStatus.DRAWN.value,
                    ":dt": completed_at,
                    ":by": drawn_by,
                    ":cnt": len(assignments),
                    ":draw_id": draw_id,
                    ":etype": "DRAW_META",
                    ":itype": "DRAW_META",
                    ":in_progress": DrawStatus.IN_PROGRESS.value,
                },
            )
            self.single_table.update_item(
                Key={"PK": pk, "SK": "METADATA"},
                UpdateExpression="SET #st = :target_status, drawId = :draw_id, #ver = :new_ver, updatedAt = :updated_at",
                ConditionExpression="attribute_exists(SK)",
                ExpressionAttributeNames={"#st": "status", "#ver": "version"},
                ExpressionAttributeValues={
                    ":target_status": target_event_status,
                    ":draw_id": draw_id,
                    ":new_ver": (expected_version or 1) + 1,
                    ":updated_at": completed_at,
                },
            )
        except Exception as write_exc:
            rollback_errors: List[Exception] = []
            for sk in written_sks:
                try:
                    self.single_table.delete_item(
                        Key={"PK": pk, "SK": sk},
                        ConditionExpression="updatedAt = :dt",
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

        if self._single_table_mode:
            resp = self.single_table.get_item(
                Key={"PK": self._event_pk(event_id), "SK": f"ASSIGNMENT#{caller_user_id}"},
                ConsistentRead=True,
            )
            item = resp.get("Item")
            if not isinstance(item, Mapping):
                return None
            if str(item.get("status") or "ACTIVE").upper() != "ACTIVE":
                return None
            rec_id = item.get("recipientId") or item.get("recipient_id")
            if not isinstance(rec_id, str) or not rec_id.strip():
                return None
            return Assignment(
                event_id=event_id,
                giver_id=caller_user_id,
                recipient_id=rec_id.strip(),
                recipient_name=str(
                    item.get("recipientName") or item.get("recipient_name") or rec_id
                ),
                recipient_email=(
                    str(item.get("recipientEmail") or item.get("recipient_email"))
                    if (item.get("recipientEmail") or item.get("recipient_email"))
                    else None
                ),
                created_at=str(item.get("assignedAt") or item.get("created_at") or ""),
            )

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
    restricted_pairs_or_draw_meta: Any = None,
    draw_meta: Optional[Mapping[str, Any]] = None,
    *,
    is_feasible: bool,
    feasibility_reason: Optional[str],
    event_marked_drawn: bool = False,
) -> EventDrawState:
    """Build safe draw readiness/status metadata without leaking assignment details."""
    resolved_meta = (
        restricted_pairs_or_draw_meta
        if draw_meta is None and (restricted_pairs_or_draw_meta is None or isinstance(restricted_pairs_or_draw_meta, Mapping))
        else draw_meta
    )
    if (resolved_meta and resolved_meta.get("status") == DrawStatus.DRAWN.value) or event_marked_drawn:
        return EventDrawState(
            event_id=event_id,
            status=DrawStatus.DRAWN,
            participant_count=len(active_participants),
            is_ready=True,
            readiness_reason=None,
            drawn_at=str(resolved_meta.get("drawn_at")) if resolved_meta and resolved_meta.get("drawn_at") else None,
            drawn_by=str(resolved_meta.get("drawn_by")) if resolved_meta and resolved_meta.get("drawn_by") else None,
        )

    if resolved_meta and resolved_meta.get("status") == DrawStatus.IN_PROGRESS.value:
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
