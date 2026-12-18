# Wishlist & Dropout Frontend Feature (`frontend/src/features/wishlist/`)

Owner: `@swathika`

## Components

- `WishlistDashboard` — Main dashboard combining assignment notifications, create/edit wishlist workflow, and assigned recipient's wishlist card.
- `WishlistForm` — Reusable form for gift preferences, hobbies, interests, and notes with validation and character limits.
- `RecipientWishlistCard` — Read-only view displaying the authorized giver's recipient display name and wishlist (after draw only).
- `WithdrawConfirmation` — Confirmation page with pre/post-draw impact warnings, optional reason input, acknowledgement checkbox, and outcome summary.
- `AssignmentNotifications` — Displays assignment-change notifications with unread count and mark-as-read controls.

## Integration Example

```tsx
import {
  WishlistDashboard,
  WithdrawConfirmation,
} from '@/features/wishlist';

const apiConfig = {
  apiBaseUrl: import.meta.env.VITE_API_BASE_URL,
  // Configurable independently from apiBaseUrl:
  notificationsBaseUrl:
    import.meta.env.VITE_NOTIFICATIONS_API_BASE_URL ||
    import.meta.env.VITE_API_BASE_URL,
  getAuthToken: () => auth.getIdToken(),
};

<WishlistDashboard
  eventId={eventId}
  eventName={eventName}
  apiConfig={apiConfig}
  onNavigateToWithdraw={() => navigate(`/events/${eventId}/withdraw`)}
/>
```

## Theme Palette

Uses Christmas theme hex tokens directly so components work seamlessly before or after shared Tailwind theme customization:
- Deep forest green: `#143627` / `#0F291E` / `#1D4A35`
- Cream: `#FAF6EC`
- Warm gold: `#C89B3C` / `#E0B85A`
- Subtle holly red: `#8E2E2B` / `#A63A37`

## Running Tests

```bash
npx vitest run --config local-tests/vitest.config.ts
```
