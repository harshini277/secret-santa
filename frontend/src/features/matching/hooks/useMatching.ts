import { useCallback, useEffect, useState } from "react";

import { MatchingApiError } from "../api/matchingApi";
import type {
  GenerateDrawResponse,
  MatchingApiClient,
  MyAssignmentResponse,
} from "../types";

export interface UseMatchingOptions {
  eventId: string;
  api: MatchingApiClient;
}

export interface UseMatchingResult {
  data: MyAssignmentResponse | null;
  isLoading: boolean;
  isGenerating: boolean;
  error: string | null;
  generateError: string | null;
  refresh: () => Promise<void>;
  triggerGenerate: () => Promise<GenerateDrawResponse | null>;
  clearErrors: () => void;
}

export function useMatching({ eventId, api }: UseMatchingOptions): UseMatchingResult {
  const [data, setData] = useState<MyAssignmentResponse | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [generateError, setGenerateError] = useState<string | null>(null);

  const loadState = useCallback(
    async (signal?: AbortSignal) => {
      setIsLoading(true);
      setError(null);
      try {
        const result = await api.getMyAssignment(eventId, signal);
        if (!signal?.aborted) {
          setData(result);
        }
      } catch (err) {
        if (signal?.aborted) {
          return;
        }
        const message =
          err instanceof MatchingApiError || err instanceof Error
            ? err.message
            : "Unable to load Secret Santa matching status.";
        setError(message);
      } finally {
        if (!signal?.aborted) {
          setIsLoading(false);
        }
      }
    },
    [api, eventId],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadState(controller.signal);
    return () => {
      controller.abort();
    };
  }, [loadState]);

  const refresh = useCallback(async () => {
    await loadState();
  }, [loadState]);

  const triggerGenerate = useCallback(async (): Promise<GenerateDrawResponse | null> => {
    setIsGenerating(true);
    setGenerateError(null);
    try {
      const response = await api.generateAssignments(eventId);
      await loadState();
      return response;
    } catch (err) {
      const message =
        err instanceof MatchingApiError || err instanceof Error
          ? err.message
          : "Failed to generate Secret Santa assignments.";
      setGenerateError(message);
      return null;
    } finally {
      setIsGenerating(false);
    }
  }, [api, eventId, loadState]);

  const clearErrors = useCallback(() => {
    setError(null);
    setGenerateError(null);
  }, []);

  return {
    data,
    isLoading,
    isGenerating,
    error,
    generateError,
    refresh,
    triggerGenerate,
    clearErrors,
  };
}
