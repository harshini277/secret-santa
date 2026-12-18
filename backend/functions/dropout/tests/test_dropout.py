"""Tests for withdrawal, partial reassignment, full redraw, notifications, and concurrency."""

from __future__ import annotations

import json
import sys
import threading
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[4]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from backend.functions.dropout.handler import handle_request
from backend.functions.dropout.matching_adapter import MatchingAdapter
from backend.functions.dropout.repository import DropoutRepository
from backend.functions.dropout.service import DropoutService
from contracts.matching_contract import MatchingError, MatchingInput

from .conftest import FakeSingleTableDB, seed_matched_event


def _make_event(
    event_id: str = "evt-1",
    sub: str | None = "bob",
    method: str = "POST",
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


def _build_service(
    db: FakeSingleTableDB,
    matcher: Any = None,
) -> DropoutService:
    repo = DropoutRepository(client=db, table_name=db.table_name, table=db)
    return DropoutService(
        repository=repo,
        matching_adapter=MatchingAdapter(matcher=matcher),
        now_fn=lambda: "2026-12-18T15:00:00Z",
        draw_id_fn=lambda: "draw-2",
    )


def _assert_indexes_consistent(db: FakeSingleTableDB, event_id: str) -> dict[str, str]:
    pk = f"EVENT#{event_id}"
    assignments = {a["giverId"]: a["recipientId"] for a in db.list_prefix(pk, "ASSIGNMENT#")}
    rev_indexes = {r["recipientId"]: r["giverId"] for r in db.list_prefix(pk, "RECIPIENT_INDEX#")}
    assert len(assignments) == len(rev_indexes)
    for giver, recipient in assignments.items():
        assert rev_indexes[recipient] == giver
    return assignments


def test_pre_draw_withdrawal(fake_db: FakeSingleTableDB) -> None:
    seed_matched_event(
        fake_db,
        event_id="evt-1",
        participants=["alice", "bob", "carol"],
        assignments={},
        status="OPEN",
        version=1,
        draw_id=None,
    )
    svc = _build_service(fake_db)

    resp = handle_request(
        _make_event("evt-1", "bob", body={"reason": "Traveling for holidays"}),
        svc,
    )
    assert resp["statusCode"] == 200
    body = json.loads(resp["body"])
    assert body["strategy"] == "PRE_DRAW"
    assert body["eventStatus"] == "OPEN"
    assert body["affectedCount"] == 0

    participant = fake_db.get_raw("EVENT#evt-1", "PARTICIPANT#bob")
    assert participant is not None and participant["status"] == "WITHDRAWN"
    assert participant["withdrawReason"] == "Traveling for holidays"
    event_meta = fake_db.get_raw("EVENT#evt-1", "METADATA")
    assert event_meta is not None and event_meta["participantCount"] == 2
    assert event_meta["version"] == 2
    assert fake_db.list_prefix("EVENT#evt-1", "NOTIFICATION#") == []


def test_rejects_completed_event_matching_in_progress_and_bad_auth(
    fake_db: FakeSingleTableDB,
) -> None:
    seed_matched_event(
        fake_db,
        event_id="evt-done",
        participants=["alice", "bob", "carol"],
        assignments={"alice": "bob", "bob": "carol", "carol": "alice"},
        status="COMPLETED",
    )
    seed_matched_event(
        fake_db,
        event_id="evt-busy",
        participants=["alice", "bob", "carol"],
        assignments={},
        status="MATCHING",
    )
    svc = _build_service(fake_db)

    assert handle_request(_make_event("evt-done", "bob"), svc)["statusCode"] == 409
    assert handle_request(_make_event("evt-busy", "bob"), svc)["statusCode"] == 409
    assert handle_request(_make_event("evt-done", None), svc)["statusCode"] == 401
    assert handle_request(_make_event("evt-done", "mallory"), svc)["statusCode"] == 403
    assert handle_request(_make_event("evt-done", "bob", body={"userId": "alice"}), svc)["statusCode"] == 400
    assert handle_request(_make_event("evt-done", "bob", method="GET"), svc)["statusCode"] == 405


def test_post_draw_partial_splice_preserves_unaffected_pairs(
    fake_db: FakeSingleTableDB,
) -> None:
    # 4-cycle: alice -> bob -> carol -> dave -> alice. Bob withdraws.
    seed_matched_event(
        fake_db,
        event_id="evt-1",
        participants=["alice", "bob", "carol", "dave"],
        assignments={
            "alice": "bob",
            "bob": "carol",
            "carol": "dave",
            "dave": "alice",
        },
    )
    svc = _build_service(fake_db)

    resp = handle_request(_make_event("evt-1", "bob"), svc)
    assert resp["statusCode"] == 200
    body = json.loads(resp["body"])
    assert body["strategy"] == "PARTIAL_SPLICE"
    assert body["affectedCount"] == 1
    assert "alice" not in resp["body"] and "carol" not in resp["body"]

    assignments = _assert_indexes_consistent(fake_db, "evt-1")
    assert assignments == {
        "alice": "carol",  # spliced
        "carol": "dave",   # preserved
        "dave": "alice",   # preserved
    }
    assert fake_db.get_raw("EVENT#evt-1", "ASSIGNMENT#bob") is None
    assert fake_db.get_raw("EVENT#evt-1", "RECIPIENT_INDEX#bob") is None

    # Only Alice (affected giver) is notified.
    notifications = fake_db.list_prefix("EVENT#evt-1", "NOTIFICATION#")
    assert len(notifications) == 1
    assert notifications[0]["userId"] == "alice"
    assert notifications[0]["type"] == "ASSIGNMENT_UPDATED"
    assert "bob" not in notifications[0]["message"].lower()


def test_partial_swap_when_direct_splice_is_excluded(fake_db: FakeSingleTableDB) -> None:
    # Two 3-cycles: (alice -> bob -> carol -> alice) and (dave -> eve -> frank -> dave).
    # Bob withdraws; direct splice alice->carol is both excluded and a 2-cycle.
    # 1-swap with dave->eve merges into a valid 5-cycle, preserving 3 unaffected pairs.
    seed_matched_event(
        fake_db,
        event_id="evt-1",
        participants=["alice", "bob", "carol", "dave", "eve", "frank"],
        assignments={
            "alice": "bob",
            "bob": "carol",
            "carol": "alice",
            "dave": "eve",
            "eve": "frank",
            "frank": "dave",
        },
        exclusions={"alice": {"carol"}},
    )
    svc = _build_service(fake_db)

    resp = handle_request(_make_event("evt-1", "bob"), svc)
    assert resp["statusCode"] == 200
    body = json.loads(resp["body"])
    assert body["strategy"] == "PARTIAL_SWAP"
    assert body["affectedCount"] == 2

    assignments = _assert_indexes_consistent(fake_db, "evt-1")
    assert "bob" not in assignments
    assert "bob" not in assignments.values()
    assert assignments["alice"] == "eve"
    assert assignments["dave"] == "carol"
    # Unaffected pairs preserved
    assert assignments["carol"] == "alice"
    assert assignments["eve"] == "frank"
    assert assignments["frank"] == "dave"
    # Verify no 2-cycles exist
    for g, r in assignments.items():
        assert assignments[r] != g

    notified = {n["userId"] for n in fake_db.list_prefix("EVENT#evt-1", "NOTIFICATION#")}
    assert notified == {"alice", "dave"}


def test_impossible_partial_reassignment_triggers_full_redraw_via_member3(
    fake_db: FakeSingleTableDB,
) -> None:
    # 4-cycle: alice -> bob -> carol -> dave -> alice.
    # Excluding alice->carol blocks direct splice AND every 1-swap on this 4-cycle.
    # Only a full redraw (alice->dave->carol->alice) is valid.
    seed_matched_event(
        fake_db,
        event_id="evt-1",
        participants=["alice", "bob", "carol", "dave"],
        assignments={
            "alice": "bob",
            "bob": "carol",
            "carol": "dave",
            "dave": "alice",
        },
        exclusions={"alice": {"carol"}},
    )
    called_with: list[MatchingInput] = []

    def member3_matcher(payload: MatchingInput) -> dict[str, str]:
        called_with.append(payload)
        return {
            "alice": "dave",
            "dave": "carol",
            "carol": "alice",
        }

    svc = _build_service(fake_db, matcher=member3_matcher)
    resp = handle_request(_make_event("evt-1", "bob"), svc)
    assert resp["statusCode"] == 200
    body = json.loads(resp["body"])
    assert body["strategy"] == "FULL_REDRAW"
    assert len(called_with) == 1
    assert called_with[0].participant_ids == ["alice", "carol", "dave"]

    assignments = _assert_indexes_consistent(fake_db, "evt-1")
    assert assignments == {"alice": "dave", "dave": "carol", "carol": "alice"}
    assert fake_db.get_raw("EVENT#evt-1", "METADATA")["drawId"] == "draw-2"

    # Every remaining giver changed recipient here, so all 3 are notified with EVENT_REDRAWN.
    notifications = fake_db.list_prefix("EVENT#evt-1", "NOTIFICATION#")
    assert {n["userId"] for n in notifications} == {"alice", "carol", "dave"}
    assert all(n["type"] == "EVENT_REDRAWN" for n in notifications)


def test_full_redraw_failure_leaves_no_partial_state(fake_db: FakeSingleTableDB) -> None:
    seed_matched_event(
        fake_db,
        event_id="evt-1",
        participants=["alice", "bob", "carol", "dave"],
        assignments={
            "alice": "bob",
            "bob": "carol",
            "carol": "dave",
            "dave": "alice",
        },
        exclusions={"alice": {"carol"}},
    )

    def failing_matcher(_payload: MatchingInput) -> dict[str, str]:
        raise MatchingError("Unsatisfiable constraints")

    svc = _build_service(fake_db, matcher=failing_matcher)
    resp = handle_request(_make_event("evt-1", "bob"), svc)
    assert resp["statusCode"] == 409

    # Verify original state is completely intact.
    assert fake_db.get_raw("EVENT#evt-1", "PARTICIPANT#bob")["status"] == "ACTIVE"
    assert fake_db.get_raw("EVENT#evt-1", "METADATA")["version"] == 2
    assert _assert_indexes_consistent(fake_db, "evt-1") == {
        "alice": "bob",
        "bob": "carol",
        "carol": "dave",
        "dave": "alice",
    }
    assert fake_db.list_prefix("EVENT#evt-1", "NOTIFICATION#") == []


def test_invalid_matcher_output_rejected_before_commit(fake_db: FakeSingleTableDB) -> None:
    seed_matched_event(
        fake_db,
        event_id="evt-1",
        participants=["alice", "bob", "carol", "dave"],
        assignments={
            "alice": "bob",
            "bob": "carol",
            "carol": "dave",
            "dave": "alice",
        },
        exclusions={"alice": {"carol"}},
    )

    def bad_matcher(_payload: MatchingInput) -> dict[str, str]:
        return {"alice": "alice", "carol": "dave", "dave": "carol"}

    svc = _build_service(fake_db, matcher=bad_matcher)
    resp = handle_request(_make_event("evt-1", "bob"), svc)
    assert resp["statusCode"] == 409
    assert fake_db.get_raw("EVENT#evt-1", "PARTICIPANT#bob")["status"] == "ACTIVE"


def test_below_min_participants_resets_event_and_cleans_stale_assignments(
    fake_db: FakeSingleTableDB,
) -> None:
    seed_matched_event(
        fake_db,
        event_id="evt-1",
        participants=["alice", "bob", "carol"],
        assignments={"alice": "bob", "bob": "carol", "carol": "alice"},
        min_participants=3,
    )
    svc = _build_service(fake_db)

    resp = handle_request(_make_event("evt-1", "bob"), svc)
    assert resp["statusCode"] == 200
    body = json.loads(resp["body"])
    assert body["strategy"] == "EVENT_RESET"
    assert body["eventStatus"] == "OPEN"
    assert body["affectedCount"] == 2

    event_meta = fake_db.get_raw("EVENT#evt-1", "METADATA")
    assert event_meta["status"] == "OPEN"
    assert event_meta["drawId"] is None
    assert fake_db.list_prefix("EVENT#evt-1", "ASSIGNMENT#") == []
    assert fake_db.list_prefix("EVENT#evt-1", "RECIPIENT_INDEX#") == []

    notified = {n["userId"] for n in fake_db.list_prefix("EVENT#evt-1", "NOTIFICATION#")}
    assert notified == {"alice", "carol"}


def test_concurrent_matching_or_version_bump_returns_conflict_without_partial_writes(
    fake_db: FakeSingleTableDB,
) -> None:
    seed_matched_event(
        fake_db,
        event_id="evt-1",
        participants=["alice", "bob", "carol", "dave"],
        assignments={
            "alice": "bob",
            "bob": "carol",
            "carol": "dave",
            "dave": "alice",
        },
    )

    def simulate_concurrent_match(db: FakeSingleTableDB) -> None:
        meta = db._items[("EVENT#evt-1", "METADATA")]
        meta["version"] = 99
        meta["drawId"] = "draw-concurrent"

    fake_db.tx_hook = simulate_concurrent_match
    svc = _build_service(fake_db)

    resp = handle_request(_make_event("evt-1", "bob"), svc)
    assert resp["statusCode"] == 409
    # Rollback verified: Bob stays ACTIVE, no stale deletes, no notifications.
    assert fake_db.get_raw("EVENT#evt-1", "PARTICIPANT#bob")["status"] == "ACTIVE"
    assert fake_db.get_raw("EVENT#evt-1", "METADATA")["version"] == 99
    assert fake_db.list_prefix("EVENT#evt-1", "NOTIFICATION#") == []
    _assert_indexes_consistent(fake_db, "evt-1")


def test_concurrent_withdrawals_only_one_wins_per_version(
    fake_db: FakeSingleTableDB,
) -> None:
    seed_matched_event(
        fake_db,
        event_id="evt-1",
        participants=["alice", "bob", "carol", "dave", "eve"],
        assignments={
            "alice": "bob",
            "bob": "carol",
            "carol": "dave",
            "dave": "eve",
            "eve": "alice",
        },
    )
    svc = _build_service(fake_db)
    barrier = threading.Barrier(2)
    results: list[int] = []

    def worker(user: str) -> None:
        barrier.wait()
        resp = handle_request(_make_event("evt-1", user), svc)
        results.append(resp["statusCode"])

    t1 = threading.Thread(target=worker, args=("bob",))
    t2 = threading.Thread(target=worker, args=("dave",))
    t1.start()
    t2.start()
    t1.join()
    t2.join()

    # Wait: both may commit sequentially if one reads after the other, OR one gets 409.
    # In either case, database invariants MUST hold completely!
    assert all(code in (200, 409) for code in results)
    assert 200 in results
    assignments = _assert_indexes_consistent(fake_db, "evt-1")
    active = [
        p["userId"]
        for p in fake_db.list_prefix("EVENT#evt-1", "PARTICIPANT#")
        if p["status"] == "ACTIVE"
    ]
    assert set(assignments.keys()) == set(active)
    assert set(assignments.values()) == set(active)
