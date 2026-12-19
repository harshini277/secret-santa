"""Shared pytest fixtures and in-memory repository test double."""

from dataclasses import replace
from datetime import date, timedelta
import json
from pathlib import Path
import sys
from typing import Any, Dict, List, Optional, Tuple

import pytest

# Ensure `backend/functions` is on sys.path so `events` package imports cleanly
FUNCTIONS_DIR = Path(__file__).resolve().parents[2]
if str(FUNCTIONS_DIR) not in sys.path:
    sys.path.insert(0, str(FUNCTIONS_DIR))

from events.exceptions import ConflictError, ForbiddenError, NotFoundError  # noqa: E402
from events.models import EventRecord, EventStatus, Participant, ParticipantRole  # noqa: E402
from events.service import EventService  # noqa: E402


class InMemoryEventRepository:
    """Deterministic in-memory double implementing EventRepositoryProtocol."""

    def __init__(self) -> None:
        self.events: Dict[str, EventRecord] = {}
        self.participants: Dict[str, Dict[str, Participant]] = {}
        self.invites: Dict[str, str] = {}

    def create_event(self, event: EventRecord, organizer: Participant) -> None:
        if event.event_id in self.events or event.invite_code in self.invites:
            raise ConflictError("Collision detected.")
        self.events[event.event_id] = event
        self.participants[event.event_id] = {organizer.user_id: organizer}
        self.invites[event.invite_code] = event.event_id

    def get_event_with_participants(
        self, event_id: str
    ) -> Optional[Tuple[EventRecord, List[Participant]]]:
        event = self.events.get(event_id)
        if event is None:
            return None
        members = list(self.participants.get(event_id, {}).values())
        members.sort(key=lambda p: (0 if p.role == ParticipantRole.ORGANIZER else 1, p.joined_at))
        return event, members

    def get_event_by_invite_code(self, invite_code: str) -> Optional[str]:
        return self.invites.get(invite_code)

    def list_events_for_user(self, user_id: str) -> List[EventRecord]:
        result: List[EventRecord] = []
        for event_id, members in self.participants.items():
            if user_id in members and event_id in self.events:
                result.append(self.events[event_id])
        result.sort(key=lambda e: (e.exchange_date, e.created_at))
        return result

    def update_event(
        self,
        event_id: str,
        *,
        organizer_id: str,
        updates: Dict[str, Any],
        updated_at: str,
    ) -> EventRecord:
        event = self.events.get(event_id)
        if event is None or event.organizer_id != organizer_id:
            raise ForbiddenError("Only the event organizer can update this event.")

        field_map = {
            "name": "name",
            "description": "description",
            "budget": "budget",
            "exchangeDate": "exchange_date",
            "maxParticipants": "max_participants",
        }
        kwargs: Dict[str, Any] = {"updated_at": updated_at}
        for key, value in updates.items():
            if key == "status":
                kwargs["status"] = EventStatus(value)
            elif key in field_map:
                kwargs[field_map[key]] = value

        updated = replace(event, **kwargs)
        self.events[event_id] = updated
        return updated

    def join_event(
        self,
        *,
        event_id: str,
        participant: Participant,
        invite_code: str,
        updated_at: str,
    ) -> EventRecord:
        event = self.events.get(event_id)
        if event is None:
            raise NotFoundError("Event not found.")
        members = self.participants.setdefault(event_id, {})
        if participant.user_id in members:
            raise ConflictError("You have already joined this event.", code="ALREADY_JOINED")
        if event.status != EventStatus.OPEN or event.participant_count >= event.max_participants:
            raise ConflictError("Event cannot be joined.")
        if event.invite_code != invite_code:
            raise ForbiddenError("Invalid invite code.")

        members[participant.user_id] = participant
        updated = replace(
            event,
            participant_count=event.participant_count + 1,
            updated_at=updated_at,
        )
        self.events[event_id] = updated
        return updated

    def leave_event(
        self,
        *,
        event_id: str,
        user_id: str,
        updated_at: str,
        revert_to_open: bool,
    ) -> EventRecord:
        event = self.events.get(event_id)
        if event is None:
            raise NotFoundError("Event not found.")
        members = self.participants.get(event_id, {})
        if user_id not in members or event.organizer_id == user_id:
            raise ConflictError("Unable to leave event.")

        del members[user_id]
        next_status = EventStatus.OPEN if revert_to_open else event.status
        updated = replace(
            event,
            participant_count=event.participant_count - 1,
            status=next_status,
            updated_at=updated_at,
        )
        self.events[event_id] = updated
        return updated


@pytest.fixture
def repo() -> InMemoryEventRepository:
    return InMemoryEventRepository()


@pytest.fixture
def event_service(repo: InMemoryEventRepository) -> EventService:
    return EventService(repo)


@pytest.fixture
def future_date_str() -> str:
    return (date.today() + timedelta(days=14)).isoformat()


def make_apigw_event(
    *,
    method: str = "GET",
    path: str = "/events",
    user_id: Optional[str] = "user-organizer-1",
    email: str = "holly@northpole.example",
    name: str = "Holly Jolly",
    path_params: Optional[Dict[str, str]] = None,
    body: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """Build a realistic API Gateway HTTP API v2 Lambda proxy event."""
    claims: Dict[str, Any] = {}
    if user_id is not None:
        claims = {
            "sub": user_id,
            "email": email,
            "name": name,
        }

    request_context: Dict[str, Any] = {
        "http": {"method": method, "path": path},
    }
    if claims:
        request_context["authorizer"] = {"jwt": {"claims": claims}}

    event: Dict[str, Any] = {
        "requestContext": request_context,
        "rawPath": path,
        "pathParameters": path_params or {},
        "body": json.dumps(body) if body is not None else None,
    }
    return event
