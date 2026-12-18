import React, { useEffect, useState } from "react";

import type { AssignedRecipient } from "../types";
import "./matchingTheme.css";

export interface GiftBoxAnimationProps {
  recipient: AssignedRecipient;
  initiallyRevealed?: boolean;
}

export const GiftBoxAnimation: React.FC<GiftBoxAnimationProps> = ({
  recipient,
  initiallyRevealed = false,
}) => {
  const [phase, setPhase] = useState<"sealed" | "unwrapping" | "revealed">(
    initiallyRevealed ? "revealed" : "sealed",
  );

  useEffect(() => {
    if (phase !== "unwrapping") {
      return;
    }
    const timer = window.setTimeout(() => {
      setPhase("revealed");
    }, 650);
    return () => window.clearTimeout(timer);
  }, [phase]);

  const handleUnwrap = () => {
    if (phase === "sealed") {
      setPhase("unwrapping");
    }
  };

  if (phase === "revealed") {
    return (
      <div
        className="santa-card-emerge mx-auto max-w-md rounded-3xl border-2 border-[#D4A853]/70 bg-[#FBF7EE] p-8 text-center text-[#0B281E] shadow-2xl"
        data-testid="revealed-recipient-card"
      >
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#0B281E] text-[#E2B857] shadow-md">
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="h-7 w-7 fill-current"
          >
            <path d="M12 2l2.39 4.84 5.34.78-3.86 3.76.91 5.32L12 14.19l-4.78 2.51.91-5.32L4.27 7.62l5.34-.78L12 2z" />
          </svg>
        </div>

        <p className="mt-4 text-xs font-bold uppercase tracking-[0.22em] text-[#9E2A2B]">
          Your Secret Santa Match
        </p>

        <h3
          className="mt-3 font-serif text-3xl font-bold tracking-tight text-[#0B281E]"
          data-testid="recipient-name"
        >
          {recipient.recipientName}
        </h3>

        {recipient.recipientEmail && (
          <p className="mt-1.5 text-sm font-medium text-[#12382B]/75">
            {recipient.recipientEmail}
          </p>
        )}

        <div className="mt-6 rounded-2xl border border-[#D4A853]/40 bg-[#F4EDE0] px-4 py-3 text-xs text-[#12382B]/85">
          Keep it a secret! Only your own assignment is ever fetched or shown here.
        </div>

        <button
          type="button"
          onClick={() => setPhase("sealed")}
          className="mt-5 inline-flex items-center rounded-xl border border-[#0B281E]/20 px-4 py-2 text-xs font-semibold text-[#0B281E]/80 transition hover:bg-[#0B281E]/5"
        >
          Hide & Re-seal Gift
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-md flex-col items-center py-4 text-center">
      <div className="relative flex h-56 w-56 items-center justify-center">
        {/* Ambient golden glow */}
        <div
          aria-hidden="true"
          className="santa-sparkle absolute h-44 w-44 rounded-full bg-[#D4A853]/20 blur-2xl"
        />

        {/* Gift box container */}
        <button
          type="button"
          onClick={handleUnwrap}
          disabled={phase === "unwrapping"}
          aria-label="Unwrap your Secret Santa gift"
          className={`group relative flex flex-col items-center focus:outline-none ${
            phase === "sealed" ? "santa-gift-float cursor-pointer" : "cursor-wait"
          }`}
        >
          {/* Gift Lid */}
          <div
            className={`relative z-10 flex h-10 w-44 items-center justify-center rounded-t-xl border-2 border-[#D4A853] bg-[#9E2A2B] shadow-lg transition-transform group-hover:-translate-y-1 ${
              phase === "unwrapping" ? "santa-lid-pop" : ""
            }`}
          >
            {/* Bow */}
            <div className="absolute -top-4 flex items-center gap-1">
              <span className="h-4 w-5 rounded-full border-2 border-[#F4D58D] bg-[#D4A853]/80" />
              <span className="h-4 w-5 rounded-full border-2 border-[#F4D58D] bg-[#D4A853]/80" />
            </div>
            {/* Vertical gold ribbon on lid */}
            <div className="h-full w-6 bg-gradient-to-b from-[#F4D58D] to-[#C0913D]" />
          </div>

          {/* Gift Base */}
          <div className="relative flex h-32 w-40 items-center justify-center overflow-hidden rounded-b-2xl border-2 border-t-0 border-[#D4A853] bg-gradient-to-b from-[#9E2A2B] to-[#7C1F20] shadow-2xl">
            <div className="h-full w-6 bg-gradient-to-b from-[#F4D58D] via-[#D4A853] to-[#B5842E]" />
            <div className="absolute inset-x-0 h-5 bg-gradient-to-r from-[#C0913D] via-[#F4D58D] to-[#C0913D] opacity-90" />
          </div>
        </button>
      </div>

      <button
        type="button"
        onClick={handleUnwrap}
        disabled={phase === "unwrapping"}
        className="mt-4 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#D4A853] to-[#C0913D] px-6 py-3 text-sm font-bold text-[#0B281E] shadow-lg transition hover:brightness-105 disabled:opacity-60"
      >
        {phase === "unwrapping" ? "Unwrapping..." : "Tap to Unwrap Your Match"}
      </button>

      <p className="mt-3 text-xs text-[#F4EDE0]/75">
        Make sure no one is peeking over your shoulder!
      </p>
    </div>
  );
};
