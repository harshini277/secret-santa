"""AWS Lambda entrypoint for POST/GET/PUT /events/{eventId}/wishlist."""

from __future__ import annotations

import logging
from typing import Any, Optional

try:
    from .errors import AppError, UnauthorizedError, error_response, json_response
    from .repository import WishlistRepository
    from .service import WishlistService
    from .validation import parse_json_body, validate_event_id, validate_wishlist_payload
except ImportError:  # pragma: no cover
    from errors import AppError, UnauthorizedError, error_response, json_response
    from repository import WishlistRepository
    from service import WishlistService
    from validation import parse_json_body, validate_event_id, validate_wishlist_payload

logger = logging.getLogger(__name__)
logger.setLevel(logging.INFO)


def _extract_authenticated_user_id(event: dict[str, Any]) -> str:
    """Extract caller identity strictly from Cognito JWT authorizer claims."""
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


def handle_request(
    event: dict[str, Any],
    service: WishlistService,
) -> dict[str, Any]:
    try:
        user_id = _extract_authenticated_user_id(event)
        method = _extract_http_method(event)
        path_params = event.get("pathParameters") or {}
        event_id = validate_event_id(path_params.get("eventId"))

        if method == "GET":
            result = service.get_wishlist_dashboard(event_id, user_id)
            return json_response(200, result)

        if method == "POST":
            body = parse_json_body(event.get("body"))
            payload = validate_wishlist_payload(body, allow_expected_version=False)
            result = service.create_wishlist(event_id, user_id, payload)
            return json_response(201, result)

        if method == "PUT":
            body = parse_json_body(event.get("body"))
            payload = validate_wishlist_payload(body, allow_expected_version=True)
            result = service.update_wishlist(event_id, user_id, payload)
            return json_response(200, result)

        return json_response(
            405,
            {
                "error": {
                    "code": "METHOD_NOT_ALLOWED",
                    "message": f"Method {method or 'UNKNOWN'} is not supported on this route.",
                }
            },
        )
    except AppError as err:
        return error_response(err)
    except Exception:  # pragma: no cover - defensive fallback
        logger.exception("Unhandled error in wishlist Lambda")
        return json_response(
            500,
            {
                "error": {
                    "code": "INTERNAL_ERROR",
                    "message": "An unexpected error occurred.",
                }
            },
        )


_DEFAULT_SERVICE: Optional[WishlistService] = None


def lambda_handler(event: dict[str, Any], context: Any) -> dict[str, Any]:
    global _DEFAULT_SERVICE
    if _DEFAULT_SERVICE is None:
        _DEFAULT_SERVICE = WishlistService(WishlistRepository.from_env())
    return handle_request(event, _DEFAULT_SERVICE)
