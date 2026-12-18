import { useAuth } from '../stores/auth.js';

// Small fetch wrapper for the JSON API. Responses follow the shared error model
// { error: { code, message } }; failures are thrown as ApiError carrying .code
// and .status so callers can branch on the cause, not on a display string.
//
// Assumed auth contract (kept in step with docs/API_DOCUMENTATION.md):
//   POST /auth/signup  -> 201 { user, accessToken, refreshToken }
//   POST /auth/login   -> 200 { user, accessToken, refreshToken }
//   POST /auth/refresh -> 200 { accessToken, refreshToken }
//   POST /auth/logout  -> 204
//   GET  /auth/me      -> 200 { user }

const BASE = '/api';

export class ApiError extends Error {
  constructor(message, { code, status } = {}) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
  }
}

async function readBody(res) {
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    // Non-JSON body (e.g. a proxy error page) — surface the raw text.
    return { error: { message: text } };
  }
}

function toError(res, body) {
  const err = body && body.error;
  return new ApiError((err && err.message) || `Request failed (${res.status})`, {
    code: err && err.code,
    status: res.status,
  });
}

// De-duplicate concurrent refreshes so several 401s trigger only one rotation.
let refreshing = null;

async function refreshOnce() {
  const { refreshToken, setSession, clearSession } = useAuth.getState();
  if (!refreshToken) {
    clearSession();
    return false;
  }
  try {
    const res = await fetch(`${BASE}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });
    if (!res.ok) {
      clearSession();
      return false;
    }
    const body = await readBody(res);
    setSession({
      user: useAuth.getState().user,
      accessToken: body.accessToken,
      refreshToken: body.refreshToken ?? refreshToken,
    });
    return true;
  } catch {
    clearSession();
    return false;
  }
}

async function request(method, path, { body, auth = true, retried = false } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (auth) {
    const { accessToken } = useAuth.getState();
    if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  }

  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  // One silent refresh + retry on an expired access token.
  if (res.status === 401 && auth && !retried) {
    refreshing = refreshing || refreshOnce();
    const ok = await refreshing;
    refreshing = null;
    if (ok) return request(method, path, { body, auth, retried: true });
  }

  if (res.status === 204) return null;
  const parsed = await readBody(res);
  if (!res.ok) throw toError(res, parsed);
  return parsed;
}

export const api = {
  get: (path, opts) => request('GET', path, opts),
  post: (path, body, opts) => request('POST', path, { ...opts, body }),
  patch: (path, body, opts) => request('PATCH', path, { ...opts, body }),
  del: (path, opts) => request('DELETE', path, opts),
};
