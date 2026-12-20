import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Ban,
  Calendar,
  Check,
  Copy,
  Crown,
  Gift,
  Heart,
  Loader2,
  Lock,
  Pencil,
  RefreshCw,
  ShieldCheck,
  Shuffle,
  Sparkles,
  Trash2,
  UserMinus,
  Users,
  XCircle,
} from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import { EventStatusBadge } from '../components/Badge';
import { RevealCard } from '../components/RevealCard';
import { ElfPostPanel } from '../components/ElfPostPanel';
import { BigRevealModal } from '../components/BigRevealModal';
import { Modal } from '../components/Modal';
import { copyToClipboard, formatCurrency, formatDate, getInitials } from '../utils/format';
import type {
  BigRevealResponse,
  CurrencyCode,
  DropoutPreview,
  EventDetailResponse,
  GiftStatus,
  MyMatchResponse,
  RestrictionDirection,
} from '../types';

const CURRENCIES: CurrencyCode[] = ['USD', 'EUR', 'GBP', 'INR', 'CAD', 'AUD'];

export function EventDetailPage() {
  const { eventId } = useParams<{ eventId: string }>();
  const { user } = useAuth();
  const toast = useToast();

  const [detail, setDetail] = useState<EventDetailResponse | null>(null);
  const [myMatch, setMyMatch] = useState<MyMatchResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  // Restricted pairs form
  const [pairA, setPairA] = useState('');
  const [pairB, setPairB] = useState('');
  const [pairDirection, setPairDirection] = useState<RestrictionDirection>('MUTUAL');
  const [addingPair, setAddingPair] = useState(false);

  // Big Reveal ceremony state
  const [bigRevealOpen, setBigRevealOpen] = useState(false);
  const [bigRevealData, setBigRevealData] = useState<BigRevealResponse | null>(null);
  const [bigRevealConfirmOpen, setBigRevealConfirmOpen] = useState(false);
  const [launchingReveal, setLaunchingReveal] = useState(false);
  const [showProofDetails, setShowProofDetails] = useState(false);

  // Matching / redraw / close states
  const [matching, setMatching] = useState(false);
  const [matchError, setMatchError] = useState('');
  const [redrawOpen, setRedrawOpen] = useState(false);
  const [redrawing, setRedrawing] = useState(false);
  const [closeOpen, setCloseOpen] = useState(false);
  const [closing, setClosing] = useState(false);

  // Edit event modal
  const [editOpen, setEditOpen] = useState(false);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editBudget, setEditBudget] = useState('');
  const [editCurrency, setEditCurrency] = useState<CurrencyCode>('USD');
  const [editDate, setEditDate] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Dropout / removal preview modal
  const [dropoutPreview, setDropoutPreview] = useState<DropoutPreview | null>(null);
  const [loadingPreviewFor, setLoadingPreviewFor] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);

  // Participant self-service withdrawal request modal
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [withdrawReason, setWithdrawReason] = useState('');
  const [submittingWithdraw, setSubmittingWithdraw] = useState(false);
  const [dismissingFor, setDismissingFor] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    if (!eventId) return;
    setError('');
    try {
      const [evRes, matchRes] = await Promise.all([api.getEvent(eventId), api.getMyMatch(eventId)]);
      setDetail(evRes);
      setMyMatch(matchRes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load event.');
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    setLoading(true);
    void loadAll();
  }, [loadAll]);

  const handleCopyCode = async () => {
    if (!detail) return;
    const ok = await copyToClipboard(detail.event.joinCode);
    if (ok) {
      setCopied(true);
      toast.success(`Copied join code ${detail.event.joinCode}`);
      window.setTimeout(() => setCopied(false), 1800);
    } else {
      toast.info(`Join code: ${detail.event.joinCode}`);
    }
  };

  const handleOpenEdit = () => {
    if (!detail) return;
    setEditName(detail.event.name);
    setEditDesc(detail.event.description || '');
    setEditBudget(String(detail.event.budget));
    setEditCurrency(detail.event.currency);
    setEditDate(detail.event.exchangeDate);
    setEditOpen(true);
  };

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!eventId) return;
    setSavingEdit(true);
    try {
      await api.updateEvent(eventId, {
        name: editName,
        description: editDesc,
        budget: Number(editBudget),
        currency: editCurrency,
        exchangeDate: editDate,
      });
      toast.success('Event details updated.');
      setEditOpen(false);
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update event.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleAddRestriction = async (e: FormEvent) => {
    e.preventDefault();
    if (!eventId || !pairA || !pairB) return;
    setAddingPair(true);
    setMatchError('');
    try {
      await api.addRestriction(eventId, pairA, pairB, pairDirection);
      setPairA('');
      setPairB('');
      toast.success(
        pairDirection === 'ONE_WAY'
          ? 'One-way exclusion added (A → B).'
          : 'Mutual restricted pair added (A ↔ B).',
      );
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not add restriction.');
    } finally {
      setAddingPair(false);
    }
  };

  const handleLaunchBigReveal = async () => {
    if (!eventId) return;
    setLaunchingReveal(true);
    try {
      await api.triggerBigReveal(eventId);
      const data = await api.getBigReveal(eventId);
      setBigRevealData(data);
      setBigRevealConfirmOpen(false);
      setBigRevealOpen(true);
      toast.success('Big Reveal ceremony unlocked for everyone!');
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not unlock Big Reveal.');
    } finally {
      setLaunchingReveal(false);
    }
  };

  const handleViewBigReveal = async () => {
    if (!eventId) return;
    try {
      const data = await api.getBigReveal(eventId);
      setBigRevealData(data);
      setBigRevealOpen(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Big Reveal is not unlocked yet.');
    }
  };

  const handleRemoveRestriction = async (pairId: string) => {
    if (!eventId) return;
    try {
      await api.removeRestriction(eventId, pairId);
      toast.success('Restricted pair removed.');
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not remove restriction.');
    }
  };

  const handleRunMatching = async () => {
    if (!eventId) return;
    setMatching(true);
    setMatchError('');
    try {
      const res = await api.runMatching(eventId);
      toast.success(res.message);
      await loadAll();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Matching failed.';
      setMatchError(message);
      toast.error(message);
    } finally {
      setMatching(false);
    }
  };

  const handleConfirmRedraw = async () => {
    if (!eventId) return;
    setRedrawing(true);
    setMatchError('');
    try {
      const res = await api.redrawMatching(eventId);
      toast.success(res.message);
      setRedrawOpen(false);
      await loadAll();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Redraw failed.';
      setMatchError(message);
      toast.error(message);
    } finally {
      setRedrawing(false);
    }
  };

  const handleCloseEvent = async () => {
    if (!eventId) return;
    setClosing(true);
    try {
      await api.closeEvent(eventId);
      toast.success('Event closed.');
      setCloseOpen(false);
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not close event.');
    } finally {
      setClosing(false);
    }
  };

  const handleReveal = async () => {
    if (!eventId) return;
    try {
      const res = await api.revealMyMatch(eventId);
      setMyMatch(res);
      toast.success('Secret Santa match revealed!');
      // Refresh aggregate event state without leaking anything
      const evRes = await api.getEvent(eventId);
      setDetail(evRes);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not reveal match.');
    }
  };

  const handleUpdateGiftStatus = async (status: GiftStatus) => {
    if (!eventId) return;
    try {
      const res = await api.updateGiftStatus(eventId, status);
      setMyMatch((prev) => (prev ? { ...prev, giftStatus: res.giftStatus } : prev));
      toast.success('Gift status updated.');
      const evRes = await api.getEvent(eventId);
      setDetail(evRes);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update gift status.');
    }
  };

  const handleSubmitWithdrawalRequest = async (e: FormEvent) => {
    e.preventDefault();
    if (!eventId) return;
    setSubmittingWithdraw(true);
    try {
      await api.requestWithdrawal(eventId, { active: true, reason: withdrawReason });
      toast.success('Request sent to the organizer.');
      setWithdrawOpen(false);
      setWithdrawReason('');
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not send withdrawal request.');
    } finally {
      setSubmittingWithdraw(false);
    }
  };

  const handleCancelOrDismissWithdrawal = async (targetUserId?: string) => {
    if (!eventId) return;
    const isDismiss = Boolean(targetUserId && targetUserId !== user?.userId);
    setDismissingFor(targetUserId || user?.userId || null);
    try {
      await api.requestWithdrawal(eventId, { active: false, userId: targetUserId });
      toast.success(isDismiss ? 'Withdrawal request dismissed.' : 'Withdrawal request cancelled.');
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update request.');
    } finally {
      setDismissingFor(null);
    }
  };

  const handlePreviewDropout = async (targetUserId: string) => {
    if (!eventId) return;
    setLoadingPreviewFor(targetUserId);
    try {
      const preview = await api.previewDropout(eventId, targetUserId);
      setDropoutPreview(preview);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not calculate rematch plan.');
    } finally {
      setLoadingPreviewFor(null);
    }
  };

  const handleConfirmRemoval = async () => {
    if (!eventId || !dropoutPreview) return;
    setRemoving(true);
    try {
      const res = await api.removeParticipant(eventId, dropoutPreview.userId, {
        allowFullRematch: dropoutPreview.requiresFullRematchConfirmation,
      });
      toast.success(res.message || 'Participant removed.');
      setDropoutPreview(null);
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not remove participant.');
    } finally {
      setRemoving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[55vh] items-center justify-center">
        <div className="flex items-center gap-3 rounded-full border border-[#E8E1D7] bg-white px-5 py-2.5 text-sm text-[#781D2D]">
          <Loader2 className="h-4 w-4 animate-spin text-[#B91C2C]" />
          Loading event details...
        </div>
      </div>
    );
  }

  if (error || !detail) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <div className="festive-card rounded-3xl p-8">
          <AlertCircle className="mx-auto h-10 w-10 text-[#B91C2C]" />
          <h1 className="mt-4 font-display text-2xl font-semibold text-[#781D2D]">
            Event Unavailable
          </h1>
          <p className="mt-2 text-sm text-[#5F5456]">{error || 'Event could not be found.'}</p>
          <Link
            to="/dashboard"
            className="mt-6 inline-flex items-center gap-2 rounded-full bg-[#B91C2C] px-6 py-2.5 text-sm font-semibold text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Dashboard
          </Link>
        </div>
      </div>
    );
  }

  const { event, role, participants, restrictedPairs, giftProgressSummary } = detail;
  const isOpen = event.status === 'OPEN';
  const isMatched = event.status === 'MATCHED';
  const isClosed = event.status === 'CLOSED';
  const canMatch = participants.length >= 3;
  const totalGifts = giftProgressSummary?.total || 0;
  const deliveredPct = totalGifts
    ? Math.round(((giftProgressSummary?.delivered || 0) / totalGifts) * 100)
    : 0;
  const activeGiftPct = totalGifts
    ? Math.round(
        (((giftProgressSummary?.purchased || 0) +
          (giftProgressSummary?.ready || 0) +
          (giftProgressSummary?.delivered || 0)) /
          totalGifts) *
          100,
      )
    : 0;

  return (
    <div className="mx-auto max-w-6xl px-4 py-9 sm:px-6 lg:px-8">
      <Link
        to="/dashboard"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#5F5456] hover:text-[#781D2D]"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Dashboard
      </Link>

      {/* Event Header Card */}
      <div className="festive-card mt-4 overflow-hidden rounded-3xl">
        <div className="airmail-trim h-2 w-full opacity-90" />
        <div className="p-6 sm:p-8">
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-start">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <EventStatusBadge status={event.status} />
                {role.isCreator && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#D6B36A]/22 px-3 py-1 text-xs font-semibold text-[#785915]">
                    <Crown className="h-3.5 w-3.5" />
                    You are the Organizer
                  </span>
                )}
              </div>
              <h1 className="mt-3 font-display text-3xl font-semibold text-[#781D2D] sm:text-4xl">
                {event.name}
              </h1>
              {event.description && (
                <p className="mt-2.5 max-w-2xl text-sm leading-relaxed text-[#5F5456]">
                  {event.description}
                </p>
              )}

              <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2.5 text-sm text-[#1F1A1B]">
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="h-4 w-4 text-[#245B45]" />
                  Exchange: <strong>{formatDate(event.exchangeDate)}</strong>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Gift className="h-4 w-4 text-[#B91C2C]" />
                  Budget: <strong>{formatCurrency(event.budget, event.currency)}</strong>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Users className="h-4 w-4 text-[#781D2D]" />
                  <strong>{participants.length}</strong> participant
                  {participants.length === 1 ? '' : 's'}
                </span>
              </div>
            </div>

            {/* Join Code & Organizer Actions */}
            <div className="flex flex-col gap-3 sm:min-w-[240px]">
              {!isClosed && (
                <div className="rounded-2xl border border-[#D6B36A]/55 bg-[#F8F6F3] p-4 text-center">
                  <span className="block text-[10px] font-bold uppercase tracking-[0.16em] text-[#785915]">
                    Share Join Code
                  </span>
                  <div className="mt-1.5 flex items-center justify-center gap-2">
                    <span className="font-mono text-xl font-bold tracking-[0.16em] text-[#781D2D]">
                      {event.joinCode}
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyCode}
                      aria-label="Copy join code"
                      className="rounded-lg border border-[#E8E1D7] bg-white p-1.5 text-[#781D2D] transition hover:border-[#D6B36A]"
                    >
                      {copied ? (
                        <Check className="h-4 w-4 text-[#245B45]" />
                      ) : (
                        <Copy className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>
              )}

              {role.isCreator && !isClosed && (
                <div className="flex flex-wrap gap-2">
                  {isOpen && (
                    <button
                      type="button"
                      onClick={handleOpenEdit}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full border border-[#E8E1D7] bg-white px-4 py-2 text-xs font-semibold text-[#1F1A1B] hover:border-[#D6B36A]"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit Settings
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setCloseOpen(true)}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full border border-[#B91C2C]/30 bg-white px-4 py-2 text-xs font-semibold text-[#B91C2C] hover:bg-[#B91C2C]/8"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    Close Event
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Main Two-Column Layout */}
      <div className="mt-7 grid gap-7 lg:grid-cols-12">
        {/* Left Primary Column: Private Match Reveal + Gift Progress + Organizer Matching Controls */}
        <div className="space-y-7 lg:col-span-7">
          {myMatch && (
            <RevealCard
              match={myMatch}
              eventClosed={isClosed}
              onReveal={handleReveal}
              onUpdateGiftStatus={handleUpdateGiftStatus}
            />
          )}

          {/* Anonymous Elf Post Q&A (available once matched) */}
          {role.isParticipant && !isOpen && eventId && (
            <ElfPostPanel
              eventId={eventId}
              eventClosed={isClosed}
              revealed={Boolean(myMatch?.revealed)}
            />
          )}

          {/* Post-Exchange Big Reveal Ceremony Banner */}
          {!isOpen && (
            <div className="kraft-panel flex flex-wrap items-center justify-between gap-4 rounded-2xl p-5">
              <div>
                <p className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[#B1202F]">
                  <Sparkles className="h-3.5 w-3.5" />
                  Post-Exchange Ceremony
                </p>
                <h3 className="mt-1 font-display text-xl font-bold text-[#0F2E28]">
                  {event.bigRevealAt ? 'The Big Reveal Is Live!' : 'Ready for the After-Party Reveal?'}
                </h3>
                <p className="mt-0.5 text-xs text-[#5B492C]">
                  {event.bigRevealAt
                    ? 'Inspect the full circular gift chain graph and holiday superlatives!'
                    : 'Only the organizer can close the exchange & unlock the full chain graph.'}
                </p>
              </div>
              {event.bigRevealAt ? (
                <button
                  type="button"
                  onClick={handleViewBigReveal}
                  className="inline-flex items-center gap-2 rounded-full border-2 border-[#0F2E28] bg-[#E2BE63] px-5 py-2.5 text-xs font-extrabold text-[#0F2E28] shadow-[2px_3px_0_#0F2E28] transition hover:-translate-y-0.5"
                >
                  <Sparkles className="h-4 w-4" />
                  Open Big Reveal Graph
                </button>
              ) : role.isCreator ? (
                <button
                  type="button"
                  onClick={() => setBigRevealConfirmOpen(true)}
                  className="inline-flex items-center gap-2 rounded-full border-2 border-[#821420] bg-[#B1202F] px-5 py-2.5 text-xs font-bold text-white shadow-[2px_3px_0_#0F2E28] transition hover:-translate-y-0.5"
                >
                  <Sparkles className="h-4 w-4" />
                  Unlock Big Reveal
                </button>
              ) : null}
            </div>
          )}

          {/* Anonymous Aggregate Gift Progress — Glowing Fairy Lights */}
          {giftProgressSummary && totalGifts > 0 && (
            <div className="paper-card rounded-2xl p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-xl font-bold text-[#0F2E28]">
                    Party Gift Lights
                  </h2>
                  <p className="text-xs text-[#50605B]">
                    Each bulb lights up as a secret gift progresses — zero individual spoilers.
                  </p>
                </div>
                <span className="rounded-full bg-[#1A483E]/12 px-3 py-1 font-mono text-[11px] font-bold text-[#0F2E28]">
                  {deliveredPct}% delivered
                </span>
              </div>

              {/* String of holiday lights reflecting aggregate statuses */}
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5 rounded-xl bg-[#0F2E28] px-4 py-4">
                {Array.from({ length: totalGifts }, (_, idx) => {
                  const delivered = giftProgressSummary.delivered;
                  const ready = giftProgressSummary.ready;
                  const purchased = giftProgressSummary.purchased;
                  let color = '#2C4D45';
                  let glow = 'none';
                  if (idx < delivered) {
                    color = '#58D68D';
                    glow = '0 0 12px #58D68D';
                  } else if (idx < delivered + ready) {
                    color = '#E2BE63';
                    glow = '0 0 12px #E2BE63';
                  } else if (idx < delivered + ready + purchased) {
                    color = '#E75A67';
                    glow = '0 0 12px #E75A67';
                  }
                  return (
                    <span
                      key={idx}
                      className="h-4 w-4 rounded-full border border-white/25 transition-all duration-300"
                      style={{ backgroundColor: color, boxShadow: glow }}
                      title="Anonymous gift light"
                    />
                  );
                })}
              </div>

              <div className="mt-3 h-2 overflow-hidden rounded-full bg-[#E6F0F4]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#E2BE63] via-[#B1202F] to-[#1A483E] transition-all duration-500"
                  style={{ width: `${activeGiftPct}%` }}
                />
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  { label: 'Not Started', count: giftProgressSummary.notStarted, tone: 'text-[#5F5456]' },
                  { label: 'Purchased', count: giftProgressSummary.purchased, tone: 'text-[#785915]' },
                  { label: 'Ready', count: giftProgressSummary.ready, tone: 'text-[#B91C2C]' },
                  { label: 'Delivered', count: giftProgressSummary.delivered, tone: 'text-[#245B45]' },
                ].map((c) => (
                  <div
                    key={c.label}
                    className="rounded-2xl border border-[#EAE2D6] bg-[#F8F6F3]/65 p-3 text-center"
                  >
                    <p className={`font-display text-2xl font-bold ${c.tone}`}>{c.count}</p>
                    <p className="text-[11px] font-medium text-[#5F5456]">{c.label}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Organizer Matching Controls */}
          {role.isCreator && !isClosed && (
            <div className="festive-card rounded-3xl p-6 sm:p-7">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-[0.14em] text-[#785915]">
                    <Crown className="h-3.5 w-3.5" />
                    Organizer Controls
                  </span>
                  <h2 className="mt-1 font-display text-xl font-semibold text-[#781D2D]">
                    Secret Santa Matching
                  </h2>
                  <p className="mt-1 text-sm text-[#5F5456]">
                    {isOpen
                      ? 'When everyone has joined and restricted pairs are set, run the smart matching algorithm.'
                      : `Matched securely (draw #${event.matchVersion}). Re-matching requires an authorized redraw.`}
                  </p>
                </div>
                <Shuffle className="h-5 w-5 shrink-0 text-[#B91C2C]" />
              </div>

              {matchError && (
                <div className="mt-4 flex items-start gap-2 rounded-2xl border border-[#B91C2C]/35 bg-[#B91C2C]/8 p-3.5 text-sm text-[#781D2D]">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{matchError}</span>
                </div>
              )}

              {isOpen ? (
                <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-xs text-[#5F5456]">
                    {canMatch
                      ? `${participants.length} participants ready to match.`
                      : `Invite ${3 - participants.length} more participant(s) (minimum 3 required).`}
                  </p>
                  <button
                    type="button"
                    disabled={!canMatch || matching}
                    onClick={handleRunMatching}
                    className="inline-flex items-center justify-center gap-2 rounded-full bg-[#B91C2C] px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#9F1624] disabled:cursor-not-allowed disabled:opacity-55"
                  >
                    {matching ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Running smart draw...
                      </>
                    ) : (
                      <>
                        <Shuffle className="h-4 w-4" />
                        Generate Secret Santa Matches
                      </>
                    )}
                  </button>
                </div>
              ) : (
                <div className="mt-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#EAE2D6] bg-[#F5EFE2] p-4">
                    <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#50605B]">
                      <Lock className="h-3.5 w-3.5 text-[#1A483E]" />
                      Assignments are sealed — even you cannot see the full list.
                    </p>
                    <button
                      type="button"
                      onClick={() => setRedrawOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#B1202F]/35 bg-white px-4 py-2 text-xs font-semibold text-[#B1202F] hover:bg-[#B1202F]/8"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Authorized Redraw
                    </button>
                  </div>

                  {/* Collapsible Fairness Certificate for curious organizers */}
                  {event.lastProof && (
                    <div className="rounded-xl border border-dashed border-[#1A483E]/35 bg-[#E6F0F4]/55 p-3">
                      <button
                        type="button"
                        onClick={() => setShowProofDetails((v) => !v)}
                        className="flex w-full items-center justify-between text-xs font-bold text-[#0F2E28]"
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <ShieldCheck className="h-3.5 w-3.5 text-[#1A483E]" />
                          All matches verified fair &amp; private
                        </span>
                        <span className="font-mono text-[10px] text-[#1A483E] underline">
                          {showProofDetails ? 'Hide details' : 'View certificate'}
                        </span>
                      </button>
                      {showProofDetails && (
                        <div className="mt-2.5 border-t border-dashed border-[#1A483E]/25 pt-2.5 font-mono text-[10px] text-[#50605B]">
                          <p className="font-bold text-[#0F2E28]">
                            HASH #{event.lastProof.proofHash} · {event.lastProof.algorithm}
                          </p>
                          <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1">
                            <span>Solve: {event.lastProof.solveTimeMs}ms</span>
                            <span>Steps: {event.lastProof.backtrackSteps}</span>
                            <span>
                              Loops: {event.lastProof.cycleCount} ({event.lastProof.cycleLengths.join('+')})
                            </span>
                            <span>Shared vibes: +{event.lastProof.affinityScore}</span>
                            <span>Rules: {event.lastProof.restrictionCount}</span>
                          </div>
                          <Link
                            to="/how-it-works"
                            className="mt-2 inline-block text-[#B1202F] hover:underline"
                          >
                            How verification works →
                          </Link>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right Column: Participants + Restricted Pairs */}
        <div className="space-y-7 lg:col-span-5">
          {/* Participants List */}
          <div className="festive-card rounded-3xl p-6">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-semibold text-[#781D2D]">
                Participants ({participants.length})
              </h2>
              <Link
                to="/wishlist"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#B91C2C] hover:underline"
              >
                <Heart className="h-3.5 w-3.5" />
                My Wishlist
              </Link>
            </div>

            {participants.length === 0 ? (
              <p className="mt-4 text-sm text-[#5F5456]">
                No participants yet. Share join code{' '}
                <strong className="font-mono text-[#781D2D]">{event.joinCode}</strong> to invite
                people!
              </p>
            ) : (
              <ul className="mt-4 divide-y divide-[#EAE2D6]">
                {participants.map((p) => {
                  const isSelf = p.userId === user?.userId;
                  return (
                    <li key={p.userId} className="flex items-center justify-between gap-3 py-3.5">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#781D2D]/10 text-xs font-bold text-[#781D2D]">
                          {getInitials(p.name)}
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="truncate text-sm font-semibold text-[#1F1A1B]">
                              {p.name}
                              {isSelf && (
                                <span className="ml-1 text-xs font-normal text-[#5F5456]">
                                  (you)
                                </span>
                              )}
                            </p>
                            {p.isOrganizer && (
                              <span className="rounded-full bg-[#D6B36A]/22 px-2 py-0.5 text-[10px] font-bold text-[#785915]">
                                Host
                              </span>
                            )}
                            {p.withdrawalRequestedAt && (role.isCreator || isSelf) && (
                              <span className="rounded-full border border-[#C8B48E] bg-[#F5E6BC]/70 px-2 py-0.5 text-[10px] font-bold text-[#5A420D]">
                                Requested to leave
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-[#5F5456]">
                            {p.email && <span className="truncate">{p.email}</span>}
                            <span
                              className={
                                p.hasWishlist ? 'font-medium text-[#245B45]' : 'text-[#5F5456]/75'
                              }
                            >
                              {p.hasWishlist ? 'Wishlist ready' : 'No wishlist yet'}
                            </span>
                          </div>
                          {p.withdrawalRequestedAt && p.withdrawalReason && (role.isCreator || isSelf) && (
                            <p className="mt-1 rounded-lg bg-[#F5E6BC]/40 px-2 py-1 text-[11px] text-[#5A420D]">
                              Note: &ldquo;{p.withdrawalReason}&rdquo;
                            </p>
                          )}
                        </div>
                      </div>

                      {role.isCreator && !isClosed && (
                        <div className="flex shrink-0 items-center gap-1.5">
                          {p.withdrawalRequestedAt && (
                            <button
                              type="button"
                              disabled={dismissingFor === p.userId}
                              onClick={() => handleCancelOrDismissWithdrawal(p.userId)}
                              className="rounded-full border border-[#C8B48E] bg-[#F5E6BC]/40 px-2.5 py-1.5 text-[11px] font-semibold text-[#5A420D] transition hover:bg-[#F5E6BC]/75 disabled:opacity-60"
                            >
                              {dismissingFor === p.userId ? '...' : 'Dismiss'}
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={loadingPreviewFor === p.userId}
                            onClick={() => handlePreviewDropout(p.userId)}
                            title="Remove participant"
                            className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#E8E1D7] px-2.5 py-1.5 text-[11px] font-semibold text-[#5F5456] transition hover:border-[#B91C2C]/40 hover:bg-[#B91C2C]/6 hover:text-[#B91C2C] disabled:opacity-60"
                          >
                            {loadingPreviewFor === p.userId ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <UserMinus className="h-3.5 w-3.5" />
                            )}
                            Remove
                          </button>
                        </div>
                      )}

                      {!role.isCreator && isSelf && role.isParticipant && !isClosed && (
                        p.withdrawalRequestedAt ? (
                          <button
                            type="button"
                            disabled={dismissingFor === p.userId}
                            onClick={() => handleCancelOrDismissWithdrawal()}
                            className="shrink-0 rounded-full border border-[#C8B48E] bg-[#F5E6BC]/50 px-3 py-1.5 text-[11px] font-semibold text-[#5A420D] transition hover:bg-[#F5E6BC] disabled:opacity-60"
                          >
                            {dismissingFor === p.userId ? '...' : 'Cancel Request'}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setWithdrawOpen(true)}
                            className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#E8E1D7] px-2.5 py-1.5 text-[11px] font-semibold text-[#5F5456] transition hover:border-[#B1202F]/40 hover:bg-[#B1202F]/6 hover:text-[#B1202F]"
                          >
                            <UserMinus className="h-3.5 w-3.5" />
                            Request to Leave
                          </button>
                        )
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Restricted Pairs Panel (Organizer only) */}
          {role.isCreator && (
            <div className="festive-card rounded-3xl p-6">
              <div className="flex items-center gap-2">
                <Ban className="h-4 w-4 text-[#B91C2C]" />
                <h2 className="font-display text-xl font-semibold text-[#781D2D]">
                  Restricted Pairs
                </h2>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-[#5F5456]">
                Prevent two people (e.g., partners or siblings) from being matched with each other
                in either direction. Only you can view these rules.
              </p>

              {isOpen && participants.length >= 2 && (
                <form onSubmit={handleAddRestriction} className="mt-4 space-y-2.5">
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      required
                      value={pairA}
                      onChange={(e) => setPairA(e.target.value)}
                      className="rounded-xl border border-[#E8E1D7] bg-[#F8F6F3]/70 px-3 py-2 text-xs focus:border-[#B91C2C] focus:bg-white focus:outline-none"
                    >
                      <option value="">Person A</option>
                      {participants.map((p) => (
                        <option key={p.userId} value={p.userId}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                    <select
                      required
                      value={pairB}
                      onChange={(e) => setPairB(e.target.value)}
                      className="rounded-xl border border-[#E8E1D7] bg-[#F8F6F3]/70 px-3 py-2 text-xs focus:border-[#B91C2C] focus:bg-white focus:outline-none"
                    >
                      <option value="">Person B</option>
                      {participants
                        .filter((p) => p.userId !== pairA)
                        .map((p) => (
                          <option key={p.userId} value={p.userId}>
                            {p.name}
                          </option>
                        ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setPairDirection('MUTUAL')}
                      className={`rounded-lg border px-2 py-1.5 font-mono text-[10px] font-bold transition ${
                        pairDirection === 'MUTUAL'
                          ? 'border-[#0F2E28] bg-[#0F2E28] text-[#E2BE63]'
                          : 'border-[#0F2E28]/15 bg-[#F5EFE2] text-[#50605B]'
                      }`}
                    >
                      Mutual (A ↔ B)
                    </button>
                    <button
                      type="button"
                      onClick={() => setPairDirection('ONE_WAY')}
                      className={`rounded-lg border px-2 py-1.5 font-mono text-[10px] font-bold transition ${
                        pairDirection === 'ONE_WAY'
                          ? 'border-[#B1202F] bg-[#B1202F] text-white'
                          : 'border-[#0F2E28]/15 bg-[#F5EFE2] text-[#50605B]'
                      }`}
                    >
                      One-Way (A → B)
                    </button>
                  </div>
                  <button
                    type="submit"
                    disabled={addingPair || !pairA || !pairB || pairA === pairB}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-full border border-[#0F2E28]/25 bg-[#F5EFE2] px-4 py-2 text-xs font-bold text-[#0F2E28] transition hover:bg-[#E2BE63]/45 disabled:opacity-50"
                  >
                    {addingPair && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    {pairDirection === 'ONE_WAY'
                      ? 'Add One-Way Exclusion'
                      : 'Add Mutual Exclusion'}
                  </button>
                </form>
              )}

              {restrictedPairs.length === 0 ? (
                <p className="mt-4 rounded-2xl border border-dashed border-[#E8E1D7] bg-[#F8F6F3]/60 p-3.5 text-center text-xs text-[#5F5456]">
                  No restricted pairs set — anyone can draw anyone else.
                </p>
              ) : (
                <ul className="mt-4 space-y-2">
                  {restrictedPairs.map((pair) => (
                    <li
                      key={pair.pairId}
                      className="flex items-center justify-between gap-2 rounded-2xl border border-[#EAE2D6] bg-[#F8F6F3]/80 px-3.5 py-2.5 text-xs"
                    >
                      <span className="font-medium text-[#172321]">
                        {pair.userAName}{' '}
                        <span className="mx-1 font-bold text-[#B1202F]">
                          {pair.direction === 'ONE_WAY' ? '→' : '↔'}
                        </span>{' '}
                        {pair.userBName}
                        <span className="ml-2 rounded bg-[#E6F0F4] px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#0F2E28]">
                          {pair.direction === 'ONE_WAY' ? '1-WAY' : 'MUTUAL'}
                        </span>
                      </span>
                      {isOpen && (
                        <button
                          type="button"
                          onClick={() => handleRemoveRestriction(pair.pairId)}
                          aria-label="Remove restriction"
                          className="rounded-full p-1 text-[#5F5456] hover:bg-[#B91C2C]/10 hover:text-[#B91C2C]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              {isMatched && (
                <p className="mt-3 text-[11px] text-[#5F5456]">
                  Restricted pairs are locked after matching and remain enforced during rematching.
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Edit Event Modal */}
      <Modal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title="Edit Event Settings"
        subtitle="Changes are allowed before Secret Santa matching is run."
      >
        <form onSubmit={handleSaveEdit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold">Event Name</label>
            <input
              type="text"
              required
              minLength={3}
              maxLength={90}
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="w-full rounded-xl border border-[#E8E1D7] bg-[#F8F6F3]/60 px-4 py-2.5 text-sm focus:border-[#B91C2C] focus:bg-white focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Description</label>
            <textarea
              rows={3}
              maxLength={600}
              value={editDesc}
              onChange={(e) => setEditDesc(e.target.value)}
              className="w-full rounded-xl border border-[#E8E1D7] bg-[#F8F6F3]/60 px-4 py-2.5 text-sm focus:border-[#B91C2C] focus:bg-white focus:outline-none"
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Budget</label>
              <input
                type="number"
                required
                min={1}
                step="any"
                value={editBudget}
                onChange={(e) => setEditBudget(e.target.value)}
                className="w-full rounded-xl border border-[#E8E1D7] bg-[#F8F6F3]/60 px-3 py-2.5 text-sm focus:border-[#B91C2C] focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Currency</label>
              <select
                value={editCurrency}
                onChange={(e) => setEditCurrency(e.target.value as CurrencyCode)}
                className="w-full rounded-xl border border-[#E8E1D7] bg-[#F8F6F3]/60 px-3 py-2.5 text-sm focus:border-[#B91C2C] focus:bg-white focus:outline-none"
              >
                {CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Exchange Date</label>
              <input
                type="date"
                required
                value={editDate}
                onChange={(e) => setEditDate(e.target.value)}
                className="w-full rounded-xl border border-[#E8E1D7] bg-[#F8F6F3]/60 px-3 py-2.5 text-sm focus:border-[#B91C2C] focus:bg-white focus:outline-none"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setEditOpen(false)}
              className="rounded-full border border-[#E8E1D7] px-5 py-2.5 text-sm font-semibold text-[#5F5456]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingEdit}
              className="inline-flex items-center gap-2 rounded-full bg-[#B91C2C] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#9F1624] disabled:opacity-75"
            >
              {savingEdit && <Loader2 className="h-4 w-4 animate-spin" />}
              Save Settings
            </button>
          </div>
        </form>
      </Modal>

      {/* Dropout / Removal Preview Modal */}
      <Modal
        open={Boolean(dropoutPreview)}
        onClose={() => setDropoutPreview(null)}
        title={`Remove ${dropoutPreview?.name || 'Participant'}?`}
        subtitle="Previewing the safest rematch plan without exposing who has whom."
      >
        {dropoutPreview && (
          <div className="space-y-4">
            <div
              className={`flex items-start gap-3 rounded-2xl border p-4 text-sm ${
                dropoutPreview.strategy === 'impossible'
                  ? 'border-[#B91C2C]/35 bg-[#B91C2C]/8 text-[#781D2D]'
                  : dropoutPreview.strategy === 'full'
                    ? 'border-[#D6B36A] bg-[#EFE2C1]/40 text-[#5D4310]'
                    : 'border-[#245B45]/30 bg-[#245B45]/8 text-[#1A4332]'
              }`}
            >
              {dropoutPreview.strategy === 'impossible' ? (
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
              ) : dropoutPreview.strategy === 'full' ? (
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
              ) : (
                <Lock className="mt-0.5 h-5 w-5 shrink-0" />
              )}
              <div>
                <p className="font-semibold">
                  {dropoutPreview.strategy === 'open_remove' && 'Clean Removal (No Matching Yet)'}
                  {dropoutPreview.strategy === 'partial' && 'Safe Partial Rematch Available'}
                  {dropoutPreview.strategy === 'full' && 'Complete Rematch Required'}
                  {dropoutPreview.strategy === 'impossible' && 'Cannot Remove Safely'}
                </p>
                <p className="mt-1 text-xs leading-relaxed">{dropoutPreview.message}</p>
              </div>
            </div>

            {(dropoutPreview.strategy === 'partial' || dropoutPreview.strategy === 'full') && (
              <div className="grid grid-cols-2 gap-3 text-center">
                <div className="rounded-2xl border border-[#EAE2D6] bg-[#F8F6F3] p-3">
                  <p className="font-display text-2xl font-bold text-[#B91C2C]">
                    {dropoutPreview.affectedCount}
                  </p>
                  <p className="text-[11px] font-medium text-[#5F5456]">Matches updated</p>
                </div>
                <div className="rounded-2xl border border-[#EAE2D6] bg-[#F8F6F3] p-3">
                  <p className="font-display text-2xl font-bold text-[#245B45]">
                    {dropoutPreview.preservedCount}
                  </p>
                  <p className="text-[11px] font-medium text-[#5F5456]">Matches preserved</p>
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setDropoutPreview(null)}
                className="rounded-full border border-[#E8E1D7] px-5 py-2.5 text-sm font-semibold text-[#5F5456]"
              >
                Cancel
              </button>
              {dropoutPreview.canProceed && (
                <button
                  type="button"
                  disabled={removing}
                  onClick={handleConfirmRemoval}
                  className="inline-flex items-center gap-2 rounded-full bg-[#B91C2C] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#9F1624] disabled:opacity-75"
                >
                  {removing && <Loader2 className="h-4 w-4 animate-spin" />}
                  {dropoutPreview.requiresFullRematchConfirmation
                    ? 'Confirm Full Rematch & Remove'
                    : dropoutPreview.strategy === 'partial'
                      ? 'Confirm Partial Rematch'
                      : 'Remove Participant'}
                </button>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Authorized Redraw Confirmation Modal */}
      <Modal
        open={redrawOpen}
        onClose={() => setRedrawOpen(false)}
        title="Confirm Authorized Redraw"
        subtitle="This replaces all current Secret Santa matches for this event."
      >
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-2xl border border-[#D6B36A] bg-[#EFE2C1]/35 p-4 text-xs leading-relaxed text-[#5D4310]">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <p>
              Every participant will receive a brand-new match respecting restricted pairs, and
              everyone&apos;s reveal state and gift status will be reset so they re-reveal their
              updated recipient. Only do this if no gifts have been bought yet!
            </p>
          </div>
          <div className="flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setRedrawOpen(false)}
              className="rounded-full border border-[#E8E1D7] px-5 py-2.5 text-sm font-semibold text-[#5F5456]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={redrawing}
              onClick={handleConfirmRedraw}
              className="inline-flex items-center gap-2 rounded-full bg-[#B91C2C] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#9F1624] disabled:opacity-75"
            >
              {redrawing && <Loader2 className="h-4 w-4 animate-spin" />}
              Redraw All Matches
            </button>
          </div>
        </div>
      </Modal>

      {/* Close Event Confirmation Modal */}
      <Modal
        open={closeOpen}
        onClose={() => setCloseOpen(false)}
        title="Close This Event?"
        subtitle="Closed events become read-only so no further joins, edits, or rematching can happen."
      >
        <div className="flex justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={() => setCloseOpen(false)}
            className="rounded-full border border-[#E8E1D7] px-5 py-2.5 text-sm font-semibold text-[#5F5456]"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={closing}
            onClick={handleCloseEvent}
            className="inline-flex items-center gap-2 rounded-full bg-[#781D2D] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#4E111C] disabled:opacity-75"
          >
            {closing && <Loader2 className="h-4 w-4 animate-spin" />}
            Close Event
          </button>
        </div>
      </Modal>
      {/* Big Reveal Confirmation Modal */}
      <Modal
        open={bigRevealConfirmOpen}
        onClose={() => setBigRevealConfirmOpen(false)}
        title="Launch the Big Reveal Ceremony?"
        subtitle="This closes the event and reveals the complete Secret Santa gift chain to everyone in the group."
      >
        <div className="space-y-4">
          <div className="rounded-xl border border-[#C8B48E] bg-[#F5E6BC]/45 p-4 text-xs leading-relaxed text-[#5B492C]">
            Only click confirm after gifts have been exchanged! Everyone in this party will be able
            to explore the circular gift chain graph and see the holiday superlative awards.
          </div>
          <div className="flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setBigRevealConfirmOpen(false)}
              className="rounded-full border border-[#0F2E28]/20 px-5 py-2.5 text-sm font-semibold text-[#50605B]"
            >
              Not Yet
            </button>
            <button
              type="button"
              disabled={launchingReveal}
              onClick={handleLaunchBigReveal}
              className="inline-flex items-center gap-2 rounded-full bg-[#B1202F] px-6 py-2.5 text-sm font-bold text-white shadow-[2px_3px_0_#0F2E28]"
            >
              {launchingReveal && <Loader2 className="h-4 w-4 animate-spin" />}
              Close &amp; Reveal All
            </button>
          </div>
        </div>
      </Modal>

      {/* Participant Request to Leave Modal */}
      <Modal
        open={withdrawOpen}
        onClose={() => setWithdrawOpen(false)}
        title="Request to Leave This Exchange?"
        subtitle="We’ll let the organizer know so they can safely update the draw."
      >
        <form onSubmit={handleSubmitWithdrawalRequest} className="space-y-4">
          <p className="text-xs leading-relaxed text-[#50605B]">
            Nothing changes right away — the organizer will approve and remove you cleanly (keeping
            everyone else’s gifts undisturbed whenever possible). You can cancel this request anytime
            before they confirm.
          </p>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#0F2E28]">
              Optional note for the organizer
            </label>
            <textarea
              rows={2}
              maxLength={200}
              value={withdrawReason}
              onChange={(e) => setWithdrawReason(e.target.value)}
              placeholder="e.g., Traveling that week and won't be able to make it"
              className="w-full rounded-xl border border-[#0F2E28]/20 bg-[#F5EFE2]/60 px-3.5 py-2.5 text-sm focus:border-[#B1202F] focus:bg-white focus:outline-none"
            />
          </div>
          <div className="flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setWithdrawOpen(false)}
              className="rounded-full border border-[#0F2E28]/20 px-5 py-2 text-sm font-semibold text-[#50605B]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submittingWithdraw}
              className="inline-flex items-center gap-2 rounded-full bg-[#B1202F] px-6 py-2 text-sm font-bold text-white shadow-[2px_3px_0_#0F2E28] disabled:opacity-70"
            >
              {submittingWithdraw && <Loader2 className="h-4 w-4 animate-spin" />}
              Send Request
            </button>
          </div>
        </form>
      </Modal>

      {/* Big Reveal Chain Graph Ceremony Modal */}
      <BigRevealModal
        open={bigRevealOpen}
        onClose={() => setBigRevealOpen(false)}
        data={bigRevealData}
        eventName={event.name}
      />
    </div>
  );
}
