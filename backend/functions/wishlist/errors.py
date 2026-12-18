"""Typed domain errors and API Gateway HTTP API response helpers."""

from __future__ import annotations

import json
from typing import Any, Optional


class AppError(Exception):
    """Base application error mapped to the shared API error envelope."""

    def __init__(
        self,
        status_code: int,
        code: str,
        message: str,
        details: Optional[list[dict[str, str]]] = None,
    ) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.code = code
        self.message = message
        self.details = details


class UnauthorizedError(AppError):
    def __init__(self, message: str = "Authentication required.") -> None:
        super().__init__(401, "UNAUTHORIZED", message)


class ForbiddenError(AppError):
    def __init__(self, message: str = "You do not have permission to perform this action.") -> None:
        super().__init__(403, "FORBIDDEN", message)


class NotFoundError(AppError):
    def __init__(self, message: str = "Requested resource was not found.") -> None:
        super().__init__(404, "NOT_FOUND", message)


class ValidationError(AppError):
    def __init__(
        self,
        message: str = "Invalid request data.",
        details: Optional[list[dict[str, str]]] = None,
    ) -> None:
        super().__init__(400, "VALIDATION_ERROR", message, details)


class ConflictError(AppError):
    def __init__(self, message: str = "Request conflicts with current resource state.") -> None:
        super().__init__(409, "CONFLICT", message)


def json_response(status_code: int, body: dict[str, Any]) -> dict[str, Any]:
    return {
        "statusCode": status_code,
        "headers": {
            "Content-Type": "application/json",
            "Cache-Control": "no-store",
        },
        "body": json.dumps(body),
    }


def error_response(err: AppError) -> dict[str, Any]:
    error_body: dict[str, Any] = {
        "code": err.code,
        "message": err.message,
    }
    if err.details:
        error_body["details"] = err.details
    return json_response(err.status_code, {"error": error_body})
