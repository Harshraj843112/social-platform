import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { getNotifications, postRead, postReadAll } from '../controllers/notificationController.js';

export const notificationRouter = Router();

notificationRouter.get('/', requireAuth, getNotifications);
notificationRouter.post('/read-all', requireAuth, postReadAll);
notificationRouter.post('/:id/read', requireAuth, postRead);
