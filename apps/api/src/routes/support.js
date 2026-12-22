import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import {
  postTicket,
  getMyTickets,
  getAllTickets,
  postReply,
} from '../controllers/supportController.js';

// Support / help desk. Users file and read their own tickets; admins list every
// ticket and reply. Admin routes are gated with requireRole('ADMIN').
export const supportRouter = Router();

supportRouter.post('/', requireAuth, postTicket);
supportRouter.get('/', requireAuth, getMyTickets);
supportRouter.get('/admin', requireAuth, requireRole('ADMIN'), getAllTickets);
supportRouter.post('/admin/:id/reply', requireAuth, requireRole('ADMIN'), postReply);
