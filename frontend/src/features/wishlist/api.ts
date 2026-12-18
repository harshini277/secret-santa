import type {
  ApiErrorBody,
  ApiErrorDetail,
  MarkNotificationReadResponse,
  NotificationListResponse,
  WishlistApiConfig,
  WishlistDashboardResponse,
  WishlistInput,
  WishlistRecord,
  WithdrawRequest,
  WithdrawResponse,
} from './types';

export class WishlistApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: ApiErrorDetail[];

  constructor(status: number, code: string, message: string, details?: ApiErrorDetail[]) {
    super(message);
    this.name = 'WishlistApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function stripTrailingSlash(url: string): string {
  return url.replace(/\/+$/, '');
}

function encodeSegment(segment: string): string {
  return encodeURIComponent(segment);
}

async function parseErrorResponse(response: Response): Promise<WishlistApiError> {
  try {
    const body = (await response.json()) as Partial<ApiErrorBody>;
    if (body?.error?.message) {
      return new WishlistApiError(
        response.status,
        body.error.code || 'API_ERROR',
        body.error.message,
        body.error.details
      );
    }
  } catch {
    // Fall through to generic status error below.
  }
  return new WishlistApiError(
    response.status,
    'API_ERROR',
    `Request failed with status ${response.status}.`
  );
}

export function createWishlistApiClient(config: WishlistApiConfig) {
  const apiBase = stripTrailingSlash(config.apiBaseUrl);
  const notificationsBase = stripTrailingSlash(
    config.notificationsBaseUrl || config.apiBaseUrl
  );
  const fetchFn = config.fetchImpl ?? fetch;

  async function request<T>(
    baseUrl: string,
    path: string,
    init: RequestInit = {}
  ): Promise<T> {
    const token = await config.getAuthToken();
    if (!token) {
      throw new WishlistApiError(401, 'UNAUTHORIZED', 'Please sign in to continue.');
    }

    const headers = new Headers(init.headers);
    headers.set('Authorization', `Bearer ${token}`);
    headers.set('Accept', 'application/json');
    if (init.body !== undefined) {
      headers.set('Content-Type', 'application/json');
    }

    const response = await fetchFn(`${baseUrl}${path}`, {
      ...init,
      headers,
    });

    if (!response.ok) {
      throw await parseErrorResponse(response);
    }

    return (await response.json()) as T;
  }

  return {
    getWishlistDashboard(eventId: string): Promise<WishlistDashboardResponse> {
      return request<WishlistDashboardResponse>(
        apiBase,
        `/events/${encodeSegment(eventId)}/wishlist`,
        { method: 'GET' }
      );
    },

    async createWishlist(
      eventId: string,
      input: WishlistInput
    ): Promise<WishlistRecord> {
      const data = await request<{ wishlist: WishlistRecord }>(
        apiBase,
        `/events/${encodeSegment(eventId)}/wishlist`,
        {
          method: 'POST',
          body: JSON.stringify(input),
        }
      );
      return data.wishlist;
    },

    async updateWishlist(
      eventId: string,
      input: WishlistInput,
      expectedVersion?: number
    ): Promise<WishlistRecord> {
      const payload =
        expectedVersion !== undefined ? { ...input, expectedVersion } : input;
      const data = await request<{ wishlist: WishlistRecord }>(
        apiBase,
        `/events/${encodeSegment(eventId)}/wishlist`,
        {
          method: 'PUT',
          body: JSON.stringify(payload),
        }
      );
      return data.wishlist;
    },

    withdrawFromEvent(
      eventId: string,
      body: WithdrawRequest = {}
    ): Promise<WithdrawResponse> {
      return request<WithdrawResponse>(
        apiBase,
        `/events/${encodeSegment(eventId)}/withdraw`,
        {
          method: 'POST',
          body: JSON.stringify(body),
        }
      );
    },

    getNotifications(
      eventId: string,
      options: { unreadOnly?: boolean; limit?: number; nextToken?: string | null } = {}
    ): Promise<NotificationListResponse> {
      const params = new URLSearchParams();
      if (options.unreadOnly !== undefined) {
        params.set('unreadOnly', String(options.unreadOnly));
      }
      if (options.limit !== undefined) {
        params.set('limit', String(options.limit));
      }
      if (options.nextToken) {
        params.set('nextToken', options.nextToken);
      }
      const query = params.toString();
      const suffix = query ? `?${query}` : '';
      return request<NotificationListResponse>(
        notificationsBase,
        `/events/${encodeSegment(eventId)}/notifications${suffix}`,
        { method: 'GET' }
      );
    },

    markNotificationRead(
      eventId: string,
      notificationId: string
    ): Promise<MarkNotificationReadResponse> {
      return request<MarkNotificationReadResponse>(
        notificationsBase,
        `/events/${encodeSegment(eventId)}/notifications/${encodeSegment(notificationId)}/read`,
        { method: 'PATCH' }
      );
    },
  };
}

export type WishlistApiClient = ReturnType<typeof createWishlistApiClient>;
