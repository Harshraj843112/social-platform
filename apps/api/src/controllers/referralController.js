import { getReferralSummary } from '../lib/referral.js';

// Referral endpoints. A user only ever sees their OWN code and stats
// (req.user.id), never anyone else's — so there is no object-level access to leak.

export async function getMyReferral(req, res) {
  res.json(await getReferralSummary(req.user.id));
}
