import { prisma } from '../lib/prisma.js';
import { env } from '../lib/env.js';
import { signupSchema, loginSchema, refreshSchema, isAdult, ROLES } from '@social-platform/shared';
import { hashPassword, verifyPassword } from '../lib/password.js';
import { signAccessToken, newRefreshToken, hashToken } from '../lib/tokens.js';
import { verifyGoogleIdToken } from '../lib/googleAuth.js';
import { safeApplyReferral } from '../lib/referral.js';
import { httpError } from '../middleware/error.js';
import { parseBody } from '../lib/validate.js';

// Auth endpoints. Access tokens are stateless (signed, short-lived); refresh
// tokens are opaque, stored only as a SHA-256 hash in a Session row, and rotated
// on every use with reuse detection. The password hash is never returned.

/** Fields safe to return to the account's own owner. Never the password hash. */
function publicUser(user) {
  return {
    id: user.id,
    email: user.email,
    role: user.role,
    status: user.status,
    displayName: user.displayName,
    dateOfBirth: user.dateOfBirth,
    createdAt: user.createdAt,
    premiumUntil: user.premiumUntil ?? null,
    isPremium: Boolean(user.premiumUntil) && new Date(user.premiumUntil).getTime() > Date.now(),
    profile: user.profile ?? undefined,
  };
}

/** Mint an access token and persist a fresh refresh-token session. */
async function issueSession(user, req) {
  const accessToken = signAccessToken(
    { id: user.id, role: user.role },
    env.ACCESS_TOKEN_SECRET,
    env.ACCESS_TOKEN_TTL_SECONDS,
  );
  const refresh = newRefreshToken();
  await prisma.session.create({
    data: {
      userId: user.id,
      refreshTokenHash: refresh.hash,
      userAgent: req.headers['user-agent']?.slice(0, 255),
      expiresAt: new Date(Date.now() + env.REFRESH_TOKEN_TTL_SECONDS * 1000),
    },
  });
  return { accessToken, refreshToken: refresh.raw };
}

export async function signup(req, res) {
  const data = parseBody(signupSchema, req.body);

  const existing = await prisma.user.findUnique({ where: { email: data.email } });
  if (existing) {
    throw httpError(409, 'EMAIL_TAKEN', 'An account with this email already exists.');
  }

  const passwordHash = await hashPassword(data.password);
  const user = await prisma.user.create({
    data: {
      email: data.email,
      passwordHash,
      role: data.role,
      dateOfBirth: data.dateOfBirth,
      displayName: data.displayName,
      profile: { create: { languages: [], interests: [] } },
      wallet: { create: {} },
    },
    include: { profile: true },
  });

  // Best-effort: award the referral bonus if a valid invite code was supplied.
  // A referral problem never blocks the signup (safeApplyReferral never throws).
  if (data.referralCode) {
    await safeApplyReferral({ code: data.referralCode, referredUserId: user.id });
  }

  const session = await issueSession(user, req);
  res.status(201).json({ user: publicUser(user), ...session });
}

export async function login(req, res) {
  const data = parseBody(loginSchema, req.body);

  const user = await prisma.user.findUnique({
    where: { email: data.email },
    include: { profile: true },
  });
  // One message for unknown-email and wrong-password so the endpoint cannot be
  // used to enumerate which emails have accounts.
  const ok = user?.passwordHash && (await verifyPassword(data.password, user.passwordHash));
  if (!ok) {
    throw httpError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.');
  }
  if (user.status !== 'ACTIVE') {
    throw httpError(403, 'ACCOUNT_DISABLED', 'This account is not active.');
  }

  const session = await issueSession(user, req);
  res.json({ user: publicUser(user), ...session });
}

export async function googleSignIn(req, res) {
  if (!env.GOOGLE_CLIENT_ID) {
    throw httpError(503, 'GOOGLE_NOT_CONFIGURED', 'Google sign-in is not configured on this server.');
  }
  const idToken = typeof req.body?.idToken === 'string' ? req.body.idToken : null;
  if (!idToken) throw httpError(400, 'MISSING_ID_TOKEN', 'A Google ID token is required.');

  let googleUser;
  try {
    googleUser = await verifyGoogleIdToken(idToken, env.GOOGLE_CLIENT_ID);
  } catch {
    // Any verification failure is one opaque 401 — never reveal which check failed.
    throw httpError(401, 'INVALID_GOOGLE_TOKEN', 'Could not verify your Google sign-in.');
  }
  if (!googleUser.email || !googleUser.email_verified) {
    throw httpError(401, 'GOOGLE_EMAIL_UNVERIFIED', 'Your Google email could not be verified.');
  }
  const email = googleUser.email.toLowerCase();

  // 1) Already linked by Google id.
  let user = await prisma.user.findUnique({
    where: { googleId: googleUser.sub },
    include: { profile: true },
  });

  // 2) Otherwise link Google to an existing account with the same email.
  if (!user) {
    const byEmail = await prisma.user.findUnique({ where: { email }, include: { profile: true } });
    if (byEmail) {
      user = await prisma.user.update({
        where: { id: byEmail.id },
        data: { googleId: googleUser.sub },
        include: { profile: true },
      });
    }
  }

  // 3) Otherwise create a new account — the 18+ age-gate still applies, so a
  // date of birth is required for a first-time Google signup.
  if (!user) {
    const dateOfBirth = req.body?.dateOfBirth;
    if (!dateOfBirth) {
      throw httpError(400, 'DOB_REQUIRED', 'Please provide your date of birth to finish signing up.');
    }
    if (!isAdult(dateOfBirth)) {
      throw httpError(403, 'AGE_RESTRICTED', 'You must be 18 or older to use this service.');
    }
    user = await prisma.user.create({
      data: {
        email,
        googleId: googleUser.sub,
        dateOfBirth: new Date(dateOfBirth),
        displayName: googleUser.name?.slice(0, 80) || email.split('@')[0],
        role: ROLES.CUSTOMER,
        profile: { create: { languages: [], interests: [], avatarUrl: googleUser.picture ?? null } },
        wallet: { create: {} },
      },
      include: { profile: true },
    });
  }

  if (user.status !== 'ACTIVE') {
    throw httpError(403, 'ACCOUNT_DISABLED', 'This account is not active.');
  }

  const session = await issueSession(user, req);
  res.json({ user: publicUser(user), ...session });
}

export async function refresh(req, res) {
  const { refreshToken } = parseBody(refreshSchema, req.body);
  const session = await prisma.session.findUnique({
    where: { refreshTokenHash: hashToken(refreshToken) },
  });

  const invalid = () =>
    httpError(401, 'INVALID_REFRESH', 'Your session is no longer valid. Please sign in again.');

  if (!session) throw invalid();
  // Reuse detection: a revoked token presented again means it was already
  // rotated (or stolen). Revoke the whole family and force a fresh sign-in.
  if (session.revokedAt) {
    await prisma.session.updateMany({
      where: { userId: session.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    throw invalid();
  }
  if (session.expiresAt.getTime() <= Date.now()) {
    throw httpError(401, 'EXPIRED_REFRESH', 'Your session has expired. Please sign in again.');
  }

  const user = await prisma.user.findUnique({ where: { id: session.userId } });
  if (!user || user.status !== 'ACTIVE') throw invalid();

  const accessToken = signAccessToken(
    { id: user.id, role: user.role },
    env.ACCESS_TOKEN_SECRET,
    env.ACCESS_TOKEN_TTL_SECONDS,
  );
  const rotated = newRefreshToken();
  // Rotate atomically: revoke the old row (pointing to its successor) and create
  // the new one in a single transaction.
  await prisma.$transaction([
    prisma.session.update({
      where: { id: session.id },
      data: { revokedAt: new Date(), replacedByHash: rotated.hash },
    }),
    prisma.session.create({
      data: {
        userId: user.id,
        refreshTokenHash: rotated.hash,
        userAgent: req.headers['user-agent']?.slice(0, 255),
        expiresAt: new Date(Date.now() + env.REFRESH_TOKEN_TTL_SECONDS * 1000),
      },
    }),
  ]);

  res.json({ accessToken, refreshToken: rotated.raw });
}

export async function logout(req, res) {
  // Idempotent best-effort: revoke the presented refresh token's session.
  const token = typeof req.body?.refreshToken === 'string' ? req.body.refreshToken : null;
  if (token) {
    await prisma.session.updateMany({
      where: { refreshTokenHash: hashToken(token), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
  res.status(204).end();
}

export async function me(req, res) {
  const user = await prisma.user.findUnique({
    where: { id: req.user.id },
    include: { profile: true },
  });
  if (!user) throw httpError(401, 'UNAUTHENTICATED', 'Your session is no longer valid.');
  res.json({ user: publicUser(user) });
}
