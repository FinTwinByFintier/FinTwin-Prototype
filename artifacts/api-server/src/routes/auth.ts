import { Router, type IRouter, type Request } from 'express';
import bcrypt from 'bcryptjs';
import { createHash, randomBytes } from 'node:crypto';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { db, users, passwordResets } from '@workspace/db';
import { RegisterBody, LoginBody, ForgotPasswordBody, ResetPasswordBody } from '@workspace/api-zod';
import { DEMO_EMAIL, PASSWORD_RESET_TTL_MINUTES } from '@workspace/core';
import { ah, HttpError, parse, requireAuth, uid } from '../lib/http';
import { getProfile, getUser, publicUser } from '../services/profile';
import { ensureDemoUser } from '../services/seed';

const router: IRouter = Router();
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const isDemoMode = () => (process.env.DEMO_MODE ?? 'true') !== 'false';

const normalizeEmail = (e: string) => e.trim().toLowerCase();
const hashToken = (t: string) => createHash('sha256').update(t).digest('hex');
let dummyHash: string | null = null;
const getDummyHash = () => (dummyHash ??= bcrypt.hashSync('not-a-real-password', 10));

function startSession(req: Request, userId: number): Promise<void> {
  return new Promise((resolve, reject) => {
    req.session.regenerate((err) => {
      if (err) return reject(err);
      req.session.userId = userId;
      req.session.save((e) => (e ? reject(e) : resolve()));
    });
  });
}

async function mePayload(userId: number) {
  const user = await getUser(userId);
  if (!user) throw new HttpError(401, 'unauthenticated');
  const p = await getProfile(userId);
  return { user: publicUser(user), onboarding: { step: p.onboardingStep, status: p.status } };
}

router.post('/auth/register', ah(async (req, res) => {
  const body = parse(RegisterBody, req.body);
  const email = normalizeEmail(body.email);
  if (!EMAIL_RE.test(email)) throw new HttpError(400, 'invalid_email', 'Enter a valid email address.');
  const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, email));
  if (existing) {
    // Never reveal whether an email is registered.
    throw new HttpError(400, 'registration_failed', "We couldn't create an account with these details. If you already have an account, log in or reset your password.");
  }
  const passwordHash = await bcrypt.hash(body.password, 10);
  const [u] = await db.insert(users).values({ email, passwordHash, name: body.name?.trim() ?? '', language: body.language ?? 'en' }).returning();
  await startSession(req, u.id);
  res.status(201).json(await mePayload(u.id));
}));

router.post('/auth/login', ah(async (req, res) => {
  const body = parse(LoginBody, req.body);
  const email = normalizeEmail(body.email);
  const [u] = await db.select().from(users).where(eq(users.email, email));
  // Compare against a dummy hash when the user is unknown so timing is similar.
  const ok = await bcrypt.compare(body.password, u?.passwordHash ?? getDummyHash());
  if (!u || !ok) throw new HttpError(401, 'invalid_credentials', 'Email or password is incorrect.');
  await startSession(req, u.id);
  res.json(await mePayload(u.id));
}));

/** Simulated Sanad sign-in: signs into the demo account. No credentials are collected. */
router.post('/auth/sanad-demo', ah(async (req, res) => {
  const id = await ensureDemoUser();
  await startSession(req, id);
  res.json(await mePayload(id));
}));

router.post('/auth/logout', (req, res, next) => {
  req.session.destroy((err) => {
    if (err) return next(err);
    res.clearCookie('ft_sid');
    res.status(204).end();
  });
});

/** Signed out → 200 { user: null } (avoids a console error on every public page). */
router.get('/auth/me', ah(async (req, res) => {
  if (!req.session.userId || !(await getUser(req.session.userId))) {
    res.json({ user: null, onboarding: null });
    return;
  }
  res.json(await mePayload(uid(req)));
}));

router.post('/auth/forgot-password', ah(async (req, res) => {
  const body = parse(ForgotPasswordBody, req.body);
  const email = normalizeEmail(body.email);
  const [u] = await db.select().from(users).where(eq(users.email, email));
  const token = randomBytes(24).toString('hex');
  if (u && u.email !== DEMO_EMAIL) {
    await db.insert(passwordResets).values({
      userId: u.id, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + PASSWORD_RESET_TTL_MINUTES * 60_000),
    });
  }
  // Same response either way. In demo mode the link is shown on screen
  // (normally it would be emailed); for unknown emails it simply won't work.
  res.json({ ok: true, demoResetPath: isDemoMode() ? `/reset-password?token=${token}` : null, expiresInMinutes: PASSWORD_RESET_TTL_MINUTES });
}));

router.post('/auth/reset-password', ah(async (req, res) => {
  const body = parse(ResetPasswordBody, req.body);
  const [r] = await db.select().from(passwordResets).where(and(
    eq(passwordResets.tokenHash, hashToken(body.token)), isNull(passwordResets.usedAt), gt(passwordResets.expiresAt, new Date()),
  ));
  if (!r) throw new HttpError(400, 'invalid_or_expired', 'This reset link is invalid, already used or expired.');
  const passwordHash = await bcrypt.hash(body.password, 10);
  await db.update(users).set({ passwordHash }).where(eq(users.id, r.userId));
  await db.update(passwordResets).set({ usedAt: new Date() }).where(and(eq(passwordResets.userId, r.userId), isNull(passwordResets.usedAt)));
  res.json({ ok: true });
}));

export default router;
