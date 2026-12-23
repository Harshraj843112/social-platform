import { z } from 'zod';
import { NOTIFICATION_TYPES } from '@social-platform/shared';
import { parseBody } from '../lib/validate.js';
import { safeNotify } from '../lib/notifications.js';
import * as payouts from '../lib/payouts.js';

// Host earnings/withdrawals HTTP surface + the admin approval endpoints. The host
// endpoints act on req.user.id only (a host can never request against someone
// else's earnings); the admin endpoints are role-gated in the router.

const requestSchema = z.object({
  amountMinor: z.number().int().positive(),
  note: z.string().trim().max(200).optional(),
});

const decideSchema = z.object({
  approve: z.boolean(),
  note: z.string().trim().max(500).optional(),
});

export async function getEarnings(req, res) {
  res.json(await payouts.getEarningsSummary(req.user.id));
}

export async function getEarningsTimeline(req, res) {
  res.json(await payouts.earningsTimeline(req.user.id, { days: req.query.days }));
}

export async function getMyWithdrawals(req, res) {
  const { cursor, limit } = req.query;
  res.json(await payouts.listWithdrawals({ hostId: req.user.id, cursor, limit }));
}

export async function postWithdrawal(req, res) {
  const { amountMinor, note } = parseBody(requestSchema, req.body);
  const withdrawal = await payouts.requestWithdrawal(req.user.id, amountMinor, note);
  res.status(201).json({ withdrawal });
}

// ---- admin (role-gated in the router) ----

export async function adminListWithdrawals(req, res) {
  const { status, cursor, limit } = req.query;
  res.json(await payouts.listWithdrawals({ status, cursor, limit }));
}

export async function adminDecideWithdrawal(req, res) {
  const { approve, note } = parseBody(decideSchema, req.body);
  const withdrawal = await payouts.decideWithdrawal(req.params.id, req.user.id, { approve, note });
  await safeNotify(withdrawal.hostId, {
    type: NOTIFICATION_TYPES.WITHDRAWAL_DECIDED,
    title: withdrawal.status === 'PAID' ? 'Withdrawal approved' : 'Withdrawal rejected',
    body:
      withdrawal.status === 'PAID'
        ? 'Your payout has been approved and marked paid.'
        : `Your payout was rejected${note ? `: ${note}` : '.'}`,
    data: { withdrawalId: withdrawal.id, status: withdrawal.status },
  });
  res.json({ withdrawal });
}
