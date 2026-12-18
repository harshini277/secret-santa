import React, { useState } from 'react';
import { normalizeApiError } from '../api/eventsApi';
import type {
  CreateEventPayload,
  EventStatus,
  SecretSantaEvent,
  UpdateEventPayload,
} from '../types/event';
import { eventToFormValues } from '../utils/eventUtils';
import { EventForm } from './EventForm';

export interface OrganizerSettingsPanelProps {
  event: SecretSantaEvent;
  isMutating: boolean;
  onUpdateEvent: (payload: UpdateEventPayload) => Promise<SecretSantaEvent>;
}

export const OrganizerSettingsPanel: React.FC<OrganizerSettingsPanelProps> = ({
  event,
  isMutating,
  onUpdateEvent,
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const isLocked = event.status === 'DRAWN' || event.status === 'COMPLETED';
  const canMarkReady = event.status === 'OPEN' && event.participantCount >= 3;

  const handleSaveDetails = async (payload: CreateEventPayload) => {
    setError(null);
    setSuccessMsg(null);
    try {
      await onUpdateEvent(payload);
      setIsEditing(false);
      setSuccessMsg('Event settings updated.');
    } catch (err) {
      setError(normalizeApiError(err).message);
    }
  };

  const handleStatusChange = async (nextStatus: EventStatus) => {
    setError(null);
    setSuccessMsg(null);
    try {
      await onUpdateEvent({ status: nextStatus });
      setSuccessMsg(`Event status updated to ${nextStatus}.`);
    } catch (err) {
      setError(normalizeApiError(err).message);
    }
  };

  return (
    <div className="santa-card rounded-2xl p-5" data-testid="organizer-settings-panel">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-400/15 pb-3">
        <div>
          <h3 className="text-base font-bold text-amber-50">Organizer Controls</h3>
          <p className="text-xs text-emerald-100/75">
            Update gift exchange rules or advance event readiness.
          </p>
        </div>

        {!isLocked && !isEditing && (
          <button
            type="button"
            onClick={() => {
              setError(null);
              setSuccessMsg(null);
              setIsEditing(true);
            }}
            className="rounded-xl border border-amber-300/40 px-3.5 py-1.5 text-xs font-semibold text-amber-100 hover:bg-emerald-900/70"
          >
            Edit Event Details
          </button>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-red-400/50 bg-red-950/70 px-4 py-2.5 text-xs text-rose-100"
        >
          {error}
        </div>
      )}

      {successMsg && (
        <div
          role="status"
          className="mt-4 rounded-xl border border-emerald-400/40 bg-emerald-900/50 px-4 py-2.5 text-xs text-emerald-100"
        >
          {successMsg}
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-3">
        {event.status === 'OPEN' && (
          <button
            type="button"
            disabled={!canMarkReady || isMutating}
            onClick={() => void handleStatusChange('READY')}
            className="santa-gold-btn rounded-xl px-4 py-2 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-50"
          >
            Mark Event READY for Draw
          </button>
        )}
        {event.status === 'OPEN' && !canMarkReady && (
          <span className="text-xs text-amber-200/80">
            At least 3 participants are required before marking READY.
          </span>
        )}
        {event.status === 'READY' && (
          <button
            type="button"
            disabled={isMutating}
            onClick={() => void handleStatusChange('OPEN')}
            className="rounded-xl border border-amber-300/40 px-4 py-2 text-xs font-semibold text-amber-100 hover:bg-emerald-900/70 disabled:opacity-50"
          >
            Re-open Invites (OPEN)
          </button>
        )}
        {event.status === 'DRAWN' && (
          <button
            type="button"
            disabled={isMutating}
            onClick={() => void handleStatusChange('COMPLETED')}
            className="santa-gold-btn rounded-xl px-4 py-2 text-xs font-semibold disabled:opacity-50"
          >
            Mark Exchange COMPLETED
          </button>
        )}
        {event.status === 'COMPLETED' && (
          <span className="text-xs text-emerald-100/75">
            This gift exchange has been completed. Settings are archived.
          </span>
        )}
      </div>

      {isEditing && !isLocked && (
        <div className="mt-5 border-t border-amber-400/15 pt-5">
          <EventForm
            initialValues={eventToFormValues(event)}
            minParticipants={Math.max(3, event.participantCount)}
            submitLabel="Save Changes"
            submittingLabel="Saving Changes..."
            isSubmitting={isMutating}
            serverError={error}
            onCancel={() => setIsEditing(false)}
            onSubmit={handleSaveDetails}
          />
        </div>
      )}
    </div>
  );
};
