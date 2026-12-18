/**
 * Feature types re-exported from centralized contracts plus API client config.
 */

export type {
  ApiErrorBody,
  ApiErrorDetail,
  AssignmentNotification,
  EventStatus,
  MarkNotificationReadResponse,
  NotificationListResponse,
  NotificationType,
  ParticipantStatus,
  ReassignmentStrategy,
  RecipientWishlistView,
  WishlistDashboardResponse,
  WishlistInput,
  WishlistRecord,
  WithdrawRequest,
  WithdrawResponse,
} from '../../../../contracts/types';

export interface WishlistApiConfig {
  /** Base URL for wishlist & dropout endpoints (e.g. https://xxx.execute-api.region.amazonaws.com). */
  apiBaseUrl: string;
  /**
   * Independent base URL for notification endpoints so this feature does not
   * depend on another member's internal Lambda deployment. Defaults to apiBaseUrl.
   */
  notificationsBaseUrl?: string;
  /** Returns the current user's Cognito JWT token (or null if signed out). */
  getAuthToken: () => Promise<string | null> | string | null;
  /** Optional fetch implementation override for testing. */
  fetchImpl?: typeof fetch;
}

export interface WishlistFormErrors {
  giftPreferences?: string;
  hobbies?: string;
  interests?: string;
  notes?: string;
  form?: string;
}
