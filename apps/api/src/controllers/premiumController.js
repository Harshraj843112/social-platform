import { getPremiumStatus, purchasePremium } from '../lib/premium.js';
import { httpError } from '../middleware/error.js';

// Premium endpoints. Everything is scoped to req.user.id — a user reads and buys
// only their own premium, never anyone else's.

export async function getMyPremium(req, res) {
  res.json(await getPremiumStatus(req.user.id));
}

export async function postPurchasePremium(req, res) {
  // The client supplies a stable idempotency key so a retried purchase (double
  // click, flaky network) never charges twice.
  const idempotencyKey =
    typeof req.body?.idempotencyKey === 'string' ? req.body.idempotencyKey : null;
  if (!idempotencyKey) {
    throw httpError(400, 'IDEMPOTENCY_KEY_REQUIRED', 'An idempotency key is required.');
  }
  res.json(await purchasePremium({ userId: req.user.id, idempotencyKey }));
}
