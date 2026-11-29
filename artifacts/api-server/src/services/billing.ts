import { randomBytes } from 'node:crypto';
import { and, desc, eq, gte, sql } from 'drizzle-orm';
import { db, users, payments, usageEvents, type PaymentRow, type User } from '@workspace/db';
import {
  entitlements, settleRenewal, monthStart, addMonths, planForSize, isProScenario, luhnValid, expiryValid, isDemoTestCard,
  cardBrand, cardDigits, PLANS, PRO_SIMULATION_WINDOW_MINUTES, STATEMENT_SET_DOWNLOAD_HOURS, SUBSCRIPTION_PERIOD_MONTHS,
  DEMO_OTP, DEMO_PHONE_LAST2, OTP_MAX_ATTEMPTS, OTP_RESEND_SECONDS, CHECKOUT_TTL_MINUTES,
  type Entitlements, type Plan, type ScenarioId, type SubscriptionStatus,
} from '@workspace/core';
import { HttpError } from '../lib/http';
import { getProfile } from './profile';

/* Demo billing. No real payment is taken. The card number is checked and then
   discarded: only the brand and last 4 digits are stored. The CVV never reaches
   the API, and the one-time code is compared and never stored or logged.
   A real gateway would replace startCheckout / verifyCheckout with its hosted
   fields and its own 3-D Secure; everything after "payment paid" stays the same. */

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Q = typeof db | Tx;

export type CheckoutItem =
  | { kind: 'subscription'; plan: Plan }
  | { kind: 'simulation'; scenario: ScenarioId }
  | { kind: 'statements' };

export function newReference(): string {
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  return `FT-DEMO-PAY-${date}-${randomBytes(4).toString('hex').toUpperCase()}`;
}

/** Lock the user's row so usage counts and payments can't race. */
async function lockUser(q: Q, userId: number) {
  await q.execute(sql`select id from users where id = ${userId} for update`);
}

async function monthUsage(q: Q, userId: number, now: Date) {
  const rows = await q
    .select({ kind: usageEvents.kind, n: sql<number>`count(*)::int` })
    .from(usageEvents)
    .where(and(eq(usageEvents.userId, userId), eq(usageEvents.included, true), gte(usageEvents.createdAt, monthStart(now))))
    .groupBy(usageEvents.kind);
  const n = (k: string) => rows.find((r) => r.kind === k)?.n ?? 0;
  return { proSimulations: n('simulation'), statementSets: n('statements') };
}

async function loadUser(q: Q, userId: number): Promise<User> {
  const [u] = await q.select().from(users).where(eq(users.id, userId));
  if (!u) throw new HttpError(401, 'unauthenticated');
  return u;
}

/**
 * Bring the subscription up to date (demo renewals are applied when billing is next read)
 * and return the user with their entitlements for this month.
 */
export async function billingState(userId: number, q: Q = db, now = new Date()): Promise<{ user: User; ent: Entitlements }> {
  let user = await loadUser(q, userId);
  const size = (await getProfile(userId)).sizeCategory;
  const state = { plan: user.plan as Plan, status: user.subscriptionStatus as SubscriptionStatus, renewalDate: user.renewalDate, sizeCategory: size };
  const out = settleRenewal(state, now, !!user.savedCardLast4);
  // Without a subscription the plan simply follows the size class.
  const plan = out.status === 'none' ? planForSize(size) : out.plan;
  const changed = plan !== user.plan || out.status !== user.subscriptionStatus
    || (out.renewalDate?.getTime() ?? null) !== (user.renewalDate?.getTime() ?? null);
  if (changed) {
    for (const r of out.renewals) {
      await q.insert(payments).values({
        userId, kind: 'subscription', item: r.plan, quantity: 1, amountJod: PLANS[r.plan].monthlyJod, status: 'paid',
        cardBrand: user.savedCardBrand, cardLast4: user.savedCardLast4, reference: newReference(), createdAt: r.at,
      });
    }
    [user] = await q.update(users).set({ plan, subscriptionStatus: out.status, renewalDate: out.renewalDate })
      .where(eq(users.id, userId)).returning();
  }
  const usage = await monthUsage(q, userId, now);
  return { user, ent: entitlements({ ...state, plan: user.plan as Plan, status: user.subscriptionStatus as SubscriptionStatus, renewalDate: user.renewalDate }, usage, now) };
}

/** The open Pro run for this scenario (pressed "Run" within the last window), if any. */
export async function openProRun(userId: number, scenario: ScenarioId, q: Q = db, now = new Date()) {
  const since = new Date(now.getTime() - PRO_SIMULATION_WINDOW_MINUTES * 60_000);
  const [row] = await q.select().from(usageEvents)
    .where(and(eq(usageEvents.userId, userId), eq(usageEvents.kind, 'simulation'), eq(usageEvents.item, scenario), gte(usageEvents.createdAt, since)))
    .orderBy(desc(usageEvents.createdAt)).limit(1);
  return row ?? null;
}

const windowEnd = (createdAt: Date) => new Date(createdAt.getTime() + PRO_SIMULATION_WINDOW_MINUTES * 60_000).toISOString();

function paymentNeeded(kind: 'simulation' | 'statements', ent: Entitlements, scenario?: ScenarioId): never {
  if (kind === 'simulation' && ent.pro.mode === 'subscribe') {
    throw new HttpError(403, 'subscribe_required', 'Pro scenarios are part of the Small and Medium plans.', { plans: ent.subscribablePlans });
  }
  const priceJod = kind === 'simulation' ? ent.pro.priceJod : ent.statements.priceJod;
  throw new HttpError(402, 'payment_required', 'This needs a one-off payment or a plan.', { kind, scenario, priceJod });
}

/**
 * Use a paid feature from the plan: a Pro simulation run (opens the scenario for the window)
 * or a statement set. Free on Micro (statements), counted against the month's allowance when
 * included, otherwise 402 so the web app can offer the checkout.
 */
export async function useFeature(userId: number, req: { kind: 'simulation'; scenario: ScenarioId } | { kind: 'statements' }) {
  return db.transaction(async (tx) => {
    await lockUser(tx, userId);
    const { ent } = await billingState(userId, tx);
    if (req.kind === 'simulation') {
      if (!isProScenario(req.scenario)) throw new HttpError(400, 'validation_error', 'Core scenarios are free and need no run.');
      const open = await openProRun(userId, req.scenario, tx);
      if (open) return { usageEventId: open.id, included: open.included, alreadyOpen: true, openUntil: windowEnd(open.createdAt) };
      if (ent.pro.mode !== 'included') paymentNeeded('simulation', ent, req.scenario);
      const [ev] = await tx.insert(usageEvents).values({ userId, kind: 'simulation', item: req.scenario, included: true }).returning();
      return { usageEventId: ev.id, included: true, alreadyOpen: false, openUntil: windowEnd(ev.createdAt) };
    }
    if (ent.statements.mode === 'paid') paymentNeeded('statements', ent);
    const [ev] = await tx.insert(usageEvents).values({ userId, kind: 'statements', item: 'report', included: true }).returning();
    return { usageEventId: ev.id, included: true, alreadyOpen: false, openUntil: null };
  });
}

/** A statement set the user may download (claimed or paid within the download window). */
export async function statementEntitlement(userId: number, usageEventId: number, now = new Date()) {
  const since = new Date(now.getTime() - STATEMENT_SET_DOWNLOAD_HOURS * 3_600_000);
  const [ev] = await db.select().from(usageEvents)
    .where(and(eq(usageEvents.id, usageEventId), eq(usageEvents.userId, userId), eq(usageEvents.kind, 'statements'), gte(usageEvents.createdAt, since)));
  return ev ?? null;
}

/* ── Demo checkout ── */

interface CardInput { name: string; number: string; expMonth: number; expYear: number }

function priceFor(item: CheckoutItem, ent: Entitlements): number {
  if (item.kind === 'subscription') {
    if (!ent.subscribablePlans.includes(item.plan)) {
      throw new HttpError(400, 'plan_not_available', 'This plan is not available for your business size.', { plans: ent.subscribablePlans });
    }
    if (ent.subscribed) throw new HttpError(409, 'already_subscribed', 'You already have a subscription. Change plans at the next renewal.');
    return PLANS[item.plan].monthlyJod;
  }
  if (item.kind === 'simulation') {
    if (!isProScenario(item.scenario)) throw new HttpError(400, 'validation_error', 'Core scenarios are free.');
    if (ent.pro.mode === 'subscribe') paymentNeeded('simulation', ent, item.scenario);
    if (ent.pro.mode === 'included') throw new HttpError(409, 'not_needed', 'This run is included in your plan.');
    return ent.pro.priceJod;
  }
  if (ent.statements.mode !== 'paid') throw new HttpError(409, 'not_needed', 'This statement set is included in your plan.');
  return ent.statements.priceJod;
}

/** Step 1: check the card (test card only) and "send" the one-time code. */
export async function startCheckout(userId: number, item: CheckoutItem, card: CardInput | undefined, useSavedCard: boolean) {
  const { user, ent } = await billingState(userId);
  if (item.kind === 'simulation' && (await openProRun(userId, item.scenario))) {
    throw new HttpError(409, 'not_needed', 'This scenario is already open.');
  }
  const amountJod = priceFor(item, ent);
  let brand: string;
  let last4: string;
  if (useSavedCard) {
    if (!user.savedCardLast4) throw new HttpError(400, 'no_saved_card', 'There is no saved card.');
    brand = user.savedCardBrand ?? 'card';
    last4 = user.savedCardLast4;
  } else {
    if (!card) throw new HttpError(400, 'validation_error', 'Enter your card details.');
    if (!luhnValid(card.number)) throw new HttpError(400, 'card_invalid', 'Check the card number.');
    if (!expiryValid(card.expMonth, card.expYear)) throw new HttpError(400, 'card_expired', 'The expiry date must be in the future.');
    if (!isDemoTestCard(card.number)) {
      throw new HttpError(400, 'card_declined', 'Demo checkout accepts only the test card 4242 4242 4242 4242.');
    }
    brand = cardBrand(card.number);
    last4 = cardDigits(card.number).slice(-4);
  }
  const itemId = item.kind === 'subscription' ? item.plan : item.kind === 'simulation' ? item.scenario : 'report';
  const [p] = await db.insert(payments).values({
    userId, kind: item.kind, item: itemId, quantity: 1, amountJod, status: 'pending', cardBrand: brand, cardLast4: last4, reference: newReference(),
  }).returning();
  return {
    checkoutId: p.id,
    amountJod,
    card: { brand, last4 },
    phoneLast2: DEMO_PHONE_LAST2,
    demoCode: DEMO_OTP,
    maxAttempts: OTP_MAX_ATTEMPTS,
    resendSeconds: OTP_RESEND_SECONDS,
    renewalDate: item.kind === 'subscription' ? addMonths(new Date(), SUBSCRIPTION_PERIOD_MONTHS).toISOString() : null,
    demo: true as const,
  };
}

async function pendingPayment(q: Q, userId: number, id: number): Promise<PaymentRow> {
  const [p] = await q.select().from(payments).where(and(eq(payments.id, id), eq(payments.userId, userId))).for('update');
  if (!p) throw new HttpError(404, 'not_found', 'Checkout not found.');
  if (p.status === 'failed') throw new HttpError(409, 'checkout_failed', 'This checkout was stopped. Please start again.');
  if (p.status !== 'pending') throw new HttpError(409, 'checkout_closed', 'This checkout is already complete.');
  if (Date.now() - p.createdAt.getTime() > CHECKOUT_TTL_MINUTES * 60_000) {
    await q.update(payments).set({ status: 'failed' }).where(eq(payments.id, id));
    throw new HttpError(409, 'checkout_expired', 'This checkout expired. Please start again.');
  }
  return p;
}

export function receiptOf(p: PaymentRow, usageEventId: number | null = null) {
  return {
    paymentId: p.id, reference: p.reference, date: p.createdAt, kind: p.kind, item: p.item, quantity: p.quantity,
    amountJod: Number(p.amountJod), status: p.status, cardBrand: p.cardBrand, cardLast4: p.cardLast4, usageEventId,
  };
}

/** Step 2: check the one-time code (3 attempts), then complete the purchase. */
export async function verifyCheckout(userId: number, id: number, otp: string, saveCard: boolean) {
  const outcome = await db.transaction(async (tx) => {
    await lockUser(tx, userId);
    const p = await pendingPayment(tx, userId, id);
    if (otp !== DEMO_OTP) {
      const attempts = p.otpAttempts + 1;
      const blocked = attempts >= OTP_MAX_ATTEMPTS;
      await tx.update(payments).set({ otpAttempts: attempts, status: blocked ? 'failed' : 'pending' }).where(eq(payments.id, id));
      return { error: blocked ? 'otp_blocked' as const : 'otp_wrong' as const, attemptsLeft: Math.max(0, OTP_MAX_ATTEMPTS - attempts) };
    }
    // Re-check the price against the current entitlements (nothing may change between steps).
    const { ent } = await billingState(userId, tx);
    const item: CheckoutItem = p.kind === 'subscription' ? { kind: 'subscription', plan: p.item as Plan }
      : p.kind === 'simulation' ? { kind: 'simulation', scenario: p.item as ScenarioId } : { kind: 'statements' };
    if (priceFor(item, ent) !== Number(p.amountJod)) throw new HttpError(409, 'price_changed', 'The price changed. Please start again.');

    const [paid] = await tx.update(payments).set({ status: 'paid' }).where(eq(payments.id, id)).returning();
    let usageEventId: number | null = null;
    const userSet: Partial<typeof users.$inferInsert> = {};
    if (p.kind === 'subscription') {
      Object.assign(userSet, { plan: p.item, subscriptionStatus: 'active', renewalDate: addMonths(new Date(), SUBSCRIPTION_PERIOD_MONTHS) });
    } else {
      const [ev] = await tx.insert(usageEvents).values({ userId, kind: p.kind, item: p.item, included: false, paymentId: p.id }).returning();
      usageEventId = ev.id;
    }
    if (saveCard) Object.assign(userSet, { savedCardBrand: p.cardBrand, savedCardLast4: p.cardLast4 });
    if (Object.keys(userSet).length) await tx.update(users).set(userSet).where(eq(users.id, userId));
    return { receipt: receiptOf(paid, usageEventId) };
  });
  if ('error' in outcome) {
    if (outcome.error === 'otp_blocked') {
      throw new HttpError(400, 'otp_blocked', 'Too many wrong codes. Please start the payment again.', { attemptsLeft: 0 });
    }
    throw new HttpError(400, 'otp_wrong', 'That code is not right.', { attemptsLeft: outcome.attemptsLeft });
  }
  return outcome;
}

export async function resendCode(userId: number, id: number) {
  await db.transaction(async (tx) => { await pendingPayment(tx, userId, id); });
  return { ok: true, phoneLast2: DEMO_PHONE_LAST2, resendSeconds: OTP_RESEND_SECONDS, demo: true as const };
}

export async function cancelSubscription(userId: number) {
  const { user, ent } = await billingState(userId);
  if (!ent.subscribed || user.subscriptionStatus !== 'active') throw new HttpError(409, 'not_active', 'There is no active subscription to cancel.');
  await db.update(users).set({ subscriptionStatus: 'cancelled' }).where(eq(users.id, userId));
}

export async function resumeSubscription(userId: number) {
  const { user, ent } = await billingState(userId);
  if (!ent.subscribed || user.subscriptionStatus !== 'cancelled') throw new HttpError(409, 'not_cancelled', 'There is no cancelled subscription to resume.');
  await db.update(users).set({ subscriptionStatus: 'active' }).where(eq(users.id, userId));
}

/** Legacy demo upgrade (POST /account/upgrade): test card only, subscribes to the plan for the business size. */
export async function legacyUpgrade(userId: number, cardNumber: string) {
  if (!isDemoTestCard(cardNumber)) throw new HttpError(400, 'card_declined', 'Demo checkout accepts only the test card 4242 4242 4242 4242.');
  const { ent } = await billingState(userId);
  if (ent.subscribed) return;
  const plan = ent.subscribablePlans[0];
  await db.transaction(async (tx) => {
    await tx.insert(payments).values({
      userId, kind: 'subscription', item: plan, quantity: 1, amountJod: PLANS[plan].monthlyJod, status: 'paid',
      cardBrand: 'visa', cardLast4: '4242', reference: newReference(),
    });
    await tx.update(users).set({
      plan, subscriptionStatus: 'active', renewalDate: addMonths(new Date(), SUBSCRIPTION_PERIOD_MONTHS), savedCardBrand: 'visa', savedCardLast4: '4242',
    }).where(eq(users.id, userId));
  });
}
