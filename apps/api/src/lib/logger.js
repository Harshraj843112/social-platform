import pino from 'pino';
import { env } from './env.js';

// Structured logger. Redact anything that could leak secrets or credentials.
export const logger = pino({
  level: env.LOG_LEVEL,
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      '*.password',
      '*.passwordHash',
      '*.token',
    ],
    remove: true,
  },
});
