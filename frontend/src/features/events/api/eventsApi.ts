import type {
  ApiErrorShape,
  CommonApiClient,
  CreateEventPayload,
  JoinEventPayload,
  LeaveEventResponse,
  SecretSantaEvent,
  UpdateEventPayload,
} from '../types/event';

export class EventApiError extends Error implements ApiErrorShape {
  code: string;
  status?: number;
  details?: Record<string, unknown>;

  constructor(shape: ApiErrorShape) {
    super(shape.message);
    this.name = 'EventApiError';
    this.code = shape.code;
    this.status = shape.status;
    this.details = shape.details;
  }
}

function unwrapResponse<T>(raw: unknown): T {
  if (raw && typeof raw === 'object' && 'data' in raw && !('eventId' in raw) && !('events' in raw)) {
    return (raw as { data: T }).data;
  }
  return raw as T;
}

export function normalizeApiError(error: unknown): EventApiError {
  if (error instanceof EventApiError) {
    return error;
  }

  if (error && typeof error === 'object') {
    const errObj = error as Record<string, unknown>;
    const response = errObj.response as Record<string, unknown> | undefined;
    const responseData = (response?.data ?? errObj.data ?? errObj) as Record<string, unknown>;
    const nestedError = responseData?.error as Record<string, unknown> | undefined;

    if (nestedError && typeof nestedError.message === 'string') {
      return new EventApiError({
        code: typeof nestedError.code === 'string' ? nestedError.code : 'API_ERROR',
        message: nestedError.message,
        status: typeof response?.status === 'number' ? response.status : undefined,
        details:
          nestedError.details && typeof nestedError.details === 'object'
            ? (nestedError.details as Record<string, unknown>)
            : undefined,
      });
    }

    if (typeof errObj.message === 'string' && errObj.message.trim()) {
      return new EventApiError({
        code: typeof errObj.code === 'string' ? errObj.code : 'REQUEST_FAILED',
        message: errObj.message,
        status:
          typeof errObj.status === 'number'
            ? errObj.status
            : typeof response?.status === 'number'
              ? response.status
              : undefined,
      });
    }
  }

  return new EventApiError({
    code: 'UNKNOWN_ERROR',
    message: 'Something went wrong while communicating with Secret Santa Sorted.',
  });
}

export interface EventsApi {
  listEvents(): Promise<SecretSantaEvent[]>;
  createEvent(payload: CreateEventPayload): Promise<SecretSantaEvent>;
  getEvent(eventId: string): Promise<SecretSantaEvent>;
  updateEvent(eventId: string, payload: UpdateEventPayload): Promise<SecretSantaEvent>;
  joinEvent(eventId: string | null, payload: JoinEventPayload): Promise<SecretSantaEvent>;
  leaveEvent(eventId: string): Promise<LeaveEventResponse>;
}

export function createEventsApi(apiClient: CommonApiClient): EventsApi {
  return {
    async listEvents(): Promise<SecretSantaEvent[]> {
      try {
        const raw = await apiClient.get<{ events: SecretSantaEvent[] }>('/events');
        const unwrapped = unwrapResponse<{ events?: SecretSantaEvent[] } | SecretSantaEvent[]>(raw);
        if (Array.isArray(unwrapped)) {
          return unwrapped;
        }
        return unwrapped.events ?? [];
      } catch (err) {
        throw normalizeApiError(err);
      }
    },

    async createEvent(payload: CreateEventPayload): Promise<SecretSantaEvent> {
      try {
        const raw = await apiClient.post<SecretSantaEvent>('/events', payload);
        return unwrapResponse<SecretSantaEvent>(raw);
      } catch (err) {
        throw normalizeApiError(err);
      }
    },

    async getEvent(eventId: string): Promise<SecretSantaEvent> {
      try {
        const raw = await apiClient.get<SecretSantaEvent>(
          `/events/${encodeURIComponent(eventId.trim())}`
        );
        return unwrapResponse<SecretSantaEvent>(raw);
      } catch (err) {
        throw normalizeApiError(err);
      }
    },

    async updateEvent(eventId: string, payload: UpdateEventPayload): Promise<SecretSantaEvent> {
      try {
        const raw = await apiClient.patch<SecretSantaEvent>(
          `/events/${encodeURIComponent(eventId.trim())}`,
          payload
        );
        return unwrapResponse<SecretSantaEvent>(raw);
      } catch (err) {
        throw normalizeApiError(err);
      }
    },

    async joinEvent(eventId: string | null, payload: JoinEventPayload): Promise<SecretSantaEvent> {
      try {
        const cleanedId = eventId?.trim();
        const endpoint = cleanedId
          ? `/events/${encodeURIComponent(cleanedId)}/join`
          : '/events/join';
        const raw = await apiClient.post<SecretSantaEvent>(endpoint, {
          inviteCode: payload.inviteCode.trim().toUpperCase(),
        });
        return unwrapResponse<SecretSantaEvent>(raw);
      } catch (err) {
        throw normalizeApiError(err);
      }
    },

    async leaveEvent(eventId: string): Promise<LeaveEventResponse> {
      try {
        const raw = await apiClient.post<LeaveEventResponse>(
          `/events/${encodeURIComponent(eventId.trim())}/leave`,
          {}
        );
        return unwrapResponse<LeaveEventResponse>(raw);
      } catch (err) {
        throw normalizeApiError(err);
      }
    },
  };
}

export function buildInviteLink(eventId: string, inviteCode: string, origin?: string): string {
  const resolvedOrigin =
    origin ?? (typeof window !== 'undefined' ? window.location.origin : 'https://secretsantasorted.app');
  const params = new URLSearchParams({
    eventId,
    code: inviteCode,
  });
  return `${resolvedOrigin}/events/join?${params.toString()}`;
}

export function parseInviteInput(rawInput: string): { eventId: string; inviteCode: string } {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { eventId: '', inviteCode: '' };
  }

  if (trimmed.includes('://') || trimmed.includes('?')) {
    try {
      const normalizedUrl = trimmed.startsWith('http') ? trimmed : `https://placeholder.local/${trimmed.replace(/^\/+/, '')}`;
      const url = new URL(normalizedUrl);
      const eventId = url.searchParams.get('eventId') ?? '';
      const code = url.searchParams.get('code') ?? url.searchParams.get('inviteCode') ?? '';
      if (eventId || code) {
        return {
          eventId: eventId.trim(),
          inviteCode: code.trim().toUpperCase(),
        };
      }
    } catch {
      // Fall through to plain invite code handling
    }
  }

  return {
    eventId: '',
    inviteCode: trimmed.toUpperCase(),
  };
}
