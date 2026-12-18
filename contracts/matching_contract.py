"""Shared matching algorithm contract for Member 3 (Matching) and Member 4 (Dropout).

Member 3 implements a concrete function conforming to `MatchingFunction`.
The dropout module invokes that function through `dropout.matching_adapter`
so there is only one Secret Santa matching algorithm across the codebase.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Optional, Protocol


@dataclass(frozen=True)
class MatchingInput:
    """Inputs required to generate a valid Secret Santa assignment graph."""

    participant_ids: list[str]
    exclusions: dict[str, set[str]] = field(default_factory=dict)
    seed: Optional[int] = None


class MatchingError(Exception):
    """Raised when no valid derangement exists for the given participants and exclusions."""


class MatchingFunction(Protocol):
    """Signature for Member 3's reusable matching implementation.

    Contract guarantees for returned mapping ``{giver_id: recipient_id}``:
    1. Exact bijection over ``payload.participant_ids``.
    2. No self-assignments (``giver_id != recipient_id``).
    3. No excluded assignments (``recipient_id not in payload.exclusions.get(giver_id, set())``).
    4. No mutual 2-cycles (``a -> b`` and ``b -> a``) when ``len(participant_ids) >= 3``.
    5. Raises ``MatchingError`` if no valid assignment exists.
    """

    def __call__(self, payload: MatchingInput) -> dict[str, str]: ...
