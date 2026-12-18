"""AWS Lambda entrypoint for POST /events/{eventId}/withdraw."""

from __future__ import annotations

import logging
from typing import Any, Optional

try:
    from .errors import AppError, UnauthorizedError, error_response, json_response
    from .matching_adapter import MatchingAdapter
    from .repository import DropoutRepository
    from .service import DropoutService
    from .validation import parse_withdraw_reason, validate_event_id
except ImportError:  # pragma: no cover
    from errors import AppError, UnauthorizedError, error_response, json_response
    from matching_adapter import MatchingAdapter
    from repository import DropoutRepository
    from service import DropoutService
    from validation import parse_withdraw_reason, validate_event_id

logger = logging.getLogger(__name__)
logger.setLevel(logging.INFO)


def _extract_authenticated_user_id(event: dict[str, Any]) -> str:
    claims = (
        event.get("requestContext", {})
        .get("authorizer", {})
        .get("jwt", {})
        .get("claims", {})
    )
    sub = claims.get("sub") if isinstance(claims, dict) else None
    if not isinstance(sub, str) or not sub.strip():
        raise UnauthorizedError("Missing authenticated Cognito user claim.")
    return sub.strip()


def _extract_http_method(event: dict[str, Any]) -> str:
    http = event.get("requestContext", {}).get("http", {})
    method = http.get("method") or event.get("httpMethod") or ""
    return str(method).upper()


def handle_request(event: dict[str, Any], service: DropoutService) -> dict[str, Any]:
    try:
        user_id = _extract_authenticated_user_id(event)
        method = _extract_http_method(event)
        if method != "POST":
            return json_response(
                405,
                {
                    "error": {
                        "code": "METHOD_NOT_ALLOWED",
                        "message": f"Method {method or 'UNKNOWN'} is not supported on this route.",
                    }
                },
            )

        path_params = event.get("pathParameters") or {}
        event_id = validate_event_id(path_params.get("eventId"))
        reason = parse_withdraw_reason(event.get("body"))
        result = service.withdraw(event_id, user_id, reason=reason)
        return json_response(200, result)
    except AppError as err:
        return error_response(err)
    except Exception:  # pragma: no cover - defensive fallback
        logger.exception("Unhandled error in dropout Lambda")
        return json_response(
            500,
            {
                "error": {
                    "code": "INTERNAL_ERROR",
                    "message": "An unexpected error occurred.",
                }
            },
        )


_DEFAULT_SERVICE: Optional[DropoutService] = None


def lambda_handler(event: dict[str, Any], context: Any) -> dict[str, Any]:
    global _DEFAULT_SERVICE
    if _DEFAULT_SERVICE is None:
        # Integration PR: pass Member 3's concrete matcher into MatchingAdapter(...)
        _DEFAULT_SERVICE = DropoutService(
            repository=DropoutRepository.from_env(),
            matching_adapter=MatchingAdapter(),
        )
    return handle_request(event, _DEFAULT_SERVICE)
