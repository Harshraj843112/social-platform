import { z } from 'zod';
import { getWalletSummary, recharge, listTransactions } from '../lib/wallet.js';
import { parseBody } from '../lib/validate.js';

// Wallet endpoints for the authenticated user. Every query is scoped to
// req.user.id (set by requireAuth) — an id is never taken from the request body
// or query, so one user can never read or top up another's wallet (IDOR-safe).
//
// NOTE: /recharge is a MOCK credit (sandbox) — no real payment is processed.

const rechargeSchema = z.object({
  amountMinor: z.number().int().positive(),
  // A client-supplied key so a retried recharge credits at most once.
  idempotencyKey: z.string().min(1).max(200),
});

export async function getMyWallet(req, res) {
  const wallet = await getWalletSummary(req.user.id);
  res.json({ wallet });
}

export async function postRecharge(req, res) {
  const { amountMinor, idempotencyKey } = parseBody(rechargeSchema, req.body);
  const wallet = await recharge({ userId: req.user.id, amountMinor, idempotencyKey });
  res.status(201).json({ wallet });
}

export async function getMyTransactions(req, res) {
  const cursor = typeof req.query.cursor === 'string' ? req.query.cursor : undefined;
  const page = await listTransactions(req.user.id, { cursor, limit: req.query.limit });
  res.json(page);
}
