import { z } from 'zod';
import { parseBody } from '../lib/validate.js';
import { httpError } from '../middleware/error.js';
import { mintCallToken } from '../lib/livekit.js';
import * as calls from '../lib/calls.js';

// Paid-call endpoints. Every action first loads the call via calls.getCall, which
// 404s anyone who is not a participant (IDOR-safe); then role is refined — only
// the caller pays/consents, only the callee answers. The money engine
// (lib/calls.js) is authoritative; these handlers are a thin HTTP surface.

const initiateSchema = z.object({
  calleeId: z.string().trim().min(1),
  type: z.enum(['AUDIO', 'VIDEO']).default('AUDIO'),
});

function requireRole(call, userId, who) {
  const expected = who === 'caller' ? call.callerId : call.calleeId;
  if (expected !== userId) throw httpError(403, 'FORBIDDEN', `Only the ${who} can do this.`);
}

export async function postInitiate(req, res) {
  const { calleeId, type } = parseBody(initiateSchema, req.body);
  const call = await calls.initiateCall({ callerId: req.user.id, calleeId, type });
  res.status(201).json({ call });
}

export async function getOne(req, res) {
  const call = await calls.getCall(req.params.id, req.user.id);
  res.json({ call });
}

export async function getToken(req, res) {
  const call = await calls.getCall(req.params.id, req.user.id);
  res.json({ media: mintCallToken({ room: call.livekitRoom, identity: req.user.id }) });
}

export async function postRing(req, res) {
  const call = await calls.getCall(req.params.id, req.user.id);
  requireRole(call, req.user.id, 'caller');
  res.json({ call: await calls.ringCall(call.id) });
}

export async function postAccept(req, res) {
  const call = await calls.getCall(req.params.id, req.user.id);
  requireRole(call, req.user.id, 'callee');
  res.json({ call: await calls.acceptCall(call.id) });
}

export async function postReject(req, res) {
  const call = await calls.getCall(req.params.id, req.user.id);
  requireRole(call, req.user.id, 'callee');
  res.json({ call: await calls.rejectCall(call.id) });
}

export async function postCancel(req, res) {
  const call = await calls.getCall(req.params.id, req.user.id);
  requireRole(call, req.user.id, 'caller');
  res.json({ call: await calls.cancelCall(call.id) });
}

export async function postConnect(req, res) {
  const call = await calls.getCall(req.params.id, req.user.id); // either participant
  res.json({ call: await calls.connectCall(call.id) });
}

export async function postTrialExpired(req, res) {
  const call = await calls.getCall(req.params.id, req.user.id); // either participant
  res.json({ call: await calls.expireTrial(call.id) });
}

export async function postConsent(req, res) {
  const call = await calls.getCall(req.params.id, req.user.id);
  requireRole(call, req.user.id, 'caller'); // only the paying side consents
  res.json({ call: await calls.consentPaid(call.id) });
}

export async function postTick(req, res) {
  const call = await calls.getCall(req.params.id, req.user.id);
  requireRole(call, req.user.id, 'caller'); // the paying client heartbeats
  res.json(await calls.chargeTick(call.id));
}

export async function postEnd(req, res) {
  const call = await calls.getCall(req.params.id, req.user.id); // either participant may hang up
  res.json({ call: await calls.endCall(call.id, 'ENDED_BY_USER') });
}
