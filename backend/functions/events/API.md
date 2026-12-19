# Secret Santa Sorted — Event Management Module API & Integration Contract

## Authentication & Authorization
All endpoints are protected by **Amazon Cognito JWT Authorizer** on **API Gateway HTTP API**.
- Verified user identity is extracted exclusively from `requestContext.authorizer.jwt.claims` (`sub`, `email`, `name` / `cognito:username`).
- Client-supplied `userId` values in request bodies or query strings are ignored.

---

## Endpoints

### 1. Create Event
`POST /events`

**Request Body**
```json
{
  "name": "Engineering Secret Santa",
  "description": "Annual holiday gift exchange",
  "budget": 35,
  "exchangeDate": "2026-12-24",
  "maxParticipants": 12
}
```

**Validation Rules**
- `name`: string, 3–100 chars
- `description`: optional string, max 1000 chars
- `budget`: finite number `> 0` and `<= 100000`
- `exchangeDate`: ISO `YYYY-MM-DD`, today or future UTC date
- `maxParticipants`: integer `3`–`500`

**Response (`201 Created`)**
```json
{
  "eventId": "evt_a1b2c3d4e5f6",
  "name": "Engineering Secret Santa",
  "description": "Annual holiday gift exchange",
  "budget": 35,
  "exchangeDate": "2026-12-24",
  "maxParticipants": 12,
  "participantCount": 1,
  "status": "OPEN",
  "organizerId": "cognito-sub-uuid",
  "inviteCode": "SANTA-4K9M-P2QX",
  "createdAt": "2026-12-18T12:00:00Z",
  "updatedAt": "2026-12-18T12:00:00Z",
  "participants": [
    {
      "eventId": "evt_a1b2c3d4e5f6",
      "userId": "cognito-sub-uuid",
      "displayName": "Clara Organizer",
      "email": "clara@example.com",
      "role": "ORGANIZER",
      "joinedAt": "2026-12-18T12:00:00Z"
    }
  ]
}
```

---

### 2. List Authenticated User's Events
`GET /events`

Returns all events where the caller (`sub`) is an organizer or participant.

**Response (`200 OK`)**
```json
{
  "events": [
    {
      "eventId": "evt_a1b2c3d4e5f6",
      "name": "Engineering Secret Santa",
      "description": "Annual holiday gift exchange",
      "budget": 35,
      "exchangeDate": "2026-12-24",
      "maxParticipants": 12,
      "participantCount": 1,
      "status": "OPEN",
      "organizerId": "cognito-sub-uuid",
      "inviteCode": "SANTA-4K9M-P2QX",
      "createdAt": "2026-12-18T12:00:00Z",
      "updatedAt": "2026-12-18T12:00:00Z"
    }
  ]
}
```

---

### 3. Get Event Details
`GET /events/{eventId}`

Requires the caller to be an enrolled participant (including organizer). Non-participants receive `403 FORBIDDEN`.

**Response (`200 OK`)**: Event object with `participants` array.

---

### 4. Update Event Details (Organizer Only)
`PATCH /events/{eventId}`

Only the event's `organizerId` may update settings. Non-organizers receive `403 FORBIDDEN`.

**Request Body (partial updates supported)**
```json
{
  "name": "Updated Winter Swap",
  "description": "Optional note",
  "budget": 50,
  "exchangeDate": "2026-12-26",
  "maxParticipants": 15,
  "status": "READY"
}
```

**Lifecycle Rules**
- `OPEN -> READY`: requires `participantCount >= 3`.
- `READY -> OPEN`: re-opens invitations before draw.
- `DRAWN -> COMPLETED`: marks finished exchange (`DRAWN` itself is set by the Assignments/Draw module).
- `name`, `description`, `budget`, `exchangeDate`, and `maxParticipants` cannot be edited once `DRAWN` or `COMPLETED` (`409 EVENT_LOCKED`).
- `maxParticipants` cannot be lowered below `participantCount`.

---

### 5. Join Event
`POST /events/{eventId}/join` (and `POST /events/join` when resolving solely by `inviteCode`)

**Request Body**
```json
{
  "inviteCode": "SANTA-4K9M-P2QX"
}
```

**Rules & Error Codes**
- Invalid or missing `inviteCode` -> `403 INVALID_INVITE_CODE` / `400 VALIDATION_ERROR`
- Duplicate join by same `sub` -> `409 ALREADY_JOINED`
- Event status is not `OPEN` -> `409 EVENT_CLOSED`
- `participantCount >= maxParticipants` -> `409 EVENT_FULL`

**Response (`200 OK`)**: Updated event object including updated `participants` list.

---

### 6. Leave Event
`POST /events/{eventId}/leave`

Allows a non-organizer participant to leave while status is `OPEN` or `READY`.
- If leaving drops a `READY` event below 3 participants, the event automatically reverts to `OPEN`.
- Organizers receive `409 ORGANIZER_CANNOT_LEAVE`.
- Leaving after `DRAWN` or `COMPLETED` returns `409 EVENT_LOCKED` (dropouts after draw are handled by the Assignments/Dropout module).

**Response (`200 OK`)**
```json
{
  "message": "You have left the event.",
  "eventId": "evt_a1b2c3d4e5f6",
  "participantCount": 2,
  "status": "OPEN"
}
```

---

## Standard Error Format
```json
{
  "error": {
    "code": "ALREADY_JOINED",
    "message": "You have already joined this event.",
    "details": {}
  }
}
```

---

## DynamoDB Single-Table Schema Contract
Environment variable: `EVENTS_TABLE_NAME` (or fallback `TABLE_NAME`).

| Entity | PK | SK | Notes |
| --- | --- | --- | --- |
| Event Metadata | `EVENT#<eventId>` | `METADATA` | Core attributes, `status`, `organizerId`, `inviteCode`, `participantCount` |
| Participant | `EVENT#<eventId>` | `PARTICIPANT#<userId>` | Role (`ORGANIZER` / `PARTICIPANT`), `displayName`, `email`, `joinedAt` |
| User Membership | `USER#<userId>` | `EVENT#<eventId>` | Supports `GET /events` for the caller without table scans |
| Invite Lookup | `INVITE#<inviteCode>` | `METADATA` | Maps `inviteCode -> eventId` for code-only join |

---

## Shared Integration Examples (Reference Only)

### Lambda Handlers (`backend/functions/events/handlers.py`)
- `events.handlers.create_event_handler` (`POST /events`)
- `events.handlers.list_events_handler` (`GET /events`)
- `events.handlers.get_event_handler` (`GET /events/{eventId}`)
- `events.handlers.update_event_handler` (`PATCH /events/{eventId}`)
- `events.handlers.join_event_handler` (`POST /events/{eventId}/join`, `POST /events/join`)
- `events.handlers.leave_event_handler` (`POST /events/{eventId}/leave`)
- Or single router `events.handlers.lambda_handler` for all routes above.

### Frontend Integration (`frontend/src/features/events/index.ts`)
Mount `<EventsModule />` inside the host app using your existing Cognito auth state and common API client:
```tsx
import { EventsModule } from './features/events';
import { commonApiClient } from './lib/apiClient';
import { useAuth } from './features/auth/useAuth';

export function EventsRoute() {
  const { user } = useAuth();
  return <EventsModule apiClient={commonApiClient} currentUser={user} />;
}
```
