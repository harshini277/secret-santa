import type {
  GenerateDrawResponse,
  MatchingApiClient,
  MatchingApiErrorPayload,
  MatchingClientConfig,
  MyAssignmentResponse,
} from "../types";

export class MatchingApiError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(message: string, status: number, code = "MATCHING_API_ERROR") {
    super(message);
    this.name = "MatchingApiError";
    this.status = status;
    this.code = code;
  }
}

function normalizeBaseUrl(baseUrl?: string): string {
  if (!baseUrl) {
    return "";
  }
  return baseUrl.endsWith("/") ? baseUrl.slice(0, -1) : baseUrl;
}

async function parseErrorResponse(response: Response): Promise<MatchingApiError> {
  try {
    const payload = (await response.json()) as Partial<MatchingApiErrorPayload>;
    if (payload && typeof payload.message === "string") {
      return new MatchingApiError(
        payload.message,
        response.status,
        typeof payload.error === "string" ? payload.error : "MATCHING_API_ERROR",
      );
    }
  } catch {
    // Fall back to HTTP status text when response body is not JSON.
  }
  return new MatchingApiError(
    response.statusText || `Request failed with status ${response.status}`,
    response.status,
  );
}

export function createMatchingApi(config: MatchingClientConfig): MatchingApiClient {
  const baseUrl = normalizeBaseUrl(config.baseUrl);
  const fetchFn = config.fetchImpl ?? fetch;

  async function requireAuthHeaders(): Promise<Record<string, string>> {
    const token = await config.getAuthToken();
    if (!token || !token.trim()) {
      throw new MatchingApiError(
        "Your session has expired. Please sign in again.",
        401,
        "UNAUTHORIZED",
      );
    }
    return {
      Authorization: `Bearer ${token.trim()}`,
      "Content-Type": "application/json",
    };
  }

  return {
    async getMyAssignment(eventId: string, signal?: AbortSignal): Promise<MyAssignmentResponse> {
      if (!eventId.trim()) {
        throw new MatchingApiError("Event ID is required.", 400, "VALIDATION_ERROR");
      }
      const headers = await requireAuthHeaders();
      const response = await fetchFn(
        `${baseUrl}/events/${encodeURIComponent(eventId)}/my-assignment`,
        {
          method: "GET",
          headers,
          signal,
        },
      );
      if (!response.ok) {
        throw await parseErrorResponse(response);
      }
      return (await response.json()) as MyAssignmentResponse;
    },

    async generateAssignments(eventId: string): Promise<GenerateDrawResponse> {
      if (!eventId.trim()) {
        throw new MatchingApiError("Event ID is required.", 400, "VALIDATION_ERROR");
      }
      const headers = await requireAuthHeaders();
      const response = await fetchFn(
        `${baseUrl}/events/${encodeURIComponent(eventId)}/generate`,
        {
          method: "POST",
          headers,
          body: JSON.stringify({}),
        },
      );
      if (!response.ok) {
        throw await parseErrorResponse(response);
      }
      return (await response.json()) as GenerateDrawResponse;
    },
  };
}
