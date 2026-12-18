"""Unit and handler tests for wishlist privacy, authorization, and validation."""

from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import Any

import pytest

# Allow running pytest directly from workspace root without installing packages.
ROOT = Path(__file__).resolve().parents[4]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from backend.functions.wishlist.handler import handle_request
from backend.functions.wishlist.repository import WishlistRepository
from backend.functions.wishlist.service import WishlistService


def _make_event(
    method: str,
    event_id: str,
    sub: str | None = "alice",
    body: dict[str, Any] | str | None = None,
) -> dict[str, Any]:
    event: dict[str, Any] = {
        "pathParameters": {"eventId": event_id},
        "requestContext": {
            "http": {"method": method},
            "authorizer": {"jwt": {"claims": {"sub": sub} if sub else {}}},
        },
    }
    if body is not None:
        event["body"] = body if isinstance(body, str) else json.dumps(body)
    return event


def _build_service(fake_table: Any) -> WishlistService:
    timestamps = iter(
        [
            "2026-12-18T10:00:00Z",
            "2026-12-18T10:05:00Z",
            "2026-12-18T10:10:00Z",
            "2026-12-18T10:15:00Z",
        ]
    )
    return WishlistService(WishlistRepository(fake_table), now_fn=lambda: next(timestamps))


def test_create_get_and_update_own_wishlist(fake_table: Any) -> None:
    svc = _build_service(fake_table)

    create_resp = handle_request(
        _make_event(
            "POST",
            "evt-1",
            "alice",
            {
                "giftPreferences": ["  Wool socks ", "Pour-over kettle"],
                "hobbies": ["Baking"],
                "interests": ["Sci-fi"],
                "notes": " Loves dark roast ",
            },
        ),
        svc,
    )
    assert create_resp["statusCode"] == 201
    created = json.loads(create_resp["body"])["wishlist"]
    assert created["giftPreferences"] == ["Wool socks", "Pour-over kettle"]
    assert created["notes"] == "Loves dark roast"
    assert created["version"] == 1
    assert "userId" not in created

    update_resp = handle_request(
        _make_event(
            "PUT",
            "evt-1",
            "alice",
            {
                "giftPreferences": ["Ceramic mug"],
                "hobbies": ["Hiking", "Baking"],
                "interests": ["Botany"],
                "notes": "Forest green please",
                "expectedVersion": 1,
            },
        ),
        svc,
    )
    assert update_resp["statusCode"] == 200
    updated = json.loads(update_resp["body"])["wishlist"]
    assert updated["version"] == 2
    assert updated["giftPreferences"] == ["Ceramic mug"]

    get_resp = handle_request(_make_event("GET", "evt-1", "alice"), svc)
    assert get_resp["statusCode"] == 200
    dashboard = json.loads(get_resp["body"])
    assert dashboard["drawStatus"] == "OPEN"
    assert dashboard["myWishlist"]["giftPreferences"] == ["Ceramic mug"]
    assert dashboard["recipient"] is None


def test_duplicate_create_returns_conflict(fake_table: Any) -> None:
    svc = _build_service(fake_table)
    payload = {"giftPreferences": ["Book"], "hobbies": [], "interests": [], "notes": ""}

    first = handle_request(_make_event("POST", "evt-1", "alice", payload), svc)
    second = handle_request(_make_event("POST", "evt-1", "alice", payload), svc)

    assert first["statusCode"] == 201
    assert second["statusCode"] == 409
    assert json.loads(second["body"])["error"]["code"] == "CONFLICT"


def test_update_version_conflict_and_missing_wishlist(fake_table: Any) -> None:
    svc = _build_service(fake_table)
    payload = {"giftPreferences": ["Tea"], "hobbies": [], "interests": [], "notes": ""}

    missing = handle_request(_make_event("PUT", "evt-1", "alice", payload), svc)
    assert missing["statusCode"] == 404

    handle_request(_make_event("POST", "evt-1", "alice", payload), svc)
    stale = handle_request(
        _make_event("PUT", "evt-1", "alice", {**payload, "expectedVersion": 99}),
        svc,
    )
    assert stale["statusCode"] == 409


def test_rejects_unauthenticated_and_spoofed_user_id(fake_table: Any) -> None:
    svc = _build_service(fake_table)

    unauth = handle_request(_make_event("GET", "evt-1", None), svc)
    assert unauth["statusCode"] == 401

    spoofed = handle_request(
        _make_event(
            "POST",
            "evt-1",
            "alice",
            {
                "userId": "bob",
                "giftPreferences": ["Watch"],
                "hobbies": [],
                "interests": [],
                "notes": "",
            },
        ),
        svc,
    )
    assert spoofed["statusCode"] == 400
    assert json.loads(spoofed["body"])["error"]["code"] == "VALIDATION_ERROR"
    assert fake_table.get_raw("EVENT#evt-1", "WISHLIST#bob") is None


def test_unauthorized_non_participant_and_withdrawn_participant(fake_table: Any) -> None:
    svc = _build_service(fake_table)
    outsider = handle_request(_make_event("GET", "evt-1", "mallory"), svc)
    assert outsider["statusCode"] == 403

    fake_table.seed(
        {
            "PK": "EVENT#evt-1",
            "SK": "PARTICIPANT#bob",
            "entityType": "PARTICIPANT",
            "eventId": "evt-1",
            "userId": "bob",
            "displayName": "Bob",
            "status": "WITHDRAWN",
        }
    )
    withdrawn_get = handle_request(_make_event("GET", "evt-1", "bob"), svc)
    withdrawn_post = handle_request(
        _make_event(
            "POST",
            "evt-1",
            "bob",
            {"giftPreferences": ["Socks"], "hobbies": [], "interests": [], "notes": ""},
        ),
        svc,
    )
    assert withdrawn_get["statusCode"] == 403
    assert withdrawn_post["statusCode"] == 403


def test_recipient_wishlist_privacy_before_and_after_draw(fake_table: Any) -> None:
    svc = _build_service(fake_table)
    # Bob and Carol create wishlists.
    handle_request(
        _make_event(
            "POST",
            "evt-1",
            "bob",
            {"giftPreferences": ["Board game"], "hobbies": ["Chess"], "interests": ["Puzzles"], "notes": "Bob note"},
        ),
        svc,
    )
    handle_request(
        _make_event(
            "POST",
            "evt-1",
            "carol",
            {"giftPreferences": ["Candle"], "hobbies": ["Yoga"], "interests": ["Jazz"], "notes": "Carol secret"},
        ),
        svc,
    )

    # Before draw, Alice cannot see anyone's wishlist even if an assignment item exists.
    fake_table.seed(
        {
            "PK": "EVENT#evt-1",
            "SK": "ASSIGNMENT#alice",
            "entityType": "ASSIGNMENT",
            "eventId": "evt-1",
            "giverId": "alice",
            "recipientId": "bob",
            "drawId": "draw-1",
            "status": "ACTIVE",
        }
    )
    before = json.loads(handle_request(_make_event("GET", "evt-1", "alice"), svc)["body"])
    assert before["recipient"] is None

    # After draw, Alice sees ONLY Bob's wishlist (not Carol's, and no recipient userId).
    fake_table.seed(
        {
            "PK": "EVENT#evt-1",
            "SK": "METADATA",
            "entityType": "EVENT",
            "eventId": "evt-1",
            "name": "Winter Office Swap",
            "status": "MATCHED",
            "version": 2,
            "drawId": "draw-1",
            "participantCount": 3,
            "minParticipants": 3,
        }
    )
    after_resp = handle_request(_make_event("GET", "evt-1", "alice"), svc)
    assert after_resp["statusCode"] == 200
    after = json.loads(after_resp["body"])
    assert after["recipient"]["displayName"] == "Bob"
    assert after["recipient"]["wishlist"]["notes"] == "Bob note"
    assert "userId" not in after["recipient"]
    assert "userId" not in after["recipient"]["wishlist"]
    assert "Carol secret" not in after_resp["body"]

    # Bob has no assignment seeded, so Bob cannot see Alice's or Carol's wishlist.
    bob_resp = json.loads(handle_request(_make_event("GET", "evt-1", "bob"), svc)["body"])
    assert bob_resp["recipient"] is None


def test_completed_event_blocks_writes_but_allows_read(fake_table: Any) -> None:
    svc = _build_service(fake_table)
    handle_request(
        _make_event(
            "POST",
            "evt-1",
            "alice",
            {"giftPreferences": ["Scarf"], "hobbies": [], "interests": [], "notes": ""},
        ),
        svc,
    )
    fake_table.seed(
        {
            "PK": "EVENT#evt-1",
            "SK": "METADATA",
            "entityType": "EVENT",
            "eventId": "evt-1",
            "status": "COMPLETED",
            "version": 5,
            "drawId": "draw-1",
        }
    )
    post_resp = handle_request(
        _make_event("POST", "evt-1", "bob", {"giftPreferences": ["Mug"], "hobbies": [], "interests": [], "notes": ""}),
        svc,
    )
    put_resp = handle_request(
        _make_event("PUT", "evt-1", "alice", {"giftPreferences": ["Hat"], "hobbies": [], "interests": [], "notes": ""}),
        svc,
    )
    get_resp = handle_request(_make_event("GET", "evt-1", "alice"), svc)

    assert post_resp["statusCode"] == 409
    assert put_resp["statusCode"] == 409
    assert get_resp["statusCode"] == 200


@pytest.mark.parametrize(
    "bad_body",
    [
        {"giftPreferences": ["x" * 121], "hobbies": [], "interests": [], "notes": ""},
        {"giftPreferences": ["ok"] * 21, "hobbies": [], "interests": [], "notes": ""},
        {"giftPreferences": ["   "], "hobbies": [], "interests": [], "notes": ""},
        {"giftPreferences": [], "hobbies": ["h" * 61], "interests": [], "notes": ""},
        {"giftPreferences": [], "hobbies": [], "interests": [123], "notes": ""},
        {"giftPreferences": [], "hobbies": [], "interests": [], "notes": "n" * 1001},
        {"giftPreferences": [], "hobbies": [], "interests": [], "notes": "", "expectedVersion": 1},
    ],
)
def test_validation_rejects_invalid_payloads(fake_table: Any, bad_body: dict[str, Any]) -> None:
    svc = _build_service(fake_table)
    resp = handle_request(_make_event("POST", "evt-1", "alice", bad_body), svc)
    assert resp["statusCode"] == 400
    assert json.loads(resp["body"])["error"]["code"] == "VALIDATION_ERROR"


def test_invalid_event_id_and_json_and_method(fake_table: Any) -> None:
    svc = _build_service(fake_table)
    assert handle_request(_make_event("GET", "bad/id!"), svc)["statusCode"] == 400
    assert handle_request(_make_event("POST", "evt-1", "alice", "{not-json"), svc)["statusCode"] == 400
    assert handle_request(_make_event("DELETE", "evt-1", "alice"), svc)["statusCode"] == 405
