// CI-only visual QA: open the LIVE Connect app in a real Chromium at several
// device viewports and save screenshots. Auth is done once via the API (seeded
// demo customer) and the tokens are injected into localStorage, so the authed
// pages render exactly as a signed-in user sees them. Runs on GitHub Actions
// (Linux Chromium) — this is how we get real rendered pixels, since the dev
// machine's policy blocks downloaded browser binaries.
// rev: 2 — after Indian high-res photos + Lucide bell + light-default palette.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const BASE = process.env.BASE_URL || 'https://social-platform-3z4a.onrender.com';
const EMAIL = process.env.DEMO_EMAIL || 'seed.customer.001@example.test';
const PASSWORD = process.env.DEMO_PASSWORD || 'DemoPass123!';
const OUT = process.env.OUT_DIR || 'shots';

const VIEWPORTS = [
  { name: 'mobile-390x844', width: 390, height: 844 },
  { name: 'tablet-768x1024', width: 768, height: 1024 },
  { name: 'laptop-1366x768', width: 1366, height: 768 },
  { name: 'desktop-1920x1080', width: 1920, height: 1080 },
];
// Public (anonymous) + authed routes. Landing/login need no token.
const ROUTES = ['/', '/login', '/app', '/discovery', '/matches', '/chat', '/wallet', '/earnings', '/profile', '/settings'];

mkdirSync(OUT, { recursive: true });

// 1) Log in via the API to get a real session.
const res = await fetch(`${BASE}/api/auth/login`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
});
if (!res.ok) {
  console.error('LOGIN FAILED', res.status, (await res.text()).slice(0, 300));
  process.exit(1);
}
const { accessToken, refreshToken } = await res.json();
if (!accessToken) {
  console.error('LOGIN OK but no accessToken in response');
  process.exit(1);
}

const browser = await chromium.launch();
let shots = 0;
for (const vp of VIEWPORTS) {
  const ctx = await browser.newContext({
    viewport: { width: vp.width, height: vp.height },
    deviceScaleFactor: 2,
    isMobile: vp.width < 700,
    hasTouch: vp.width < 700,
  });
  // Seed the auth store before any app script runs, for every navigation.
  await ctx.addInitScript(
    ([a, r]) => localStorage.setItem('sp-auth', JSON.stringify({ accessToken: a, refreshToken: r })),
    [accessToken, refreshToken],
  );
  const page = await ctx.newPage();
  for (const route of ROUTES) {
    try {
      await page.goto(`${BASE}${route}`, { waitUntil: 'networkidle', timeout: 60000 });
    } catch {
      // networkidle can time out on sockets/long-poll; the page is usually painted anyway.
    }
    await page.waitForTimeout(2500);
    const slug = route === '/' ? 'landing' : route.replace(/^\//, '').replace(/\//g, '-');
    const file = `${OUT}/${slug}__${vp.name}.png`;
    await page.screenshot({ path: file, fullPage: false });
    shots += 1;
    console.log('shot', file);
  }
  await ctx.close();
}
await browser.close();
console.log(`done — ${shots} screenshots in ${OUT}/`);
