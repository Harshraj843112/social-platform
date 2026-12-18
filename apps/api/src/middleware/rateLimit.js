import { rateLimit } from 'express-rate-limit';

// Baseline limiter for the whole API. Tighter per-route limits (auth, payments)
// are added in their phases.
export const baseRateLimit = rateLimit({
  windowMs: 60_000,
  limit: 300,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many requests, please slow down.' },
});
