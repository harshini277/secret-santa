import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { WishlistApiClient } from '../api';
import { AssignmentNotifications } from '../components/AssignmentNotifications';
import { WishlistDashboard } from '../components/WishlistDashboard';

function makeMockClient(overrides: Partial<WishlistApiClient> = {}): WishlistApiClient {
  return {
    getWishlistDashboard: vi.fn().mockResolvedValue({
      eventId: 'evt-1',
      drawStatus: 'MATCHED',
      myWishlist: {
        eventId: 'evt-1',
        giftPreferences: ['Tea set'],
        hobbies: ['Reading'],
        interests: ['Mystery novels'],
        notes: 'Oolong lover',
        version: 1,
        createdAt: '2026-12-18T10:00:00Z',
        updatedAt: '2026-12-18T10:00:00Z',
      },
      recipient: {
        displayName: 'Sam',
        wishlist: {
          eventId: 'evt-1',
          giftPreferences: ['Wool beanie'],
          hobbies: ['Running'],
          interests: ['Coffee'],
          notes: '',
          version: 1,
          createdAt: '2026-12-18T10:00:00Z',
          updatedAt: '2026-12-18T10:00:00Z',
        },
      },
    }),
    createWishlist: vi.fn(),
    updateWishlist: vi.fn(),
    withdrawFromEvent: vi.fn(),
    getNotifications: vi.fn().mockResolvedValue({
      eventId: 'evt-1',
      unreadCount: 1,
      nextToken: null,
      items: [
        {
          notificationId: 'ntf-1',
          eventId: 'evt-1',
          type: 'ASSIGNMENT_UPDATED',
          title: 'Your Secret Santa match changed',
          message: 'Check your dashboard for your new recipient.',
          read: false,
          drawId: 'draw-2',
          createdAt: '2026-12-18T12:00:00Z',
          readAt: null,
        },
      ],
    }),
    markNotificationRead: vi.fn().mockResolvedValue({
      notificationId: 'ntf-1',
      read: true,
      readAt: '2026-12-18T12:05:00Z',
    }),
    ...overrides,
  };
}

describe('WishlistDashboard & AssignmentNotifications', () => {
  it('renders notifications, own wishlist, recipient wishlist, and marks read', async () => {
    const client = makeMockClient();
    render(
      <WishlistDashboard
        eventId="evt-1"
        eventName="Holiday Swap"
        apiClient={client}
      />
    );

    expect(await screen.findByText('Holiday Swap')).toBeInTheDocument();
    expect(screen.getByText('Tea set')).toBeInTheDocument();
    expect(screen.getByText('Sam')).toBeInTheDocument();
    expect(screen.getByText('Wool beanie')).toBeInTheDocument();
    expect(screen.getByText('1 unread')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Mark read/i }));
    await waitFor(() => {
      expect(client.markNotificationRead).toHaveBeenCalledWith('evt-1', 'ntf-1');
    });
    expect(screen.queryByText('1 unread')).not.toBeInTheDocument();
  });

  it('shows notification error banner cleanly without crashing', () => {
    render(
      <AssignmentNotifications
        notifications={[]}
        unreadCount={0}
        error="Service unavailable"
        onMarkAsRead={vi.fn()}
      />
    );
    expect(screen.getByRole('alert')).toHaveTextContent(/Service unavailable/i);
  });
});
