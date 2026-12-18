import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { RecipientWishlistCard } from '../components/RecipientWishlistCard';

describe('RecipientWishlistCard', () => {
  it('shows waiting message before draw', () => {
    render(<RecipientWishlistCard drawStatus="OPEN" recipient={null} />);
    expect(screen.getByText(/Waiting for the Draw/i)).toBeInTheDocument();
  });

  it('displays recipient wishlist after draw for authorized giver', () => {
    render(
      <RecipientWishlistCard
        drawStatus="MATCHED"
        recipient={{
          displayName: 'Avery',
          wishlist: {
            eventId: 'evt-1',
            giftPreferences: ['Ceramic mug'],
            hobbies: ['Gardening'],
            interests: ['Jazz vinyl'],
            notes: 'No scented candles please.',
            version: 1,
            createdAt: '2026-12-18T10:00:00Z',
            updatedAt: '2026-12-18T11:00:00Z',
          },
        }}
      />
    );

    expect(screen.getByText('Avery')).toBeInTheDocument();
    expect(screen.getByText('Ceramic mug')).toBeInTheDocument();
    expect(screen.getByText('Gardening')).toBeInTheDocument();
    expect(screen.getByText('Jazz vinyl')).toBeInTheDocument();
    expect(screen.getByText(/No scented candles/i)).toBeInTheDocument();
  });

  it('handles recipient without a wishlist yet', () => {
    render(
      <RecipientWishlistCard
        drawStatus="MATCHED"
        recipient={{ displayName: 'Jordan', wishlist: null }}
      />
    );
    expect(screen.getByText(/hasn't added a wishlist yet/i)).toBeInTheDocument();
  });
});
