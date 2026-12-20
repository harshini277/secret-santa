/**
 * Shared REST API router used identically by AWS Lambda (handler.mjs)
 * and the local development HTTP server (local-server.mjs).
 */

import { randomInt, randomUUID } from 'node:crypto';
import {
  HttpError,
  buildCorsHeaders,
  cleanEmail,
  cleanIsoDate,
  cleanOptionalUrl,
  cleanPositiveNumber,
  cleanString,
  errorResponse,
  jsonResponse,
  parseJsonBody,
} from './http.mjs';
import {
  authenticateRequest,
  getAuthMode,
  hashLocalPassword,
  signLocalJwt,
  verifyLocalPassword,
} from './auth.mjs';
import {
  MAX_PARTICIPANTS,
  MIN_PARTICIPANTS,
  generateMatching,
  planDropoutRematch,
} from './matching.mjs';

const VALID_GIFT_STATUSES = ['NOT_STARTED', 'PURCHASED', 'READY', 'DELIVERED'];
const VALID_CURRENCIES = ['USD', 'EUR', 'GBP', 'INR', 'CAD', 'AUD'];
const VALID_PRIORITIES = ['LOW', 'MEDIUM', 'HIGH'];
const VALID_DIRECTIONS = ['MUTUAL', 'ONE_WAY'];
const JOIN_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const DEMO_GUESTS = [
  {
    userId: 'usr_demo_astrid',
    name: 'Astrid Lind',
    email: 'astrid@nordic-demo.local',
    preferences: 'Wool socks, cardamom buns, cedarwood candles, and slow Sunday pour-overs.',
    tags: ['coffee', 'cozy', 'baking', 'handmade'],
    items: [
      { itemId: 'wl_d_a1', title: 'Hand-thrown stoneware mug', note: 'Speckled cream or pine green glaze', url: '', priority: 'HIGH' },
      { itemId: 'wl_d_a2', title: 'Nordic baking recipe booklet', note: 'Love cinnamon & saffron buns', url: '', priority: 'MEDIUM' },
    ],
  },
  {
    userId: 'usr_demo_bjorn',
    name: 'Bjorn Solberg',
    email: 'bjorn@nordic-demo.local',
    preferences: 'Independently roasted beans, indie strategy board games, and brass desk gadgets.',
    tags: ['coffee', 'games', 'tech', 'minimal'],
    items: [
      { itemId: 'wl_d_b1', title: 'Compact travel card game', note: 'Something easy to teach in 5 minutes', url: '', priority: 'HIGH' },
      { itemId: 'wl_d_b2', title: 'Light roast whole beans', note: 'Ethiopian or Kenyan if possible', url: '', priority: 'HIGH' },
    ],
  },
  {
    userId: 'usr_demo_freya',
    name: 'Freya Holm',
    email: 'freya@nordic-demo.local',
    preferences: 'Mystery novels, loose-leaf herbal teas, and tiny botanical prints.',
    tags: ['books', 'tea', 'plants', 'cozy'],
    items: [
      { itemId: 'wl_d_f1', title: 'Glass tea infuser jar', note: 'For winter evenings', url: '', priority: 'MEDIUM' },
      { itemId: 'wl_d_f2', title: 'Cozy Scandinavian noir paperback', note: 'No spoilers please!', url: '', priority: 'HIGH' },
    ],
  },
  {
    userId: 'usr_demo_soren',
    name: 'Soren Bakke',
    email: 'soren@nordic-demo.local',
    preferences: 'Outdoor camp gear, sketchbooks, fountain pens, and dark chocolate.',
    tags: ['outdoors', 'art', 'stationery', 'chocolate'],
    items: [
      { itemId: 'wl_d_s1', title: 'Dot-grid pocket notebook', note: 'Hardcover linen preferred', url: '', priority: 'HIGH' },
      { itemId: 'wl_d_s2', title: '70% sea-salt dark chocolate bar', note: 'Always welcome', url: '', priority: 'LOW' },
    ],
  },
  {
    userId: 'usr_demo_ingrid',
    name: 'Ingrid Dahl',
    email: 'ingrid@nordic-demo.local',
    preferences: 'Houseplants, ceramic planters, handmade soaps, and vinyl jazz.',
    tags: ['plants', 'handmade', 'music', 'minimal'],
    items: [
      { itemId: 'wl_d_i1', title: 'Mini terracotta propagation vase', note: 'Fits a sunny windowsill', url: '', priority: 'HIGH' },
      { itemId: 'wl_d_i2', title: 'Pine & eucalyptus bath soap', note: 'Natural ingredients please', url: '', priority: 'MEDIUM' },
    ],
  },
  {
    userId: 'usr_demo_mikkel',
    name: 'Mikkel Vik',
    email: 'mikkel@nordic-demo.local',
    preferences: 'Spiced cocoa, warm beanies, sci-fi paperbacks, and desk organizers.',
    tags: ['books', 'cozy', 'games', 'chocolate'],
    items: [
      { itemId: 'wl_d_m1', title: 'Ribbed knit winter beanie', note: 'Charcoal, forest green, or rust', url: '', priority: 'HIGH' },
      { itemId: 'wl_d_m2', title: 'Peppermint hot cocoa tin', note: 'Extra marshmallow energy', url: '', priority: 'MEDIUM' },
    ],
  },
  {
    userId: 'usr_demo_nora',
    name: 'Nora Krog',
    email: 'nora@nordic-demo.local',
    preferences: 'Watercolor postcards, spiced tea, artisanal honey, and warm scarf clips.',
    tags: ['art', 'tea', 'baking', 'handmade'],
    items: [
      { itemId: 'wl_d_n1', title: 'Wildflower honey jar', note: 'Local or small-batch', url: '', priority: 'HIGH' },
      { itemId: 'wl_d_n2', title: 'Cotton watercolor postcard pad', note: 'Cold press 300gsm', url: '', priority: 'MEDIUM' },
    ],
  },
];

function cleanTags(rawTags) {
  if (!Array.isArray(rawTags)) return [];
  const seen = new Set();
  const out = [];
  for (const raw of rawTags) {
    if (typeof raw !== 'string') continue;
    const tag = raw.trim().toLowerCase().replace(/[^a-z0-9\- ]/g, '').slice(0, 24);
    if (!tag || seen.has(tag)) continue;
    seen.add(tag);
    out.push(tag);
    if (out.length >= 10) break;
  }
  return out;
}

function findSharedTags(tagsA = [], tagsB = []) {
  const setB = new Set((tagsB || []).map((t) => t.toLowerCase()));
  return (tagsA || []).filter((t) => setB.has(t.toLowerCase()));
}

async function loadTagsByUserIds(store, userIds) {
  const entries = await Promise.all(
    userIds.map(async (id) => {
      const wl = await store.getWishlist(id);
      return [id, wl.tags || []];
    }),
  );
  return Object.fromEntries(entries);
}

function makeJoinCode(length = 8) {
  let code = '';
  for (let i = 0; i < length; i += 1) {
    code += JOIN_CODE_ALPHABET[randomInt(JOIN_CODE_ALPHABET.length)];
  }
  return `${code.slice(0, 4)}-${code.slice(4)}`;
}

async function generateUniqueJoinCode(store) {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const candidate = makeJoinCode(8);
    const existing = await store.getEventByJoinCode(candidate);
    if (!existing) return candidate;
  }
  throw new HttpError(500, 'Could not generate a unique join code. Please try again.', 'JOIN_CODE_FAILED');
}

function summarizeGiftProgress(assignments) {
  const counts = { total: assignments.length, notStarted: 0, purchased: 0, ready: 0, delivered: 0 };
  for (const a of assignments) {
    if (a.giftStatus === 'PURCHASED') counts.purchased += 1;
    else if (a.giftStatus === 'READY') counts.ready += 1;
    else if (a.giftStatus === 'DELIVERED') counts.delivered += 1;
    else counts.notStarted += 1;
  }
  return counts;
}

async function ensureUserProfile(store, identity) {
  let user = await store.getUser(identity.userId);
  const now = new Date().toISOString();
  if (!user) {
    user = {
      userId: identity.userId,
      name: identity.name,
      email: identity.email,
      createdAt: now,
      updatedAt: now,
    };
    await store.putUser(user);
  }
  return user;
}

async function requireEventAndAccess(store, eventId, userId, { requireOrganizer = false } = {}) {
  const event = await store.getEvent(eventId);
  if (!event) {
    throw new HttpError(404, 'Event not found.', 'EVENT_NOT_FOUND');
  }
  const isCreator = event.creatorId === userId;
  const participant = await store.getParticipant(eventId, userId);
  const isParticipant = Boolean(participant);

  if (!isCreator && !isParticipant) {
    throw new HttpError(403, 'You do not have access to this event.', 'FORBIDDEN');
  }
  if (requireOrganizer && !isCreator) {
    throw new HttpError(403, 'Only the event organizer can perform this action.', 'ORGANIZER_ONLY');
  }
  return { event, isCreator, isParticipant, participant };
}

function formatRestrictedPair(pair, nameById) {
  return {
    pairId: pair.pairId,
    userA: pair.userA,
    userB: pair.userB,
    direction: String(pair.direction || 'MUTUAL').toUpperCase() === 'ONE_WAY' ? 'ONE_WAY' : 'MUTUAL',
    userAName: nameById[pair.userA] || 'Participant',
    userBName: nameById[pair.userB] || 'Participant',
    createdAt: pair.createdAt,
  };
}

function normalizePath(rawPath = '/') {
  const stripped = rawPath.split('?')[0].replace(/\/+$/, '') || '/';
  // Allow both /api/... and direct paths (in case a custom stage strips /api).
  return stripped.startsWith('/api/') || stripped === '/api' ? stripped : `/api${stripped}`;
}

export async function handleApiRequest(request, { store, localJwtSecret, allowedOrigin = '*' }) {
  const method = (request.method || 'GET').toUpperCase();
  const path = normalizePath(request.path || '/');

  if (method === 'OPTIONS') {
    return { statusCode: 204, headers: buildCorsHeaders(allowedOrigin), body: '' };
  }

  try {
    const authMode = getAuthMode();

    // -------------------------------------------------------------------------
    // Health / Runtime Metadata
    // -------------------------------------------------------------------------
    if (method === 'GET' && path === '/api/health') {
      return jsonResponse(
        200,
        { ok: true, service: 'secret-santa-sorted', authMode, dataStore: store.mode },
        allowedOrigin,
      );
    }

    // -------------------------------------------------------------------------
    // Local Development Authentication Routes (strictly disabled in AWS mode)
    // -------------------------------------------------------------------------
    if (path.startsWith('/api/local-auth/')) {
      if (authMode !== 'local') {
        throw new HttpError(
          404,
          'Local authentication routes are disabled when Amazon Cognito is enabled.',
          'NOT_FOUND',
        );
      }

      const body = parseJsonBody(request.body);

      if (method === 'POST' && path === '/api/local-auth/register') {
        const name = cleanString(body.name, { field: 'Full name', min: 2, max: 80, required: true });
        const email = cleanEmail(body.email);
        const password = cleanString(body.password, { field: 'Password', min: 8, max: 128, required: true });

        const existing = await store.getLocalAuthByEmail(email);
        if (existing) {
          throw new HttpError(409, 'An account with this email already exists.', 'EMAIL_EXISTS');
        }

        const now = new Date().toISOString();
        const userId = `usr_${randomUUID()}`;
        const passwordHash = hashLocalPassword(password);

        await store.putLocalAuth({
          userId,
          email,
          name,
          passwordHash,
          createdAt: now,
          updatedAt: now,
        });
        const user = await store.putUser({
          userId,
          name,
          email,
          createdAt: now,
          updatedAt: now,
        });

        const token = signLocalJwt({ sub: userId, email, name }, { secret: localJwtSecret });
        return jsonResponse(201, { token, user, authMode: 'local' }, allowedOrigin);
      }

      if (method === 'POST' && path === '/api/local-auth/login') {
        const email = cleanEmail(body.email);
        const password = cleanString(body.password, { field: 'Password', min: 1, max: 128, required: true });

        const record = await store.getLocalAuthByEmail(email);
        if (!record || !verifyLocalPassword(password, record.passwordHash)) {
          throw new HttpError(401, 'Invalid email or password.', 'INVALID_CREDENTIALS');
        }

        const user = (await store.getUser(record.userId)) || {
          userId: record.userId,
          name: record.name,
          email: record.email,
        };
        const token = signLocalJwt(
          { sub: user.userId, email: user.email, name: user.name },
          { secret: localJwtSecret },
        );
        return jsonResponse(200, { token, user, authMode: 'local' }, allowedOrigin);
      }

      if (method === 'POST' && path === '/api/local-auth/forgot-password') {
        const email = cleanEmail(body.email);
        const record = await store.getLocalAuthByEmail(email);
        if (!record) {
          // Do not leak account existence via differing error status.
          return jsonResponse(
            200,
            {
              ok: true,
              message:
                'If an account exists for that email, a reset code has been prepared (Local Dev Mode does not send emails).',
            },
            allowedOrigin,
          );
        }
        const resetCode = String(randomInt(100000, 1000000));
        await store.putLocalAuth({
          ...record,
          resetCodeHash: hashLocalPassword(resetCode),
          resetExpiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
          updatedAt: new Date().toISOString(),
        });
        return jsonResponse(
          200,
          {
            ok: true,
            message:
              'Local Dev Mode has no email service. Enter this temporary 6-digit code to reset your local password.',
            devResetCode: resetCode,
          },
          allowedOrigin,
        );
      }

      if (method === 'POST' && path === '/api/local-auth/reset-password') {
        const email = cleanEmail(body.email);
        const code = cleanString(body.code, { field: 'Reset code', min: 6, max: 12, required: true });
        const newPassword = cleanString(body.newPassword, {
          field: 'New password',
          min: 8,
          max: 128,
          required: true,
        });

        const record = await store.getLocalAuthByEmail(email);
        if (
          !record ||
          !record.resetCodeHash ||
          !record.resetExpiresAt ||
          Date.now() > new Date(record.resetExpiresAt).getTime() ||
          !verifyLocalPassword(code, record.resetCodeHash)
        ) {
          throw new HttpError(400, 'Invalid or expired reset code.', 'INVALID_RESET_CODE');
        }

        await store.putLocalAuth({
          ...record,
          passwordHash: hashLocalPassword(newPassword),
          resetCodeHash: null,
          resetExpiresAt: null,
          updatedAt: new Date().toISOString(),
        });
        return jsonResponse(200, { ok: true, message: 'Password updated. You can now sign in.' }, allowedOrigin);
      }

      throw new HttpError(404, 'Route not found.', 'NOT_FOUND');
    }

    // -------------------------------------------------------------------------
    // Authenticated Routes (Cognito JWT in AWS mode, Local JWT in dev mode)
    // -------------------------------------------------------------------------
    const identity = await authenticateRequest(request.headers, { localJwtSecret });
    const currentUser = await ensureUserProfile(store, identity);

    // --- Profile ---
    if (method === 'GET' && path === '/api/me') {
      return jsonResponse(
        200,
        { user: currentUser, authMode: identity.authMode },
        allowedOrigin,
      );
    }

    if (method === 'PUT' && path === '/api/me') {
      const body = parseJsonBody(request.body);
      const name = cleanString(body.name, { field: 'Full name', min: 2, max: 80, required: true });
      const updated = {
        ...currentUser,
        name,
        updatedAt: new Date().toISOString(),
      };
      await store.putUser(updated);
      if (identity.authMode === 'local') {
        const authRecord = await store.getLocalAuthByEmail(currentUser.email);
        if (authRecord) {
          await store.putLocalAuth({ ...authRecord, name, updatedAt: updated.updatedAt });
        }
      }
      return jsonResponse(200, { user: updated }, allowedOrigin);
    }

    // --- Personal Wishlist (caller only) ---
    if (method === 'GET' && path === '/api/wishlists/me') {
      const wishlist = await store.getWishlist(currentUser.userId);
      return jsonResponse(200, { wishlist }, allowedOrigin);
    }

    if (method === 'PUT' && path === '/api/wishlists/me') {
      const body = parseJsonBody(request.body);
      const preferences = cleanString(body.preferences, {
        field: 'Gift preferences',
        max: 600,
        required: false,
      });
      const existing = await store.getWishlist(currentUser.userId);
      const tags = body.tags !== undefined ? cleanTags(body.tags) : existing.tags || [];
      const updated = {
        userId: currentUser.userId,
        preferences,
        tags,
        items: existing.items || [],
        updatedAt: new Date().toISOString(),
      };
      await store.putWishlist(updated);
      return jsonResponse(200, { wishlist: updated }, allowedOrigin);
    }

    if (method === 'POST' && path === '/api/wishlists/me/items') {
      const body = parseJsonBody(request.body);
      const title = cleanString(body.title, { field: 'Gift idea', min: 2, max: 100, required: true });
      const note = cleanString(body.note, { field: 'Note', max: 300, required: false });
      const url = cleanOptionalUrl(body.url, 'Gift link');
      const priority = VALID_PRIORITIES.includes(body.priority) ? body.priority : 'MEDIUM';

      const existing = await store.getWishlist(currentUser.userId);
      if ((existing.items || []).length >= 25) {
        throw new HttpError(400, 'You can add up to 25 wishlist items.', 'WISHLIST_LIMIT');
      }
      const newItem = {
        itemId: `wl_${randomUUID().slice(0, 12)}`,
        title,
        note,
        url,
        priority,
        createdAt: new Date().toISOString(),
      };
      const updated = {
        ...existing,
        userId: currentUser.userId,
        items: [...(existing.items || []), newItem],
        updatedAt: new Date().toISOString(),
      };
      await store.putWishlist(updated);
      return jsonResponse(201, { item: newItem, wishlist: updated }, allowedOrigin);
    }

    const wishlistItemMatch = path.match(/^\/api\/wishlists\/me\/items\/([^/]+)$/);
    if (wishlistItemMatch) {
      const itemId = decodeURIComponent(wishlistItemMatch[1]);
      const existing = await store.getWishlist(currentUser.userId);
      const items = existing.items || [];
      const index = items.findIndex((i) => i.itemId === itemId);
      if (index === -1) {
        throw new HttpError(404, 'Wishlist item not found.', 'ITEM_NOT_FOUND');
      }

      if (method === 'PUT') {
        const body = parseJsonBody(request.body);
        const title = cleanString(body.title, { field: 'Gift idea', min: 2, max: 100, required: true });
        const note = cleanString(body.note, { field: 'Note', max: 300, required: false });
        const url = cleanOptionalUrl(body.url, 'Gift link');
        const priority = VALID_PRIORITIES.includes(body.priority) ? body.priority : items[index].priority;
        const nextItems = [...items];
        nextItems[index] = {
          ...items[index],
          title,
          note,
          url,
          priority,
          updatedAt: new Date().toISOString(),
        };
        const updated = { ...existing, items: nextItems, updatedAt: new Date().toISOString() };
        await store.putWishlist(updated);
        return jsonResponse(200, { item: nextItems[index], wishlist: updated }, allowedOrigin);
      }

      if (method === 'DELETE') {
        const nextItems = items.filter((i) => i.itemId !== itemId);
        const updated = { ...existing, items: nextItems, updatedAt: new Date().toISOString() };
        await store.putWishlist(updated);
        return jsonResponse(200, { wishlist: updated }, allowedOrigin);
      }
    }

    // --- Dashboard summary (real backend data only) ---
    if (method === 'GET' && path === '/api/dashboard') {
      const memberships = await store.listEventsForUser(currentUser.userId);
      const wishlist = await store.getWishlist(currentUser.userId);
      const todayIso = new Date().toISOString().slice(0, 10);

      const events = [];
      const pendingActions = [];

      for (const { event, isCreator, isParticipant } of memberships) {
        const participants = await store.listParticipants(event.eventId);
        let myAssignment = null;
        if (isParticipant && event.status !== 'OPEN') {
          myAssignment = await store.getAssignment(event.eventId, currentUser.userId);
        }

        const item = {
          eventId: event.eventId,
          name: event.name,
          description: event.description,
          budget: event.budget,
          currency: event.currency,
          exchangeDate: event.exchangeDate,
          status: event.status,
          joinCode: isCreator ? event.joinCode : event.joinCode,
          participantCount: participants.length,
          isCreator,
          isParticipant,
          matchReady: Boolean(myAssignment),
          matchRevealed: Boolean(myAssignment?.revealedAt),
          myGiftStatus: myAssignment?.giftStatus || null,
          rematched: Boolean(myAssignment?.rematchedAt && !myAssignment?.revealedAt),
        };
        events.push(item);

        if (event.status !== 'CLOSED') {
          if (isCreator && event.status === 'OPEN' && participants.length >= MIN_PARTICIPANTS) {
            pendingActions.push({
              id: `match-${event.eventId}`,
              type: 'READY_TO_MATCH',
              eventId: event.eventId,
              eventName: event.name,
              label: `Run Secret Santa matching (${participants.length} ready)`,
            });
          } else if (isCreator && event.status === 'OPEN' && participants.length < MIN_PARTICIPANTS) {
            pendingActions.push({
              id: `invite-${event.eventId}`,
              type: 'INVITE_MORE',
              eventId: event.eventId,
              eventName: event.name,
              label: `Invite ${MIN_PARTICIPANTS - participants.length} more participant(s) to unlock matching`,
            });
          }
          if (myAssignment && !myAssignment.revealedAt) {
            pendingActions.push({
              id: `reveal-${event.eventId}`,
              type: 'REVEAL_MATCH',
              eventId: event.eventId,
              eventName: event.name,
              label: myAssignment.rematchedAt
                ? 'Your match was updated — reveal your new recipient'
                : 'Reveal your Secret Santa match',
            });
          } else if (myAssignment && myAssignment.revealedAt && myAssignment.giftStatus !== 'DELIVERED') {
            pendingActions.push({
              id: `gift-${event.eventId}`,
              type: 'UPDATE_GIFT',
              eventId: event.eventId,
              eventName: event.name,
              label: 'Track your gift progress toward delivery',
            });
          }
        }
      }

      if ((wishlist.items || []).length === 0 && events.length > 0) {
        pendingActions.push({
          id: 'wishlist-empty',
          type: 'ADD_WISHLIST',
          eventId: null,
          eventName: 'Personal Wishlist',
          label: 'Add gift ideas to your wishlist to help your Secret Santa',
        });
      }

      const upcoming = [...events]
        .filter((e) => e.status !== 'CLOSED' && e.exchangeDate >= todayIso)
        .sort((a, b) => a.exchangeDate.localeCompare(b.exchangeDate))
        .slice(0, 5);

      return jsonResponse(
        200,
        {
          stats: {
            totalEvents: events.length,
            createdCount: events.filter((e) => e.isCreator).length,
            joinedCount: events.filter((e) => !e.isCreator && e.isParticipant).length,
            upcomingCount: upcoming.length,
            wishlistItemCount: (wishlist.items || []).length,
            pendingCount: pendingActions.length,
          },
          events,
          upcoming,
          pendingActions: pendingActions.slice(0, 8),
          wishlistSummary: {
            itemCount: (wishlist.items || []).length,
            hasPreferences: Boolean(wishlist.preferences),
          },
        },
        allowedOrigin,
      );
    }

    // --- One-Click Demo Party Seed (strictly local dev / hackathon demo mode only!) ---
    if (method === 'POST' && path === '/api/demo/seed-event') {
      if (authMode !== 'local') {
        throw new HttpError(404, 'Demo seeding is only available in Local Dev Mode.', 'NOT_FOUND');
      }

      const now = new Date().toISOString();
      const eventId = `evt_demo_${randomUUID().slice(0, 8)}`;
      const joinCode = await generateUniqueJoinCode(store);
      const futureDate = new Date(Date.now() + 6 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

      // Seed Nordic demo profiles & wishlists.
      // The first 4 demo guests also get local-dev-only login records (disabled in Cognito/AWS mode)
      // so you can test the full two-sided Secret Santa experience in separate browser windows!
      const demoPass = process.env.LOCAL_DEMO_PASSWORD || 'SnowyDay2026!';
      const signInEnabledIds = new Set([
        'usr_demo_astrid',
        'usr_demo_bjorn',
        'usr_demo_freya',
        'usr_demo_soren',
      ]);
      for (const guest of DEMO_GUESTS) {
        const existingGuest = await store.getUser(guest.userId);
        if (!existingGuest) {
          await store.putUser({
            userId: guest.userId,
            name: guest.name,
            email: guest.email,
            createdAt: now,
            updatedAt: now,
          });
        }
        if (signInEnabledIds.has(guest.userId)) {
          const existingAuth = await store.getLocalAuthByEmail(guest.email);
          if (!existingAuth) {
            await store.putLocalAuth({
              userId: guest.userId,
              email: guest.email,
              name: guest.name,
              passwordHash: hashLocalPassword(demoPass),
              createdAt: now,
              updatedAt: now,
            });
          }
        }
        await store.putWishlist({
          userId: guest.userId,
          preferences: guest.preferences,
          tags: guest.tags,
          items: guest.items.map((item) => ({ ...item, createdAt: now })),
          updatedAt: now,
        });
      }

      // Ensure caller has at least a couple of cozy tags if empty so affinity scoring shines
      const myWishlist = await store.getWishlist(currentUser.userId);
      if ((myWishlist.tags || []).length === 0) {
        await store.putWishlist({
          ...myWishlist,
          tags: ['coffee', 'cozy', 'books'],
          updatedAt: now,
        });
      }

      const restrictedPairs = [
        {
          pairId: `rp_${randomUUID().slice(0, 10)}`,
          userA: 'usr_demo_astrid',
          userB: 'usr_demo_bjorn',
          direction: 'MUTUAL',
          createdAt: now,
        },
        {
          pairId: `rp_${randomUUID().slice(0, 10)}`,
          userA: 'usr_demo_freya',
          userB: 'usr_demo_soren',
          direction: 'ONE_WAY',
          createdAt: now,
        },
      ];

      const event = {
        eventId,
        name: 'Fjord & Pine Gift Swap 2026',
        description:
          'A cozy 8-person winter gift swap ready to explore! Crack open your wax-sealed envelope, chat with your secret Santa in Elf Post, and check out the gift lights.',
        budget: 40,
        currency: 'USD',
        exchangeDate: futureDate,
        joinCode,
        creatorId: currentUser.userId,
        status: 'OPEN',
        requireSingleCycle: true,
        matchVersion: 0,
        matchedAt: null,
        closedAt: null,
        bigRevealAt: null,
        lastProof: null,
        restrictedPairs,
        createdAt: now,
        updatedAt: now,
      };

      await store.createEventWithParticipant(event, {
        eventId,
        userId: currentUser.userId,
        isParticipating: true,
        joinedAt: now,
      });

      for (const guest of DEMO_GUESTS) {
        await store.putParticipant(eventId, {
          eventId,
          userId: guest.userId,
          isParticipating: true,
          joinedAt: now,
        });
      }

      const allIds = [currentUser.userId, ...DEMO_GUESTS.map((g) => g.userId)];
      const tagsById = await loadTagsByUserIds(store, allIds);
      const userMap = await store.getUsersByIds(allIds);
      const nameById = Object.fromEntries([...userMap.entries()].map(([id, u]) => [id, u.name]));

      const matched = generateMatching(allIds, restrictedPairs, {
        nameById,
        tagsById,
        requireSingleCycle: true,
      });
      if (!matched.ok) {
        throw new HttpError(500, 'Could not seed demo matching.', 'DEMO_SEED_FAILED');
      }

      const statusPool = ['DELIVERED', 'READY', 'PURCHASED', 'PURCHASED', 'READY', 'NOT_STARTED', 'DELIVERED'];
      let poolIdx = 0;
      const assignments = matched.assignments.map((a) => {
        const isUnopened = a.giverId === currentUser.userId || a.giverId === 'usr_demo_astrid';
        const status = isUnopened ? 'NOT_STARTED' : statusPool[poolIdx++ % statusPool.length];
        return {
          eventId,
          giverId: a.giverId,
          recipientId: a.recipientId,
          giftStatus: status,
          revealedAt: isUnopened ? null : now,
          rematchedAt: null,
          updatedAt: now,
        };
      });

      const updatedEvent = {
        ...event,
        status: 'MATCHED',
        matchVersion: 1,
        matchedAt: now,
        lastProof: matched.proof,
        updatedAt: now,
      };

      await store.replaceAssignmentsAndEvent(updatedEvent, assignments, null, {
        expectedStatus: 'OPEN',
        expectedMatchVersion: 0,
      });

      // Leave one cheerful anonymous Elf Post from the caller's Santa!
      const mySantaEdge = assignments.find((a) => a.recipientId === currentUser.userId);
      if (mySantaEdge) {
        await store.addElfNote(eventId, {
          noteId: `en_${randomUUID().slice(0, 10)}`,
          threadGiverId: mySantaEdge.giverId,
          senderRole: 'SANTA',
          text: 'Ho ho ho! Quick secret question from your Santa: do you prefer cozy woodland scents or spiced bakery candles? 🌲✨',
          createdAt: now,
        });
      }

      return jsonResponse(201, { event: updatedEvent, proof: matched.proof }, allowedOrigin);
    }

    // --- List / Create Events ---
    if (method === 'GET' && path === '/api/events') {
      const memberships = await store.listEventsForUser(currentUser.userId);
      const events = await Promise.all(
        memberships.map(async ({ event, isCreator, isParticipant }) => {
          const participants = await store.listParticipants(event.eventId);
          const myAssignment =
            isParticipant && event.status !== 'OPEN'
              ? await store.getAssignment(event.eventId, currentUser.userId)
              : null;
          return {
            eventId: event.eventId,
            name: event.name,
            description: event.description,
            budget: event.budget,
            currency: event.currency,
            exchangeDate: event.exchangeDate,
            status: event.status,
            joinCode: event.joinCode,
            participantCount: participants.length,
            isCreator,
            isParticipant,
            matchReady: Boolean(myAssignment),
            matchRevealed: Boolean(myAssignment?.revealedAt),
            myGiftStatus: myAssignment?.giftStatus || null,
          };
        }),
      );
      return jsonResponse(200, { events }, allowedOrigin);
    }

    if (method === 'POST' && path === '/api/events') {
      const body = parseJsonBody(request.body);
      const name = cleanString(body.name, { field: 'Event name', min: 3, max: 90, required: true });
      const description = cleanString(body.description, {
        field: 'Description',
        max: 600,
        required: false,
      });
      const budget = cleanPositiveNumber(body.budget, { field: 'Gift budget', min: 1, max: 100000 });
      const currency = VALID_CURRENCIES.includes(body.currency) ? body.currency : 'USD';
      const exchangeDate = cleanIsoDate(body.exchangeDate, 'Exchange date');
      const creatorParticipating = body.creatorParticipating !== false;
      const requireSingleCycle = body.requireSingleCycle === true;

      const eventId = `evt_${randomUUID().slice(0, 12)}`;
      const joinCode = await generateUniqueJoinCode(store);
      const now = new Date().toISOString();

      const event = {
        eventId,
        name,
        description,
        budget,
        currency,
        exchangeDate,
        joinCode,
        creatorId: currentUser.userId,
        status: 'OPEN', // OPEN | MATCHED | CLOSED
        requireSingleCycle,
        matchVersion: 0,
        matchedAt: null,
        closedAt: null,
        bigRevealAt: null,
        lastProof: null,
        restrictedPairs: [],
        createdAt: now,
        updatedAt: now,
      };

      await store.createEventWithParticipant(event, {
        eventId,
        userId: currentUser.userId,
        isParticipating: creatorParticipating,
        joinedAt: now,
      });

      return jsonResponse(201, { event }, allowedOrigin);
    }

    // --- Join Event by Code ---
    if (method === 'POST' && path === '/api/events/join') {
      const body = parseJsonBody(request.body);
      const rawCode = cleanString(body.joinCode, { field: 'Join code', min: 4, max: 20, required: true })
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '');
      const normalizedCode =
        rawCode.length === 8 ? `${rawCode.slice(0, 4)}-${rawCode.slice(4)}` : rawCode;

      const event = await store.getEventByJoinCode(normalizedCode);
      if (!event) {
        throw new HttpError(404, 'No event found with that joining code. Double-check and try again.', 'INVALID_JOIN_CODE');
      }
      if (event.status === 'CLOSED') {
        throw new HttpError(409, 'This event is closed and no longer accepting participants.', 'EVENT_CLOSED');
      }
      if (event.status === 'MATCHED') {
        throw new HttpError(
          409,
          'Matching has already been completed for this event, so new participants cannot join.',
          'ALREADY_MATCHED',
        );
      }

      const existing = await store.getParticipant(event.eventId, currentUser.userId);
      if (existing) {
        return jsonResponse(200, { event, alreadyJoined: true }, allowedOrigin);
      }

      const participants = await store.listParticipants(event.eventId);
      if (participants.length >= MAX_PARTICIPANTS) {
        throw new HttpError(409, `This event has reached the maximum of ${MAX_PARTICIPANTS} participants.`, 'EVENT_FULL');
      }

      await store.joinParticipantIfOpen(event.eventId, {
        eventId: event.eventId,
        userId: currentUser.userId,
        isParticipating: true,
        joinedAt: new Date().toISOString(),
      });

      return jsonResponse(200, { event, alreadyJoined: false }, allowedOrigin);
    }

    // --- Event Subroutes ---
    const eventMatch = path.match(/^\/api\/events\/([^/]+)(\/.*)?$/);
    if (!eventMatch) {
      throw new HttpError(404, 'Route not found.', 'NOT_FOUND');
    }
    const eventId = decodeURIComponent(eventMatch[1]);
    const subPath = eventMatch[2] || '';

    // GET /api/events/:eventId
    if (method === 'GET' && subPath === '') {
      const { event, isCreator, isParticipant } = await requireEventAndAccess(
        store,
        eventId,
        currentUser.userId,
      );
      const participants = await store.listParticipants(eventId);
      const userIds = participants.map((p) => p.userId).concat(event.creatorId);
      const userMap = await store.getUsersByIds(userIds);
      const nameById = Object.fromEntries([...userMap.entries()].map(([id, u]) => [id, u.name]));

      const wishlistsMeta = await Promise.all(
        participants.map(async (p) => {
          const wl = await store.getWishlist(p.userId);
          return [p.userId, (wl.items || []).length > 0 || Boolean(wl.preferences)];
        }),
      );
      const hasWishlistMap = Object.fromEntries(wishlistsMeta);

      // Privacy: only return aggregate gift counts — NEVER per-user giver status or recipient IDs!
      const internalAssignments =
        event.status !== 'OPEN' ? await store.listAssignmentsInternal(eventId) : [];
      const giftProgressSummary =
        event.status !== 'OPEN' ? summarizeGiftProgress(internalAssignments) : null;

      // Privacy: only return caller's boolean match readiness & own gift status — NO recipient info here!
      const myAssignment =
        isParticipant && event.status !== 'OPEN'
          ? await store.getAssignment(eventId, currentUser.userId)
          : null;

      // Safe count of Elf Post messages (zero sender identity!)
      let elfPostCounts = { toRecipient: 0, fromSanta: 0 };
      if (isParticipant && event.status !== 'OPEN') {
        const mySantaAssignment = internalAssignments.find((a) => a.recipientId === currentUser.userId);
        const [outNotes, inNotes] = await Promise.all([
          myAssignment?.revealedAt ? store.listElfNotesForThread(eventId, currentUser.userId) : [],
          mySantaAssignment ? store.listElfNotesForThread(eventId, mySantaAssignment.giverId) : [],
        ]);
        elfPostCounts = { toRecipient: outNotes.length, fromSanta: inNotes.length };
      }

      const publicParticipants = participants.map((p) => {
        const u = userMap.get(p.userId);
        const canSeePrivateMeta = isCreator || p.userId === currentUser.userId;
        return {
          userId: p.userId,
          name: u?.name || 'Participant',
          // Show email & withdrawal request only to the organizer or to the user themselves.
          ...(canSeePrivateMeta ? { email: u?.email || '' } : {}),
          ...(canSeePrivateMeta && p.withdrawalRequestedAt
            ? {
                withdrawalRequestedAt: p.withdrawalRequestedAt,
                withdrawalReason: p.withdrawalReason || '',
              }
            : {}),
          isOrganizer: p.userId === event.creatorId,
          joinedAt: p.joinedAt,
          hasWishlist: Boolean(hasWishlistMap[p.userId]),
        };
      });

      return jsonResponse(
        200,
        {
          event: {
            eventId: event.eventId,
            name: event.name,
            description: event.description,
            budget: event.budget,
            currency: event.currency,
            exchangeDate: event.exchangeDate,
            joinCode: event.joinCode,
            status: event.status,
            creatorId: event.creatorId,
            creatorName: nameById[event.creatorId] || 'Organizer',
            requireSingleCycle: Boolean(event.requireSingleCycle),
            matchVersion: event.matchVersion || 0,
            matchedAt: event.matchedAt,
            closedAt: event.closedAt,
            bigRevealAt: event.bigRevealAt || null,
            lastProof: event.lastProof || null,
            createdAt: event.createdAt,
            updatedAt: event.updatedAt,
          },
          role: { isCreator, isParticipant },
          participants: publicParticipants,
          // Restricted pairs are visible only to the organizer to protect social privacy.
          restrictedPairs: isCreator
            ? (event.restrictedPairs || []).map((pair) => formatRestrictedPair(pair, nameById))
            : [],
          myMatchState: {
            participating: isParticipant,
            matched: Boolean(myAssignment),
            revealed: Boolean(myAssignment?.revealedAt),
            rematched: Boolean(myAssignment?.rematchedAt && !myAssignment?.revealedAt),
            giftStatus: myAssignment?.giftStatus || null,
          },
          elfPostCounts,
          giftProgressSummary,
        },
        allowedOrigin,
      );
    }

    // PUT /api/events/:eventId (Organizer edits settings before matching)
    if (method === 'PUT' && subPath === '') {
      const { event } = await requireEventAndAccess(store, eventId, currentUser.userId, {
        requireOrganizer: true,
      });
      if (event.status !== 'OPEN') {
        throw new HttpError(
          409,
          'Event settings can only be edited before matching is run.',
          'EVENT_LOCKED',
        );
      }
      const body = parseJsonBody(request.body);
      const updated = {
        ...event,
        name: cleanString(body.name, { field: 'Event name', min: 3, max: 90, required: true }),
        description: cleanString(body.description, { field: 'Description', max: 600 }),
        budget: cleanPositiveNumber(body.budget, { field: 'Gift budget', min: 1, max: 100000 }),
        currency: VALID_CURRENCIES.includes(body.currency) ? body.currency : event.currency,
        exchangeDate: cleanIsoDate(body.exchangeDate, 'Exchange date'),
        requireSingleCycle:
          body.requireSingleCycle !== undefined
            ? body.requireSingleCycle === true
            : Boolean(event.requireSingleCycle),
        updatedAt: new Date().toISOString(),
      };
      await store.putEvent(updated, { expectedUpdatedAt: event.updatedAt });
      return jsonResponse(200, { event: updated }, allowedOrigin);
    }

    // POST /api/events/:eventId/close (Organizer closes event)
    if (method === 'POST' && subPath === '/close') {
      const { event } = await requireEventAndAccess(store, eventId, currentUser.userId, {
        requireOrganizer: true,
      });
      if (event.status === 'CLOSED') {
        return jsonResponse(200, { event }, allowedOrigin);
      }
      const now = new Date().toISOString();
      const updated = { ...event, status: 'CLOSED', closedAt: now, updatedAt: now };
      await store.putEvent(updated, { expectedUpdatedAt: event.updatedAt });
      return jsonResponse(200, { event: updated }, allowedOrigin);
    }

    // POST /api/events/:eventId/big-reveal (Organizer triggers post-exchange Big Reveal Ceremony!)
    if (method === 'POST' && subPath === '/big-reveal') {
      const { event } = await requireEventAndAccess(store, eventId, currentUser.userId, {
        requireOrganizer: true,
      });
      if (event.status === 'OPEN') {
        throw new HttpError(409, 'Run matching first before hosting the Big Reveal ceremony.', 'NOT_MATCHED');
      }
      const body = parseJsonBody(request.body);
      if (body.confirm !== true) {
        throw new HttpError(
          400,
          'Explicit confirmation is required to unlock the Big Reveal ceremony for everyone.',
          'CONFIRMATION_REQUIRED',
        );
      }
      const now = new Date().toISOString();
      const updated = {
        ...event,
        status: 'CLOSED',
        closedAt: event.closedAt || now,
        bigRevealAt: event.bigRevealAt || now,
        updatedAt: now,
      };
      await store.putEvent(updated, { expectedUpdatedAt: event.updatedAt });
      return jsonResponse(200, { event: updated }, allowedOrigin);
    }

    // GET /api/events/:eventId/big-reveal (Accessible ONLY after organizer closes & unlocks Big Reveal!)
    if (method === 'GET' && subPath === '/big-reveal') {
      const { event } = await requireEventAndAccess(store, eventId, currentUser.userId);
      if (event.status !== 'CLOSED' || !event.bigRevealAt) {
        throw new HttpError(
          403,
          'The Big Reveal ceremony has not been unlocked by the organizer yet.',
          'BIG_REVEAL_LOCKED',
        );
      }
      const assignments = await store.listAssignmentsInternal(eventId);
      const allIds = [...new Set(assignments.flatMap((a) => [a.giverId, a.recipientId]))];
      const [userMap, tagsById] = await Promise.all([
        store.getUsersByIds(allIds),
        loadTagsByUserIds(store, allIds),
      ]);
      const wishlistsEntries = await Promise.all(
        allIds.map(async (id) => [id, await store.getWishlist(id)]),
      );
      const wishlistsById = Object.fromEntries(wishlistsEntries);

      const chain = assignments.map((a) => ({
        giverId: a.giverId,
        giverName: userMap.get(a.giverId)?.name || 'Participant',
        recipientId: a.recipientId,
        recipientName: userMap.get(a.recipientId)?.name || 'Participant',
        giftStatus: a.giftStatus,
        sharedTags: findSharedTags(tagsById[a.giverId], tagsById[a.recipientId]),
      }));

      // Build playful superlatives from real event data
      const superlatives = [];
      const deliveredOrReady = assignments
        .filter((a) => a.giftStatus === 'DELIVERED' || a.giftStatus === 'READY')
        .sort((a, b) => (a.updatedAt || '').localeCompare(b.updatedAt || ''));
      if (deliveredOrReady.length > 0) {
        const winner = deliveredOrReady[0];
        superlatives.push({
          id: 'speedy-elf',
          title: 'Speedy Elf Award',
          winnerName: userMap.get(winner.giverId)?.name || 'Participant',
          detail: `First to wrap & mark gift ${winner.giftStatus.toLowerCase()}`,
        });
      }
      const bestWishlistId = [...allIds].sort(
        (a, b) => (wishlistsById[b]?.items?.length || 0) - (wishlistsById[a]?.items?.length || 0),
      )[0];
      if (bestWishlistId && (wishlistsById[bestWishlistId]?.items?.length || 0) > 0) {
        superlatives.push({
          id: 'best-wishlist',
          title: 'Golden Letter Writer',
          winnerName: userMap.get(bestWishlistId)?.name || 'Participant',
          detail: `${wishlistsById[bestWishlistId].items.length} thoughtful wishlist clue(s) shared`,
        });
      }
      const bestTagEdge = [...chain].sort((a, b) => b.sharedTags.length - a.sharedTags.length)[0];
      if (bestTagEdge && bestTagEdge.sharedTags.length > 0) {
        superlatives.push({
          id: 'vibe-match',
          title: 'Mind-Reader Match',
          winnerName: `${bestTagEdge.giverName} → ${bestTagEdge.recipientName}`,
          detail: `Shared ${bestTagEdge.sharedTags.length} vibe tag(s): ${bestTagEdge.sharedTags.join(', ')}`,
        });
      }
      if (event.lastProof?.singleCycleSatisfied) {
        superlatives.push({
          id: 'single-loop',
          title: 'Unbroken Garland Loop',
          winnerName: `${chain.length}-Person Chain`,
          detail: 'One giant circular exchange — zero tiny A↔B swaps!',
        });
      }

      return jsonResponse(
        200,
        {
          bigRevealAt: event.bigRevealAt,
          proof: event.lastProof || null,
          chain,
          superlatives,
        },
        allowedOrigin,
      );
    }

    // POST /api/events/:eventId/restrictions (Organizer adds MUTUAL or ONE_WAY exclusion before matching)
    if (method === 'POST' && subPath === '/restrictions') {
      const { event } = await requireEventAndAccess(store, eventId, currentUser.userId, {
        requireOrganizer: true,
      });
      if (event.status !== 'OPEN') {
        throw new HttpError(
          409,
          'Restricted pairs cannot be modified after matching has been completed.',
          'EVENT_LOCKED',
        );
      }
      const body = parseJsonBody(request.body);
      const userA = cleanString(body.userA, { field: 'First participant', required: true, max: 120 });
      const userB = cleanString(body.userB, { field: 'Second participant', required: true, max: 120 });
      const rawDir = String(body.direction || 'MUTUAL').toUpperCase();
      const direction = VALID_DIRECTIONS.includes(rawDir) ? rawDir : 'MUTUAL';
      if (userA === userB) {
        throw new HttpError(400, 'Please select two different participants.', 'VALIDATION_ERROR');
      }

      const [partA, partB] = await Promise.all([
        store.getParticipant(eventId, userA),
        store.getParticipant(eventId, userB),
      ]);
      if (!partA || !partB) {
        throw new HttpError(400, 'Both people must be participating in this event.', 'INVALID_PARTICIPANT');
      }

      const existingPairs = event.restrictedPairs || [];
      const duplicate = existingPairs.some((p) => {
        const pDir = String(p.direction || 'MUTUAL').toUpperCase();
        if (direction === 'ONE_WAY' && pDir === 'ONE_WAY') {
          return p.userA === userA && p.userB === userB;
        }
        return (p.userA === userA && p.userB === userB) || (p.userA === userB && p.userB === userA);
      });
      if (duplicate) {
        throw new HttpError(409, 'This restricted pair already exists.', 'DUPLICATE_RESTRICTION');
      }

      const pair = {
        pairId: `rp_${randomUUID().slice(0, 10)}`,
        userA,
        userB,
        direction,
        createdAt: new Date().toISOString(),
      };
      const updated = {
        ...event,
        restrictedPairs: [...existingPairs, pair],
        updatedAt: new Date().toISOString(),
      };
      await store.putEvent(updated, { expectedUpdatedAt: event.updatedAt });

      const userMap = await store.getUsersByIds([userA, userB]);
      const nameById = Object.fromEntries([...userMap.entries()].map(([id, u]) => [id, u.name]));
      return jsonResponse(
        201,
        { restriction: formatRestrictedPair(pair, nameById) },
        allowedOrigin,
      );
    }

    // DELETE /api/events/:eventId/restrictions/:pairId
    const restrictionMatch = subPath.match(/^\/restrictions\/([^/]+)$/);
    if (method === 'DELETE' && restrictionMatch) {
      const pairId = decodeURIComponent(restrictionMatch[1]);
      const { event } = await requireEventAndAccess(store, eventId, currentUser.userId, {
        requireOrganizer: true,
      });
      if (event.status !== 'OPEN') {
        throw new HttpError(
          409,
          'Restricted pairs cannot be modified after matching has been completed.',
          'EVENT_LOCKED',
        );
      }
      const nextPairs = (event.restrictedPairs || []).filter((p) => p.pairId !== pairId);
      if (nextPairs.length === (event.restrictedPairs || []).length) {
        throw new HttpError(404, 'Restricted pair not found.', 'NOT_FOUND');
      }
      await store.putEvent(
        {
          ...event,
          restrictedPairs: nextPairs,
          updatedAt: new Date().toISOString(),
        },
        { expectedUpdatedAt: event.updatedAt },
      );
      return jsonResponse(200, { ok: true }, allowedOrigin);
    }

    // POST /api/events/:eventId/match (Initial matching only; never overwrites without authorized redraw)
    if (method === 'POST' && subPath === '/match') {
      const { event } = await requireEventAndAccess(store, eventId, currentUser.userId, {
        requireOrganizer: true,
      });
      if (event.status === 'CLOSED') {
        throw new HttpError(409, 'This event is closed.', 'EVENT_CLOSED');
      }
      if (event.status === 'MATCHED') {
        throw new HttpError(
          409,
          'This event has already been matched. Use authorized redraw if you intentionally want to re-run matching.',
          'ALREADY_MATCHED',
        );
      }

      const participants = await store.listParticipants(eventId);
      const ids = participants.map((p) => p.userId);
      const [userMap, tagsById] = await Promise.all([
        store.getUsersByIds(ids),
        loadTagsByUserIds(store, ids),
      ]);
      const nameById = Object.fromEntries([...userMap.entries()].map(([id, u]) => [id, u.name]));

      const result = generateMatching(ids, event.restrictedPairs || [], {
        nameById,
        tagsById,
        requireSingleCycle: Boolean(event.requireSingleCycle),
      });
      if (!result.ok) {
        throw new HttpError(422, result.error, result.code, result.diagnostics);
      }

      const now = new Date().toISOString();
      const assignments = result.assignments.map((a) => ({
        eventId,
        giverId: a.giverId,
        recipientId: a.recipientId,
        giftStatus: 'NOT_STARTED',
        revealedAt: null,
        rematchedAt: null,
        updatedAt: now,
      }));
      const updatedEvent = {
        ...event,
        status: 'MATCHED',
        matchVersion: (event.matchVersion || 0) + 1,
        matchedAt: now,
        lastProof: result.proof,
        updatedAt: now,
      };
      await store.replaceAssignmentsAndEvent(updatedEvent, assignments, null, {
        expectedStatus: 'OPEN',
        expectedMatchVersion: event.matchVersion || 0,
      });

      return jsonResponse(
        200,
        {
          ok: true,
          matchedCount: assignments.length,
          matchVersion: updatedEvent.matchVersion,
          proof: result.proof,
          message: `Matched ${assignments.length} participants securely in ${result.proof.solveTimeMs}ms. Assignments remain completely private.`,
        },
        allowedOrigin,
      );
    }

    // POST /api/events/:eventId/redraw (Explicit organizer-authorized complete redraw)
    if (method === 'POST' && subPath === '/redraw') {
      const { event } = await requireEventAndAccess(store, eventId, currentUser.userId, {
        requireOrganizer: true,
      });
      if (event.status !== 'MATCHED') {
        throw new HttpError(409, 'Only a matched, open event can be redrawn.', 'INVALID_STATE');
      }
      const body = parseJsonBody(request.body);
      if (body.confirm !== true) {
        throw new HttpError(
          400,
          'Explicit confirmation is required before redrawing all matches.',
          'CONFIRMATION_REQUIRED',
        );
      }

      const participants = await store.listParticipants(eventId);
      const ids = participants.map((p) => p.userId);
      const [userMap, tagsById] = await Promise.all([
        store.getUsersByIds(ids),
        loadTagsByUserIds(store, ids),
      ]);
      const nameById = Object.fromEntries([...userMap.entries()].map(([id, u]) => [id, u.name]));

      const result = generateMatching(ids, event.restrictedPairs || [], {
        nameById,
        tagsById,
        requireSingleCycle: Boolean(event.requireSingleCycle),
      });
      if (!result.ok) {
        throw new HttpError(422, result.error, result.code, result.diagnostics);
      }

      const now = new Date().toISOString();
      const assignments = result.assignments.map((a) => ({
        eventId,
        giverId: a.giverId,
        recipientId: a.recipientId,
        giftStatus: 'NOT_STARTED',
        revealedAt: null,
        rematchedAt: now,
        updatedAt: now,
      }));
      const updatedEvent = {
        ...event,
        matchVersion: (event.matchVersion || 0) + 1,
        matchedAt: now,
        lastProof: result.proof,
        updatedAt: now,
      };
      await store.replaceAssignmentsAndEvent(updatedEvent, assignments, null, {
        expectedStatus: 'MATCHED',
        expectedMatchVersion: event.matchVersion || 0,
      });
      // Reset old Elf Post threads since pairings changed
      await store.clearElfNotes(eventId);

      return jsonResponse(
        200,
        {
          ok: true,
          matchedCount: assignments.length,
          matchVersion: updatedEvent.matchVersion,
          proof: result.proof,
          message:
            'Matches have been redrawn securely. Everyone will need to break their new wax seal.',
        },
        allowedOrigin,
      );
    }

    // --- Private Match Reveal & Recipient Wishlist (strictly caller-only!) ---
    if (method === 'GET' && subPath === '/my-match') {
      const { event, isParticipant } = await requireEventAndAccess(
        store,
        eventId,
        currentUser.userId,
      );
      if (!isParticipant) {
        return jsonResponse(
          200,
          { participating: false, matched: event.status !== 'OPEN', revealed: false },
          allowedOrigin,
        );
      }
      if (event.status === 'OPEN') {
        return jsonResponse(
          200,
          { participating: true, matched: false, revealed: false },
          allowedOrigin,
        );
      }
      const assignment = await store.getAssignment(eventId, currentUser.userId);
      if (!assignment) {
        return jsonResponse(
          200,
          { participating: true, matched: false, revealed: false },
          allowedOrigin,
        );
      }
      // Privacy guard: NEVER return recipient identity or wishlist until caller explicitly reveals!
      if (!assignment.revealedAt) {
        return jsonResponse(
          200,
          {
            participating: true,
            matched: true,
            revealed: false,
            rematched: Boolean(assignment.rematchedAt),
            giftStatus: assignment.giftStatus,
          },
          allowedOrigin,
        );
      }

      const [recipient, recipientWishlist, myWishlist] = await Promise.all([
        store.getUser(assignment.recipientId),
        store.getWishlist(assignment.recipientId),
        store.getWishlist(currentUser.userId),
      ]);

      return jsonResponse(
        200,
        {
          participating: true,
          matched: true,
          revealed: true,
          revealedAt: assignment.revealedAt,
          rematched: Boolean(assignment.rematchedAt),
          giftStatus: assignment.giftStatus,
          updatedAt: assignment.updatedAt,
          recipient: {
            userId: assignment.recipientId,
            name: recipient?.name || 'Your Match',
          },
          recipientWishlist: {
            preferences: recipientWishlist.preferences || '',
            tags: recipientWishlist.tags || [],
            items: recipientWishlist.items || [],
          },
          sharedTags: findSharedTags(myWishlist.tags, recipientWishlist.tags),
        },
        allowedOrigin,
      );
    }

    if (method === 'POST' && subPath === '/my-match/reveal') {
      const { event, isParticipant } = await requireEventAndAccess(
        store,
        eventId,
        currentUser.userId,
      );
      if (!isParticipant) {
        throw new HttpError(403, 'You are hosting this event without participating in the draw.', 'NOT_PARTICIPATING');
      }
      if (event.status === 'OPEN') {
        throw new HttpError(409, 'Matching has not been run yet for this event.', 'NOT_MATCHED');
      }
      const assignment = await store.getAssignment(eventId, currentUser.userId);
      if (!assignment) {
        throw new HttpError(404, 'No match assignment found for your account.', 'MATCH_NOT_FOUND');
      }

      const now = new Date().toISOString();
      const updated = assignment.revealedAt
        ? assignment
        : { ...assignment, revealedAt: now, updatedAt: now };
      if (!assignment.revealedAt) {
        await store.putAssignment(eventId, updated);
      }

      const [recipient, recipientWishlist, myWishlist] = await Promise.all([
        store.getUser(updated.recipientId),
        store.getWishlist(updated.recipientId),
        store.getWishlist(currentUser.userId),
      ]);

      return jsonResponse(
        200,
        {
          participating: true,
          matched: true,
          revealed: true,
          revealedAt: updated.revealedAt,
          rematched: Boolean(updated.rematchedAt),
          giftStatus: updated.giftStatus,
          updatedAt: updated.updatedAt,
          recipient: {
            userId: updated.recipientId,
            name: recipient?.name || 'Your Match',
          },
          recipientWishlist: {
            preferences: recipientWishlist.preferences || '',
            tags: recipientWishlist.tags || [],
            items: recipientWishlist.items || [],
          },
          sharedTags: findSharedTags(myWishlist.tags, recipientWishlist.tags),
        },
        allowedOrigin,
      );
    }

    // --- Anonymous Elf Post (Two-way Q&A; zero identity leakage!) ---
    if (subPath === '/elf-post') {
      const { event, isParticipant } = await requireEventAndAccess(
        store,
        eventId,
        currentUser.userId,
      );
      if (!isParticipant) {
        return jsonResponse(
          200,
          { toMyRecipient: [], fromMySanta: [], canMessageRecipient: false, canMessageSanta: false },
          allowedOrigin,
        );
      }
      if (event.status === 'OPEN') {
        if (method === 'POST') {
          throw new HttpError(409, 'Elf Post opens after Secret Santa matching is complete.', 'NOT_MATCHED');
        }
        return jsonResponse(
          200,
          { toMyRecipient: [], fromMySanta: [], canMessageRecipient: false, canMessageSanta: false },
          allowedOrigin,
        );
      }

      const myAssignment = await store.getAssignment(eventId, currentUser.userId);
      const internalAssignments = await store.listAssignmentsInternal(eventId);
      const mySantaAssignment = internalAssignments.find((a) => a.recipientId === currentUser.userId);

      if (method === 'GET') {
        const [outNotes, inNotes] = await Promise.all([
          myAssignment?.revealedAt ? store.listElfNotesForThread(eventId, currentUser.userId) : [],
          mySantaAssignment ? store.listElfNotesForThread(eventId, mySantaAssignment.giverId) : [],
        ]);

        // Privacy guard: NEVER include threadGiverId, giverId, recipientId, or sender name!
        const sanitize = (notes, myRole) =>
          notes.map((n) => ({
            noteId: n.noteId,
            role: n.senderRole,
            fromMe: n.senderRole === myRole,
            text: n.text,
            createdAt: n.createdAt,
          }));

        return jsonResponse(
          200,
          {
            toMyRecipient: sanitize(outNotes, 'SANTA'),
            fromMySanta: sanitize(inNotes, 'RECIPIENT'),
            canMessageRecipient: Boolean(myAssignment?.revealedAt && event.status === 'MATCHED'),
            canMessageSanta: Boolean(mySantaAssignment && event.status === 'MATCHED'),
          },
          allowedOrigin,
        );
      }

      if (method === 'POST') {
        if (event.status === 'CLOSED') {
          throw new HttpError(409, 'This event is closed and Elf Post is read-only.', 'EVENT_CLOSED');
        }
        const body = parseJsonBody(request.body);
        const thread = String(body.thread || '');
        const text = cleanString(body.text, { field: 'Message', min: 1, max: 400, required: true });

        let threadGiverId = null;
        let senderRole = null;

        if (thread === 'to_recipient') {
          if (!myAssignment?.revealedAt) {
            throw new HttpError(409, 'Break the wax seal on your match before sending an Elf Post note.', 'NOT_REVEALED');
          }
          threadGiverId = currentUser.userId;
          senderRole = 'SANTA';
        } else if (thread === 'from_santa') {
          if (!mySantaAssignment) {
            throw new HttpError(404, 'No Secret Santa assignment found for your account.', 'MATCH_NOT_FOUND');
          }
          threadGiverId = mySantaAssignment.giverId;
          senderRole = 'RECIPIENT';
        } else {
          throw new HttpError(400, 'Invalid Elf Post thread.', 'VALIDATION_ERROR');
        }

        const note = {
          noteId: `en_${randomUUID().slice(0, 10)}`,
          threadGiverId,
          senderRole,
          text,
          createdAt: new Date().toISOString(),
        };
        await store.addElfNote(eventId, note);

        return jsonResponse(
          201,
          {
            note: {
              noteId: note.noteId,
              role: note.senderRole,
              fromMe: true,
              text: note.text,
              createdAt: note.createdAt,
            },
          },
          allowedOrigin,
        );
      }
    }

    // PUT /api/events/:eventId/my-match/gift-status (Giver only!)
    if (method === 'PUT' && subPath === '/my-match/gift-status') {
      const { event, isParticipant } = await requireEventAndAccess(
        store,
        eventId,
        currentUser.userId,
      );
      if (!isParticipant) {
        throw new HttpError(403, 'You are not a participant in this exchange.', 'NOT_PARTICIPATING');
      }
      if (event.status === 'OPEN') {
        throw new HttpError(409, 'Gift tracking opens after matching is complete.', 'NOT_MATCHED');
      }
      if (event.status === 'CLOSED') {
        throw new HttpError(409, 'This event is closed and gift status can no longer be changed.', 'EVENT_CLOSED');
      }
      const body = parseJsonBody(request.body);
      const giftStatus = cleanString(body.giftStatus, { field: 'Gift status', required: true, max: 30 });
      if (!VALID_GIFT_STATUSES.includes(giftStatus)) {
        throw new HttpError(
          400,
          `Invalid gift status. Choose one of: ${VALID_GIFT_STATUSES.join(', ')}.`,
          'VALIDATION_ERROR',
        );
      }

      const assignment = await store.getAssignment(eventId, currentUser.userId);
      if (!assignment) {
        throw new HttpError(404, 'No match assignment found.', 'MATCH_NOT_FOUND');
      }
      if (!assignment.revealedAt) {
        throw new HttpError(
          409,
          'Please reveal your Secret Santa match before updating gift status.',
          'NOT_REVEALED',
        );
      }

      const updated = {
        ...assignment,
        giftStatus,
        updatedAt: new Date().toISOString(),
      };
      await store.putAssignment(eventId, updated);
      return jsonResponse(200, { giftStatus: updated.giftStatus, updatedAt: updated.updatedAt }, allowedOrigin);
    }

    // POST /api/events/:eventId/withdrawal-request (Participant requests/cancels; organizer may dismiss)
    if (method === 'POST' && subPath === '/withdrawal-request') {
      const { event, isCreator } = await requireEventAndAccess(
        store,
        eventId,
        currentUser.userId,
      );
      if (event.status === 'CLOSED') {
        throw new HttpError(409, 'This event is closed and no longer accepts withdrawal requests.', 'EVENT_CLOSED');
      }
      const body = parseJsonBody(request.body);
      const active = body.active !== false;
      const requestedTarget = body.userId
        ? cleanString(body.userId, { field: 'Participant ID', required: true, max: 120 })
        : currentUser.userId;

      if (requestedTarget !== currentUser.userId) {
        if (!isCreator || active) {
          throw new HttpError(403, 'You can only manage your own withdrawal request.', 'FORBIDDEN');
        }
      }

      const targetParticipant = await store.getParticipant(eventId, requestedTarget);
      if (!targetParticipant) {
        throw new HttpError(404, 'Participant not found in this event.', 'PARTICIPANT_NOT_FOUND');
      }

      const reason = active
        ? cleanString(body.reason, { field: 'Reason', max: 200, required: false })
        : '';

      const updatedParticipant = {
        ...targetParticipant,
        withdrawalRequestedAt: active ? new Date().toISOString() : null,
        withdrawalReason: active ? reason : '',
      };
      await store.putParticipant(eventId, updatedParticipant);

      return jsonResponse(
        200,
        {
          ok: true,
          userId: requestedTarget,
          withdrawalRequestedAt: updatedParticipant.withdrawalRequestedAt,
          withdrawalReason: updatedParticipant.withdrawalReason,
        },
        allowedOrigin,
      );
    }

    // --- Participant Dropout Preview & Removal (Organizer only) ---
    const dropoutPreviewMatch = subPath.match(/^\/participants\/([^/]+)\/dropout-preview$/);
    if (method === 'POST' && dropoutPreviewMatch) {
      const targetUserId = decodeURIComponent(dropoutPreviewMatch[1]);
      const { event } = await requireEventAndAccess(store, eventId, currentUser.userId, {
        requireOrganizer: true,
      });
      if (event.status === 'CLOSED') {
        throw new HttpError(409, 'Cannot remove participants from a closed event.', 'EVENT_CLOSED');
      }
      const targetParticipant = await store.getParticipant(eventId, targetUserId);
      if (!targetParticipant) {
        throw new HttpError(404, 'Participant not found in this event.', 'PARTICIPANT_NOT_FOUND');
      }
      const targetUser = await store.getUser(targetUserId);

      if (event.status === 'OPEN') {
        return jsonResponse(
          200,
          {
            userId: targetUserId,
            name: targetUser?.name || 'Participant',
            strategy: 'open_remove',
            canProceed: true,
            requiresFullRematchConfirmation: false,
            affectedCount: 0,
            preservedCount: 0,
            message: 'Matching has not run yet, so this participant can be removed cleanly with no rematch needed.',
          },
          allowedOrigin,
        );
      }

      const participants = await store.listParticipants(eventId);
      const remainingIds = participants.map((p) => p.userId).filter((id) => id !== targetUserId);
      const currentAssignments = await store.listAssignmentsInternal(eventId);
      const [userMap, tagsById] = await Promise.all([
        store.getUsersByIds(remainingIds),
        loadTagsByUserIds(store, remainingIds),
      ]);
      const nameById = Object.fromEntries([...userMap.entries()].map(([id, u]) => [id, u.name]));

      const plan = planDropoutRematch({
        currentAssignments,
        remainingIds,
        droppedUserId: targetUserId,
        restrictedPairs: event.restrictedPairs || [],
        nameById,
        tagsById,
        requireSingleCycle: Boolean(event.requireSingleCycle),
      });

      // Privacy: NEVER return who is matched with whom in preview response!
      return jsonResponse(
        200,
        {
          userId: targetUserId,
          name: targetUser?.name || 'Participant',
          strategy: plan.strategy,
          canProceed: plan.canProceed,
          requiresFullRematchConfirmation: plan.requiresFullRematchConfirmation,
          affectedCount: plan.affectedCount,
          preservedCount: plan.preservedCount,
          message: plan.message,
        },
        allowedOrigin,
      );
    }

    const participantMatch = subPath.match(/^\/participants\/([^/]+)$/);
    if (method === 'DELETE' && participantMatch) {
      const targetUserId = decodeURIComponent(participantMatch[1]);
      const { event } = await requireEventAndAccess(store, eventId, currentUser.userId, {
        requireOrganizer: true,
      });
      if (event.status === 'CLOSED') {
        throw new HttpError(409, 'Cannot remove participants from a closed event.', 'EVENT_CLOSED');
      }
      const targetParticipant = await store.getParticipant(eventId, targetUserId);
      if (!targetParticipant) {
        throw new HttpError(404, 'Participant not found in this event.', 'PARTICIPANT_NOT_FOUND');
      }
      const body = parseJsonBody(request.body);
      if (body.confirm !== true) {
        throw new HttpError(
          400,
          'Organizer confirmation is required before removing a participant.',
          'CONFIRMATION_REQUIRED',
        );
      }

      const now = new Date().toISOString();
      const cleanedRestrictions = (event.restrictedPairs || []).filter(
        (p) => p.userA !== targetUserId && p.userB !== targetUserId,
      );

      if (event.status === 'OPEN') {
        // Keep creator membership row as non-participating if creator removes themselves from draw.
        if (targetUserId === event.creatorId) {
          await store.putParticipant(eventId, {
            eventId,
            userId: targetUserId,
            isParticipating: false,
            joinedAt: targetParticipant.joinedAt,
          });
        } else {
          await store.deleteParticipant(eventId, targetUserId);
        }
        await store.putEvent({ ...event, restrictedPairs: cleanedRestrictions, updatedAt: now });
        return jsonResponse(
          200,
          { ok: true, strategy: 'open_remove', affectedCount: 0, preservedCount: 0 },
          allowedOrigin,
        );
      }

      // Matched event dropout -> compute partial or full rematch!
      const participants = await store.listParticipants(eventId);
      const remainingIds = participants.map((p) => p.userId).filter((id) => id !== targetUserId);
      const currentAssignments = await store.listAssignmentsInternal(eventId);
      const currentByGiver = new Map(currentAssignments.map((a) => [a.giverId, a]));
      const [userMap, tagsById] = await Promise.all([
        store.getUsersByIds(remainingIds),
        loadTagsByUserIds(store, remainingIds),
      ]);
      const nameById = Object.fromEntries([...userMap.entries()].map(([id, u]) => [id, u.name]));

      const plan = planDropoutRematch({
        currentAssignments,
        remainingIds,
        droppedUserId: targetUserId,
        restrictedPairs: cleanedRestrictions,
        nameById,
        tagsById,
        requireSingleCycle: Boolean(event.requireSingleCycle),
      });

      if (!plan.canProceed) {
        throw new HttpError(422, plan.message, 'REMATCH_IMPOSSIBLE');
      }
      if (plan.requiresFullRematchConfirmation && body.allowFullRematch !== true) {
        throw new HttpError(
          409,
          plan.message,
          'FULL_REMATCH_CONFIRMATION_REQUIRED',
          {
            strategy: 'full',
            affectedCount: plan.affectedCount,
            preservedCount: 0,
          },
        );
      }

      const changedSet = new Set(plan.changedGiverIds);
      const nextAssignments = plan.newAssignments.map((pair) => {
        const prev = currentByGiver.get(pair.giverId);
        if (!changedSet.has(pair.giverId) && prev && prev.recipientId === pair.recipientId) {
          // Preserve unaffected participant's reveal state & gift progress untouched!
          return prev;
        }
        return {
          eventId,
          giverId: pair.giverId,
          recipientId: pair.recipientId,
          giftStatus: 'NOT_STARTED',
          revealedAt: null,
          rematchedAt: now,
          updatedAt: now,
        };
      });

      const updatedEvent = {
        ...event,
        restrictedPairs: cleanedRestrictions,
        matchVersion: (event.matchVersion || 1) + 1,
        lastProof: plan.proof || event.lastProof || null,
        updatedAt: now,
      };

      const removeCreatorAsNonParticipant = targetUserId === event.creatorId;
      // Atomic single transaction: updates META, assignments, and removes or demotes creator participant row!
      await store.replaceAssignmentsAndEvent(
        updatedEvent,
        nextAssignments,
        removeCreatorAsNonParticipant ? null : targetUserId,
        {
          expectedStatus: 'MATCHED',
          expectedMatchVersion: event.matchVersion || 0,
          demoteCreatorParticipant: removeCreatorAsNonParticipant
            ? {
                eventId,
                userId: targetUserId,
                isParticipating: false,
                joinedAt: targetParticipant.joinedAt,
              }
            : null,
        },
      );

      return jsonResponse(
        200,
        {
          ok: true,
          strategy: plan.strategy,
          affectedCount: plan.affectedCount,
          preservedCount: plan.preservedCount,
          message:
            plan.strategy === 'partial'
              ? `Participant removed. Updated ${plan.affectedCount} match(es) while preserving ${plan.preservedCount} unchanged assignment(s).`
              : `Participant removed and a full rematch was applied across ${plan.affectedCount} remaining participants.`,
        },
        allowedOrigin,
      );
    }

    throw new HttpError(404, 'Route not found.', 'NOT_FOUND');
  } catch (err) {
    return errorResponse(err, allowedOrigin);
  }
}
