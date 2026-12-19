import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import confetti from 'canvas-confetti';
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  Gift,
  Heart,
  Loader2,
  Lock,
  Mail,
  PackageCheck,
  ShoppingBag,
  Sparkles,
  Tag,
  Truck,
  Volume2,
  VolumeX,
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

const STEP_ICONS = {
  NOT_STARTED: Clock,
  PURCHASED: ShoppingBag,
  READY: PackageCheck,
  DELIVERED: Truck,
};

function playChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.001, ctx.currentTime + idx * 0.085);
      gain.gain.exponentialRampToValueAtTime(0.08, ctx.currentTime + idx * 0.085 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + idx * 0.085 + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + idx * 0.085);
      osc.stop(ctx.currentTime + idx * 0.085 + 0.48);
    });
  } catch {
    // Ignore audio errors if browser blocks autoplay
  }
}

export function RevealCard({
  match,
  eventClosed,
  onReveal,
  onUpdateGiftStatus,
}: RevealCardProps) {
  const [revealing, setRevealing] = useState(false);
  const [flapOpening, setFlapOpening] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [updatingStatus, setUpdatingStatus] = useState<GiftStatus | null>(null);

  const handleBreakSeal = async () => {
    setRevealing(true);
    setFlapOpening(true);
    if (soundOn) playChime();
    confetti({
      particleCount: 95,
      spread: 76,
      origin: { y: 0.56 },
      colors: ['#B1202F', '#E2BE63', '#1A483E', '#FAF6EC', '#C5D9E2'],
      disableForReducedMotion: true,
    });
    // Pause slightly so the envelope flap peel & wax-seal break feel physical
    await new Promise((r) => setTimeout(r, 520));
    try {
      await onReveal();
    } finally {
      setRevealing(false);
      setFlapOpening(false);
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
      <div className="stamp-frame rounded-2xl p-7 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#0F2E28] text-[#E2BE63]">
          <Lock className="h-5 w-5" />
        </div>
        <h3 className="mt-4 font-display text-xl font-bold text-[#0F2E28]">
          Postmaster Mode — Observing Only
        </h3>
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[#50605B]">
          You are hosting this postal exchange without drawing a name. Every envelope stays sealed
          server-side until the post-exchange Big Reveal ceremony.
        </p>
      </div>
    );
  }

  if (!match.matched) {
    return (
      <div className="stamp-frame rounded-2xl p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border-2 border-dashed border-[#1A483E]/40 bg-[#E6F0F4] text-[#1A483E]">
          <Mail className="h-5 w-5" />
        </div>
        <h3 className="mt-4 font-display text-xl font-bold text-[#0F2E28]">
          Waiting at the Sorting Desk
        </h3>
        <p className="mx-auto mt-2 max-w-md text-sm text-[#50605B]">
          Once the organizer runs matching, your wax-sealed airmail envelope will arrive right here!
          Add your vibe tags &amp; wishlist ideas while you wait.
        </p>
      </div>
    );
  }

  return (
    <AnimatePresence mode="wait">
      {!match.revealed || !match.recipient ? (
        <motion.div
          key="sealed-envelope"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: -10 }}
          transition={{ duration: 0.32 }}
          className="kraft-panel relative overflow-hidden rounded-2xl p-6 sm:p-9"
        >
          {/* Classic airmail border top & bottom */}
          <div className="airmail-trim absolute inset-x-0 top-0 h-2.5 opacity-95" />
          <div className="airmail-trim absolute inset-x-0 bottom-0 h-2.5 opacity-95" />

          {/* Diagonal top envelope flap */}
          <motion.div
            animate={flapOpening ? { rotateX: -140, opacity: 0.35 } : { rotateX: 0, opacity: 1 }}
            transition={{ duration: 0.52, ease: [0.22, 1, 0.36, 1] }}
            style={{ transformOrigin: 'top center' }}
            className="pointer-events-none absolute inset-x-0 top-2.5 h-28 bg-gradient-to-b from-[#D6C098]/85 to-transparent"
          />

          {/* Top-right postmark & sound toggle */}
          <div className="relative z-10 flex items-start justify-between">
            <span className="postmark -rotate-6 border-[#0F2E28]/55 px-3 py-1 text-[10px] font-bold text-[#0F2E28]/75">
              Priority · Sealed
            </span>
            <button
              type="button"
              onClick={() => setSoundOn((s) => !s)}
              aria-label={soundOn ? 'Mute reveal chime' : 'Enable reveal chime'}
              className="inline-flex items-center gap-1 rounded-full border border-[#0F2E28]/20 bg-[#FAF6EC]/85 px-2.5 py-1 text-[11px] font-semibold text-[#0F2E28] transition hover:bg-white"
            >
              {soundOn ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
              {soundOn ? 'Chime' : 'Muted'}
            </button>
          </div>

          <div className="relative z-10 mx-auto max-w-md py-6 text-center">
            {match.rematched && (
              <div className="mx-auto mb-4 inline-flex items-center gap-1.5 rounded-full border border-[#0F2E28]/25 bg-[#FAF6EC] px-3.5 py-1 text-xs font-bold text-[#B1202F]">
                <Sparkles className="h-3.5 w-3.5" />
                Freshly re-sealed — your match was updated
              </div>
            )}

            <p className="font-mono text-[11px] font-bold uppercase tracking-[0.22em] text-[#5B492C]">
              Confidential Dispatch · Open Alone
            </p>
            <h3 className="mt-2 font-display text-3xl font-extrabold text-[#0F2E28] sm:text-4xl">
              Your Match Has{' '}
              <span className="font-editorial text-4xl font-normal italic text-[#B1202F] sm:text-5xl">
                Arrived
              </span>
            </h3>
            <p className="mt-2.5 text-sm leading-relaxed text-[#4C3E27]">
              Press the cranberry wax seal below to tear open your envelope. Recipient details stay
              completely locked on the server until you break the seal.
            </p>

            {/* Tactile Wax Seal Button */}
            <div className="mt-8 flex flex-col items-center">
              <motion.button
                type="button"
                disabled={revealing}
                onClick={handleBreakSeal}
                whileHover={{ scale: 1.07, rotate: -3 }}
                whileTap={{ scale: 0.92, rotate: 4 }}
                className="wax-seal animate-ribbon-pulse flex h-28 w-28 flex-col items-center justify-center gap-1 text-[#FAF6EC] transition disabled:cursor-not-allowed"
              >
                {revealing ? (
                  <Loader2 className="h-7 w-7 animate-spin" />
                ) : (
                  <>
                    <Gift className="h-7 w-7" strokeWidth={1.9} />
                    <span className="font-mono text-[10px] font-bold uppercase tracking-[0.18em]">
                      Break Seal
                    </span>
                  </>
                )}
              </motion.button>
              <span className="mt-4 font-mono text-[10px] uppercase tracking-[0.18em] text-[#5B492C]">
                Tap the wax stamp to unwrap
              </span>
            </div>
          </div>
        </motion.div>
      ) : (
        <motion.div
          key="revealed-dossier"
          initial={{ opacity: 0, y: 24, rotate: -1 }}
          animate={{ opacity: 1, y: 0, rotate: 0 }}
          transition={{ type: 'spring', stiffness: 260, damping: 22 }}
          className="paper-card relative overflow-hidden rounded-2xl p-6 sm:p-8"
        >
          <div className="airmail-trim absolute inset-x-0 top-0 h-2 opacity-90" />

          <div className="mt-1 flex flex-wrap items-start justify-between gap-4 border-b border-dashed border-[#0F2E28]/20 pb-6">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#1A483E]/12 px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-[#0F2E28]">
                <Lock className="h-3 w-3" />
                Seal Broken · {match.revealedAt ? formatDate(match.revealedAt) : 'Private'}
              </span>
              <p className="mt-3 font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-[#50605B]">
                Deliver holiday magic to
              </p>
              <h3 className="mt-1 font-display text-3xl font-extrabold text-[#0F2E28] sm:text-4xl">
                {match.recipient.name}
              </h3>

              {/* Shared Vibe Tags Celebration */}
              {match.sharedTags && match.sharedTags.length > 0 && (
                <div className="mt-3 inline-flex flex-wrap items-center gap-1.5 rounded-xl border border-[#E2BE63] bg-[#F5E6BC]/55 px-3 py-1.5 text-xs font-bold text-[#5A420D]">
                  <Sparkles className="h-3.5 w-3.5 text-[#B1202F]" />
                  <span>{match.sharedTags.length} shared vibe{match.sharedTags.length === 1 ? '' : 's'}:</span>
                  {match.sharedTags.map((t) => (
                    <span
                      key={t}
                      className="rounded-md bg-white/80 px-1.5 py-0.5 font-mono text-[10px] text-[#0F2E28]"
                    >
                      #{t}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="postmark h-20 w-20 rotate-12 flex-col border-[#B1202F]/65 p-1 text-center text-[9px] font-bold text-[#B1202F]">
              <span>NORTH</span>
              <span className="text-[11px]">POLE</span>
              <span>VERIFIED</span>
            </div>
          </div>

          {/* Recipient Wishlist & Tags */}
          <div className="mt-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Heart className="h-4 w-4 text-[#B1202F]" />
                <h4 className="font-display text-lg font-bold text-[#0F2E28]">
                  {match.recipient.name}&apos;s Wish Dispatch
                </h4>
              </div>
              {match.recipientWishlist?.tags && match.recipientWishlist.tags.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {match.recipientWishlist.tags.map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center gap-1 rounded-full border border-[#0F2E28]/15 bg-[#E6F0F4] px-2.5 py-0.5 font-mono text-[10px] font-bold text-[#0F2E28]"
                    >
                      <Tag className="h-2.5 w-2.5" />
                      {tag}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {match.recipientWishlist?.preferences && (
              <div className="mt-3 rounded-xl border border-[#C8B48E] bg-[#F5EFE2] p-4 text-sm leading-relaxed text-[#172321]">
                <span className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#5B492C]">
                  Personal Notes &amp; Sizes
                </span>
                <p className="mt-1 whitespace-pre-line">{match.recipientWishlist.preferences}</p>
              </div>
            )}

            {(match.recipientWishlist?.items || []).length === 0 ? (
              <p className="mt-3 rounded-xl border border-dashed border-[#0F2E28]/25 bg-[#F5EFE2]/70 p-4 text-sm text-[#50605B]">
                No specific items posted yet. Drop them a secret question in{' '}
                <strong>Elf Post</strong> below!
              </p>
            ) : (
              <ul className="mt-3 grid gap-3 sm:grid-cols-2">
                {(match.recipientWishlist?.items || []).map((item) => (
                  <li
                    key={item.itemId}
                    className="flex flex-col justify-between rounded-xl border border-[#0F2E28]/15 bg-white p-4 shadow-[2px_3px_0_rgba(15,46,40,0.06)]"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-bold text-[#0F2E28]">{item.title}</p>
                        <PriorityBadge priority={item.priority} />
                      </div>
                      {item.note && (
                        <p className="mt-1.5 text-xs leading-relaxed text-[#50605B]">{item.note}</p>
                      )}
                    </div>
                    {item.url && (
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-[#B1202F] hover:underline"
                      >
                        Open gift link
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Giver-only Gift Delivery Progress */}
          <div className="mt-6 border-t border-dashed border-[#0F2E28]/20 pt-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="font-display text-lg font-bold text-[#0F2E28]">
                  Parcel Tracking Stamp
                </h4>
                <p className="text-xs text-[#50605B]">
                  Updates aggregate party lights only — your identity stays hidden.
                </p>
              </div>
              {eventClosed && (
                <span className="rounded-full bg-[#0F2E28]/10 px-3 py-1 font-mono text-[10px] font-bold uppercase text-[#0F2E28]">
                  Closed
                </span>
              )}
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {GIFT_STATUS_STEPS.map((step, idx) => {
                const Icon = STEP_ICONS[step.value];
                const currentIdx = GIFT_STATUS_STEPS.findIndex((s) => s.value === match.giftStatus);
                const active = match.giftStatus === step.value;
                const completed = currentIdx > idx;
                const isSaving = updatingStatus === step.value;

                return (
                  <button
                    key={step.value}
                    type="button"
                    disabled={eventClosed || updatingStatus !== null}
                    onClick={() => handleStatusChange(step.value)}
                    className={`flex flex-col items-center gap-1.5 rounded-xl border-2 p-3 text-center transition ${
                      active
                        ? 'border-[#0F2E28] bg-[#0F2E28] text-[#FAF6EC] shadow-[2px_3px_0_#E2BE63]'
                        : completed
                          ? 'border-[#1A483E]/35 bg-[#1A483E]/10 text-[#1A483E]'
                          : 'border-[#0F2E28]/15 bg-[#F5EFE2] text-[#50605B] hover:border-[#B1202F] hover:text-[#B1202F]'
                    } disabled:cursor-not-allowed disabled:opacity-75`}
                  >
                    {isSaving ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : completed ? (
                      <CheckCircle2 className="h-4 w-4" />
                    ) : (
                      <Icon className="h-4 w-4" />
                    )}
                    <span className="text-xs font-bold">{step.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
