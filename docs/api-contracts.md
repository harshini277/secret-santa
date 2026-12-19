# Secret Santa Sorted — Shared API Contracts & Statuses

All protected routes are hosted on **API Gateway HTTP API** (`SecretSantaHttpApi`) with an **Amazon Cognito JWT Authorizer**.

- **Header:** `Authorization: Bearer <Cognito-JWT>`
- **Identity Source:** `event["requestContext"]["authorizer"]["jwt"]["claims"]["sub"]` (never trust client-supplied `userId` or `giver_id`).

---

## Shared Status Definitions

### Event Statuses (Needs Final Reconciliation)

| Module | Current Values |
|---|---|
| `contracts/types.ts`, `wishlist`, `dropout` | `OPEN` \| `MATCHING` \| `MATCHED` \| `COMPLETED` |
| `events` (`backend/functions/events/`, `frontend/src/features/events/`) | `OPEN` \| `READY` \| `DRAWN` \| `COMPLETED` |
| `matching` (`DrawStatus` on `DRAW_META`) | `NOT_DRAWN` \| `IN_PROGRESS` \| `DRAWN` (writes `DRAWN_EVENT_STATUS`, default `MATCHED`, onto Event `METADATA`) |

### Participant Statuses

| Status | Meaning | Eligible for Draw / Wishlist? |
|---|---|---|
| `ACTIVE` | Enrolled participant | Yes |
| `WITHDRAWN` | Left or dropped out | No (cannot view stale assignments or edit wishlists) |

---

## Endpoints by Module

### 1. Auth & User Profile (`backend/functions/auth/`)
- `GET /profile` — Returns authenticated user's profile from `UsersTable` (auto-provisions on first call from Cognito JWT claims) (`200 OK`)
- `PUT /profile` — Updates permitted fields (`name`, `city`) (`200 OK`)

### 2. Event Management (`backend/functions/events/`)
- `POST /events` — Create a new event (`201 Created`)
- `GET /events` — List authenticated caller's events (`200 OK`)
- `GET /events/{eventId}` — Get event details & participant list (`200 OK`, participant-only)
- `PATCH /events/{eventId}` — Update event settings or pre-draw status (`200 OK`, organizer-only)
- `POST /events/join` & `POST /events/{eventId}/join` — Join event with `inviteCode` (`200 OK`)
- `POST /events/{eventId}/leave` — Leave event pre-draw (`200 OK`, non-organizer only)

### 3. Smart Matching (`backend/functions/matching/`)
- `POST /events/{eventId}/generate` — Organizer-only draw generation (`201 Created`; never returns assignments)
- `GET /events/{eventId}/my-assignment` — Returns readiness, participant count, and **only** the authenticated caller's assigned recipient (`200 OK`)

### 4. Private Wishlists (`backend/functions/wishlist/`)
- `GET /events/{eventId}/wishlist` — Returns caller's `myWishlist` and (post-draw) assigned `recipient.displayName` + `recipient.wishlist` (`200 OK`)
- `POST /events/{eventId}/wishlist` — Create caller's wishlist (`201 Created`)
- `PUT /events/{eventId}/wishlist` — Update caller's wishlist with optional `expectedVersion` (`200 OK`)

### 5. Dropouts & Notifications (`backend/functions/dropout/`)
- `POST /events/{eventId}/withdraw` — Withdraw active participant (`200 OK`)
- `GET /events/{eventId}/notifications` *(contract defined in `contracts/api-contracts.md`; Lambda implementation not yet present in repo)*
- `PATCH /events/{eventId}/notifications/{notificationId}/read` *(contract defined in `contracts/api-contracts.md`; Lambda implementation not yet present in repo)*
