import { z } from 'zod';

// Block & report domain logic, shared by the API (enforcement) and the web app
// (UI gating). Pure functions over plain data — no DB, no I/O — so both sides
// decide identically. Persistence and endpoints come in the Phase 3 API layer.

/** Why one user reports another. OTHER carries a free-text note. */
export const REPORT_REASONS = Object.freeze({
  SPAM: 'SPAM',
  HARASSMENT: 'HARASSMENT',
  NUDITY: 'NUDITY',
  SCAM: 'SCAM',
  UNDERAGE: 'UNDERAGE',
  IMPERSONATION: 'IMPERSONATION',
  OTHER: 'OTHER',
});

const REPORT_REASON_VALUES = Object.freeze(Object.values(REPORT_REASONS));

/** A user reporting another user. The reporter comes from the session, never the body. */
export const reportSchema = z.object({
  targetUserId: z.string().trim().min(1, 'A user to report is required.'),
  reason: z.enum([...REPORT_REASON_VALUES]),
  note: z.string().trim().max(1000, 'The note is too long.').optional(),
});

/** Reject a self-report (a user cannot report themselves). */
export function assertNotSelf(reporterId, targetId) {
  if (reporterId === targetId) {
    throw new Error('You cannot report yourself.');
  }
}

/** Reject a self-block (a user cannot block themselves). */
export function assertCanBlock(blockerId, targetId) {
  if (blockerId === targetId) {
    throw new Error('You cannot block yourself.');
  }
}

/**
 * True if either user has blocked the other. A block is one-directional in the
 * data ({ blockerId, blockedId }) but blocking is enforced BOTH ways: once A
 * blocks B, neither can reach the other.
 */
export function isBlockedEitherWay(aId, bId, blocks) {
  if (!Array.isArray(blocks)) return false;
  return blocks.some(
    (block) =>
      block &&
      ((block.blockerId === aId && block.blockedId === bId) ||
        (block.blockerId === bId && block.blockedId === aId)),
  );
}

/** Whether two users may interact (discover, match, chat, call). */
export function canInteract(viewerId, targetId, blocks) {
  return !isBlockedEitherWay(viewerId, targetId, blocks);
}

/**
 * Remove from `candidates` (each an object with an `id`) anyone the viewer has
 * blocked or who has blocked the viewer. Malformed input is treated as empty.
 */
export function filterBlocked(viewerId, candidates, blocks) {
  if (!Array.isArray(candidates)) return [];
  return candidates.filter(
    (candidate) => candidate && !isBlockedEitherWay(viewerId, candidate.id, blocks),
  );
}
