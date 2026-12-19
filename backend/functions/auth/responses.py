"""HTTP response formatting and JSON serialization utilities."""

import json
from typing import Any, Dict, Optional

from .config import get_settings
from .exceptions import AppError


def _cors_headers(allowed_origin: Optional[str] = None) -> Dict[str, str]:
    origin = allowed_origin or get_settings().allowed_origin
    return {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": origin,
        "Access-Control-Allow-Headers": "Content-Type,Authorization",
        "Access-Control-Allow-Methods": "GET,PUT,OPTIONS",
    }


def success_response(
    status_code: int,
    data: Any,
    *,
    allowed_origin: Optional[str] = None,
) -> Dict[str, Any]:
    """Build a standardized API Gateway HTTP API JSON success response."""
    return {
        "statusCode": status_code,
        "headers": _cors_headers(allowed_origin),
        "body": json.dumps(data) if data is not None else "",
    }


def error_response(
    error: AppError,
    *,
    allowed_origin: Optional[str] = None,
) -> Dict[str, Any]:
    """Build a standardized API Gateway HTTP API JSON error response."""
    payload: Dict[str, Any] = {
        "error": {
            "code": error.code,
            "message": error.message,
        }
    }
    if error.details:
        payload["error"]["details"] = error.details

    return {
        "statusCode": error.status_code,
        "headers": _cors_headers(allowed_origin),
        "body": json.dumps(payload),
    }


def options_response(*, allowed_origin: Optional[str] = None) -> Dict[str, Any]:
    """Build a CORS preflight response."""
    return {
        "statusCode": 204,
        "headers": _cors_headers(allowed_origin),
        "body": "",
    }
