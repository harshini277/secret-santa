import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import {
  AlertCircle,
  ExternalLink,
  Heart,
  Loader2,
  Lock,
  Pencil,
  Plus,
  Save,
  Tag,
  Trash2,
} from 'lucide-react';
import { api } from '../services/api';
import { useToast } from '../components/Toast';
import { PriorityBadge } from '../components/Badge';
import { Modal } from '../components/Modal';
import type { Wishlist, WishlistItem, WishlistPriority } from '../types';

const SUGGESTED_TAGS = [
  'coffee',
  'tea',
  'books',
  'cozy',
  'games',
  'plants',
  'baking',
  'chocolate',
  'art',
  'music',
  'tech',
  'outdoors',
  'handmade',
  'stationery',
  'minimal',
];

export function WishlistPage() {
  const toast = useToast();
  const [wishlist, setWishlist] = useState<Wishlist | null>(null);
  const [preferences, setPreferences] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [error, setError] = useState('');

  // Modal state for Add / Edit item
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<WishlistItem | null>(null);
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [url, setUrl] = useState('');
  const [priority, setPriority] = useState<WishlistPriority>('MEDIUM');
  const [savingItem, setSavingItem] = useState(false);
  const [itemError, setItemError] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const res = await api.getMyWishlist();
        if (active) {
          setWishlist(res.wishlist);
          setPreferences(res.wishlist.preferences || '');
          setTags(res.wishlist.tags || []);
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load wishlist.');
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  const openAddModal = () => {
    setEditingItem(null);
    setTitle('');
    setNote('');
    setUrl('');
    setPriority('MEDIUM');
    setItemError('');
    setModalOpen(true);
  };

  const openEditModal = (item: WishlistItem) => {
    setEditingItem(item);
    setTitle(item.title);
    setNote(item.note || '');
    setUrl(item.url || '');
    setPriority(item.priority || 'MEDIUM');
    setItemError('');
    setModalOpen(true);
  };

  const toggleTag = (tag: string) => {
    setTags((prev) => {
      if (prev.includes(tag)) return prev.filter((t) => t !== tag);
      if (prev.length >= 10) {
        toast.info('You can pick up to 10 vibe tags.');
        return prev;
      }
      return [...prev, tag];
    });
  };

  const handleSavePreferences = async (e: FormEvent) => {
    e.preventDefault();
    setSavingPrefs(true);
    try {
      const res = await api.updateMyPreferences(preferences, tags);
      setWishlist(res.wishlist);
      setTags(res.wishlist.tags || []);
      toast.success('Gift preferences & vibe tags saved!');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save preferences.');
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleSaveItem = async (e: FormEvent) => {
    e.preventDefault();
    setItemError('');
    setSavingItem(true);
    try {
      const payload = { title, note, url, priority };
      const res = editingItem
        ? await api.updateWishlistItem(editingItem.itemId, payload)
        : await api.addWishlistItem(payload);
      setWishlist(res.wishlist);
      setModalOpen(false);
      toast.success(editingItem ? 'Wishlist item updated.' : 'Gift idea added!');
    } catch (err) {
      setItemError(err instanceof Error ? err.message : 'Could not save wishlist item.');
    } finally {
      setSavingItem(false);
    }
  };

  const handleDelete = async (itemId: string) => {
    setDeletingId(itemId);
    try {
      const res = await api.deleteWishlistItem(itemId);
      setWishlist(res.wishlist);
      toast.success('Wishlist item removed.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not delete item.');
    } finally {
      setDeletingId(null);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[55vh] items-center justify-center">
        <Loader2 className="h-5 w-5 animate-spin text-[#B91C2C]" />
      </div>
    );
  }

  const items = wishlist?.items || [];

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#245B45]/10 px-3 py-1 text-xs font-semibold text-[#245B45]">
            <Lock className="h-3 w-3" />
            Visible only to your assigned Secret Santa
          </span>
          <h1 className="mt-3 font-display text-3xl font-semibold text-[#781D2D] sm:text-4xl">
            My Wishlist
          </h1>
          <p className="mt-1.5 text-sm text-[#5F5456]">
            Help your Secret Santa nail the perfect surprise with sizes, favorites, and gift ideas.
          </p>
        </div>
        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex items-center gap-2 rounded-full bg-[#B91C2C] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#9F1624]"
        >
          <Plus className="h-4 w-4" />
          Add Gift Idea
        </button>
      </div>

      {error && (
        <div className="mt-6 flex items-center gap-2 rounded-2xl border border-[#B91C2C]/30 bg-[#B91C2C]/8 p-4 text-sm text-[#781D2D]">
          <AlertCircle className="h-4 w-4" />
          {error}
        </div>
      )}

      {/* Preferences Card */}
      <form onSubmit={handleSavePreferences} className="festive-card mt-7 rounded-3xl p-6 sm:p-7">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-xl font-semibold text-[#1F1A1B]">
            Gift Preferences &amp; Notes
          </h2>
          <span className="text-xs text-[#5F5456]">{preferences.length}/600</span>
        </div>
        <p className="mt-1 text-xs text-[#5F5456]">
          Add shirt/shoe sizes, favorite snacks, colors, hobbies, or allergies.
        </p>
        <textarea
          rows={3}
          maxLength={600}
          value={preferences}
          onChange={(e) => setPreferences(e.target.value)}
          placeholder="e.g., Size M sweaters, love dark roast coffee & cozy socks, allergic to peanuts, prefer evergreen or burgundy tones."
          className="mt-4 w-full rounded-2xl border border-[#E8E1D7] bg-[#F8F6F3]/60 px-4 py-3 text-sm focus:border-[#B1202F] focus:bg-white focus:outline-none"
        />

        {/* Vibe / Interest Tags for 2-Opt Affinity Matching */}
        <div className="mt-5 border-t border-dashed border-[#0F2E28]/15 pt-4">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F2E28]">
              <Tag className="h-3.5 w-3.5 text-[#B1202F]" />
              Gift Vibes (helps match you with similar tastes)
            </span>
            <span className="font-mono text-[10px] font-bold text-[#50605B]">
              {tags.length}/10 selected
            </span>
          </div>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {SUGGESTED_TAGS.map((tag) => {
              const selected = tags.includes(tag);
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => toggleTag(tag)}
                  className={`rounded-full border px-3 py-1 font-mono text-[11px] font-bold transition ${
                    selected
                      ? 'border-[#0F2E28] bg-[#0F2E28] text-[#E2BE63] shadow-[1px_2px_0_#E2BE63]'
                      : 'border-[#0F2E28]/18 bg-[#F5EFE2] text-[#50605B] hover:border-[#B1202F] hover:text-[#B1202F]'
                  }`}
                >
                  #{tag}
                </button>
              );
            })}
          </div>
        </div>
        <div className="mt-4 flex justify-end">
          <button
            type="submit"
            disabled={savingPrefs}
            className="inline-flex items-center gap-2 rounded-full bg-[#245B45] px-5 py-2 text-sm font-semibold text-white transition hover:bg-[#1A4332] disabled:opacity-75"
          >
            {savingPrefs ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Save Preferences
          </button>
        </div>
      </form>

      {/* Wishlist Items */}
      <section className="mt-8">
        <h2 className="font-display text-2xl font-semibold text-[#781D2D]">
          Gift Ideas ({items.length})
        </h2>

        {items.length === 0 ? (
          <div className="festive-card mt-4 rounded-3xl p-10 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#B91C2C]/10 text-[#B91C2C]">
              <Heart className="h-5 w-5" />
            </div>
            <h3 className="mt-3 font-display text-lg font-semibold text-[#1F1A1B]">
              Your wishlist is empty
            </h3>
            <p className="mx-auto mt-1 max-w-sm text-sm text-[#5F5456]">
              Add a few thoughtful gift ideas so your Secret Santa doesn&apos;t have to guess!
            </p>
            <button
              type="button"
              onClick={openAddModal}
              className="mt-5 inline-flex items-center gap-2 rounded-full bg-[#B91C2C] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#9F1624]"
            >
              <Plus className="h-4 w-4" />
              Add Your First Gift Idea
            </button>
          </div>
        ) : (
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {items.map((item) => (
              <div
                key={item.itemId}
                className="festive-card flex flex-col justify-between rounded-3xl p-5"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-semibold text-[#1F1A1B]">{item.title}</h3>
                    <PriorityBadge priority={item.priority} />
                  </div>
                  {item.note && (
                    <p className="mt-2 text-sm leading-relaxed text-[#5F5456]">{item.note}</p>
                  )}
                  {item.url && (
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#B91C2C] hover:underline"
                    >
                      Open product link
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
                <div className="mt-4 flex items-center justify-end gap-2 border-t border-[#EAE2D6] pt-3">
                  <button
                    type="button"
                    onClick={() => openEditModal(item)}
                    className="inline-flex items-center gap-1 rounded-full border border-[#E8E1D7] px-3 py-1.5 text-xs font-semibold text-[#5F5456] hover:border-[#D6B36A] hover:text-[#781D2D]"
                  >
                    <Pencil className="h-3 w-3" />
                    Edit
                  </button>
                  <button
                    type="button"
                    disabled={deletingId === item.itemId}
                    onClick={() => handleDelete(item.itemId)}
                    className="inline-flex items-center gap-1 rounded-full border border-[#B91C2C]/25 px-3 py-1.5 text-xs font-semibold text-[#B91C2C] hover:bg-[#B91C2C]/8 disabled:opacity-50"
                  >
                    {deletingId === item.itemId ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Trash2 className="h-3 w-3" />
                    )}
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingItem ? 'Edit Gift Idea' : 'Add Gift Idea'}
        subtitle="Keep suggestions helpful and within your event's gift budget."
      >
        {itemError && (
          <div className="mb-4 rounded-2xl border border-[#B91C2C]/30 bg-[#B91C2C]/8 p-3 text-xs text-[#781D2D]">
            {itemError}
          </div>
        )}
        <form onSubmit={handleSaveItem} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#1F1A1B]">Gift Idea *</label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={100}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Insulated travel coffee mug"
              className="w-full rounded-xl border border-[#E8E1D7] bg-[#F8F6F3]/60 px-4 py-2.5 text-sm focus:border-[#B91C2C] focus:bg-white focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#1F1A1B]">
              Details / Note
            </label>
            <textarea
              rows={2}
              maxLength={300}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Color, size, or edition preference"
              className="w-full rounded-xl border border-[#E8E1D7] bg-[#F8F6F3]/60 px-4 py-2.5 text-sm focus:border-[#B91C2C] focus:bg-white focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#1F1A1B]">
              Optional Link (https://)
            </label>
            <input
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://example.com/item"
              className="w-full rounded-xl border border-[#E8E1D7] bg-[#F8F6F3]/60 px-4 py-2.5 text-sm focus:border-[#B91C2C] focus:bg-white focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#1F1A1B]">Priority</label>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as WishlistPriority)}
              className="w-full rounded-xl border border-[#E8E1D7] bg-[#F8F6F3]/60 px-4 py-2.5 text-sm focus:border-[#B91C2C] focus:bg-white focus:outline-none"
            >
              <option value="HIGH">Most Wished</option>
              <option value="MEDIUM">Nice to Have</option>
              <option value="LOW">Fun Idea</option>
            </select>
          </div>
          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-full border border-[#E8E1D7] px-5 py-2.5 text-sm font-semibold text-[#5F5456] hover:bg-[#F8F6F3]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingItem}
              className="inline-flex items-center gap-2 rounded-full bg-[#B91C2C] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#9F1624] disabled:opacity-75"
            >
              {savingItem && <Loader2 className="h-4 w-4 animate-spin" />}
              {editingItem ? 'Save Changes' : 'Add Item'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
