import React, { useState } from 'react';
import type {
  CreateEventPayload,
  EventFormErrors,
  EventFormValues,
} from '../types/event';
import { validateEventForm } from '../utils/eventUtils';

export interface EventFormProps {
  initialValues?: EventFormValues;
  minParticipants?: number;
  submitLabel: string;
  submittingLabel?: string;
  isSubmitting?: boolean;
  serverError?: string | null;
  onCancel?: () => void;
  onSubmit: (payload: CreateEventPayload) => Promise<void> | void;
}

const DEFAULT_VALUES: EventFormValues = {
  name: '',
  description: '',
  budget: '35',
  exchangeDate: '',
  maxParticipants: '12',
};

export const EventForm: React.FC<EventFormProps> = ({
  initialValues,
  minParticipants = 3,
  submitLabel,
  submittingLabel = 'Saving...',
  isSubmitting = false,
  serverError = null,
  onCancel,
  onSubmit,
}) => {
  const [values, setValues] = useState<EventFormValues>(initialValues ?? DEFAULT_VALUES);
  const [errors, setErrors] = useState<EventFormErrors>({});

  const updateField = (field: keyof EventFormValues, value: string) => {
    setValues((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: undefined }));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validationErrors = validateEventForm(values, { minParticipants });
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    await onSubmit({
      name: values.name.trim(),
      description: values.description.trim(),
      budget: Number(values.budget),
      exchangeDate: values.exchangeDate.trim(),
      maxParticipants: Number(values.maxParticipants),
    });
  };

  const todayIso = new Date().toISOString().slice(0, 10);

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      {serverError && (
        <div
          role="alert"
          className="rounded-xl border border-red-400/50 bg-red-950/70 px-4 py-3 text-sm text-rose-100"
        >
          {serverError}
        </div>
      )}

      <div>
        <label htmlFor="event-name" className="block text-sm font-medium text-amber-100">
          Event Name
        </label>
        <input
          id="event-name"
          type="text"
          value={values.name}
          onChange={(e) => updateField('name', e.target.value)}
          placeholder="e.g., North Pole Product Team Swap"
          className="mt-1.5 w-full rounded-xl border border-amber-400/30 bg-emerald-950/70 px-3.5 py-2.5 text-sm text-amber-50 placeholder-emerald-300/45 focus:border-amber-300 focus:outline-none focus:ring-2 focus:ring-amber-400/30"
          disabled={isSubmitting}
          required
        />
        {errors.name && <p className="mt-1 text-xs text-rose-300">{errors.name}</p>}
      </div>

      <div>
        <label htmlFor="event-description" className="block text-sm font-medium text-amber-100">
          Event Description
        </label>
        <textarea
          id="event-description"
          rows={3}
          value={values.description}
          onChange={(e) => updateField('description', e.target.value)}
          placeholder="Share theme ideas, shipping rules, or party location..."
          className="mt-1.5 w-full rounded-xl border border-amber-400/30 bg-emerald-950/70 px-3.5 py-2.5 text-sm text-amber-50 placeholder-emerald-300/45 focus:border-amber-300 focus:outline-none focus:ring-2 focus:ring-amber-400/30"
          disabled={isSubmitting}
        />
        {errors.description && <p className="mt-1 text-xs text-rose-300">{errors.description}</p>}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div>
          <label htmlFor="event-budget" className="block text-sm font-medium text-amber-100">
            Gift Budget ($)
          </label>
          <input
            id="event-budget"
            type="number"
            min="1"
            step="0.01"
            value={values.budget}
            onChange={(e) => updateField('budget', e.target.value)}
            className="mt-1.5 w-full rounded-xl border border-amber-400/30 bg-emerald-950/70 px-3.5 py-2.5 text-sm text-amber-50 focus:border-amber-300 focus:outline-none focus:ring-2 focus:ring-amber-400/30"
            disabled={isSubmitting}
            required
          />
          {errors.budget && <p className="mt-1 text-xs text-rose-300">{errors.budget}</p>}
        </div>

        <div>
          <label htmlFor="event-date" className="block text-sm font-medium text-amber-100">
            Exchange Date
          </label>
          <input
            id="event-date"
            type="date"
            min={todayIso}
            value={values.exchangeDate}
            onChange={(e) => updateField('exchangeDate', e.target.value)}
            className="mt-1.5 w-full rounded-xl border border-amber-400/30 bg-emerald-950/70 px-3.5 py-2.5 text-sm text-amber-50 focus:border-amber-300 focus:outline-none focus:ring-2 focus:ring-amber-400/30"
            disabled={isSubmitting}
            required
          />
          {errors.exchangeDate && (
            <p className="mt-1 text-xs text-rose-300">{errors.exchangeDate}</p>
          )}
        </div>

        <div>
          <label htmlFor="event-max-participants" className="block text-sm font-medium text-amber-100">
            Max Participants
          </label>
          <input
            id="event-max-participants"
            type="number"
            min={minParticipants}
            max={500}
            step="1"
            value={values.maxParticipants}
            onChange={(e) => updateField('maxParticipants', e.target.value)}
            className="mt-1.5 w-full rounded-xl border border-amber-400/30 bg-emerald-950/70 px-3.5 py-2.5 text-sm text-amber-50 focus:border-amber-300 focus:outline-none focus:ring-2 focus:ring-amber-400/30"
            disabled={isSubmitting}
            required
          />
          {errors.maxParticipants && (
            <p className="mt-1 text-xs text-rose-300">{errors.maxParticipants}</p>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            disabled={isSubmitting}
            className="rounded-xl border border-amber-200/25 px-4 py-2 text-sm font-medium text-amber-100 hover:bg-emerald-900/60 disabled:opacity-50"
          >
            Cancel
          </button>
        )}
        <button
          type="submit"
          disabled={isSubmitting}
          className="santa-gold-btn rounded-xl px-5 py-2.5 text-sm font-semibold shadow-md disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSubmitting ? submittingLabel : submitLabel}
        </button>
      </div>
    </form>
  );
};
