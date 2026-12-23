import { z } from 'zod';
import { reportSchema, NOTIFICATION_TYPES } from '@social-platform/shared';
import { parseBody } from '../lib/validate.js';
import { safeNotify } from '../lib/notifications.js';
import {
  likeUser,
  unlikeUser,
  unmatchUser,
  listMatches,
  blockUser,
  unblockUser,
  listBlocks,
  reportUser,
} from '../lib/social.js';

// Social-graph endpoints for the authenticated user. The acting id is always
// req.user.id (set by requireAuth) — never taken from the body — so a user acts
// only as themselves (IDOR-safe). Likes and blocks are idempotent.

const targetSchema = z.object({ targetUserId: z.string().trim().min(1) });

export async function postLike(req, res) {
  const { targetUserId } = parseBody(targetSchema, req.body);
  const result = await likeUser(req.user.id, targetUserId);
  if (result.match) {
    // Tell both sides it's a mutual match.
    await safeNotify(targetUserId, {
      type: NOTIFICATION_TYPES.NEW_MATCH,
      title: "It's a match! 🎉",
      body: 'You both liked each other. Say hello!',
      data: { userId: req.user.id },
    });
    await safeNotify(req.user.id, {
      type: NOTIFICATION_TYPES.NEW_MATCH,
      title: "It's a match! 🎉",
      body: 'You both liked each other. Say hello!',
      data: { userId: targetUserId },
    });
  }
  res.status(201).json(result);
}

export async function deleteLike(req, res) {
  res.json(await unlikeUser(req.user.id, req.params.userId));
}

export async function deleteMatch(req, res) {
  res.json(await unmatchUser(req.user.id, req.params.userId));
}

export async function getMatches(req, res) {
  const cursor = typeof req.query.cursor === 'string' ? req.query.cursor : undefined;
  res.json(await listMatches(req.user.id, { cursor, limit: req.query.limit }));
}

export async function postBlock(req, res) {
  const { targetUserId } = parseBody(targetSchema, req.body);
  res.status(201).json(await blockUser(req.user.id, targetUserId));
}

export async function deleteBlock(req, res) {
  res.json(await unblockUser(req.user.id, req.params.userId));
}

export async function getBlocks(req, res) {
  res.json(await listBlocks(req.user.id));
}

export async function postReport(req, res) {
  const data = parseBody(reportSchema, req.body);
  res.status(201).json(await reportUser(req.user.id, data));
}
