import React, { useMemo, useState } from 'react';
import { createWishlistApiClient, type WishlistApiClient } from '../api';
import { useWishlist } from '../hooks/useWishlist';
import type { WishlistApiConfig, WishlistInput } from '../types';
import { AssignmentNotifications } from './AssignmentNotifications';
import { RecipientWishlistCard } from './RecipientWishlistCard';
import { WishlistForm } from './WishlistForm';

export interface WishlistDashboardProps {
  eventId: string;
  eventName?: string;
  apiConfig?: WishlistApiConfig;
  apiClient?: WishlistApiClient;
  onNavigateToWithdraw?: () => void;
}

export const WishlistDashboard: React.FC<WishlistDashboardProps> = ({
  eventId,
  eventName = 'Secret Santa Event',
  apiConfig,
  apiClient,
  onNavigateToWithdraw,
}) => {
  const client = useMemo(() => {
    if (apiClient) return apiClient;
    if (!apiConfig) {
      throw new Error('WishlistDashboard requires either apiClient or apiConfig.');
    }
    return createWishlistApiClient(apiConfig);
  }, [apiClient, apiConfig]);

  const {
    dashboard,
    notifications,
    unreadCount,
    loading,
    saving,
    error,
    notificationsError,
    refresh,
    saveWishlist,
    markAsRead,
  } = useWishlist(eventId, client);

  const [editing, setEditing] = useState(false);
  const [savedBanner, setSavedBanner] = useState<string | null>(null);

  const handleSave = async (input: WishlistInput) => {
    await saveWishlist(input);
    setEditing(false);
    setSavedBanner('Your wishlist has been saved.');
    window.setTimeout(() => setSavedBanner(null), 4000);
  };

  if (loading) {
    return (
      <div
        aria-live="polite"
        className="mx-auto max-w-5xl space-y-4 rounded-2xl bg-[#FAF6EC] p-8 text-[#143627]"
      >
        <div className="h-6 w-48 animate-pulse rounded bg-[#143627]/15" />
        <div className="h-32 w-full animate-pulse rounded-xl bg-[#143627]/10" />
      </div>
    );
  }

  const drawStatus = dashboard?.drawStatus ?? 'OPEN';
  const myWishlist = dashboard?.myWishlist ?? null;
  const isCompleted = drawStatus === 'COMPLETED';
  const showForm = !isCompleted && (!myWishlist || editing);

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#C89B3C]/35 bg-[#143627] px-6 py-5 text-[#FAF6EC] shadow-md">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#E0B85A]">
            Secret Santa Sorted
          </p>
          <h1 className="mt-1 font-serif text-2xl font-bold sm:text-3xl">
            {eventName}
          </h1>
          <p className="mt-1 text-xs text-[#FAF6EC]/75">
            Event status:{' '}
            <span className="font-semibold text-[#E0B85A]">{drawStatus}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void refresh()}
            className="rounded-xl border border-[#FAF6EC]/30 px-4 py-2 text-xs font-medium text-[#FAF6EC] transition hover:bg-[#FAF6EC]/10"
          >
            Refresh
          </button>
          {onNavigateToWithdraw && !isCompleted && (
            <button
              type="button"
              onClick={onNavigateToWithdraw}
              className="rounded-xl border border-[#E0B85A]/50 bg-[#8E2E2B] px-4 py-2 text-xs font-semibold text-[#FAF6EC] transition hover:bg-[#A63A37]"
            >
              Withdraw from Event
            </button>
          )}
        </div>
      </header>

      {savedBanner && (
        <div
          role="status"
          className="rounded-xl border border-[#143627]/20 bg-[#143627]/10 px-4 py-3 text-sm font-medium text-[#143627]"
        >
          {savedBanner}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-[#8E2E2B]/30 bg-[#8E2E2B]/10 px-4 py-3 text-sm text-[#8E2E2B]"
        >
          {error}
        </div>
      )}

      <AssignmentNotifications
        notifications={notifications}
        unreadCount={unreadCount}
        error={notificationsError}
        onMarkAsRead={markAsRead}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          {showForm ? (
            <WishlistForm
              initialWishlist={myWishlist}
              saving={saving}
              readOnly={isCompleted}
              onSubmit={handleSave}
              onCancel={myWishlist ? () => setEditing(false) : undefined}
            />
          ) : (
            <section
              aria-label="My wishlist summary"
              className="space-y-5 rounded-2xl border border-[#C89B3C]/30 bg-[#FAF6EC] p-6 shadow-sm"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#143627]/10 pb-4">
                <div>
                  <h2 className="font-serif text-xl font-semibold text-[#143627]">
                    My Wishlist
                  </h2>
                  <p className="mt-0.5 text-xs text-[#143627]/65">
                    {isCompleted
                      ? 'This event is completed — wishlists are read-only.'
                      : 'Shared privately with your assigned Secret Santa.'}
                  </p>
                </div>
                {!isCompleted && (
                  <button
                    type="button"
                    onClick={() => setEditing(true)}
                    className="rounded-xl bg-[#143627] px-4 py-2 text-xs font-semibold text-[#FAF6EC] transition hover:bg-[#1D4A35]"
                  >
                    Edit Wishlist
                  </button>
                )}
              </div>

              {myWishlist ? (
                <div className="space-y-4">
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-[#143627]/60">
                      Gift Preferences
                    </h3>
                    {myWishlist.giftPreferences.length > 0 ? (
                      <ul className="mt-2 flex flex-wrap gap-2">
                        {myWishlist.giftPreferences.map((pref, i) => (
                          <li
                            key={`${pref}-${i}`}
                            className="rounded-full border border-[#143627]/20 bg-white px-3 py-1 text-xs font-medium text-[#143627]"
                          >
                            {pref}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="mt-1 text-sm text-[#143627]/55">None added yet.</p>
                    )}
                  </div>

                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-[#143627]/60">
                      Hobbies
                    </h3>
                    {myWishlist.hobbies.length > 0 ? (
                      <ul className="mt-2 flex flex-wrap gap-2">
                        {myWishlist.hobbies.map((hobby, i) => (
                          <li
                            key={`${hobby}-${i}`}
                            className="rounded-full border border-[#C89B3C]/40 bg-[#C89B3C]/20 px-3 py-1 text-xs font-medium text-[#143627]"
                          >
                            {hobby}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="mt-1 text-sm text-[#143627]/55">None added yet.</p>
                    )}
                  </div>

                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-[#143627]/60">
                      Interests
                    </h3>
                    {myWishlist.interests.length > 0 ? (
                      <ul className="mt-2 flex flex-wrap gap-2">
                        {myWishlist.interests.map((interest, i) => (
                          <li
                            key={`${interest}-${i}`}
                            className="rounded-full border border-[#8E2E2B]/25 bg-[#8E2E2B]/10 px-3 py-1 text-xs font-medium text-[#8E2E2B]"
                          >
                            {interest}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="mt-1 text-sm text-[#143627]/55">None added yet.</p>
                    )}
                  </div>

                  {myWishlist.notes && (
                    <div>
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-[#143627]/60">
                        Notes & Allergies
                      </h3>
                      <p className="mt-2 rounded-xl bg-white p-3.5 text-sm text-[#143627]/85">
                        {myWishlist.notes}
                      </p>
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-sm text-[#143627]/65">
                  No wishlist was created for this event.
                </p>
              )}
            </section>
          )}
        </div>

        <aside className="lg:col-span-5">
          <RecipientWishlistCard
            drawStatus={drawStatus}
            recipient={dashboard?.recipient ?? null}
          />
        </aside>
      </div>
    </div>
  );
};
