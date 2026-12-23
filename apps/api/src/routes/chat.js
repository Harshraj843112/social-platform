import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import {
  getConversations,
  postOpen,
  getMessages,
  postMessage,
  postRead,
  postMute,
} from '../controllers/chatController.js';

export const chatRouter = Router();

chatRouter.get('/conversations', requireAuth, getConversations);
chatRouter.post('/conversations', requireAuth, postOpen); // open/get a conversation with { userId }
chatRouter.get('/conversations/:id/messages', requireAuth, getMessages);
chatRouter.post('/conversations/:id/read', requireAuth, postRead);
chatRouter.patch('/conversations/:id/mute', requireAuth, postMute); // { muted }
chatRouter.post('/messages', requireAuth, postMessage); // { toUserId, body }
