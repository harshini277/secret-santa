/**
 * Centralized TypeScript contracts shared across frontend modules.
 * Mirrors contracts/api-contracts.md and contracts/dynamodb-schema.md.
 */

export type EventStatus = 'OPEN' | 'MATCHING' | 'MATCHED' | 'COMPLETED';

export type ParticipantStatus = 'ACTIVE' | 'WITHDRAWN';

export type ReassignmentStrategy =
  | 'PRE_DRAW'
  | 'PARTIAL_SPLICE'
  | 'PARTIAL_SWAP'
  | 'FULL_REDRAW'
  | 'EVENT_RESET';

export type NotificationType =
  | 'ASSIGNMENT_CREATED'
  | 'ASSIGNMENT_UPDATED'
  | 'EVENT_REDRAWN'
  | 'EVENT_RESET';

export interface ApiErrorDetail {
  field?: string;
  message: string;
}

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: ApiErrorDetail[];
  };
}

export interface WishlistRecord {
  eventId: string;
  giftPreferences: string[];
  hobbies: string[];
  interests: string[];
  notes: string;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface WishlistInput {
  giftPreferences: string[];
  hobbies: string[];
  interests: string[];
  notes: string;
}

export interface RecipientWishlistView {
  displayName: string;
  wishlist: WishlistRecord | null;
}

export interface WishlistDashboardResponse {
  eventId: string;
  drawStatus: EventStatus;
  myWishlist: WishlistRecord | null;
  recipient: RecipientWishlistView | null;
}

export interface WithdrawRequest {
  reason?: string;
}

export interface WithdrawResponse {
  eventId: string;
  participantStatus: ParticipantStatus;
  eventStatus: EventStatus;
  strategy: ReassignmentStrategy;
  affectedCount: number;
  withdrawnAt: string;
}

export interface AssignmentNotification {
  notificationId: string;
  eventId: string;
  type: NotificationType;
  title: string;
  message: string;
  read: boolean;
  drawId: string | null;
  createdAt: string;
  readAt: string | null;
}

export interface NotificationListResponse {
  eventId: string;
  items: AssignmentNotification[];
  unreadCount: number;
  nextToken: string | null;
}

export interface MarkNotificationReadResponse {
  notificationId: string;
  read: true;
  readAt: string;
}
