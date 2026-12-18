import { useCallback, useEffect, useMemo, useState } from 'react';
import { createEventsApi, normalizeApiError } from '../api/eventsApi';
import type {
  CommonApiClient,
  CreateEventPayload,
  JoinEventPayload,
  LeaveEventResponse,
  SecretSantaEvent,
  UpdateEventPayload,
} from '../types/event';

export function useEventsList(apiClient: CommonApiClient) {
  const api = useMemo(() => createEventsApi(apiClient), [apiClient]);
  const [events, setEvents] = useState<SecretSantaEvent[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const list = await api.listEvents();
      setEvents(list);
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setIsLoading(false);
    }
  }, [api]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const createEvent = useCallback(
    async (payload: CreateEventPayload): Promise<SecretSantaEvent> => {
      const created = await api.createEvent(payload);
      setEvents((prev) => [created, ...prev.filter((e) => e.eventId !== created.eventId)]);
      return created;
    },
    [api]
  );

  const joinEvent = useCallback(
    async (eventId: string | null, payload: JoinEventPayload): Promise<SecretSantaEvent> => {
      const joined = await api.joinEvent(eventId, payload);
      setEvents((prev) => [joined, ...prev.filter((e) => e.eventId !== joined.eventId)]);
      return joined;
    },
    [api]
  );

  return {
    events,
    isLoading,
    error,
    refresh,
    createEvent,
    joinEvent,
  };
}

export function useEventDetails(apiClient: CommonApiClient, eventId: string) {
  const api = useMemo(() => createEventsApi(apiClient), [apiClient]);
  const [event, setEvent] = useState<SecretSantaEvent | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [isMutating, setIsMutating] = useState<boolean>(false);

  const refresh = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const fetched = await api.getEvent(eventId);
      setEvent(fetched);
    } catch (err) {
      setError(normalizeApiError(err).message);
      setEvent(null);
    } finally {
      setIsLoading(false);
    }
  }, [api, eventId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const updateEvent = useCallback(
    async (payload: UpdateEventPayload): Promise<SecretSantaEvent> => {
      setIsMutating(true);
      try {
        const updated = await api.updateEvent(eventId, payload);
        setEvent(updated);
        return updated;
      } finally {
        setIsMutating(false);
      }
    },
    [api, eventId]
  );

  const leaveEvent = useCallback(async (): Promise<LeaveEventResponse> => {
    setIsMutating(true);
    try {
      return await api.leaveEvent(eventId);
    } finally {
      setIsMutating(false);
    }
  }, [api, eventId]);

  return {
    event,
    isLoading,
    isMutating,
    error,
    refresh,
    updateEvent,
    leaveEvent,
  };
}
