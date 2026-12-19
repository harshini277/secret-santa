"""Domain models and exceptions for the Secret Santa matching module."""

from __future__ import annotations

from dataclasses import dataclass, field
from enum import Enum
from typing import Optional

RESERVED_PREFIX = "__"
DRAW_META_GIVER_ID = "__DRAW_META__"
EVENT_META_USER_ID = "__EVENT_META__"
RESERVED_GIVER_IDS = frozenset({DRAW_META_GIVER_ID, EVENT_META_USER_ID})


def is_reserved_id(identifier: str) -> bool:
    """Return True if an identifier uses the internal sentinel namespace."""
    stripped = identifier.strip()
    return stripped in RESERVED_GIVER_IDS or stripped.startswith(RESERVED_PREFIX)


class DrawStatus(str, Enum):
    """Lifecycle status of an event's Secret Santa draw."""

    NOT_DRAWN = "NOT_DRAWN"
    IN_PROGRESS = "IN_PROGRESS"
    DRAWN = "DRAWN"


@dataclass(frozen=True)
class Participant:
    """Represents a participant in a Secret Santa event."""

    user_id: str
    display_name: str
    email: Optional[str] = None
    is_organizer: bool = False
    status: str = "ACTIVE"
    restricted_with: tuple[str, ...] = field(default_factory=tuple)


@dataclass(frozen=True)
class Assignment:
    """Represents a single Secret Santa assignment from giver to recipient."""

    event_id: str
    giver_id: str
    recipient_id: str
    recipient_name: str
    recipient_email: Optional[str] = None
    created_at: str = ""


@dataclass(frozen=True)
class EventDrawState:
    """Summary metadata for an event's matching state (never exposes full assignments)."""

    event_id: str
    status: DrawStatus
    participant_count: int
    is_ready: bool
    readiness_reason: Optional[str] = None
    drawn_at: Optional[str] = None
    drawn_by: Optional[str] = None


class MatchingError(Exception):
    """Base domain error for matching operations."""

    status_code: int = 400
    error_code: str = "MATCHING_ERROR"

    def __init__(
        self,
        message: str,
        *,
        status_code: Optional[int] = None,
        error_code: Optional[str] = None,
    ) -> None:
        super().__init__(message)
        if status_code is not None:
            self.status_code = status_code
        if error_code is not None:
            self.error_code = error_code


class AuthenticationError(MatchingError):
    """Raised when Cognito JWT identity cannot be verified."""

    status_code = 401
    error_code = "UNAUTHORIZED"


class UnauthorizedOrganizerError(MatchingError):
    """Raised when a non-organizer attempts to generate assignments."""

    status_code = 403
    error_code = "FORBIDDEN_ORGANIZER_ONLY"


class ParticipantNotFoundError(MatchingError):
    """Raised when the authenticated user is not an active participant in the event."""

    status_code = 403
    error_code = "NOT_EVENT_PARTICIPANT"


class EventNotFoundError(MatchingError):
    """Raised when the target event does not exist."""

    status_code = 404
    error_code = "EVENT_NOT_FOUND"


class InvalidEventStateError(MatchingError):
    """Raised when an event is cancelled, closed, or otherwise ineligible for a draw."""

    status_code = 409
    error_code = "INVALID_EVENT_STATE"


class InsufficientParticipantsError(MatchingError):
    """Raised when fewer than two eligible participants exist."""

    status_code = 400
    error_code = "INSUFFICIENT_PARTICIPANTS"


class InvalidParticipantStateError(MatchingError):
    """Raised when participant data is malformed, reserved, or contains duplicates."""

    status_code = 400
    error_code = "INVALID_PARTICIPANTS"


class ImpossibleMatchingError(MatchingError):
    """Raised when constraints make a valid Secret Santa assignment impossible."""

    status_code = 422
    error_code = "IMPOSSIBLE_MATCHING"


class AlreadyDrawnError(MatchingError):
    """Raised when assignments have already been generated for an event."""

    status_code = 409
    error_code = "ALREADY_DRAWN"


class ConcurrentDrawError(MatchingError):
    """Raised when another draw generation is currently in progress."""

    status_code = 409
    error_code = "CONCURRENT_DRAW_IN_PROGRESS"


class ValidationError(MatchingError):
    """Raised when request parameters or post-generation validation fails."""

    status_code = 400
    error_code = "VALIDATION_ERROR"
