import { useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowLeft, Gift, Loader2, RefreshCw } from 'lucide-react';
import { api } from '../services/api';
import { useToast } from '../components/Toast';
import type { CurrencyCode } from '../types';

const CURRENCIES: CurrencyCode[] = ['USD', 'EUR', 'GBP', 'INR', 'CAD', 'AUD'];

export function CreateEventPage() {
  const navigate = useNavigate();
  const toast = useToast();

  const defaultDate = () => {
    const year = new Date().getFullYear();
    const candidate = `${year}-12-25`;
    return candidate >= new Date().toISOString().slice(0, 10)
      ? candidate
      : `${year + 1}-12-25`;
  };

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [budget, setBudget] = useState('30');
  const [currency, setCurrency] = useState<CurrencyCode>('USD');
  const [exchangeDate, setExchangeDate] = useState(defaultDate());
  const [creatorParticipating, setCreatorParticipating] = useState(true);
  const [requireSingleCycle, setRequireSingleCycle] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await api.createEvent({
        name,
        description,
        budget: Number(budget),
        currency,
        exchangeDate,
        creatorParticipating,
        requireSingleCycle,
      });
      toast.success(`Event created! Share code ${res.event.joinCode} with your friends.`);
      navigate(`/events/${res.event.eventId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create event.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6">
      <Link
        to="/dashboard"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#5F5456] hover:text-[#781D2D]"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Dashboard
      </Link>

      <div className="festive-card mt-5 overflow-hidden rounded-3xl">
        <div className="airmail-trim h-2 w-full opacity-90" />
        <div className="p-7 sm:p-9">
          <div className="flex items-center gap-3">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#B91C2C] to-[#781D2D] text-[#EFE2C1]">
              <Gift className="h-6 w-6" />
            </span>
            <div>
              <h1 className="font-display text-2xl font-semibold text-[#781D2D] sm:text-3xl">
                Create a Secret Santa Event
              </h1>
              <p className="text-sm text-[#5F5456]">
                We&apos;ll generate a unique joining code right after you save.
              </p>
            </div>
          </div>

          {error && (
            <div className="mt-5 flex items-start gap-2 rounded-2xl border border-[#B91C2C]/30 bg-[#B91C2C]/8 p-3.5 text-sm text-[#781D2D]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-7 space-y-5">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#1F1A1B]">
                Event Name *
              </label>
              <input
                type="text"
                required
                minLength={3}
                maxLength={90}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Family Christmas Exchange 2026"
                className="w-full rounded-xl border border-[#E8E1D7] bg-[#F8F6F3]/60 px-4 py-2.5 text-sm focus:border-[#B91C2C] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#1F1A1B]">
                Event Description
              </label>
              <textarea
                rows={3}
                maxLength={600}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Share theme notes, wrapping tips, or where you'll exchange gifts."
                className="w-full rounded-xl border border-[#E8E1D7] bg-[#F8F6F3]/60 px-4 py-2.5 text-sm focus:border-[#B91C2C] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#1F1A1B]">
                  Gift Budget *
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  max={100000}
                  step="any"
                  value={budget}
                  onChange={(e) => setBudget(e.target.value)}
                  className="w-full rounded-xl border border-[#E8E1D7] bg-[#F8F6F3]/60 px-4 py-2.5 text-sm focus:border-[#B91C2C] focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#1F1A1B]">
                  Currency
                </label>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                  className="w-full rounded-xl border border-[#E8E1D7] bg-[#F8F6F3]/60 px-4 py-2.5 text-sm focus:border-[#B91C2C] focus:bg-white focus:outline-none"
                >
                  {CURRENCIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#1F1A1B]">
                  Exchange Date *
                </label>
                <input
                  type="date"
                  required
                  value={exchangeDate}
                  onChange={(e) => setExchangeDate(e.target.value)}
                  className="w-full rounded-xl border border-[#E8E1D7] bg-[#F8F6F3]/60 px-4 py-2.5 text-sm focus:border-[#B91C2C] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-[#EAE2D6] bg-[#F8F6F3]/80 p-4">
              <input
                type="checkbox"
                checked={creatorParticipating}
                onChange={(e) => setCreatorParticipating(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#B1202F]"
              />
              <div>
                <p className="text-sm font-semibold text-[#1F1A1B]">
                  Include me in the gift exchange
                </p>
                <p className="text-xs text-[#5F5456]">
                  Uncheck if you only want to organize the event without giving or receiving a gift.
                  Either way, matches stay private!
                </p>
              </div>
            </label>

            <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-[#1A483E]/25 bg-[#E6F0F4]/60 p-4">
              <input
                type="checkbox"
                checked={requireSingleCycle}
                onChange={(e) => setRequireSingleCycle(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#1A483E]"
              />
              <div>
                <p className="flex items-center gap-1.5 text-sm font-semibold text-[#0F2E28]">
                  <RefreshCw className="h-3.5 w-3.5 text-[#1A483E]" />
                  Single Giant Loop Guarantee (Hamiltonian Cycle)
                </p>
                <p className="text-xs text-[#50605B]">
                  Connects everyone into one unbroken gift chain (A → B → C → … → A) so nobody gets
                  stuck in tiny A ↔ B mini-swaps where matches are easy to guess.
                </p>
              </div>
            </label>

            <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
              <Link
                to="/dashboard"
                className="rounded-full border border-[#E8E1D7] px-6 py-3 text-center text-sm font-semibold text-[#5F5456] hover:bg-[#F8F6F3]"
              >
                Cancel
              </Link>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center justify-center gap-2 rounded-full bg-[#B91C2C] px-7 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#9F1624] disabled:opacity-75"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                Create Event &amp; Generate Code
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
