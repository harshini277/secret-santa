import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  Crown,
  Gift,
  Heart,
  Loader2,
  Plus,
  Sparkles,
  Ticket,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import { useToast } from '../components/Toast';
import type { DashboardData, EventSummary } from '../types';
import { EventStatusBadge, GiftStatusBadge } from '../components/Badge';
import { daysUntil, formatCurrency, formatDate } from '../utils/format';

export function DashboardPage() {
  const { user, authMode } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<'all' | 'created' | 'joined'>('all');
  const [seedingDemo, setSeedingDemo] = useState(false);

  const handleSeedDemo = async () => {
    setSeedingDemo(true);
    try {
      const res = await api.seedDemoEvent();
      toast.success('Nordic demo party created! Break your wax seal inside.');
      navigate(`/events/${res.event.eventId}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not seed demo party.');
    } finally {
      setSeedingDemo(false);
    }
  };

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError('');
      try {
        const res = await api.getDashboard();
        if (active) setData(res);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load dashboard.');
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  const filteredEvents: EventSummary[] = (data?.events || []).filter((e) => {
    if (filter === 'created') return e.isCreator;
    if (filter === 'joined') return !e.isCreator && e.isParticipant;
    return true;
  });

  if (loading) {
    return (
      <div className="mx-auto flex min-h-[55vh] max-w-6xl items-center justify-center px-4">
        <div className="flex items-center gap-3 rounded-full border border-[#E8E1D7] bg-white px-5 py-2.5 text-sm text-[#781D2D] shadow-xs">
          <Loader2 className="h-4 w-4 animate-spin text-[#B91C2C]" />
          Loading your holiday dashboard...
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      {/* Welcome Banner — Midnight Pine Dispatch Desk */}
      <div className="relative overflow-hidden rounded-3xl border-2 border-[#091D19] bg-gradient-to-r from-[#0F2E28] via-[#143B32] to-[#1A483E] p-7 text-[#FAF6EC] shadow-[5px_6px_0_rgba(15,46,40,0.16)] sm:p-9">
        <div className="airmail-trim absolute inset-x-0 top-0 h-2 opacity-90" />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full bg-[#D6B36A]/20 blur-3xl"
        />
        <div className="relative z-10 flex flex-col justify-between gap-6 md:flex-row md:items-center">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D6B36A]/45 bg-white/10 px-3 py-1 text-xs font-semibold text-[#EFE2C1]">
              <Sparkles className="h-3.5 w-3.5 text-[#D6B36A]" />
              Holiday Command Center
            </span>
            <h1 className="mt-3 font-display text-3xl font-semibold sm:text-4xl">
              Welcome back, {user?.name.split(' ')[0] || 'Friend'}!
            </h1>
            <p className="mt-2 max-w-xl text-sm text-[#F8F6F3]/80">
              Manage your Secret Santa exchanges, unwrap sealed matches, and keep your wishlist
              ready for your giver.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              to="/events/new"
              className="inline-flex items-center gap-2 rounded-full bg-[#E2BE63] px-5 py-2.5 text-sm font-bold text-[#0F2E28] shadow-[2px_3px_0_#091D19] transition hover:-translate-y-0.5"
            >
              <Plus className="h-4 w-4" />
              Create Event
            </Link>
            <Link
              to="/events/join"
              className="inline-flex items-center gap-2 rounded-full border border-white/35 bg-white/10 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-white/20"
            >
              <Ticket className="h-4 w-4" />
              Join Event
            </Link>
            {authMode === 'local' && (
              <button
                type="button"
                disabled={seedingDemo}
                onClick={handleSeedDemo}
                className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-[#E2BE63] bg-transparent px-4 py-2.5 font-mono text-[11px] font-bold uppercase tracking-[0.08em] text-[#F5E6BC] transition hover:bg-[#E2BE63]/18 disabled:opacity-60"
              >
                {seedingDemo ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5 text-[#E2BE63]" />
                )}
                Try Demo Party
              </button>
            )}
          </div>
        </div>
      </div>

      {error && (
        <div className="mt-6 flex items-center gap-2.5 rounded-2xl border border-[#B91C2C]/30 bg-[#B91C2C]/8 p-4 text-sm text-[#781D2D]">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {error}
        </div>
      )}

      {/* Stats Grid */}
      <div className="mt-7 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          { label: 'My Events', value: data?.stats.totalEvents ?? 0, icon: Gift, tone: 'text-[#B91C2C] bg-[#B91C2C]/10' },
          { label: 'Events Created', value: data?.stats.createdCount ?? 0, icon: Crown, tone: 'text-[#785915] bg-[#D6B36A]/22' },
          { label: 'Events Joined', value: data?.stats.joinedCount ?? 0, icon: Users, tone: 'text-[#245B45] bg-[#245B45]/10' },
          { label: 'Pending Actions', value: data?.stats.pendingCount ?? 0, icon: Sparkles, tone: 'text-[#781D2D] bg-[#781D2D]/10' },
        ].map((stat) => {
          const Icon = stat.icon;
          return (
            <div key={stat.label} className="festive-card rounded-2xl p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#5F5456]">{stat.label}</span>
                <span className={`flex h-8 w-8 items-center justify-center rounded-xl ${stat.tone}`}>
                  <Icon className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-3 font-display text-3xl font-bold text-[#1F1A1B]">{stat.value}</p>
            </div>
          );
        })}
      </div>

      {/* Main Content Grid */}
      <div className="mt-8 grid gap-7 lg:grid-cols-12">
        {/* Events List */}
        <section className="lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-2xl font-semibold text-[#781D2D]">My Events</h2>
            <div className="inline-flex rounded-full border border-[#E8E1D7] bg-white p-1 text-xs font-semibold">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'created', label: 'Created' },
                  { id: 'joined', label: 'Joined' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`rounded-full px-3.5 py-1.5 transition ${
                    filter === tab.id
                      ? 'bg-[#781D2D] text-white'
                      : 'text-[#5F5456] hover:text-[#781D2D]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {filteredEvents.length === 0 ? (
            <div className="festive-card mt-4 rounded-3xl p-10 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F8F6F3] text-[#B91C2C]">
                <Gift className="h-6 w-6" />
              </div>
              <h3 className="mt-4 font-display text-xl font-semibold text-[#1F1A1B]">
                No events here yet
              </h3>
              <p className="mx-auto mt-2 max-w-sm text-sm text-[#5F5456]">
                {filter === 'all'
                  ? 'Create your first Secret Santa exchange or join one using a friend’s code.'
                  : `You don't have any ${filter} events yet.`}
              </p>
              <div className="mt-6 flex justify-center gap-3">
                <Link
                  to="/events/new"
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#B91C2C] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#9F1624]"
                >
                  <Plus className="h-4 w-4" />
                  Create Event
                </Link>
                <Link
                  to="/events/join"
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#D6B36A] bg-white px-5 py-2.5 text-sm font-semibold text-[#781D2D] hover:bg-[#F8F6F3]"
                >
                  Join with Code
                </Link>
              </div>
            </div>
          ) : (
            <div className="mt-4 space-y-4">
              {filteredEvents.map((ev) => {
                const days = daysUntil(ev.exchangeDate);
                return (
                  <Link
                    key={ev.eventId}
                    to={`/events/${ev.eventId}`}
                    className="festive-card festive-card-hover block rounded-3xl p-5 sm:p-6"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="truncate font-display text-xl font-semibold text-[#1F1A1B]">
                            {ev.name}
                          </h3>
                          {ev.isCreator && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#D6B36A]/22 px-2.5 py-0.5 text-[11px] font-semibold text-[#785915]">
                              <Crown className="h-3 w-3" />
                              Organizer
                            </span>
                          )}
                        </div>
                        {ev.description && (
                          <p className="mt-1 line-clamp-1 text-sm text-[#5F5456]">
                            {ev.description}
                          </p>
                        )}
                      </div>
                      <EventStatusBadge status={ev.status} />
                    </div>

                    <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#EAE2D6] pt-4 text-xs text-[#5F5456]">
                      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                        <span className="inline-flex items-center gap-1.5 font-medium text-[#1F1A1B]">
                          <Users className="h-3.5 w-3.5 text-[#781D2D]" />
                          {ev.participantCount} participant{ev.participantCount === 1 ? '' : 's'}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <Calendar className="h-3.5 w-3.5 text-[#245B45]" />
                          {formatDate(ev.exchangeDate)}
                          {days !== null && days >= 0 && ev.status !== 'CLOSED' && (
                            <span className="text-[#245B45]">
                              ({days === 0 ? 'Today!' : `in ${days}d`})
                            </span>
                          )}
                        </span>
                        <span className="font-semibold text-[#781D2D]">
                          Budget: {formatCurrency(ev.budget, ev.currency)}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        {ev.matchReady && !ev.matchRevealed && (
                          <span className="rounded-full bg-[#B91C2C] px-2.5 py-0.5 text-[11px] font-semibold text-white">
                            {ev.rematched ? 'Match Updated — Reveal' : 'Ready to Reveal'}
                          </span>
                        )}
                        {ev.matchRevealed && ev.myGiftStatus && (
                          <GiftStatusBadge status={ev.myGiftStatus} />
                        )}
                        <ArrowRight className="h-4 w-4 text-[#B91C2C]" />
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </section>

        {/* Sidebar: Pending Actions, Upcoming, My Wishlist */}
        <aside className="space-y-6 lg:col-span-4">
          {/* Pending Actions */}
          <div className="festive-card rounded-3xl p-6">
            <h3 className="font-display text-lg font-semibold text-[#781D2D]">Pending Actions</h3>
            {(data?.pendingActions || []).length === 0 ? (
              <p className="mt-3 text-sm text-[#5F5456]">
                You&apos;re all caught up! Sit back with some hot cocoa.
              </p>
            ) : (
              <ul className="mt-4 space-y-2.5">
                {data?.pendingActions.map((action) => (
                  <li key={action.id}>
                    <Link
                      to={action.eventId ? `/events/${action.eventId}` : '/wishlist'}
                      className="flex items-start justify-between gap-2 rounded-2xl border border-[#EAE2D6] bg-[#F8F6F3]/80 p-3.5 text-xs transition hover:border-[#D6B36A] hover:bg-white"
                    >
                      <div>
                        <p className="font-semibold text-[#1F1A1B]">{action.eventName}</p>
                        <p className="mt-0.5 text-[#5F5456]">{action.label}</p>
                      </div>
                      <ArrowRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#B91C2C]" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Upcoming Gift Exchanges */}
          <div className="festive-card rounded-3xl p-6">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-[#781D2D]">
                Upcoming Exchanges
              </h3>
              <Calendar className="h-4 w-4 text-[#245B45]" />
            </div>
            {(data?.upcoming || []).length === 0 ? (
              <p className="mt-3 text-sm text-[#5F5456]">No upcoming exchanges scheduled.</p>
            ) : (
              <ul className="mt-4 space-y-3">
                {data?.upcoming.map((ev) => (
                  <li key={ev.eventId}>
                    <Link
                      to={`/events/${ev.eventId}`}
                      className="flex items-center justify-between gap-2 text-sm transition hover:text-[#B91C2C]"
                    >
                      <span className="truncate font-medium">{ev.name}</span>
                      <span className="shrink-0 text-xs font-semibold text-[#245B45]">
                        {formatDate(ev.exchangeDate)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* My Wishlist Shortcut */}
          <Link
            to="/wishlist"
            className="festive-card-hover block rounded-3xl border border-[#D6B36A]/45 bg-gradient-to-br from-[#FFFFFF] to-[#F8F6F3] p-6"
          >
            <div className="flex items-center justify-between">
              <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#B91C2C]/10 text-[#B91C2C]">
                <Heart className="h-5 w-5" />
              </span>
              <ArrowRight className="h-4 w-4 text-[#781D2D]" />
            </div>
            <h3 className="mt-4 font-display text-lg font-semibold text-[#781D2D]">My Wishlist</h3>
            <p className="mt-1 text-sm text-[#5F5456]">
              {data?.wishlistSummary.itemCount || 0} gift idea
              {data?.wishlistSummary.itemCount === 1 ? '' : 's'} saved
              {data?.wishlistSummary.hasPreferences ? ' · Preferences added' : ''}.
            </p>
            <p className="mt-2 text-xs font-semibold text-[#245B45]">
              Private — only your Secret Santa sees it
            </p>
          </Link>
        </aside>
      </div>
    </div>
  );
}
