import type { CurrencyCode, EventStatus, GiftStatus, WishlistPriority } from '../types';

export function formatCurrency(amount: number, currency: CurrencyCode = 'USD'): string {
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      maximumFractionDigits: Number.isInteger(amount) ? 0 : 2,
    }).format(amount);
  } catch {
    return `${currency} ${amount}`;
  }
}

export function formatDate(isoDate: string): string {
  if (!isoDate) return 'TBD';
  const date = new Date(isoDate.length === 10 ? `${isoDate}T00:00:00` : isoDate);
  if (Number.isNaN(date.getTime())) return isoDate;
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
}

export function daysUntil(isoDate: string): number | null {
  if (!isoDate) return null;
  const target = new Date(isoDate.length === 10 ? `${isoDate}T00:00:00` : isoDate);
  if (Number.isNaN(target.getTime())) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

export const EVENT_STATUS_LABELS: Record<EventStatus, string> = {
  OPEN: 'Open for Joining',
  MATCHED: 'Matched',
  CLOSED: 'Closed',
};

export const GIFT_STATUS_STEPS: Array<{ value: GiftStatus; label: string; short: string }> = [
  { value: 'NOT_STARTED', label: 'Not Started', short: 'Not Started' },
  { value: 'PURCHASED', label: 'Gift Purchased', short: 'Purchased' },
  { value: 'READY', label: 'Gift Ready', short: 'Ready' },
  { value: 'DELIVERED', label: 'Gift Delivered', short: 'Delivered' },
];

export function giftStatusLabel(status: GiftStatus | null | undefined): string {
  return GIFT_STATUS_STEPS.find((s) => s.value === status)?.label || 'Not Started';
}

export const PRIORITY_LABELS: Record<WishlistPriority, string> = {
  HIGH: 'Most Wished',
  MEDIUM: 'Nice to Have',
  LOW: 'Fun Idea',
};

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const input = document.createElement('textarea');
    input.value = text;
    input.style.position = 'fixed';
    input.style.opacity = '0';
    document.body.appendChild(input);
    input.select();
    try {
      const ok = document.execCommand('copy');
      document.body.removeChild(input);
      return ok;
    } catch {
      document.body.removeChild(input);
      return false;
    }
  }
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'S';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
