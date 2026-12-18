import type {
  EventFormErrors,
  EventFormValues,
  EventStatus,
  SecretSantaEvent,
} from '../types/event';

export interface StatusMeta {
  label: string;
  description: string;
  badgeClass: string;
  dotClass: string;
}

export const EVENT_STATUS_META: Record<EventStatus, StatusMeta> = {
  OPEN: {
    label: 'Open',
    description: 'Accepting friends via invite link or code',
    badgeClass: 'bg-emerald-950/80 text-amber-200 border border-amber-400/40',
    dotClass: 'bg-emerald-400',
  },
  READY: {
    label: 'Ready',
    description: 'Roster locked and ready for Secret Santa draw',
    badgeClass: 'bg-amber-500/15 text-amber-200 border border-amber-400/60',
    dotClass: 'bg-amber-400',
  },
  DRAWN: {
    label: 'Drawn',
    description: 'Secret Santa pairings are live',
    badgeClass: 'bg-red-900/50 text-rose-100 border border-rose-400/50',
    dotClass: 'bg-rose-400',
  },
  COMPLETED: {
    label: 'Completed',
    description: 'Gift exchange wrapped up for the season',
    badgeClass: 'bg-stone-800/80 text-stone-200 border border-stone-400/40',
    dotClass: 'bg-stone-300',
  },
};

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatExchangeDate(isoDate: string): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) {
    return isoDate;
  }
  const [year, month, day] = parts;
  const dateObj = new Date(Date.UTC(year, month - 1, day));
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(dateObj);
}

export function getDaysUntilExchange(isoDate: string, today: Date = new Date()): number {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) {
    return 0;
  }
  const [year, month, day] = parts;
  const targetUtc = Date.UTC(year, month - 1, day);
  const todayUtc = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  return Math.round((targetUtc - todayUtc) / (1000 * 60 * 60 * 24));
}

export function validateEventForm(
  values: EventFormValues,
  options?: { minParticipants?: number; todayIso?: string }
): EventFormErrors {
  const errors: EventFormErrors = {};
  const minParticipants = options?.minParticipants ?? 3;
  const todayIso = options?.todayIso ?? new Date().toISOString().slice(0, 10);

  const trimmedName = values.name.trim();
  if (!trimmedName) {
    errors.name = 'Event name is required.';
  } else if (trimmedName.length < 3 || trimmedName.length > 100) {
    errors.name = 'Event name must be between 3 and 100 characters.';
  }

  if (values.description.trim().length > 1000) {
    errors.description = 'Description cannot exceed 1000 characters.';
  }

  const budgetNum = Number(values.budget);
  if (!values.budget.trim() || Number.isNaN(budgetNum) || !Number.isFinite(budgetNum)) {
    errors.budget = 'Please enter a valid gift budget.';
  } else if (budgetNum <= 0) {
    errors.budget = 'Gift budget must be greater than 0.';
  } else if (budgetNum > 100000) {
    errors.budget = 'Gift budget cannot exceed 100,000.';
  }

  if (!values.exchangeDate.trim()) {
    errors.exchangeDate = 'Exchange date is required.';
  } else if (!/^\d{4}-\d{2}-\d{2}$/.test(values.exchangeDate.trim())) {
    errors.exchangeDate = 'Use YYYY-MM-DD date format.';
  } else if (values.exchangeDate.trim() < todayIso) {
    errors.exchangeDate = 'Exchange date cannot be in the past.';
  }

  const maxNum = Number(values.maxParticipants);
  if (
    !values.maxParticipants.trim() ||
    Number.isNaN(maxNum) ||
    !Number.isInteger(maxNum)
  ) {
    errors.maxParticipants = 'Maximum participants must be a whole number.';
  } else if (maxNum < minParticipants) {
    errors.maxParticipants = `Maximum participants must be at least ${minParticipants}.`;
  } else if (maxNum > 500) {
    errors.maxParticipants = 'Maximum participants cannot exceed 500.';
  }

  return errors;
}

export function eventToFormValues(event: SecretSantaEvent): EventFormValues {
  return {
    name: event.name,
    description: event.description,
    budget: String(event.budget),
    exchangeDate: event.exchangeDate,
    maxParticipants: String(event.maxParticipants),
  };
}
