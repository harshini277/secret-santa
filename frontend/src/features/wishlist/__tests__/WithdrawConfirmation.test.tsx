import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { WishlistApiClient } from '../api';
import { WithdrawConfirmation } from '../components/WithdrawConfirmation';

describe('WithdrawConfirmation', () => {
  it('requires acknowledgement before withdrawing and shows confirmation', async () => {
    const client = {
      withdrawFromEvent: vi.fn().mockResolvedValue({
        eventId: 'evt-1',
        participantStatus: 'WITHDRAWN',
        eventStatus: 'MATCHED',
        strategy: 'PARTIAL_SPLICE',
        affectedCount: 1,
        withdrawnAt: '2026-12-18T14:00:00Z',
      }),
    } as unknown as WishlistApiClient;
    const onWithdrawn = vi.fn();

    render(
      <WithdrawConfirmation
        eventId="evt-1"
        eventName="Studio Swap"
        eventStatus="MATCHED"
        apiClient={client}
        onWithdrawn={onWithdrawn}
      />
    );

    const submitBtn = screen.getByRole('button', { name: /Confirm Withdrawal/i });
    expect(submitBtn).toBeDisabled();

    fireEvent.change(screen.getByLabelText(/Optional Reason/i), {
      target: { value: 'Traveling abroad' },
    });
    fireEvent.click(screen.getByRole('checkbox'));
    expect(submitBtn).toBeEnabled();

    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(client.withdrawFromEvent).toHaveBeenCalledWith('evt-1', {
        reason: 'Traveling abroad',
      });
    });
    expect(await screen.findByText(/You Have Left Studio Swap/i)).toBeInTheDocument();
    expect(onWithdrawn).toHaveBeenCalledTimes(1);
  });

  it('blocks withdrawal when event is completed', () => {
    const client = {
      withdrawFromEvent: vi.fn(),
    } as unknown as WishlistApiClient;

    render(
      <WithdrawConfirmation
        eventId="evt-1"
        eventName="Past Swap"
        eventStatus="COMPLETED"
        apiClient={client}
      />
    );

    expect(screen.getByRole('alert')).toHaveTextContent(/already completed/i);
    expect(
      screen.queryByRole('button', { name: /Confirm Withdrawal/i })
    ).not.toBeInTheDocument();
  });
});
