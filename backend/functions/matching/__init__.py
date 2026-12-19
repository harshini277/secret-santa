"""Smart Secret Santa Matching Module."""

from .algorithm import generate_assignments, validate_matching
from .auth import extract_authenticated_user_id
from .handlers import generate_handler, get_my_assignment_handler, lambda_handler
from .models import (
    Assignment,
    DrawStatus,
    EventDrawState,
    MatchingError,
    Participant,
)

__all__ = [
    "Assignment",
    "DrawStatus",
    "EventDrawState",
    "MatchingError",
    "Participant",
    "extract_authenticated_user_id",
    "generate_assignments",
    "generate_handler",
    "get_my_assignment_handler",
    "lambda_handler",
    "validate_matching",
]
