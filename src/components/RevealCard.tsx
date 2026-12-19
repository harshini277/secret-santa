import { useState } from 'react';
import type { CSSProperties } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Gift,
  Lock,
  Sparkles,
  Heart,
  Loader2,
  PackageCheck,
  ShoppingBag,
  Clock,
  Truck,
} from 'lucide-react';
import type { GiftStatus, MyMatchResponse } from '../types';
import { GIFT_STATUS_STEPS, formatDate } from '../utils/format';
import { PriorityBadge } from './Badge';

interface RevealCardProps {
  match: MyMatchResponse;
  eventClosed: boolean;
  onReveal: () => Promise<void>;
  onUpdateGiftStatus: (status: GiftStatus) => Promise<void>;
}

const CONFETTI_PIECES = [
  { dx: '-90px', dy: '-75px', rot: '-45deg', color: '#D6B36A' },
  { dx: '95px', dy: '-70px', rot: '60deg', color: '#B91C2C' },
  { dx: '-55px', dy: '-105px', rot: '110deg', color: '#245B45' },
  { dx: '60px', dy: '-110px', rot: '-80deg', color: '#EFE2C1' },
  { dx: '-120px', dy: '-20px', rot: '35deg', color: '#B91C2C' },
  { dx: '125px', dy: '-15px', rot: '-55deg', color: '#D6B36A' },
  { dx: '-30px', dy: '-90px', rot: '140deg', color: '#D6B36A' },
  { dx: '25px', dy: '-95px', rot: '-120deg', color: '#245B45' },
  { dx: '-75px', dy: '40px', rot: '90deg', color: '#EFE2C1' },
  { dx: '80px', dy: '38px', rot: '-75deg', color: '#B91C2C' },
  { dx: '-15px', dy: '62px', rot: '45deg', color: '#245B45' },
  { dx: '20px', dy: '64px', rot: '-40deg', color: '#D6B36A' },
];

const STEP_ICONS = {
  NOT_STARTED: Clock,
  PURCHASED: ShoppingBag,
  READY: PackageCheck,
  DELIVERED: Truck,
};

export function RevealCard({
  match,
  eventClosed,
  onReveal,
  onUpdateGiftStatus,
}: RevealCardProps) {
  const [revealing, setRevealing] = useState(false);
  const [justRevealed, setJustRevealed] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState<GiftStatus | null>(null);

  const handleRevealClick = async () => {
    setRevealing(true);
    try {
      await onReveal();
      setJustRevealed(true);
      window.setTimeout(() => setJustRevealed(false), 1100);
    } finally {
      setRevealing(false);
    }
  };

  const handleStatusChange = async (status: GiftStatus) => {
    if (eventClosed || status === match.giftStatus) return;
    setUpdatingStatus(status);
    try {
      await onUpdateGiftStatus(status);
    } finally {
      setUpdatingStatus(null);
    }
  };

  if (!match.participating) {
    return (
      <div className="festive-card rounded-3xl p-7 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F8F6F3] text-[#781D2D]">
          <Lock className="h-5 w-5" />
        </div>
        <h3 className="mt-4 font-display text-xl font-semibold text-[#781D2D]">
          Hosting Only — Not in the Draw
        </h3>
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[#5F5456]">
          You are organizing this exchange without receiving or giving a gift. For everyone&apos;s
          privacy, the full assignment list stays sealed on the backend.
        </p>
      </div>
    );
  }

  if (!match.matched) {
    return (
      <div className="festive-card rounded-3xl p-7 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#D6B36A]/20 text-[#785915]">
          <Sparkles className="h-5 w-5" />
        </div>
        <h3 className="mt-4 font-display text-xl font-semibold text-[#781D2D]">
          Waiting for the Magic Draw
        </h3>
        <p className="mx-auto mt-2 max-w-md text-sm text-[#5F5456]">
          Once the organizer runs Secret Santa matching, your sealed gift reveal will appear right
          here. Make sure your wishlist is up to date!
        </p>
      </div>
    );
  }

  // Sealed state before reveal — recipient identity is NOT present in browser state/network.
  if (!match.revealed || !match.recipient) {
    return (
      <div className="relative overflow-hidden rounded-3xl border border-[#D6B36A]/45 bg-gradient-to-br from-[#781D2D] via-[#5E1522] to-[#4E111C] p-8 text-center text-white shadow-xl sm:p-10">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full bg-[#D6B36A]/18 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-16 -left-10 h-52 w-52 rounded-full bg-[#B91C2C]/35 blur-3xl"
        />

        {match.rematched && (
          <div className="relative z-10 mx-auto mb-5 inline-flex items-center gap-1.5 rounded-full border border-[#D6B36A]/60 bg-[#D6B36A]/20 px-3.5 py-1 text-xs font-semibold text-[#EFE2C1]">
            <Sparkles className="h-3.5 w-3.5" />
            Your match was updated — please re-reveal
          </div>
        )}

        {/* Wrapped animated gift icon */}
        <div className="relative z-10 mx-auto my-3 flex h-28 w-28 items-center justify-center">
          <div className="animate-ribbon-pulse absolute inset-0 rounded-3xl bg-[#D6B36A]/20" />
          <div className="relative flex h-24 w-24 items-center justify-center rounded-3xl border border-[#EFE2C1]/45 bg-gradient-to-br from-[#B91C2C] to-[#781D2D] shadow-lg">
            <Gift className="h-12 w-12 text-[#EFE2C1]" strokeWidth={1.6} />
          </div>
        </div>

        <h3 className="relative z-10 mt-5 font-display text-2xl font-semibold text-white sm:text-3xl">
          Your Secret Santa Match Is Ready
        </h3>
        <p className="relative z-10 mx-auto mt-2.5 max-w-md text-sm leading-relaxed text-[#F8F6F3]/80">
          Your match is securely sealed on the server so nobody can peek over your shoulder. Tap
          below when you&apos;re ready to unwrap your recipient!
        </p>

        <button
          type="button"
          onClick={handleRevealClick}
          disabled={revealing}
          className="relative z-10 mt-7 inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#D6B36A] to-[#C8A152] px-7 py-3.5 text-sm font-bold text-[#3D1219] shadow-lg transition hover:scale-[1.02] hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-75"
        >
          {revealing ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Unwrapping your match...
            </>
          ) : (
            <>
              <Gift className="h-4 w-4" />
              Reveal My Secret Santa Match
            </>
          )}
        </button>

        <p className="relative z-10 mt-4 inline-flex items-center justify-center gap-1.5 text-xs text-[#F8F6F3]/60">
          <Lock className="h-3 w-3" />
          Only you can view your assigned recipient
        </p>
      </div>
    );
  }

  // Revealed state
  const currentStepIndex = GIFT_STATUS_STEPS.findIndex((s) => s.value === match.giftStatus);
  const wishlistItems = match.recipientWishlist?.items || [];
  const preferences = match.recipientWishlist?.preferences || '';

  return (
    <div className="festive-card relative overflow-hidden rounded-3xl p-6 sm:p-8">
      {/* One-shot festive confetti burst on reveal */}
      {justRevealed && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-24 z-20 h-0 w-0"
        >
          {CONFETTI_PIECES.map((p, idx) => (
            <span
              key={idx}
              className="confetti-piece absolute block h-2.5 w-2.5 rounded-sm"
              style={
                {
                  backgroundColor: p.color,
                  '--dx': p.dx,
                  '--dy': p.dy,
                  '--rot': p.rot,
                } as CSSProperties
              }
            />
          ))}
        </div>
      )}

      {/* Gold top ribbon accent */}
      <div className="absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-[#781D2D] via-[#D6B36A] to-[#245B45]" />

      <div className={`flex flex-col gap-6 ${justRevealed ? 'animate-gift-pop' : ''}`}>
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#EAE2D6] pb-6">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#245B45]/10 px-3 py-1 text-xs font-semibold text-[#245B45]">
              <Lock className="h-3 w-3" />
              Private Match Revealed {match.revealedAt ? `· ${formatDate(match.revealedAt)}` : ''}
            </span>
            <p className="mt-3 text-xs font-semibold uppercase tracking-[0.14em] text-[#5F5456]">
              You are Secret Santa for
            </p>
            <h3 className="mt-1 font-display text-3xl font-bold text-[#781D2D] sm:text-4xl">
              {match.recipient.name}
            </h3>
          </div>
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[#B91C2C] to-[#781D2D] text-[#EFE2C1] shadow-md">
            <Gift className="h-7 w-7" />
          </div>
        </div>

        {/* Recipient preferences & wishlist (ONLY visible for assigned recipient) */}
        <div>
          <div className="flex items-center gap-2">
            <Heart className="h-4 w-4 text-[#B91C2C]" />
            <h4 className="font-display text-lg font-semibold text-[#1F1A1B]">
              {match.recipient.name}&apos;s Wishlist
            </h4>
          </div>

          {preferences && (
            <div className="mt-3 rounded-2xl border border-[#D6B36A]/45 bg-[#F8F6F3] p-4 text-sm leading-relaxed text-[#1F1A1B]">
              <span className="block text-[11px] font-bold uppercase tracking-[0.12em] text-[#785915]">
                Gift Preferences
              </span>
              <p className="mt-1 whitespace-pre-line">{preferences}</p>
            </div>
          )}

          {wishlistItems.length === 0 ? (
            <p className="mt-3 rounded-2xl border border-dashed border-[#E8E1D7] bg-[#F8F6F3]/60 p-4 text-sm text-[#5F5456]">
              {match.recipient.name} hasn&apos;t added specific gift ideas yet. Check back soon or
              pick a thoughtful holiday classic within budget!
            </p>
          ) : (
            <ul className="mt-3 grid gap-3 sm:grid-cols-2">
              {wishlistItems.map((item) => (
                <li
                  key={item.itemId}
                  className="flex flex-col justify-between rounded-2xl border border-[#EAE2D6] bg-[#FFFFFF] p-4 shadow-xs"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-semibold text-[#1F1A1B]">{item.title}</p>
                      <PriorityBadge priority={item.priority} />
                    </div>
                    {item.note && (
                      <p className="mt-1.5 text-xs leading-relaxed text-[#5F5456]">{item.note}</p>
                    )}
                  </div>
                  {item.url && (
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#B91C2C] hover:underline"
                    >
                      View gift link
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Private Giver-Only Gift Status Stepper */}
        <div className="border-t border-[#EAE2D6] pt-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="font-display text-lg font-semibold text-[#1F1A1B]">
                Your Gift Progress
              </h4>
              <p className="text-xs text-[#5F5456]">
                Only you can update this — your recipient won&apos;t see who their Santa is.
              </p>
            </div>
            {eventClosed && (
              <span className="rounded-full bg-[#5F5456]/10 px-3 py-1 text-xs font-semibold text-[#5F5456]">
                Event Closed (Read-only)
              </span>
            )}
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {GIFT_STATUS_STEPS.map((step, idx) => {
              const Icon = STEP_ICONS[step.value];
              const active = match.giftStatus === step.value;
              const completed = currentStepIndex > idx;
              const isSaving = updatingStatus === step.value;

              return (
                <button
                  key={step.value}
                  type="button"
                  disabled={eventClosed || updatingStatus !== null}
                  onClick={() => handleStatusChange(step.value)}
                  className={`flex flex-col items-center gap-1.5 rounded-2xl border p-3.5 text-center transition ${
                    active
                      ? 'border-[#245B45] bg-[#245B45] text-white shadow-sm'
                      : completed
                        ? 'border-[#245B45]/30 bg-[#245B45]/8 text-[#245B45]'
                        : 'border-[#E8E1D7] bg-[#F8F6F3] text-[#5F5456] hover:border-[#D6B36A] hover:text-[#781D2D]'
                  } disabled:cursor-not-allowed disabled:opacity-75`}
                >
                  {isSaving ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : completed ? (
                    <CheckCircle2 className="h-4 w-4" />
                  ) : (
                    <Icon className="h-4 w-4" />
                  )}
                  <span className="text-xs font-semibold">{step.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
