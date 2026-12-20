import { Router } from 'express';
import { authRateLimit } from '../middleware/rateLimit.js';
import { requireAuth } from '../middleware/auth.js';
import { signup, login, googleSignIn, refresh, logout, me } from '../controllers/authController.js';

export const authRouter = Router();

// Credential endpoints carry the stricter auth limiter.
authRouter.post('/signup', authRateLimit, signup);
authRouter.post('/login', authRateLimit, login);
authRouter.post('/google', authRateLimit, googleSignIn);
authRouter.post('/refresh', authRateLimit, refresh);
authRouter.post('/logout', logout);
authRouter.get('/me', requireAuth, me);
