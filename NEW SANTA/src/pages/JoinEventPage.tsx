import { useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowLeft, Loader2, Ticket } from 'lucide-react';
import { api } from '../services/api';
import { useToast } from '../components/Toast';

export function JoinEventPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const [joinCode, setJoinCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleJoin = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await api.joinEvent(joinCode);
      toast.success(
        res.alreadyJoined
          ? `You're already in "${res.event.name}".`
          : `Joined "${res.event.name}"! Make sure your wishlist is ready.`,
      );
      navigate(`/events/${res.event.eventId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not join event.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-lg px-4 py-12 sm:px-6">
      <Link
        to="/dashboard"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#5F5456] hover:text-[#781D2D]"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Dashboard
      </Link>

      <div className="festive-card mt-5 overflow-hidden rounded-3xl">
        <div className="h-1.5 bg-gradient-to-r from-[#245B45] via-[#D6B36A] to-[#B91C2C]" />
        <div className="p-7 sm:p-9">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#245B45]/12 text-[#245B45]">
            <Ticket className="h-7 w-7" />
          </div>
          <h1 className="mt-4 text-center font-display text-2xl font-semibold text-[#781D2D] sm:text-3xl">
            Join an Event
          </h1>
          <p className="mt-2 text-center text-sm text-[#5F5456]">
            Enter the 8-character joining code shared by your event organizer.
          </p>

          {error && (
            <div className="mt-5 flex items-start gap-2 rounded-2xl border border-[#B91C2C]/30 bg-[#B91C2C]/8 p-3.5 text-sm text-[#781D2D]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              {error}
            </div>
          )}

          <form onSubmit={handleJoin} className="mt-6 space-y-5">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#1F1A1B]">
                Event Join Code
              </label>
              <input
                type="text"
                required
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="ABCD-2345"
                maxLength={12}
                className="w-full rounded-2xl border border-[#E8E1D7] bg-[#F8F6F3]/80 px-4 py-3.5 text-center font-mono text-xl font-bold tracking-[0.22em] text-[#781D2D] uppercase focus:border-[#245B45] focus:bg-white focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={submitting || joinCode.trim().length < 4}
              className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#245B45] px-6 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#1A4332] disabled:cursor-not-allowed disabled:opacity-70"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Join Secret Santa Event
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
