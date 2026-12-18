import React, { useState } from "react";

import { useMatching } from "../hooks/useMatching";
import type { GenerateDrawResponse, MatchingApiClient } from "../types";

export interface MatchingDashboardProps {
  eventId: string;
  eventTitle?: string;
  api: MatchingApiClient;
  onOpenReveal?: () => void;
  onDrawGenerated?: (result: GenerateDrawResponse) => void;
}

function getReadinessBadge(
  status: "NOT_DRAWN" | "IN_PROGRESS" | "DRAWN",
  isReady: boolean,
): { label: string; badgeClass: string; dotClass: string } {
  if (status === "DRAWN") {
    return {
      label: "Assignments Generated",
      badgeClass: "border-[#D4A853]/50 bg-[#D4A853]/15 text-[#F4D58D]",
      dotClass: "bg-[#E2B857]",
    };
  }
  if (status === "IN_PROGRESS") {
    return {
      label: "Draw In Progress",
      badgeClass: "border-[#D4A853]/40 bg-[#D4A853]/10 text-[#F4D58D]",
      dotClass: "bg-[#E2B857] animate-pulse",
    };
  }
  if (isReady) {
    return {
      label: "Ready for Draw",
      badgeClass: "border-emerald-400/40 bg-emerald-500/15 text-emerald-200",
      dotClass: "bg-emerald-400",
    };
  }
  return {
    label: "Not Ready",
    badgeClass: "border-[#B83A3A]/50 bg-[#9E2A2B]/25 text-[#F7D1D1]",
    dotClass: "bg-[#D9534F]",
  };
}

export const MatchingDashboard: React.FC<MatchingDashboardProps> = ({
  eventId,
  eventTitle = "Secret Santa Exchange",
  api,
  onOpenReveal,
  onDrawGenerated,
}) => {
  const {
    data,
    isLoading,
    isGenerating,
    error,
    generateError,
    refresh,
    triggerGenerate,
  } = useMatching({ eventId, api });

  const [confirmOpen, setConfirmOpen] = useState(false);

  const handleConfirmGenerate = async () => {
    const result = await triggerGenerate();
    setConfirmOpen(false);
    if (result) {
      onDrawGenerated?.(result);
    }
  };

  if (isLoading && !data) {
    return (
      <section
        aria-label="Matching Dashboard"
        className="rounded-3xl border border-[#D4A853]/25 bg-[#0B281E] p-6 text-[#FBF7EE] shadow-xl sm:p-8"
      >
        <div className="animate-pulse space-y-4">
          <div className="h-5 w-40 rounded bg-[#164233]" />
          <div className="h-8 w-64 rounded bg-[#164233]" />
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="h-24 rounded-2xl bg-[#12382B]" />
            <div className="h-24 rounded-2xl bg-[#12382B]" />
          </div>
        </div>
      </section>
    );
  }

  if (error && !data) {
    return (
      <section
        aria-label="Matching Dashboard"
        className="rounded-3xl border border-[#B83A3A]/50 bg-[#0B281E] p-6 text-[#FBF7EE] shadow-xl sm:p-8"
      >
        <h2 className="font-serif text-xl font-semibold text-[#FBF7EE]">
          Unable to load matching status
        </h2>
        <p className="mt-2 text-sm text-[#F4EDE0]/80">{error}</p>
        <button
          type="button"
          onClick={() => void refresh()}
          className="mt-4 inline-flex items-center rounded-xl border border-[#D4A853]/50 bg-[#12382B] px-4 py-2 text-sm font-medium text-[#F4D58D] transition hover:bg-[#184837]"
        >
          Try Again
        </button>
      </section>
    );
  }

  if (!data) {
    return null;
  }

  const readiness = getReadinessBadge(data.status, data.isReady);
  const participantLabel =
    data.participantCount === 1 ? "1 Participant" : `${data.participantCount} Participants`;

  return (
    <section
      aria-label="Matching Dashboard"
      className="relative overflow-hidden rounded-3xl border border-[#D4A853]/30 bg-gradient-to-br from-[#0B281E] via-[#103528] to-[#081F17] p-6 text-[#FBF7EE] shadow-2xl sm:p-8"
    >
      {/* Decorative subtle festive glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full bg-[#D4A853]/10 blur-3xl"
      />

      <div className="relative flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <span className="text-xs font-semibold uppercase tracking-[0.2em] text-[#D4A853]">
            Smart Matching Control
          </span>
          <h2 className="mt-1 font-serif text-2xl font-semibold tracking-tight text-[#FBF7EE] sm:text-3xl">
            {eventTitle}
          </h2>
        </div>

        <span
          className={`inline-flex w-fit items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold ${readiness.badgeClass}`}
        >
          <span className={`h-2 w-2 rounded-full ${readiness.dotClass}`} />
          {readiness.label}
        </span>
      </div>

      {/* Metrics grid */}
      <div className="relative mt-6 grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-[#D4A853]/20 bg-[#12382B]/70 p-4 backdrop-blur-sm">
          <p className="text-xs font-medium uppercase tracking-wider text-[#F4EDE0]/70">
            Active Participants
          </p>
          <p className="mt-1.5 text-2xl font-bold text-[#FBF7EE]" data-testid="participant-count">
            {participantLabel}
          </p>
          <p className="mt-1 text-xs text-[#F4EDE0]/70">
            Minimum of 2 active participants required for a draw
          </p>
        </div>

        <div className="rounded-2xl border border-[#D4A853]/20 bg-[#12382B]/70 p-4 backdrop-blur-sm">
          <p className="text-xs font-medium uppercase tracking-wider text-[#F4EDE0]/70">
            Event Readiness
          </p>
          <p className="mt-1.5 text-lg font-semibold text-[#F4D58D]" data-testid="readiness-status">
            {data.status === "DRAWN"
              ? "Names Drawn & Sealed"
              : data.isReady
                ? "Ready to Match"
                : "Action Needed"}
          </p>
          <p className="mt-1 text-xs text-[#F4EDE0]/80">
            {data.status === "DRAWN"
              ? "Every participant has a private encrypted assignment."
              : data.readinessReason ??
                "All constraints are valid and everyone can be paired fairly."}
          </p>
        </div>
      </div>

      {/* Error feedback */}
      {generateError && (
        <div
          role="alert"
          className="relative mt-5 rounded-2xl border border-[#B83A3A]/60 bg-[#9E2A2B]/30 px-4 py-3 text-sm text-[#FDE8E8]"
        >
          {generateError}
        </div>
      )}

      {/* Status & Actions */}
      <div className="relative mt-6 rounded-2xl border border-[#D4A853]/20 bg-[#FBF7EE]/5 p-5">
        {data.status === "NOT_DRAWN" && (
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-base font-semibold text-[#FBF7EE]">
                Assignments have not been generated yet
              </h3>
              <p className="mt-1 text-sm text-[#F4EDE0]/80">
                {data.isOrganizer
                  ? "When your guest list and restriction pairs are finalized, generate the Secret Santa draw."
                  : "Hang tight! Your event organizer hasn't generated the Secret Santa matches yet."}
              </p>
            </div>

            {data.isOrganizer && !confirmOpen && (
              <button
                type="button"
                disabled={!data.isReady || isGenerating}
                onClick={() => setConfirmOpen(true)}
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#D4A853] to-[#C0913D] px-5 py-3 text-sm font-semibold text-[#0B281E] shadow-lg transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-45"
              >
                {isGenerating ? "Generating..." : "Generate Secret Santa"}
              </button>
            )}
          </div>
        )}

        {data.isOrganizer && data.status === "NOT_DRAWN" && confirmOpen && (
          <div className="mt-4 rounded-xl border border-[#D4A853]/40 bg-[#081F17]/90 p-4">
            <p className="text-sm font-medium text-[#FBF7EE]">
              Generate assignments for {participantLabel}? This locks the draw so matches stay
              consistent and private.
            </p>
            <div className="mt-3 flex flex-wrap gap-3">
              <button
                type="button"
                disabled={isGenerating}
                onClick={() => void handleConfirmGenerate()}
                className="rounded-lg bg-[#9E2A2B] px-4 py-2 text-sm font-semibold text-[#FBF7EE] transition hover:bg-[#B83A3A] disabled:opacity-50"
              >
                {isGenerating ? "Drawing Names..." : "Confirm & Draw Names"}
              </button>
              <button
                type="button"
                disabled={isGenerating}
                onClick={() => setConfirmOpen(false)}
                className="rounded-lg border border-[#F4EDE0]/25 px-4 py-2 text-sm font-medium text-[#F4EDE0] transition hover:bg-white/10"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {data.status === "IN_PROGRESS" && (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-base font-semibold text-[#F4D58D]">
                Drawing Secret Santa matches...
              </h3>
              <p className="mt-1 text-sm text-[#F4EDE0]/80">
                Assignments are being finalized. Refresh in a moment to view your match.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void refresh()}
              className="rounded-xl border border-[#D4A853]/50 bg-[#12382B] px-4 py-2 text-sm font-semibold text-[#F4D58D] transition hover:bg-[#184837]"
            >
              Refresh Status
            </button>
          </div>
        )}

        {data.status === "DRAWN" && (
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-base font-semibold text-[#F4D58D]">
                Secret Santa assignments are ready!
              </h3>
              <p className="mt-1 text-sm text-[#F4EDE0]/80">
                For your privacy, matches are never shown on the dashboard. Open your personal gift
                reveal to see who you are gifting to.
              </p>
            </div>

            {onOpenReveal && (
              <button
                type="button"
                onClick={onOpenReveal}
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[#9E2A2B] px-5 py-3 text-sm font-semibold text-[#FBF7EE] shadow-lg ring-1 ring-[#D4A853]/40 transition hover:bg-[#B83A3A]"
              >
                Unwrap My Match
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
