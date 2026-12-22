import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { getMyPremium, postPurchasePremium } from '../controllers/premiumController.js';

// GET /premium — the signed-in user's premium status + plan price.
// POST /premium/purchase — buy one period with coins (mock billing; idempotent).
export const premiumRouter = Router();

premiumRouter.get('/', requireAuth, getMyPremium);
premiumRouter.post('/purchase', requireAuth, postPurchasePremium);
