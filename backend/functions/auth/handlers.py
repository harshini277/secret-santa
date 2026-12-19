"""AWS Lambda entry points for GET /profile and PUT /profile."""

import logging
from typing import Any, Dict, Mapping, Optional

from .auth_claims import extract_authenticated_user
from .exceptions import AppError, MethodNotAllowedError, NotFoundError
from .profile_service import ProfileService
from .repository import DynamoDBUserRepository
from .responses import error_response, options_response, success_response

logger = logging.getLogger(__name__)
logger.setLevel(logging.INFO)

_DEFAULT_SERVICE: Optional[ProfileService] = None


def _get_service(service: Optional[ProfileService] = None) -> ProfileService:
    global _DEFAULT_SERVICE
    if service is not None:
        return service
    if _DEFAULT_SERVICE is None:
        _DEFAULT_SERVICE = ProfileService(DynamoDBUserRepository())
    return _DEFAULT_SERVICE


def _extract_method(event: Mapping[str, Any]) -> str:
    request_context = event.get("requestContext")
    if isinstance(request_context, Mapping):
        http_info = request_context.get("http")
        if isinstance(http_info, Mapping) and http_info.get("method"):
            return str(http_info["method"]).upper()
    return str(event.get("httpMethod") or "").upper()


def _extract_path(event: Mapping[str, Any]) -> str:
    raw_path = event.get("rawPath") or event.get("path") or ""
    path = str(raw_path).rstrip("/")
    return path or "/"


def _handle_request(
    action: str,
    event: Mapping[str, Any],
    *,
    service: Optional[ProfileService] = None,
) -> Dict[str, Any]:
    """Execute a profile request with strict error handling and token-safe logging."""
    method = _extract_method(event)
    path = _extract_path(event)

    try:
        user = extract_authenticated_user(event)
        profile_service = _get_service(service)

        if action == "get":
            profile = profile_service.get_profile(user)
            logger.info("Profile retrieved route=%s status=200", path)
            return success_response(200, profile.to_dict())

        if action == "put":
            profile = profile_service.update_profile(
                user,
                event.get("body"),
                is_base64_encoded=bool(event.get("isBase64Encoded", False)),
            )
            logger.info("Profile updated route=%s status=200", path)
            return success_response(200, profile.to_dict())

        raise MethodNotAllowedError(f"Unsupported profile action '{action}'.")
    except AppError as exc:
        # Never log Authorization headers, JWT tokens, or raw request payloads.
        logger.warning(
            "Profile request rejected method=%s route=%s status=%s code=%s",
            method,
            path,
            exc.status_code,
            exc.code,
        )
        return error_response(exc)
    except Exception:
        logger.exception(
            "Unexpected error handling profile request method=%s route=%s",
            method,
            path,
        )
        return error_response(AppError("An unexpected internal error occurred."))


def get_profile_handler(
    event: Mapping[str, Any],
    context: Any = None,
    *,
    service: Optional[ProfileService] = None,
) -> Dict[str, Any]:
    """Lambda handler for GET /profile."""
    del context
    if _extract_method(event) == "OPTIONS":
        return options_response()
    return _handle_request("get", event, service=service)


def update_profile_handler(
    event: Mapping[str, Any],
    context: Any = None,
    *,
    service: Optional[ProfileService] = None,
) -> Dict[str, Any]:
    """Lambda handler for PUT /profile."""
    del context
    if _extract_method(event) == "OPTIONS":
        return options_response()
    return _handle_request("put", event, service=service)


def lambda_handler(
    event: Mapping[str, Any],
    context: Any = None,
    *,
    service: Optional[ProfileService] = None,
) -> Dict[str, Any]:
    """Unified API Gateway HTTP API router for /profile endpoints."""
    del context
    method = _extract_method(event)
    path = _extract_path(event)

    if method == "OPTIONS":
        return options_response()

    if not (path == "/profile" or path.endswith("/profile")):
        return error_response(NotFoundError(f"Route '{path}' not found."))

    if method == "GET":
        return _handle_request("get", event, service=service)
    if method == "PUT":
        return _handle_request("put", event, service=service)

    return error_response(
        MethodNotAllowedError(f"Method '{method}' is not allowed on {path}.")
    )
