import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  determineCategory, estimateSales, monthlyBreakdown, runway, reviewWarnings, creditScore, greenScore,
  simulate, evaluateEligibility, EMPTY_PROFILE, EMPTY_DATA_CONTEXT, type ProfileData, type DataContext,
  registryLookup, demoAccounts, demoTransactions, nextMonths, buildInsights, yearsSince, isProScenario,
  profileScores, demoExtraction, cashPath, fmtParams, PLANS, PRO_SCENARIOS, planForSize, subscribablePlans, entitlements,
  settleRenewal, addMonths, luhnValid, cardBrand, formatCardNumber, expiryValid, isDemoTestCard,
} from './index';

const profile = (o: Partial<ProfileData> = {}): ProfileData => ({
  ...EMPTY_PROFILE,
  isRegistered: true, registrationNumber: '200001', employees: 3, avgSalary: 400, monthlyRevenue: 6000,
  materialsRate: 0.4, rent: 500, utilities: 150, otherFixed: 100, loanPayments: 200, cashAvailable: 5000,
  yearsInOperation: 3, sector: 'Retail & Trade', ...o,
});
const ctx = (o: Partial<DataContext> = {}): DataContext => ({ ...EMPTY_DATA_CONTEXT, ...o });

/* ── Classification ── */
test('classification acceptance cases', () => {
  assert.equal(determineCategory(3, 50_000).category, 'micro');
  assert.equal(determineCategory(8, 300_000).category, 'small');
  assert.equal(determineCategory(25, 2_000_000).category, 'medium');
});
test('classification boundaries and deciding criterion', () => {
  assert.equal(determineCategory(4, 99_999).category, 'micro');
  assert.equal(determineCategory(5, 0).decidingCriterion, 'employees');
  assert.equal(determineCategory(0, 100_000).decidingCriterion, 'revenue');
  assert.equal(determineCategory(19, 999_999).category, 'small');
  assert.equal(determineCategory(20, 0).category, 'medium');
  assert.equal(determineCategory(0, 1_000_000).category, 'medium');
  assert.equal(determineCategory(25, 2_000_000).decidingCriterion, 'both');
});

/* ── Estimation ── */
test('estimate: sales = orders × price × 4.33, materials = cost ÷ price', () => {
  const r = estimateSales({ ordersPerWeek: 50, avgPrice: 10, costPerOrder: 4 });
  assert.ok(r.ok);
  assert.equal(r.monthlySales, 2165);
  assert.equal(r.materialsRate, 0.4);
  assert.equal(r.annualRevenue, 25980);
});
test('estimate blocks cost ≥ price', () => {
  assert.equal(estimateSales({ ordersPerWeek: 10, avgPrice: 5, costPerOrder: 5 }).error, 'cost_not_below_price');
  assert.equal(estimateSales({ ordersPerWeek: 10, avgPrice: 5, costPerOrder: 6 }).ok, false);
  assert.equal(estimateSales({ ordersPerWeek: -1, avgPrice: 5, costPerOrder: 1 }).error, 'invalid_input');
});

/* ── Monthly numbers ── */
test('left over = sales − materials − fixed − salaries − loans', () => {
  const b = monthlyBreakdown(profile());
  // 6000 − 2400 − 750 − 1200 − 200 = 1450
  assert.equal(b.materials, 2400);
  assert.equal(b.fixedCosts, 750);
  assert.equal(b.salaries, 1200);
  assert.equal(b.leftover, 1450);
});
test('runway: covers vs shortfall', () => {
  assert.equal(runway(5000, 100).covers, true);
  assert.equal(runway(5000, -1000).months, 5);
});
test('review warnings', () => {
  const p = profile({ materialsRate: 0.85 });
  assert.ok(reviewWarnings(p, monthlyBreakdown(p)).some((w) => w.id === 'materials_high'));
  const z = profile({ monthlyRevenue: 0 });
  assert.ok(reviewWarnings(z, monthlyBreakdown(z)).some((w) => w.id === 'zero_sales'));
  const h = profile({ materialsRate: 0, rent: 0, utilities: 0, otherFixed: 0, employees: 0, loanPayments: 0 });
  assert.ok(reviewWarnings(h, monthlyBreakdown(h)).some((w) => w.id === 'leftover_high'));
});
test('yearsSince', () => {
  assert.equal(yearsSince('2020-11-10', new Date('2026-11-10T00:00:00Z')), 6);
});

/* ── Scores (unchanged formulas) ── */
test('credit score formula matches the original weights', () => {
  // sources 2, loan > 0 → payment history min(100, 50+20+15)=85
  // ratio 0.25 → cashflow round(62.5)=63 ; age 3y → 36 ; data 50
  const s = creditScore({ connectedSources: 2, existingLoanPayment: 200, monthlyIncome: 4000, netCash: 1000, yearsInOperation: 3 });
  const expected = Math.round(85 * 0.35 + 63 * 0.25 + 36 * 0.2 + 50 * 0.2);
  assert.equal(s.score, expected);
  assert.equal(s.components.length, 4);
});
test('credit score new-loan penalty capped at 15', () => {
  const a = creditScore({ connectedSources: 4, existingLoanPayment: 0, monthlyIncome: 1000, netCash: 1000, yearsInOperation: 10 });
  const b = creditScore({ connectedSources: 4, existingLoanPayment: 0, monthlyIncome: 1000, netCash: 1000, yearsInOperation: 10, newLoanAmount: 1_000_000 });
  assert.equal(a.score - b.score, 15);
});
test('green score formula', () => {
  assert.equal(greenScore({ connectedSources: 0, hasReceipts: false, sector: 'Services', solar: false, efficiency: false }).score, 38);
  assert.equal(greenScore({ connectedSources: 4, hasReceipts: true, sector: 'Agriculture', solar: true, efficiency: true }).score, 38 + 20 + 5 + 5 + 8 + 5);
});

/* ── Simulation ── */
test('hiring 1 person at salary S raises costs by exactly S', () => {
  for (const S of [250, 350, 777.5]) {
    const r = simulate('hire', { hireCount: 1, hireSalary: S }, profile(), ctx());
    assert.equal(r.after.monthlyCosts - r.before.monthlyCosts, S);
    assert.equal(r.before.leftover - r.after.leftover, S);
  }
});
test('hiring does not change existing salaries', () => {
  const p = profile({ avgSalary: 400, employees: 3 });
  const r = simulate('hire', { hireCount: 2, hireSalary: 1000 }, p, ctx());
  assert.equal(r.after.monthlyCosts, r.before.monthlyCosts + 2000);
});
test('projection: 4 months from next month, no hidden growth', () => {
  const from = new Date('2026-11-10T00:00:00Z');
  assert.deepEqual(nextMonths(4, from), ['2026-12', '2027-01', '2027-02', '2027-03']);
  const r = simulate('rent_increase', { rentIncreasePct: 0 }, profile(), ctx(), from);
  assert.equal(new Set(r.projection.map((m) => m.income)).size, 1);
});
test('late payments recovered next month', () => {
  const r = simulate('late_payments', { latePct: 30, lateDays: 90 }, profile(), ctx());
  assert.equal(r.projection[0].income + r.projection[1].income, 2 * 6000);
});
test('Pro scenarios', () => {
  assert.equal(isProScenario('hire'), false);
  assert.equal(isProScenario('new_loan'), true);
  assert.equal(isProScenario('seasonal'), true);
});
test('solar equipment raises green score and gives a payback', () => {
  const r = simulate('equipment', { equipmentCost: 3000, equipmentType: 'solar' }, profile({ utilities: 200 }), ctx({ greenAssessmentDone: true }));
  assert.equal(r.after.greenScore! - r.before.greenScore!, 8);
  const pay = r.insights.find((i) => i.id === 'solar_payback');
  assert.equal(pay?.params?.months, 100); // 3000 / (200 × 15%)
});

/* ── Loans ── */
test('Cairo Amman Bank: 1 year and no statements → locked', () => {
  const p = profile({ yearsInOperation: 1, collateralAvailable: true });
  const d = ctx({ openBankingConnected: true, bankTransactionMonths: 6 });
  const s = profileScores(p, d, monthlyBreakdown(p).leftover);
  const r = evaluateEligibility({ productId: 'cab-msme', amount: 10000, termMonths: 24, purpose: 'working_capital' }, p, d, { credit: s.credit.score, green: s.green.score });
  assert.equal(r.status, 'locked');
  assert.ok(r.criteria.some((c) => c.id === 'yearsOrStatements' && c.verdict === 'fail'));
  // uploaded financial statements fix it
  const r2 = evaluateEligibility({ productId: 'cab-msme', amount: 10000, termMonths: 24, purpose: 'working_capital' }, p, { ...d, financialStatementsUploaded: true }, { credit: s.credit.score, green: s.green.score });
  assert.notEqual(r2.status, 'locked');
});
test('Cairo Amman Bank: amount and term limits', () => {
  const p = profile({ yearsInOperation: 3, collateralAvailable: true });
  const d = ctx({ openBankingConnected: true, jofotaraConnected: true, bankTransactionMonths: 6 });
  const over = evaluateEligibility({ productId: 'cab-msme', amount: 1_500_001, termMonths: 84, purpose: 'equipment' }, p, d, { credit: 60, green: 50 });
  assert.equal(over.status, 'locked');
  const term = evaluateEligibility({ productId: 'cab-msme', amount: 1_500_000, termMonths: 85, purpose: 'equipment' }, p, d, { credit: 60, green: 50 });
  assert.equal(term.status, 'locked');
  const ok = evaluateEligibility({ productId: 'cab-msme', amount: 1_500_000, termMonths: 84, purpose: 'equipment', formCompletion: 100 }, p, d, { credit: 60, green: 50 });
  assert.equal(ok.status, 'eligible');
  assert.equal(ok.canSubmit, true);
});
test('Jordan Kuwait Bank: non-green purpose → locked', () => {
  const p = profile();
  const r = evaluateEligibility({ productId: 'jkb-green', amount: 5000, termMonths: 12, purpose: 'working_capital' }, p, ctx(), { credit: 60, green: 70 });
  assert.equal(r.status, 'locked');
  const g = evaluateEligibility({ productId: 'jkb-green', amount: 5000, termMonths: 12, purpose: 'renewable_energy' }, p, ctx({ openBankingConnected: true, jofotaraConnected: true }), { credit: 60, green: 70 });
  assert.notEqual(g.status, 'locked');
});
test('unregistered users can view but not submit', () => {
  const p = profile({ isRegistered: false, registrationNumber: null, professionalLicence: true, collateralAvailable: true });
  const r = evaluateEligibility({ productId: 'cab-msme', amount: 5000, termMonths: 12, purpose: 'equipment' }, p, ctx({ bankStatementUploaded: true }), { credit: 60, green: 50 });
  assert.equal(r.canSubmit, false);
  assert.equal(r.submitBlockedReason?.key, 'loans.submitBlocked.unregistered');
});

/* ── Demo data ── */
test('registry lookup is deterministic and rejects unknown numbers', () => {
  const a = registryLookup('200001');
  assert.ok(a);
  assert.deepEqual(a, registryLookup('200001'));
  assert.equal(registryLookup('123'), null);
  assert.equal(registryLookup('abc'), null);
});
test('open banking: transactions and loans belong only to the selected accounts', () => {
  const accs = demoAccounts('nakheel', 'user-1');
  assert.equal(accs.length, 3);
  const picked = accs.slice(0, 2);
  const all = picked.map((a) => demoTransactions(a, 5000));
  for (const [i, r] of all.entries()) {
    assert.ok(r.transactions.every((t) => t.accountExternalId === picked[i].externalId));
    if (r.loan) assert.equal(r.loan.accountExternalId, picked[i].externalId);
  }
});
test('demo extraction is deterministic', () => {
  assert.deepEqual(demoExtraction('x', 'bank_statement', {}), demoExtraction('x', 'bank_statement', {}));
});
test('insights flag a negative left over', () => {
  const p = profile({ monthlyRevenue: 1000 });
  const ins = buildInsights(p, ctx());
  assert.ok(ins.some((i) => i.id === 'negative_leftover'));
  assert.ok(ins.every((i) => i.why && i.nextStep.href));
});

/* ── Months your cash lasts in simulations (walked month by month) ── */
test('cashPath: a constant shortfall equals cash ÷ shortfall', () => {
  assert.deepEqual(cashPath(10_000, [-1000, -1000, -1000, -1000], -1000).months, 10);
  assert.equal(cashPath(2_500, [-1000, -1000, -1000, -1000], -1000).months, 2.5);
  assert.equal(cashPath(5_000, [100, 100, 100, 100], 100).covers, true);
});

test('hire with a lasting shortfall: months your cash lasts = cash ÷ shortfall', () => {
  // leftover 1,450 − 3,450 = −2,000; 5,000 ÷ 2,000 = 2.5
  const r = simulate('hire', { hireCount: 1, hireSalary: 3450 }, profile(), ctx());
  assert.equal(r.after.leftover, -2000);
  assert.equal(r.after.runwayMonths, 2.5);
  assert.equal(r.insights[0].id, 'negative_cash_flow');
});

test('late payments: a one-month dip the cash covers is not reported as running out', () => {
  // 50% of 6,000 × 60 ÷ 90 = 2,000 late → month 1: 1,450 − 2,000 = −550, month 2: +3,450
  const r = simulate('late_payments', { latePct: 50, lateDays: 60 }, profile(), ctx());
  assert.deepEqual(r.projection.map((m) => m.leftover), [-550, 3450, 1450, 1450]);
  assert.equal(r.after.runwayCovers, true);
  assert.equal(r.after.runwayMonths, null);
  const dip = r.insights.find((i) => i.id === 'temporary_dip');
  assert.ok(dip);
  assert.equal(dip.params?.lowest, 4450);
  assert.ok(!r.insights.some((i) => i.id === 'negative_cash_flow'));
});

test('revenue drop: short dip covered, long dip runs out during the projection', () => {
  // 100% drop: income 0, costs 4,550 − 2,400 materials = 2,150 → −2,150 a month
  const short = simulate('revenue_drop', { dropPct: 100, durationMonths: 1 }, profile(), ctx());
  assert.equal(short.after.runwayCovers, true);
  const long = simulate('revenue_drop', { dropPct: 100, durationMonths: 4 }, profile(), ctx());
  // 5,000 → 2,850 → 700 → runs out a third of the way into month 3: 2 + 700 ÷ 2,150 ≈ 2.3
  assert.equal(long.after.runwayMonths, 2.3);
  assert.equal(long.insights[0].key, 'sim.insight.negativeTemporary');
});

test('month params are shown as month names', () => {
  assert.equal(fmtParams({ month: '2026-12' }, (k) => (k === 'month.m12' ? 'Dec' : k)).month, 'Dec 2026');
});

/* ── Green score only after the green assessment ── */
test('green score is hidden in simulations, insights and loans until the assessment is done', () => {
  const p = profile({ utilities: 200, sector: 'Agriculture' });
  const sim = simulate('equipment', { equipmentCost: 3000, equipmentType: 'solar' }, p, ctx());
  assert.equal(sim.before.greenScore, null);
  assert.equal(sim.after.greenScore, null);
  assert.ok(!sim.insights.some((i) => i.id === 'green_unlocked'));
  assert.ok(!buildInsights(p, ctx()).some((i) => i.id.startsWith('green')));
  assert.ok(buildInsights(p, ctx({ greenAssessmentDone: true })).some((i) => i.id.startsWith('green')));
  const e = evaluateEligibility({ productId: 'jkb-green', amount: 5000, termMonths: 12, purpose: 'renewable_energy' }, p, ctx(), { credit: 60, green: null });
  const g = e.criteria.find((c) => c.id === 'greenScore')!;
  assert.equal(g.verdict, 'fail');
  assert.equal(g.actual.key, 'loans.value.assessmentMissing');
  assert.equal(g.fix?.href, '/green-assessment');
  assert.equal(e.greenScore, null);
});

/* ── Plans and entitlements ── */
const NOW = new Date('2026-11-29T10:00:00Z');
const later = new Date('2026-12-15T00:00:00Z');
const earlier = new Date('2026-11-01T00:00:00Z');
const noUse = { proSimulations: 0, statementSets: 0 };

test('plan follows the size class; micro is free and never charged', () => {
  assert.equal(planForSize('micro'), 'micro');
  assert.equal(planForSize(null), 'micro');
  assert.equal(planForSize('small'), 'small');
  assert.equal(planForSize('medium'), 'medium');
  assert.deepEqual(subscribablePlans('micro'), ['small']);
  assert.deepEqual(subscribablePlans('medium'), ['medium']);
  const e = entitlements({ plan: 'micro', status: 'none', renewalDate: null, sizeCategory: 'micro' }, { proSimulations: 0, statementSets: 9 }, NOW);
  assert.equal(e.plan, 'micro');
  assert.equal(e.statements.mode, 'free');
  assert.equal(e.statements.priceJod, 0);
  assert.equal(e.pro.mode, 'subscribe');
  assert.equal(e.pro.priceJod, 0);
});

test('subscribed Small: 10 Pro simulations and 1 statement set included, then pay as you go', () => {
  const s = { plan: 'small' as const, status: 'active' as const, renewalDate: later, sizeCategory: 'small' as const };
  let e = entitlements(s, { proSimulations: 7, statementSets: 0 }, NOW);
  assert.equal(e.pro.mode, 'included');
  assert.equal(e.pro.left, 3);
  assert.equal(e.statements.left, 1);
  e = entitlements(s, { proSimulations: 10, statementSets: 1 }, NOW);
  assert.equal(e.pro.mode, 'paid');
  assert.equal(e.pro.priceJod, 3);
  assert.equal(e.statements.mode, 'paid');
  assert.equal(e.statements.priceJod, 5);
  assert.equal(PLANS.small.monthlyJod, 9);
  assert.equal(PLANS.medium.monthlyJod, 25);
  assert.equal(entitlements({ ...s, plan: 'medium', sizeCategory: 'medium' }, noUse, NOW).pro.left, 30);
  assert.equal(entitlements({ ...s, plan: 'medium', sizeCategory: 'medium' }, noUse, NOW).statements.left, 2);
});

test('unsubscribed Small / Medium pay as they go with nothing included', () => {
  const e = entitlements({ plan: 'small', status: 'none', renewalDate: null, sizeCategory: 'small' }, noUse, NOW);
  assert.equal(e.subscribed, false);
  assert.equal(e.pro.mode, 'paid');
  assert.equal(e.pro.included, 0);
  assert.equal(e.statements.mode, 'paid');
});

test('a micro business subscribed to Small gets Pro scenarios', () => {
  const e = entitlements({ plan: 'small', status: 'active', renewalDate: later, sizeCategory: 'micro' }, noUse, NOW);
  assert.equal(e.plan, 'small');
  assert.equal(e.pro.mode, 'included');
  assert.equal(e.nextPlan, 'small');
});

test('cancelled stays active until the renewal date, then ends', () => {
  const c = { plan: 'small' as const, status: 'cancelled' as const, renewalDate: later, sizeCategory: 'small' as const };
  assert.equal(entitlements(c, noUse, NOW).subscribed, true);
  assert.equal(entitlements(c, noUse, NOW).nextPlan, null);
  assert.equal(entitlements({ ...c, renewalDate: earlier }, noUse, NOW).subscribed, false);
  const out = settleRenewal({ ...c, renewalDate: earlier }, NOW);
  assert.equal(out.status, 'none');
  assert.equal(out.renewals.length, 0);
});

test('renewal moves to the new size-class plan; a size change waits for the renewal', () => {
  const s = { plan: 'small' as const, status: 'active' as const, renewalDate: later, sizeCategory: 'medium' as const };
  assert.equal(entitlements(s, noUse, NOW).plan, 'small'); // until renewal
  assert.equal(entitlements(s, noUse, NOW).nextPlan, 'medium');
  const due = settleRenewal({ ...s, renewalDate: earlier }, NOW);
  assert.equal(due.plan, 'medium');
  assert.equal(due.renewals.length, 1);
  assert.equal(due.renewalDate?.toISOString(), '2026-12-01T00:00:00.000Z');
  assert.equal(settleRenewal({ ...s, renewalDate: earlier }, NOW, false).status, 'none'); // no card to charge
});

test('addMonths clamps to the month length', () => {
  assert.equal(addMonths(new Date('2026-01-31T00:00:00Z'), 1).toISOString().slice(0, 10), '2026-02-28');
  assert.equal(addMonths(new Date('2026-12-15T00:00:00Z'), 1).toISOString().slice(0, 10), '2027-01-15');
});

test('demo card checks: Luhn, brand, expiry', () => {
  assert.equal(luhnValid('4242 4242 4242 4242'), true);
  assert.equal(luhnValid('4242 4242 4242 4241'), false);
  assert.equal(cardBrand('4242424242424242'), 'visa');
  assert.equal(cardBrand('5555555555554444'), 'mastercard');
  assert.equal(formatCardNumber('4242424242424242'), '4242 4242 4242 4242');
  assert.equal(expiryValid(11, 26, NOW), true); // November 2026 has not ended
  assert.equal(expiryValid(10, 26, NOW), false);
  assert.equal(expiryValid(13, 27, NOW), false);
  assert.equal(isDemoTestCard('4242-4242-4242-4242'), true);
  assert.deepEqual(PRO_SCENARIOS, ['late_payments', 'new_loan', 'equipment', 'seasonal']);
});
