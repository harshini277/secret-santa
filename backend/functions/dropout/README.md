# Dropout & Withdrawal Backend (`backend/functions/dropout/`)

Owner: `@swathika`

Implements `POST /events/{eventId}/withdraw` from [contracts/api-contracts.md](../../../contracts/api-contracts.md).

## Reassignment Strategy

1. **Before draw (`OPEN`):** Marks participant `WITHDRAWN` and decrements `participantCount`.
2. **Completed or matching-in-progress (`COMPLETED` / `MATCHING`):** Rejected with `409 Conflict`.
3. **Below `minParticipants` (default `3`, minimum `2`):** Clears stale assignments and reverse indexes atomically, sets `status = OPEN`, and notifies remaining active participants (`EVENT_RESET`).
4. **Partial splice (`PARTIAL_SPLICE`):** Connects `giver(w) -> recipient(w)` directly when valid (no self-match, no exclusion, no mutual 2-cycle when remaining >= 3). Only `giver(w)` is updated and notified.
5. **Partial 1-swap repair (`PARTIAL_SWAP`):** Finds one active pair `x -> y` and replaces it with `giver(w) -> y` and `x -> recipient(w)`. Preserves all other pairs and notifies only `giver(w)` and `x`.
6. **Full valid re-draw (`FULL_REDRAW`):** Invokes **Member 3's** `MatchingFunction` through `matching_adapter.py`, validates contract invariants, commits atomically, and notifies only participants whose assigned recipient actually changed.

## Atomicity & Concurrency

- Uses DynamoDB `TransactWriteItems` with optimistic lock `ConditionExpression: #version = :expected_version AND #status = :expected_status` on `EVENT#{eventId} / METADATA`.
- Checks participant `status = "ACTIVE"` conditionally inside the same transaction.
- Rejects cleanly with `409 Conflict` on concurrent matching/withdrawal or if a full re-draw exceeds DynamoDB's 100-item transaction ceiling.
- Deletes stale `ASSIGNMENT#{w}` and `RECIPIENT_INDEX#{w}` records inside the same transaction.

## Integration with Member 3

Pass Member 3's concrete matching function (conforming to [contracts/matching_contract.py](../../../contracts/matching_contract.py)) into `MatchingAdapter(matcher=...)` inside `handler.py` during the integration PR. No duplicate matching algorithm is included in this module.

## Running Tests

```bash
pytest backend/functions/dropout/tests
```
