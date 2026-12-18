import React, { useEffect, useState } from 'react';
import { normalizeApiError, parseInviteInput } from '../api/eventsApi';
import type { JoinEventPayload, SecretSantaEvent } from '../types/event';

export interface JoinEventPageProps {
  initialEventId?: string;
  initialInviteCode?: string;
  onJoin: (eventId: string | null, payload: JoinEventPayload) => Promise<SecretSantaEvent>;
  onJoined: (event: SecretSantaEvent) => void;
  onBack: () => void;
}

export const JoinEventPage: React.FC<JoinEventPageProps> = ({
  initialEventId = '',
  initialInviteCode = '',
  onJoin,
  onJoined,
  onBack,
}) => {
  const [eventId, setEventId] = useState(initialEventId);
  const [inviteCode, setInviteCode] = useState(initialInviteCode);
  const [inviteLinkInput, setInviteLinkInput] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialEventId) {
      setEventId(initialEventId);
    }
    if (initialInviteCode) {
      setInviteCode(initialInviteCode.toUpperCase());
    }
  }, [initialEventId, initialInviteCode]);

  const handlePasteLinkChange = (value: string) => {
    setInviteLinkInput(value);
    const parsed = parseInviteInput(value);
    if (parsed.eventId) {
      setEventId(parsed.eventId);
    }
    if (parsed.inviteCode) {
      setInviteCode(parsed.inviteCode);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedCode = inviteCode.trim().toUpperCase();
    if (!cleanedCode) {
      setError('Please enter an invitation code.');
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      const joined = await onJoin(eventId.trim() || null, { inviteCode: cleanedCode });
      onJoined(joined);
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section className="santa-surface min-h-screen px-4 py-10 sm:px-6">
      <div className="mx-auto max-w-lg space-y-6">
        <button
          type="button"
          onClick={onBack}
          className="rounded-xl border border-amber-300/30 bg-emerald-950/50 px-3.5 py-2 text-xs font-semibold text-amber-100 hover:bg-emerald-900/70"
        >
          ← Back to Dashboard
        </button>

        <div className="santa-card santa-animate-in rounded-3xl p-6 sm:p-8">
          <span className="inline-block rounded-full border border-amber-400/35 bg-red-900/40 px-3 py-1 text-[11px] font-semibold uppercase tracking-widest text-amber-200">
            Secret Santa Invitation
          </span>
          <h1 className="mt-3 text-2xl font-extrabold text-amber-50">
            Join a Gift Exchange
          </h1>
          <p className="mt-1.5 text-sm text-emerald-100/80">
            Paste an invitation link or enter the joining code shared by your organizer.
          </p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
            {error && (
              <div
                role="alert"
                className="rounded-xl border border-red-400/50 bg-red-950/70 px-4 py-3 text-sm text-rose-100"
              >
                {error}
              </div>
            )}

            <div>
              <label htmlFor="invite-link-paste" className="block text-sm font-medium text-amber-100">
                Paste Invitation Link (optional)
              </label>
              <input
                id="invite-link-paste"
                type="text"
                value={inviteLinkInput}
                onChange={(e) => handlePasteLinkChange(e.target.value)}
                placeholder="https://.../events/join?eventId=evt_...&code=SANTA-..."
                className="mt-1.5 w-full rounded-xl border border-amber-400/30 bg-emerald-950/70 px-3.5 py-2.5 text-sm text-amber-50 placeholder-emerald-300/45 focus:border-amber-300 focus:outline-none"
                disabled={isSubmitting}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="join-invite-code" className="block text-sm font-medium text-amber-100">
                  Joining Code
                </label>
                <input
                  id="join-invite-code"
                  type="text"
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                  placeholder="SANTA-XXXX-XXXX"
                  className="mt-1.5 w-full rounded-xl border border-amber-400/30 bg-emerald-950/70 px-3.5 py-2.5 font-mono text-sm uppercase text-amber-200 placeholder-emerald-300/45 focus:border-amber-300 focus:outline-none"
                  disabled={isSubmitting}
                  required
                />
              </div>

              <div>
                <label htmlFor="join-event-id" className="block text-sm font-medium text-amber-100">
                  Event ID (optional)
                </label>
                <input
                  id="join-event-id"
                  type="text"
                  value={eventId}
                  onChange={(e) => setEventId(e.target.value)}
                  placeholder="evt_..."
                  className="mt-1.5 w-full rounded-xl border border-amber-400/30 bg-emerald-950/70 px-3.5 py-2.5 text-sm text-amber-50 placeholder-emerald-300/45 focus:border-amber-300 focus:outline-none"
                  disabled={isSubmitting}
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="santa-gold-btn mt-2 w-full rounded-xl px-5 py-3 text-sm font-bold shadow-md disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmitting ? 'Joining Event...' : 'Join Secret Santa Event'}
            </button>
          </form>
        </div>
      </div>
    </section>
  );
};
