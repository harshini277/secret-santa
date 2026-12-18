import React from 'react';
import type { AssignmentNotification, NotificationType } from '../types';

export interface AssignmentNotificationsProps {
  notifications: AssignmentNotification[];
  unreadCount: number;
  error?: string | null;
  onMarkAsRead: (notificationId: string) => Promise<void> | void;
}

const BADGE_LABEL: Record<NotificationType, string> = {
  ASSIGNMENT_CREATED: 'New Match',
  ASSIGNMENT_UPDATED: 'Match Updated',
  EVENT_REDRAWN: 'Draw Refreshed',
  EVENT_RESET: 'Draw Paused',
};

const BADGE_STYLES: Record<NotificationType, string> = {
  ASSIGNMENT_CREATED: 'bg-[#143627] text-[#FAF6EC]',
  ASSIGNMENT_UPDATED: 'bg-[#C89B3C] text-[#143627]',
  EVENT_REDRAWN: 'bg-[#8E2E2B] text-[#FAF6EC]',
  EVENT_RESET: 'bg-[#8E2E2B]/15 text-[#8E2E2B] border border-[#8E2E2B]/30',
};

export const AssignmentNotifications: React.FC<AssignmentNotificationsProps> = ({
  notifications,
  unreadCount,
  error,
  onMarkAsRead,
}) => {
  if (error) {
    return (
      <div
        role="alert"
        className="rounded-2xl border border-[#8E2E2B]/25 bg-[#FAF6EC] p-4 text-sm text-[#8E2E2B]"
      >
        Notifications are temporarily unavailable: {error}
      </div>
    );
  }

  if (notifications.length === 0) {
    return null;
  }

  return (
    <section
      aria-label="Assignment update notifications"
      className="rounded-2xl border border-[#C89B3C]/40 bg-[#FAF6EC] p-5 shadow-sm"
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="font-serif text-lg font-semibold text-[#143627]">
          Assignment Updates
        </h2>
        {unreadCount > 0 && (
          <span className="rounded-full bg-[#8E2E2B] px-2.5 py-0.5 text-xs font-semibold text-[#FAF6EC]">
            {unreadCount} unread
          </span>
        )}
      </div>

      <ul className="space-y-3">
        {notifications.map((note) => (
          <li
            key={note.notificationId}
            className={`rounded-xl border p-4 transition duration-200 ${
              note.read
                ? 'border-[#143627]/10 bg-white/70 opacity-80'
                : 'border-[#C89B3C]/60 bg-white shadow-xs'
            }`}
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${BADGE_STYLES[note.type]}`}
                  >
                    {BADGE_LABEL[note.type]}
                  </span>
                  <h3 className="text-sm font-semibold text-[#143627]">
                    {note.title}
                  </h3>
                </div>
                <p className="text-sm text-[#143627]/80">{note.message}</p>
                <p className="text-xs text-[#143627]/50">
                  {new Date(note.createdAt).toLocaleString()}
                </p>
              </div>

              {!note.read && (
                <button
                  type="button"
                  onClick={() => void onMarkAsRead(note.notificationId)}
                  className="rounded-lg border border-[#143627]/20 px-3 py-1.5 text-xs font-medium text-[#143627] transition hover:bg-[#143627] hover:text-[#FAF6EC]"
                >
                  Mark read
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
};
