import { create } from 'zustand';
import { api } from '../lib/api.js';

// Auth session store. Tokens are persisted so a refresh of the page keeps the
// user signed in; the user object is re-fetched from /auth/me on demand rather
// than trusted from storage. status: 'loading' until we have verified a stored
// token, then 'authed' or 'anon'.
const STORAGE_KEY = 'sp-auth';

function loadPersisted() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { accessToken: null, refreshToken: null };
    const parsed = JSON.parse(raw);
    return {
      accessToken: parsed.accessToken ?? null,
      refreshToken: parsed.refreshToken ?? null,
    };
  } catch {
    return { accessToken: null, refreshToken: null };
  }
}

function persist(accessToken, refreshToken) {
  try {
    if (accessToken || refreshToken) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ accessToken, refreshToken }));
    } else {
      localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // Storage unavailable (private mode / quota) — session simply won't persist.
  }
}

const persisted = loadPersisted();

export const useAuth = create((set, get) => ({
  user: null,
  accessToken: persisted.accessToken,
  refreshToken: persisted.refreshToken,
  status: persisted.accessToken ? 'loading' : 'anon',

  setSession({ user, accessToken, refreshToken }) {
    persist(accessToken, refreshToken);
    set({
      user: user ?? get().user,
      accessToken,
      refreshToken,
      status: 'authed',
    });
  },

  clearSession() {
    persist(null, null);
    set({ user: null, accessToken: null, refreshToken: null, status: 'anon' });
  },

  // Verify the stored token and load the current user. Called by the route
  // guard; on failure the api layer has already cleared the session.
  async loadMe() {
    if (!get().accessToken) {
      set({ status: 'anon' });
      return null;
    }
    try {
      const { user } = await api.get('/auth/me');
      set({ user, status: 'authed' });
      return user;
    } catch {
      if (get().status !== 'anon') set({ user: null, status: 'anon' });
      return null;
    }
  },
}));
