import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import {
  postInitiate,
  getOne,
  getHistory,
  getToken,
  postRing,
  postAccept,
  postReject,
  postCancel,
  postConnect,
  postTrialExpired,
  postConsent,
  postTick,
  postEnd,
} from '../controllers/callController.js';

export const callRouter = Router();

callRouter.post('/', requireAuth, postInitiate);
// '/history' must precede '/:id' so it is not captured as an id.
callRouter.get('/history', requireAuth, getHistory);
callRouter.get('/:id', requireAuth, getOne);
callRouter.get('/:id/token', requireAuth, getToken);
callRouter.post('/:id/ring', requireAuth, postRing);
callRouter.post('/:id/accept', requireAuth, postAccept);
callRouter.post('/:id/reject', requireAuth, postReject);
callRouter.post('/:id/cancel', requireAuth, postCancel);
callRouter.post('/:id/connect', requireAuth, postConnect);
callRouter.post('/:id/trial-expired', requireAuth, postTrialExpired);
callRouter.post('/:id/consent', requireAuth, postConsent);
callRouter.post('/:id/tick', requireAuth, postTick);
callRouter.post('/:id/end', requireAuth, postEnd);
