"""Comprehensive tests for Event Management Lambda handlers and business rules."""

from datetime import date, timedelta
import json
from typing import Any, Dict

from events.handlers import (
    create_event_handler,
    get_event_handler,
    join_event_handler,
    lambda_handler,
    leave_event_handler,
    list_events_handler,
    update_event_handler,
)
from events.models import EventStatus
from events.tests.conftest import InMemoryEventRepository, make_apigw_event


def _parse_body(response: Dict[str, Any]) -> Dict[str, Any]:
    return json.loads(response["body"])


def _create_sample_event(
    event_service,
    future_date_str: str,
    *,
    organizer_id: str = "user-organizer-1",
    max_participants: int = 10,
) -> Dict[str, Any]:
    req = make_apigw_event(
        method="POST",
        path="/events",
        user_id=organizer_id,
        email="organizer@northpole.example",
        name="Clara Organizer",
        body={
            "name": "Engineering Secret Santa",
            "description": "Annual holiday gift swap!",
            "budget": 35,
            "exchangeDate": future_date_str,
            "maxParticipants": max_participants,
        },
    )
    res = create_event_handler(req, service=event_service)
    assert res["statusCode"] == 201
    return _parse_body(res)


def test_create_event_success(event_service, future_date_str):
    created = _create_sample_event(event_service, future_date_str)

    assert created["eventId"].startswith("evt_")
    assert created["name"] == "Engineering Secret Santa"
    assert created["budget"] == 35
    assert created["exchangeDate"] == future_date_str
    assert created["maxParticipants"] == 10
    assert created["participantCount"] == 1
    assert created["status"] == "OPEN"
    assert created["organizerId"] == "user-organizer-1"
    assert created["inviteCode"].startswith("SANTA-")
    assert len(created["participants"]) == 1
    assert created["participants"][0]["role"] == "ORGANIZER"


def test_create_event_requires_cognito_claims(event_service, future_date_str):
    req = make_apigw_event(
        method="POST",
        path="/events",
        user_id=None,
        body={
            "name": "Unauthenticated Event",
            "budget": 25,
            "exchangeDate": future_date_str,
            "maxParticipants": 5,
        },
    )
    res = create_event_handler(req, service=event_service)
    assert res["statusCode"] == 401
    assert _parse_body(res)["error"]["code"] == "UNAUTHORIZED"


def test_create_event_validates_budget_date_and_capacity(event_service, future_date_str):
    past_date = (date.today() - timedelta(days=1)).isoformat()

    bad_budget = make_apigw_event(
        method="POST",
        path="/events",
        body={
            "name": "Zero Budget Swap",
            "budget": 0,
            "exchangeDate": future_date_str,
            "maxParticipants": 5,
        },
    )
    assert create_event_handler(bad_budget, service=event_service)["statusCode"] == 400

    bad_date = make_apigw_event(
        method="POST",
        path="/events",
        body={
            "name": "Past Swap",
            "budget": 25,
            "exchangeDate": past_date,
            "maxParticipants": 5,
        },
    )
    assert create_event_handler(bad_date, service=event_service)["statusCode"] == 400

    too_few_participants = make_apigw_event(
        method="POST",
        path="/events",
        body={
            "name": "Tiny Swap",
            "budget": 25,
            "exchangeDate": future_date_str,
            "maxParticipants": 2,
        },
    )
    assert create_event_handler(too_few_participants, service=event_service)["statusCode"] == 400


def test_join_event_success_and_ignores_spoofed_user_id(event_service, future_date_str):
    created = _create_sample_event(event_service, future_date_str)
    event_id = created["eventId"]
    invite_code = created["inviteCode"]

    join_req = make_apigw_event(
        method="POST",
        path=f"/events/{event_id}/join",
        user_id="user-friend-1",
        email="elf@northpole.example",
        name="Buddy Elf",
        path_params={"eventId": event_id},
        body={
            "inviteCode": invite_code.lower(),
            "userId": "spoofed-attacker-id",
        },
    )
    res = join_event_handler(join_req, service=event_service)
    assert res["statusCode"] == 200
    body = _parse_body(res)
    assert body["participantCount"] == 2
    member_ids = {p["userId"] for p in body["participants"]}
    assert member_ids == {"user-organizer-1", "user-friend-1"}
    assert "spoofed-attacker-id" not in member_ids


def test_join_event_by_invite_code_only(event_service, future_date_str):
    created = _create_sample_event(event_service, future_date_str)
    req = make_apigw_event(
        method="POST",
        path="/events/join",
        user_id="user-friend-2",
        name="Jingle Bell",
        body={"inviteCode": created["inviteCode"]},
    )
    res = lambda_handler(req, service=event_service)
    assert res["statusCode"] == 200
    assert _parse_body(res)["participantCount"] == 2


def test_prevent_duplicate_joining(event_service, future_date_str):
    created = _create_sample_event(event_service, future_date_str)
    event_id = created["eventId"]
    invite_code = created["inviteCode"]

    join_req = make_apigw_event(
        method="POST",
        path=f"/events/{event_id}/join",
        user_id="user-friend-1",
        path_params={"eventId": event_id},
        body={"inviteCode": invite_code},
    )
    assert join_event_handler(join_req, service=event_service)["statusCode"] == 200

    duplicate_res = join_event_handler(join_req, service=event_service)
    assert duplicate_res["statusCode"] == 409
    assert _parse_body(duplicate_res)["error"]["code"] == "ALREADY_JOINED"


def test_prevent_joining_with_invalid_invite_code(event_service, future_date_str):
    created = _create_sample_event(event_service, future_date_str)
    event_id = created["eventId"]

    bad_code_req = make_apigw_event(
        method="POST",
        path=f"/events/{event_id}/join",
        user_id="user-friend-1",
        path_params={"eventId": event_id},
        body={"inviteCode": "SANTA-WRONG-CODE"},
    )
    res = join_event_handler(bad_code_req, service=event_service)
    assert res["statusCode"] == 403
    assert _parse_body(res)["error"]["code"] == "INVALID_INVITE_CODE"


def test_prevent_joining_closed_or_full_event(
    event_service, repo: InMemoryEventRepository, future_date_str
):
    created = _create_sample_event(event_service, future_date_str, max_participants=3)
    event_id = created["eventId"]
    invite_code = created["inviteCode"]

    for idx in range(2):
        res = join_event_handler(
            make_apigw_event(
                method="POST",
                path=f"/events/{event_id}/join",
                user_id=f"user-friend-{idx}",
                path_params={"eventId": event_id},
                body={"inviteCode": invite_code},
            ),
            service=event_service,
        )
        assert res["statusCode"] == 200

    # Event is now at maxParticipants (3/3)
    full_res = join_event_handler(
        make_apigw_event(
            method="POST",
            path=f"/events/{event_id}/join",
            user_id="user-friend-overflow",
            path_params={"eventId": event_id},
            body={"inviteCode": invite_code},
        ),
        service=event_service,
    )
    assert full_res["statusCode"] == 409
    assert _parse_body(full_res)["error"]["code"] == "EVENT_FULL"

    # Mark event READY (closed for new invites) and test joining
    update_res = update_event_handler(
        make_apigw_event(
            method="PATCH",
            path=f"/events/{event_id}",
            user_id="user-organizer-1",
            path_params={"eventId": event_id},
            body={"status": EventStatus.READY.value, "maxParticipants": 5},
        ),
        service=event_service,
    )
    assert update_res["statusCode"] == 200

    closed_res = join_event_handler(
        make_apigw_event(
            method="POST",
            path=f"/events/{event_id}/join",
            user_id="user-friend-late",
            path_params={"eventId": event_id},
            body={"inviteCode": invite_code},
        ),
        service=event_service,
    )
    assert closed_res["statusCode"] == 409
    assert _parse_body(closed_res)["error"]["code"] == "EVENT_CLOSED"


def test_unauthorized_event_access_and_organizer_only_updates(event_service, future_date_str):
    created = _create_sample_event(event_service, future_date_str)
    event_id = created["eventId"]

    # Non-participant cannot read event
    stranger_get = get_event_handler(
        make_apigw_event(
            method="GET",
            path=f"/events/{event_id}",
            user_id="user-stranger",
            path_params={"eventId": event_id},
        ),
        service=event_service,
    )
    assert stranger_get["statusCode"] == 403

    # Participant can read event after joining
    join_event_handler(
        make_apigw_event(
            method="POST",
            path=f"/events/{event_id}/join",
            user_id="user-member",
            path_params={"eventId": event_id},
            body={"inviteCode": created["inviteCode"]},
        ),
        service=event_service,
    )
    member_get = get_event_handler(
        make_apigw_event(
            method="GET",
            path=f"/events/{event_id}",
            user_id="user-member",
            path_params={"eventId": event_id},
        ),
        service=event_service,
    )
    assert member_get["statusCode"] == 200

    # Non-organizer participant cannot update event
    member_patch = update_event_handler(
        make_apigw_event(
            method="PATCH",
            path=f"/events/{event_id}",
            user_id="user-member",
            path_params={"eventId": event_id},
            body={"budget": 100},
        ),
        service=event_service,
    )
    assert member_patch["statusCode"] == 403

    # Organizer can update event
    organizer_patch = update_event_handler(
        make_apigw_event(
            method="PATCH",
            path=f"/events/{event_id}",
            user_id="user-organizer-1",
            path_params={"eventId": event_id},
            body={"name": "Updated Winter Swap", "budget": 50},
        ),
        service=event_service,
    )
    assert organizer_patch["statusCode"] == 200
    updated_body = _parse_body(organizer_patch)
    assert updated_body["name"] == "Updated Winter Swap"
    assert updated_body["budget"] == 50


def test_leave_event_and_organizer_restrictions(
    event_service, repo: InMemoryEventRepository, future_date_str
):
    created = _create_sample_event(event_service, future_date_str)
    event_id = created["eventId"]

    # Join two friends so event reaches 3 participants and can transition to READY
    for uid in ("user-friend-1", "user-friend-2"):
        join_event_handler(
            make_apigw_event(
                method="POST",
                path=f"/events/{event_id}/join",
                user_id=uid,
                path_params={"eventId": event_id},
                body={"inviteCode": created["inviteCode"]},
            ),
            service=event_service,
        )

    update_event_handler(
        make_apigw_event(
            method="PATCH",
            path=f"/events/{event_id}",
            user_id="user-organizer-1",
            path_params={"eventId": event_id},
            body={"status": "READY"},
        ),
        service=event_service,
    )

    # Organizer cannot leave their own event
    org_leave = leave_event_handler(
        make_apigw_event(
            method="POST",
            path=f"/events/{event_id}/leave",
            user_id="user-organizer-1",
            path_params={"eventId": event_id},
        ),
        service=event_service,
    )
    assert org_leave["statusCode"] == 409
    assert _parse_body(org_leave)["error"]["code"] == "ORGANIZER_CANNOT_LEAVE"

    # Participant leaves READY event -> participantCount drops below 3 so status reverts to OPEN
    friend_leave = leave_event_handler(
        make_apigw_event(
            method="POST",
            path=f"/events/{event_id}/leave",
            user_id="user-friend-1",
            path_params={"eventId": event_id},
        ),
        service=event_service,
    )
    assert friend_leave["statusCode"] == 200
    leave_body = _parse_body(friend_leave)
    assert leave_body["participantCount"] == 2
    assert leave_body["status"] == "OPEN"

    # Non-participant cannot leave
    stranger_leave = leave_event_handler(
        make_apigw_event(
            method="POST",
            path=f"/events/{event_id}/leave",
            user_id="user-stranger",
            path_params={"eventId": event_id},
        ),
        service=event_service,
    )
    assert stranger_leave["statusCode"] == 403

    # Once DRAWN, remaining participant cannot leave via /leave
    repo.events[event_id] = repo.events[event_id].__class__(
        **{**repo.events[event_id].__dict__, "status": EventStatus.DRAWN}
    )
    drawn_leave = leave_event_handler(
        make_apigw_event(
            method="POST",
            path=f"/events/{event_id}/leave",
            user_id="user-friend-2",
            path_params={"eventId": event_id},
        ),
        service=event_service,
    )
    assert drawn_leave["statusCode"] == 409
    assert _parse_body(drawn_leave)["error"]["code"] == "EVENT_LOCKED"


def test_list_events_returns_only_authenticated_users_events(event_service, future_date_str):
    evt1 = _create_sample_event(event_service, future_date_str, organizer_id="user-a")
    _create_sample_event(event_service, future_date_str, organizer_id="user-b")

    res = list_events_handler(
        make_apigw_event(method="GET", path="/events", user_id="user-a"),
        service=event_service,
    )
    assert res["statusCode"] == 200
    events = _parse_body(res)["events"]
    assert [e["eventId"] for e in events] == [evt1["eventId"]]
