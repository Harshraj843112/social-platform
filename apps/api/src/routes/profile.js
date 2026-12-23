import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { getMyProfile, updateMyProfile } from '../controllers/profileController.js';
import {
  getHostStatusHandler,
  applyForHostHandler,
  setAvailabilityHandler,
} from '../controllers/hostController.js';

export const profileRouter = Router();

profileRouter.get('/me', requireAuth, getMyProfile);
profileRouter.patch('/me', requireAuth, updateMyProfile);
profileRouter.get('/host', requireAuth, getHostStatusHandler);
profileRouter.post('/host/apply', requireAuth, applyForHostHandler);
profileRouter.patch('/host/availability', requireAuth, setAvailabilityHandler);
