import { Router, type IRouter } from 'express';
import { and, desc, eq } from 'drizzle-orm';
import { db, greenAssessments, simulations, users, existingLoans } from '@workspace/db';
import { DownloadReportBody, SaveGreenAssessmentBody, SimulateBody } from '@workspace/api-zod';
import {
  monthlyBreakdown, leftoverWhy, runway, baselineProjection, profileScores, buildInsights, determineCategory,
  simulate, isProScenario, type ScenarioId, type SimInputs, type Language,
} from '@workspace/core';
import { ah, HttpError, parse, requireAuth, uid } from '../lib/http';
import { dataContext, getProfile, saveProfile, getUser } from '../services/profile';
import { buildReportPdf } from '../services/report';
import { billingState, openProRun, statementEntitlement } from '../services/billing';

const router: IRouter = Router();
router.use(['/scores', '/insights', '/report.pdf', '/green-assessment', '/simulate', '/simulations'], requireAuth);

export async function scoresPayload(userId: number) {
  const p = await getProfile(userId);
  const d = await dataContext(userId);
  const b = monthlyBreakdown(p);
  const { credit, green, connectedSources } = profileScores(p, d, b.leftover);
  const loans = await db.select().from(existingLoans).where(eq(existingLoans.userId, userId));
  return {
    profileStatus: p.status,
    hasNumbers: p.monthlyRevenue != null,
    credit,
    /** null until the green assessment is completed (no number is shown before that). */
    green: d.greenAssessmentDone ? green : null,
    greenAssessmentDone: d.greenAssessmentDone,
    connectedSources,
    dataContext: d,
    monthly: b,
    leftoverWhy: leftoverWhy(b),
    runway: runway(p.cashAvailable, b.leftover),
    projection: baselineProjection(b),
    classification: p.employees != null && p.annualRevenue != null ? determineCategory(p.employees, p.annualRevenue) : null,
    existingLoans: loans.length,
  };
}

router.get('/scores', ah(async (req, res) => {
  res.json(await scoresPayload(uid(req)));
}));

router.get('/insights', ah(async (req, res) => {
  const userId = uid(req);
  const p = await getProfile(userId);
  const insights = p.monthlyRevenue == null ? [] : buildInsights(p, await dataContext(userId));
  res.json({ insights });
}));

async function sendReport(res: import('express').Response, userId: number, langParam: unknown) {
  const user = await getUser(userId);
  const lang: Language = langParam === 'ar' ? 'ar' : langParam === 'en' ? 'en' : ((user?.language as Language) ?? 'en');
  const pdf = await buildReportPdf(userId, lang);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="fintwin-report-${new Date().toISOString().slice(0, 10)}.pdf"`);
  res.send(pdf);
}

/* A report is one "set of financial statements". On Micro it is free (plain GET).
   Other plans claim a set first (POST /billing/use, or a paid checkout) and then
   download it with POST — so a browser retry never counts twice. */
router.get('/report.pdf', ah(async (req, res) => {
  const userId = uid(req);
  const { ent } = await billingState(userId);
  if (ent.statements.mode !== 'free') {
    throw new HttpError(402, 'statement_set_required', 'Claim or buy a statement set first.', { priceJod: ent.statements.priceJod });
  }
  await sendReport(res, userId, req.query.lang);
}));

router.post('/report.pdf', ah(async (req, res) => {
  const body = parse(DownloadReportBody, req.body);
  const userId = uid(req);
  if (!(await statementEntitlement(userId, body.usageEventId))) {
    throw new HttpError(402, 'statement_set_required', 'This statement set is not available. Claim or buy a new one.');
  }
  await sendReport(res, userId, body.lang);
}));

/* Green self-assessment: stored answers; solar / efficient equipment feed the green score. */
router.get('/green-assessment', ah(async (req, res) => {
  const [row] = await db.select().from(greenAssessments).where(eq(greenAssessments.userId, uid(req)));
  res.json({ answers: row?.answers ?? null, updatedAt: row?.updatedAt ?? null });
}));

router.put('/green-assessment', ah(async (req, res) => {
  const { answers } = parse(SaveGreenAssessmentBody, req.body);
  const userId = uid(req);
  await db.insert(greenAssessments).values({ userId, answers }).onConflictDoUpdate({ target: greenAssessments.userId, set: { answers } });
  const a = answers as Record<string, unknown>;
  const efficient = Array.isArray(a.energy_efficient_equipment) && a.energy_efficient_equipment.length > 0;
  await saveProfile(userId, { hasSolar: !!a.solar_panels, energyEfficiency: efficient });
  res.json({ answers, scores: await scoresPayload(userId) });
}));

/* ── Simulation ── */
router.post('/simulate', ah(async (req, res) => {
  const body = parse(SimulateBody, req.body);
  const userId = uid(req);
  const scenario = body.scenario as ScenarioId;
  // Pro scenarios need an open run (pressed "Run": included in the plan or paid once).
  if (isProScenario(scenario) && !(await openProRun(userId, scenario))) {
    const { ent } = await billingState(userId);
    throw new HttpError(402, 'pro_run_required', 'Pro scenario: start a run from your plan or pay once.', {
      mode: ent.pro.mode, left: ent.pro.left, priceJod: ent.pro.priceJod,
    });
  }
  const p = await getProfile(userId);
  if (p.monthlyRevenue == null) throw new HttpError(400, 'profile_incomplete', 'Add your monthly numbers first.');
  const result = simulate(scenario, (body.inputs ?? {}) as SimInputs, p, await dataContext(userId));
  let id: number | null = null;
  if (body.save) {
    const [row] = await db.insert(simulations).values({ userId, scenario, inputs: result.inputs, result }).returning({ id: simulations.id });
    id = row.id;
  }
  res.json({ id, ...result });
}));

router.get('/simulations', ah(async (req, res) => {
  const rows = await db.select().from(simulations).where(eq(simulations.userId, uid(req))).orderBy(desc(simulations.createdAt), desc(simulations.id)).limit(5);
  res.json({ simulations: rows.map((r) => ({ id: r.id, scenario: r.scenario, inputs: r.inputs, result: r.result, createdAt: r.createdAt })) });
}));

export { and, users };
export default router;
