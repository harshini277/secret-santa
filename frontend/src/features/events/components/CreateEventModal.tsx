import React, { useState } from 'react';
import { normalizeApiError } from '../api/eventsApi';
import type { CreateEventPayload, SecretSantaEvent } from '../types/event';
import { EventForm } from './EventForm';

export interface CreateEventModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreate: (payload: CreateEventPayload) => Promise<SecretSantaEvent>;
  onCreated?: (created: SecretSantaEvent) => void;
}

export const CreateEventModal: React.FC<CreateEventModalProps> = ({
  isOpen,
  onClose,
  onCreate,
  onCreated,
}) => {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  if (!isOpen) {
    return null;
  }

  const handleCreate = async (payload: CreateEventPayload) => {
    setIsSubmitting(true);
    setServerError(null);
    try {
      const created = await onCreate(payload);
      onCreated?.(created);
      onClose();
    } catch (err) {
      setServerError(normalizeApiError(err).message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-event-modal-title"
    >
      <div className="santa-card santa-animate-in w-full max-w-xl rounded-2xl p-6">
        <div className="mb-5 flex items-start justify-between gap-4 border-b border-amber-400/20 pb-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-amber-300">
              Host a Gift Exchange
            </p>
            <h2 id="create-event-modal-title" className="mt-1 text-xl font-bold text-amber-50">
              Create Secret Santa Event
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close create event modal"
            className="rounded-lg p-1.5 text-amber-200/75 hover:bg-emerald-900/70 hover:text-amber-50"
          >
            ✕
          </button>
        </div>

        <EventForm
          submitLabel="Create Event & Generate Invite"
          submittingLabel="Creating Event..."
          isSubmitting={isSubmitting}
          serverError={serverError}
          onCancel={onClose}
          onSubmit={handleCreate}
        />
      </div>
    </div>
  );
};
