import type { Category, Plan, SubscriptionStatus } from './types';
import { PLANS, SUBSCRIPTION_PERIOD_MONTHS, DEMO_TEST_CARD } from './config';
import { FREE_SCENARIOS, SCENARIOS, type ScenarioId } from './simulate';

/* Plans, entitlements and demo-card helpers. Used by the API (enforcement)
   and the web app (display only). Rules:
   - The plan follows the business size class: micro → Micro (Free), small → Small, medium → Medium.
   - Small and medium businesses subscribe to the plan for their size. A micro business may
     subscribe to Small to unlock the Pro scenarios.
   - An active subscription (or a cancelled one before its renewal date) gives that plan's
     included Pro simulations and statement sets each calendar month; beyond them, pay as you go.
   - Without a subscription the size class decides: Micro is free (core scenarios and statement
     sets, no Pro scenarios); Small / Medium pay as they go with nothing included.
   - Core scenarios (hire, revenue drop, rent increase) are free for everyone.
   - A size-class change takes effect at the next renewal. */

export const PRO_SCENARIOS: ScenarioId[] = SCENARIOS.filter((s) => !FREE_SCENARIOS.includes(s));
export const isProScenario = (s: ScenarioId) => PRO_SCENARIOS.includes(s);

export function planForSize(c: Category | null | undefined): Plan {
  return c === 'medium' ? 'medium' : c === 'small' ? 'small' : 'micro';
}

/** Plans a business of this size may subscribe to. */
export function subscribablePlans(c: Category | null | undefined): Plan[] {
  const p = planForSize(c);
  return p === 'micro' ? ['small'] : [p];
}

/** The plan a renewing subscription moves to: the size-class plan (a micro business keeps Small). */
export function renewalPlan(current: Plan, sizePlan: Plan): Plan {
  return sizePlan === 'micro' ? current : sizePlan;
}

export interface BillingState {
  plan: Plan;
  status: SubscriptionStatus;
  renewalDate: Date | null;
  sizeCategory: Category | null;
}

/** Included usage counted in the current calendar month (UTC). */
export interface MonthUsage {
  proSimulations: number;
  statementSets: number;
}

export function isSubscribed(s: Pick<BillingState, 'status' | 'renewalDate'>, now = new Date()): boolean {
  if (s.status === 'active') return true;
  return s.status === 'cancelled' && !!s.renewalDate && s.renewalDate.getTime() > now.getTime();
}

export interface Entitlements {
  /** Effective plan: the subscribed plan, or the size-class plan without a subscription. */
  plan: Plan;
  sizePlan: Plan;
  subscribed: boolean;
  status: SubscriptionStatus;
  renewalDate: string | null;
  /** Plan at the next renewal; null when the subscription will not renew. */
  nextPlan: Plan | null;
  subscribablePlans: Plan[];
  /**
   * Pro simulations: 'included' (usage left), 'paid' (pay per run),
   * 'subscribe' (micro without a subscription: subscribe to Small first).
   */
  pro: { mode: 'included' | 'paid' | 'subscribe'; included: number; used: number; left: number; priceJod: number };
  /** Statement sets: 'free' (micro), 'included' (usage left) or 'paid'. `included`/`left` null = unlimited. */
  statements: { mode: 'free' | 'included' | 'paid'; included: number | null; used: number; left: number | null; priceJod: number };
}

export function entitlements(s: BillingState, usage: MonthUsage, now = new Date()): Entitlements {
  const sizePlan = planForSize(s.sizeCategory);
  const subscribed = isSubscribed(s, now) && s.plan !== 'micro';
  const plan: Plan = subscribed ? s.plan : sizePlan;
  const cfg = PLANS[plan];

  let pro: Entitlements['pro'];
  if (plan === 'micro') {
    pro = { mode: 'subscribe', included: 0, used: usage.proSimulations, left: 0, priceJod: 0 };
  } else {
    const included = subscribed ? cfg.includedProSimulations : 0;
    const left = Math.max(0, included - usage.proSimulations);
    pro = { mode: left > 0 ? 'included' : 'paid', included, used: usage.proSimulations, left, priceJod: cfg.extraSimulationJod };
  }

  let statements: Entitlements['statements'];
  if (plan === 'micro') {
    statements = { mode: 'free', included: null, used: usage.statementSets, left: null, priceJod: 0 };
  } else {
    const included = subscribed ? (cfg.includedStatementSets ?? 0) : 0;
    const left = Math.max(0, included - usage.statementSets);
    statements = { mode: left > 0 ? 'included' : 'paid', included, used: usage.statementSets, left, priceJod: cfg.statementSetJod };
  }

  return {
    plan,
    sizePlan,
    subscribed,
    status: subscribed ? s.status : 'none',
    renewalDate: subscribed && s.renewalDate ? s.renewalDate.toISOString() : null,
    nextPlan: subscribed && s.status === 'active' ? renewalPlan(s.plan, sizePlan) : null,
    subscribablePlans: subscribablePlans(s.sizeCategory),
    pro,
    statements,
  };
}

/** Add calendar months in UTC; the day is clamped to the month's length (31 Jan + 1 → 28/29 Feb). */
export function addMonths(d: Date, n: number): Date {
  const day = d.getUTCDate();
  const out = new Date(d.getTime());
  out.setUTCDate(1);
  out.setUTCMonth(out.getUTCMonth() + n);
  const last = new Date(Date.UTC(out.getUTCFullYear(), out.getUTCMonth() + 1, 0)).getUTCDate();
  out.setUTCDate(Math.min(day, last));
  return out;
}

export const monthStart = (now = new Date()) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));

export interface RenewalOutcome {
  plan: Plan;
  status: SubscriptionStatus;
  renewalDate: Date | null;
  /** Renewals that fell due (one subscription payment each). */
  renewals: Array<{ plan: Plan; at: Date }>;
}

/**
 * Bring a subscription up to date (demo renewals happen when the user next loads billing).
 * Active: each due renewal moves to the size-class plan and starts a new period.
 * Cancelled: after the renewal date the subscription ends and the size-class plan applies.
 * `canCharge` false (no saved card) ends an active subscription at its renewal date.
 */
export function settleRenewal(s: BillingState, now = new Date(), canCharge = true): RenewalOutcome {
  const sizePlan = planForSize(s.sizeCategory);
  let { plan, status, renewalDate } = s;
  const renewals: RenewalOutcome['renewals'] = [];
  if (!renewalDate || status === 'none') return { plan, status, renewalDate, renewals };
  if (status === 'cancelled' || !canCharge) {
    if (renewalDate.getTime() <= now.getTime()) return { plan: sizePlan, status: 'none', renewalDate: null, renewals };
    return { plan, status, renewalDate, renewals };
  }
  let guard = 0;
  while (renewalDate.getTime() <= now.getTime() && guard++ < 36) {
    plan = renewalPlan(plan, sizePlan);
    renewals.push({ plan, at: renewalDate });
    renewalDate = addMonths(renewalDate, SUBSCRIPTION_PERIOD_MONTHS);
  }
  return { plan, status, renewalDate, renewals };
}

/* ── Demo card helpers (the browser validates; the API re-checks) ── */

export const cardDigits = (s: string) => s.replace(/\D/g, '');

/** Luhn checksum. */
export function luhnValid(num: string): boolean {
  const d = cardDigits(num);
  if (d.length < 12 || d.length > 19) return false;
  let sum = 0;
  let dbl = false;
  for (let i = d.length - 1; i >= 0; i--) {
    let n = d.charCodeAt(i) - 48;
    if (dbl) { n *= 2; if (n > 9) n -= 9; }
    sum += n;
    dbl = !dbl;
  }
  return sum % 10 === 0;
}

export type CardBrand = 'visa' | 'mastercard' | 'amex' | 'card';
export function cardBrand(num: string): CardBrand {
  const d = cardDigits(num);
  if (/^4/.test(d)) return 'visa';
  if (/^(5[1-5]|2(2[2-9]|[3-6]\d|7[01]|720))/.test(d)) return 'mastercard';
  if (/^3[47]/.test(d)) return 'amex';
  return 'card';
}

/** Group digits in fours for display while typing. */
export const formatCardNumber = (s: string) => cardDigits(s).slice(0, 19).replace(/(\d{4})(?=\d)/g, '$1 ');

/** MM/YY must be a real month that has not ended yet. */
export function expiryValid(month: number, year2: number, now = new Date()): boolean {
  if (!Number.isInteger(month) || month < 1 || month > 12 || !Number.isInteger(year2) || year2 < 0 || year2 > 99) return false;
  const year = 2000 + year2;
  const endOfMonth = Date.UTC(year, month, 1); // first moment after the expiry month
  return endOfMonth > now.getTime();
}

export const isDemoTestCard = (num: string) => cardDigits(num) === DEMO_TEST_CARD;
