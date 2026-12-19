# Frontend Matching Feature (`frontend/src/features/matching/`)

## Components & Usage

```tsx
import {
  createMatchingApi,
  GiftRevealPage,
  MatchingDashboard,
} from "@/features/matching";

const matchingApi = createMatchingApi({
  baseUrl: import.meta.env.VITE_API_BASE_URL,
  getAuthToken: () => getCognitoJwtToken(),
});
```

- **`MatchingDashboard`**: Shows participant count, readiness state, organizer-only **Generate Secret Santa** confirmation button, and clear empty-state messaging when assignments have not been generated. Never renders assignment recipients.
- **`GiftRevealPage`** & **`GiftBoxAnimation`**: Animated Christmas gift unwrap reveal showing **only** the authenticated user's assigned recipient, or an appropriate message if the draw has not run yet (or if a previously assigned recipient withdrew).

## Privacy Guarantees

- All requests authenticate strictly via Cognito JWT `Authorization: Bearer <token>`.
- Neither `getMyAssignment()` nor `generateAssignments()` sends `giver_id` or `user_id` to the backend.
- Assignment recipient data is never rendered in `MatchingDashboard`.

## Running Frontend Tests (Once Shared `frontend/` Setup Exists)

This feature depends on the shared `frontend/package.json` providing:
- Runtime: `react`, `react-dom`
- Styling/Build: `tailwindcss`, `vite`, `typescript`, `@types/react`, `@types/react-dom`
- Testing: `vitest`, `jsdom`, `@testing-library/react`, `@testing-library/jest-dom`

Once the shared frontend workspace is initialized and dependencies are installed (`npm install` in `frontend/`), run:

```bash
npx vitest run src/features/matching/__tests__
```
