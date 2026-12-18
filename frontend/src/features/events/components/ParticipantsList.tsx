import React from 'react';
import type { EventParticipant } from '../types/event';

export interface ParticipantsListProps {
  participants: EventParticipant[];
  currentUserId: string;
  maxParticipants: number;
}

export const ParticipantsList: React.FC<ParticipantsListProps> = ({
  participants,
  currentUserId,
  maxParticipants,
}) => {
  return (
    <div className="santa-card rounded-2xl p-5">
      <div className="flex items-center justify-between border-b border-amber-400/15 pb-3">
        <div>
          <h3 className="text-base font-bold text-amber-50">Participants</h3>
          <p className="text-xs text-emerald-100/70">
            {participants.length} of {maxParticipants} spots filled
          </p>
        </div>
        <span className="rounded-full border border-amber-400/30 bg-emerald-950/70 px-3 py-1 text-xs font-semibold text-amber-200">
          {participants.length} / {maxParticipants}
        </span>
      </div>

      {participants.length === 0 ? (
        <p className="py-6 text-center text-sm text-emerald-100/70">No participants yet.</p>
      ) : (
        <ul className="mt-4 divide-y divide-amber-400/10" data-testid="participants-list">
          {participants.map((participant) => {
            const isSelf = participant.userId === currentUserId;
            const isOrganizer = participant.role === 'ORGANIZER';
            const initial = (participant.displayName || participant.email || 'S')
              .charAt(0)
              .toUpperCase();

            return (
              <li
                key={participant.userId}
                className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`flex h-9 w-9 items-center justify-center rounded-full text-sm font-bold ${
                      isOrganizer
                        ? 'bg-amber-400 text-emerald-950'
                        : 'bg-emerald-800/80 text-amber-100 border border-amber-400/30'
                    }`}
                    aria-hidden="true"
                  >
                    {initial}
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-amber-50">
                        {participant.displayName || 'Participant'}
                      </span>
                      {isSelf && (
                        <span className="rounded-md bg-emerald-800/75 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-100">
                          You
                        </span>
                      )}
                      {isOrganizer && (
                        <span className="rounded-md border border-amber-300/40 bg-amber-400/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-200">
                          Organizer
                        </span>
                      )}
                    </div>
                    {participant.email && (
                      <p className="text-xs text-emerald-200/65">{participant.email}</p>
                    )}
                  </div>
                </div>

                <span className="text-xs text-emerald-200/60">
                  Joined {new Date(participant.joinedAt).toLocaleDateString()}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};
