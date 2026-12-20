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

test('concurrency guard rejects stale matchVersion updates with 409', async () => {
  const { call, register, store } = createTestClient();
  const alice = await register('Alice', 'c_alice@example.com');
  const bob = await register('Bob', 'c_bob@example.com');
  const carol = await register('Carol', 'c_carol@example.com');

  const createRes = await call('POST', '/api/events', {
    token: alice.token,
    body: {
      name: 'Concurrency Swap',
      description: '',
      budget: 20,
      currency: 'USD',
      exchangeDate: '2026-12-25',
      creatorParticipating: true,
    },
  });
  const { eventId, joinCode } = createRes.data.event;
  await call('POST', '/api/events/join', { token: bob.token, body: { joinCode } });
  await call('POST', '/api/events/join', { token: carol.token, body: { joinCode } });

  const matchRes = await call('POST', `/api/events/${eventId}/match`, { token: alice.token });
  assert.equal(matchRes.status, 200);
  assert.ok(matchRes.data.proof.proofHash);

  const staleEvent = await store.getEvent(eventId);
  await assert.rejects(
    () =>
      store.replaceAssignmentsAndEvent(
        { ...staleEvent, matchVersion: 99 },
        [],
        null,
        { expectedMatchVersion: 0 },
      ),
    (err) => err.status === 409 && err.code === 'CONFLICT',
  );
});

test('anonymous Elf Post Q&A keeps identities hidden and Big Reveal unlocks after close', async () => {
  const { call, register } = createTestClient();
  const alice = await register('Alice', 'ep_alice@example.com');
  const demo = await call('POST', '/api/demo/seed-event', { token: alice.token });
  assert.equal(demo.status, 201);
  const eventId = demo.data.event.eventId;
  assert.equal(demo.data.proof.singleCycleSatisfied, true);

  // Big Reveal must be locked while event is active!
  const lockedReveal = await call('GET', `/api/events/${eventId}/big-reveal`, { token: alice.token });
  assert.equal(lockedReveal.status, 403);

  // Elf Post from anonymous Santa is visible WITHOUT revealing Santa identity!
  const inbox = await call('GET', `/api/events/${eventId}/elf-post`, { token: alice.token });
  assert.equal(inbox.status, 200);
  assert.equal(inbox.data.fromMySanta.length, 1);
  const inboxJson = JSON.stringify(inbox.data);
  assert.ok(!inboxJson.includes('usr_demo_'), 'Must never leak sender userId in Elf Post');
  assert.ok(!inboxJson.includes('threadGiverId'), 'Must never expose threadGiverId');

  // Reply to anonymous Santa works
  const reply = await call('POST', `/api/events/${eventId}/elf-post`, {
    token: alice.token,
    body: { thread: 'from_santa', text: 'Spiced bakery candles sound amazing!' },
  });
  assert.equal(reply.status, 201);
  assert.equal(reply.data.note.fromMe, true);

  // Break wax seal on caller's match
  const reveal = await call('POST', `/api/events/${eventId}/my-match/reveal`, { token: alice.token });
  assert.equal(reveal.status, 200);
  assert.ok(Array.isArray(reveal.data.recipientWishlist.tags));

  // Verify local demo guest Astrid can sign in to test two-sided flows!
  const astridLogin = await call('POST', '/api/local-auth/login', {
    body: { email: 'astrid@nordic-demo.local', password: process.env.LOCAL_DEMO_PASSWORD || 'SnowyDay2026!' },
  });
  assert.equal(astridLogin.status, 200);
  const astridMatch = await call('GET', `/api/events/${eventId}/my-match`, {
    token: astridLogin.data.token,
  });
  assert.equal(astridMatch.status, 200);
  assert.equal(astridMatch.data.revealed, false);

  // Organizer triggers post-exchange Big Reveal Ceremony
  const unlock = await call('POST', `/api/events/${eventId}/big-reveal`, {
    token: alice.token,
    body: { confirm: true },
  });
  assert.equal(unlock.status, 200);
  assert.ok(unlock.data.event.bigRevealAt);

  // Now full chain & superlatives are visible!
  const ceremony = await call('GET', `/api/events/${eventId}/big-reveal`, { token: alice.token });
  assert.equal(ceremony.status, 200);
  assert.equal(ceremony.data.chain.length, 8);
  assert.ok(ceremony.data.superlatives.length >= 1);
});

test('participant withdrawal request is private to organizer and requester', async () => {
  const { call, register } = createTestClient();
  const alice = await register('Alice Host', 'wr_alice@example.com');
  const bob = await register('Bob Member', 'wr_bob@example.com');
  const carol = await register('Carol Member', 'wr_carol@example.com');

  const createRes = await call('POST', '/api/events', {
    token: alice.token,
    body: {
      name: 'Holiday Swap',
      description: '',
      budget: 25,
      currency: 'USD',
      exchangeDate: '2026-12-25',
      creatorParticipating: true,
    },
  });
  const { eventId, joinCode } = createRes.data.event;
  await call('POST', '/api/events/join', { token: bob.token, body: { joinCode } });
  await call('POST', '/api/events/join', { token: carol.token, body: { joinCode } });

  // Bob requests to leave with a note
  const reqRes = await call('POST', `/api/events/${eventId}/withdrawal-request`, {
    token: bob.token,
    body: { active: true, reason: 'Out of town on Dec 25' },
  });
  assert.equal(reqRes.status, 200);
  assert.ok(reqRes.data.withdrawalRequestedAt);

  // Organizer sees request & note
  const hostView = await call('GET', `/api/events/${eventId}`, { token: alice.token });
  const bobAsHostSees = hostView.data.participants.find((p) => p.userId === bob.user.userId);
  assert.ok(bobAsHostSees.withdrawalRequestedAt);
  assert.equal(bobAsHostSees.withdrawalReason, 'Out of town on Dec 25');

  // Another participant (Carol) does NOT see Bob's request/note
  const carolView = await call('GET', `/api/events/${eventId}`, { token: carol.token });
  const bobAsCarolSees = carolView.data.participants.find((p) => p.userId === bob.user.userId);
  assert.equal(bobAsCarolSees.withdrawalRequestedAt, undefined);
  assert.equal(bobAsCarolSees.withdrawalReason, undefined);

  // Carol cannot dismiss Bob's request
  const badDismiss = await call('POST', `/api/events/${eventId}/withdrawal-request`, {
    token: carol.token,
    body: { active: false, userId: bob.user.userId },
  });
  assert.equal(badDismiss.status, 403);

  // Organizer can dismiss Bob's request
  const dismissRes = await call('POST', `/api/events/${eventId}/withdrawal-request`, {
    token: alice.token,
    body: { active: false, userId: bob.user.userId },
  });
  assert.equal(dismissRes.status, 200);
  assert.equal(dismissRes.data.withdrawalRequestedAt, null);
});
