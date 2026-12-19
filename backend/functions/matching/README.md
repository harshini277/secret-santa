# Smart Secret Santa Matching Module

Owned paths:
- `backend/functions/matching/`
- `frontend/src/features/matching/`

## API Endpoints

1. **`POST /events/{eventId}/generate`** (`generate_handler`)
   - **Auth**: Requires verified Cognito JWT (`requestContext.authorizer.jwt.claims.sub`).
   - **Authorization**: Strictly verifies the caller against the event's authoritative `organizer_id` (`Events` table / `__EVENT_META__`), falling back to participant `is_organizer` / `role == "ORGANIZER"` only when no event-level `organizer_id` is stored (`403 FORBIDDEN_ORGANIZER_ONLY` otherwise).
   - **Event Status Checks**: Blocks cancelled/closed/archived/completed events (`409 INVALID_EVENT_STATE`) and already-drawn events (`409 ALREADY_DRAWN`).
   - **Response (`201 Created`)**:
     ```json
     {
       "eventId": "evt-123",
       "status": "DRAWN",
       "participantCount": 8,
       "drawnAt": "2026-12-18T12:00:00+00:00"
     }
     ```
   - **Privacy**: Never returns the assignment list—even to the organizer.

2. **`GET /events/{eventId}/my-assignment`** (`get_my_assignment_handler`)
   - **Auth**: Requires verified Cognito JWT (`sub`). Rejects reserved `__` sentinel identifiers and ignores any `giver_id` or `user_id` supplied by query string or body.
   - **Authorization & Withdrawal Safety**: Caller must be an active participant (or authoritative non-participating organizer). Withdrawn/dropped/inactive callers receive `403 NOT_EVENT_PARTICIPANT` and never see stale assignments. If the caller's assigned recipient later withdrew, `assignment` is returned as `null` with a `readinessReason` indicating awaiting dropout reassignment.
   - **Response (`200 OK`)**:
     ```json
     {
       "eventId": "evt-123",
       "status": "DRAWN",
       "participantCount": 8,
       "isReady": true,
       "readinessReason": null,
       "isOrganizer": false,
       "drawnAt": "2026-12-18T12:00:00+00:00",
       "assignment": {
         "recipientId": "user-42",
         "recipientName": "Clara Oswald"
       }
     }
     ```
     When the draw has not run yet, `status` is `"NOT_DRAWN"` and `assignment` is `null`.

---

## Matching Algorithm & Guarantees

The matching engine (`backend/functions/matching/algorithm.py`) models Secret Santa matching as a **constrained perfect bipartite matching (derangement)** over active participants $V$:

1. **Directed Constraint Graph**:
   - Excludes self-edges $(u, u)$ for every $u \in V$.
   - Normalizes restricted pairs symmetrically: if $(u, v)$ is restricted, both $(u, v)$ and $(v, u)$ are excluded.
2. **Exact Feasibility Detection (Polynomial Time)**:
   - Immediately rejects events with fewer than 2 active participants or any participant whose allowed recipient set is empty.
   - Runs **Kuhn's maximum bipartite matching** ($O(|V|\cdot|E|)$) over a securely shuffled adjacency list to detect Hall's Marriage Theorem violations. Impossible graphs fail immediately with `422 IMPOSSIBLE_MATCHING`.
3. **Cryptographically Secure Randomization**:
   - Uses `secrets.SystemRandom` (OS CSPRNG) to shuffle participant traversal order and candidate recipient order.
   - Solves with **Minimum Remaining Values (MRV)** variable ordering + **forward checking** on remaining recipients.
   - If the step budget (`200,000` steps) is reached on an adversarial dense graph, falls back to the securely shuffled Kuhn perfect matching.
4. **Post-Generation Validation**:
   - `validate_matching()` verifies exact participant count, zero self-assignments, zero symmetric restricted-pair violations, 1-to-1 bijection, and zero duplicates.

---

## Concurrency, Sentinel Safety, Rollback & Privacy

- **Reserved Sentinel Namespace**:
  - `__DRAW_META__` (stored in `Assignments` with `item_type = "DRAW_META"`) and `__EVENT_META__` use the reserved `__` prefix.
  - Both `auth.py`, `algorithm.py`, and `repository.py` reject any real participant ID or JWT `sub` starting with `__` (`400 INVALID_PARTICIPANTS` / `401 UNAUTHORIZED`).
- **Concurrency & Stale Lock Recovery**:
  - `acquire_draw_lock()` writes `__DRAW_META__` (`status = "IN_PROGRESS"`) with `ConditionExpression="attribute_not_exists(giver_id) OR (#st = :in_progress AND started_at < :stale_before)"` (120s default lock timeout).
  - Active concurrent draws receive `409 CONCURRENT_DRAW_IN_PROGRESS`; completed draws receive `409 ALREADY_DRAWN` and can never be overwritten.
- **Transaction Limits & >99 Participant Fallback**:
  - Up to 99 participants: `save_assignments()` uses DynamoDB `TransactWriteItems` (99 assignment puts + 1 metadata update = 100-item DynamoDB transaction limit).
  - 100+ participants: falls back to conditional `put_item` (`attribute_not_exists`) per assignment followed by conditional `update_item` on `__DRAW_META__`. On partial failure, rollback deletes only items matching `created_at` from the failed attempt; if rollback itself fails, `RollbackIncompleteError` (`500`) is raised and the `IN_PROGRESS` lock is preserved so partial data is never masked.
- **Privacy**:
  - `get_my_assignment()` performs a single `GetItem` lookup keyed by `(event_id, caller_sub)` and verifies `item_type != "DRAW_META"`. No `Scan` or multi-item `Query` is ever performed on `Assignments`.

---

## Known Limitations

1. **General Derangement vs. Single Hamiltonian Cycle**: Permits disjoint cycles (e.g., 2-cycles when restrictions split groups) so solvable restricted instances do not falsely fail.
2. **Non-Atomic Writes Above 99 Participants**: Events with 100+ participants exceed DynamoDB's 100-item `TransactWriteItems` limit and rely on conditional writes plus best-effort conditional rollback under the `IN_PROGRESS` lock.
3. **Worst-Case Backtracking Distribution**: Graphs exceeding `200,000` MRV backtracking steps fall back to shuffled Kuhn augmenting-path matching.
4. **Immutable Draw Lifecycle**: Once `DRAWN`, `POST /generate` refuses regeneration (`409 ALREADY_DRAWN`); post-draw dropouts must be re-paired by the dropout module.

---

## DynamoDB Contract & Env Overrides

- **`PARTICIPANTS_TABLE`** (default `Participants`), key env overrides: `PARTICIPANTS_PK` (default `event_id`), `PARTICIPANTS_SK` (default `user_id`).
- **`ASSIGNMENTS_TABLE`** (default `Assignments`), key env overrides: `ASSIGNMENTS_PK` (default `event_id`), `ASSIGNMENTS_SK` (default `giver_id`).
- **Optional `EVENTS_TABLE`**: When configured, `load_event_context()` verifies event existence (`404 EVENT_NOT_FOUND`), authoritative `organizer_id`, `status`, `is_drawn`/`draw_status`, and event-level `restricted_pairs`.
