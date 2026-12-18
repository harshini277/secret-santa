import React, { useMemo, useState } from 'react';
import { createWishlistApiClient, type WishlistApiClient } from '../api';
import { useWithdraw } from '../hooks/useWithdraw';
import type { EventStatus, WishlistApiConfig, WithdrawResponse } from '../types';
import { WISHLIST_LIMITS, validateWithdrawReason } from '../validation';

export interface WithdrawConfirmationProps {
  eventId: string;
  eventName?: string;
  eventStatus: EventStatus;
  apiConfig?: WishlistApiConfig;
  apiClient?: WishlistApiClient;
  onCancel?: () => void;
  onWithdrawn?: (response: WithdrawResponse) => void;
}

const STRATEGY_SUMMARY: Record<WithdrawResponse['strategy'], string> = {
  PRE_DRAW: 'You were removed before the Secret Santa draw took place.',
  PARTIAL_SPLICE:
    'Your assignment was smoothly reassigned while preserving unaffected matches.',
  PARTIAL_SWAP:
    'A minimal reassignment was completed while keeping unaffected matches intact.',
  FULL_REDRAW:
    'A fresh valid draw was generated for the remaining active participants.',
  EVENT_RESET:
    'Fewer than the minimum number of participants remain, so the draw was paused.',
};

export const WithdrawConfirmation: React.FC<WithdrawConfirmationProps> = ({
  eventId,
  eventName = 'this Secret Santa event',
  eventStatus,
  apiConfig,
  apiClient,
  onCancel,
  onWithdrawn,
}) => {
  const client = useMemo(() => {
    if (apiClient) return apiClient;
    if (!apiConfig) {
      throw new Error('WithdrawConfirmation requires either apiClient or apiConfig.');
    }
    return createWishlistApiClient(apiConfig);
  }, [apiClient, apiConfig]);

  const { submitting, error, result, withdraw } = useWithdraw(eventId, client);
  const [reason, setReason] = useState('');
  const [acknowledged, setAcknowledged] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  const isBlocked = eventStatus === 'COMPLETED' || eventStatus === 'MATCHING';

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isBlocked || submitting || !acknowledged) return;

    const reasonError = validateWithdrawReason(reason);
    if (reasonError) {
      setValidationError(reasonError);
      return;
    }
    setValidationError(null);

    try {
      const response = await withdraw(reason);
      onWithdrawn?.(response);
    } catch {
      // Error surfaced via hook state.
    }
  };

  if (result) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-[#C89B3C]/40 bg-[#FAF6EC] p-8 shadow-md">
        <p className="text-xs font-semibold uppercase tracking-widest text-[#143627]/70">
          Withdrawal Confirmed
        </p>
        <h1 className="mt-2 font-serif text-2xl font-bold text-[#143627]">
          You Have Left {eventName}
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-[#143627]/80">
          {STRATEGY_SUMMARY[result.strategy]}
        </p>
        <dl className="mt-5 grid grid-cols-2 gap-3 rounded-xl bg-white p-4 text-xs">
          <div>
            <dt className="text-[#143627]/60">Your Status</dt>
            <dd className="mt-0.5 font-semibold text-[#8E2E2B]">
              {result.participantStatus}
            </dd>
          </div>
          <div>
            <dt className="text-[#143627]/60">Event Status</dt>
            <dd className="mt-0.5 font-semibold text-[#143627]">
              {result.eventStatus}
            </dd>
          </div>
        </dl>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="mt-6 w-full rounded-xl bg-[#143627] px-5 py-2.5 text-sm font-semibold text-[#FAF6EC] transition hover:bg-[#1D4A35]"
          >
            Back to Events
          </button>
        )}
      </div>
    );
  }

  return (
    <form
      onSubmit={handleConfirm}
      className="mx-auto max-w-xl space-y-6 rounded-2xl border border-[#8E2E2B]/30 bg-[#FAF6EC] p-6 shadow-md sm:p-8"
      noValidate
    >
      <div className="border-b border-[#143627]/10 pb-4">
        <p className="text-xs font-semibold uppercase tracking-widest text-[#8E2E2B]">
          Confirm Withdrawal
        </p>
        <h1 className="mt-1 font-serif text-2xl font-bold text-[#143627]">
          Withdraw from {eventName}?
        </h1>
      </div>

      {isBlocked ? (
        <div
          role="alert"
          className="rounded-xl border border-[#8E2E2B]/30 bg-[#8E2E2B]/10 p-4 text-sm text-[#8E2E2B]"
        >
          {eventStatus === 'COMPLETED'
            ? 'This event is already completed, so withdrawals are no longer allowed.'
            : 'Matching is currently in progress. Please wait a moment and try again.'}
        </div>
      ) : (
        <>
          <div className="space-y-2 rounded-xl border border-[#C89B3C]/40 bg-white p-4 text-sm text-[#143627]/85">
            <p className="font-semibold text-[#143627]">What happens next:</p>
            <ul className="list-disc space-y-1 pl-5">
              <li>Your participant status will be changed to withdrawn.</li>
              {eventStatus === 'MATCHED' ? (
                <>
                  <li>
                    Unaffected Secret Santa matches are preserved whenever a
                    valid reassignment exists; otherwise, a fresh valid draw is
                    created.
                  </li>
                  <li>
                    Only affected participants will receive an assignment update
                    notification—never your identity or wishlist.
                  </li>
                </>
              ) : (
                <li>
                  Because the draw has not happened yet, no assignments will be
                  affected.
                </li>
              )}
              <li>You will no longer be able to view or edit wishlists here.</li>
            </ul>
          </div>

          <div className="space-y-2">
            <div className="flex items-baseline justify-between">
              <label
                htmlFor="withdraw-reason"
                className="text-sm font-semibold text-[#143627]"
              >
                Optional Reason
              </label>
              <span className="text-xs text-[#143627]/60">
                {reason.length}/{WISHLIST_LIMITS.maxWithdrawReasonLength}
              </span>
            </div>
            <textarea
              id="withdraw-reason"
              rows={3}
              value={reason}
              disabled={submitting}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Let the organizer know why you need to step out (optional)..."
              className="w-full rounded-xl border border-[#143627]/20 bg-white px-4 py-2.5 text-sm text-[#143627] placeholder:text-[#143627]/40 focus:border-[#C89B3C] focus:outline-none focus:ring-2 focus:ring-[#C89B3C]/30"
            />
            {validationError && (
              <p role="alert" className="text-xs font-medium text-[#8E2E2B]">
                {validationError}
              </p>
            )}
          </div>

          <label className="flex cursor-pointer items-start gap-3 text-sm text-[#143627]">
            <input
              type="checkbox"
              checked={acknowledged}
              disabled={submitting}
              onChange={(e) => setAcknowledged(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-[#143627]/30 accent-[#8E2E2B]"
            />
            <span>
              I understand this action removes me from {eventName} and cannot be
              undone automatically.
            </span>
          </label>
        </>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-[#8E2E2B]/30 bg-[#8E2E2B]/10 px-4 py-3 text-sm text-[#8E2E2B]"
        >
          {error}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
        {onCancel && (
          <button
            type="button"
            disabled={submitting}
            onClick={onCancel}
            className="rounded-xl border border-[#143627]/25 px-5 py-2.5 text-sm font-medium text-[#143627] transition hover:bg-[#143627]/5"
          >
            Keep My Spot
          </button>
        )}
        {!isBlocked && (
          <button
            type="submit"
            disabled={submitting || !acknowledged}
            className="rounded-xl bg-[#8E2E2B] px-6 py-2.5 text-sm font-semibold text-[#FAF6EC] shadow-sm transition hover:bg-[#A63A37] focus:outline-none focus:ring-2 focus:ring-[#C89B3C]/60 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? 'Withdrawing...' : 'Confirm Withdrawal'}
          </button>
        )}
      </div>
    </form>
  );
};
