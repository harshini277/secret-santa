export type EventStatus = 'OPEN' | 'READY' | 'DRAWN' | 'COMPLETED';

export type ParticipantRole = 'ORGANIZER' | 'PARTICIPANT';

export interface EventUserIdentity {
  userId: string;
  displayName?: string;
  email?: string;
}

export interface EventParticipant {
  eventId: string;
  userId: string;
  displayName: string;
  email: string;
  role: ParticipantRole;
  joinedAt: string;
}

export interface SecretSantaEvent {
  eventId: string;
  name: string;
  description: string;
  budget: number;
  exchangeDate: string;
  maxParticipants: number;
  participantCount: number;
  status: EventStatus;
  organizerId: string;
  inviteCode: string;
  createdAt: string;
  updatedAt: string;
  participants?: EventParticipant[];
}

export interface CreateEventPayload {
  name: string;
  description: string;
  budget: number;
  exchangeDate: string;
  maxParticipants: number;
}

export interface UpdateEventPayload {
  name?: string;
  description?: string;
  budget?: number;
  exchangeDate?: string;
  maxParticipants?: number;
  status?: EventStatus;
}

export interface JoinEventPayload {
  inviteCode: string;
}

export interface LeaveEventResponse {
  message: string;
  eventId: string;
  participantCount: number;
  status: EventStatus;
}

export interface CommonApiClient {
  get<T = unknown>(url: string): Promise<T>;
  post<T = unknown>(url: string, body?: unknown): Promise<T>;
  patch<T = unknown>(url: string, body?: unknown): Promise<T>;
}

export interface ApiErrorShape {
  code: string;
  message: string;
  status?: number;
  details?: Record<string, unknown>;
}

export interface EventFormValues {
  name: string;
  description: string;
  budget: string;
  exchangeDate: string;
  maxParticipants: string;
}

export type EventFormErrors = Partial<Record<keyof EventFormValues, string>>;
