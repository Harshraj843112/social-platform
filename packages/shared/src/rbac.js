import { ROLES } from './constants.js';

// Role -> permission map. Permissions are coarse, colon-namespaced strings. The
// server is authoritative: every protected endpoint checks `can(role, perm)`;
// the web app mirrors the same map to show/hide UI. The ':self' suffix marks a
// permission that an object-level (IDOR) check must still scope to the caller.
export const PERMISSIONS = Object.freeze({
  [ROLES.CUSTOMER]: Object.freeze([
    'profile:read:self',
    'profile:write:self',
    'discovery:browse',
    'chat:send',
    'call:start',
    'gift:send',
    'wallet:read:self',
    'wallet:recharge',
  ]),
  [ROLES.HOST]: Object.freeze([
    'profile:read:self',
    'profile:write:self',
    'discovery:browse',
    'chat:send',
    'call:receive',
    'host:go-online',
    'earnings:read:self',
    'payout:request',
  ]),
  // Admin holds a wildcard; admin subroles (constants.ADMIN_SUBROLES) narrow this
  // in Phase 5 (the admin console), not here.
  [ROLES.ADMIN]: Object.freeze(['*']),
});

/** True if `role` grants `permission`. Admin's '*' grants everything. */
export function can(role, permission) {
  const granted = PERMISSIONS[role];
  if (!granted) return false;
  if (granted.includes('*')) return true;
  return granted.includes(permission);
}

/** True only if `role` grants every permission in `perms`. */
export function canAll(role, perms) {
  if (!Array.isArray(perms)) return false;
  return perms.every((perm) => can(role, perm));
}

/** True if `role` grants at least one permission in `perms`. */
export function canAny(role, perms) {
  if (!Array.isArray(perms)) return false;
  return perms.some((perm) => can(role, perm));
}
