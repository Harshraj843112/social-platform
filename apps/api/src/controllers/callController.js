import { z } from 'zod';
import { NOTIFICATION_TYPES } from '@social-platform/shared';
import { parseBody } from '../lib/validate.js';
import { httpError } from '../middleware/error.js';
import { prisma } from '../lib/prisma.js';
import { mintCallToken } from '../lib/livekit.js';
import {
  emitToUser,
  emitToCall,
  startBillingLoop,
  stopBillingLoop,
} from '../lib/realtime.js';
import { safeNotify } from '../lib/notifications.js';
import * as calls from '../lib/calls.js';

// Paid-call endpoints. Every action first loads the call via calls.getCall, which
// 404s anyone who is not a participant (IDOR-safe); then role is refined — only
// the caller pays/consents, only the callee answers. The money engine
// (lib/calls.js) is authoritative; these handlers are a thin HTTP surface that
// also pushes Socket.IO signalling to the other participant.

const initiateSchema = z.object({
  calleeId: z.string().trim().min(1),
  type: z.enum(['AUDIO', 'VIDEO']).default('AUDIO'),
});

/** Convert a Call's BigInt money columns to Numbers so res.json never throws. */
function toJsonCall(call) {
  return {
    ...call,
    pricePerMinuteMinor: Number(call.pricePerMinuteMinor),
    chargedMinor: Number(call.chargedMinor),
  };
}

function requireRole(call, userId, who) {
  const expected = who === 'caller' ? call.callerId : call.calleeId;
  if (expected !== userId) throw httpError(403, 'FORBIDDEN', `Only the ${who} can do this.`);
}

export async function postInitiate(req, res) {
  const { calleeId, type } = parseBody(initiateSchema, req.body);
  const call = await calls.initiateCall({ callerId: req.user.id, calleeId, type });

  const from = await prisma.user.findUnique({
    where: { id: req.user.id },
    select: { id: true, displayName: true, profile: { select: { avatarUrl: true } } },
  });
  emitToUser(calleeId, 'call:incoming', {
    call: toJsonCall(call),
    from: { id: from.id, displayName: from.displayName, avatarUrl: from.profile?.avatarUrl ?? null },
  });
  res.status(201).json({ call: toJsonCall(call) });
}

export async function getOne(req, res) {
  const call = await calls.getCall(req.params.id, req.user.id);
  res.json({ call: toJsonCall(call) });
}

export async function getHistory(req, res) {
  const { calls: rows, nextCursor } = await calls.listCallHistory(req.user.id, {
    cursor: req.query.cursor,
    limit: req.query.limit,
  });
  res.json({ calls: rows, nextCursor });
}

export async function getToken(req, res) {
  const call = await calls.getCall(req.params.id, req.user.id);
  res.json({ media: mintCallToken({ room: call.livekitRoom, identity: req.user.id }) });
}

export async function postRing(req, res) {
  const call = await calls.getCall(req.params.id, req.user.id);
  requireRole(call, req.user.id, 'caller');
  const updated = await calls.ringCall(call.id);
  emitToUser(updated.calleeId, 'call:ringing', { callId: updated.id });
  res.json({ call: toJsonCall(updated) });
}

export async function postAccept(req, res) {
  const call = await calls.getCall(req.params.id, req.user.id);
  requireRole(call, req.user.id, 'callee');
  const updated = await calls.acceptCall(call.id);
  emitToUser(updated.callerId, 'call:accepted', { callId: updated.id });
  res.json({ call: toJsonCall(updated) });
}

export async function postReject(req, res) {
  const call = await calls.getCall(req.params.id, req.user.id);
  requireRole(call, req.user.id, 'callee');
  const updated = await calls.rejectCall(call.id);
  emitToUser(updated.callerId, 'call:rejected', { callId: updated.id });
  res.json({ call: toJsonCall(updated) });
}

export async function postCancel(req, res) {
  const call = await calls.getCall(req.params.id, req.user.id);
  requireRole(call, req.user.id, 'caller');
  // "Missed" = the caller gave up while it was still ringing (callee never accepted).
  const wasRinging = call.status === 'CREATED' || call.status === 'RINGING';
  const updated = await calls.cancelCall(call.id);
  emitToUser(updated.calleeId, 'call:cancelled', { callId: updated.id });
  if (wasRinging) {
    await safeNotify(updated.calleeId, {
      type: NOTIFICATION_TYPES.MISSED_CALL,
      title: 'Missed call',
      body: 'You missed an incoming call.',
      data: { callId: updated.id, type: updated.type },
    });
  }
  res.json({ call: toJsonCall(updated) });
}

export async function postConnect(req, res) {
  const call = await calls.getCall(req.params.id, req.user.id); // either participant
  const updated = await calls.connectCall(call.id);
  emitToCall(updated, 'call:connected', {
    callId: updated.id,
    freeTrialSeconds: updated.freeTrialSeconds,
  });
  res.json({ call: toJsonCall(updated) });
}

export async function postTrialExpired(req, res) {
  const call = await calls.getCall(req.params.id, req.user.id); // either participant
  const updated = await calls.expireTrial(call.id);
  emitToUser(updated.callerId, 'call:consent-required', {
    callId: updated.id,
    pricePerMinuteMinor: Number(updated.pricePerMinuteMinor),
  });
  res.json({ call: toJsonCall(updated) });
}

export async function postConsent(req, res) {
  const call = await calls.getCall(req.params.id, req.user.id);
  requireRole(call, req.user.id, 'caller'); // only the paying side consents
  const updated = await calls.consentPaid(call.id);
  if (updated.status === 'PAID_ACTIVE') {
    startBillingLoop(updated); // server-driven billing from here on
    emitToCall(updated, 'call:paid-started', { callId: updated.id });
  } else {
    // Could not afford paid time — the engine ended the call.
    emitToCall(updated, 'call:ended', { callId: updated.id, reason: updated.endReason });
  }
  res.json({ call: toJsonCall(updated) });
}

export async function postTick(req, res) {
  const call = await calls.getCall(req.params.id, req.user.id);
  requireRole(call, req.user.id, 'caller');
  res.json(await calls.chargeTick(call.id));
}

export async function postEnd(req, res) {
  const call = await calls.getCall(req.params.id, req.user.id); // either participant may hang up
  stopBillingLoop(call.id);
  const updated = await calls.endCall(call.id, 'ENDED_BY_USER');
  emitToCall(updated, 'call:ended', { callId: updated.id, reason: 'ENDED_BY_USER' });
  res.json({ call: toJsonCall(updated) });
}
