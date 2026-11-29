import { Router, type IRouter } from 'express';
import { and, desc, eq, gte, inArray, lt, sql } from 'drizzle-orm';
import { db, payments, users, type PaymentRow } from '@workspace/db';
import { StartCheckoutBody, UseFeatureBody, VerifyCheckoutBody } from '@workspace/api-zod';
import { PRO_SCENARIOS, translate, type Language, type Msg, type Plan, type ScenarioId } from '@workspace/core';
import { ah, HttpError, intParam, parse, requireAuth, uid } from '../lib/http';
import {
  billingState, cancelSubscription, receiptOf, resendCode, resumeSubscription, startCheckout, useFeature, verifyCheckout,
  openProRun, type CheckoutItem,
} from '../services/billing';
import { getUser } from '../services/profile';
import { createPdf, fmtDate } from '../services/pdf';

const router: IRouter = Router();
router.use('/billing', requireAuth);

const PAGE_SIZE = 20;
const VISIBLE = ['paid', 'failed'] as const; // pending checkouts are not history yet

/** "Subscription · Small", "Extra simulation · Equipment purchase", "Financial statements". */
export function serviceMsg(p: Pick<PaymentRow, 'kind' | 'item'>): Msg {
  if (p.kind === 'subscription') return { key: 'billing.service.subscription', params: { plan: `billing.plan.${p.item}` } };
  if (p.kind === 'simulation') return { key: 'billing.service.simulation', params: { scenario: `sim.scenario.${p.item}` } };
  return { key: 'billing.service.statements' };
}

function monthRange(month: unknown): { from: Date; to: Date } | null {
  if (typeof month !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return null;
  const [y, m] = month.split('-').map(Number);
  return { from: new Date(Date.UTC(y, m - 1, 1)), to: new Date(Date.UTC(y, m, 1)) };
}

function historyWhere(userId: number, month: unknown) {
  const r = monthRange(month);
  return and(
    eq(payments.userId, userId),
    inArray(payments.status, [...VISIBLE]),
    ...(r ? [gte(payments.createdAt, r.from), lt(payments.createdAt, r.to)] : []),
  );
}

const langOf = async (q: unknown, userId: number): Promise<Language> =>
  q === 'ar' || q === 'en' ? q : ((await getUser(userId))?.language as Language) ?? 'en';

router.get('/billing', ah(async (req, res) => {
  const userId = uid(req);
  const { user, ent } = await billingState(userId);
  // Pro scenarios whose "Run" is still open (sliders live without another charge).
  const open = await Promise.all(PRO_SCENARIOS.map(async (s) => ((await openProRun(userId, s)) ? s : null)));
  res.json({
    ...ent,
    savedCard: user.savedCardLast4 ? { brand: user.savedCardBrand ?? 'card', last4: user.savedCardLast4 } : null,
    openProRuns: open.filter((s): s is ScenarioId => s != null),
    demo: true,
  });
}));

router.post('/billing/use', ah(async (req, res) => {
  const body = parse(UseFeatureBody, req.body);
  if (body.kind === 'simulation') {
    if (!body.scenario) throw new HttpError(400, 'validation_error', 'scenario: Required');
    res.json(await useFeature(uid(req), { kind: 'simulation', scenario: body.scenario as ScenarioId }));
  } else {
    res.json(await useFeature(uid(req), { kind: 'statements' }));
  }
}));

router.post('/billing/checkout', ah(async (req, res) => {
  // The CVV is checked in the browser only; reject any card field the API does not expect.
  const rawCard = (req.body as { card?: Record<string, unknown> } | undefined)?.card;
  if (rawCard && typeof rawCard === 'object' && Object.keys(rawCard).some((k) => !['name', 'number', 'expMonth', 'expYear'].includes(k))) {
    throw new HttpError(400, 'validation_error', 'card: unexpected field');
  }
  const body = parse(StartCheckoutBody, req.body);
  const i = body.item;
  let item: CheckoutItem;
  if (i.kind === 'subscription') {
    if (!i.plan) throw new HttpError(400, 'validation_error', 'item.plan: Required');
    item = { kind: 'subscription', plan: i.plan as Plan };
  } else if (i.kind === 'simulation') {
    if (!i.scenario) throw new HttpError(400, 'validation_error', 'item.scenario: Required');
    item = { kind: 'simulation', scenario: i.scenario as ScenarioId };
  } else item = { kind: 'statements' };
  res.status(201).json(await startCheckout(uid(req), item, body.card, !!body.useSavedCard));
}));

router.post('/billing/checkout/:id/verify', ah(async (req, res) => {
  const { otp } = parse(VerifyCheckoutBody, req.body);
  const saveCard = req.body?.saveCard !== false;
  res.json(await verifyCheckout(uid(req), intParam(req.params.id), otp, saveCard));
}));

router.post('/billing/checkout/:id/resend', ah(async (req, res) => {
  res.json(await resendCode(uid(req), intParam(req.params.id)));
}));

router.post('/billing/cancel', ah(async (req, res) => {
  await cancelSubscription(uid(req));
  const { ent } = await billingState(uid(req));
  res.json(ent);
}));

router.post('/billing/resume', ah(async (req, res) => {
  await resumeSubscription(uid(req));
  const { ent } = await billingState(uid(req));
  res.json(ent);
}));

router.delete('/billing/card', ah(async (req, res) => {
  await db.update(users).set({ savedCardBrand: null, savedCardLast4: null }).where(eq(users.id, uid(req)));
  res.status(204).end();
}));

router.get('/billing/history', ah(async (req, res) => {
  const userId = uid(req);
  const page = Math.max(1, Math.floor(Number(req.query.page) || 1));
  const where = historyWhere(userId, req.query.month);
  const [{ total }] = await db.select({ total: sql<number>`count(*)::int` }).from(payments).where(where);
  const rows = await db.select().from(payments).where(where)
    .orderBy(desc(payments.createdAt), desc(payments.id)).limit(PAGE_SIZE).offset((page - 1) * PAGE_SIZE);
  const months = await db
    .selectDistinct({ m: sql<string>`to_char(${payments.createdAt} at time zone 'UTC', 'YYYY-MM')` })
    .from(payments).where(historyWhere(userId, null));
  res.json({
    payments: rows.map((p) => ({ ...receiptOf(p), service: serviceMsg(p) })),
    total, page, pageSize: PAGE_SIZE,
    months: months.map((m) => m.m).sort().reverse(),
  });
}));

const csvCell = (v: string | number) => {
  const s = String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

router.get('/billing/history.csv', ah(async (req, res) => {
  const userId = uid(req);
  const lang = await langOf(req.query.lang, userId);
  const rows = await db.select().from(payments).where(historyWhere(userId, req.query.month)).orderBy(desc(payments.createdAt), desc(payments.id));
  const tr = (k: string, p?: Record<string, string | number>) => translate(lang, k, p);
  const head = ['date', 'service', 'quantity', 'amount', 'status', 'card', 'reference'].map((k) => tr(`billing.csv.${k}`));
  const lines = rows.map((p) => {
    const s = serviceMsg(p);
    return [
      p.createdAt.toISOString().slice(0, 10), tr(s.key, s.params), p.quantity, Number(p.amountJod).toFixed(3),
      tr(`billing.status.${p.status}`), p.cardLast4 ? `${p.cardBrand ?? 'card'} •••• ${p.cardLast4}` : '', p.reference,
    ].map(csvCell).join(',');
  });
  // UTF-8 BOM so spreadsheet apps show Arabic correctly.
  const csv = `﻿${[head.map(csvCell).join(','), ...lines].join('\r\n')}\r\n`;
  const suffix = monthRange(req.query.month) ? String(req.query.month) : 'all';
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="fintwin-billing-${suffix}.csv"`);
  res.send(csv);
}));

router.get('/billing/payments/:id/receipt.pdf', ah(async (req, res) => {
  const userId = uid(req);
  const id = intParam(req.params.id);
  const [p] = await db.select().from(payments).where(and(eq(payments.id, id), eq(payments.userId, userId)));
  if (!p || p.status !== 'paid') throw new HttpError(404, 'not_found', 'Receipt not found.');
  const lang = await langOf(req.query.lang, userId);
  const tr = (k: string, params?: Record<string, string | number>) => translate(lang, k, params);
  const s = serviceMsg(p);
  const pdf = createPdf(lang, tr('billing.receipt.title'));
  pdf.line(tr('billing.receipt.title'), { font: 'bold', size: 20 });
  pdf.line(`[${lang === 'ar' ? 'تجريبي' : 'Demo'}]`, { size: 9, color: '#B45309' });
  pdf.heading(tr(s.key, s.params));
  pdf.row(tr('billing.receipt.reference'), p.reference);
  pdf.row(tr('billing.receipt.date'), fmtDate(p.createdAt, lang));
  pdf.row(tr('billing.receipt.item'), tr(s.key, s.params));
  pdf.row(tr('billing.receipt.period'), tr(p.kind === 'subscription' ? 'billing.receipt.monthly' : 'billing.receipt.oneOff'));
  pdf.row(tr('billing.receipt.quantity'), String(p.quantity));
  pdf.row(tr('billing.receipt.amount'), `${Number(p.amountJod).toLocaleString('en-US', { maximumFractionDigits: 3 })} ${lang === 'ar' ? 'د.أ' : 'JOD'}`, true);
  if (p.cardLast4) pdf.row(tr('billing.receipt.card'), `•••• ${p.cardLast4}`);
  pdf.row(tr('billing.receipt.status'), tr(`billing.status.${p.status}`));
  pdf.doc.moveDown(1);
  pdf.paragraph(tr('billing.receipt.demo'), 8, '#6B7280');
  const buf = await pdf.end();
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="fintwin-receipt-${p.reference}.pdf"`);
  res.send(buf);
}));

export default router;
