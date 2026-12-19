import React from "react";

import { useMatching } from "../hooks/useMatching";
import type { MatchingApiClient } from "../types";
import { GiftBoxAnimation } from "./GiftBoxAnimation";

export interface GiftRevealPageProps {
  eventId: string;
  eventTitle?: string;
  api: MatchingApiClient;
  onBackToDashboard?: () => void;
}

export const GiftRevealPage: React.FC<GiftRevealPageProps> = ({
  eventId,
  eventTitle = "Secret Santa Gift Reveal",
  api,
  onBackToDashboard,
}) => {
  const { data, isLoading, error, refresh } = useMatching({ eventId, api });

  return (
    <section
      aria-label="Gift Reveal"
      className="relative overflow-hidden rounded-3xl border border-[#D4A853]/30 bg-gradient-to-b from-[#0B281E] via-[#103528] to-[#081F17] p-6 text-[#FBF7EE] shadow-2xl sm:p-10"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-xs font-semibold uppercase tracking-[0.2em] text-[#D4A853]">
            Private Assignment Reveal
          </span>
          <h2 className="mt-1 font-serif text-2xl font-semibold text-[#FBF7EE] sm:text-3xl">
            {eventTitle}
          </h2>
        </div>

        {onBackToDashboard && (
          <button
            type="button"
            onClick={onBackToDashboard}
            className="rounded-xl border border-[#D4A853]/40 bg-[#12382B] px-4 py-2 text-xs font-semibold text-[#F4D58D] transition hover:bg-[#184837]"
          >
            Back to Dashboard
          </button>
        )}
      </div>

      <div className="mt-8">
        {isLoading && (
          <div className="mx-auto max-w-md animate-pulse rounded-3xl border border-[#D4A853]/20 bg-[#12382B]/60 p-10 text-center">
            <div className="mx-auto h-28 w-28 rounded-2xl bg-[#1A4B3A]" />
            <div className="mx-auto mt-6 h-5 w-48 rounded bg-[#1A4B3A]" />
          </div>
        )}

        {!isLoading && error && (
          <div
            role="alert"
            className="mx-auto max-w-md rounded-2xl border border-[#B83A3A]/60 bg-[#9E2A2B]/30 p-6 text-center"
          >
            <p className="text-sm font-medium text-[#FDE8E8]">{error}</p>
            <button
              type="button"
              onClick={() => void refresh()}
              className="mt-4 rounded-xl border border-[#D4A853]/50 bg-[#12382B] px-4 py-2 text-xs font-semibold text-[#F4D58D] transition hover:bg-[#184837]"
            >
              Retry
            </button>
          </div>
        )}

        {!isLoading && !error && data && data.status !== "DRAWN" && (
          <div
            className="mx-auto max-w-lg rounded-3xl border border-[#D4A853]/25 bg-[#12382B]/70 p-8 text-center"
            data-testid="not-drawn-message"
          >
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#D4A853]">
              Awaiting the Draw
            </p>
            <h3 className="mt-2 font-serif text-2xl font-semibold text-[#FBF7EE]">
              Assignments have not been generated yet
            </h3>
            <p className="mt-3 text-sm text-[#F4EDE0]/80">
              {data.status === "IN_PROGRESS"
                ? "Your Secret Santa draw is currently in progress. Please refresh in a moment."
                : data.isOrganizer
                  ? "Head back to the matching dashboard to generate Secret Santa assignments when your participants are ready."
                  : "Once the organizer generates the draw, your personal Secret Santa gift box will appear right here."}
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => void refresh()}
                className="rounded-xl border border-[#D4A853]/50 bg-[#0B281E] px-4 py-2.5 text-sm font-semibold text-[#F4D58D] transition hover:bg-[#184837]"
              >
                Check Again
              </button>
              {onBackToDashboard && (
                <button
                  type="button"
                  onClick={onBackToDashboard}
                  className="rounded-xl bg-[#D4A853] px-4 py-2.5 text-sm font-semibold text-[#0B281E] transition hover:brightness-105"
                >
                  Go to Matching Dashboard
                </button>
              )}
            </div>
          </div>
        )}

        {!isLoading && !error && data && data.status === "DRAWN" && !data.assignment && (
          <div className="mx-auto max-w-lg rounded-3xl border border-[#D4A853]/25 bg-[#12382B]/70 p-8 text-center">
            <h3 className="font-serif text-2xl font-semibold text-[#FBF7EE]">
              Draw Complete
            </h3>
            <p className="mt-3 text-sm text-[#F4EDE0]/80">
              {data.readinessReason ??
                `Secret Santa assignments have been generated for ${data.participantCount} active participants. You do not have a personal match assigned for this event.`}
            </p>
          </div>
        )}

        {!isLoading && !error && data && data.status === "DRAWN" && data.assignment && (
          <GiftBoxAnimation recipient={data.assignment} />
        )}
      </div>
    </section>
  );
};
