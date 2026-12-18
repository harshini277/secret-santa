"""Business logic for safe participant withdrawal and assignment preservation."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Any, Callable, Optional

try:
    from .errors import ConflictError, ForbiddenError, NotFoundError
    from .matching_adapter import MatchingAdapter, MatchingError
    from .notifications import build_notification_item
    from .repository import DropoutRepository
except ImportError:  # pragma: no cover
    from errors import ConflictError, ForbiddenError, NotFoundError
    from matching_adapter import MatchingAdapter, MatchingError
    from notifications import build_notification_item
    from repository import DropoutRepository

DEFAULT_MIN_PARTICIPANTS = 3


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def _new_draw_id() -> str:
    return f"draw-{uuid.uuid4().hex[:12]}"


def _is_pair_valid(
    giver: str,
    recipient: str,
    exclusions: dict[str, set[str]],
) -> bool:
    return giver != recipient and recipient not in exclusions.get(giver, set())


def _creates_two_cycle(
    updated_assignments: dict[str, str],
    giver: str,
    recipient: str,
    remaining_count: int,
) -> bool:
    if remaining_count < 3:
        return False
    return updated_assignments.get(recipient) == giver


def _try_partial_splice(
    *,
    withdrawing_giver: str,
    withdrawing_recipient: str,
    remaining_assignments: dict[str, str],
    exclusions: dict[str, set[str]],
    remaining_count: int,
) -> Optional[dict[str, str]]:
    """Direct splice: reassign w's giver to w's recipient if valid."""
    if not _is_pair_valid(withdrawing_giver, withdrawing_recipient, exclusions):
        return None
    if _creates_two_cycle(
        remaining_assignments, withdrawing_giver, withdrawing_recipient, remaining_count
    ):
        return None
    return {withdrawing_giver: withdrawing_recipient}


def _try_partial_one_swap(
    *,
    withdrawing_giver: str,
    withdrawing_recipient: str,
    remaining_assignments: dict[str, str],
    exclusions: dict[str, set[str]],
    remaining_count: int,
) -> Optional[dict[str, str]]:
    """Minimal 1-swap repair: pick one pair x -> y and replace with g -> y, x -> r."""
    for candidate_giver in sorted(remaining_assignments.keys()):
        if candidate_giver == withdrawing_giver:
            continue
        candidate_recipient = remaining_assignments[candidate_giver]
        if candidate_recipient == withdrawing_recipient:
            continue
        if not _is_pair_valid(withdrawing_giver, candidate_recipient, exclusions):
            continue
        if not _is_pair_valid(candidate_giver, withdrawing_recipient, exclusions):
            continue

        # Check no forbidden 2-cycles are created among remaining active assignments.
        trial = dict(remaining_assignments)
        trial[withdrawing_giver] = candidate_recipient
        trial[candidate_giver] = withdrawing_recipient
        if _creates_two_cycle(trial, withdrawing_giver, candidate_recipient, remaining_count):
            continue
        if _creates_two_cycle(trial, candidate_giver, withdrawing_recipient, remaining_count):
            continue
        return {
            withdrawing_giver: candidate_recipient,
            candidate_giver: withdrawing_recipient,
        }
    return None


class DropoutService:
    """Handles withdrawals before/after matching with atomic DynamoDB transactions."""

    def __init__(
        self,
        repository: DropoutRepository,
        matching_adapter: MatchingAdapter,
        now_fn: Callable[[], str] = _utc_now_iso,
        draw_id_fn: Callable[[], str] = _new_draw_id,
    ) -> None:
        self._repo = repository
        self._matcher = matching_adapter
        self._now = now_fn
        self._draw_id_fn = draw_id_fn

    def withdraw(
        self,
        event_id: str,
        user_id: str,
        reason: Optional[str] = None,
    ) -> dict[str, Any]:
        event = self._repo.get_event(event_id)
        if event is None:
            raise NotFoundError("Event not found.")

        participant = self._repo.get_participant(event_id, user_id)
        if participant is None:
            raise ForbiddenError("You are not a participant in this event.")
        if participant.get("status") != "ACTIVE":
            raise ConflictError("You have already withdrawn from this event.")

        event_status = str(event.get("status", "OPEN"))
        expected_version = int(event.get("version", 1))
        min_participants = max(2, int(event.get("minParticipants", DEFAULT_MIN_PARTICIPANTS)))
        withdrawn_at = self._now()

        if event_status == "COMPLETED":
            raise ConflictError("Cannot withdraw from a completed event.")
        if event_status == "MATCHING":
            raise ConflictError(
                "Matching is currently in progress. Please retry in a moment."
            )

        active_participants = self._repo.list_active_participants(event_id)
        remaining_ids = sorted(
            str(p["userId"]) for p in active_participants if str(p["userId"]) != user_id
        )
        new_count = len(remaining_ids)

        if event_status == "OPEN":
            self._repo.commit_withdrawal_transaction(
                event_id=event_id,
                user_id=user_id,
                expected_version=expected_version,
                expected_status=event_status,
                new_event_status="OPEN",
                new_draw_id=None,
                new_participant_count=new_count,
                withdrawn_at=withdrawn_at,
                withdraw_reason=reason,
                assignment_puts={},
                recipient_index_puts={},
                assignment_deletes=[],
                recipient_index_deletes=[],
                notifications=[],
            )
            return {
                "eventId": event_id,
                "participantStatus": "WITHDRAWN",
                "eventStatus": "OPEN",
                "strategy": "PRE_DRAW",
                "affectedCount": 0,
                "withdrawnAt": withdrawn_at,
            }

        if event_status != "MATCHED":
            raise ConflictError(f"Withdrawals are not supported while event status is {event_status}.")

        assignments = self._repo.list_assignments(event_id)
        recipient_indexes = self._repo.list_recipient_indexes(event_id)

        # Case 1: Remaining participants dropped below minimum -> clear stale draw cleanly.
        if new_count < min_participants:
            notifications = [
                build_notification_item(
                    event_id=event_id,
                    user_id=pid,
                    notification_type="EVENT_RESET",
                    draw_id=None,
                    created_at=withdrawn_at,
                )
                for pid in remaining_ids
            ]
            self._repo.commit_withdrawal_transaction(
                event_id=event_id,
                user_id=user_id,
                expected_version=expected_version,
                expected_status=event_status,
                new_event_status="OPEN",
                new_draw_id=None,
                new_participant_count=new_count,
                withdrawn_at=withdrawn_at,
                withdraw_reason=reason,
                assignment_puts={},
                recipient_index_puts={},
                assignment_deletes=sorted(assignments.keys()),
                recipient_index_deletes=sorted(recipient_indexes.keys()),
                notifications=notifications,
            )
            return {
                "eventId": event_id,
                "participantStatus": "WITHDRAWN",
                "eventStatus": "OPEN",
                "strategy": "EVENT_RESET",
                "affectedCount": len(remaining_ids),
                "withdrawnAt": withdrawn_at,
            }

        current_draw_id = event.get("drawId")
        exclusions = self._repo.list_exclusions(event_id)

        withdrawing_recipient = assignments.get(user_id)
        withdrawing_giver = recipient_indexes.get(user_id)
        if not withdrawing_giver:
            # Fallback if reverse index was not seeded yet.
            for g, r in assignments.items():
                if r == user_id:
                    withdrawing_giver = g
                    break

        remaining_assignments = {
            g: r for g, r in assignments.items() if g != user_id and r != user_id
        }

        assignment_puts: dict[str, str] = {}
        recipient_index_puts: dict[str, str] = {}
        affected_users: list[str] = []
        strategy = ""
        new_draw_id = current_draw_id
        notification_type = "ASSIGNMENT_UPDATED"

        # Case 2: Try partial reassignment (direct splice, then minimal 1-swap repair).
        if withdrawing_giver and withdrawing_recipient:
            splice = _try_partial_splice(
                withdrawing_giver=withdrawing_giver,
                withdrawing_recipient=withdrawing_recipient,
                remaining_assignments=remaining_assignments,
                exclusions=exclusions,
                remaining_count=new_count,
            )
            if splice is not None:
                strategy = "PARTIAL_SPLICE"
                assignment_puts = splice
            else:
                swap = _try_partial_one_swap(
                    withdrawing_giver=withdrawing_giver,
                    withdrawing_recipient=withdrawing_recipient,
                    remaining_assignments=remaining_assignments,
                    exclusions=exclusions,
                    remaining_count=new_count,
                )
                if swap is not None:
                    strategy = "PARTIAL_SWAP"
                    assignment_puts = swap

        if assignment_puts:
            recipient_index_puts = {r: g for g, r in assignment_puts.items()}
            affected_users = sorted(assignment_puts.keys())
        else:
            # Case 3: Partial reassignment impossible -> complete valid re-draw via Member 3.
            try:
                new_assignments = self._matcher.generate_redraw(remaining_ids, exclusions)
            except MatchingError as exc:
                raise ConflictError(
                    f"Unable to generate a valid Secret Santa reassignment: {exc}"
                ) from exc

            strategy = "FULL_REDRAW"
            new_draw_id = self._draw_id_fn()
            notification_type = "EVENT_REDRAWN"

            for giver_id, new_recipient_id in new_assignments.items():
                if assignments.get(giver_id) != new_recipient_id:
                    assignment_puts[giver_id] = new_recipient_id
                    affected_users.append(giver_id)
                if recipient_indexes.get(new_recipient_id) != giver_id:
                    recipient_index_puts[new_recipient_id] = giver_id
            affected_users.sort()

        notifications = [
            build_notification_item(
                event_id=event_id,
                user_id=uid,
                notification_type=notification_type,
                draw_id=new_draw_id,
                created_at=withdrawn_at,
            )
            for uid in affected_users
        ]

        assignment_deletes = [user_id] if user_id in assignments else []
        recipient_index_deletes = [user_id] if user_id in recipient_indexes else []

        self._repo.commit_withdrawal_transaction(
            event_id=event_id,
            user_id=user_id,
            expected_version=expected_version,
            expected_status=event_status,
            new_event_status="MATCHED",
            new_draw_id=new_draw_id,
            new_participant_count=new_count,
            withdrawn_at=withdrawn_at,
            withdraw_reason=reason,
            assignment_puts=assignment_puts,
            recipient_index_puts=recipient_index_puts,
            assignment_deletes=assignment_deletes,
            recipient_index_deletes=recipient_index_deletes,
            notifications=notifications,
        )

        return {
            "eventId": event_id,
            "participantStatus": "WITHDRAWN",
            "eventStatus": "MATCHED",
            "strategy": strategy,
            "affectedCount": len(affected_users),
            "withdrawnAt": withdrawn_at,
        }
