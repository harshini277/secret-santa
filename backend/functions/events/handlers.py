"""AWS Lambda handlers for Secret Santa Sorted Event Management."""

import json
import logging
from typing import Any, Callable, Dict, Optional

from .auth import extract_authenticated_user
from .exceptions import AppError, NotFoundError, ValidationError
from .repository import DynamoDBEventRepository, EventRepositoryProtocol
from .responses import error_response, success_response
from .service import EventService

logger = logging.getLogger(__name__)
logger.setLevel(logging.INFO)

_DEFAULT_SERVICE: Optional[EventService] = None


def _get_service(service: Optional[EventService] = None) -> EventService:
    global _DEFAULT_SERVICE
    if service is not None:
        return service
    if _DEFAULT_SERVICE is None:
        repo: EventRepositoryProtocol = DynamoDBEventRepository()
        _DEFAULT_SERVICE = EventService(repo)
    return _DEFAULT_SERVICE


def _parse_json_body(event: Dict[str, Any]) -> Dict[str, Any]:
    raw_body = event.get("body")
    if raw_body is None or raw_body == "":
        return {}
    if isinstance(raw_body, dict):
        return raw_body
    if not isinstance(raw_body, str):
        raise ValidationError("Request body must be JSON.")
    try:
        parsed = json.loads(raw_body)
    except json.JSONDecodeError as exc:
        raise ValidationError("Invalid JSON request body.") from exc
    if not isinstance(parsed, dict):
        raise ValidationError("JSON request body must be an object.")
    return parsed


def _get_path_event_id(event: Dict[str, Any]) -> str:
    path_params = event.get("pathParameters") or {}
    if not isinstance(path_params, dict):
        return ""
    return str(path_params.get("eventId") or "").strip()


def _execute(
    event: Dict[str, Any],
    action: Callable[[EventService], Dict[str, Any]],
    *,
    status_code: int = 200,
    service: Optional[EventService] = None,
) -> Dict[str, Any]:
    try:
        resolved_service = _get_service(service)
        result = action(resolved_service)
        return success_response(status_code, result)
    except AppError as exc:
        return error_response(exc)
    except Exception:  # pragma: no cover - defensive catch for unexpected runtime failures
        logger.exception("Unhandled error in event Lambda handler")
        return error_response(AppError("An unexpected internal error occurred."))


def create_event_handler(
    event: Dict[str, Any],
    context: Any = None,
    *,
    service: Optional[EventService] = None,
) -> Dict[str, Any]:
    """Handle POST /events."""
    del context

    def _run(svc: EventService) -> Dict[str, Any]:
        user = extract_authenticated_user(event)
        body = _parse_json_body(event)
        return svc.create_event(user, body)

    return _execute(event, _run, status_code=201, service=service)


def list_events_handler(
    event: Dict[str, Any],
    context: Any = None,
    *,
    service: Optional[EventService] = None,
) -> Dict[str, Any]:
    """Handle GET /events."""
    del context

    def _run(svc: EventService) -> Dict[str, Any]:
        user = extract_authenticated_user(event)
        return svc.list_my_events(user)

    return _execute(event, _run, status_code=200, service=service)


def get_event_handler(
    event: Dict[str, Any],
    context: Any = None,
    *,
    service: Optional[EventService] = None,
) -> Dict[str, Any]:
    """Handle GET /events/{eventId}."""
    del context

    def _run(svc: EventService) -> Dict[str, Any]:
        user = extract_authenticated_user(event)
        event_id = _get_path_event_id(event)
        return svc.get_event(user, event_id)

    return _execute(event, _run, status_code=200, service=service)


def update_event_handler(
    event: Dict[str, Any],
    context: Any = None,
    *,
    service: Optional[EventService] = None,
) -> Dict[str, Any]:
    """Handle PATCH /events/{eventId}."""
    del context

    def _run(svc: EventService) -> Dict[str, Any]:
        user = extract_authenticated_user(event)
        event_id = _get_path_event_id(event)
        body = _parse_json_body(event)
        return svc.update_event(user, event_id, body)

    return _execute(event, _run, status_code=200, service=service)


def join_event_handler(
    event: Dict[str, Any],
    context: Any = None,
    *,
    service: Optional[EventService] = None,
) -> Dict[str, Any]:
    """Handle POST /events/{eventId}/join (and POST /events/join with inviteCode)."""
    del context

    def _run(svc: EventService) -> Dict[str, Any]:
        user = extract_authenticated_user(event)
        event_id = _get_path_event_id(event)
        body = _parse_json_body(event)
        return svc.join_event(user, event_id, body)

    return _execute(event, _run, status_code=200, service=service)


def leave_event_handler(
    event: Dict[str, Any],
    context: Any = None,
    *,
    service: Optional[EventService] = None,
) -> Dict[str, Any]:
    """Handle POST /events/{eventId}/leave."""
    del context

    def _run(svc: EventService) -> Dict[str, Any]:
        user = extract_authenticated_user(event)
        event_id = _get_path_event_id(event)
        return svc.leave_event(user, event_id)

    return _execute(event, _run, status_code=200, service=service)


def lambda_handler(
    event: Dict[str, Any],
    context: Any = None,
    *,
    service: Optional[EventService] = None,
) -> Dict[str, Any]:
    """Unified API Gateway HTTP API v2 router for Event Management routes."""
    http_info = event.get("requestContext", {}).get("http", {})
    method = str(http_info.get("method") or event.get("httpMethod") or "").upper()
    raw_path = str(http_info.get("path") or event.get("rawPath") or event.get("path") or "")
    route_key = str(event.get("routeKey") or "")
    parts = [segment for segment in raw_path.strip("/").split("/") if segment]

    if method == "OPTIONS":
        return success_response(204, {})

    if route_key == "POST /events" or (method == "POST" and parts == ["events"]):
        return create_event_handler(event, context, service=service)

    if route_key == "GET /events" or (method == "GET" and parts == ["events"]):
        return list_events_handler(event, context, service=service)

    if route_key == "POST /events/join" or (method == "POST" and parts == ["events", "join"]):
        return join_event_handler(event, context, service=service)

    if route_key == "POST /events/{eventId}/join" or (
        method == "POST" and len(parts) == 3 and parts[0] == "events" and parts[2] == "join"
    ):
        if not _get_path_event_id(event) and len(parts) == 3:
            event = {**event, "pathParameters": {"eventId": parts[1]}}
        return join_event_handler(event, context, service=service)

    if route_key == "POST /events/{eventId}/leave" or (
        method == "POST" and len(parts) == 3 and parts[0] == "events" and parts[2] == "leave"
    ):
        if not _get_path_event_id(event) and len(parts) == 3:
            event = {**event, "pathParameters": {"eventId": parts[1]}}
        return leave_event_handler(event, context, service=service)

    if route_key == "GET /events/{eventId}" or (
        method == "GET" and len(parts) == 2 and parts[0] == "events"
    ):
        if not _get_path_event_id(event) and len(parts) == 2:
            event = {**event, "pathParameters": {"eventId": parts[1]}}
        return get_event_handler(event, context, service=service)

    if route_key == "PATCH /events/{eventId}" or (
        method == "PATCH" and len(parts) == 2 and parts[0] == "events"
    ):
        if not _get_path_event_id(event) and len(parts) == 2:
            event = {**event, "pathParameters": {"eventId": parts[1]}}
        return update_event_handler(event, context, service=service)

    return error_response(NotFoundError(f"Route not found: {method} {raw_path}"))
