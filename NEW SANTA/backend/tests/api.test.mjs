import test from 'node:test';
import assert from 'node:assert/strict';
import { createLocalStore } from '../src/store.mjs';
import { handleApiRequest } from '../src/routes.mjs';

function createTestClient() {
  process.env.AUTH_MODE = 'local';
  process.env.DATA_STORE = 'local';
  const store = createLocalStore({ filePath: null });
  const secret = 'test-secret-santa-jwt-key-32-bytes-ok';

  async function call(method, path, { token, body } = {}) {
    const res = await handleApiRequest(
      {
        method,
        path,
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: body !== undefined ? JSON.stringify(body) : undefined,
      },
      { store, localJwtSecret: secret },
    );
    return { status: res.statusCode, data: res.body ? JSON.parse(res.body) : null };
  }

  async function register(name, email, password = 'SantaPassword123') {
    const res = await call('POST', '/api/local-auth/register', {
      body: { name, email, password },
    });
    assert.equal(res.status, 201);
    return res.data;
  }

  return { call, register, store };
}

test('full end-to-end Secret Santa workflow enforces strict privacy & permissions', async () => {
  const { call, register } = createTestClient();

  const alice = await register('Alice Host', 'alice@example.com');
  const bob = await register('Bob Snow', 'bob@example.com');
  const carol = await register('Carol Pine', 'carol@example.com');
  const dave = await register('Dave Holly', 'dave@example.com');
  const frank = await register('Frank Bells', 'frank@example.com');
  const eve = await register('Eve Outsider', 'eve@example.com');

  // Personal wishlists
  await call('PUT', '/api/wishlists/me', {
    token: bob.token,
    body: { preferences: 'Loves dark roast coffee & wool socks.' },
  });
  await call('POST', '/api/wishlists/me/items', {
    token: bob.token,
    body: { title: 'Ceramic pour-over dripper', note: 'White or sage', priority: 'HIGH' },
  });
  await call('POST', '/api/wishlists/me/items', {
    token: carol.token,
    body: { title: 'Scented pine candle', priority: 'MEDIUM' },
  });
  await call('POST', '/api/wishlists/me/items', {
    token: dave.token,
    body: { title: 'Board game', priority: 'LOW' },
  });

  // Unauthenticated access denied
  const unauth = await call('GET', '/api/events');
  assert.equal(unauth.status, 401);

  // Create event (Alice participating)
  const createRes = await call('POST', '/api/events', {
    token: alice.token,
    body: {
      name: 'North Pole Team Swap',
      description: 'Annual holiday exchange!',
      budget: 35,
      currency: 'USD',
      exchangeDate: '2026-12-24',
      creatorParticipating: true,
    },
  });
  assert.equal(createRes.status, 201);
  const { eventId, joinCode } = createRes.data.event;
  assert.match(joinCode, /^[A-Z0-9]{4}-[A-Z0-9]{4}$/);

  // Non-member cannot read event
  const outsiderRead = await call('GET', `/api/events/${eventId}`, { token: eve.token });
  assert.equal(outsiderRead.status, 403);

  // Friends join via code
  for (const user of [bob, carol, dave, frank]) {
    const join = await call('POST', '/api/events/join', {
      token: user.token,
      body: { joinCode },
    });
    assert.equal(join.status, 200);
  }

  // Organizer adds restricted pair (Alice <-> Bob)
  const restrictRes = await call('POST', `/api/events/${eventId}/restrictions`, {
    token: alice.token,
    body: { userA: alice.user.userId, userB: bob.user.userId },
  });
  assert.equal(restrictRes.status, 201);

  // Non-organizer cannot run matching or edit event
  const bobMatchAttempt = await call('POST', `/api/events/${eventId}/match`, { token: bob.token });
  assert.equal(bobMatchAttempt.status, 403);

  // Organizer runs matching
  const matchRes = await call('POST', `/api/events/${eventId}/match`, { token: alice.token });
  assert.equal(matchRes.status, 200);
  assert.equal(matchRes.data.matchedCount, 5);

  // Re-running normal /match fails (must use authorized redraw)
  const doubleMatch = await call('POST', `/api/events/${eventId}/match`, { token: alice.token });
  assert.equal(doubleMatch.status, 409);

  // Privacy check 1: GET /api/events/:id NEVER leaks assignments or recipient info to organizer OR participants!
  const aliceEventView = await call('GET', `/api/events/${eventId}`, { token: alice.token });
  assert.equal(aliceEventView.status, 200);
  const serialized = JSON.stringify(aliceEventView.data);
  assert.ok(!serialized.includes('recipientId'), 'Must never expose recipientId in event payload');
  assert.ok(!serialized.includes('assignments'), 'Must never expose assignments list');

  // Privacy check 2: Before reveal, /my-match omits recipient entirely
  const preReveal = await call('GET', `/api/events/${eventId}/my-match`, { token: alice.token });
  assert.equal(preReveal.status, 200);
  assert.equal(preReveal.data.matched, true);
  assert.equal(preReveal.data.revealed, false);
  assert.equal(preReveal.data.recipient, undefined);

  // All 5 participants reveal and respect restrictions + bijection
  const revealedRecipients = new Set();
  for (const user of [alice, bob, carol, dave, frank]) {
    const rev = await call('POST', `/api/events/${eventId}/my-match/reveal`, {
      token: user.token,
    });
    assert.equal(rev.status, 200);
    assert.equal(rev.data.revealed, true);
    assert.notEqual(rev.data.recipient.userId, user.user.userId);
    if (user === alice) assert.notEqual(rev.data.recipient.userId, bob.user.userId);
    if (user === bob) assert.notEqual(rev.data.recipient.userId, alice.user.userId);
    revealedRecipients.add(rev.data.recipient.userId);
    assert.ok(rev.data.recipientWishlist, 'Revealed match should include recipient wishlist');
  }
  assert.equal(revealedRecipients.size, 5);

  // Gift status update works ONLY for giver and reflects in aggregate summary only
  const giftRes = await call('PUT', `/api/events/${eventId}/my-match/gift-status`, {
    token: bob.token,
    body: { giftStatus: 'PURCHASED' },
  });
  assert.equal(giftRes.status, 200);
  assert.equal(giftRes.data.giftStatus, 'PURCHASED');

  const summaryView = await call('GET', `/api/events/${eventId}`, { token: carol.token });
  assert.equal(summaryView.data.giftProgressSummary.purchased, 1);
  assert.equal(summaryView.data.giftProgressSummary.notStarted, 4);
  assert.equal(summaryView.data.myMatchState.giftStatus, 'NOT_STARTED');

  // Dropout preview hides match identities from organizer
  const preview = await call('POST', `/api/events/${eventId}/participants/${dave.user.userId}/dropout-preview`, {
    token: alice.token,
  });
  assert.equal(preview.status, 200);
  assert.equal(preview.data.canProceed, true);
  assert.ok(['partial', 'full'].includes(preview.data.strategy));
  assert.equal(preview.data.newAssignments, undefined);

  // Confirm participant removal & rematch (leaves 4: Alice, Bob, Carol, Frank — feasible with Alice<->Bob restriction)
  const removeRes = await call('DELETE', `/api/events/${eventId}/participants/${dave.user.userId}`, {
    token: alice.token,
    body: { confirm: true, allowFullRematch: true },
  });
  assert.equal(removeRes.status, 200);
  assert.equal(removeRes.data.ok, true);

  // Dropping Frank now leaves 3 (Alice, Bob, Carol) with Alice<->Bob restricted -> mathematically impossible!
  const impossiblePreview = await call('POST', `/api/events/${eventId}/participants/${frank.user.userId}/dropout-preview`, {
    token: alice.token,
  });
  assert.equal(impossiblePreview.status, 200);
  assert.equal(impossiblePreview.data.strategy, 'impossible');
  assert.equal(impossiblePreview.data.canProceed, false);

  // Close event locks further updates
  const closeRes = await call('POST', `/api/events/${eventId}/close`, { token: alice.token });
  assert.equal(closeRes.status, 200);
  assert.equal(closeRes.data.event.status, 'CLOSED');

  const closedGiftUpdate = await call('PUT', `/api/events/${eventId}/my-match/gift-status`, {
    token: bob.token,
    body: { giftStatus: 'DELIVERED' },
  });
  assert.equal(closedGiftUpdate.status, 409);
});

test('local forgot-password and reset-password flow works safely', async () => {
  const { call, register } = createTestClient();
  await register('Test User', 'reset@example.com', 'OldPassword123');

  const forgot = await call('POST', '/api/local-auth/forgot-password', {
    body: { email: 'reset@example.com' },
  });
  assert.equal(forgot.status, 200);
  assert.match(forgot.data.devResetCode, /^\d{6}$/);

  const reset = await call('POST', '/api/local-auth/reset-password', {
    body: {
      email: 'reset@example.com',
      code: forgot.data.devResetCode,
      newPassword: 'NewPassword456',
    },
  });
  assert.equal(reset.status, 200);

  const oldLogin = await call('POST', '/api/local-auth/login', {
    body: { email: 'reset@example.com', password: 'OldPassword123' },
  });
  assert.equal(oldLogin.status, 401);

  const newLogin = await call('POST', '/api/local-auth/login', {
    body: { email: 'reset@example.com', password: 'NewPassword456' },
  });
  assert.equal(newLogin.status, 200);
  assert.ok(newLogin.data.token);
});

test('auth module rejects invalid tokens', async () => {
  const { call } = createTestClient();
  const bad = await call('GET', '/api/me', { token: 'not.a.valid.jwt' });
  assert.equal(bad.status, 401);
});
