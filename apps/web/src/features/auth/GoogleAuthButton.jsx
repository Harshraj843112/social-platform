import { useEffect, useRef } from 'react';
import { api } from '../../lib/api.js';

// "Continue with Google" using Google Identity Services (GIS). The browser gets a
// Google ID token; we POST it to /auth/google, where the SERVER verifies it and
// issues our own session. When VITE_GOOGLE_CLIENT_ID is unset the button simply
// does not render, so the app works fine without Google configured.
//
// getExtra() lets the signup page attach a date of birth (the 18+ gate applies to
// first-time Google signups too); the login page omits it.

const GIS_SRC = 'https://accounts.google.com/gsi/client';

function loadGis() {
  return new Promise((resolve, reject) => {
    if (window.google?.accounts?.id) {
      resolve();
      return;
    }
    const existing = document.querySelector(`script[src="${GIS_SRC}"]`);
    if (existing) {
      existing.addEventListener('load', () => resolve());
      existing.addEventListener('error', () => reject(new Error('google-script-failed')));
      return;
    }
    const script = document.createElement('script');
    script.src = GIS_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('google-script-failed'));
    document.head.appendChild(script);
  });
}

export default function GoogleAuthButton({ getExtra, onSuccess, onError, text = 'continue_with' }) {
  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
  const containerRef = useRef(null);
  // Keep the latest callbacks in a ref so GIS's one-time callback never goes stale.
  const handlers = useRef({ getExtra, onSuccess, onError });
  handlers.current = { getExtra, onSuccess, onError };

  useEffect(() => {
    if (!clientId || !containerRef.current) return undefined;
    let cancelled = false;

    loadGis()
      .then(() => {
        if (cancelled || !containerRef.current) return;
        window.google.accounts.id.initialize({
          client_id: clientId,
          callback: async (response) => {
            try {
              const extra = handlers.current.getExtra?.() ?? {};
              const data = await api.post(
                '/auth/google',
                { idToken: response.credential, ...extra },
                { auth: false },
              );
              handlers.current.onSuccess?.(data);
            } catch (err) {
              handlers.current.onError?.(err);
            }
          },
        });
        window.google.accounts.id.renderButton(containerRef.current, {
          theme: 'outline',
          size: 'large',
          text,
          width: 320,
        });
      })
      .catch(() => handlers.current.onError?.(new Error('Could not load Google sign-in.')));

    return () => {
      cancelled = true;
    };
  }, [clientId, text]);

  if (!clientId) return null; // Google not configured — nothing to show.

  return (
    <div className="mt-6">
      <div className="mb-4 flex items-center gap-3 text-xs uppercase tracking-wide text-ink opacity-50">
        <span className="h-px flex-1 bg-ink/15" />
        or
        <span className="h-px flex-1 bg-ink/15" />
      </div>
      <div ref={containerRef} className="flex justify-center" />
    </div>
  );
}
