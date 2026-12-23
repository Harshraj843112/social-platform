import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import {
  getEarnings,
  getEarningsTimeline,
  getMyWithdrawals,
  postWithdrawal,
  adminListWithdrawals,
  adminDecideWithdrawal,
} from '../controllers/payoutController.js';

export const payoutRouter = Router();

// Host-facing: a user manages only their own earnings/withdrawals.
payoutRouter.get('/earnings', requireAuth, getEarnings);
payoutRouter.get('/earnings/timeline', requireAuth, getEarningsTimeline);
payoutRouter.get('/withdrawals', requireAuth, getMyWithdrawals);
payoutRouter.post('/withdrawals', requireAuth, postWithdrawal);

// Admin-facing: review + decide any withdrawal. The money logic (reserve/refund)
// lives in lib/payouts.js; these are just the role-gated doors to it.
payoutRouter.get('/admin/withdrawals', requireAuth, requireRole('ADMIN'), adminListWithdrawals);
payoutRouter.post(
  '/admin/withdrawals/:id/decide',
  requireAuth,
  requireRole('ADMIN'),
  adminDecideWithdrawal,
);
