import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { getMyProfile, updateMyProfile } from '../controllers/profileController.js';

export const profileRouter = Router();

profileRouter.get('/me', requireAuth, getMyProfile);
profileRouter.patch('/me', requireAuth, updateMyProfile);
