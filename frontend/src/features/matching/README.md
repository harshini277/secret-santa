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
- **`GiftRevealPage`** & **`GiftBoxAnimation`**: Animated Christmas gift unwrap reveal showing **only** the authenticated user's assigned recipient, or an appropriate message if the draw has not run yet.

## Privacy Guarantees

- All requests authenticate strictly via Cognito JWT `Authorization: Bearer <token>`.
- Neither `getMyAssignment()` nor `generateAssignments()` sends `giver_id` or `user_id` to the backend.
- Assignment recipient data is never rendered in `MatchingDashboard`.
