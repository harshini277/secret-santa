import type { WishlistFormErrors, WishlistInput } from './types';

export const WISHLIST_LIMITS = {
  maxItemsPerList: 20,
  maxGiftPreferenceLength: 120,
  maxTagLength: 60,
  maxNotesLength: 1000,
  maxWithdrawReasonLength: 300,
} as const;

export function normalizeStringList(items: string[]): string[] {
  return items.map((item) => item.trim()).filter((item) => item.length > 0);
}

export function validateWishlistInput(input: WishlistInput): WishlistFormErrors {
  const errors: WishlistFormErrors = {};

  if (input.giftPreferences.length > WISHLIST_LIMITS.maxItemsPerList) {
    errors.giftPreferences = `You can add at most ${WISHLIST_LIMITS.maxItemsPerList} gift preferences.`;
  } else {
    const tooLong = input.giftPreferences.find(
      (item) => item.trim().length > WISHLIST_LIMITS.maxGiftPreferenceLength
    );
    if (tooLong) {
      errors.giftPreferences = `Each gift preference must be ${WISHLIST_LIMITS.maxGiftPreferenceLength} characters or fewer.`;
    }
  }

  if (input.hobbies.length > WISHLIST_LIMITS.maxItemsPerList) {
    errors.hobbies = `You can add at most ${WISHLIST_LIMITS.maxItemsPerList} hobbies.`;
  } else {
    const tooLong = input.hobbies.find(
      (item) => item.trim().length > WISHLIST_LIMITS.maxTagLength
    );
    if (tooLong) {
      errors.hobbies = `Each hobby must be ${WISHLIST_LIMITS.maxTagLength} characters or fewer.`;
    }
  }

  if (input.interests.length > WISHLIST_LIMITS.maxItemsPerList) {
    errors.interests = `You can add at most ${WISHLIST_LIMITS.maxItemsPerList} interests.`;
  } else {
    const tooLong = input.interests.find(
      (item) => item.trim().length > WISHLIST_LIMITS.maxTagLength
    );
    if (tooLong) {
      errors.interests = `Each interest must be ${WISHLIST_LIMITS.maxTagLength} characters or fewer.`;
    }
  }

  if (input.notes.trim().length > WISHLIST_LIMITS.maxNotesLength) {
    errors.notes = `Notes must be ${WISHLIST_LIMITS.maxNotesLength} characters or fewer.`;
  }

  return errors;
}

export function validateWithdrawReason(reason: string): string | null {
  if (reason.trim().length > WISHLIST_LIMITS.maxWithdrawReasonLength) {
    return `Reason must be ${WISHLIST_LIMITS.maxWithdrawReasonLength} characters or fewer.`;
  }
  return null;
}
