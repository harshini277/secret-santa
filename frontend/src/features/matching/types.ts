export type DrawStatus = "NOT_DRAWN" | "IN_PROGRESS" | "DRAWN";

export interface AssignedRecipient {
  recipientId: string;
  recipientName: string;
  recipientEmail?: string;
}

export interface MyAssignmentResponse {
  eventId: string;
  status: DrawStatus;
  participantCount: number;
  isReady: boolean;
  readinessReason: string | null;
  isOrganizer: boolean;
  drawnAt: string | null;
  assignment: AssignedRecipient | null;
}

export interface GenerateDrawResponse {
  eventId: string;
  status: "DRAWN";
  participantCount: number;
  drawnAt: string;
}

export interface MatchingApiErrorPayload {
  error: string;
  message: string;
}

export interface MatchingClientConfig {
  baseUrl?: string;
  getAuthToken: () => Promise<string | null> | string | null;
  fetchImpl?: typeof fetch;
}

export interface MatchingApiClient {
  getMyAssignment: (eventId: string, signal?: AbortSignal) => Promise<MyAssignmentResponse>;
  generateAssignments: (eventId: string) => Promise<GenerateDrawResponse>;
}
