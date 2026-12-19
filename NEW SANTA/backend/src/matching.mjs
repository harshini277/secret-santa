/**
 * Smart Secret Santa Matching Engine.
 *
 * Guarantees:
 * - Every participant gives to exactly one recipient.
 * - Every participant receives from exactly one giver.
 * - Nobody is matched with themselves.
 * - Restricted pairs (mutual exclusions: neither A->B nor B->A) are respected.
 * - Zero duplicate assignments.
 * - Clear diagnostics when a valid matching is impossible.
 * - Minimal-disruption partial rematching on post-match participant dropout.
 */

import { randomInt } from 'node:crypto';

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
 * Builds a lookup Set of forbidden directed edges "giver::recipient".
 * Restricted pairs are treated as mutual exclusions (neither A->B nor B->A).
 */
export function buildForbiddenEdgeSet(restrictedPairs = []) {
  const forbidden = new Set();
  for (const pair of restrictedPairs) {
    const a = pair?.userA ?? pair?.[0];
    const b = pair?.userB ?? pair?.[1];
    if (!a || !b || a === b) continue;
    forbidden.add(`${a}::${b}`);
    forbidden.add(`${b}::${a}`);
  }
  return forbidden;
}

function isEdgeAllowed(giverId, recipientId, forbidden) {
  if (!giverId || !recipientId || giverId === recipientId) return false;
  return !forbidden.has(`${giverId}::${recipientId}`);
}

/**
 * Validates all Secret Santa bijection & constraint invariants.
 */
export function validateMatching(participantIds, assignments, restrictedPairs = []) {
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

  return { valid: errors.length === 0, errors };
}

/**
 * Generates a valid randomized Secret Santa matching using MRV backtracking
 * with forward checking.
 */
export function generateMatching(
  participantIds,
  restrictedPairs = [],
  { maxSteps = 60000, rng = (n) => randomInt(n), nameById = {} } = {},
) {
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

  const forbidden = buildForbiddenEdgeSet(restrictedPairs);
  const candidatesByGiver = new Map();
  const inDegree = new Map(ids.map((id) => [id, 0]));

  for (const g of ids) {
    const allowed = ids.filter((r) => isEdgeAllowed(g, r, forbidden));
    if (allowed.length === 0) {
      return {
        ok: false,
        code: 'IMPOSSIBLE_MATCH',
        error: `${label(g)} has no eligible recipient because of restricted pairs. Please remove at least one restriction or invite another participant.`,
      };
    }
    candidatesByGiver.set(g, shuffle(allowed, rng));
    for (const r of allowed) {
      inDegree.set(r, (inDegree.get(r) || 0) + 1);
    }
  }

  for (const r of ids) {
    if ((inDegree.get(r) || 0) === 0) {
      return {
        ok: false,
        code: 'IMPOSSIBLE_MATCH',
        error: `${label(r)} cannot receive a gift from anyone because of restricted pairs. Please remove at least one restriction or invite another participant.`,
      };
    }
  }

  const assignedGiver = new Map();
  const usedRecipients = new Set();
  let steps = 0;
  let stepLimitHit = false;

  // Randomized tie-breaking order across unassigned givers.
  const giverOrder = shuffle(ids, rng);

  function pickNextGiver() {
    let bestGiver = null;
    let bestCandidates = null;

    for (const g of giverOrder) {
      if (assignedGiver.has(g)) continue;
      const remaining = candidatesByGiver.get(g).filter((r) => !usedRecipients.has(r));
      if (remaining.length === 0) {
        return { deadEnd: true };
      }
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

    const { giver, candidates } = next;
    for (const recipient of candidates) {
      assignedGiver.set(giver, recipient);
      usedRecipients.add(recipient);

      if (hasUnusedInDegree() && backtrack()) {
        return true;
      }

      assignedGiver.delete(giver);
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
      error: stepLimitHit
        ? 'Could not find a valid match within the safety limit because restrictions are too tight. Please loosen one or two restricted pairs and try again.'
        : 'No valid Secret Santa matching exists with the current restricted pairs. Please remove a restriction or invite another participant.',
    };
  }

  const assignments = ids.map((giverId) => ({
    giverId,
    recipientId: assignedGiver.get(giverId),
  }));

  const validation = validateMatching(ids, assignments, restrictedPairs);
  if (!validation.valid) {
    return {
      ok: false,
      code: 'VALIDATION_FAILED',
      error: `Generated matching failed safety validation: ${validation.errors[0]}`,
    };
  }

  return { ok: true, assignments };
}

/**
 * Plans a dropout rematch after a participant leaves a matched event.
 * Tries to preserve as many existing assignments as possible:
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
}) {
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
    const full = generateMatching(uniqueRemaining, restrictedPairs, { rng, nameById });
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
      message:
        'Existing assignments did not include this participant cleanly. A complete rematch of all remaining participants is required.',
    };
  }

  const G = giverEdge.giverId;
  const R = recipientEdge.recipientId;
  const preserved = currentAssignments.filter(
    (a) => a.giverId !== droppedUserId && a.recipientId !== droppedUserId,
  );

  // Helper to verify & package a partial repair.
  function packagePartial(replacedEdges, addedEdges, note) {
    const replacedGivers = new Set(replacedEdges.map((e) => e.giverId));
    const candidate = [
      ...preserved.filter((e) => !replacedGivers.has(e.giverId)),
      ...addedEdges,
    ];
    const check = validateMatching(uniqueRemaining, candidate, restrictedPairs);
    if (!check.valid) return null;

    const changedGiverIds = addedEdges.map((e) => e.giverId);
    const preservedCount = uniqueRemaining.length - changedGiverIds.length;
    return {
      strategy: 'partial',
      canProceed: true,
      requiresFullRematchConfirmation: false,
      affectedCount: changedGiverIds.length,
      preservedCount,
      newAssignments: candidate,
      changedGiverIds,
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
  const shuffledPreserved = shuffle(preserved, rng);
  for (const edge of shuffledPreserved) {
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

  // Case 3: Swap with two preserved edges (U1 -> V1, U2 -> V2) => G -> V1, U1 -> V2, U2 -> R (3 givers affected).
  const maxPairs = Math.min(shuffledPreserved.length, 25);
  for (let i = 0; i < maxPairs; i += 1) {
    const e1 = shuffledPreserved[i];
    if (!isEdgeAllowed(G, e1.recipientId, forbidden)) continue;
    for (let j = 0; j < maxPairs; j += 1) {
      if (i === j) continue;
      const e2 = shuffledPreserved[j];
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
  const full = generateMatching(uniqueRemaining, restrictedPairs, { rng, nameById });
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
    message:
      'A safe partial rematch is not possible without breaking self-match or restricted-pair rules. A complete rematch of all remaining participants is required — please confirm to proceed.',
  };
}
