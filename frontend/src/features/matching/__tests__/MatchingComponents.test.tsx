import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { GiftRevealPage } from "../components/GiftRevealPage";
import { MatchingDashboard } from "../components/MatchingDashboard";
import type { MatchingApiClient, MyAssignmentResponse } from "../types";

function makeMockApi(overrides: Partial<MatchingApiClient> = {}): MatchingApiClient {
  const defaultState: MyAssignmentResponse = {
    eventId: "evt-1",
    status: "NOT_DRAWN",
    participantCount: 5,
    isReady: true,
    readinessReason: null,
    isOrganizer: true,
    drawnAt: null,
    assignment: null,
  };

  return {
    getMyAssignment: vi.fn().mockResolvedValue(defaultState),
    generateAssignments: vi.fn().mockResolvedValue({
      eventId: "evt-1",
      status: "DRAWN",
      participantCount: 5,
      drawnAt: "2026-12-18T12:00:00Z",
    }),
    ...overrides,
  };
}

describe("MatchingDashboard", () => {
  it("displays participant count, readiness, and organizer Generate button", async () => {
    const api = makeMockApi();
    render(<MatchingDashboard eventId="evt-1" api={api} />);

    expect(await screen.findByTestId("participant-count")).toHaveTextContent("5 Participants");
    expect(screen.getByTestId("readiness-status")).toHaveTextContent("Ready to Match");
    expect(screen.getByRole("button", { name: /generate secret santa/i })).toBeEnabled();
  });

  it("disables Generate button and displays reason when event is not ready", async () => {
    const api = makeMockApi({
      getMyAssignment: vi.fn().mockResolvedValue({
        eventId: "evt-1",
        status: "NOT_DRAWN",
        participantCount: 1,
        isReady: false,
        readinessReason: "At least 2 active participants are needed to generate matches.",
        isOrganizer: true,
        drawnAt: null,
        assignment: null,
      }),
    });

    render(<MatchingDashboard eventId="evt-1" api={api} />);

    expect(await screen.findByTestId("participant-count")).toHaveTextContent("1 Participant");
    expect(screen.getByTestId("readiness-status")).toHaveTextContent("Action Needed");
    expect(
      screen.getByText("At least 2 active participants are needed to generate matches."),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /generate secret santa/i })).toBeDisabled();
  });

  it("hides Generate button from non-organizers and shows waiting message", async () => {
    const api = makeMockApi({
      getMyAssignment: vi.fn().mockResolvedValue({
        eventId: "evt-1",
        status: "NOT_DRAWN",
        participantCount: 4,
        isReady: true,
        readinessReason: null,
        isOrganizer: false,
        drawnAt: null,
        assignment: null,
      }),
    });

    render(<MatchingDashboard eventId="evt-1" api={api} />);

    expect(
      await screen.findByText(/assignments have not been generated yet/i),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /generate secret santa/i })).toBeNull();
  });

  it("confirms and triggers draw without exposing assignments on dashboard", async () => {
    const getMyAssignment = vi
      .fn()
      .mockResolvedValueOnce({
        eventId: "evt-1",
        status: "NOT_DRAWN",
        participantCount: 4,
        isReady: true,
        readinessReason: null,
        isOrganizer: true,
        drawnAt: null,
        assignment: null,
      })
      .mockResolvedValueOnce({
        eventId: "evt-1",
        status: "DRAWN",
        participantCount: 4,
        isReady: true,
        readinessReason: null,
        isOrganizer: true,
        drawnAt: "2026-12-18T12:00:00Z",
        assignment: {
          recipientId: "user-3",
          recipientName: "Secret Recipient Name",
        },
      });

    const generateAssignments = vi.fn().mockResolvedValue({
      eventId: "evt-1",
      status: "DRAWN",
      participantCount: 4,
      drawnAt: "2026-12-18T12:00:00Z",
    });

    const onOpenReveal = vi.fn();
    const api = makeMockApi({ getMyAssignment, generateAssignments });

    render(<MatchingDashboard eventId="evt-1" api={api} onOpenReveal={onOpenReveal} />);

    fireEvent.click(await screen.findByRole("button", { name: /generate secret santa/i }));
    fireEvent.click(screen.getByRole("button", { name: /confirm & draw names/i }));

    await waitFor(() => expect(generateAssignments).toHaveBeenCalledWith("evt-1"));
    expect(await screen.findByText(/secret santa assignments are ready/i)).toBeInTheDocument();

    // Dashboard must NEVER expose the recipient name
    expect(screen.queryByText("Secret Recipient Name")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /unwrap my match/i }));
    expect(onOpenReveal).toHaveBeenCalledTimes(1);
  });
});

describe("GiftRevealPage", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows an appropriate message when assignments have not been generated", async () => {
    const api = makeMockApi({
      getMyAssignment: vi.fn().mockResolvedValue({
        eventId: "evt-1",
        status: "NOT_DRAWN",
        participantCount: 4,
        isReady: true,
        readinessReason: null,
        isOrganizer: false,
        drawnAt: null,
        assignment: null,
      }),
    });

    render(<GiftRevealPage eventId="evt-1" api={api} />);

    expect(await screen.findByTestId("not-drawn-message")).toHaveTextContent(
      /assignments have not been generated yet/i,
    );
  });

  it("animates unwrap and displays only the logged-in user's assigned recipient", async () => {
    vi.useFakeTimers();
    const api = makeMockApi({
      getMyAssignment: vi.fn().mockResolvedValue({
        eventId: "evt-1",
        status: "DRAWN",
        participantCount: 6,
        isReady: true,
        readinessReason: null,
        isOrganizer: false,
        drawnAt: "2026-12-18T12:00:00Z",
        assignment: {
          recipientId: "user-9",
          recipientName: "Arthur Pendelton",
          recipientEmail: "arthur@northpole.org",
        },
      }),
    });

    render(<GiftRevealPage eventId="evt-1" api={api} />);

    await act(async () => {
      await Promise.resolve();
    });

    const unwrapButton = screen.getByRole("button", { name: /tap to unwrap your match/i });
    expect(screen.queryByTestId("recipient-name")).toBeNull();

    fireEvent.click(unwrapButton);
    act(() => {
      vi.advanceTimersByTime(700);
    });

    expect(screen.getByTestId("recipient-name")).toHaveTextContent("Arthur Pendelton");
    expect(screen.getByText("arthur@northpole.org")).toBeInTheDocument();
  });
});
