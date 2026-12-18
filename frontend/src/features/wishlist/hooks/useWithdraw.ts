import { useCallback, useState } from 'react';
import type { WishlistApiClient } from '../api';
import type { WithdrawResponse } from '../types';

export interface UseWithdrawResult {
  submitting: boolean;
  error: string | null;
  result: WithdrawResponse | null;
  withdraw: (reason?: string) => Promise<WithdrawResponse>;
  resetError: () => void;
}

export function useWithdraw(
  eventId: string,
  client: WishlistApiClient
): UseWithdrawResult {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<WithdrawResponse | null>(null);

  const withdraw = useCallback(
    async (reason?: string) => {
      setSubmitting(true);
      setError(null);
      try {
        const trimmed = reason?.trim();
        const response = await client.withdrawFromEvent(
          eventId,
          trimmed ? { reason: trimmed } : {}
        );
        setResult(response);
        return response;
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Unable to process withdrawal.';
        setError(message);
        throw err;
      } finally {
        setSubmitting(false);
      }
    },
    [client, eventId]
  );

  const resetError = useCallback(() => setError(null), []);

  return { submitting, error, result, withdraw, resetError };
}
