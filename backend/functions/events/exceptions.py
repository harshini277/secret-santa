"""Domain and HTTP-mapped exceptions for the Event Management module."""

from typing import Any, Dict, Optional


class AppError(Exception):
    """Base application error mapped cleanly to an HTTP response."""

    status_code: int = 500
    code: str = "INTERNAL_ERROR"

    def __init__(
        self,
        message: str,
        *,
        code: Optional[str] = None,
        status_code: Optional[int] = None,
        details: Optional[Dict[str, Any]] = None,
    ) -> None:
        super().__init__(message)
        self.message = message
        if code is not None:
            self.code = code
        if status_code is not None:
            self.status_code = status_code
        self.details = details or {}


class ValidationError(AppError):
    """Raised when request payload or path parameters fail validation."""

    status_code = 400
    code = "VALIDATION_ERROR"


class UnauthorizedError(AppError):
    """Raised when Cognito authorizer claims are missing or invalid."""

    status_code = 401
    code = "UNAUTHORIZED"


class ForbiddenError(AppError):
    """Raised when the authenticated user lacks permission for an operation."""

    status_code = 403
    code = "FORBIDDEN"


class NotFoundError(AppError):
    """Raised when a requested event or membership does not exist."""

    status_code = 404
    code = "NOT_FOUND"


class ConflictError(AppError):
    """Raised on state conflicts (duplicate join, closed event, full event)."""

    status_code = 409
    code = "CONFLICT"
