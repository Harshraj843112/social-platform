import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import pinoHttp from 'pino-http';
import { env } from './lib/env.js';
import { logger } from './lib/logger.js';
import { baseRateLimit } from './middleware/rateLimit.js';
import { notFound, errorHandler } from './middleware/error.js';
import { healthRouter } from './routes/health.js';
import { authRouter } from './routes/auth.js';
import { profileRouter } from './routes/profile.js';
import { walletRouter } from './routes/wallet.js';
import { discoveryRouter } from './routes/discovery.js';
import { socialRouter } from './routes/social.js';
import { callRouter } from './routes/calls.js';
import { chatRouter } from './routes/chat.js';
import { payoutRouter } from './routes/payouts.js';
import { giftRouter } from './routes/gifts.js';
import { notificationRouter } from './routes/notifications.js';
import { referralRouter } from './routes/referral.js';
import { premiumRouter } from './routes/premium.js';
import { supportRouter } from './routes/support.js';
import { adminRouter } from './routes/admin.js';

/** Build the Express app. Kept separate from the server so tests can import it. */
export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.use(helmet());
  app.use(cors({ origin: env.CORS_ORIGIN, credentials: true }));
  app.use(express.json({ limit: '1mb' }));
  app.use(pinoHttp({ logger }));
  app.use(baseRateLimit);

  app.use('/health', healthRouter);
  app.use('/auth', authRouter);
  app.use('/profile', profileRouter);
  app.use('/wallet', walletRouter);
  app.use('/discovery', discoveryRouter);
  app.use('/social', socialRouter);
  app.use('/calls', callRouter);
  app.use('/chat', chatRouter);
  app.use('/payouts', payoutRouter);
  app.use('/gifts', giftRouter);
  app.use('/notifications', notificationRouter);
  app.use('/referral', referralRouter);
  app.use('/premium', premiumRouter);
  app.use('/support', supportRouter);
  app.use('/admin', adminRouter);
  app.get('/', (req, res) => res.json({ name: 'social-platform api', status: 'ok' }));

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
