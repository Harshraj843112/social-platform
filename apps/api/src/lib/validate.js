import { httpError } from '../middleware/error.js';

/**
 * Parse `data` with a Zod schema, or throw a 400 the error handler renders as
 *   { error: { code: 'VALIDATION_ERROR', message, details } }
 * where `details` maps each field to its messages. Keeps every controller's
 * input validation to one line and one consistent response shape. The schemas
 * live in @social-platform/shared so the web app validates identically.
 */
export function parseBody(schema, data) {
  const result = schema.safeParse(data);
  if (result.success) return result.data;

  const details = {};
  for (const issue of result.error.issues) {
    const key = issue.path.join('.') || '_';
    (details[key] ||= []).push(issue.message);
  }
  const firstMessage = result.error.issues[0]?.message || 'The submitted data is invalid.';
  const err = httpError(400, 'VALIDATION_ERROR', firstMessage);
  err.details = details;
  throw err;
}
