"""AWS Lambda handlers for Secret Santa matching endpoints."""

from __future__ import annotations

import json
import os
from typing import Any, Dict, Mapping, Optional
from urllib.parse import unquote

from .algorithm import check_matching_feasibility, generate_assignments
from .auth import extract_authenticated_user_id
from .models import (
    AlreadyDrawnError,
    DrawStatus,
    EventNotFoundError,
    InvalidEventStateError,
    MatchingError,
    ParticipantNotFoundError,
    UnauthorizedOrganizerError,
    ValidationError,
)
from .repository import (
    BLOCKED_EVENT_STATUSES,
    MatchingRepository,
    RollbackIncompleteError,
    build_event_draw_state,
)

_DEFAULT_HEADERS = {
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
}


def _json_response(status_code: int, body: Mapping[str, Any]) -> Dict[str, Any]:
    return {
        "statusCode": status_code,
        "headers": dict(_DEFAULT_HEADERS),
        "body": json.dumps(body),
    }


def _extract_event_id(event: Mapping[str, Any]) -> str:
    path_params = event.get("pathParameters")
    if isinstance(path_params, Mapping):
        raw_id = path_params.get("eventId") or path_params.get("event_id")
        if isinstance(raw_id, str) and raw_id.strip():
            return unquote(raw_id.strip())
    raise ValidationError("Path parameter 'eventId' is required.")


def _error_response(exc: MatchingError) -> Dict[str, Any]:
    return _json_response(
        exc.status_code,
        {
            "error": exc.error_code,
            "message": str(exc),
        },
    )


def _is_authoritative_organizer(
    caller_user_id: str,
    authoritative_organizer_id: Optional[str],
    caller_active_record: Any,
) -> bool:
    if authoritative_organizer_id is not None:
        return caller_user_id == authoritative_organizer_id
    return caller_active_record is not None and bool(caller_active_record.is_organizer)


def generate_matching_for_event(
    event_id: str,
    caller_user_id: str,
    repository: MatchingRepository,
) -> Dict[str, Any]:
    """Execute the organizer-only Secret Santa draw and return safe summary metadata."""
    ctx = repository.load_event_context(event_id)

    if not ctx.all_participants and ctx.authoritative_organizer_id is None:
        raise EventNotFoundError("Event not found or has no participants.")

    caller_active = next(
        (p for p in ctx.active_participants if p.user_id == caller_user_id), None
    )
    if not _is_authoritative_organizer(
        caller_user_id, ctx.authoritative_organizer_id, caller_active
    ):
        raise UnauthorizedOrganizerError(
            "Only the event organizer can generate Secret Santa assignments."
        )

    if ctx.event_marked_drawn:
        raise AlreadyDrawnError(
            "Secret Santa assignments have already been generated for this event."
        )

    if ctx.event_status and ctx.event_status in BLOCKED_EVENT_STATUSES:
        raise InvalidEventStateError(
            f"Cannot generate assignments for an event with status '{ctx.event_status}'."
        )

    existing_meta = repository.get_draw_metadata(event_id)
    if existing_meta and existing_meta.get("status") == DrawStatus.DRAWN.value:
        raise AlreadyDrawnError(
            "Secret Santa assignments have already been generated for this event."
        )

    lock_acquired = False
    try:
        repository.acquire_draw_lock(event_id, drawn_by=caller_user_id)
        lock_acquired = True

        assignments = generate_assignments(
            event_id,
            ctx.active_participants,
            ctx.restricted_pairs,
        )
        drawn_at = repository.save_assignments(
            event_id,
            assignments,
            drawn_by=caller_user_id,
        )
        lock_acquired = False  # Finalized as DRAWN; lock is now permanent metadata.

        # Never return the assignment list—not even to the organizer.
        return {
            "eventId": event_id,
            "status": DrawStatus.DRAWN.value,
            "participantCount": len(ctx.active_participants),
            "drawnAt": drawn_at,
        }
    except RollbackIncompleteError:
        # Keep the IN_PROGRESS lock in place so dirty partial writes cannot be overwritten silently.
        raise
    except Exception:
        if lock_acquired:
            repository.release_draw_lock(event_id)
        raise


def get_my_assignment_for_event(
    event_id: str,
    caller_user_id: str,
    repository: MatchingRepository,
) -> Dict[str, Any]:
    """Return draw readiness and ONLY the authenticated active caller's assigned recipient."""
    ctx = repository.load_event_context(event_id)

    caller_active = next(
        (p for p in ctx.active_participants if p.user_id == caller_user_id), None
    )
    is_organizer = _is_authoritative_organizer(
        caller_user_id, ctx.authoritative_organizer_id, caller_active
    )

    # Withdrawn/dropped/inactive participants must never retrieve stale assignments.
    if caller_active is None and not is_organizer:
        raise ParticipantNotFoundError("You are not an active participant in this Secret Santa event.")

    draw_meta = repository.get_draw_metadata(event_id)
    is_feasible, feasibility_reason = check_matching_feasibility(
        ctx.active_participants, ctx.restricted_pairs
    )
    draw_state = build_event_draw_state(
        event_id,
        ctx.active_participants,
        draw_meta,
        is_feasible=is_feasible,
        feasibility_reason=feasibility_reason,
        event_marked_drawn=ctx.event_marked_drawn,
    )

    if ctx.event_status and ctx.event_status in BLOCKED_EVENT_STATUSES and draw_state.status == DrawStatus.NOT_DRAWN:
        draw_state = build_event_draw_state(
            event_id,
            ctx.active_participants,
            draw_meta,
            is_feasible=False,
            feasibility_reason=f"Event is {ctx.event_status.lower()} and cannot run a draw.",
            event_marked_drawn=ctx.event_marked_drawn,
        )

    assignment_payload: Optional[Dict[str, Any]] = None
    readiness_reason = draw_state.readiness_reason

    # Only active participating callers can retrieve a personal assignment; non-participating
    # organizers or withdrawn participants never receive a stale assignment.
    if draw_state.status == DrawStatus.DRAWN and caller_active is not None:
        assignment = repository.get_my_assignment(event_id, caller_user_id)
        if assignment is not None:
            active_by_id = {p.user_id: p for p in ctx.active_participants}
            active_recipient = active_by_id.get(assignment.recipient_id)
            if active_recipient is not None:
                assignment_payload = {
                    "recipientId": active_recipient.user_id,
                    "recipientName": active_recipient.display_name,
                }
                if active_recipient.email:
                    assignment_payload["recipientEmail"] = active_recipient.email
            else:
                readiness_reason = (
                    "Your previously assigned recipient has withdrawn from this event. "
                    "Awaiting dropout reassignment."
                )

    return {
        "eventId": event_id,
        "status": draw_state.status.value,
        "participantCount": draw_state.participant_count,
        "isReady": draw_state.is_ready,
        "readinessReason": readiness_reason,
        "isOrganizer": is_organizer,
        "drawnAt": draw_state.drawn_at,
        "assignment": assignment_payload,
    }


def generate_handler(
    event: Mapping[str, Any],
    context: Any = None,
    *,
    repository: Optional[MatchingRepository] = None,
) -> Dict[str, Any]:
    """Lambda entrypoint for POST /events/{eventId}/generate."""
    del context
    repo = repository or MatchingRepository()
    try:
        caller_user_id = extract_authenticated_user_id(event)
        event_id = _extract_event_id(event)
        result = generate_matching_for_event(event_id, caller_user_id, repo)
        return _json_response(201, result)
    except MatchingError as exc:
        return _error_response(exc)
    except Exception:
        return _json_response(
            500,
            {
                "error": "INTERNAL_SERVER_ERROR",
                "message": "An unexpected error occurred while generating assignments.",
            },
        )


def get_my_assignment_handler(
    event: Mapping[str, Any],
    context: Any = None,
    *,
    repository: Optional[MatchingRepository] = None,
) -> Dict[str, Any]:
    """Lambda entrypoint for GET /events/{eventId}/my-assignment."""
    del context
    repo = repository or MatchingRepository()
    try:
        caller_user_id = extract_authenticated_user_id(event)
        event_id = _extract_event_id(event)
        result = get_my_assignment_for_event(event_id, caller_user_id, repo)
        return _json_response(200, result)
    except MatchingError as exc:
        return _error_response(exc)
    except Exception:
        return _json_response(
            500,
            {
                "error": "INTERNAL_SERVER_ERROR",
                "message": "An unexpected error occurred while retrieving your assignment.",
            },
        )


def lambda_handler(
    event: Mapping[str, Any],
    context: Any = None,
    *,
    repository: Optional[MatchingRepository] = None,
) -> Dict[str, Any]:
    """Unified router entrypoint supporting both HTTP API v2 and REST API Lambda integrations."""
    http_method = (
        event.get("requestContext", {}).get("http", {}).get("method")
        or event.get("httpMethod")
        or ""
    ).upper()
    raw_path = (
        event.get("rawPath")
        or event.get("path")
        or event.get("routeKey")
        or ""
    ).lower()

    if http_method == "POST" or raw_path.endswith("/generate"):
        return generate_handler(event, context, repository=repository)
    if http_method == "GET" or raw_path.endswith("/my-assignment"):
        return get_my_assignment_handler(event, context, repository=repository)

    return _json_response(
        404,
        {
            "error": "ROUTE_NOT_FOUND",
            "message": f"Unsupported route '{http_method} {raw_path}'.",
        },
    )


_ = os.environ.get("PARTICIPANTS_TABLE"), os.environ.get("ASSIGNMENTS_TABLE")
