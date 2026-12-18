# Secret Santa Sorted — Shared Contracts

This folder is the **single source of truth** for cross-module interfaces in Secret Santa Sorted.

## Governance Rules

1. **No competing schemas:** Every backend Lambda and frontend feature must import or conform to the definitions here.
2. **Change control:** Any change to key patterns, attribute names, API paths, error codes, or `matching_contract.py` requires team review via Pull Request before merging.
3. **Privacy by default:** Never expose full assignment graphs, other participants' `email`, or another user's `giverId` / unassigned `recipientId`.
4. **Auth source of truth:** Protected APIs extract identity strictly from Cognito JWT claims (`requestContext.authorizer.jwt.claims.sub`). Never trust user IDs from request bodies or query strings.

## Contents

- [dynamodb-schema.md](./dynamodb-schema.md) — Single-table PK/SK design, attributes, locking rules, and transaction limits.
- [api-contracts.md](./api-contracts.md) — Wishlist, Dropout, Notification, Auth, and Error response contracts.
- [matching_contract.py](./matching_contract.py) — Protocol and dataclasses for Member 3's reusable matching algorithm.
- [types.ts](./types.ts) — Shared TypeScript enums and interfaces for frontend modules.

## Git Workflow

- `feat/shared-contracts` — Base contract PR (merge first).
- `feat/wishlist-dropout-backend` — `@swathika` (`backend/functions/wishlist/`, `backend/functions/dropout/`).
- `feat/wishlist-dropout-frontend` — `@swathika` (`frontend/src/features/wishlist/`).
- Other members develop in their own module folders against these contracts.
- Final integration PR wires `template.yaml`, `App.tsx`, Tailwind theme tokens, and Member 3's concrete matcher into `dropout/matching_adapter.py`.
