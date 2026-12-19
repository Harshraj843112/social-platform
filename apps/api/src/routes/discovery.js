import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { getDiscovery } from '../controllers/discoveryController.js';

export const discoveryRouter = Router();

discoveryRouter.get('/', requireAuth, getDiscovery);
