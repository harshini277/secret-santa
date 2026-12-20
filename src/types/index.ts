export type AuthMode = 'local' | 'cognito';

export type EventStatus = 'OPEN' | 'MATCHED' | 'CLOSED';

export type GiftStatus = 'NOT_STARTED' | 'PURCHASED' | 'READY' | 'DELIVERED';

export type CurrencyCode = 'USD' | 'EUR' | 'GBP' | 'INR' | 'CAD' | 'AUD';

export type WishlistPriority = 'LOW' | 'MEDIUM' | 'HIGH';

export type RestrictionDirection = 'MUTUAL' | 'ONE_WAY';

export interface MatchProof {
  algorithm: string;
  participantCount: number;
  solveTimeMs: number;
  backtrackSteps: number;
  cycleCount: number;
  cycleLengths: number[];
  singleCycleRequired: boolean;
  singleCycleSatisfied: boolean;
  affinityScore: number;
  restrictionCount: number;
  directedRestrictionCount: number;
  proofHash: string;
  generatedAt: string;
}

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
  tags: string[];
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
  withdrawalRequestedAt?: string | null;
  withdrawalReason?: string;
}

export interface RestrictedPair {
  pairId: string;
  userA: string;
  userB: string;
  direction: RestrictionDirection;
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
    requireSingleCycle: boolean;
    matchVersion: number;
    matchedAt: string | null;
    closedAt: string | null;
    bigRevealAt: string | null;
    lastProof: MatchProof | null;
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
  elfPostCounts?: {
    toRecipient: number;
    fromSanta: number;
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
    tags: string[];
    items: WishlistItem[];
  };
  sharedTags?: string[];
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

export interface ElfNote {
  noteId: string;
  role: 'SANTA' | 'RECIPIENT';
  fromMe: boolean;
  text: string;
  createdAt: string;
}

export interface ElfPostResponse {
  toMyRecipient: ElfNote[];
  fromMySanta: ElfNote[];
  canMessageRecipient: boolean;
  canMessageSanta: boolean;
}

export interface BigRevealEdge {
  giverId: string;
  giverName: string;
  recipientId: string;
  recipientName: string;
  giftStatus: GiftStatus;
  sharedTags: string[];
}

export interface BigRevealSuperlative {
  id: string;
  title: string;
  winnerName: string;
  detail: string;
}

export interface BigRevealResponse {
  bigRevealAt: string;
  proof: MatchProof | null;
  chain: BigRevealEdge[];
  superlatives: BigRevealSuperlative[];
}
