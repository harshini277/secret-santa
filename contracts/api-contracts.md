# API Contracts — Wishlist, Dropout & Notifications

## Authentication

All endpoints require an Amazon Cognito JWT passed in the HTTP `Authorization` header:

```http
Authorization: Bearer <Cognito-JWT>
```

Backend Lambdas MUST read the authenticated user ID exclusively from:

```python
event["requestContext"]["authorizer"]["jwt"]["claims"]["sub"]
```

If missing or empty, return `401 Unauthorized`. Never read `userId` from request body, query params, or path params for authorization.

## Standard Error Envelope

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Human-readable description",
    "details": [
      { "field": "notes", "message": "Must be 1000 characters or fewer." }
    ]
  }
}
```

Common error codes: `UNAUTHORIZED` (401), `FORBIDDEN` (403), `NOT_FOUND` (404), `VALIDATION_ERROR` (400), `CONFLICT` (409), `INTERNAL_ERROR` (500).

---

## Wishlist Endpoints (`backend/functions/wishlist/`)

### Validation Limits

| Field | Type | Rules |
|---|---|---|
| `giftPreferences` | `string[]` | 0–20 items, trimmed, non-empty, each 1–120 chars |
| `hobbies` | `string[]` | 0–20 items, trimmed, non-empty, each 1–60 chars |
| `interests` | `string[]` | 0–20 items, trimmed, non-empty, each 1–60 chars |
| `notes` | `string` | Trimmed, 0–1000 chars |
| `expectedVersion` *(PUT only, optional)* | `int` | Positive integer >= 1 |

### `POST /events/{eventId}/wishlist`

Creates the authenticated participant's wishlist for the event.

- **Request body:**
  ```json
  {
    "giftPreferences": ["Cozy wool scarf", "Pour-over coffee kit"],
    "hobbies": ["Baking", "Hiking"],
    "interests": ["Sci-fi novels", "Botany"],
    "notes": "No peanuts please. Warm earth tones preferred."
  }
  ```
- **201 Created:**
  ```json
  {
    "wishlist": {
      "eventId": "evt-123",
      "giftPreferences": ["Cozy wool scarf", "Pour-over coffee kit"],
      "hobbies": ["Baking", "Hiking"],
      "interests": ["Sci-fi novels", "Botany"],
      "notes": "No peanuts please. Warm earth tones preferred.",
      "version": 1,
      "createdAt": "2026-12-18T12:00:00Z",
      "updatedAt": "2026-12-18T12:00:00Z"
    }
  }
  ```
- **Errors:** `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`, `403 FORBIDDEN` (not an active participant or event completed), `404 NOT_FOUND` (event missing), `409 CONFLICT` (wishlist already exists).

### `GET /events/{eventId}/wishlist`

Returns the authenticated user's own wishlist and, **only after the draw**, their assigned recipient's display name and wishlist. Never returns the recipient's `userId`, `email`, or any other pair's assignments.

- **200 OK:**
  ```json
  {
    "eventId": "evt-123",
    "drawStatus": "MATCHED",
    "myWishlist": {
      "eventId": "evt-123",
      "giftPreferences": ["Cozy wool scarf"],
      "hobbies": ["Baking"],
      "interests": ["Sci-fi novels"],
      "notes": "",
      "version": 1,
      "createdAt": "2026-12-18T12:00:00Z",
      "updatedAt": "2026-12-18T12:00:00Z"
    },
    "recipient": {
      "displayName": "Avery",
      "wishlist": {
        "eventId": "evt-123",
        "giftPreferences": ["Ceramic mug"],
        "hobbies": ["Gardening"],
        "interests": ["Jazz vinyl"],
        "notes": "Loves forest green.",
        "version": 2,
        "createdAt": "2026-12-18T12:05:00Z",
        "updatedAt": "2026-12-18T12:10:00Z"
      }
    }
  }
  ```
  - When `drawStatus` is not `MATCHED` or `COMPLETED`, or caller has no active assignment, `recipient` is `null`.
  - When the assigned recipient has not created a wishlist yet, `recipient.wishlist` is `null`.
  - When the caller has not created their own wishlist yet, `myWishlist` is `null`.
- **Errors:** `401 UNAUTHORIZED`, `403 FORBIDDEN`, `404 NOT_FOUND`.

### `PUT /events/{eventId}/wishlist`

Updates only the authenticated user's own wishlist.

- **Request body:** Same as `POST`, plus optional `expectedVersion` (`int`) for optimistic concurrency control.
- **200 OK:** `{ "wishlist": { ... } }` (with incremented `version`).
- **Errors:** `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`, `403 FORBIDDEN`, `404 NOT_FOUND` (event or wishlist missing), `409 CONFLICT` (`expectedVersion` mismatch or event completed).

---

## Dropout Endpoint (`backend/functions/dropout/`)

### `POST /events/{eventId}/withdraw`

Withdraws the authenticated active participant from an event.

- **Request body (optional):**
  ```json
  { "reason": "Unable to attend this year." }
  ```
  - `reason`: optional string, trimmed, max 300 chars.
- **200 OK:**
  ```json
  {
    "eventId": "evt-123",
    "participantStatus": "WITHDRAWN",
    "eventStatus": "MATCHED",
    "strategy": "PARTIAL_SPLICE",
    "affectedCount": 1,
    "withdrawnAt": "2026-12-18T14:30:00Z"
  }
  ```
  - `strategy` values: `"PRE_DRAW"` | `"PARTIAL_SPLICE"` | `"PARTIAL_SWAP"` | `"FULL_REDRAW"` | `"EVENT_RESET"`
  - Never returns other users' IDs, assignments, or who was paired with whom.
- **Errors:** `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`, `403 FORBIDDEN` (not a participant), `404 NOT_FOUND` (event missing), `409 CONFLICT` (already withdrawn, event completed, matching in progress, concurrent update, no valid reassignment exists, or atomic transaction limit exceeded).

---

## Notification API Contract (Configurable Base URL)

Frontend clients configure `notificationsBaseUrl` independently from `apiBaseUrl` so the UI does not depend on another member's internal Lambda structure.

Notification `type` values:
- `"ASSIGNMENT_CREATED"`
- `"ASSIGNMENT_UPDATED"`
- `"EVENT_REDRAWN"`
- `"EVENT_RESET"`

### `GET /events/{eventId}/notifications`

Query params:
- `unreadOnly` (`"true" | "false"`, default `"false"`)
- `limit` (int, 1–50, default `20`)
- `nextToken` (optional opaque pagination string)

- **200 OK:**
  ```json
  {
    "eventId": "evt-123",
    "items": [
      {
        "notificationId": "ntf-001",
        "eventId": "evt-123",
        "type": "ASSIGNMENT_UPDATED",
        "title": "Your Secret Santa match changed",
        "message": "A participant withdrew from the event, so you have been matched with a new recipient. Check your dashboard to view their wishlist.",
        "read": false,
        "drawId": "draw-2",
        "createdAt": "2026-12-18T14:30:00Z",
        "readAt": null
      }
    ],
    "unreadCount": 1,
    "nextToken": null
  }
  ```

### `PATCH /events/{eventId}/notifications/{notificationId}/read`

Marks a single notification belonging to the authenticated user as read.

- **200 OK:**
  ```json
  {
    "notificationId": "ntf-001",
    "read": true,
    "readAt": "2026-12-18T14:35:00Z"
  }
  ```
- **Errors:** `401 UNAUTHORIZED`, `403 FORBIDDEN`, `404 NOT_FOUND`.
