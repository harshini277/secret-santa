"""Unit tests for the constraint-based randomized Secret Santa matching algorithm."""

from __future__ import annotations

import unittest

from backend.functions.matching.algorithm import (
    check_matching_feasibility,
    generate_assignments,
    validate_matching,
)
from backend.functions.matching.models import (
    Assignment,
    ImpossibleMatchingError,
    InsufficientParticipantsError,
    InvalidParticipantStateError,
    Participant,
    ValidationError,
)


def _make_participants(count: int, *, restricted_map: dict[int, list[int]] | None = None) -> list[Participant]:
    restricted_map = restricted_map or {}
    return [
        Participant(
            user_id=f"user-{i}",
            display_name=f"Elf {i}",
            email=f"elf{i}@example.com",
            is_organizer=(i == 0),
            restricted_with=tuple(f"user-{r}" for r in restricted_map.get(i, [])),
        )
        for i in range(count)
    ]


class MatchingAlgorithmTests(unittest.TestCase):
    def test_two_participants_valid_mutual_exchange(self) -> None:
        participants = _make_participants(2)
        assignments = generate_assignments("evt-2", participants)

        self.assertEqual(len(assignments), 2)
        mapping = {a.giver_id: a.recipient_id for a in assignments}
        self.assertEqual(mapping, {"user-0": "user-1", "user-1": "user-0"})
        validate_matching(participants, (), assignments)

    def test_two_participants_with_restriction_is_impossible(self) -> None:
        participants = _make_participants(2)
        with self.assertRaises(ImpossibleMatchingError):
            generate_assignments("evt-2-blocked", participants, [("user-0", "user-1")])

        feasible, reason = check_matching_feasibility(participants, [("user-1", "user-0")])
        self.assertFalse(feasible)
        self.assertIsNotNone(reason)

    def test_many_participants_50_and_150(self) -> None:
        for size in (50, 150):
            participants = _make_participants(size)
            assignments = generate_assignments(f"evt-{size}", participants)
            self.assertEqual(len(assignments), size)

            givers = {a.giver_id for a in assignments}
            recipients = {a.recipient_id for a in assignments}
            expected = {p.user_id for p in participants}
            self.assertEqual(givers, expected)
            self.assertEqual(recipients, expected)
            for a in assignments:
                self.assertNotEqual(a.giver_id, a.recipient_id)

    def test_restricted_pairs_respected_in_both_directions(self) -> None:
        participants = _make_participants(8, restricted_map={0: [1]})
        pair_restrictions = [("user-2", "user-3"), ("user-4", "user-5")]
        forbidden = {
            ("user-0", "user-1"),
            ("user-1", "user-0"),
            ("user-2", "user-3"),
            ("user-3", "user-2"),
            ("user-4", "user-5"),
            ("user-5", "user-4"),
        }

        for _ in range(40):
            assignments = generate_assignments("evt-couples", participants, pair_restrictions)
            self.assertEqual(len(assignments), 8)
            for a in assignments:
                self.assertNotEqual(a.giver_id, a.recipient_id)
                self.assertNotIn((a.giver_id, a.recipient_id), forbidden)

    def test_impossible_hall_condition_detected(self) -> None:
        # 4 participants: users 0, 1, 2 all restrict one another -> all 3 can only gift user-3.
        participants = _make_participants(4)
        restrictions = [
            ("user-0", "user-1"),
            ("user-0", "user-2"),
            ("user-1", "user-2"),
        ]
        with self.assertRaises(ImpossibleMatchingError):
            generate_assignments("evt-hall", participants, restrictions)

        feasible, _ = check_matching_feasibility(participants, restrictions)
        self.assertFalse(feasible)

    def test_impossible_isolated_participant_detected(self) -> None:
        participants = _make_participants(4)
        restrictions = [("user-0", "user-1"), ("user-0", "user-2"), ("user-0", "user-3")]
        with self.assertRaises(ImpossibleMatchingError):
            generate_assignments("evt-isolated", participants, restrictions)

    def test_insufficient_participants_raises(self) -> None:
        for count in (0, 1):
            participants = _make_participants(count)
            with self.assertRaises(InsufficientParticipantsError):
                generate_assignments("evt-small", participants)

    def test_duplicate_and_reserved_participant_ids_rejected(self) -> None:
        dup = [
            Participant(user_id="user-1", display_name="A"),
            Participant(user_id="user-1", display_name="A clone"),
        ]
        with self.assertRaises(InvalidParticipantStateError):
            generate_assignments("evt-dup", dup)

        reserved = [
            Participant(user_id="__DRAW_META__", display_name="Bad"),
            Participant(user_id="user-2", display_name="Good"),
        ]
        with self.assertRaises(InvalidParticipantStateError):
            generate_assignments("evt-reserved", reserved)

    def test_validate_matching_catches_self_duplicate_and_restricted(self) -> None:
        participants = _make_participants(3)

        # Self assignment
        self_bad = [
            Assignment(event_id="e", giver_id="user-0", recipient_id="user-0", recipient_name="Elf 0"),
            Assignment(event_id="e", giver_id="user-1", recipient_id="user-2", recipient_name="Elf 2"),
            Assignment(event_id="e", giver_id="user-2", recipient_id="user-1", recipient_name="Elf 1"),
        ]
        with self.assertRaises(ValidationError):
            validate_matching(participants, (), self_bad)

        # Duplicate recipient
        dup_recipient = [
            Assignment(event_id="e", giver_id="user-0", recipient_id="user-1", recipient_name="Elf 1"),
            Assignment(event_id="e", giver_id="user-1", recipient_id="user-2", recipient_name="Elf 2"),
            Assignment(event_id="e", giver_id="user-2", recipient_id="user-2", recipient_name="Elf 2"),
        ]
        with self.assertRaises(ValidationError):
            validate_matching(participants, (), dup_recipient)

        # Restricted pair violated in reverse direction
        valid_unrestricted = [
            Assignment(event_id="e", giver_id="user-0", recipient_id="user-1", recipient_name="Elf 1"),
            Assignment(event_id="e", giver_id="user-1", recipient_id="user-2", recipient_name="Elf 2"),
            Assignment(event_id="e", giver_id="user-2", recipient_id="user-0", recipient_name="Elf 0"),
        ]
        with self.assertRaises(ValidationError):
            validate_matching(participants, [("user-1", "user-0")], valid_unrestricted)

    def test_randomized_draws_produce_varied_outcomes(self) -> None:
        participants = _make_participants(6)
        distinct_mappings = set()
        for _ in range(20):
            assignments = generate_assignments("evt-rand", participants)
            distinct_mappings.add(
                tuple(sorted((a.giver_id, a.recipient_id) for a in assignments))
            )
        self.assertGreater(len(distinct_mappings), 1)


if __name__ == "__main__":
    unittest.main()
