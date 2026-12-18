import React, { useState } from 'react';
import { normalizeApiError } from '../api/eventsApi';
import type {
  EventUserIdentity,
  LeaveEventResponse,
  SecretSantaEvent,
  UpdateEventPayload,
} from '../types/event';
import {
  EVENT_STATUS_META,
  formatCurrency,
  formatExchangeDate,
  getDaysUntilExchange,
} from '../utils/eventUtils';
import { InviteShareCard } from './InviteShareCard';
import { OrganizerSettingsPanel } from './OrganizerSettingsPanel';
import { ParticipantsList } from './ParticipantsList';
import { StatusBadge } from './StatusBadge';

export interface EventDetailsPageProps {
  event: SecretSantaEvent | null;
  currentUser: EventUserIdentity;
  isLoading: boolean;
  isMutating: boolean;
  error: string | null;
  onBack: () => void;
  onRefresh: () => Promise<void> | void;
  onUpdateEvent: (payload: UpdateEventPayload) => Promise<SecretSantaEvent>;
  onLeaveEvent: () => Promise<LeaveEventResponse>;
  onLeftEvent: () => void;
}

export const EventDetailsPage: React.FC<EventDetailsPageProps> = ({
  event,
  currentUser,
  isLoading,
  isMutating,
  error,
  onBack,
  onRefresh,
  onUpdateEvent,
  onLeaveEvent,
  onLeftEvent,
}) => {
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  if (isLoading) {
    return (
      <section className="santa-surface min-h-screen px-4 py-8 sm:px-6 lg:px-10">
        <div className="mx-auto max-w-5xl space-y-6">
          <div className="santa-card h-48 animate-pulse rounded-3xl p-6" />
          <div className="santa-card h-72 animate-pulse rounded-3xl p-6" />
        </div>
      </section>
    );
  }

  if (error || !event) {
    return (
      <section className="santa-surface min-h-screen px-4 py-8 sm:px-6 lg:px-10">
        <div className="mx-auto max-w-3xl">
          <button
            type="button"
            onClick={onBack}
            className="mb-4 rounded-xl border border-amber-300/30 px-3.5 py-2 text-xs font-semibold text-amber-100 hover:bg-emerald-900/70"
          >
            ← Back to Dashboard
          </button>
          <div
            role="alert"
            className="santa-card rounded-3xl border border-red-400/45 p-8 text-center"
          >
            <h2 className="text-xl font-bold text-rose-100">Unable to load event</h2>
            <p className="mt-2 text-sm text-rose-100/80">
              {error || 'Event could not be found or you do not have access.'}
            </p>
            <button
              type="button"
              onClick={() => void onRefresh()}
              className="santa-gold-btn mt-5 rounded-xl px-4 py-2 text-xs font-bold"
            >
              Try Again
            </button>
          </div>
        </div>
      </section>
    );
  }

  const isOrganizer = event.organizerId === currentUser.userId;
  const canLeave =
    !isOrganizer && (event.status === 'OPEN' || event.status === 'READY');
  const daysLeft = getDaysUntilExchange(event.exchangeDate);
  const statusMeta = EVENT_STATUS_META[event.status];

  const handleLeaveConfirmed = async () => {
    setActionError(null);
    try {
      await onLeaveEvent();
      setConfirmLeave(false);
      onLeftEvent();
    } catch (err) {
      setActionError(normalizeApiError(err).message);
    }
  };

  return (
    <section className="santa-surface min-h-screen px-4 py-8 sm:px-6 lg:px-10">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="rounded-xl border border-amber-300/30 bg-emerald-950/50 px-3.5 py-2 text-xs font-semibold text-amber-100 hover:bg-emerald-900/70"
          >
            ← Back to Dashboard
          </button>

          {canLeave && !confirmLeave && (
            <button
              type="button"
              onClick={() => setConfirmLeave(true)}
              disabled={isMutating}
              className="santa-crimson-btn rounded-xl px-4 py-2 text-xs font-semibold"
            >
              Leave Event
            </button>
          )}
        </div>

        {confirmLeave && (
          <div
            role="alertdialog"
            aria-label="Confirm leaving event"
            className="santa-card rounded-2xl border border-red-400/50 bg-red-950/50 p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-rose-100">
                Are you sure you want to leave <strong>{event.name}</strong>? You can rejoin with the invite code while the event stays OPEN.
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmLeave(false)}
                  disabled={isMutating}
                  className="rounded-lg border border-amber-200/30 px-3 py-1.5 text-xs font-medium text-amber-100"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => void handleLeaveConfirmed()}
                  disabled={isMutating}
                  className="santa-crimson-btn rounded-lg px-3.5 py-1.5 text-xs font-semibold"
                >
                  {isMutating ? 'Leaving...' : 'Confirm Leave'}
                </button>
              </div>
            </div>
          </div>
        )}

        {actionError && (
          <div
            role="alert"
            className="rounded-2xl border border-red-400/50 bg-red-950/70 px-4 py-3 text-sm text-rose-100"
          >
            {actionError}
          </div>
        )}

        <header className="santa-card rounded-3xl p-6 sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-2">
              <StatusBadge status={event.status} showDescription />
              <h1 className="text-2xl font-extrabold text-amber-50 sm:text-3xl">
                {event.name}
              </h1>
              <p className="max-w-2xl text-sm text-emerald-100/80">
                {event.description || 'No event notes added yet.'}
              </p>
            </div>
            <div className="rounded-2xl border border-amber-400/25 bg-emerald-950/70 px-4 py-3 text-right">
              <p className="text-[11px] uppercase tracking-wider text-emerald-200/70">
                Status Note
              </p>
              <p className="mt-1 text-xs font-medium text-amber-200">{statusMeta.description}</p>
            </div>
          </div>

          <dl className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-amber-400/20 bg-emerald-950/55 p-4">
              <dt className="text-xs text-emerald-200/70">Gift Budget</dt>
              <dd className="mt-1 text-xl font-bold text-amber-300">
                {formatCurrency(event.budget)}
              </dd>
            </div>
            <div className="rounded-2xl border border-amber-400/20 bg-emerald-950/55 p-4">
              <dt className="text-xs text-emerald-200/70">Exchange Date</dt>
              <dd className="mt-1 text-xl font-bold text-amber-50">
                {formatExchangeDate(event.exchangeDate)}
              </dd>
              <dd className="text-xs text-amber-200/80">
                {daysLeft > 0
                  ? `${daysLeft} day${daysLeft === 1 ? '' : 's'} remaining`
                  : daysLeft === 0
                    ? 'Exchange day!'
                    : 'Scheduled date passed'}
              </dd>
            </div>
            <div className="rounded-2xl border border-amber-400/20 bg-emerald-950/55 p-4">
              <dt className="text-xs text-emerald-200/70">Roster Capacity</dt>
              <dd className="mt-1 text-xl font-bold text-amber-50">
                {event.participantCount} / {event.maxParticipants}
              </dd>
              <dd className="text-xs text-emerald-200/70">
                {Math.max(0, event.maxParticipants - event.participantCount)} spots open
              </dd>
            </div>
          </dl>
        </header>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <InviteShareCard
            eventId={event.eventId}
            inviteCode={event.inviteCode}
            status={event.status}
          />
          <ParticipantsList
            participants={event.participants ?? []}
            currentUserId={currentUser.userId}
            maxParticipants={event.maxParticipants}
          />
        </div>

        {isOrganizer && (
          <OrganizerSettingsPanel
            event={event}
            isMutating={isMutating}
            onUpdateEvent={onUpdateEvent}
          />
        )}
      </div>
    </section>
  );
};
