import { describe, expect, it, vi } from 'vitest';
import {
  buildInviteLink,
  createEventsApi,
  EventApiError,
  parseInviteInput,
} from '../api/eventsApi';
import type { CommonApiClient, SecretSantaEvent } from '../types/event';

const SAMPLE_EVENT: SecretSantaEvent = {
  eventId: 'evt_abc123',
  name: 'North Pole Gift Swap',
  description: 'Cozy winter exchange',
  budget: 35,
  exchangeDate: '2026-12-24',
  maxParticipants: 10,
  participantCount: 1,
  status: 'OPEN',
  organizerId: 'user-org-1',
  inviteCode: 'SANTA-WXYZ-1234',
  createdAt: '2026-12-01T00:00:00Z',
  updatedAt: '2026-12-01T00:00:00Z',
};

function makeMockClient(): CommonApiClient {
  return {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
  };
}

describe('eventsApi', () => {
  it('calls the common API client for create, get, join, update, and leave', async () => {
    const client = makeMockClient();
    vi.mocked(client.post).mockResolvedValueOnce(SAMPLE_EVENT);
    vi.mocked(client.get).mockResolvedValueOnce(SAMPLE_EVENT);
    vi.mocked(client.patch).mockResolvedValueOnce({ ...SAMPLE_EVENT, budget: 50 });
    vi.mocked(client.post).mockResolvedValueOnce(SAMPLE_EVENT);
    vi.mocked(client.post).mockResolvedValueOnce({
      message: 'You have left the event.',
      eventId: SAMPLE_EVENT.eventId,
      participantCount: 1,
      status: 'OPEN',
    });

    const api = createEventsApi(client);

    const created = await api.createEvent({
      name: SAMPLE_EVENT.name,
      description: SAMPLE_EVENT.description,
      budget: 35,
      exchangeDate: '2026-12-24',
      maxParticipants: 10,
    });
    expect(created.eventId).toBe('evt_abc123');
    expect(client.post).toHaveBeenCalledWith('/events', expect.objectContaining({ budget: 35 }));

    await api.getEvent('evt_abc123');
    expect(client.get).toHaveBeenCalledWith('/events/evt_abc123');

    const updated = await api.updateEvent('evt_abc123', { budget: 50 });
    expect(updated.budget).toBe(50);
    expect(client.patch).toHaveBeenCalledWith('/events/evt_abc123', { budget: 50 });

    await api.joinEvent('evt_abc123', { inviteCode: 'santa-wxyz-1234' });
    expect(client.post).toHaveBeenCalledWith('/events/evt_abc123/join', {
      inviteCode: 'SANTA-WXYZ-1234',
    });

    await api.leaveEvent('evt_abc123');
    expect(client.post).toHaveBeenCalledWith('/events/evt_abc123/leave', {});
  });

  it('normalizes backend error payloads into EventApiError', async () => {
    const client = makeMockClient();
    vi.mocked(client.post).mockRejectedValueOnce({
      response: {
        status: 409,
        data: {
          error: {
            code: 'ALREADY_JOINED',
            message: 'You have already joined this event.',
          },
        },
      },
    });

    const api = createEventsApi(client);

    await expect(
      api.joinEvent('evt_abc123', { inviteCode: 'SANTA-WXYZ-1234' })
    ).rejects.toMatchObject({
      name: 'EventApiError',
      code: 'ALREADY_JOINED',
      status: 409,
      message: 'You have already joined this event.',
    });
    expect(new EventApiError({ code: 'X', message: 'Y' })).toBeInstanceOf(Error);
  });

  it('builds and parses invitation links cleanly', () => {
    const link = buildInviteLink('evt_abc123', 'SANTA-1234-ABCD', 'https://santa.example');
    expect(link).toBe('https://santa.example/events/join?eventId=evt_abc123&code=SANTA-1234-ABCD');

    expect(parseInviteInput(link)).toEqual({
      eventId: 'evt_abc123',
      inviteCode: 'SANTA-1234-ABCD',
    });
    expect(parseInviteInput('santa-9999-zzzz')).toEqual({
      eventId: '',
      inviteCode: 'SANTA-9999-ZZZZ',
    });
  });
});
