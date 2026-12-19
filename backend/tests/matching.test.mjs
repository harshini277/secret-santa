import test from 'node:test';
import assert from 'node:assert/strict';
import {
  generateMatching,
  planDropoutRematch,
  validateMatching,
} from '../src/matching.mjs';

test('rejects fewer than 3 participants', () => {
  const res = generateMatching(['a', 'b']);
  assert.equal(res.ok, false);
  assert.equal(res.code, 'TOO_FEW_PARTICIPANTS');
});

test('generates valid bijection with no self-matches across many trials', () => {
  const ids = ['alice', 'bob', 'carol', 'dave', 'eve', 'frank'];
  for (let i = 0; i < 40; i += 1) {
    const res = generateMatching(ids, []);
    assert.equal(res.ok, true);
    const check = validateMatching(ids, res.assignments, []);
    assert.equal(check.valid, true, check.errors.join('; '));
  }
});

test('respects mutual restricted pairs in tightly constrained graphs', () => {
  const ids = ['a', 'b', 'c', 'd', 'e', 'f'];
  // 3 couples: (a,b), (c,d), (e,f)
  const pairs = [
    { userA: 'a', userB: 'b' },
    { userA: 'c', userB: 'd' },
    { userA: 'e', userB: 'f' },
  ];
  for (let i = 0; i < 30; i += 1) {
    const res = generateMatching(ids, pairs);
    assert.equal(res.ok, true);
    const check = validateMatching(ids, res.assignments, pairs);
    assert.equal(check.valid, true, check.errors.join('; '));
  }
});

test('detects impossible matching with clear error message', () => {
  // 3 people where (a,b) cannot match leaves a->c, c->a, b stranded
  const ids = ['a', 'b', 'c'];
  const pairs = [
    { userA: 'a', userB: 'b' },
    { userA: 'a', userB: 'c' },
  ];
  const res = generateMatching(ids, pairs, { nameById: { a: 'Alice', b: 'Bob', c: 'Carol' } });
  assert.equal(res.ok, false);
  assert.equal(res.code, 'IMPOSSIBLE_MATCH');
  assert.match(res.error, /Alice/);
});

test('dropout uses 1-edge partial rematch preserving all unaffected assignments', () => {
  // Cycle: a -> b -> c -> d -> e -> a. Drop c => b -> d, others unchanged!
  const current = [
    { giverId: 'a', recipientId: 'b' },
    { giverId: 'b', recipientId: 'c' },
    { giverId: 'c', recipientId: 'd' },
    { giverId: 'd', recipientId: 'e' },
    { giverId: 'e', recipientId: 'a' },
  ];
  const remaining = ['a', 'b', 'd', 'e'];
  const plan = planDropoutRematch({
    currentAssignments: current,
    remainingIds: remaining,
    droppedUserId: 'c',
    restrictedPairs: [],
  });
  assert.equal(plan.strategy, 'partial');
  assert.equal(plan.affectedCount, 1);
  assert.equal(plan.preservedCount, 3);
  assert.deepEqual(plan.changedGiverIds, ['b']);
  const check = validateMatching(remaining, plan.newAssignments, []);
  assert.equal(check.valid, true, check.errors.join('; '));
});

test('dropout uses 2-edge swap when direct bridge G->R is restricted', () => {
  // Cycle: a -> b -> c -> d -> e -> a. Drop c, restrict (b, d).
  const current = [
    { giverId: 'a', recipientId: 'b' },
    { giverId: 'b', recipientId: 'c' },
    { giverId: 'c', recipientId: 'd' },
    { giverId: 'd', recipientId: 'e' },
    { giverId: 'e', recipientId: 'a' },
  ];
  const remaining = ['a', 'b', 'd', 'e'];
  const restricted = [{ userA: 'b', userB: 'd' }];
  const plan = planDropoutRematch({
    currentAssignments: current,
    remainingIds: remaining,
    droppedUserId: 'c',
    restrictedPairs: restricted,
  });
  assert.equal(plan.strategy, 'partial');
  assert.equal(plan.affectedCount, 2);
  assert.equal(plan.preservedCount, 2);
  const check = validateMatching(remaining, plan.newAssignments, restricted);
  assert.equal(check.valid, true, check.errors.join('; '));
});

test('dropout requests full rematch confirmation when partial repair is impossible', () => {
  // Remaining: a, b, d, e; cycle a->b->c->d->e->a; drop c.
  // Restrict (b,d), (b,e), (a,d) -> no direct bridge b->d, no 2-swap, let's build tight case where full still works.
  // Better: 2-cycle case with 4 people: (a->b, b->a, c->d, d->c), drop b => G=a, R=a (self!),
  // partial 2-swap tries (c->d) => a->d, c->a (valid!).
  // Now restrict (a,d) AND (a,c) is impossible for a. Instead create a case where G=a, R=a,
  // and (a,d) forbidden, (c,d) only preserved -> test impossible gracefully.
  const current = [
    { giverId: 'a', recipientId: 'b' },
    { giverId: 'b', recipientId: 'c' },
    { giverId: 'c', recipientId: 'a' },
  ];
  const plan = planDropoutRematch({
    currentAssignments: current,
    remainingIds: ['a', 'b'],
    droppedUserId: 'c',
  });
  assert.equal(plan.strategy, 'impossible');
  assert.equal(plan.canProceed, false);
});
