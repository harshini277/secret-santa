"""Domain models, state enums, and input validators for Secret Santa events."""

from dataclasses import dataclass
from datetime import date, datetime, timezone
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from enum import Enum
import secrets
from typing import Any, Dict, List, Optional

from .exceptions import ValidationError

_INVITE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"


class EventStatus(str, Enum):
    """Lifecycle status of a Secret Santa event."""

    OPEN = "OPEN"
    READY = "READY"
    DRAWN = "DRAWN"
    COMPLETED = "COMPLETED"


class ParticipantRole(str, Enum):
    """Role of a participant inside an event."""

    ORGANIZER = "ORGANIZER"
    PARTICIPANT = "PARTICIPANT"


@dataclass(frozen=True)
class Participant:
    """A participant enrolled in a Secret Santa event."""

    event_id: str
    user_id: str
    display_name: str
    email: str
    role: ParticipantRole
    joined_at: str

    def to_dict(self) -> Dict[str, Any]:
        return {
            "eventId": self.event_id,
            "userId": self.user_id,
            "displayName": self.display_name,
            "email": self.email,
            "role": self.role.value,
            "joinedAt": self.joined_at,
        }


@dataclass(frozen=True)
class EventRecord:
    """Core Secret Santa event entity."""

    event_id: str
    name: str
    description: str
    budget: Decimal
    exchange_date: str
    max_participants: int
    participant_count: int
    status: EventStatus
    organizer_id: str
    invite_code: str
    created_at: str
    updated_at: str

    def to_dict(self, *, participants: Optional[List[Participant]] = None) -> Dict[str, Any]:
        payload: Dict[str, Any] = {
            "eventId": self.event_id,
            "name": self.name,
            "description": self.description,
            "budget": self.budget,
            "exchangeDate": self.exchange_date,
            "maxParticipants": self.max_participants,
            "participantCount": self.participant_count,
            "status": self.status.value,
            "organizerId": self.organizer_id,
            "inviteCode": self.invite_code,
            "createdAt": self.created_at,
            "updatedAt": self.updated_at,
        }
        if participants is not None:
            payload["participants"] = [participant.to_dict() for participant in participants]
        return payload


def utc_now_iso() -> str:
    """Return current UTC timestamp in ISO-8601 format."""
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


def generate_invite_code() -> str:
    """Generate a cryptographically secure, human-friendly invite code."""
    part1 = "".join(secrets.choice(_INVITE_ALPHABET) for _ in range(4))
    part2 = "".join(secrets.choice(_INVITE_ALPHABET) for _ in range(4))
    return f"SANTA-{part1}-{part2}"


def normalize_invite_code(raw_code: Any) -> str:
    """Normalize an invite code for comparison."""
    if not isinstance(raw_code, str):
        raise ValidationError("Invitation code must be a string.", details={"field": "inviteCode"})
    cleaned = raw_code.strip().upper()
    if not cleaned:
        raise ValidationError("Invitation code is required.", details={"field": "inviteCode"})
    return cleaned


def validate_event_name(raw_name: Any) -> str:
    """Validate and normalize event name."""
    if not isinstance(raw_name, str):
        raise ValidationError("Event name must be a string.", details={"field": "name"})
    cleaned = raw_name.strip()
    if len(cleaned) < 3 or len(cleaned) > 100:
        raise ValidationError(
            "Event name must be between 3 and 100 characters.",
            details={"field": "name"},
        )
    return cleaned


def validate_description(raw_description: Any) -> str:
    """Validate and normalize event description."""
    if raw_description is None:
        return ""
    if not isinstance(raw_description, str):
        raise ValidationError(
            "Event description must be a string.",
            details={"field": "description"},
        )
    cleaned = raw_description.strip()
    if len(cleaned) > 1000:
        raise ValidationError(
            "Event description cannot exceed 1000 characters.",
            details={"field": "description"},
        )
    return cleaned


def validate_budget(raw_budget: Any, *, max_budget: int = 100_000) -> Decimal:
    """Validate positive gift budget and quantize to two decimal places."""
    if raw_budget is None or isinstance(raw_budget, bool):
        raise ValidationError("Gift budget is required.", details={"field": "budget"})
    try:
        budget = Decimal(str(raw_budget))
    except (InvalidOperation, ValueError) as exc:
        raise ValidationError(
            "Gift budget must be a valid number.",
            details={"field": "budget"},
        ) from exc

    if not budget.is_finite():
        raise ValidationError("Gift budget must be a finite number.", details={"field": "budget"})
    if budget <= Decimal("0"):
        raise ValidationError(
            "Gift budget must be greater than 0.",
            details={"field": "budget"},
        )
    if budget > Decimal(max_budget):
        raise ValidationError(
            f"Gift budget cannot exceed {max_budget}.",
            details={"field": "budget"},
        )
    return budget.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def validate_exchange_date(raw_date: Any, *, today: Optional[date] = None) -> str:
    """Validate ISO YYYY-MM-DD exchange date and ensure it is not in the past."""
    if not isinstance(raw_date, str):
        raise ValidationError(
            "Exchange date must be an ISO date string (YYYY-MM-DD).",
            details={"field": "exchangeDate"},
        )
    cleaned = raw_date.strip()
    try:
        parsed = date.fromisoformat(cleaned)
    except ValueError as exc:
        raise ValidationError(
            "Exchange date must use YYYY-MM-DD format.",
            details={"field": "exchangeDate"},
        ) from exc

    reference_today = today or datetime.now(timezone.utc).date()
    if parsed < reference_today:
        raise ValidationError(
            "Exchange date cannot be in the past.",
            details={"field": "exchangeDate"},
        )
    return parsed.isoformat()


def validate_max_participants(
    raw_value: Any,
    *,
    min_allowed: int = 3,
    max_limit: int = 500,
) -> int:
    """Validate maximum participants as an integer within bounds."""
    if raw_value is None or isinstance(raw_value, bool):
        raise ValidationError(
            "Maximum participants is required.",
            details={"field": "maxParticipants"},
        )
    try:
        if isinstance(raw_value, float) and not raw_value.is_integer():
            raise ValueError("Non-integer float")
        value = int(raw_value)
    except (TypeError, ValueError) as exc:
        raise ValidationError(
            "Maximum participants must be a whole number.",
            details={"field": "maxParticipants"},
        ) from exc

    if value < min_allowed:
        raise ValidationError(
            f"Maximum participants must be at least {min_allowed}.",
            details={"field": "maxParticipants"},
        )
    if value > max_limit:
        raise ValidationError(
            f"Maximum participants cannot exceed {max_limit}.",
            details={"field": "maxParticipants"},
        )
    return value


def validate_status(raw_status: Any) -> EventStatus:
    """Parse and validate EventStatus string."""
    if not isinstance(raw_status, str):
        raise ValidationError("Status must be a string.", details={"field": "status"})
    try:
        return EventStatus(raw_status.strip().upper())
    except ValueError as exc:
        valid = ", ".join(status.value for status in EventStatus)
        raise ValidationError(
            f"Invalid status. Allowed values: {valid}.",
            details={"field": "status"},
        ) from exc
