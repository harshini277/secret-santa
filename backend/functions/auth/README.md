# Secret Santa Sorted — Auth & User Profile Backend Module

## Ownership
`backend/functions/auth/`

## Endpoints

All endpoints are protected by **Amazon Cognito JWT Authorizer** on **API Gateway HTTP API (v2)**.
User identity is derived exclusively from `requestContext.authorizer.jwt.claims.sub`. Client-supplied `userId` values are rejected or ignored.

### `GET /profile`
Returns the authenticated user's profile from the `Users` DynamoDB table. On first access after Cognito sign-up/verification, automatically provisions the initial profile from verified Cognito claims (`sub`, `email`, `name`, optional `custom:city`).

**Response (`200 OK`)**
```json
{
  "userId": "cognito-sub-uuid",
  "email": "clara@example.com",
  "name": "Clara Claus",
  "city": "North Pole",
  "createdAt": "2026-12-18T10:00:00Z",
  "updatedAt": "2026-12-18T10:00:00Z"
}
```

### `PUT /profile`
Updates only permitted profile metadata (`name`, `city`) for the authenticated user (`sub`).

**Request Body**
```json
{
  "name": "Clara Claus",
  "city": "Seattle"
}
```

**Security & Validation Rules**
- `name`: string, 2–80 characters (optional on partial update, required if provided).
- `city`: string, 0–80 characters (empty string or `null` clears city).
- Rejects `password`, `passwordHash`, tokens, `userId`, `user_id`, `sub`, `email`, `role`, `isAdmin`, `groups`, and unknown fields with `400 VALIDATION_ERROR`.
- Passwords and tokens are **never** stored in DynamoDB or written to logs.

## Standard Error Format
Matches `backend/functions/events/API.md`:
```json
{
  "error": {
    "code": "UNAUTHORIZED",
    "message": "Missing verified Cognito JWT claims."
  }
}
```

## Users DynamoDB Table Schema
Environment variable: `USERS_TABLE_NAME` (fallback: `TABLE_NAME`, default: `SecretSantaUsersTable`).

| Attribute | Type | Notes |
| --- | --- | --- |
| `userId` | `S` (Partition Key) | Cognito `sub` UUID |
| `email` | `S` | Synced from Cognito verified claims |
| `name` | `S` | Display name |
| `city` | `S` | User's city |
| `createdAt` | `S` | ISO-8601 UTC timestamp |
| `updatedAt` | `S` | ISO-8601 UTC timestamp |

## Lambda Handlers
- `auth.handlers.get_profile_handler` (`GET /profile`)
- `auth.handlers.update_profile_handler` (`PUT /profile`)
- `auth.handlers.lambda_handler` (unified router for `GET`, `PUT`, `OPTIONS /profile`)

## SAM / Infrastructure Reference
See [`template-fragment.yaml`](./template-fragment.yaml) for the copy-pasteable CloudFormation/SAM definitions to merge into the team's single shared `template.yaml`. (No competing SAM template is created.)

## Running Tests
```bash
cd backend/functions
pytest auth/tests
```

> **Note:** Cloud deployment via `sam deploy` and live Cognito/DynamoDB end-to-end tests are **pending** until merged into the team's shared `template.yaml` and deployed to AWS.
