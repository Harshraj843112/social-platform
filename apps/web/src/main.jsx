import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import App from './App.jsx';
import './index.css';

const queryClient = new QueryClient();

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);

// Register the PWA service worker in production only (the dev server serves
// modules unbundled, where a shell cache would get in the way). Each deploy
// stamps sw.js with a new build id, so update() detects the new worker; it
// takes control immediately (skipWaiting + clients.claim) and we reload once,
// so a freshly deployed version shows without the user pressing refresh.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloaded) return;
    reloaded = true;
    window.location.reload();
  });

  window.addEventListener('load', async () => {
    try {
      const reg = await navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' });
      const check = () => reg.update().catch(() => {});
      check();
      setInterval(check, 60 * 1000);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') check();
      });
    } catch {
      // Offline support is a progressive enhancement — the app works without it.
    }
  });
}
