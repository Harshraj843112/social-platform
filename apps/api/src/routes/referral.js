import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { getMyReferral } from '../controllers/referralController.js';

// GET /referral — the signed-in user's own invite code + stats. The bonus itself
// is applied at signup (see authController), not through a route.
export const referralRouter = Router();

referralRouter.get('/', requireAuth, getMyReferral);
