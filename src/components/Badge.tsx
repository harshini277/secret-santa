import type { EventStatus, GiftStatus, WishlistPriority } from '../types';
import { EVENT_STATUS_LABELS, PRIORITY_LABELS, giftStatusLabel } from '../utils/format';

export function EventStatusBadge({ status }: { status: EventStatus }) {
  const styles: Record<EventStatus, string> = {
    OPEN: 'bg-[#D6B36A]/20 text-[#785915] border-[#D6B36A]/50',
    MATCHED: 'bg-[#245B45]/12 text-[#245B45] border-[#245B45]/30',
    CLOSED: 'bg-[#5F5456]/12 text-[#5F5456] border-[#5F5456]/25',
  };
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold tracking-wide ${styles[status]}`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          status === 'OPEN'
            ? 'bg-[#B88924]'
            : status === 'MATCHED'
              ? 'bg-[#245B45]'
              : 'bg-[#5F5456]'
        }`}
      />
      {EVENT_STATUS_LABELS[status]}
    </span>
  );
}

export function GiftStatusBadge({ status }: { status: GiftStatus }) {
  const styles: Record<GiftStatus, string> = {
    NOT_STARTED: 'bg-[#F8F6F3] text-[#5F5456] border-[#E8E1D7]',
    PURCHASED: 'bg-[#D6B36A]/20 text-[#785915] border-[#D6B36A]/50',
    READY: 'bg-[#B91C2C]/10 text-[#781D2D] border-[#B91C2C]/25',
    DELIVERED: 'bg-[#245B45]/12 text-[#245B45] border-[#245B45]/30',
  };
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${styles[status]}`}
    >
      {giftStatusLabel(status)}
    </span>
  );
}

export function PriorityBadge({ priority }: { priority: WishlistPriority }) {
  const styles: Record<WishlistPriority, string> = {
    HIGH: 'bg-[#B91C2C]/10 text-[#B91C2C] border-[#B91C2C]/25',
    MEDIUM: 'bg-[#D6B36A]/20 text-[#785915] border-[#D6B36A]/40',
    LOW: 'bg-[#245B45]/10 text-[#245B45] border-[#245B45]/25',
  };
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${styles[priority]}`}
    >
      {PRIORITY_LABELS[priority]}
    </span>
  );
}
