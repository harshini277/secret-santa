import React, { useState } from 'react';
import { EventDetailsPage } from './components/EventDetailsPage';
import { EventsDashboard } from './components/EventsDashboard';
import { JoinEventPage } from './components/JoinEventPage';
import { useEventDetails, useEventsList } from './hooks/useEvents';
import './styles/events.css';
import type { CommonApiClient, EventUserIdentity } from './types/event';

export type EventsView =
  | { kind: 'dashboard' }
  | { kind: 'details'; eventId: string }
  | { kind: 'join'; eventId?: string; inviteCode?: string };

export interface EventsModuleProps {
  apiClient: CommonApiClient;
  currentUser: EventUserIdentity;
  initialView?: EventsView;
}

const EventDetailsRoute: React.FC<{
  apiClient: CommonApiClient;
  currentUser: EventUserIdentity;
  eventId: string;
  onBack: () => void;
  onLeftEvent: () => void;
}> = ({ apiClient, currentUser, eventId, onBack, onLeftEvent }) => {
  const details = useEventDetails(apiClient, eventId);

  return (
    <EventDetailsPage
      event={details.event}
      currentUser={currentUser}
      isLoading={details.isLoading}
      isMutating={details.isMutating}
      error={details.error}
      onBack={onBack}
      onRefresh={details.refresh}
      onUpdateEvent={details.updateEvent}
      onLeaveEvent={details.leaveEvent}
      onLeftEvent={onLeftEvent}
    />
  );
};

function readInitialUrlInvite(): EventsView {
  if (typeof window === 'undefined') {
    return { kind: 'dashboard' };
  }
  const params = new URLSearchParams(window.location.search);
  const code = params.get('code') ?? '';
  const eventId = params.get('eventId') ?? '';
  if (window.location.pathname.includes('/events/join') || code) {
    return { kind: 'join', eventId, inviteCode: code };
  }
  return { kind: 'dashboard' };
}

export const EventsModule: React.FC<EventsModuleProps> = ({
  apiClient,
  currentUser,
  initialView,
}) => {
  const [view, setView] = useState<EventsView>(() => initialView ?? readInitialUrlInvite());
  const eventsList = useEventsList(apiClient);

  if (view.kind === 'join') {
    return (
      <JoinEventPage
        initialEventId={view.eventId}
        initialInviteCode={view.inviteCode}
        onJoin={eventsList.joinEvent}
        onJoined={(joined) => setView({ kind: 'details', eventId: joined.eventId })}
        onBack={() => {
          void eventsList.refresh();
          setView({ kind: 'dashboard' });
        }}
      />
    );
  }

  if (view.kind === 'details') {
    return (
      <EventDetailsRoute
        apiClient={apiClient}
        currentUser={currentUser}
        eventId={view.eventId}
        onBack={() => {
          void eventsList.refresh();
          setView({ kind: 'dashboard' });
        }}
        onLeftEvent={() => {
          void eventsList.refresh();
          setView({ kind: 'dashboard' });
        }}
      />
    );
  }

  return (
    <EventsDashboard
      events={eventsList.events}
      currentUser={currentUser}
      isLoading={eventsList.isLoading}
      error={eventsList.error}
      onRefresh={eventsList.refresh}
      onCreateEvent={eventsList.createEvent}
      onSelectEvent={(eventId) => setView({ kind: 'details', eventId })}
      onOpenJoinPage={() => setView({ kind: 'join' })}
    />
  );
};
