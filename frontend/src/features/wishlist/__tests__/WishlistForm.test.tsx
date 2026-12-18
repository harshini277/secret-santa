import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { WishlistForm } from '../components/WishlistForm';

describe('WishlistForm', () => {
  it('adds gift preferences, hobbies, and interests and submits trimmed values', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<WishlistForm initialWishlist={null} onSubmit={onSubmit} />);

    fireEvent.change(screen.getByLabelText(/Gift Preferences/i), {
      target: { value: '  Pour-over kettle  ' },
    });
    fireEvent.keyDown(screen.getByLabelText(/Gift Preferences/i), {
      key: 'Enter',
    });

    fireEvent.change(screen.getByLabelText(/Favourite Hobbies/i), {
      target: { value: 'Baking' },
    });
    fireEvent.keyDown(screen.getByLabelText(/Favourite Hobbies/i), {
      key: 'Enter',
    });

    fireEvent.change(screen.getByLabelText(/Interests & Themes/i), {
      target: { value: 'Sci-fi novels' },
    });
    fireEvent.keyDown(screen.getByLabelText(/Interests & Themes/i), {
      key: 'Enter',
    });

    fireEvent.change(screen.getByLabelText(/Extra Notes/i), {
      target: { value: '  Forest green tones  ' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Save Wishlist/i }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith({
        giftPreferences: ['Pour-over kettle'],
        hobbies: ['Baking'],
        interests: ['Sci-fi novels'],
        notes: 'Forest green tones',
      });
    });
  });

  it('prevents notes longer than 1000 characters', async () => {
    const onSubmit = vi.fn();
    render(<WishlistForm initialWishlist={null} onSubmit={onSubmit} />);

    fireEvent.change(screen.getByLabelText(/Extra Notes/i), {
      target: { value: 'a'.repeat(1001) },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save Wishlist/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /1000 characters or fewer/i
    );
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
