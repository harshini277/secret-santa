# Secret Santa Sorted — Agreed DynamoDB Schema

This document consolidates the DynamoDB schemas across [`contracts/dynamodb-schema.md`](../contracts/dynamodb-schema.md), [`backend/functions/auth/README.md`](../backend/functions/auth/README.md), [`backend/functions/events/API.md`](../backend/functions/events/API.md), and [`backend/template.yaml`](../backend/template.yaml).

---

## 1. Users Table (`UsersTable` — `USERS_TABLE_NAME`)

- **Table Resource:** `UsersTable` (`secret-santa-sorted-users-<env>`)
- **Primary Key:** `userId` (`S`, HASH — Cognito `sub` UUID)
- **Attributes:** `userId`, `email`, `name`, `city`, `createdAt`, `updatedAt`
- **Owner:** [`backend/functions/auth/`](../backend/functions/auth/README.md) (`GET /profile`, `PUT /profile`)

---

## 2. Event Single-Table (`SecretSantaTable` — `TABLE_NAME` / `EVENTS_TABLE_NAME`)

- **Table Resource:** `SecretSantaTable` (`secret-santa-sorted-<env>`)
- **Primary Key:** `PK` (String, HASH), `SK` (String, RANGE)
- **Global Secondary Index:** `GSI1` (`GSI1PK` HASH, `GSI1SK` RANGE)

### Events & Membership

| Entity | `PK` | `SK` | Key Attributes |
|---|---|---|---|
| **Event Metadata** | `EVENT#{eventId}` | `METADATA` | `entityType` (`"EVENT"`), `eventId`, `name`, `description`, `budget` (Decimal), `exchangeDate` (`YYYY-MM-DD`), `maxParticipants` (int), `participantCount` (int), `minParticipants` (int, default `3`), `status`, `version` (int, starts at `1`), `drawId` (`string \| null`), `organizerId`, `inviteCode`, `createdAt`, `updatedAt` |
| **User Event Link** | `USER#{userId}` | `EVENT#{eventId}` | `entityType` (`"USER_EVENT"`), `eventId`, `userId`, `role` (`"ORGANIZER" \| "PARTICIPANT"`), `joinedAt` |
| **Invite Lookup** | `INVITE#{inviteCode}` | `METADATA` | `entityType` (`"INVITE"`), `eventId`, `inviteCode`, `createdAt` |

### Participants & Exclusions

| Entity | `PK` | `SK` | Key Attributes |
|---|---|---|---|
| **Participant** | `EVENT#{eventId}` | `PARTICIPANT#{userId}` | `entityType` (`"PARTICIPANT"`), `eventId`, `userId`, `displayName`, `email`, `role` (`"ORGANIZER" \| "PARTICIPANT"`), `status` (`"ACTIVE" \| "WITHDRAWN"`), `joinedAt`, `withdrawnAt` (`string \| null`), `withdrawReason` (`string \| null`), `updatedAt` |
| **Exclusion** | `EVENT#{eventId}` | `EXCLUSION#{giverId}#{blockedRecipientId}` | `entityType` (`"EXCLUSION"`), `eventId`, `giverId`, `blockedRecipientId`, `createdAt` |

### Assignments & Draw Metadata

| Entity | `PK` | `SK` | Key Attributes |
|---|---|---|---|
| **Assignment (Forward)** | `EVENT#{eventId}` | `ASSIGNMENT#{giverId}` | `entityType` (`"ASSIGNMENT"`), `eventId`, `giverId`, `recipientId`, `recipientName`, `drawId`, `status` (`"ACTIVE"`), `assignedAt`, `updatedAt` |
| **Assignment (Reverse Index)** | `EVENT#{eventId}` | `RECIPIENT_INDEX#{recipientId}` | `entityType` (`"RECIPIENT_INDEX"`), `eventId`, `recipientId`, `giverId`, `drawId`, `updatedAt` |
| **Draw Lock / Metadata** | `EVENT#{eventId}` | `DRAW_META` | `entityType` (`"DRAW_META"`), `eventId`, `status` (`"IN_PROGRESS" \| "DRAWN"`), `drawId`, `drawn_by`, `started_at`, `drawn_at`, `participant_count` |

### Wishlists & Notifications

| Entity | `PK` | `SK` | Key Attributes |
|---|---|---|---|
| **Wishlist** | `EVENT#{eventId}` | `WISHLIST#{userId}` | `entityType` (`"WISHLIST"`), `eventId`, `userId`, `giftPreferences` (`string[]`), `hobbies` (`string[]`), `interests` (`string[]`), `notes` (`string`), `version` (int, starts at `1`), `createdAt`, `updatedAt` |
| **Notification** | `EVENT#{eventId}` | `NOTIFICATION#{userId}#{isoTimestamp}#{notificationId}` | `entityType` (`"NOTIFICATION"`), `notificationId`, `eventId`, `userId`, `type`, `title`, `message`, `read` (`bool`), `drawId` (`string \| null`), `createdAt`, `readAt` (`string \| null`) |

---

## Flagged Cross-Module Schema Gaps (Team Decision Needed)

1. **`Events` Lambda omits `version`, `drawId`, `minParticipants`, and `Participant.status`**:
   - `backend/functions/events/repository.py` writes `METADATA` without `version`, `drawId`, or `minParticipants`, and writes `PARTICIPANT#{userId}` without `status: "ACTIVE"`.
   - `backend/functions/wishlist/` and `backend/functions/dropout/` require `PARTICIPANT#{userId}.status == "ACTIVE"` and `METADATA.version` (int) for optimistic locking.
2. **`EventStatus` mismatch**:
   - `events` uses `OPEN | READY | DRAWN | COMPLETED`.
   - `contracts`, `wishlist`, `dropout`, and `backend/template.yaml` (`DRAWN_EVENT_STATUS=MATCHED`) use `OPEN | MATCHING | MATCHED | COMPLETED`.
