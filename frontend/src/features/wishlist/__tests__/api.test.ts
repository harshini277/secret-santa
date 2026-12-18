import { describe, expect, it, vi } from 'vitest';
import { createWishlistApiClient, WishlistApiError } from '../api';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('createWishlistApiClient', () => {
  it('uses separate notificationsBaseUrl and attaches Cognito bearer token', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse({
          eventId: 'evt-1',
          drawStatus: 'MATCHED',
          myWishlist: null,
          recipient: null,
        })
      )
      .mockResolvedValueOnce(
        jsonResponse({
          eventId: 'evt-1',
          items: [],
          unreadCount: 0,
          nextToken: null,
        })
      );

    const client = createWishlistApiClient({
      apiBaseUrl: 'https://api.example.com/',
      notificationsBaseUrl: 'https://notify.example.com/',
      getAuthToken: () => 'jwt-token-123',
      fetchImpl: fetchMock,
    });

    await client.getWishlistDashboard('evt-1');
    await client.getNotifications('evt-1', { unreadOnly: true, limit: 10 });

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      'https://api.example.com/events/evt-1/wishlist',
      expect.objectContaining({ method: 'GET' })
    );
    const firstHeaders = fetchMock.mock.calls[0]?.[1]?.headers as Headers;
    expect(firstHeaders.get('Authorization')).toBe('Bearer jwt-token-123');

    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      'https://notify.example.com/events/evt-1/notifications?unreadOnly=true&limit=10',
      expect.objectContaining({ method: 'GET' })
    );
  });

  it('throws 401 WishlistApiError when no auth token is available', async () => {
    const fetchMock = vi.fn<typeof fetch>();
    const client = createWishlistApiClient({
      apiBaseUrl: 'https://api.example.com',
      getAuthToken: () => null,
      fetchImpl: fetchMock,
    });

    await expect(client.getWishlistDashboard('evt-1')).rejects.toMatchObject({
      name: 'WishlistApiError',
      status: 401,
      code: 'UNAUTHORIZED',
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('maps API error envelope responses cleanly', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
      jsonResponse(
        {
          error: {
            code: 'CONFLICT',
            message: 'Cannot withdraw from a completed event.',
          },
        },
        409
      )
    );
    const client = createWishlistApiClient({
      apiBaseUrl: 'https://api.example.com',
      getAuthToken: () => 'jwt-token',
      fetchImpl: fetchMock,
    });

    try {
      await client.withdrawFromEvent('evt-1', { reason: 'Sick' });
      expect.unreachable('Expected WishlistApiError to be thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(WishlistApiError);
      const apiErr = err as WishlistApiError;
      expect(apiErr.status).toBe(409);
      expect(apiErr.code).toBe('CONFLICT');
      expect(apiErr.message).toBe('Cannot withdraw from a completed event.');
    }
  });
});
