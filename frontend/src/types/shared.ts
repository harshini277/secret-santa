/**
 * Shared frontend status definitions and user identity types across all modules.
 */

export type CanonicalEventStatus =
  | 'OPEN'
  | 'READY'
  | 'MATCHING'
  | 'MATCHED'
  | 'DRAWN'
  | 'COMPLETED';

export type CanonicalParticipantStatus = 'ACTIVE' | 'WITHDRAWN';

export interface AuthenticatedUser {
  userId: string;
  displayName?: string;
  email?: string;
}

export interface UserProfile {
  userId: string;
  email: string;
  name: string;
  city: string;
  createdAt: string;
  updatedAt: string;
}

export interface UpdateProfilePayload {
  name?: string;
  city?: string | null;
}
