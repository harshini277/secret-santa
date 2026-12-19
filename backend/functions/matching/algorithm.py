"""Constraint-based randomized Secret Santa matching algorithm."""

from __future__ import annotations

import secrets
from typing import Dict, Iterable, List, Optional, Sequence, Set, Tuple

from .models import (
    RESERVED_GIVER_IDS,
    Assignment,
    ImpossibleMatchingError,
    InsufficientParticipantsError,
    InvalidParticipantStateError,
    Participant,
    ValidationError,
)

MAX_BACKTRACK_STEPS = 200_000


def normalize_restrictions(
    participant_ids: Set[str],
    restricted_pairs: Iterable[Tuple[str, str]],
) -> Set[Tuple[str, str]]:
    """Return a symmetric set of disallowed (giver, recipient) pairs."""
    blocked: Set[Tuple[str, str]] = set()
    for pair in restricted_pairs:
        if len(pair) != 2:
            raise ValidationError("Each restricted pair must contain exactly two participant IDs.")
        first, second = pair[0].strip(), pair[1].strip()
        if not first or not second or first == second:
            continue
        if first in participant_ids and second in participant_ids:
            blocked.add((first, second))
            blocked.add((second, first))
    return blocked


def _build_allowed_graph(
    participant_ids: Sequence[str],
    blocked: Set[Tuple[str, str]],
) -> Dict[str, List[str]]:
    """Build directed adjacency list excluding self-assignments and symmetric restrictions."""
    allowed: Dict[str, List[str]] = {}
    for giver in participant_ids:
        candidates = [
            recipient
            for recipient in participant_ids
            if recipient != giver and (giver, recipient) not in blocked
        ]
        allowed[giver] = candidates
    return allowed


def _has_perfect_bipartite_matching(
    participant_ids: Sequence[str],
    allowed: Dict[str, List[str]],
) -> Optional[Dict[str, str]]:
    """Check feasibility via Kuhn's maximum bipartite matching in O(V * E).

    Returns a valid giver -> recipient mapping if one exists, or None if impossible.
    """
    match_recipient_to_giver: Dict[str, str] = {}

    def dfs(giver: str, visited_recipients: Set[str]) -> bool:
        for recipient in allowed[giver]:
            if recipient in visited_recipients:
                continue
            visited_recipients.add(recipient)
            existing_giver = match_recipient_to_giver.get(recipient)
            if existing_giver is None or dfs(existing_giver, visited_recipients):
                match_recipient_to_giver[recipient] = giver
                return True
        return False

    for giver in participant_ids:
        if not dfs(giver, set()):
            return None

    return {giver: recipient for recipient, giver in match_recipient_to_giver.items()}


def _solve_randomized_mrv(
    participant_ids: Sequence[str],
    allowed: Dict[str, List[str]],
    rng: secrets.SystemRandom,
    max_steps: int = MAX_BACKTRACK_STEPS,
) -> Optional[Dict[str, str]]:
    """Find a randomized valid assignment using MRV + forward checking."""
    n = len(participant_ids)
    shuffled_allowed: Dict[str, List[str]] = {}
    for giver in participant_ids:
        choices = list(allowed[giver])
        rng.shuffle(choices)
        shuffled_allowed[giver] = choices

    # Reverse index: how many unassigned givers can still give to each unassigned recipient
    assigned_giver_to_recipient: Dict[str, str] = {}
    used_recipients: Set[str] = set()
    unassigned_givers: Set[str] = set(participant_ids)
    unassigned_recipients: Set[str] = set(participant_ids)
    steps = 0

    def pick_next_giver() -> Optional[Tuple[str, List[str]]]:
        best_giver: Optional[str] = None
        best_choices: Optional[List[str]] = None
        best_len = n + 1

        # Tie-break equally constrained givers randomly using pre-shuffled iteration order
        givers_order = list(unassigned_givers)
        rng.shuffle(givers_order)

        for giver in givers_order:
            available = [r for r in shuffled_allowed[giver] if r not in used_recipients]
            avail_len = len(available)
            if avail_len == 0:
                return (giver, [])
            if avail_len < best_len:
                best_len = avail_len
                best_giver = giver
                best_choices = available
                if best_len == 1:
                    break

        if best_giver is None or best_choices is None:
            return None
        return (best_giver, best_choices)

    def forward_check_recipients() -> bool:
        for recipient in unassigned_recipients:
            has_possible_giver = any(
                recipient in shuffled_allowed[g] for g in unassigned_givers
            )
            if not has_possible_giver:
                return False
        return True

    def backtrack() -> bool:
        nonlocal steps
        if not unassigned_givers:
            return True

        steps += 1
        if steps > max_steps:
            return False

        picked = pick_next_giver()
        if picked is None:
            return False
        giver, choices = picked
        if not choices:
            return False

        unassigned_givers.remove(giver)
        for recipient in choices:
            used_recipients.add(recipient)
            unassigned_recipients.remove(recipient)
            assigned_giver_to_recipient[giver] = recipient

            if forward_check_recipients() and backtrack():
                return True

            del assigned_giver_to_recipient[giver]
            unassigned_recipients.add(recipient)
            used_recipients.remove(recipient)
            if steps > max_steps:
                break

        unassigned_givers.add(giver)
        return False

    if backtrack() and len(assigned_giver_to_recipient) == n:
        return dict(assigned_giver_to_recipient)
    return None


def validate_matching(
    participants: Sequence[Participant],
    restricted_pairs: Iterable[Tuple[str, str]],
    assignments: Sequence[Assignment],
) -> None:
    """Strictly validate all Secret Santa matching invariants before persistence."""
    participant_ids = [p.user_id for p in participants]
    participant_id_set = set(participant_ids)
    if len(participant_ids) != len(participant_id_set):
        raise ValidationError("Duplicate participant IDs found during validation.")

    if len(assignments) != len(participants):
        raise ValidationError(
            f"Expected {len(participants)} assignments, got {len(assignments)}."
        )

    all_restrictions: List[Tuple[str, str]] = list(restricted_pairs)
    for participant in participants:
        for restricted_id in participant.restricted_with:
            all_restrictions.append((participant.user_id, restricted_id))
    blocked = normalize_restrictions(participant_id_set, all_restrictions)

    seen_givers: Set[str] = set()
    seen_recipients: Set[str] = set()

    for assignment in assignments:
        giver = assignment.giver_id
        recipient = assignment.recipient_id

        if giver not in participant_id_set or recipient not in participant_id_set:
            raise ValidationError("Assignment references an unknown or ineligible participant.")
        if giver == recipient:
            raise ValidationError(f"Self-assignment detected for participant '{giver}'.")
        if (giver, recipient) in blocked:
            raise ValidationError(
                f"Restricted pair violated between '{giver}' and '{recipient}'."
            )
        if giver in seen_givers:
            raise ValidationError(f"Duplicate giver assignment detected for '{giver}'.")
        if recipient in seen_recipients:
            raise ValidationError(f"Duplicate recipient assignment detected for '{recipient}'.")

        seen_givers.add(giver)
        seen_recipients.add(recipient)

    if seen_givers != participant_id_set or seen_recipients != participant_id_set:
        raise ValidationError("Matching does not cover all participants as both givers and recipients.")


def generate_assignments(
    event_id: str,
    participants: Sequence[Participant],
    restricted_pairs: Iterable[Tuple[str, str]] = (),
    *,
    created_at: str = "",
    rng: Optional[secrets.SystemRandom] = None,
) -> List[Assignment]:
    """Generate and validate a randomized Secret Santa matching for an event."""
    if not event_id or not event_id.strip():
        raise ValidationError("event_id must be a non-empty string.")

    if len(participants) < 2:
        raise InsufficientParticipantsError(
            "At least 2 active participants are required to generate Secret Santa assignments."
        )

    by_id: Dict[str, Participant] = {}
    for participant in participants:
        uid = participant.user_id.strip() if participant.user_id else ""
        if not uid or uid in RESERVED_GIVER_IDS:
            raise InvalidParticipantStateError("Participant has an invalid or reserved user_id.")
        if uid in by_id:
            raise InvalidParticipantStateError(f"Duplicate participant '{uid}' in event.")
        by_id[uid] = participant

    participant_ids = list(by_id.keys())
    participant_id_set = set(participant_ids)

    combined_restrictions: List[Tuple[str, str]] = list(restricted_pairs)
    for participant in participants:
        for other_id in participant.restricted_with:
            combined_restrictions.append((participant.user_id, other_id))

    blocked = normalize_restrictions(participant_id_set, combined_restrictions)
    allowed = _build_allowed_graph(participant_ids, blocked)

    for giver, candidates in allowed.items():
        if not candidates:
            raise ImpossibleMatchingError(
                f"No valid recipient available for participant '{by_id[giver].display_name}'."
            )

    secure_rng = rng or secrets.SystemRandom()
    shuffled_ids = list(participant_ids)
    secure_rng.shuffle(shuffled_ids)

    # Polynomial-time exact feasibility check (detects Hall's Marriage Theorem violations).
    shuffled_allowed = {
        gid: secure_rng.sample(allowed[gid], k=len(allowed[gid]))
        for gid in shuffled_ids
    }
    fallback_mapping = _has_perfect_bipartite_matching(shuffled_ids, shuffled_allowed)
    if fallback_mapping is None:
        raise ImpossibleMatchingError(
            "Impossible matching scenario: restrictions prevent every participant from giving and receiving one gift."
        )

    mapping = _solve_randomized_mrv(shuffled_ids, shuffled_allowed, secure_rng)
    if mapping is None:
        mapping = fallback_mapping

    assignments = [
        Assignment(
            event_id=event_id,
            giver_id=giver_id,
            recipient_id=recipient_id,
            recipient_name=by_id[recipient_id].display_name,
            recipient_email=by_id[recipient_id].email,
            created_at=created_at,
        )
        for giver_id, recipient_id in mapping.items()
    ]

    validate_matching(participants, combined_restrictions, assignments)
    return assignments


def check_matching_feasibility(
    participants: Sequence[Participant],
    restricted_pairs: Iterable[Tuple[str, str]] = (),
) -> Tuple[bool, Optional[str]]:
    """Determine if a participant list and restriction set can produce a valid draw."""
    if len(participants) < 2:
        return (False, "At least 2 active participants are needed to generate matches.")

    ids = [p.user_id for p in participants if p.user_id and p.user_id not in RESERVED_GIVER_IDS]
    if len(ids) != len(set(ids)) or len(ids) != len(participants):
        return (False, "Participant list contains duplicate or invalid user IDs.")

    id_set = set(ids)
    combined: List[Tuple[str, str]] = list(restricted_pairs)
    for participant in participants:
        for other_id in participant.restricted_with:
            combined.append((participant.user_id, other_id))

    blocked = normalize_restrictions(id_set, combined)
    allowed = _build_allowed_graph(ids, blocked)

    for gid, candidates in allowed.items():
        if not candidates:
            return (False, "Current restriction rules leave at least one participant with no valid recipient.")

    if _has_perfect_bipartite_matching(ids, allowed) is None:
        return (False, "Current restriction pairs make a complete Secret Santa matching impossible.")

    return (True, None)
