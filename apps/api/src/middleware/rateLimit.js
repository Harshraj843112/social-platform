import { rateLimit } from 'express-rate-limit';

// Baseline limiter for the whole API.
export const baseRateLimit = rateLimit({
  windowMs: 60_000,
  limit: 300,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: { code: 'RATE_LIMITED', message: 'Too many requests, please slow down.' } },
});

// Stricter limiter for credential endpoints (signup/login/refresh) to blunt
// brute-force and credential-stuffing. Keyed per IP by express-rate-limit.
export const authRateLimit = rateLimit({
  windowMs: 60_000,
  limit: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: {
    error: { code: 'RATE_LIMITED', message: 'Too many attempts, please try again shortly.' },
  },
});
