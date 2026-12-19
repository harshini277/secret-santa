import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Loader2, Lock, Mail, Send, Sparkles } from 'lucide-react';
import { api } from '../services/api';
import { useToast } from './Toast';
import type { ElfNote, ElfPostResponse } from '../types';

interface ElfPostPanelProps {
  eventId: string;
  eventClosed: boolean;
  revealed: boolean;
}

export function ElfPostPanel({ eventId, eventClosed, revealed }: ElfPostPanelProps) {
  const toast = useToast();
  const [data, setData] = useState<ElfPostResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'from_santa' | 'to_recipient'>('from_santa');
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);

  const loadNotes = useCallback(async () => {
    try {
      const res = await api.getElfPost(eventId);
      setData(res);
      if (res.fromMySanta.length === 0 && res.toMyRecipient.length > 0) {
        setTab('to_recipient');
      }
    } catch {
      // Quietly ignore if event isn't matched yet
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    void loadNotes();
  }, [loadNotes, revealed]);

  const handleSend = async (e: FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    setSending(true);
    try {
      await api.sendElfNote(eventId, tab, text);
      setDraft('');
      toast.success(
        tab === 'to_recipient'
          ? 'Anonymous note dispatched to your match!'
          : 'Anonymous reply sent to your Secret Santa!',
      );
      await loadNotes();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not send Elf Post.');
    } finally {
      setSending(false);
    }
  };

  if (loading) {
    return (
      <div className="paper-card flex items-center justify-center rounded-2xl p-6 text-xs font-semibold text-[#50605B]">
        <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#B1202F]" />
        Checking your Elf Post mailbox...
      </div>
    );
  }

  const notes: ElfNote[] =
    tab === 'from_santa' ? data?.fromMySanta || [] : data?.toMyRecipient || [];
  const canSend =
    !eventClosed &&
    (tab === 'from_santa' ? Boolean(data?.canMessageSanta) : Boolean(data?.canMessageRecipient));

  return (
    <div className="paper-card relative overflow-hidden rounded-2xl p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-dashed border-[#0F2E28]/20 pb-4">
        <div className="flex items-center gap-2.5">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0F2E28] text-[#E2BE63]">
            <Mail className="h-5 w-5" />
          </span>
          <div>
            <h2 className="font-display text-xl font-bold text-[#0F2E28]">Anonymous Elf Post</h2>
            <p className="text-xs text-[#50605B]">
              Two-way secret Q&amp;A — sender identity is stripped server-side.
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-[#1A483E]/10 px-2.5 py-1 font-mono text-[10px] font-bold uppercase text-[#1A483E]">
          <Lock className="h-3 w-3" />
          Identity Blind
        </span>
      </div>

      {/* Mailbox Tabs */}
      <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl border border-[#0F2E28]/15 bg-[#F5EFE2] p-1">
        <button
          type="button"
          onClick={() => setTab('from_santa')}
          className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition ${
            tab === 'from_santa'
              ? 'bg-[#0F2E28] text-[#FAF6EC] shadow-xs'
              : 'text-[#50605B] hover:text-[#0F2E28]'
          }`}
        >
          From My Santa
          {(data?.fromMySanta.length || 0) > 0 && (
            <span className="rounded-full bg-[#B1202F] px-1.5 py-0.5 font-mono text-[10px] text-white">
              {data?.fromMySanta.length}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setTab('to_recipient')}
          className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition ${
            tab === 'to_recipient'
              ? 'bg-[#B1202F] text-[#FAF6EC] shadow-xs'
              : 'text-[#50605B] hover:text-[#0F2E28]'
          }`}
        >
          To My Match
          {(data?.toMyRecipient.length || 0) > 0 && (
            <span className="rounded-full bg-[#E2BE63] px-1.5 py-0.5 font-mono text-[10px] text-[#0F2E28]">
              {data?.toMyRecipient.length}
            </span>
          )}
        </button>
      </div>

      {/* Message Thread */}
      <div className="mt-4 max-h-60 space-y-2.5 overflow-y-auto pr-1">
        {notes.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#0F2E28]/20 bg-[#F5EFE2]/65 p-5 text-center text-xs text-[#50605B]">
            <Sparkles className="mx-auto mb-1.5 h-4 w-4 text-[#B1202F]" />
            {tab === 'from_santa'
              ? 'No secret questions from your Santa yet. You can also drop them a helpful hint!'
              : revealed
                ? 'Ask your recipient a sneaky size, flavor, or color question — totally anonymous!'
                : 'Break the wax seal on your match first to message your recipient.'}
          </div>
        ) : (
          notes.map((n) => (
            <div
              key={n.noteId}
              className={`flex ${n.fromMe ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                  n.fromMe
                    ? 'rounded-br-sm border border-[#0F2E28]/15 bg-[#0F2E28] text-[#FAF6EC]'
                    : 'rounded-bl-sm border border-[#C8B48E] bg-[#F5E6BC]/65 text-[#172321]'
                }`}
              >
                <p className="mb-0.5 font-mono text-[9px] font-bold uppercase tracking-[0.12em] opacity-75">
                  {n.fromMe
                    ? 'You'
                    : n.role === 'SANTA'
                      ? 'Your Secret Santa'
                      : 'Your Match'}
                </p>
                <p className="whitespace-pre-line">{n.text}</p>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Compose Form */}
      {!eventClosed && (
        <form onSubmit={handleSend} className="mt-4 flex gap-2">
          <input
            type="text"
            maxLength={400}
            disabled={!canSend || sending}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={
              canSend
                ? tab === 'from_santa'
                  ? 'Reply or drop a hint for your Santa...'
                  : 'Ask your match a secret question...'
                : 'Break your wax seal first to unlock...'
            }
            className="flex-1 rounded-xl border border-[#0F2E28]/20 bg-white px-3.5 py-2.5 text-xs text-[#172321] focus:border-[#B1202F] focus:outline-none disabled:cursor-not-allowed disabled:bg-[#F5EFE2]"
          />
          <button
            type="submit"
            disabled={!canSend || sending || draft.trim().length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#821420] bg-[#B1202F] px-4 py-2.5 text-xs font-bold text-white shadow-[2px_2px_0_#0F2E28] transition hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none"
          >
            {sending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
            Send
          </button>
        </form>
      )}
    </div>
  );
}
