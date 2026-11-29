import { Router, type IRouter } from 'express';
import { randomBytes } from 'node:crypto';
import { desc, eq } from 'drizzle-orm';
import { db, loanApplications } from '@workspace/db';
import { CheckEligibilityBody, CreateLoanApplicationBody } from '@workspace/api-zod';
import { LOAN_PRODUCTS, evaluateEligibility, monthlyBreakdown, profileScores, type EligibilityRequest } from '@workspace/core';
import { ah, HttpError, parse, requireAuth, uid } from '../lib/http';
import { dataContext, getProfile } from '../services/profile';

const router: IRouter = Router();
router.use(['/loan-products', '/loan-eligibility', '/loan-applications'], requireAuth);

async function evaluate(userId: number, req: EligibilityRequest) {
  const p = await getProfile(userId);
  const d = await dataContext(userId);
  const s = profileScores(p, d, monthlyBreakdown(p).leftover);
  return evaluateEligibility(req, p, d, { credit: s.credit.score, green: d.greenAssessmentDone ? s.green.score : null });
}

router.get('/loan-products', ah(async (req, res) => {
  const userId = uid(req);
  const products = await Promise.all(LOAN_PRODUCTS.map(async (product) => ({
    ...product,
    eligibility: await evaluate(userId, { productId: product.id }),
  })));
  res.json({ products });
}));

router.post('/loan-eligibility', ah(async (req, res) => {
  const body = parse(CheckEligibilityBody, req.body);
  res.json(await evaluate(uid(req), body as EligibilityRequest));
}));

router.get('/loan-applications', ah(async (req, res) => {
  const rows = await db.select().from(loanApplications).where(eq(loanApplications.userId, uid(req))).orderBy(desc(loanApplications.createdAt));
  res.json({ applications: rows.map((r) => ({ ...r, product: LOAN_PRODUCTS.find((p) => p.id === r.productId) ?? null })) });
}));

router.post('/loan-applications', ah(async (req, res) => {
  const body = parse(CreateLoanApplicationBody, req.body);
  const userId = uid(req);
  const form = (body.form ?? {}) as Record<string, string>;
  const formValues = Object.values(form);
  const formCompletion = formValues.length ? (formValues.filter((v) => v.trim()).length / formValues.length) * 100 : 0;
  const eligibility = await evaluate(userId, {
    productId: body.productId, amount: body.amount, termMonths: body.termMonths, purpose: body.purpose, formCompletion,
  });
  if (!eligibility.canSubmit) {
    throw new HttpError(400, 'not_eligible', eligibility.submitBlockedReason?.key ?? 'Not eligible');
  }
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const reference = `FT-DEMO-${date}-${randomBytes(3).toString('hex').toUpperCase()}`;
  const [row] = await db.insert(loanApplications).values({
    userId, productId: body.productId, reference, amount: body.amount, termMonths: body.termMonths,
    graceMonths: body.graceMonths ?? 0, purpose: body.purpose, form, eligibility,
  }).returning();
  res.status(201).json({ application: row, demo: true });
}));

export default router;
