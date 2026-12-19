# Smart Secret Santa Matching Module

Owned paths:
- `backend/functions/matching/`
- `frontend/src/features/matching/`

## API Endpoints

1. **`POST /events/{eventId}/generate`** (`generate_handler`)
   - **Auth**: Requires verified Cognito JWT (`requestContext.authorizer.jwt.claims.sub`).
   - **Authorization**: Only the event organizer can trigger the draw (`403 FORBIDDEN_ORGANIZER_ONLY` otherwise).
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
   - **Auth**: Requires verified Cognito JWT (`sub`). Any `giver_id` or `user_id` supplied by query string or body is ignored.
   - **Authorization**: Caller must belong to the event (`403 NOT_EVENT_PARTICIPANT` otherwise).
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
   - Runs **Kuhn's maximum bipartite matching** ($O(|V|\cdot|E|)$) over a securely shuffled adjacency list to detect Hall's Marriage Theorem violations (e.g., 3 givers who can only gift to the same 2 recipients). Impossible graphs fail immediately with `422 IMPOSSIBLE_MATCHING`.
3. **Cryptographically Secure Randomization**:
   - Uses `secrets.SystemRandom` (OS CSPRNG) to shuffle participant traversal order and candidate recipient order.
   - Solves with **Minimum Remaining Values (MRV)** variable ordering + **forward checking** on remaining recipients to avoid dead ends while preserving randomized outcomes.
   - If the step budget (`200,000` steps) is reached on an adversarial dense graph, falls back to the securely shuffled Kuhn perfect matching so solvable instances never spuriously fail.
4. **Post-Generation Validation**:
   - `validate_matching()` verifies:
     - exact count matches active participants,
     - zero self-assignments,
     - zero symmetric restricted-pair violations,
     - every active participant gives once and receives once,
     - zero duplicate givers or recipients.

---

## Concurrency, Duplicate Prevention & Privacy

- **Concurrency / Duplicate Prevention**:
  - `acquire_draw_lock()` writes a sentinel metadata record (`giver_id = "__DRAW_META__"`) in the `Assignments` table with `ConditionExpression="attribute_not_exists(giver_id)"`.
  - Two concurrent `POST /generate` requests race on this conditional write: one acquires `IN_PROGRESS` and the second immediately receives `409 CONCURRENT_DRAW_IN_PROGRESS` (or `409 ALREADY_DRAWN` once finalized).
  - If validation or matching fails before saving, `release_draw_lock()` deletes only `IN_PROGRESS` locks so the organizer can fix constraints and retry.
  - For events up to 99 participants, `save_assignments()` uses DynamoDB `TransactWriteItems` to write all assignment records (each guarded by `attribute_not_exists(giver_id)`) and transition `__DRAW_META__` to `DRAWN` atomically.
- **Privacy**:
  - `get_my_assignment()` performs a single `GetItem` lookup keyed by `(event_id, caller_sub)` from the Cognito JWT.
  - No `Scan` or multi-item `Query` is ever exposed over `Assignments`, preventing participants and organizers from retrieving the full assignment graph.

---

## Known Limitations

1. **General Derangement vs. Single Hamiltonian Cycle**:
   - The algorithm guarantees every participant gives one gift and receives one gift, which permits disjoint cycles (for example, $A \leftrightarrow B$ and $C \leftrightarrow D$ when cross-group restrictions exist, or $A \leftrightarrow B$ with 2 participants). It does **not** force a single global Hamiltonian cycle, because symmetric restrictions can make a single cycle impossible even when a valid 1-to-1 Secret Santa assignment exists.
2. **DynamoDB `TransactWriteItems` 100-Item Limit**:
   - Atomic single-transaction writes apply up to 99 participants (`99` assignments + `1` metadata update). Events with 100+ participants fall back to conditional per-item writes with best-effort rollback under the `IN_PROGRESS` lock.
3. **Worst-Case Backtracking Distribution**:
   - On sparse or heavily restricted graphs that exceed `200,000` MRV backtracking steps, the fallback shuffled Kuhn matching still produces a valid random matching, though its distribution is biased by augmenting-path order rather than uniform over all derangements.
4. **Immutable Draw Lifecycle (Pre-Dropout)**:
   - Once `DRAWN`, `POST /generate` will refuse regeneration (`409 ALREADY_DRAWN`). Handling participant dropouts after a draw must be coordinated explicitly with the dropout module rather than silently overwriting existing assignments.

---

## DynamoDB Contract Assumptions

- **`PARTICIPANTS_TABLE`** (default `Participants`):
  - Keys: `event_id` (PK), `user_id` (SK)
  - Attributes read: `display_name` / `name`, `email` (optional), `status` (`ACTIVE`/`JOINED`/`ACCEPTED`/`CONFIRMED`), `is_organizer` or `role == "ORGANIZER"`, `restricted_with` / `exclusions` (list of user IDs).
- **`ASSIGNMENTS_TABLE`** (default `Assignments`):
  - Keys: `event_id` (PK), `giver_id` (SK)
  - Sentinel lock/state item: `giver_id = "__DRAW_META__"` (`status`, `drawn_at`, `drawn_by`, `participant_count`).
  - Assignment items: `recipient_id`, `recipient_name`, `recipient_email` (optional), `created_at`.
- **Optional `EVENTS_TABLE`**:
  - If set in Lambda environment, `events_table.get_item({"event_id": event_id})` is also checked for `organizer_id` and event-level `restricted_pairs`.
