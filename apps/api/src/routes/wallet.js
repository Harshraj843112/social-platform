import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { authRateLimit } from '../middleware/rateLimit.js';
import { getMyWallet, postRecharge, getMyTransactions } from '../controllers/walletController.js';

export const walletRouter = Router();

walletRouter.get('/me', requireAuth, getMyWallet);
// Mock recharge carries the stricter auth limiter (it mutates money).
walletRouter.post('/recharge', requireAuth, authRateLimit, postRecharge);
walletRouter.get('/transactions', requireAuth, getMyTransactions);
