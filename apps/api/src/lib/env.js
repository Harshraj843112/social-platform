import { z } from 'zod';

// Validate environment once at startup. Fail fast with a clear message rather
// than booting half-configured and failing mysteriously on the first request.
const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  LOG_LEVEL: z
    .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
    .default('info'),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  // Auth: HMAC key for stateless access tokens — required, so auth fails closed
  // if it is unset. Access/refresh lifetimes in seconds (15 min / 30 days).
  ACCESS_TOKEN_SECRET: z
    .string()
    .min(16, 'ACCESS_TOKEN_SECRET must be at least 16 characters'),
  ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().positive().default(900),
  REFRESH_TOKEN_TTL_SECONDS: z.coerce
    .number()
    .int()
    .positive()
    .default(2592000),
  // Optional: Google OAuth client id for "Continue with Google". When unset,
  // POST /auth/google returns 503 GOOGLE_NOT_CONFIGURED and the web button hides.
  GOOGLE_CLIENT_ID: z.string().optional(),
});

// On Render the service's public URL is injected as RENDER_EXTERNAL_URL. The web
// app is served from that same origin, so use it as the CORS origin when one was
// not set explicitly — no manual wiring needed after the first deploy.
if (!process.env.CORS_ORIGIN && process.env.RENDER_EXTERNAL_URL) {
  process.env.CORS_ORIGIN = process.env.RENDER_EXTERNAL_URL;
}

const parsed = EnvSchema.safeParse(process.env);

if (!parsed.success) {
  const issues = parsed.error.issues
    .map((i) => `  - ${i.path.join('.') || '(root)'}: ${i.message}`)
    .join('\n');
  console.error(
    `Invalid environment configuration:\n${issues}\n\n` +
      'Check apps/api/.env (copy it from .env.example).',
  );
  process.exit(1);
}

export const env = parsed.data;
export const isProd = env.NODE_ENV === 'production';
export const isTest = env.NODE_ENV === 'test';
