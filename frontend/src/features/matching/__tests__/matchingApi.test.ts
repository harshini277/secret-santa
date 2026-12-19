import { describe, expect, it, vi } from "vitest";

import { createMatchingApi, MatchingApiError } from "../api/matchingApi";

describe("createMatchingApi", () => {
  it("attaches Cognito JWT token and never sends giver_id on getMyAssignment", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          eventId: "evt-1",
          status: "DRAWN",
          participantCount: 4,
          isReady: true,
          readinessReason: null,
          isOrganizer: false,
          drawnAt: "2026-12-18T12:00:00Z",
          assignment: {
            recipientId: "user-2",
            recipientName: "Clara Oswald",
          },
        }),
        { status: 200 },
      ),
    );

    const api = createMatchingApi({
      baseUrl: "https://api.example.com/",
      getAuthToken: async () => "jwt-token-abc",
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    const res = await api.getMyAssignment("evt-1");

    expect(res.assignment?.recipientName).toBe("Clara Oswald");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.example.com/events/evt-1/my-assignment");
    expect(url).not.toContain("giver_id");
    expect((init as RequestInit).method).toBe("GET");
    expect((init as RequestInit).headers).toMatchObject({
      Authorization: "Bearer jwt-token-abc",
    });
  });

  it("rejects immediately with 401 when auth token is missing", async () => {
    const fetchMock = vi.fn();
    const api = createMatchingApi({
      baseUrl: "https://api.example.com",
      getAuthToken: () => null,
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    await expect(api.getMyAssignment("evt-1")).rejects.toMatchObject({
      name: "MatchingApiError",
      status: 401,
      code: "UNAUTHORIZED",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("surfaces backend domain errors on generateAssignments", async () => {
    const fetchMock = vi.fn().mockImplementation(() =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            error: "IMPOSSIBLE_MATCHING",
            message: "Restricted pairs prevent a valid draw.",
          }),
          { status: 422 },
        ),
      ),
    );

    const api = createMatchingApi({
      baseUrl: "https://api.example.com",
      getAuthToken: () => "jwt-token-org",
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    await expect(api.generateAssignments("evt-1")).rejects.toBeInstanceOf(MatchingApiError);
    await expect(api.generateAssignments("evt-1")).rejects.toMatchObject({
      status: 422,
      code: "IMPOSSIBLE_MATCHING",
      message: "Restricted pairs prevent a valid draw.",
    });
  });
});
