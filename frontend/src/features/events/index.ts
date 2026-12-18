export { EventsModule } from './EventsModule';
export type { EventsModuleProps, EventsView } from './EventsModule';

export { CreateEventModal } from './components/CreateEventModal';
export { EventCard } from './components/EventCard';
export { EventDetailsPage } from './components/EventDetailsPage';
export { EventForm } from './components/EventForm';
export { EventsDashboard } from './components/EventsDashboard';
export { InviteShareCard } from './components/InviteShareCard';
export { JoinEventPage } from './components/JoinEventPage';
export { OrganizerSettingsPanel } from './components/OrganizerSettingsPanel';
export { ParticipantsList } from './components/ParticipantsList';
export { StatusBadge } from './components/StatusBadge';

export {
  EventApiError,
  buildInviteLink,
  createEventsApi,
  normalizeApiError,
  parseInviteInput,
} from './api/eventsApi';
export { useEventDetails, useEventsList } from './hooks/useEvents';

export type {
  ApiErrorShape,
  CommonApiClient,
  CreateEventPayload,
  EventFormErrors,
  EventFormValues,
  EventParticipant,
  EventStatus,
  EventUserIdentity,
  JoinEventPayload,
  LeaveEventResponse,
  ParticipantRole,
  SecretSantaEvent,
  UpdateEventPayload,
} from './types/event';
