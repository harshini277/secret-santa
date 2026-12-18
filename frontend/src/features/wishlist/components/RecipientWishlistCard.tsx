import React from 'react';
import type { EventStatus, RecipientWishlistView } from '../types';

export interface RecipientWishlistCardProps {
  drawStatus: EventStatus;
  recipient: RecipientWishlistView | null;
}

const PillList: React.FC<{
  title: string;
  items: string[];
  badgeClass: string;
}> = ({ title, items, badgeClass }) => {
  if (items.length === 0) return null;
  return (
    <div className="space-y-2">
      <h4 className="text-xs font-semibold uppercase tracking-wider text-[#E0B85A]">
        {title}
      </h4>
      <ul className="flex flex-wrap gap-2">
        {items.map((item, idx) => (
          <li
            key={`${item}-${idx}`}
            className={`rounded-full px-3 py-1 text-xs font-medium ${badgeClass}`}
          >
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
};

export const RecipientWishlistCard: React.FC<RecipientWishlistCardProps> = ({
  drawStatus,
  recipient,
}) => {
  if (drawStatus !== 'MATCHED' && drawStatus !== 'COMPLETED') {
    return (
      <section
        aria-label="Assigned recipient wishlist"
        className="rounded-2xl border border-[#C89B3C]/30 bg-gradient-to-br from-[#143627] to-[#0F291E] p-6 text-[#FAF6EC] shadow-md"
      >
        <p className="text-xs font-semibold uppercase tracking-widest text-[#E0B85A]">
          Your Secret Santa Match
        </p>
        <h2 className="mt-2 font-serif text-xl font-semibold">
          Waiting for the Draw
        </h2>
        <p className="mt-2 text-sm text-[#FAF6EC]/80">
          Once the organizer runs the Secret Santa draw, your assigned
          recipient&apos;s private wishlist will appear right here.
        </p>
      </section>
    );
  }

  if (!recipient) {
    return (
      <section
        aria-label="Assigned recipient wishlist"
        className="rounded-2xl border border-[#C89B3C]/30 bg-gradient-to-br from-[#143627] to-[#0F291E] p-6 text-[#FAF6EC] shadow-md"
      >
        <p className="text-xs font-semibold uppercase tracking-widest text-[#E0B85A]">
          Your Secret Santa Match
        </p>
        <h2 className="mt-2 font-serif text-xl font-semibold">
          No Active Assignment
        </h2>
        <p className="mt-2 text-sm text-[#FAF6EC]/80">
          You do not currently have an active recipient assigned in this event.
        </p>
      </section>
    );
  }

  const { displayName, wishlist } = recipient;

  return (
    <section
      aria-label="Assigned recipient wishlist"
      className="rounded-2xl border border-[#C89B3C]/40 bg-gradient-to-br from-[#143627] via-[#183E2D] to-[#0F291E] p-6 text-[#FAF6EC] shadow-md transition-all duration-300"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#FAF6EC]/15 pb-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-[#E0B85A]">
            You Are Gifting For
          </p>
          <h2 className="mt-1 font-serif text-2xl font-bold text-[#FAF6EC]">
            {displayName}
          </h2>
        </div>
        <span className="rounded-full border border-[#E0B85A]/40 bg-[#E0B85A]/15 px-3 py-1 text-xs font-medium text-[#E0B85A]">
          Private View
        </span>
      </div>

      {!wishlist ? (
        <p className="mt-5 rounded-xl bg-[#FAF6EC]/10 p-4 text-sm text-[#FAF6EC]/85">
          {displayName} hasn&apos;t added a wishlist yet. Check back soon as they
          update their gift ideas!
        </p>
      ) : (
        <div className="mt-5 space-y-5">
          <PillList
            title="Gift Preferences"
            items={wishlist.giftPreferences}
            badgeClass="bg-[#FAF6EC] text-[#143627]"
          />
          <PillList
            title="Hobbies"
            items={wishlist.hobbies}
            badgeClass="bg-[#C89B3C]/25 text-[#FAF6EC] border border-[#E0B85A]/40"
          />
          <PillList
            title="Interests"
            items={wishlist.interests}
            badgeClass="bg-[#8E2E2B]/50 text-[#FAF6EC] border border-[#FAF6EC]/20"
          />
          {wishlist.notes && (
            <div className="space-y-1.5">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[#E0B85A]">
                Notes & Allergies
              </h4>
              <p className="rounded-xl bg-[#FAF6EC]/10 p-3.5 text-sm leading-relaxed text-[#FAF6EC]/90">
                {wishlist.notes}
              </p>
            </div>
          )}
          <p className="pt-1 text-xs text-[#FAF6EC]/55">
            Last updated: {new Date(wishlist.updatedAt).toLocaleString()}
          </p>
        </div>
      )}
    </section>
  );
};
