import type { CommonApiClient } from '../features/events';
import { createMatchingApi, type MatchingApiClient } from '../features/matching';
import { createWishlistApiClient, type WishlistApiClient } from '../features/wishlist';
import type { UpdateProfilePayload, UserProfile } from '../types/shared';
import type { AppRuntimeConfig } from './config';

export class SharedApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'SharedApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function normalizeUrl(baseUrl: string, path: string): string {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return `${cleanBase}${cleanPath}`;
}

async function parseApiError(response: Response): Promise<SharedApiError> {
  try {
    const data = (await response.json()) as Record<string, unknown>;
    const err = data?.error;
    if (err && typeof err === 'object') {
      const nested = err as Record<string, unknown>;
      return new SharedApiError(
        response.status,
        typeof nested.code === 'string' ? nested.code : 'API_ERROR',
        typeof nested.message === 'string'
          ? nested.message
          : `Request failed with status ${response.status}.`,
        nested.details,
      );
    }
    if (typeof err === 'string' && typeof data.message === 'string') {
      return new SharedApiError(response.status, err, data.message);
    }
  } catch {
    // Non-JSON error body
  }
  return new SharedApiError(
    response.status,
    'API_ERROR',
    response.statusText || `Request failed with status ${response.status}.`,
  );
}

export function createCommonApiClient(
  baseUrl: string,
  getAuthToken: () => Promise<string | null> | string | null,
  fetchImpl: typeof fetch = fetch,
): CommonApiClient {
  async function request<T>(
    method: 'GET' | 'POST' | 'PUT' | 'PATCH',
    path: string,
    body?: unknown,
  ): Promise<T> {
    const token = await getAuthToken();
    if (!token || !token.trim()) {
      throw new SharedApiError(401, 'UNAUTHORIZED', 'Please sign in to continue.');
    }

    const headers: Record<string, string> = {
      Authorization: `Bearer ${token.trim()}`,
      Accept: 'application/json',
    };
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }

    const response = await fetchImpl(normalizeUrl(baseUrl, path), {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });

    if (!response.ok) {
      throw await parseApiError(response);
    }

    if (response.status === 204) {
      return {} as T;
    }

    return (await response.json()) as T;
  }

  return {
    get: <T = unknown>(url: string) => request<T>('GET', url),
    post: <T = unknown>(url: string, body?: unknown) => request<T>('POST', url, body),
    patch: <T = unknown>(url: string, body?: unknown) => request<T>('PATCH', url, body),
  };
}

export interface ProfileApiClient {
  getProfile: () => Promise<UserProfile>;
  updateProfile: (payload: UpdateProfilePayload) => Promise<UserProfile>;
}

export function createProfileApiClient(
  baseUrl: string,
  getAuthToken: () => Promise<string | null> | string | null,
  fetchImpl: typeof fetch = fetch,
): ProfileApiClient {
  async function request<T>(method: 'GET' | 'PUT', body?: unknown): Promise<T> {
    const token = await getAuthToken();
    if (!token || !token.trim()) {
      throw new SharedApiError(401, 'UNAUTHORIZED', 'Please sign in to continue.');
    }
    const headers: Record<string, string> = {
      Authorization: `Bearer ${token.trim()}`,
      Accept: 'application/json',
    };
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    const response = await fetchImpl(normalizeUrl(baseUrl, '/profile'), {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    if (!response.ok) {
      throw await parseApiError(response);
    }
    return (await response.json()) as T;
  }

  return {
    getProfile: () => request<UserProfile>('GET'),
    updateProfile: (payload: UpdateProfilePayload) => request<UserProfile>('PUT', payload),
  };
}

export interface SharedApiBundle {
  commonApiClient: CommonApiClient;
  profileApi: ProfileApiClient;
  matchingApi: MatchingApiClient;
  wishlistApi: WishlistApiClient;
}

export function createSharedApiClients(
  config: AppRuntimeConfig,
  getAuthToken: () => Promise<string | null> | string | null,
  fetchImpl?: typeof fetch,
): SharedApiBundle {
  return {
    commonApiClient: createCommonApiClient(config.apiBaseUrl, getAuthToken, fetchImpl),
    profileApi: createProfileApiClient(config.apiBaseUrl, getAuthToken, fetchImpl),
    matchingApi: createMatchingApi({
      baseUrl: config.apiBaseUrl,
      getAuthToken,
      fetchImpl,
    }),
    wishlistApi: createWishlistApiClient({
      apiBaseUrl: config.apiBaseUrl,
      notificationsBaseUrl: config.notificationsBaseUrl,
      getAuthToken,
      fetchImpl,
    }),
  };
}
