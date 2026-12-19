"""Tests for DynamoDB repository locking, duplicate prevention, and concurrency."""

from __future__ import annotations

import threading
import unittest
from concurrent.futures import ThreadPoolExecutor

from backend.functions.matching.handlers import generate_matching_for_event
from backend.functions.matching.models import (
    AlreadyDrawnError,
    ConcurrentDrawError,
    DrawStatus,
    ImpossibleMatchingError,
)
from backend.functions.matching.repository import DRAW_META_GIVER_ID, MatchingRepository
from backend.functions.matching.tests.fakes import FakeDynamoDBClient, FakeTable


def _build_repo(participant_count: int = 5, *, restricted_pairs: list[list[str]] | None = None):
    participants_table = FakeTable(("event_id", "user_id"))
    assignments_table = FakeTable(("event_id", "giver_id"))
    events_table = FakeTable(("event_id",))

    events_table.seed(
        {
            "event_id": "evt-1",
            "organizer_id": "user-0",
            "restricted_pairs": restricted_pairs or [],
        }
    )

    for i in range(participant_count):
        participants_table.seed(
            {
                "event_id": "evt-1",
                "user_id": f"user-{i}",
                "display_name": f"Participant {i}",
                "email": f"p{i}@example.com",
                "role": "ORGANIZER" if i == 0 else "PARTICIPANT",
                "status": "ACTIVE",
            }
        )

    client = FakeDynamoDBClient({"Assignments": assignments_table})
    repo = MatchingRepository(
        participants_table=participants_table,
        assignments_table=assignments_table,
        events_table=events_table,
        dynamodb_client=client,
        participants_table_name="Participants",
        assignments_table_name="Assignments",
        events_table_name="Events",
    )
    return repo, participants_table, assignments_table, client


class RepositoryAndConcurrencyTests(unittest.TestCase):
    def test_duplicate_draw_is_prevented(self) -> None:
        repo, _, _, _ = _build_repo(4)
        first = generate_matching_for_event("evt-1", "user-0", repo)
        self.assertEqual(first["status"], DrawStatus.DRAWN.value)
        self.assertEqual(first["participantCount"], 4)

        with self.assertRaises(AlreadyDrawnError):
            generate_matching_for_event("evt-1", "user-0", repo)

    def test_concurrent_draws_allow_only_one_winner(self) -> None:
        repo, _, assignments_table, _ = _build_repo(8)
        barrier = threading.Barrier(6)

        def attempt_draw() -> str:
            barrier.wait()
            try:
                generate_matching_for_event("evt-1", "user-0", repo)
                return "SUCCESS"
            except (AlreadyDrawnError, ConcurrentDrawError):
                return "CONFLICT"

        with ThreadPoolExecutor(max_workers=6) as pool:
            outcomes = list(pool.map(lambda _: attempt_draw(), range(6)))

        self.assertEqual(outcomes.count("SUCCESS"), 1)
        self.assertEqual(outcomes.count("CONFLICT"), 5)

        meta = assignments_table.get_item(
            Key={"event_id": "evt-1", "giver_id": DRAW_META_GIVER_ID}
        )["Item"]
        self.assertEqual(meta["status"], DrawStatus.DRAWN.value)
        self.assertEqual(meta["participant_count"], 8)

    def test_impossible_draw_releases_in_progress_lock_for_retry(self) -> None:
        repo, _, assignments_table, _ = _build_repo(2, restricted_pairs=[["user-0", "user-1"]])

        with self.assertRaises(ImpossibleMatchingError):
            generate_matching_for_event("evt-1", "user-0", repo)

        meta_resp = assignments_table.get_item(
            Key={"event_id": "evt-1", "giver_id": DRAW_META_GIVER_ID}
        )
        self.assertNotIn("Item", meta_resp)

        # Organizer removes restriction (or adds 3rd participant) and retries cleanly
        repo.events_table.seed({"event_id": "evt-1", "organizer_id": "user-0", "restricted_pairs": []})
        result = generate_matching_for_event("evt-1", "user-0", repo)
        self.assertEqual(result["status"], DrawStatus.DRAWN.value)

    def test_transaction_failure_releases_lock_and_saves_nothing(self) -> None:
        repo, _, assignments_table, client = _build_repo(4)
        client.fail_next_transaction = True

        with self.assertRaises(AlreadyDrawnError):
            generate_matching_for_event("evt-1", "user-0", repo)

        self.assertEqual(len(assignments_table.items), 0)

    def test_over_99_participants_uses_conditional_fallback_safely(self) -> None:
        repo, _, assignments_table, _ = _build_repo(105)
        result = generate_matching_for_event("evt-1", "user-0", repo)
        self.assertEqual(result["participantCount"], 105)

        # 105 assignments + 1 __DRAW_META__ record
        self.assertEqual(len(assignments_table.items), 106)
        single = repo.get_my_assignment("evt-1", "user-50")
        self.assertIsNotNone(single)
        assert single is not None
        self.assertNotEqual(single.recipient_id, "user-50")

    def test_dropped_and_invited_participants_are_excluded(self) -> None:
        repo, participants_table, _, _ = _build_repo(3)
        participants_table.seed(
            {
                "event_id": "evt-1",
                "user_id": "user-dropped",
                "display_name": "Dropped Elf",
                "status": "DROPPED_OUT",
            }
        )
        participants_table.seed(
            {
                "event_id": "evt-1",
                "user_id": "user-invited",
                "display_name": "Pending Elf",
                "status": "INVITED",
            }
        )

        result = generate_matching_for_event("evt-1", "user-0", repo)
        self.assertEqual(result["participantCount"], 3)
        self.assertIsNone(repo.get_my_assignment("evt-1", "user-dropped"))
        self.assertIsNone(repo.get_my_assignment("evt-1", "user-invited"))


if __name__ == "__main__":
    unittest.main()
