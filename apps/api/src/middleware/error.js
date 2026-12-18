import { logger } from '../lib/logger.js';
import { isProd } from '../lib/env.js';

/** 404 for unmatched routes. */
export function notFound(req, res) {
  res.status(404).json({ error: 'Not found', path: req.originalUrl });
}

/**
 * Central error handler. Never leaks a stack trace to the client; logs the full
 * error server-side. Express 5 forwards rejected async handlers here automatically.
 * A handler may set `err.status` and `err.publicMessage` for a safe client message.
 */
// eslint-disable-next-line no-unused-vars -- Express identifies this as the error handler by its 4 args
export function errorHandler(err, req, res, next) {
  const status = Number.isInteger(err.status) ? err.status : 500;
  if (status >= 500) {
    logger.error({ err, path: req.originalUrl }, 'Unhandled error');
  }
  const body = {
    error: err.publicMessage || (status >= 500 ? 'Something went wrong' : err.message),
  };
  if (!isProd && status >= 500) body.detail = err.message; // dev aid only, never in prod
  res.status(status).json(body);
}
