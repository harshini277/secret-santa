import { useCallback, useEffect, useState } from 'react';
import type { WishlistApiClient } from '../api';
import type {
  AssignmentNotification,
  WishlistDashboardResponse,
  WishlistInput,
} from '../types';

export interface UseWishlistResult {
  dashboard: WishlistDashboardResponse | null;
  notifications: AssignmentNotification[];
  unreadCount: number;
  loading: boolean;
  saving: boolean;
  error: string | null;
  notificationsError: string | null;
  refresh: () => Promise<void>;
  saveWishlist: (input: WishlistInput) => Promise<void>;
  markAsRead: (notificationId: string) => Promise<void>;
}

export function useWishlist(
  eventId: string,
  client: WishlistApiClient
): UseWishlistResult {
  const [dashboard, setDashboard] = useState<WishlistDashboardResponse | null>(null);
  const [notifications, setNotifications] = useState<AssignmentNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notificationsError, setNotificationsError] = useState<string | null>(null);

  const loadNotifications = useCallback(async () => {
    try {
      const notifResp = await client.getNotifications(eventId, { limit: 20 });
      setNotifications(notifResp.items);
      setUnreadCount(notifResp.unreadCount);
      setNotificationsError(null);
    } catch (err) {
      setNotificationsError(
        err instanceof Error ? err.message : 'Unable to load notifications.'
      );
    }
  }, [client, eventId]);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await client.getWishlistDashboard(eventId);
      setDashboard(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load wishlist.');
    } finally {
      setLoading(false);
    }
    await loadNotifications();
  }, [client, eventId, loadNotifications]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const saveWishlist = useCallback(
    async (input: WishlistInput) => {
      setSaving(true);
      setError(null);
      try {
        const existing = dashboard?.myWishlist;
        const saved = existing
          ? await client.updateWishlist(eventId, input, existing.version)
          : await client.createWishlist(eventId, input);
        setDashboard((prev) =>
          prev
            ? { ...prev, myWishlist: saved }
            : {
                eventId,
                drawStatus: 'OPEN',
                myWishlist: saved,
                recipient: null,
              }
        );
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Unable to save your wishlist.';
        setError(message);
        throw err;
      } finally {
        setSaving(false);
      }
    },
    [client, dashboard?.myWishlist, eventId]
  );

  const markAsRead = useCallback(
    async (notificationId: string) => {
      try {
        const updated = await client.markNotificationRead(eventId, notificationId);
        setNotifications((prev) =>
          prev.map((item) =>
            item.notificationId === notificationId
              ? { ...item, read: true, readAt: updated.readAt }
              : item
          )
        );
        setUnreadCount((prev) => Math.max(0, prev - 1));
      } catch (err) {
        setNotificationsError(
          err instanceof Error ? err.message : 'Unable to update notification.'
        );
      }
    },
    [client, eventId]
  );

  return {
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
  };
}
