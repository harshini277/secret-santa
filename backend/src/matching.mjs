/**
 * Smart Secret Santa Matching Engine (v2 — Nordic Postal Edition).
 *
 * Guarantees:
 * - Every participant gives to exactly one recipient.
 * - Every participant receives from exactly one giver.
 * - Nobody is matched with themselves.
 * - Respects both MUTUAL (A <-> B) and ONE_WAY (A -> B) restricted pairs.
 * - Optional Single Hamiltonian Cycle guarantee (one giant loop, zero A<->B mini-swaps).
 * - Post-match 2-opt affinity optimization over interest/vibe tags without breaking invariants.
 * - Cryptographic SHA-256 commitment hash & Proof-of-Validity certificate (zero leaks).
 * - Minimal conflict diagnostics naming exact restriction(s) whose removal unlocks feasibility.
 * - Minimal-disruption 1/2/3-edge partial rematching on post-match participant dropout.
 */

import { createHash, randomInt } from 'node:crypto';

export const MIN_PARTICIPANTS = 3;
export const MAX_PARTICIPANTS = 90;

/**
 * Cryptographically unbiased Fisher-Yates shuffle.
 */
function shuffle(items, rng = (n) => randomInt(n)) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = rng(i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Normalizes a tag list into a deduplicated lowercase Set.
 */
export function normalizeTagSet(tags = []) {
  if (!Array.isArray(tags)) return new Set();
  const out = new Set();
  for (const t of tags) {
    if (typeof t === 'string') {
      const clean = t.trim().toLowerCase();
      if (clean) out.add(clean);
    }
  }
  return out;
}

function getTagSet(tagsById, id) {
  if (!tagsById) return new Set();
  const raw = tagsById instanceof Map ? tagsById.get(id) : tagsById[id];
  return raw instanceof Set ? raw : normalizeTagSet(raw);
}

/**
 * Counts shared interest/vibe tags between giver and recipient.
 */
export function scorePairAffinity(giverId, recipientId, tagsById) {
  const gTags = getTagSet(tagsById, giverId);
  if (gTags.size === 0) return 0;
  const rTags = getTagSet(tagsById, recipientId);
  if (rTags.size === 0) return 0;
  let shared = 0;
  for (const tag of gTags) {
    if (rTags.has(tag)) shared += 1;
  }
  return shared;
}

/**
 * Builds a lookup Set of forbidden directed edges "giver::recipient".
 * - direction === 'ONE_WAY': forbids only A -> B.
 * - default ('MUTUAL'): forbids both A -> B and B -> A.
 */
export function buildForbiddenEdgeSet(restrictedPairs = []) {
  const forbidden = new Set();
  for (const pair of restrictedPairs) {
    const a = pair?.userA ?? pair?.[0];
    const b = pair?.userB ?? pair?.[1];
    if (!a || !b || a === b) continue;
    const direction = String(pair?.direction || 'MUTUAL').toUpperCase();
    forbidden.add(`${a}::${b}`);
    if (direction !== 'ONE_WAY') {
      forbidden.add(`${b}::${a}`);
    }
  }
  return forbidden;
}

function isEdgeAllowed(giverId, recipientId, forbidden) {
  if (!giverId || !recipientId || giverId === recipientId) return false;
  return !forbidden.has(`${giverId}::${recipientId}`);
}

/**
 * Computes cycle decomposition for a bijection of assignments.
 */
export function analyzeCycles(assignments) {
  const next = new Map(assignments.map((a) => [a.giverId, a.recipientId]));
  const visited = new Set();
  const cycleLengths = [];

  for (const start of next.keys()) {
    if (visited.has(start)) continue;
    let cur = start;
    let len = 0;
    while (cur && !visited.has(cur)) {
      visited.add(cur);
      cur = next.get(cur);
      len += 1;
    }
    if (len > 0) cycleLengths.push(len);
  }
  cycleLengths.sort((a, b) => b - a);
  return { cycleCount: cycleLengths.length, cycleLengths };
}

/**
 * Computes total tag affinity score across all assignments.
 */
export function computeAffinityScore(assignments, tagsById = {}) {
  let total = 0;
  for (const a of assignments) {
    total += scorePairAffinity(a.giverId, a.recipientId, tagsById);
  }
  return total;
}

/**
 * Computes a SHA-256 commitment hash of the canonical sorted matching.
 * Proves the draw is fixed & verifiable without revealing any recipient IDs.
 */
export function computeProofHash(assignments) {
  const canonical = [...assignments]
    .sort((a, b) => a.giverId.localeCompare(b.giverId))
    .map((a) => `${a.giverId}->${a.recipientId}`)
    .join('|');
  return createHash('sha256').update(canonical).digest('hex').slice(0, 16);
}

/**
 * Builds a privacy-safe Proof-of-Validity certificate.
 */
export function buildProofCertificate({
  assignments,
  restrictedPairs = [],
  tagsById = {},
  requireSingleCycle = false,
  solveTimeMs = 0,
  backtrackSteps = 0,
  algorithm = 'MRV_BACKTRACK_FORWARD_CHECK_2OPT',
}) {
  const { cycleCount, cycleLengths } = analyzeCycles(assignments);
  const affinityScore = computeAffinityScore(assignments, tagsById);
  const directedRestrictionCount = restrictedPairs.filter(
    (p) => String(p?.direction || 'MUTUAL').toUpperCase() === 'ONE_WAY',
  ).length;
  return {
    algorithm,
    participantCount: assignments.length,
    solveTimeMs: Number(solveTimeMs.toFixed(2)),
    backtrackSteps,
    cycleCount,
    cycleLengths,
    singleCycleRequired: Boolean(requireSingleCycle),
    singleCycleSatisfied: cycleCount === 1,
    affinityScore,
    restrictionCount: restrictedPairs.length,
    directedRestrictionCount,
    proofHash: computeProofHash(assignments),
    generatedAt: new Date().toISOString(),
  };
}

/**
 * Validates all Secret Santa bijection & constraint invariants.
 */
export function validateMatching(
  participantIds,
  assignments,
  restrictedPairs = [],
  { requireSingleCycle = false } = {},
) {
  const ids = [...new Set(participantIds)];
  const idSet = new Set(ids);
  const forbidden = buildForbiddenEdgeSet(restrictedPairs);
  const errors = [];

  if (!Array.isArray(assignments)) {
    return { valid: false, errors: ['Assignments must be an array.'] };
  }
  if (assignments.length !== ids.length) {
    errors.push(`Expected ${ids.length} assignments, found ${assignments.length}.`);
  }

  const givers = new Set();
  const recipients = new Set();

  for (const a of assignments) {
    const { giverId, recipientId } = a || {};
    if (!idSet.has(giverId)) {
      errors.push(`Unknown giver: ${giverId}`);
      continue;
    }
    if (!idSet.has(recipientId)) {
      errors.push(`Unknown recipient: ${recipientId}`);
      continue;
    }
    if (givers.has(giverId)) {
      errors.push(`Duplicate giver assignment for ${giverId}`);
    }
    if (recipients.has(recipientId)) {
      errors.push(`Duplicate recipient assignment for ${recipientId}`);
    }
    if (giverId === recipientId) {
      errors.push(`Self-match detected for ${giverId}`);
    }
    if (forbidden.has(`${giverId}::${recipientId}`)) {
      errors.push(`Restricted pair violation between ${giverId} and ${recipientId}`);
    }
    givers.add(giverId);
    recipients.add(recipientId);
  }

  for (const id of ids) {
    if (!givers.has(id)) errors.push(`Participant ${id} has no recipient assigned.`);
    if (!recipients.has(id)) errors.push(`Participant ${id} is not receiving from anyone.`);
  }

  if (errors.length === 0 && requireSingleCycle) {
    const { cycleCount } = analyzeCycles(assignments);
    if (cycleCount !== 1) {
      errors.push(`Single-cycle mode requires 1 loop, but found ${cycleCount} smaller loops.`);
    }
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Post-solve 2-opt affinity optimization using valid edge swaps.
 * Strictly preserves bijection, no self-matches, restrictions, and optional single cycle.
 */
function optimizeAffinity2Opt(
  assignments,
  forbidden,
  tagsById,
  { requireSingleCycle = false, maxPasses = 30 } = {},
) {
  const working = assignments.map((a) => ({ ...a }));
  const hasTags = working.some((a) => getTagSet(tagsById, a.giverId).size > 0);
  if (!hasTags || working.length < 3) return working;

  for (let pass = 0; pass < maxPasses; pass += 1) {
    let improved = false;
    for (let i = 0; i < working.length; i += 1) {
      for (let j = i + 1; j < working.length; j += 1) {
        const g1 = working[i].giverId;
        const r1 = working[i].recipientId;
        const g2 = working[j].giverId;
        const r2 = working[j].recipientId;

        if (!isEdgeAllowed(g1, r2, forbidden) || !isEdgeAllowed(g2, r1, forbidden)) continue;

        const currentScore =
          scorePairAffinity(g1, r1, tagsById) + scorePairAffinity(g2, r2, tagsById);
        const swappedScore =
          scorePairAffinity(g1, r2, tagsById) + scorePairAffinity(g2, r1, tagsById);
        if (swappedScore <= currentScore) continue;

        working[i].recipientId = r2;
        working[j].recipientId = r1;

        if (requireSingleCycle && analyzeCycles(working).cycleCount !== 1) {
          // Revert swap that splits the Hamiltonian cycle
          working[i].recipientId = r1;
          working[j].recipientId = r2;
          continue;
        }
        improved = true;
      }
    }
    if (!improved) break;
  }
  return working;
}

/**
 * Internal feasibility solver (supports optional Hamiltonian single-cycle constraint).
 */
function solveCore(ids, restrictedPairs, { maxSteps, rng, requireSingleCycle, tagsById }) {
  const forbidden = buildForbiddenEdgeSet(restrictedPairs);
  const candidatesByGiver = new Map();
  const inDegree = new Map(ids.map((id) => [id, 0]));

  for (const g of ids) {
    const allowed = ids.filter((r) => isEdgeAllowed(g, r, forbidden));
    if (allowed.length === 0) {
      return { ok: false, code: 'ZERO_OUT_DEGREE', blockedId: g, steps: 0 };
    }
    // Randomize first, then softly bias toward higher tag affinity so initial solutions are rich
    const shuffled = shuffle(allowed, rng);
    if (tagsById && getTagSet(tagsById, g).size > 0) {
      shuffled.sort(
        (r1, r2) => scorePairAffinity(g, r2, tagsById) - scorePairAffinity(g, r1, tagsById),
      );
    }
    candidatesByGiver.set(g, shuffled);
    for (const r of allowed) {
      inDegree.set(r, (inDegree.get(r) || 0) + 1);
    }
  }

  for (const r of ids) {
    if ((inDegree.get(r) || 0) === 0) {
      return { ok: false, code: 'ZERO_IN_DEGREE', blockedId: r, steps: 0 };
    }
  }

  let steps = 0;
  let stepLimitHit = false;

  if (requireSingleCycle) {
    // Hamiltonian cycle search with degree-ordered pruning
    const start = ids[rng(ids.length)];
    const visited = new Set([start]);
    const path = [start];

    function hamBacktrack(current) {
      if (path.length === ids.length) {
        return isEdgeAllowed(current, start, forbidden);
      }
      steps += 1;
      if (steps > maxSteps) {
        stepLimitHit = true;
        return false;
      }

      const nextCandidates = candidatesByGiver
        .get(current)
        .filter((r) => !visited.has(r));

      // Warnsdorff-style heuristic: prefer unvisited nodes with fewest remaining onward moves
      nextCandidates.sort((a, b) => {
        const degA = candidatesByGiver.get(a).filter((x) => !visited.has(x) && x !== a).length;
        const degB = candidatesByGiver.get(b).filter((x) => !visited.has(x) && x !== b).length;
        return degA - degB;
      });

      for (const nextNode of nextCandidates) {
        visited.add(nextNode);
        path.push(nextNode);

        // Quick feasibility guard: start must still be reachable from at least one unvisited node
        const canCloseLater =
          path.length === ids.length ||
          ids.some((u) => !visited.has(u) && isEdgeAllowed(u, start, forbidden));

        if (canCloseLater && hamBacktrack(nextNode)) {
          return true;
        }
        path.pop();
        visited.delete(nextNode);
        if (stepLimitHit) return false;
      }
      return false;
    }

    const solved = hamBacktrack(start);
    if (!solved) {
      return {
        ok: false,
        code: stepLimitHit ? 'SEARCH_LIMIT' : 'IMPOSSIBLE_MATCH',
        steps,
      };
    }

    const assignments = path.map((giverId, idx) => ({
      giverId,
      recipientId: path[(idx + 1) % path.length],
    }));
    return { ok: true, assignments, steps, forbidden };
  }

  // Standard bijection search using MRV backtracking + forward checking
  const assignedGiver = new Map();
  const usedRecipients = new Set();
  const giverOrder = shuffle(ids, rng);

  function pickNextGiver() {
    let bestGiver = null;
    let bestCandidates = null;
    for (const g of giverOrder) {
      if (assignedGiver.has(g)) continue;
      const remaining = candidatesByGiver.get(g).filter((r) => !usedRecipients.has(r));
      if (remaining.length === 0) return { deadEnd: true };
      if (bestCandidates === null || remaining.length < bestCandidates.length) {
        bestGiver = g;
        bestCandidates = remaining;
        if (remaining.length === 1) break;
      }
    }
    return { deadEnd: false, giver: bestGiver, candidates: bestCandidates };
  }

  function hasUnusedInDegree() {
    for (const r of ids) {
      if (usedRecipients.has(r)) continue;
      let canReceive = false;
      for (const g of ids) {
        if (assignedGiver.has(g)) continue;
        if (isEdgeAllowed(g, r, forbidden)) {
          canReceive = true;
          break;
        }
      }
      if (!canReceive) return false;
    }
    return true;
  }

  function backtrack() {
    if (assignedGiver.size === ids.length) return true;
    steps += 1;
    if (steps > maxSteps) {
      stepLimitHit = true;
      return false;
    }
    const next = pickNextGiver();
    if (next.deadEnd) return false;
    for (const recipient of next.candidates) {
      assignedGiver.set(next.giver, recipient);
      usedRecipients.add(recipient);
      if (hasUnusedInDegree() && backtrack()) return true;
      assignedGiver.delete(next.giver);
      usedRecipients.delete(recipient);
      if (stepLimitHit) return false;
    }
    return false;
  }

  const solved = backtrack();
  if (!solved) {
    return {
      ok: false,
      code: stepLimitHit ? 'SEARCH_LIMIT' : 'IMPOSSIBLE_MATCH',
      steps,
    };
  }

  const assignments = ids.map((giverId) => ({
    giverId,
    recipientId: assignedGiver.get(giverId),
  }));
  return { ok: true, assignments, steps, forbidden };
}

/**
 * Produces minimal conflict diagnostics explaining which restriction(s) to relax.
 */
function diagnoseConflict(ids, restrictedPairs, { nameById = {}, requireSingleCycle = false, rng }) {
  const label = (id) => nameById[id] || id;
  const relaxingSuggestions = [];

  if (restrictedPairs.length > 0 && restrictedPairs.length <= 25) {
    for (let i = 0; i < restrictedPairs.length; i += 1) {
      const subset = restrictedPairs.filter((_, idx) => idx !== i);
      const attempt = solveCore(ids, subset, {
        maxSteps: 6000,
        rng,
        requireSingleCycle,
        tagsById: {},
      });
      if (attempt.ok) {
        const pair = restrictedPairs[i];
        const arrow = String(pair.direction || 'MUTUAL').toUpperCase() === 'ONE_WAY' ? '→' : '↔';
        relaxingSuggestions.push(
          `Remove "${label(pair.userA)} ${arrow} ${label(pair.userB)}"`,
        );
        if (relaxingSuggestions.length >= 3) break;
      }
    }
  }

  let singleCycleBlocking = false;
  if (requireSingleCycle) {
    const withoutCycle = solveCore(ids, restrictedPairs, {
      maxSteps: 6000,
      rng,
      requireSingleCycle: false,
      tagsById: {},
    });
    if (withoutCycle.ok) singleCycleBlocking = true;
  }

  return { relaxingSuggestions, singleCycleBlocking };
}

/**
 * Generates a valid randomized Secret Santa matching using MRV backtracking
 * with forward checking, optional single Hamiltonian cycle, and 2-opt affinity optimization.
 */
export function generateMatching(
  participantIds,
  restrictedPairs = [],
  {
    maxSteps = 60000,
    rng = (n) => randomInt(n),
    nameById = {},
    tagsById = {},
    requireSingleCycle = false,
  } = {},
) {
  const startTime = performance.now();
  const ids = [...new Set(participantIds)];
  const label = (id) => nameById[id] || 'A participant';

  if (ids.length < MIN_PARTICIPANTS) {
    return {
      ok: false,
      code: 'TOO_FEW_PARTICIPANTS',
      error: `At least ${MIN_PARTICIPANTS} participants are required to run matching so nobody can deduce who drew them.`,
    };
  }
  if (ids.length > MAX_PARTICIPANTS) {
    return {
      ok: false,
      code: 'TOO_MANY_PARTICIPANTS',
      error: `Events support up to ${MAX_PARTICIPANTS} participants for atomic matching.`,
    };
  }

  const solved = solveCore(ids, restrictedPairs, {
    maxSteps,
    rng,
    requireSingleCycle,
    tagsById,
  });

  if (!solved.ok) {
    if (solved.code === 'ZERO_OUT_DEGREE') {
      const diag = diagnoseConflict(ids, restrictedPairs, { nameById, requireSingleCycle, rng });
      const hint =
        diag.relaxingSuggestions.length > 0
          ? ` Suggestion: ${diag.relaxingSuggestions[0]}.`
          : '';
      return {
        ok: false,
        code: 'IMPOSSIBLE_MATCH',
        diagnostics: diag,
        error: `${label(solved.blockedId)} has no eligible recipient because of restricted pairs.${hint}`,
      };
    }
    if (solved.code === 'ZERO_IN_DEGREE') {
      const diag = diagnoseConflict(ids, restrictedPairs, { nameById, requireSingleCycle, rng });
      const hint =
        diag.relaxingSuggestions.length > 0
          ? ` Suggestion: ${diag.relaxingSuggestions[0]}.`
          : '';
      return {
        ok: false,
        code: 'IMPOSSIBLE_MATCH',
        diagnostics: diag,
        error: `${label(solved.blockedId)} cannot receive a gift from anyone because of restricted pairs.${hint}`,
      };
    }

    const diag = diagnoseConflict(ids, restrictedPairs, { nameById, requireSingleCycle, rng });
    let message =
      solved.code === 'SEARCH_LIMIT'
        ? 'Could not find a valid match within the safety limit because restrictions are too tight.'
        : 'No valid Secret Santa matching exists with the current restricted pairs.';
    if (diag.singleCycleBlocking) {
      message += ' Turning off "Single Giant Loop" unlocks a valid match with your current rules.';
    } else if (diag.relaxingSuggestions.length > 0) {
      message += ` Try: ${diag.relaxingSuggestions.join(' OR ')}.`;
    } else {
      message += ' Please remove a restriction or invite another participant.';
    }

    return {
      ok: false,
      code: solved.code,
      diagnostics: diag,
      error: message,
    };
  }

  const optimized = optimizeAffinity2Opt(solved.assignments, solved.forbidden, tagsById, {
    requireSingleCycle,
  });

  const validation = validateMatching(ids, optimized, restrictedPairs, { requireSingleCycle });
  if (!validation.valid) {
    return {
      ok: false,
      code: 'VALIDATION_FAILED',
      error: `Generated matching failed safety validation: ${validation.errors[0]}`,
    };
  }

  const proof = buildProofCertificate({
    assignments: optimized,
    restrictedPairs,
    tagsById,
    requireSingleCycle,
    solveTimeMs: performance.now() - startTime,
    backtrackSteps: solved.steps,
    algorithm: requireSingleCycle
      ? 'HAMILTONIAN_CYCLE_WARNSDORFF_2OPT'
      : 'MRV_BACKTRACK_FORWARD_CHECK_2OPT',
  });

  return { ok: true, assignments: optimized, proof };
}

/**
 * Deterministic comparator for reproducible dropout previews & execution.
 */
function sortEdgesDeterministic(edges) {
  return [...edges].sort((a, b) =>
    `${a.giverId}::${a.recipientId}`.localeCompare(`${b.giverId}::${b.recipientId}`),
  );
}

/**
 * Plans a dropout rematch after a participant leaves a matched event.
 * Preserves as many existing assignments as possible (deterministic ordering):
 * 1) 1-edge repair (G -> R): only 1 giver changes.
 * 2) 2-edge swap repair (G -> V, U -> R): only 2 givers change.
 * 3) 3-edge swap repair: only 3 givers change.
 * 4) Full rematch fallback (requires explicit organizer confirmation).
 */
export function planDropoutRematch({
  currentAssignments,
  remainingIds,
  droppedUserId,
  restrictedPairs = [],
  rng = (n) => randomInt(n),
  nameById = {},
  tagsById = {},
  requireSingleCycle = false,
}) {
  const startTime = performance.now();
  const uniqueRemaining = [...new Set(remainingIds)].filter((id) => id !== droppedUserId);

  if (uniqueRemaining.length < MIN_PARTICIPANTS) {
    return {
      strategy: 'impossible',
      canProceed: false,
      requiresFullRematchConfirmation: false,
      affectedCount: 0,
      preservedCount: 0,
      message: `Removing this participant leaves only ${uniqueRemaining.length} participant(s). At least ${MIN_PARTICIPANTS} participants are required for a Secret Santa exchange.`,
    };
  }

  const forbidden = buildForbiddenEdgeSet(restrictedPairs);
  const giverEdge = currentAssignments.find((a) => a.recipientId === droppedUserId);
  const recipientEdge = currentAssignments.find((a) => a.giverId === droppedUserId);

  if (!giverEdge || !recipientEdge) {
    const full = generateMatching(uniqueRemaining, restrictedPairs, {
      rng,
      nameById,
      tagsById,
      requireSingleCycle,
    });
    if (!full.ok) {
      return {
        strategy: 'impossible',
        canProceed: false,
        requiresFullRematchConfirmation: false,
        affectedCount: 0,
        preservedCount: 0,
        message: full.error,
      };
    }
    return {
      strategy: 'full',
      canProceed: true,
      requiresFullRematchConfirmation: true,
      affectedCount: uniqueRemaining.length,
      preservedCount: 0,
      newAssignments: full.assignments,
      changedGiverIds: uniqueRemaining,
      proof: full.proof,
      message:
        'Existing assignments did not include this participant cleanly. A complete rematch of all remaining participants is required.',
    };
  }

  const G = giverEdge.giverId;
  const R = recipientEdge.recipientId;
  const preserved = sortEdgesDeterministic(
    currentAssignments.filter((a) => a.giverId !== droppedUserId && a.recipientId !== droppedUserId),
  );

  function packagePartial(replacedEdges, addedEdges, note) {
    const replacedGivers = new Set(replacedEdges.map((e) => e.giverId));
    const candidate = [
      ...preserved.filter((e) => !replacedGivers.has(e.giverId)),
      ...addedEdges,
    ];
    const check = validateMatching(uniqueRemaining, candidate, restrictedPairs, {
      requireSingleCycle,
    });
    if (!check.valid) return null;

    const changedGiverIds = addedEdges.map((e) => e.giverId);
    const preservedCount = uniqueRemaining.length - changedGiverIds.length;
    const proof = buildProofCertificate({
      assignments: candidate,
      restrictedPairs,
      tagsById,
      requireSingleCycle,
      solveTimeMs: performance.now() - startTime,
      backtrackSteps: 0,
      algorithm: `PARTIAL_REPAIR_${changedGiverIds.length}_EDGE`,
    });
    return {
      strategy: 'partial',
      canProceed: true,
      requiresFullRematchConfirmation: false,
      affectedCount: changedGiverIds.length,
      preservedCount,
      newAssignments: candidate,
      changedGiverIds,
      proof,
      message: note(changedGiverIds.length, preservedCount),
    };
  }

  // Case 1: Direct bridge G -> R (1 giver affected, all others preserved).
  if (isEdgeAllowed(G, R, forbidden)) {
    const direct = packagePartial(
      [],
      [{ giverId: G, recipientId: R }],
      (affected, kept) =>
        `Partial rematch ready: only ${affected} giver's assignment needs updating, and ${kept} existing match(es) remain completely unchanged.`,
    );
    if (direct) return direct;
  }

  // Case 2: Swap with one preserved edge U -> V => G -> V, U -> R (2 givers affected).
  for (const edge of preserved) {
    const { giverId: U, recipientId: V } = edge;
    if (isEdgeAllowed(G, V, forbidden) && isEdgeAllowed(U, R, forbidden)) {
      const swap2 = packagePartial(
        [edge],
        [
          { giverId: G, recipientId: V },
          { giverId: U, recipientId: R },
        ],
        (affected, kept) =>
          `Partial rematch ready: ${affected} giver assignments will be updated to respect restrictions, while ${kept} existing match(es) remain unchanged.`,
      );
      if (swap2) return swap2;
    }
  }

  // Case 3: Swap with two preserved edges (no premature 25-pair cap; deterministic search).
  for (let i = 0; i < preserved.length; i += 1) {
    const e1 = preserved[i];
    if (!isEdgeAllowed(G, e1.recipientId, forbidden)) continue;
    for (let j = 0; j < preserved.length; j += 1) {
      if (i === j) continue;
      const e2 = preserved[j];
      if (
        isEdgeAllowed(e1.giverId, e2.recipientId, forbidden) &&
        isEdgeAllowed(e2.giverId, R, forbidden)
      ) {
        const swap3 = packagePartial(
          [e1, e2],
          [
            { giverId: G, recipientId: e1.recipientId },
            { giverId: e1.giverId, recipientId: e2.recipientId },
            { giverId: e2.giverId, recipientId: R },
          ],
          (affected, kept) =>
            `Partial rematch ready: ${affected} giver assignments will be updated to keep restrictions intact, while ${kept} existing match(es) remain unchanged.`,
        );
        if (swap3) return swap3;
      }
    }
  }

  // Case 4: Partial repair impossible -> check full rematch feasibility.
  const full = generateMatching(uniqueRemaining, restrictedPairs, {
    rng,
    nameById,
    tagsById,
    requireSingleCycle,
  });
  if (!full.ok) {
    return {
      strategy: 'impossible',
      canProceed: false,
      requiresFullRematchConfirmation: false,
      affectedCount: 0,
      preservedCount: 0,
      message: `A partial rematch is impossible and a full rematch also cannot succeed: ${full.error}`,
    };
  }

  return {
    strategy: 'full',
    canProceed: true,
    requiresFullRematchConfirmation: true,
    affectedCount: uniqueRemaining.length,
    preservedCount: 0,
    newAssignments: full.assignments,
    changedGiverIds: uniqueRemaining,
    proof: full.proof,
    message:
      'A safe partial rematch is not possible without breaking self-match, single-cycle, or restricted-pair rules. A complete rematch of all remaining participants is required — please confirm to proceed.',
  };
}
