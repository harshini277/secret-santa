import React, { useState } from 'react';
import { buildInviteLink } from '../api/eventsApi';
import type { EventStatus } from '../types/event';

export interface InviteShareCardProps {
  eventId: string;
  inviteCode: string;
  status: EventStatus;
}

export const InviteShareCard: React.FC<InviteShareCardProps> = ({
  eventId,
  inviteCode,
  status,
}) => {
  const [copiedField, setCopiedField] = useState<'code' | 'link' | null>(null);
  const inviteLink = buildInviteLink(eventId, inviteCode);

  const copyText = async (text: string, field: 'code' | 'link') => {
    try {
      await navigator.clipboard?.writeText(text);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 1800);
    } catch {
      setCopiedField(null);
    }
  };

  return (
    <div className="santa-card rounded-2xl p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-bold text-amber-50">Invite Friends</h3>
          <p className="mt-0.5 text-xs text-emerald-100/75">
            {status === 'OPEN'
              ? 'Share this joining code or invitation link with friends.'
              : `Invites are currently paused while event status is ${status}.`}
          </p>
        </div>
      </div>

      <div className="mt-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-400/25 bg-emerald-950/75 px-4 py-3">
          <div>
            <p className="text-[11px] uppercase tracking-wider text-emerald-200/70">
              Joining Code
            </p>
            <p
              className="mt-0.5 font-mono text-base font-bold tracking-wider text-amber-300"
              data-testid="event-invite-code"
            >
              {inviteCode}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void copyText(inviteCode, 'code')}
            className="rounded-lg border border-amber-300/35 px-3 py-1.5 text-xs font-semibold text-amber-100 hover:bg-emerald-900/70"
          >
            {copiedField === 'code' ? 'Code Copied!' : 'Copy Code'}
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-400/20 bg-emerald-950/55 px-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] uppercase tracking-wider text-emerald-200/70">
              Invitation Link
            </p>
            <p
              className="mt-0.5 truncate text-xs text-amber-100/90"
              title={inviteLink}
              data-testid="event-invite-link"
            >
              {inviteLink}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void copyText(inviteLink, 'link')}
            className="santa-gold-btn rounded-lg px-3 py-1.5 text-xs font-semibold"
          >
            {copiedField === 'link' ? 'Link Copied!' : 'Copy Link'}
          </button>
        </div>
      </div>
    </div>
  );
};
