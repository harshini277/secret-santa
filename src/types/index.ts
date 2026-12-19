export type AuthMode = 'local' | 'cognito';

export type EventStatus = 'OPEN' | 'MATCHED' | 'CLOSED';

export type GiftStatus = 'NOT_STARTED' | 'PURCHASED' | 'READY' | 'DELIVERED';

export type CurrencyCode = 'USD' | 'EUR' | 'GBP' | 'INR' | 'CAD' | 'AUD';

export type WishlistPriority = 'LOW' | 'MEDIUM' | 'HIGH';

export interface UserProfile {
  userId: string;
  name: string;
  email: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface WishlistItem {
  itemId: string;
  title: string;
  note: string;
  url: string;
  priority: WishlistPriority;
  createdAt?: string;
  updatedAt?: string;
}

export interface Wishlist {
  userId: string;
  preferences: string;
  items: WishlistItem[];
  updatedAt: string | null;
}

export interface EventSummary {
  eventId: string;
  name: string;
  description: string;
  budget: number;
  currency: CurrencyCode;
  exchangeDate: string;
  status: EventStatus;
  joinCode: string;
  participantCount: number;
  isCreator: boolean;
  isParticipant: boolean;
  matchReady: boolean;
  matchRevealed: boolean;
  myGiftStatus: GiftStatus | null;
  rematched?: boolean;
}

export interface PendingAction {
  id: string;
  type: 'READY_TO_MATCH' | 'INVITE_MORE' | 'REVEAL_MATCH' | 'UPDATE_GIFT' | 'ADD_WISHLIST';
  eventId: string | null;
  eventName: string;
  label: string;
}

export interface DashboardData {
  stats: {
    totalEvents: number;
    createdCount: number;
    joinedCount: number;
    upcomingCount: number;
    wishlistItemCount: number;
    pendingCount: number;
  };
  events: EventSummary[];
  upcoming: EventSummary[];
  pendingActions: PendingAction[];
  wishlistSummary: {
    itemCount: number;
    hasPreferences: boolean;
  };
}

export interface EventParticipant {
  userId: string;
  name: string;
  email?: string;
  isOrganizer: boolean;
  joinedAt: string;
  hasWishlist: boolean;
}

export interface RestrictedPair {
  pairId: string;
  userA: string;
  userB: string;
  userAName: string;
  userBName: string;
  createdAt: string;
}

export interface GiftProgressSummary {
  total: number;
  notStarted: number;
  purchased: number;
  ready: number;
  delivered: number;
}

export interface EventDetailResponse {
  event: {
    eventId: string;
    name: string;
    description: string;
    budget: number;
    currency: CurrencyCode;
    exchangeDate: string;
    joinCode: string;
    status: EventStatus;
    creatorId: string;
    creatorName: string;
    matchVersion: number;
    matchedAt: string | null;
    closedAt: string | null;
    createdAt: string;
    updatedAt: string;
  };
  role: {
    isCreator: boolean;
    isParticipant: boolean;
  };
  participants: EventParticipant[];
  restrictedPairs: RestrictedPair[];
  myMatchState: {
    participating: boolean;
    matched: boolean;
    revealed: boolean;
    rematched: boolean;
    giftStatus: GiftStatus | null;
  };
  giftProgressSummary: GiftProgressSummary | null;
}

export interface MyMatchResponse {
  participating: boolean;
  matched: boolean;
  revealed: boolean;
  revealedAt?: string;
  rematched?: boolean;
  giftStatus?: GiftStatus;
  updatedAt?: string;
  recipient?: {
    userId: string;
    name: string;
  };
  recipientWishlist?: {
    preferences: string;
    items: WishlistItem[];
  };
}

export interface DropoutPreview {
  userId: string;
  name: string;
  strategy: 'open_remove' | 'partial' | 'full' | 'impossible';
  canProceed: boolean;
  requiresFullRematchConfirmation: boolean;
  affectedCount: number;
  preservedCount: number;
  message: string;
}
