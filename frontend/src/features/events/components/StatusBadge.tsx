import React from 'react';
import type { EventStatus } from '../types/event';
import { EVENT_STATUS_META } from '../utils/eventUtils';

export interface StatusBadgeProps {
  status: EventStatus;
  showDescription?: boolean;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status, showDescription = false }) => {
  const meta = EVENT_STATUS_META[status];

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold tracking-wide ${meta.badgeClass}`}
      title={meta.description}
    >
      <span className={`h-2 w-2 rounded-full ${meta.dotClass}`} aria-hidden="true" />
      <span>{status}</span>
      {showDescription && <span className="font-normal opacity-80">· {meta.label}</span>}
    </span>
  );
};
