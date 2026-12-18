import React, { useMemo, useState } from 'react';
import type {
  CreateEventPayload,
  EventStatus,
  EventUserIdentity,
  SecretSantaEvent,
} from '../types/event';
import { CreateEventModal } from './CreateEventModal';
import { EventCard } from './EventCard';

export interface EventsDashboardProps {
  events: SecretSantaEvent[];
  currentUser: EventUserIdentity;
  isLoading: boolean;
  error: string | null;
  onRefresh: () => Promise<void> | void;
  onCreateEvent: (payload: CreateEventPayload) => Promise<SecretSantaEvent>;
  onSelectEvent: (eventId: string) => void;
  onOpenJoinPage: () => void;
}

const STATUS_FILTERS: Array<'ALL' | EventStatus> = ['ALL', 'OPEN', 'READY', 'DRAWN', 'COMPLETED'];

export const EventsDashboard: React.FC<EventsDashboardProps> = ({
  events,
  currentUser,
  isLoading,
  error,
  onRefresh,
  onCreateEvent,
  onSelectEvent,
  onOpenJoinPage,
}) => {
  const [statusFilter, setStatusFilter] = useState<'ALL' | EventStatus>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [isCreateOpen, setIsCreateOpen] = useState(false);

  const filteredEvents = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return events.filter((event) => {
      if (statusFilter !== 'ALL' && event.status !== statusFilter) {
        return false;
      }
      if (!query) {
        return true;
      }
      return (
        event.name.toLowerCase().includes(query) ||
        event.description.toLowerCase().includes(query) ||
        event.inviteCode.toLowerCase().includes(query)
      );
    });
  }, [events, statusFilter, searchQuery]);

  const stats = useMemo(() => {
    return {
      total: events.length,
      open: events.filter((e) => e.status === 'OPEN').length,
      readyOrDrawn: events.filter((e) => e.status === 'READY' || e.status === 'DRAWN').length,
      organizing: events.filter((e) => e.organizerId === currentUser.userId).length,
    };
  }, [events, currentUser.userId]);

  return (
    <section className="santa-surface min-h-screen px-4 py-8 sm:px-6 lg:px-10">
      <div className="mx-auto max-w-6xl space-y-8">
        <header className="santa-card rounded-3xl p-6 sm:p-8">
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full border border-amber-400/35 bg-red-900/40 px-3 py-1 text-xs font-semibold uppercase tracking-widest text-amber-200">
                Secret Santa Sorted
              </span>
              <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-amber-50 sm:text-4xl">
                Holiday Gift Exchanges
              </h1>
              <p className="mt-2 max-w-2xl text-sm text-emerald-100/80">
                Welcome back,{' '}
                <span className="font-semibold text-amber-200">
                  {currentUser.displayName || currentUser.email || 'Santa Organizer'}
                </span>
                . Launch a new exchange, share invite codes, and track participant rosters.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onOpenJoinPage}
                className="rounded-xl border border-amber-300/40 bg-emerald-950/60 px-4 py-2.5 text-sm font-semibold text-amber-100 transition hover:bg-emerald-900/80"
              >
                Join with Invite Code
              </button>
              <button
                type="button"
                onClick={() => setIsCreateOpen(true)}
                className="santa-gold-btn rounded-xl px-5 py-2.5 text-sm font-bold shadow-lg"
              >
                + Create Event
              </button>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-2xl border border-amber-400/20 bg-emerald-950/50 p-4">
              <p className="text-xs text-emerald-200/70">My Exchanges</p>
              <p className="mt-1 text-2xl font-bold text-amber-50">{stats.total}</p>
            </div>
            <div className="rounded-2xl border border-amber-400/20 bg-emerald-950/50 p-4">
              <p className="text-xs text-emerald-200/70">Open for Invites</p>
              <p className="mt-1 text-2xl font-bold text-emerald-300">{stats.open}</p>
            </div>
            <div className="rounded-2xl border border-amber-400/20 bg-emerald-950/50 p-4">
              <p className="text-xs text-emerald-200/70">Ready / Drawn</p>
              <p className="mt-1 text-2xl font-bold text-amber-300">{stats.readyOrDrawn}</p>
            </div>
            <div className="rounded-2xl border border-amber-400/20 bg-emerald-950/50 p-4">
              <p className="text-xs text-emerald-200/70">Organizing</p>
              <p className="mt-1 text-2xl font-bold text-rose-200">{stats.organizing}</p>
            </div>
          </div>
        </header>

        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filter events by status">
            {STATUS_FILTERS.map((status) => {
              const active = statusFilter === status;
              return (
                <button
                  key={status}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setStatusFilter(status)}
                  className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                    active
                      ? 'bg-amber-400 text-emerald-950 shadow'
                      : 'border border-amber-400/25 bg-emerald-950/50 text-amber-100 hover:border-amber-300/60'
                  }`}
                >
                  {status}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search events or invite code..."
              aria-label="Search events"
              className="w-full rounded-xl border border-amber-400/25 bg-emerald-950/70 px-3.5 py-2 text-sm text-amber-50 placeholder-emerald-200/45 focus:border-amber-300 focus:outline-none sm:w-64"
            />
            <button
              type="button"
              onClick={() => void onRefresh()}
              className="rounded-xl border border-amber-400/25 bg-emerald-950/60 px-3 py-2 text-xs font-medium text-amber-100 hover:bg-emerald-900/70"
            >
              Refresh
            </button>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-400/45 bg-red-950/70 px-5 py-4 text-sm text-rose-100"
          >
            <span>{error}</span>
            <button
              type="button"
              onClick={() => void onRefresh()}
              className="rounded-lg border border-rose-200/40 px-3 py-1 text-xs font-semibold hover:bg-red-900/60"
            >
              Retry
            </button>
          </div>
        )}

        {isLoading ? (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((item) => (
              <div
                key={item}
                className="santa-card h-72 animate-pulse rounded-2xl bg-emerald-950/50 p-5"
              />
            ))}
          </div>
        ) : filteredEvents.length === 0 ? (
          <div className="santa-card rounded-3xl px-6 py-14 text-center">
            <p className="text-lg font-bold text-amber-100">
              {events.length === 0
                ? 'No Secret Santa events yet'
                : 'No events match your current filter'}
            </p>
            <p className="mx-auto mt-2 max-w-md text-sm text-emerald-100/75">
              {events.length === 0
                ? 'Create your first holiday exchange or paste an invite code from a friend to join theirs.'
                : 'Try switching the status tab or clearing your search query.'}
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => setIsCreateOpen(true)}
                className="santa-gold-btn rounded-xl px-5 py-2.5 text-sm font-bold"
              >
                Create an Event
              </button>
              <button
                type="button"
                onClick={onOpenJoinPage}
                className="rounded-xl border border-amber-300/35 px-4 py-2.5 text-sm font-semibold text-amber-100 hover:bg-emerald-900/60"
              >
                Join an Event
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {filteredEvents.map((event) => (
              <EventCard
                key={event.eventId}
                event={event}
                currentUserId={currentUser.userId}
                onSelectEvent={onSelectEvent}
              />
            ))}
          </div>
        )}
      </div>

      <CreateEventModal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        onCreate={onCreateEvent}
        onCreated={(created) => onSelectEvent(created.eventId)}
      />
    </section>
  );
};
