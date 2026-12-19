"""Business logic and authorization enforcement for Secret Santa events."""

from datetime import date
import hmac
from typing import Any, Dict, List, Optional
import uuid

from .auth import AuthenticatedUser
from .config import Settings, get_settings
from .exceptions import ConflictError, ForbiddenError, NotFoundError, ValidationError
from .models import (
    EventRecord,
    EventStatus,
    Participant,
    ParticipantRole,
    generate_invite_code,
    normalize_invite_code,
    utc_now_iso,
    validate_budget,
    validate_description,
    validate_event_name,
    validate_exchange_date,
    validate_max_participants,
    validate_status,
)
from .repository import EventRepositoryProtocol


class EventService:
    """Application service handling event lifecycle, authorization, and validation."""

    def __init__(
        self,
        repository: EventRepositoryProtocol,
        settings: Optional[Settings] = None,
    ) -> None:
        self._repo = repository
        self._settings = settings or get_settings()

    def create_event(
        self,
        user: AuthenticatedUser,
        payload: Dict[str, Any],
        *,
        today: Optional[date] = None,
    ) -> Dict[str, Any]:
        """Create a new Secret Santa event and enroll the caller as organizer."""
        name = validate_event_name(payload.get("name"))
        description = validate_description(payload.get("description"))
        budget = validate_budget(
            payload.get("budget"), max_budget=self._settings.max_budget_limit
        )
        exchange_date = validate_exchange_date(payload.get("exchangeDate"), today=today)
        max_participants = validate_max_participants(
            payload.get("maxParticipants"),
            min_allowed=self._settings.min_participants_for_draw,
            max_limit=self._settings.max_participants_limit,
        )

        now = utc_now_iso()
        event_id = f"evt_{uuid.uuid4().hex[:12]}"
        invite_code = generate_invite_code()

        event = EventRecord(
            event_id=event_id,
            name=name,
            description=description,
            budget=budget,
            exchange_date=exchange_date,
            max_participants=max_participants,
            participant_count=1,
            status=EventStatus.OPEN,
            organizer_id=user.user_id,
            invite_code=invite_code,
            created_at=now,
            updated_at=now,
        )
        organizer = Participant(
            event_id=event_id,
            user_id=user.user_id,
            display_name=user.display_name,
            email=user.email,
            role=ParticipantRole.ORGANIZER,
            joined_at=now,
        )

        self._repo.create_event(event, organizer)
        return event.to_dict(participants=[organizer])

    def list_my_events(self, user: AuthenticatedUser) -> Dict[str, Any]:
        """Return all events where the authenticated user is a participant or organizer."""
        events = self._repo.list_events_for_user(user.user_id)
        return {"events": [event.to_dict() for event in events]}

    def get_event(self, user: AuthenticatedUser, event_id: str) -> Dict[str, Any]:
        """Fetch an event and its participants if the caller is enrolled."""
        cleaned_id = _validate_event_id(event_id)
        fetched = self._repo.get_event_with_participants(cleaned_id)
        if fetched is None:
            raise NotFoundError("Event not found.")

        event, participants = fetched
        if not any(p.user_id == user.user_id for p in participants):
            raise ForbiddenError("You do not have access to this event.")

        return event.to_dict(participants=participants)

    def update_event(
        self,
        user: AuthenticatedUser,
        event_id: str,
        payload: Dict[str, Any],
        *,
        today: Optional[date] = None,
    ) -> Dict[str, Any]:
        """Allow only the organizer to update event settings or lifecycle state."""
        cleaned_id = _validate_event_id(event_id)
        fetched = self._repo.get_event_with_participants(cleaned_id)
        if fetched is None:
            raise NotFoundError("Event not found.")

        event, participants = fetched
        if event.organizer_id != user.user_id:
            raise ForbiddenError("Only the event organizer can update event settings.")

        if not payload:
            raise ValidationError("At least one field must be provided for update.")

        editable_fields = {"name", "description", "budget", "exchangeDate", "maxParticipants"}
        has_editable_changes = any(field in payload for field in editable_fields)

        if event.status in (EventStatus.DRAWN, EventStatus.COMPLETED) and has_editable_changes:
            raise ConflictError(
                f"Event details cannot be modified while status is {event.status.value}.",
                code="EVENT_LOCKED",
            )

        updates: Dict[str, Any] = {}

        if "name" in payload:
            updates["name"] = validate_event_name(payload["name"])
        if "description" in payload:
            updates["description"] = validate_description(payload["description"])
        if "budget" in payload:
            updates["budget"] = validate_budget(
                payload["budget"], max_budget=self._settings.max_budget_limit
            )
        if "exchangeDate" in payload:
            updates["exchangeDate"] = validate_exchange_date(
                payload["exchangeDate"], today=today
            )
        if "maxParticipants" in payload:
            max_participants = validate_max_participants(
                payload["maxParticipants"],
                min_allowed=self._settings.min_participants_for_draw,
                max_limit=self._settings.max_participants_limit,
            )
            if max_participants < event.participant_count:
                raise ValidationError(
                    "Maximum participants cannot be less than current participant count "
                    f"({event.participant_count}).",
                    details={"field": "maxParticipants"},
                )
            updates["maxParticipants"] = max_participants

        if "status" in payload:
            next_status = validate_status(payload["status"])
            _validate_status_transition(
                event.status,
                next_status,
                participant_count=event.participant_count,
                min_participants=self._settings.min_participants_for_draw,
            )
            updates["status"] = next_status.value

        if not updates:
            raise ValidationError("No supported update fields were provided.")

        updated_event = self._repo.update_event(
            cleaned_id,
            organizer_id=user.user_id,
            updates=updates,
            updated_at=utc_now_iso(),
        )
        return updated_event.to_dict(participants=participants)

    def join_event(
        self,
        user: AuthenticatedUser,
        event_id: str,
        payload: Dict[str, Any],
    ) -> Dict[str, Any]:
        """Validate invite code and join an OPEN Secret Santa event."""
        invite_code = normalize_invite_code(payload.get("inviteCode"))

        if event_id:
            cleaned_id = _validate_event_id(event_id)
        else:
            resolved_id = self._repo.get_event_by_invite_code(invite_code)
            if not resolved_id:
                raise ForbiddenError("Invalid invitation code.", code="INVALID_INVITE_CODE")
            cleaned_id = resolved_id

        fetched = self._repo.get_event_with_participants(cleaned_id)
        if fetched is None:
            raise NotFoundError("Event not found.")

        event, participants = fetched

        if not hmac.compare_digest(event.invite_code.upper(), invite_code):
            raise ForbiddenError("Invalid invitation code.", code="INVALID_INVITE_CODE")

        if any(p.user_id == user.user_id for p in participants):
            raise ConflictError(
                "You have already joined this event.",
                code="ALREADY_JOINED",
            )

        if event.status != EventStatus.OPEN:
            raise ConflictError(
                f"This event is closed for joining (current status: {event.status.value}).",
                code="EVENT_CLOSED",
            )

        if event.participant_count >= event.max_participants:
            raise ConflictError(
                "This event has reached its maximum participant limit.",
                code="EVENT_FULL",
            )

        now = utc_now_iso()
        new_participant = Participant(
            event_id=cleaned_id,
            user_id=user.user_id,
            display_name=user.display_name,
            email=user.email,
            role=ParticipantRole.PARTICIPANT,
            joined_at=now,
        )

        self._repo.join_event(
            event_id=cleaned_id,
            participant=new_participant,
            invite_code=event.invite_code,
            updated_at=now,
        )

        refreshed = self._repo.get_event_with_participants(cleaned_id)
        if refreshed is None:
            raise NotFoundError("Event not found.")
        updated_event, updated_participants = refreshed
        return updated_event.to_dict(participants=updated_participants)

    def leave_event(self, user: AuthenticatedUser, event_id: str) -> Dict[str, Any]:
        """Allow a non-organizer participant to leave an OPEN or READY event."""
        cleaned_id = _validate_event_id(event_id)
        fetched = self._repo.get_event_with_participants(cleaned_id)
        if fetched is None:
            raise NotFoundError("Event not found.")

        event, participants = fetched
        membership = next((p for p in participants if p.user_id == user.user_id), None)
        if membership is None:
            raise ForbiddenError("You are not a participant in this event.")

        if event.organizer_id == user.user_id or membership.role == ParticipantRole.ORGANIZER:
            raise ConflictError(
                "Event organizers cannot leave their own event.",
                code="ORGANIZER_CANNOT_LEAVE",
            )

        if event.status in (EventStatus.DRAWN, EventStatus.COMPLETED):
            raise ConflictError(
                f"Cannot leave an event after names have been drawn (status: {event.status.value}).",
                code="EVENT_LOCKED",
            )

        remaining_count = event.participant_count - 1
        revert_to_open = (
            event.status == EventStatus.READY
            and remaining_count < self._settings.min_participants_for_draw
        )

        updated_event = self._repo.leave_event(
            event_id=cleaned_id,
            user_id=user.user_id,
            updated_at=utc_now_iso(),
            revert_to_open=revert_to_open,
        )
        return {
            "message": "You have left the event.",
            "eventId": updated_event.event_id,
            "participantCount": updated_event.participant_count,
            "status": updated_event.status.value,
        }


def _validate_event_id(raw_event_id: Any) -> str:
    if not isinstance(raw_event_id, str) or not raw_event_id.strip():
        raise ValidationError("Event ID is required.", details={"field": "eventId"})
    cleaned = raw_event_id.strip()
    if len(cleaned) > 64 or "/" in cleaned or "#" in cleaned:
        raise ValidationError("Invalid Event ID format.", details={"field": "eventId"})
    return cleaned


def _validate_status_transition(
    current: EventStatus,
    target: EventStatus,
    *,
    participant_count: int,
    min_participants: int,
) -> None:
    if current == target:
        return

    allowed: Dict[EventStatus, List[EventStatus]] = {
        EventStatus.OPEN: [EventStatus.READY],
        EventStatus.READY: [EventStatus.OPEN],
        EventStatus.DRAWN: [EventStatus.COMPLETED],
        EventStatus.COMPLETED: [],
    }
    if target not in allowed[current]:
        raise ConflictError(
            f"Cannot transition event status from {current.value} to {target.value}.",
            code="INVALID_STATUS_TRANSITION",
        )

    if target == EventStatus.READY and participant_count < min_participants:
        raise ConflictError(
            f"At least {min_participants} participants are required to mark an event READY.",
            code="INSUFFICIENT_PARTICIPANTS",
        )
