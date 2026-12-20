import type {
  AuthMode,
  BigRevealResponse,
  CurrencyCode,
  DashboardData,
  DropoutPreview,
  ElfNote,
  ElfPostResponse,
  EventDetailResponse,
  EventSummary,
  GiftStatus,
  MatchProof,
  MyMatchResponse,
  RestrictedPair,
  RestrictionDirection,
  UserProfile,
  Wishlist,
  WishlistItem,
  WishlistPriority,
} from '../types';

export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '');
export const CONFIGURED_AUTH_MODE: AuthMode =
  (import.meta.env.VITE_AUTH_MODE || 'local').toLowerCase() === 'cognito' ? 'cognito' : 'local';

export class ApiError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(status: number, message: string, code = 'ERROR', details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

let tokenGetter: () => Promise<string | null> = async () => null;
let onUnauthorized: () => void = () => {};

export function configureApiAuth(
  getToken: () => Promise<string | null>,
  handleUnauthorized: () => void,
) {
  tokenGetter = getToken;
  onUnauthorized = handleUnauthorized;
}

async function request<T>(
  method: string,
  path: string,
  { body, auth = true }: { body?: unknown; auth?: boolean } = {},
): Promise<T> {
  const headers: Record<string, string> = {};
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (auth) {
    const token = await tokenGetter();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(
      0,
      'Could not reach the backend server. Make sure the API is running and check your connection.',
      'NETWORK_ERROR',
    );
  }

  const text = await res.text();
  let payload: Record<string, unknown> | null = null;
  try {
    payload = text ? (JSON.parse(text) as Record<string, unknown>) : null;
  } catch {
    payload = null;
  }

  if (!res.ok) {
    if (res.status === 401 && auth) {
      onUnauthorized();
    }
    throw new ApiError(
      res.status,
      typeof payload?.error === 'string'
        ? payload.error
        : `Request failed with status ${res.status}.`,
      typeof payload?.code === 'string' ? payload.code : 'REQUEST_FAILED',
      payload?.details,
    );
  }

  return payload as T;
}

export const api = {
  health: () =>
    request<{ ok: boolean; authMode: AuthMode; dataStore: string }>('GET', '/health', {
      auth: false,
    }),

  // Local dev auth (server rejects when AUTH_MODE=cognito)
  localRegister: (name: string, email: string, password: string) =>
    request<{ token: string; user: UserProfile; authMode: AuthMode }>(
      'POST',
      '/local-auth/register',
      { body: { name, email, password }, auth: false },
    ),
  localLogin: (email: string, password: string) =>
    request<{ token: string; user: UserProfile; authMode: AuthMode }>(
      'POST',
      '/local-auth/login',
      { body: { email, password }, auth: false },
    ),
  localForgotPassword: (email: string) =>
    request<{ ok: boolean; message: string; devResetCode?: string }>(
      'POST',
      '/local-auth/forgot-password',
      { body: { email }, auth: false },
    ),
  localResetPassword: (email: string, code: string, newPassword: string) =>
    request<{ ok: boolean; message: string }>('POST', '/local-auth/reset-password', {
      body: { email, code, newPassword },
      auth: false,
    }),

  // Profile
  getMe: () => request<{ user: UserProfile; authMode: AuthMode }>('GET', '/me'),
  updateMe: (name: string) => request<{ user: UserProfile }>('PUT', '/me', { body: { name } }),

  // Dashboard
  getDashboard: () => request<DashboardData>('GET', '/dashboard'),

  // One-click demo event (Local Dev Mode only)
  seedDemoEvent: () =>
    request<{ event: EventDetailResponse['event']; proof: MatchProof }>(
      'POST',
      '/demo/seed-event',
    ),

  // Wishlists (caller only)
  getMyWishlist: () => request<{ wishlist: Wishlist }>('GET', '/wishlists/me'),
  updateMyPreferences: (preferences: string, tags?: string[]) =>
    request<{ wishlist: Wishlist }>('PUT', '/wishlists/me', {
      body: tags !== undefined ? { preferences, tags } : { preferences },
    }),
  addWishlistItem: (item: {
    title: string;
    note: string;
    url: string;
    priority: WishlistPriority;
  }) => request<{ item: WishlistItem; wishlist: Wishlist }>('POST', '/wishlists/me/items', { body: item }),
  updateWishlistItem: (
    itemId: string,
    item: { title: string; note: string; url: string; priority: WishlistPriority },
  ) =>
    request<{ item: WishlistItem; wishlist: Wishlist }>(
      'PUT',
      `/wishlists/me/items/${encodeURIComponent(itemId)}`,
      { body: item },
    ),
  deleteWishlistItem: (itemId: string) =>
    request<{ wishlist: Wishlist }>('DELETE', `/wishlists/me/items/${encodeURIComponent(itemId)}`),

  // Events
  listEvents: () => request<{ events: EventSummary[] }>('GET', '/events'),
  createEvent: (data: {
    name: string;
    description: string;
    budget: number;
    currency: CurrencyCode;
    exchangeDate: string;
    creatorParticipating: boolean;
    requireSingleCycle?: boolean;
  }) => request<{ event: EventDetailResponse['event'] }>('POST', '/events', { body: data }),
  joinEvent: (joinCode: string) =>
    request<{ event: EventDetailResponse['event']; alreadyJoined: boolean }>('POST', '/events/join', {
      body: { joinCode },
    }),
  getEvent: (eventId: string) =>
    request<EventDetailResponse>('GET', `/events/${encodeURIComponent(eventId)}`),
  updateEvent: (
    eventId: string,
    data: {
      name: string;
      description: string;
      budget: number;
      currency: CurrencyCode;
      exchangeDate: string;
      requireSingleCycle?: boolean;
    },
  ) =>
    request<{ event: EventDetailResponse['event'] }>(
      'PUT',
      `/events/${encodeURIComponent(eventId)}`,
      { body: data },
    ),
  closeEvent: (eventId: string) =>
    request<{ event: EventDetailResponse['event'] }>(
      'POST',
      `/events/${encodeURIComponent(eventId)}/close`,
    ),

  // Big Reveal Ceremony (post-exchange, organizer-unlocked)
  triggerBigReveal: (eventId: string) =>
    request<{ event: EventDetailResponse['event'] }>(
      'POST',
      `/events/${encodeURIComponent(eventId)}/big-reveal`,
      { body: { confirm: true } },
    ),
  getBigReveal: (eventId: string) =>
    request<BigRevealResponse>('GET', `/events/${encodeURIComponent(eventId)}/big-reveal`),

  // Restricted pairs (organizer only, before matching)
  addRestriction: (
    eventId: string,
    userA: string,
    userB: string,
    direction: RestrictionDirection = 'MUTUAL',
  ) =>
    request<{ restriction: RestrictedPair }>(
      'POST',
      `/events/${encodeURIComponent(eventId)}/restrictions`,
      { body: { userA, userB, direction } },
    ),
  removeRestriction: (eventId: string, pairId: string) =>
    request<{ ok: boolean }>(
      'DELETE',
      `/events/${encodeURIComponent(eventId)}/restrictions/${encodeURIComponent(pairId)}`,
    ),

  // Matching & authorized redraw (organizer only)
  runMatching: (eventId: string) =>
    request<{
      ok: boolean;
      matchedCount: number;
      matchVersion: number;
      proof?: MatchProof;
      message: string;
    }>('POST', `/events/${encodeURIComponent(eventId)}/match`),
  redrawMatching: (eventId: string) =>
    request<{
      ok: boolean;
      matchedCount: number;
      matchVersion: number;
      proof?: MatchProof;
      message: string;
    }>('POST', `/events/${encodeURIComponent(eventId)}/redraw`, { body: { confirm: true } }),

  // Private match reveal & gift tracking (caller only)
  getMyMatch: (eventId: string) =>
    request<MyMatchResponse>('GET', `/events/${encodeURIComponent(eventId)}/my-match`),
  revealMyMatch: (eventId: string) =>
    request<MyMatchResponse>('POST', `/events/${encodeURIComponent(eventId)}/my-match/reveal`),
  updateGiftStatus: (eventId: string, giftStatus: GiftStatus) =>
    request<{ giftStatus: GiftStatus; updatedAt: string }>(
      'PUT',
      `/events/${encodeURIComponent(eventId)}/my-match/gift-status`,
      { body: { giftStatus } },
    ),

  // Anonymous Elf Post (two-way Q&A)
  getElfPost: (eventId: string) =>
    request<ElfPostResponse>('GET', `/events/${encodeURIComponent(eventId)}/elf-post`),
  sendElfNote: (eventId: string, thread: 'to_recipient' | 'from_santa', text: string) =>
    request<{ note: ElfNote }>('POST', `/events/${encodeURIComponent(eventId)}/elf-post`, {
      body: { thread, text },
    }),

  // Dropout preview, withdrawal request & participant removal
  requestWithdrawal: (
    eventId: string,
    payload: { active: boolean; reason?: string; userId?: string },
  ) =>
    request<{
      ok: boolean;
      userId: string;
      withdrawalRequestedAt: string | null;
      withdrawalReason: string;
    }>('POST', `/events/${encodeURIComponent(eventId)}/withdrawal-request`, {
      body: payload,
    }),
  previewDropout: (eventId: string, userId: string) =>
    request<DropoutPreview>(
      'POST',
      `/events/${encodeURIComponent(eventId)}/participants/${encodeURIComponent(userId)}/dropout-preview`,
    ),
  removeParticipant: (
    eventId: string,
    userId: string,
    { allowFullRematch = false }: { allowFullRematch?: boolean } = {},
  ) =>
    request<{
      ok: boolean;
      strategy: string;
      affectedCount: number;
      preservedCount: number;
      message?: string;
    }>('DELETE', `/events/${encodeURIComponent(eventId)}/participants/${encodeURIComponent(userId)}`, {
      body: { confirm: true, allowFullRematch },
    }),
};
