"""Adapter to invoke Member 3's reusable matching algorithm.

This module intentionally does NOT implement a competing matching algorithm.
During integration, wire Member 3's concrete function (matching
`contracts.matching_contract.MatchingFunction`) into `MatchingAdapter`.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Callable, Optional

try:
    from contracts.matching_contract import MatchingError, MatchingFunction, MatchingInput
except ImportError:  # pragma: no cover - flat Lambda package fallback
    @dataclass(frozen=True)
    class MatchingInput:  # type: ignore[no-redef]
        participant_ids: list[str]
        exclusions: dict[str, set[str]] = field(default_factory=dict)
        seed: Optional[int] = None

    class MatchingError(Exception):  # type: ignore[no-redef]
        pass

    MatchingFunction = Callable[[MatchingInput], dict[str, str]]  # type: ignore[misc, assignment]


def validate_assignments(
    assignments: dict[str, str],
    participant_ids: list[str],
    exclusions: dict[str, set[str]],
) -> None:
    """Verify Member 3's returned mapping satisfies the shared contract invariants."""
    expected = set(participant_ids)
    if set(assignments.keys()) != expected:
        raise MatchingError("Matcher returned giver set that does not match active participants.")
    if set(assignments.values()) != expected or len(assignments.values()) != len(expected):
        raise MatchingError("Matcher returned recipient set that is not a valid bijection.")

    disallow_two_cycles = len(participant_ids) >= 3
    for giver, recipient in assignments.items():
        if giver == recipient:
            raise MatchingError("Matcher returned a self-assignment.")
        if recipient in exclusions.get(giver, set()):
            raise MatchingError("Matcher violated an exclusion rule.")
        if disallow_two_cycles and assignments.get(recipient) == giver:
            raise MatchingError("Matcher returned a forbidden mutual 2-cycle.")


class MatchingAdapter:
    """Thin wrapper around Member 3's `MatchingFunction` with contract verification."""

    def __init__(self, matcher: Optional[MatchingFunction] = None) -> None:
        self._matcher = matcher

    @property
    def is_configured(self) -> bool:
        return self._matcher is not None

    def generate_redraw(
        self,
        participant_ids: list[str],
        exclusions: dict[str, set[str]],
        seed: Optional[int] = None,
    ) -> dict[str, str]:
        if self._matcher is None:
            raise MatchingError(
                "Matching algorithm is not wired yet. Connect Member 3's MatchingFunction "
                "in dropout.matching_adapter during integration."
            )
        payload = MatchingInput(
            participant_ids=list(participant_ids),
            exclusions={k: set(v) for k, v in exclusions.items()},
            seed=seed,
        )
        result = self._matcher(payload)
        validate_assignments(result, participant_ids, exclusions)
        return dict(result)
