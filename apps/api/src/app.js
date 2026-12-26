import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import helmet from 'helmet';
import cors from 'cors';
import pinoHttp from 'pino-http';
import { env, isProd } from './lib/env.js';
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

// The built web app (apps/web/dist), served from the API in production so the
// whole app lives on one origin.
const WEB_DIST = fileURLToPath(new URL('../../web/dist', import.meta.url));

// All REST routes live on one sub-router. In production the client calls `/api/*`
// (same origin as the served web app); in dev the Vite proxy strips `/api`, and
// the tests call the routers at the root — so outside production we also mount
// the same router at `/`.
function buildApiRouter() {
  const api = express.Router();
  api.use('/health', healthRouter);
  api.use('/auth', authRouter);
  api.use('/profile', profileRouter);
  api.use('/wallet', walletRouter);
  api.use('/discovery', discoveryRouter);
  api.use('/social', socialRouter);
  api.use('/calls', callRouter);
  api.use('/chat', chatRouter);
  api.use('/payouts', payoutRouter);
  api.use('/gifts', giftRouter);
  api.use('/notifications', notificationRouter);
  api.use('/referral', referralRouter);
  api.use('/premium', premiumRouter);
  api.use('/support', supportRouter);
  api.use('/admin', adminRouter);
  api.get('/', (req, res) => res.json({ name: 'social-platform api', status: 'ok' }));
  return api;
}

// Content-Security-Policy for the served web app (production only). The one
// inline <script> in index.html (no-FOUC theme) and Google Fonts must be
// allowed; optional Google sign-in loads from accounts.google.com. Elsewhere
// helmet's defaults apply. NOTE: 'unsafe-inline' for scripts is an MVP
// trade-off for that single inline theme script — tighten to a hash/nonce
// before a real public launch (tracked in docs/KNOWN_LIMITATIONS.md).
const prodHelmet = helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      baseUri: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'", 'https://accounts.google.com', 'https://apis.google.com'],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      fontSrc: ["'self'", 'https://fonts.gstatic.com'],
      imgSrc: ["'self'", 'data:', 'https:'],
      connectSrc: ["'self'", 'https://accounts.google.com'],
      frameSrc: ["'self'", 'https://accounts.google.com'],
      objectSrc: ["'none'"],
      frameAncestors: ["'self'"],
    },
  },
});

/** Build the Express app. Kept separate from the server so tests can import it. */
export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.use(isProd ? prodHelmet : helmet());
  app.use(cors({ origin: env.CORS_ORIGIN, credentials: true }));
  app.use(express.json({ limit: '1mb' }));
  app.use(pinoHttp({ logger }));
  app.use(baseRateLimit);

  const api = buildApiRouter();
  app.use('/api', api);
  if (!isProd) app.use('/', api); // dev (proxy strips /api) + tests hit the root

  if (isProd) {
    // Serve the built React app, then fall back to index.html for client-side
    // routes (anything that is not an API or Socket.IO request).
    app.use(express.static(WEB_DIST));
    app.use((req, res, next) => {
      if (req.method !== 'GET') return next();
      if (req.path.startsWith('/api') || req.path.startsWith('/socket.io')) return next();
      res.sendFile(path.join(WEB_DIST, 'index.html'));
    });
  }

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
