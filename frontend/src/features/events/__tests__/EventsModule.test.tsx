import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { EventsModule } from '../EventsModule';
import type { CommonApiClient, EventUserIdentity, SecretSantaEvent } from '../types/event';

const ORGANIZER: EventUserIdentity = {
  userId: 'user-organizer-1',
  displayName: 'Clara Organizer',
  email: 'clara@northpole.example',
};

const FRIEND: EventUserIdentity = {
  userId: 'user-friend-2',
  displayName: 'Buddy Elf',
  email: 'buddy@northpole.example',
};

function makeEvent(overrides: Partial<SecretSantaEvent> = {}): SecretSantaEvent {
  return {
    eventId: 'evt_holiday_1',
    name: 'Winter Workshop Swap',
    description: 'Warm socks and mugs',
    budget: 30,
    exchangeDate: '2099-12-24',
    maxParticipants: 8,
    participantCount: 2,
    status: 'OPEN',
    organizerId: ORGANIZER.userId,
    inviteCode: 'SANTA-2026-GIFT',
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
    participants: [
      {
        eventId: 'evt_holiday_1',
        userId: ORGANIZER.userId,
        displayName: 'Clara Organizer',
        email: 'clara@northpole.example',
        role: 'ORGANIZER',
        joinedAt: '2026-12-01T00:00:00Z',
      },
      {
        eventId: 'evt_holiday_1',
        userId: FRIEND.userId,
        displayName: 'Buddy Elf',
        email: 'buddy@northpole.example',
        role: 'PARTICIPANT',
        joinedAt: '2026-12-02T00:00:00Z',
      },
    ],
    ...overrides,
  };
}

describe('EventsModule', () => {
  it('renders dashboard and creates a new event via the form', async () => {
    const existing = makeEvent();
    const created = makeEvent({
      eventId: 'evt_new_2',
      name: 'Studio Secret Santa',
      budget: 45,
      inviteCode: 'SANTA-NEW2-CODE',
      participantCount: 1,
      participants: [existing.participants![0]],
    });

    const apiClient: CommonApiClient = {
      get: vi.fn().mockImplementation(async (url: string) => {
        if (url === '/events') return { events: [existing] };
        if (url === '/events/evt_new_2') return created;
        throw new Error(`Unexpected GET ${url}`);
      }),
      post: vi.fn().mockResolvedValueOnce(created),
      patch: vi.fn(),
    };

    render(<EventsModule apiClient={apiClient} currentUser={ORGANIZER} />);

    expect(await screen.findByText('Winter Workshop Swap')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '+ Create Event' }));

    fireEvent.change(screen.getByLabelText('Event Name'), {
      target: { value: 'Studio Secret Santa' },
    });
    fireEvent.change(screen.getByLabelText('Event Description'), {
      target: { value: 'Festive team gifts' },
    });
    fireEvent.change(screen.getByLabelText('Gift Budget ($)'), {
      target: { value: '45' },
    });
    fireEvent.change(screen.getByLabelText('Exchange Date'), {
      target: { value: '2099-12-24' },
    });
    fireEvent.change(screen.getByLabelText('Max Participants'), {
      target: { value: '10' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Create Event & Generate Invite' }));

    await waitFor(() => {
      expect(apiClient.post).toHaveBeenCalledWith('/events', {
        name: 'Studio Secret Santa',
        description: 'Festive team gifts',
        budget: 45,
        exchangeDate: '2099-12-24',
        maxParticipants: 10,
      });
    });

    expect(await screen.findByTestId('event-invite-code')).toHaveTextContent('SANTA-NEW2-CODE');
  });

  it('handles join flow and surfaces duplicate join errors', async () => {
    const joinedEvent = makeEvent({ participantCount: 3 });

    const apiClient: CommonApiClient = {
      get: vi.fn().mockImplementation(async (url: string) => {
        if (url === '/events') return { events: [] };
        if (url === `/events/${joinedEvent.eventId}`) return joinedEvent;
        throw new Error(`Unexpected GET ${url}`);
      }),
      post: vi
        .fn()
        .mockRejectedValueOnce({
          response: {
            status: 409,
            data: {
              error: {
                code: 'ALREADY_JOINED',
                message: 'You have already joined this event.',
              },
            },
          },
        })
        .mockResolvedValueOnce(joinedEvent),
      patch: vi.fn(),
    };

    render(
      <EventsModule
        apiClient={apiClient}
        currentUser={FRIEND}
        initialView={{ kind: 'join', eventId: joinedEvent.eventId, inviteCode: 'SANTA-2026-GIFT' }}
      />
    );

    const joinBtn = await screen.findByRole('button', { name: 'Join Secret Santa Event' });
    fireEvent.click(joinBtn);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'You have already joined this event.'
    );

    fireEvent.click(joinBtn);
    expect(await screen.findByTestId('participants-list')).toBeInTheDocument();
  });

  it('shows organizer settings only to organizer and allows non-organizer to leave', async () => {
    const event = makeEvent();

    const apiClient: CommonApiClient = {
      get: vi.fn().mockImplementation(async (url: string) => {
        if (url === '/events') return { events: [event] };
        if (url === `/events/${event.eventId}`) return event;
        throw new Error(`Unexpected GET ${url}`);
      }),
      post: vi.fn().mockResolvedValue({
        message: 'You have left the event.',
        eventId: event.eventId,
        participantCount: 1,
        status: 'OPEN',
      }),
      patch: vi.fn().mockResolvedValue({ ...event, budget: 60 }),
    };

    // Organizer view sees OrganizerSettingsPanel and no Leave button
    const { unmount } = render(
      <EventsModule
        apiClient={apiClient}
        currentUser={ORGANIZER}
        initialView={{ kind: 'details', eventId: event.eventId }}
      />
    );

    expect(await screen.findByTestId('organizer-settings-panel')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Leave Event' })).not.toBeInTheDocument();
    unmount();

    // Non-organizer participant cannot see OrganizerSettingsPanel and can leave
    render(
      <EventsModule
        apiClient={apiClient}
        currentUser={FRIEND}
        initialView={{ kind: 'details', eventId: event.eventId }}
      />
    );

    expect(await screen.findByTestId('participants-list')).toBeInTheDocument();
    expect(screen.queryByTestId('organizer-settings-panel')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Leave Event' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm Leave' }));

    await waitFor(() => {
      expect(apiClient.post).toHaveBeenCalledWith(`/events/${event.eventId}/leave`, {});
    });
  });

  it('displays unauthorized error cleanly when accessing an unjoined event', async () => {
    const apiClient: CommonApiClient = {
      get: vi.fn().mockImplementation(async (url: string) => {
        if (url === '/events') return { events: [] };
        throw {
          response: {
            status: 403,
            data: {
              error: {
                code: 'FORBIDDEN',
                message: 'You do not have access to this event.',
              },
            },
          },
        };
      }),
      post: vi.fn(),
      patch: vi.fn(),
    };

    render(
      <EventsModule
        apiClient={apiClient}
        currentUser={FRIEND}
        initialView={{ kind: 'details', eventId: 'evt_private_999' }}
      />
    );

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'You do not have access to this event.'
    );
  });
});
