import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import {
  postLike,
  deleteLike,
  getMatches,
  postBlock,
  deleteBlock,
  getBlocks,
  postReport,
} from '../controllers/socialController.js';

export const socialRouter = Router();

socialRouter.post('/likes', requireAuth, postLike);
socialRouter.delete('/likes/:userId', requireAuth, deleteLike);
socialRouter.get('/matches', requireAuth, getMatches);
socialRouter.post('/blocks', requireAuth, postBlock);
socialRouter.delete('/blocks/:userId', requireAuth, deleteBlock);
socialRouter.get('/blocks', requireAuth, getBlocks);
socialRouter.post('/reports', requireAuth, postReport);
