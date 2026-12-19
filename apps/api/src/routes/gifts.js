import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { getCatalog, postGift, getHistory } from '../controllers/giftController.js';

export const giftRouter = Router();

giftRouter.get('/catalog', requireAuth, getCatalog);
giftRouter.get('/history', requireAuth, getHistory); // ?direction=received|sent
giftRouter.post('/', requireAuth, postGift); // { recipientId, giftCode }
