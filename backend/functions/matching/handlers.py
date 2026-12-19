"""AWS Lambda handlers for Secret Santa matching endpoints."""

from __future__ import annotations

import json
import os
from typing import Any, Dict, Mapping, Optional

from .algorithm import check_matching_feasibility, generate_assignments
from .auth import extract_authenticated_user_id
from .models import (
    AlreadyDrawnError,
    DrawStatus,
    MatchingError,
    ParticipantNotFoundError,
    UnauthorizedOrganizerError,
    ValidationError,
)
from .repository import MatchingRepository, build_event_draw_state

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
            return raw_id.strip()
    raise ValidationError("Path parameter 'eventId' is required.")


def _error_response(exc: MatchingError) -> Dict[str, Any]:
    return _json_response(
        exc.status_code,
        {
            "error": exc.error_code,
            "message": str(exc),
        },
    )


def generate_matching_for_event(
    event_id: str,
    caller_user_id: str,
    repository: MatchingRepository,
) -> Dict[str, Any]:
    """Execute the organizer-only Secret Santa draw and return safe summary metadata."""
    all_participants, active_participants, restricted_pairs, organizer_id = (
        repository.load_event_participants(event_id)
    )

    if not all_participants and organizer_id is None:
        raise ParticipantNotFoundError("Event not found or has no participants.")

    caller_record = next((p for p in all_participants if p.user_id == caller_user_id), None)
    is_organizer = (
        (organizer_id is not None and caller_user_id == organizer_id)
        or (caller_record is not None and caller_record.is_organizer)
    )
    if not is_organizer:
        raise UnauthorizedOrganizerError(
            "Only the event organizer can generate Secret Santa assignments."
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
            active_participants,
            restricted_pairs,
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
            "participantCount": len(active_participants),
            "drawnAt": drawn_at,
        }
    except Exception:
        if lock_acquired:
            repository.release_draw_lock(event_id)
        raise


def get_my_assignment_for_event(
    event_id: str,
    caller_user_id: str,
    repository: MatchingRepository,
) -> Dict[str, Any]:
    """Return draw readiness and ONLY the authenticated caller's assigned recipient."""
    all_participants, active_participants, restricted_pairs, organizer_id = (
        repository.load_event_participants(event_id)
    )

    caller_record = next((p for p in all_participants if p.user_id == caller_user_id), None)
    is_organizer = (
        (organizer_id is not None and caller_user_id == organizer_id)
        or (caller_record is not None and caller_record.is_organizer)
    )
    if caller_record is None and not is_organizer:
        raise ParticipantNotFoundError("You are not a participant in this Secret Santa event.")

    draw_meta = repository.get_draw_metadata(event_id)
    is_feasible, feasibility_reason = check_matching_feasibility(
        active_participants, restricted_pairs
    )
    draw_state = build_event_draw_state(
        event_id,
        active_participants,
        restricted_pairs,
        draw_meta,
        is_feasible=is_feasible,
        feasibility_reason=feasibility_reason,
    )

    assignment_payload: Optional[Dict[str, Any]] = None
    if draw_state.status == DrawStatus.DRAWN:
        assignment = repository.get_my_assignment(event_id, caller_user_id)
        if assignment is not None:
            assignment_payload = {
                "recipientId": assignment.recipient_id,
                "recipientName": assignment.recipient_name,
            }
            if assignment.recipient_email:
                assignment_payload["recipientEmail"] = assignment.recipient_email

    return {
        "eventId": event_id,
        "status": draw_state.status.value,
        "participantCount": draw_state.participant_count,
        "isReady": draw_state.is_ready,
        "readinessReason": draw_state.readiness_reason,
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


# Allow overriding table names cleanly from Lambda environment variables
_ = os.environ.get("PARTICIPANTS_TABLE"), os.environ.get("ASSIGNMENTS_TABLE")
