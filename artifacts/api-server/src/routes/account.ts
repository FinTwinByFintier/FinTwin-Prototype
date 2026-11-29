import { Router, type IRouter } from 'express';
import bcrypt from 'bcryptjs';
import { and, desc, eq, isNull } from 'drizzle-orm';
import { db, consents, users } from '@workspace/db';
import { GrantConsentBody, UpdateAccountBody, UpgradePlanBody } from '@workspace/api-zod';
import {
  CONSENT_TYPES, PLANS, PLAN_IDS, PRO_SCENARIOS, FREE_SCENARIOS, PRO_SIMULATION_WINDOW_MINUTES, STATEMENT_SET_DOWNLOAD_HOURS,
  OTP_MAX_ATTEMPTS, OTP_RESEND_SECONDS, DEMO_PHONE_LAST2, type ConsentType,
} from '@workspace/core';
import { ah, HttpError, parse, requireAuth, uid } from '../lib/http';
import { getUser, grantConsent, publicUser } from '../services/profile';
import { disconnectSource, removeAllDocuments } from '../services/sources';
import { resetDemoData } from '../services/seed';
import { isDemoMode } from './auth';
import { legacyUpgrade } from '../services/billing';

const router: IRouter = Router();

router.get('/config', (_req, res) => {
  // Every price shown on the site comes from here (lib/core/src/config.ts).
  res.json({
    plans: PLAN_IDS.map((id) => ({ id, ...PLANS[id] })),
    proScenarios: PRO_SCENARIOS,
    coreScenarios: FREE_SCENARIOS,
    proSimulationWindowMinutes: PRO_SIMULATION_WINDOW_MINUTES,
    statementSetDownloadHours: STATEMENT_SET_DOWNLOAD_HOURS,
    checkout: { otpMaxAttempts: OTP_MAX_ATTEMPTS, otpResendSeconds: OTP_RESEND_SECONDS, phoneLast2: DEMO_PHONE_LAST2 },
    demoMode: isDemoMode(),
  });
});

router.use(['/consents', '/account', '/demo'], requireAuth);

/* ── Consents ── */
router.get('/consents', ah(async (req, res) => {
  const rows = await db.select().from(consents).where(eq(consents.userId, uid(req))).orderBy(desc(consents.grantedAt));
  res.json({ consents: rows });
}));

router.post('/consents', ah(async (req, res) => {
  const { type } = parse(GrantConsentBody, req.body);
  const c = await grantConsent(uid(req), type as ConsentType);
  res.status(201).json({ consent: c });
}));

router.post('/consents/:type/revoke', ah(async (req, res) => {
  const type = String(req.params.type) as ConsentType;
  if (!CONSENT_TYPES.includes(type)) throw new HttpError(400, 'validation_error', 'Unknown consent type');
  const userId = uid(req);
  const updated = await db.update(consents).set({ revokedAt: new Date() })
    .where(and(eq(consents.userId, userId), eq(consents.type, type), isNull(consents.revokedAt))).returning();
  const effects: Record<string, unknown> = {};
  if (type === 'open_banking' || type === 'jofotara' || type === 'pos') {
    effects.disconnected = await disconnectSource(userId, type);
    effects.fieldsReturnedToManual = true;
  }
  if (type === 'documents') {
    await removeAllDocuments(userId);
    effects.documentsRemoved = true;
  }
  if (type === 'data_processing') {
    for (const s of ['open_banking', 'jofotara', 'pos'] as const) await disconnectSource(userId, s);
    effects.offerAccountDeletion = true;
  }
  res.json({ revoked: updated.length, effects });
}));

/* ── Account ── */
router.put('/account', ah(async (req, res) => {
  const body = parse(UpdateAccountBody.strict(), req.body);
  const userId = uid(req);
  const user = await getUser(userId);
  if (!user) throw new HttpError(401, 'unauthenticated');
  const set: Partial<typeof users.$inferInsert> = {};
  if (body.name !== undefined) set.name = body.name.trim();
  if (body.language) set.language = body.language;
  if (body.tourCompleted !== undefined) set.tourCompleted = body.tourCompleted;
  const sensitive = body.email !== undefined || body.newPassword !== undefined;
  if (sensitive) {
    if (user.isDemo) throw new HttpError(400, 'demo_account', 'The demo account email and password cannot be changed.');
    if (!body.currentPassword || !(await bcrypt.compare(body.currentPassword, user.passwordHash))) {
      throw new HttpError(400, 'wrong_password', 'Your current password is incorrect.');
    }
  }
  if (body.email !== undefined) {
    const email = body.email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, 'invalid_email', 'Enter a valid email address.');
    const [taken] = await db.select({ id: users.id }).from(users).where(eq(users.email, email));
    if (taken && taken.id !== userId) throw new HttpError(400, 'email_unavailable', 'This email cannot be used.');
    set.email = email;
  }
  if (body.newPassword) set.passwordHash = await bcrypt.hash(body.newPassword, 10);
  const [u] = Object.keys(set).length ? await db.update(users).set(set).where(eq(users.id, userId)).returning() : [user];
  res.json({ user: publicUser(u) });
}));

router.delete('/account', ah(async (req, res) => {
  const userId = uid(req);
  const user = await getUser(userId);
  if (user?.isDemo) throw new HttpError(400, 'demo_account', 'The demo account cannot be deleted. Use “Reset demo data” instead.');
  await db.delete(users).where(eq(users.id, userId)); // cascades to every user-owned row
  req.session.destroy(() => {
    res.clearCookie('ft_sid');
    res.status(204).end();
  });
}));

/** Deprecated: kept so existing callers work. The web app uses /billing/checkout (card + one-time code). */
router.post('/account/upgrade', ah(async (req, res) => {
  const { cardNumber } = parse(UpgradePlanBody, req.body);
  await legacyUpgrade(uid(req), cardNumber);
  const u = await getUser(uid(req));
  res.json({ user: publicUser(u!), demo: true });
}));

router.post('/demo/reset', ah(async (req, res) => {
  const user = await getUser(uid(req));
  if (!user?.isDemo) throw new HttpError(403, 'not_demo', 'Only the demo account can be reset.');
  await resetDemoData(user.id);
  res.json({ ok: true });
}));

export default router;
