import { logger } from '../lib/logger.js';
import { isProd } from '../lib/env.js';

/**
 * Build an Error the central handler renders as `{ error: { code, message } }`
 * with the given HTTP status. Use it for every expected 4xx so the error shape
 * stays uniform across the API (and the web client can branch on `code`).
 */
export function httpError(status, code, message) {
  const err = new Error(message);
  err.status = status;
  err.code = code;
  err.publicMessage = message;
  return err;
}

/** 404 for unmatched routes. */
export function notFound(req, res) {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Not found' } });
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
  const error = {
    code: err.code || (status >= 500 ? 'INTERNAL' : 'ERROR'),
    message: err.publicMessage || (status >= 500 ? 'Something went wrong' : err.message),
  };
  if (err.details) error.details = err.details; // safe, structured field errors
  if (!isProd && status >= 500) error.detail = err.message; // dev aid only, never in prod
  res.status(status).json({ error });
}
