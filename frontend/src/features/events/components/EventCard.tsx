import React, { useState } from 'react';
import { buildInviteLink } from '../api/eventsApi';
import type { SecretSantaEvent } from '../types/event';
import {
  formatCurrency,
  formatExchangeDate,
  getDaysUntilExchange,
} from '../utils/eventUtils';
import { StatusBadge } from './StatusBadge';

export interface EventCardProps {
  event: SecretSantaEvent;
  currentUserId: string;
  onSelectEvent: (eventId: string) => void;
}

export const EventCard: React.FC<EventCardProps> = ({
  event,
  currentUserId,
  onSelectEvent,
}) => {
  const [copied, setCopied] = useState(false);
  const isOrganizer = event.organizerId === currentUserId;
  const capacityPct = Math.min(
    100,
    Math.round((event.participantCount / Math.max(1, event.maxParticipants)) * 100)
  );
  const daysUntil = getDaysUntilExchange(event.exchangeDate);

  const handleCopyInvite = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const link = buildInviteLink(event.eventId, event.inviteCode);
    try {
      await navigator.clipboard?.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <article
      className="santa-card santa-animate-in flex flex-col justify-between rounded-2xl p-5"
      data-testid={`event-card-${event.eventId}`}
    >
      <div>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <StatusBadge status={event.status} />
          {isOrganizer && (
            <span className="rounded-full border border-amber-300/40 bg-amber-400/15 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-amber-200">
              Organizer
            </span>
          )}
        </div>

        <h3 className="mt-3 text-lg font-bold text-amber-50">{event.name}</h3>
        <p className="mt-1 line-clamp-2 min-h-[2.5rem] text-sm text-emerald-100/80">
          {event.description || 'No description provided yet.'}
        </p>

        <dl className="mt-4 grid grid-cols-2 gap-3 rounded-xl border border-amber-400/15 bg-emerald-950/55 p-3 text-xs">
          <div>
            <dt className="text-emerald-200/70">Gift Budget</dt>
            <dd className="mt-0.5 text-sm font-semibold text-amber-200">
              {formatCurrency(event.budget)}
            </dd>
          </div>
          <div>
            <dt className="text-emerald-200/70">Exchange Date</dt>
            <dd className="mt-0.5 text-sm font-semibold text-amber-50">
              {formatExchangeDate(event.exchangeDate)}
            </dd>
            <dd className="text-[11px] text-amber-300/80">
              {daysUntil > 0
                ? `${daysUntil} day${daysUntil === 1 ? '' : 's'} left`
                : daysUntil === 0
                  ? 'Today!'
                  : 'Past date'}
            </dd>
          </div>
        </dl>

        <div className="mt-4">
          <div className="flex items-center justify-between text-xs text-emerald-100/85">
            <span>Participants</span>
            <span className="font-semibold text-amber-200">
              {event.participantCount} / {event.maxParticipants}
            </span>
          </div>
          <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-emerald-950">
            <div
              className="h-full rounded-full bg-gradient-to-r from-amber-500 to-amber-300 transition-all duration-300"
              style={{ width: `${capacityPct}%` }}
            />
          </div>
        </div>
      </div>

      <div className="mt-5 flex items-center gap-2 border-t border-amber-400/15 pt-4">
        <button
          type="button"
          onClick={() => onSelectEvent(event.eventId)}
          className="santa-gold-btn flex-1 rounded-xl px-3.5 py-2 text-xs font-semibold"
        >
          Manage & View Details
        </button>
        {event.status === 'OPEN' && (
          <button
            type="button"
            onClick={handleCopyInvite}
            className="rounded-xl border border-amber-300/35 px-3 py-2 text-xs font-medium text-amber-100 hover:bg-emerald-900/70"
            title={`Copy invite link (${event.inviteCode})`}
          >
            {copied ? 'Copied!' : 'Copy Invite'}
          </button>
        )}
      </div>
    </article>
  );
};
