import React, { useState } from 'react';
import type { WishlistFormErrors, WishlistInput, WishlistRecord } from '../types';
import {
  WISHLIST_LIMITS,
  normalizeStringList,
  validateWishlistInput,
} from '../validation';

interface TagInputSectionProps {
  id: string;
  label: string;
  hint: string;
  placeholder: string;
  items: string[];
  maxLength: number;
  error?: string;
  disabled?: boolean;
  chipClassName: string;
  onAdd: (value: string) => void;
  onRemove: (index: number) => void;
}

const TagInputSection: React.FC<TagInputSectionProps> = ({
  id,
  label,
  hint,
  placeholder,
  items,
  maxLength,
  error,
  disabled,
  chipClassName,
  onAdd,
  onRemove,
}) => {
  const [draft, setDraft] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  const handleAdd = () => {
    const trimmed = draft.trim();
    if (!trimmed) return;
    if (trimmed.length > maxLength) {
      setLocalError(`Must be ${maxLength} characters or fewer.`);
      return;
    }
    if (items.length >= WISHLIST_LIMITS.maxItemsPerList) {
      setLocalError(`Maximum of ${WISHLIST_LIMITS.maxItemsPerList} items reached.`);
      return;
    }
    if (items.some((item) => item.toLowerCase() === trimmed.toLowerCase())) {
      setLocalError('Already added to this list.');
      return;
    }
    setLocalError(null);
    onAdd(trimmed);
    setDraft('');
  };

  const displayError = error || localError;

  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-sm font-semibold text-[#143627]">
          {label}
        </label>
        <span className="text-xs text-[#143627]/60">
          {items.length}/{WISHLIST_LIMITS.maxItemsPerList}
        </span>
      </div>
      <p className="text-xs text-[#143627]/70">{hint}</p>

      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          id={id}
          type="text"
          value={draft}
          disabled={disabled}
          maxLength={maxLength + 10}
          placeholder={placeholder}
          onChange={(e) => {
            setDraft(e.target.value);
            if (localError) setLocalError(null);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleAdd();
            }
          }}
          className="flex-1 rounded-xl border border-[#143627]/20 bg-white px-4 py-2.5 text-sm text-[#143627] placeholder:text-[#143627]/40 transition focus:border-[#C89B3C] focus:outline-none focus:ring-2 focus:ring-[#C89B3C]/30 disabled:opacity-60"
        />
        <button
          type="button"
          onClick={handleAdd}
          disabled={disabled || !draft.trim()}
          className="rounded-xl bg-[#143627] px-5 py-2.5 text-sm font-medium text-[#FAF6EC] transition hover:bg-[#1D4A35] focus:outline-none focus:ring-2 focus:ring-[#C89B3C]/50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Add
        </button>
      </div>

      {items.length > 0 && (
        <ul className="flex flex-wrap gap-2 pt-1" aria-label={label}>
          {items.map((item, idx) => (
            <li
              key={`${item}-${idx}`}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition duration-200 ${chipClassName}`}
            >
              <span>{item}</span>
              <button
                type="button"
                disabled={disabled}
                onClick={() => onRemove(idx)}
                aria-label={`Remove ${item}`}
                className="rounded-full p-0.5 transition hover:bg-black/10 focus:outline-none"
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}

      {displayError && (
        <p role="alert" className="text-xs font-medium text-[#8E2E2B]">
          {displayError}
        </p>
      )}
    </div>
  );
};

export interface WishlistFormProps {
  initialWishlist: WishlistRecord | null;
  saving?: boolean;
  readOnly?: boolean;
  onSubmit: (input: WishlistInput) => Promise<void>;
  onCancel?: () => void;
}

export const WishlistForm: React.FC<WishlistFormProps> = ({
  initialWishlist,
  saving = false,
  readOnly = false,
  onSubmit,
  onCancel,
}) => {
  const [giftPreferences, setGiftPreferences] = useState<string[]>(
    initialWishlist?.giftPreferences ?? []
  );
  const [hobbies, setHobbies] = useState<string[]>(initialWishlist?.hobbies ?? []);
  const [interests, setInterests] = useState<string[]>(
    initialWishlist?.interests ?? []
  );
  const [notes, setNotes] = useState<string>(initialWishlist?.notes ?? '');
  const [errors, setErrors] = useState<WishlistFormErrors>({});

  const isEditing = Boolean(initialWishlist);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly || saving) return;

    const candidate: WishlistInput = {
      giftPreferences: normalizeStringList(giftPreferences),
      hobbies: normalizeStringList(hobbies),
      interests: normalizeStringList(interests),
      notes: notes.trim(),
    };

    const validationErrors = validateWishlistInput(candidate);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setErrors({});
    try {
      await onSubmit(candidate);
    } catch (err) {
      setErrors({
        form: err instanceof Error ? err.message : 'Unable to save wishlist.',
      });
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-6 rounded-2xl border border-[#C89B3C]/30 bg-[#FAF6EC] p-6 shadow-sm transition-all duration-300"
      noValidate
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#143627]/10 pb-4">
        <div>
          <h2 className="font-serif text-xl font-semibold text-[#143627]">
            {isEditing ? 'Edit Your Wishlist' : 'Create Your Wishlist'}
          </h2>
          <p className="mt-1 text-sm text-[#143627]/70">
            Only your assigned Secret Santa giver can view this after the draw.
          </p>
        </div>
        {isEditing && (
          <span className="rounded-full border border-[#C89B3C]/50 bg-[#C89B3C]/15 px-3 py-1 text-xs font-medium text-[#143627]">
            Version {initialWishlist?.version}
          </span>
        )}
      </div>

      <TagInputSection
        id="gift-preferences-input"
        label="Gift Preferences"
        hint="Specific gift ideas, sizes, favorite treats, or cozy essentials."
        placeholder="e.g., Pour-over coffee kit, wool scarf..."
        items={giftPreferences}
        maxLength={WISHLIST_LIMITS.maxGiftPreferenceLength}
        error={errors.giftPreferences}
        disabled={saving || readOnly}
        chipClassName="bg-[#143627]/10 text-[#143627] border border-[#143627]/20"
        onAdd={(val) => setGiftPreferences((prev) => [...prev, val])}
        onRemove={(idx) =>
          setGiftPreferences((prev) => prev.filter((_, i) => i !== idx))
        }
      />

      <TagInputSection
        id="hobbies-input"
        label="Favourite Hobbies"
        hint="Activities you love spending your weekends on."
        placeholder="e.g., Baking, hiking, photography..."
        items={hobbies}
        maxLength={WISHLIST_LIMITS.maxTagLength}
        error={errors.hobbies}
        disabled={saving || readOnly}
        chipClassName="bg-[#C89B3C]/20 text-[#143627] border border-[#C89B3C]/40"
        onAdd={(val) => setHobbies((prev) => [...prev, val])}
        onRemove={(idx) => setHobbies((prev) => prev.filter((_, i) => i !== idx))}
      />

      <TagInputSection
        id="interests-input"
        label="Interests & Themes"
        hint="Books, music, aesthetics, games, or causes you enjoy."
        placeholder="e.g., Sci-fi novels, botanical prints..."
        items={interests}
        maxLength={WISHLIST_LIMITS.maxTagLength}
        error={errors.interests}
        disabled={saving || readOnly}
        chipClassName="bg-[#8E2E2B]/10 text-[#8E2E2B] border border-[#8E2E2B]/25"
        onAdd={(val) => setInterests((prev) => [...prev, val])}
        onRemove={(idx) =>
          setInterests((prev) => prev.filter((_, i) => i !== idx))
        }
      />

      <div className="space-y-2">
        <div className="flex items-baseline justify-between">
          <label
            htmlFor="wishlist-notes"
            className="text-sm font-semibold text-[#143627]"
          >
            Extra Notes & Allergies
          </label>
          <span className="text-xs text-[#143627]/60">
            {notes.length}/{WISHLIST_LIMITS.maxNotesLength}
          </span>
        </div>
        <textarea
          id="wishlist-notes"
          rows={4}
          value={notes}
          disabled={saving || readOnly}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Color preferences, dietary notes, or anything your Secret Santa should know..."
          className="w-full rounded-xl border border-[#143627]/20 bg-white px-4 py-3 text-sm text-[#143627] placeholder:text-[#143627]/40 transition focus:border-[#C89B3C] focus:outline-none focus:ring-2 focus:ring-[#C89B3C]/30 disabled:opacity-60"
        />
        {errors.notes && (
          <p role="alert" className="text-xs font-medium text-[#8E2E2B]">
            {errors.notes}
          </p>
        )}
      </div>

      {errors.form && (
        <div
          role="alert"
          className="rounded-xl border border-[#8E2E2B]/30 bg-[#8E2E2B]/10 px-4 py-3 text-sm text-[#8E2E2B]"
        >
          {errors.form}
        </div>
      )}

      {!readOnly && (
        <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
          {onCancel && (
            <button
              type="button"
              disabled={saving}
              onClick={onCancel}
              className="rounded-xl border border-[#143627]/25 px-5 py-2.5 text-sm font-medium text-[#143627] transition hover:bg-[#143627]/5 disabled:opacity-50"
            >
              Cancel
            </button>
          )}
          <button
            type="submit"
            disabled={saving}
            className="rounded-xl bg-[#8E2E2B] px-6 py-2.5 text-sm font-semibold text-[#FAF6EC] shadow-sm transition hover:bg-[#A63A37] focus:outline-none focus:ring-2 focus:ring-[#C89B3C]/60 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {saving
              ? 'Saving...'
              : isEditing
                ? 'Save Changes'
                : 'Save Wishlist'}
          </button>
        </div>
      )}
    </form>
  );
};
