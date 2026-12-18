import { verifyAccessToken } from '../lib/tokens.js';
import { httpError } from './error.js';

// Auth middleware built on the stateless access tokens in lib/tokens.js.
// Access tokens carry { id, role } and are verified by signature + expiry only,
// so requireAuth never touches the database. Failures are forwarded through
// httpError so clients get the same `{ error: { code, message } }` shape as the
// rest of the API (see middleware/error.js).

/** Pull a Bearer token out of the Authorization header, or null. */
function bearerToken(req) {
  const header = req.headers?.authorization;
  if (typeof header !== 'string') return null;
  const [scheme, value] = header.split(' ');
  if (scheme !== 'Bearer' || !value) return null;
  return value;
}

/** Verify a Bearer access token and return { id, role }, or null. */
function userFromRequest(req) {
  const token = bearerToken(req);
  if (!token) return null;
  const payload = verifyAccessToken(token, process.env.ACCESS_TOKEN_SECRET);
  if (!payload || !payload.id) return null;
  return { id: payload.id, role: payload.role };
}

/** Require a valid access token; 401 otherwise. Does not touch the DB. */
export function requireAuth(req, res, next) {
  const user = userFromRequest(req);
  if (!user) {
    return next(httpError(401, 'UNAUTHENTICATED', 'Authentication required.'));
  }
  req.user = user;
  next();
}

/**
 * Require req.user.role to be one of `roles`. Assumes requireAuth ran first:
 * 401 if somehow unauthenticated, 403 if the role is not permitted.
 */
export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return next(httpError(401, 'UNAUTHENTICATED', 'Authentication required.'));
    }
    if (!roles.includes(req.user.role)) {
      return next(httpError(403, 'FORBIDDEN', 'You do not have access to this resource.'));
    }
    next();
  };
}

/** Attach req.user when a valid token is present; continue anonymously otherwise. */
export function optionalAuth(req, res, next) {
  const user = userFromRequest(req);
  if (user) req.user = user;
  next();
}
