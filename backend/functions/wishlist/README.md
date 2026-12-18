# Wishlist Backend (`backend/functions/wishlist/`)

Owner: `@swathika`

Implements the wishlist endpoints defined in [contracts/api-contracts.md](../../../contracts/api-contracts.md):

- `POST /events/{eventId}/wishlist` — Create the authenticated participant's wishlist (`attribute_not_exists`).
- `GET /events/{eventId}/wishlist` — Return the caller's own wishlist and, only when the event is `MATCHED` or `COMPLETED`, the assigned recipient's display name and wishlist.
- `PUT /events/{eventId}/wishlist` — Update only the caller's own wishlist (`attribute_exists` + optional optimistic `expectedVersion`).

## Security & Privacy

- Reads identity solely from `requestContext.authorizer.jwt.claims.sub`.
- Rejects unexpected request body fields (such as spoofed `userId`).
- Never exposes the recipient's `userId`, `email`, or any other participants' wishlists/assignments.
- Validates array sizes, string lengths, and control characters.

## Environment Variables

- `TABLE_NAME` — Name of the shared DynamoDB table (configured via shared SAM `template.yaml` at integration time).

## Running Tests

```bash
pytest backend/functions/wishlist/tests
```
