"""Domain and HTTP-mapped exceptions for the Auth & User Profile module."""

from typing import Any, Dict, Optional


class AppError(Exception):
    """Base application error mapped cleanly to an HTTP JSON response."""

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
    """Raised when request payload or profile fields fail validation."""

    status_code = 400
    code = "VALIDATION_ERROR"


class UnauthorizedError(AppError):
    """Raised when Cognito JWT authorizer claims are missing or invalid."""

    status_code = 401
    code = "UNAUTHORIZED"


class ForbiddenError(AppError):
    """Raised when a user attempts to access or modify another user's profile."""

    status_code = 403
    code = "FORBIDDEN"


class NotFoundError(AppError):
    """Raised when a user profile record does not exist."""

    status_code = 404
    code = "NOT_FOUND"


class ConflictError(AppError):
    """Raised when a conditional write conflicts with existing state."""

    status_code = 409
    code = "CONFLICT"


class MethodNotAllowedError(AppError):
    """Raised when an unsupported HTTP method is invoked."""

    status_code = 405
    code = "METHOD_NOT_ALLOWED"
