"""HTTP response formatting and JSON serialization utilities."""

from decimal import Decimal
import json
from typing import Any, Dict, Optional

from .config import get_settings
from .exceptions import AppError


def _json_default(value: Any) -> Any:
    if isinstance(value, Decimal):
        return int(value) if value == value.to_integral_value() else float(value)
    raise TypeError(f"Object of type {type(value).__name__} is not JSON serializable")


def _cors_headers(allowed_origin: Optional[str] = None) -> Dict[str, str]:
    origin = allowed_origin or get_settings().allowed_origin
    return {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": origin,
        "Access-Control-Allow-Headers": "Content-Type,Authorization",
        "Access-Control-Allow-Methods": "GET,POST,PATCH,OPTIONS",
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
        "body": json.dumps(data, default=_json_default),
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
        "body": json.dumps(payload, default=_json_default),
    }
