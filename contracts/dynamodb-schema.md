# DynamoDB Single-Table Schema

Environment variable: `TABLE_NAME` (never hardcode table names or AWS credentials).

## Primary Key Design

Every event-scoped entity shares partition key `PK = EVENT#{eventId}` so that:
- Reads are single-partition and strongly consistent (`ConsistentRead=True`).
- `TransactWriteItems` updates event state, participants, assignments, reverse indexes, and notifications atomically.

| Entity | `PK` | `SK` | Key Attributes |
|---|---|---|---|
| **Event** | `EVENT#{eventId}` | `METADATA` | `entityType` (`"EVENT"`), `eventId`, `name`, `status` (`"OPEN" \| "MATCHING" \| "MATCHED" \| "COMPLETED"`), `version` (int, starts at `1`), `drawId` (`string \| null`), `participantCount` (int), `minParticipants` (int, default `3`), `createdBy`, `createdAt`, `updatedAt` |
| **Participant** | `EVENT#{eventId}` | `PARTICIPANT#{userId}` | `entityType` (`"PARTICIPANT"`), `eventId`, `userId`, `displayName`, `status` (`"ACTIVE" \| "WITHDRAWN"`), `joinedAt`, `withdrawnAt` (`string \| null`), `withdrawReason` (`string \| null`), `updatedAt` |
| **Exclusion** *(Member 3)* | `EVENT#{eventId}` | `EXCLUSION#{giverId}#{blockedRecipientId}` | `entityType` (`"EXCLUSION"`), `eventId`, `giverId`, `blockedRecipientId`, `createdAt` |
| **Wishlist** | `EVENT#{eventId}` | `WISHLIST#{userId}` | `entityType` (`"WISHLIST"`), `eventId`, `userId`, `giftPreferences` (`list[str]`), `hobbies` (`list[str]`), `interests` (`list[str]`), `notes` (`str`), `version` (int, starts at `1`), `createdAt`, `updatedAt` |
| **Assignment (forward)** | `EVENT#{eventId}` | `ASSIGNMENT#{giverId}` | `entityType` (`"ASSIGNMENT"`), `eventId`, `giverId`, `recipientId`, `drawId`, `status` (`"ACTIVE"`), `assignedAt`, `updatedAt` |
| **Assignment (reverse index)** | `EVENT#{eventId}` | `RECIPIENT_INDEX#{recipientId}` | `entityType` (`"RECIPIENT_INDEX"`), `eventId`, `recipientId`, `giverId`, `drawId`, `updatedAt` |
| **Notification** | `EVENT#{eventId}` | `NOTIFICATION#{userId}#{isoTimestamp}#{notificationId}` | `entityType` (`"NOTIFICATION"`), `notificationId`, `eventId`, `userId`, `type`, `title`, `message`, `read` (`bool`), `drawId` (`string \| null`), `createdAt`, `readAt` (`string \| null`) |

### Optional GSI (For User-Level Event Listing Only)

Not required by the wishlist or dropout modules:
- `GSI1PK = USER#{userId}`
- `GSI1SK = EVENT#{eventId}`

## Consistency & Concurrency Rules

1. **Reverse index maintenance:** Every write or delete to `ASSIGNMENT#{giverId}` MUST update/delete the matching `RECIPIENT_INDEX#{recipientId}` inside the **same `TransactWriteItems` call**.
2. **Optimistic locking on `Event`:** Both Member 3's matching draw and dropout withdrawal MUST include a condition on `EVENT#{eventId} / METADATA`:
   - `ConditionExpression: "#version = :expected_version AND #status = :expected_status"`
   - Increment `version` by `1` on commit.
   - Return HTTP `409 Conflict` when `TransactionCanceledException` indicates a conditional check failure.
3. **Wishlist ownership & optimistic locking:**
   - `POST` uses `attribute_not_exists(PK) AND attribute_not_exists(SK)`.
   - `PUT` uses `attribute_exists(PK) AND attribute_exists(SK)` (plus `#version = :expected_version` when supplied) and increments `version`.
4. **DynamoDB 100-item transaction ceiling:**
   - Pre-draw withdrawal: `2` items (`Event`, `Participant`).
   - Partial splice reassignment (`g -> r`): `<= 7` items (independent of group size).
   - Partial 1-swap repair (`g -> y`, `x -> r`): `<= 10` items (independent of group size).
   - Full atomic re-draw (`k` remaining active participants): up to `4 + 3k` items (atomic up to `31` remaining active participants). If a full re-draw exceeds `100` transaction items, the dropout handler rejects atomically with `409 Conflict` rather than committing partial state.
5. **Participant status guard:**
   - Wishlist writes require the caller's `PARTICIPANT#{userId}` record to exist with `status = "ACTIVE"`.
   - Withdrawals require `status = "ACTIVE"` and `Event.status != "COMPLETED"`.
   - Recipient wishlist reads require `Event.status == "MATCHED"`, caller `status == "ACTIVE"`, and an active `ASSIGNMENT#{callerId}` record pointing to a currently active recipient.
