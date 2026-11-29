import type { DataContext, FieldSource, ProfileData, Msg, Why } from './types';
import { monthlyBreakdown, nextMonths, round, runway, type MonthlyBreakdown, type ProjectionMonth } from './finance';
import { connectedSourcesCount, creditScore, greenScore, GREEN_POINTS } from './scores';
import { GREEN_THRESHOLD } from './loans';

/* What-if engine. Derived from the former client simulate(): the same
   late-payment rule (amount × days ÷ 90, recovered the next month), the same
   12-month spread for one-off purchases, the same 15% / 5% utility savings for
   solar / efficiency and the same credit and green formulas. Changes required
   by the spec: no hidden growth, real calendar months, a new hire affects only
   the new salary, solar cost comes from the user, and the loan rate is entered
   by the user instead of being derived from the green score. */

export const SCENARIOS = ['hire', 'revenue_drop', 'rent_increase', 'late_payments', 'new_loan', 'equipment', 'seasonal'] as const;
export type ScenarioId = (typeof SCENARIOS)[number];
export const FREE_SCENARIOS: ScenarioId[] = ['hire', 'revenue_drop', 'rent_increase'];

export const SOLAR_UTILITY_SAVING = 0.15;
export const EFFICIENCY_UTILITY_SAVING = 0.05;
export const ONE_OFF_SPREAD_MONTHS = 12;
export const LATE_PAYMENT_DAYS_BASE = 90;

export interface SimInputs {
  /* hire */
  hireCount?: number;
  hireSalary?: number;
  /* revenue_drop / seasonal */
  dropPct?: number;
  durationMonths?: number;
  /* rent_increase */
  rentIncreasePct?: number;
  /* late_payments */
  latePct?: number;
  lateDays?: number;
  /* new_loan */
  loanAmount?: number;
  loanTermMonths?: number;
  loanRatePct?: number;
  /* equipment */
  equipmentCost?: number;
  equipmentType?: 'general' | 'solar' | 'efficiency';
}

export interface SimSide {
  breakdown: MonthlyBreakdown;
  leftover: number;
  monthlyCosts: number;
  creditScore: number;
  /** null until the green assessment is completed */
  greenScore: number | null;
  runwayMonths: number | null;
  runwayCovers: boolean;
}

export interface SimInsight extends Msg {
  id: 'negative_cash_flow' | 'temporary_dip' | 'score_change' | 'green_unlocked' | 'solar_payback';
  why: Why;
}

export interface SimFormulaLine {
  labelKey: string;
  value: number;
  source?: FieldSource | 'scenario' | 'calculated';
}

export interface SimResult {
  scenario: ScenarioId;
  inputs: SimInputs;
  before: SimSide;
  after: SimSide;
  projection: Array<ProjectionMonth & { baselineLeftover: number }>;
  resultLine: Msg;
  insights: SimInsight[];
  formula: { lines: SimFormulaLine[]; rule: Msg };
  newLoanMonthlyPayment: number;
  sources: Record<string, FieldSource | 'missing'>;
}

export function loanMonthlyPayment(principal: number, annualRatePct: number, months: number): number {
  if (principal <= 0 || months <= 0) return 0;
  const r = annualRatePct / 100 / 12;
  if (r === 0) return principal / months;
  return (principal * (r * Math.pow(1 + r, months))) / (Math.pow(1 + r, months) - 1);
}

/**
 * Months your cash lasts, walked month by month: start from the cash available,
 * add each projected month's left over, then — if a shortfall continues after the
 * projection (`steadyLeftover` < 0) — extrapolate it. For a constant shortfall this
 * equals cash ÷ shortfall; a temporary dip that the cash absorbs "covers".
 */
export function cashPath(cashAvailable: number, leftovers: number[], steadyLeftover: number): { months: number | null; covers: boolean; lowest: number; lowestIndex: number } {
  let cash = Math.max(0, cashAvailable);
  let lowest = cash;
  let lowestIndex = -1;
  for (let i = 0; i < leftovers.length; i++) {
    const l = leftovers[i];
    if (l < 0 && cash + l < 0) {
      return { months: round(i + cash / Math.abs(l), 1), covers: false, lowest: 0, lowestIndex: i };
    }
    cash += l;
    if (cash < lowest) { lowest = cash; lowestIndex = i; }
  }
  if (steadyLeftover < 0) {
    return { months: round(leftovers.length + cash / Math.abs(steadyLeftover), 1), covers: false, lowest: round(lowest), lowestIndex };
  }
  return { months: null, covers: true, lowest: round(lowest), lowestIndex };
}

const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

/** Clamp scenario inputs to slider ranges so the API can't be fed nonsense. */
export function normalizeInputs(s: ScenarioId, i: SimInputs, p: ProfileData): SimInputs {
  const c = (v: unknown, lo: number, hi: number, d: number) => Math.min(hi, Math.max(lo, num(v, d)));
  switch (s) {
    case 'hire': return { hireCount: Math.round(c(i.hireCount, 1, 20, 1)), hireSalary: c(i.hireSalary, 0, 10000, num(p.avgSalary, 0)) };
    case 'revenue_drop': return { dropPct: c(i.dropPct, 0, 100, 20), durationMonths: Math.round(c(i.durationMonths, 1, 4, 4)) };
    case 'rent_increase': return { rentIncreasePct: c(i.rentIncreasePct, 0, 200, 10) };
    case 'late_payments': return { latePct: c(i.latePct, 0, 100, 30), lateDays: [30, 60, 90].includes(num(i.lateDays)) ? num(i.lateDays) : 60 };
    case 'new_loan': return { loanAmount: c(i.loanAmount, 0, 1_500_000, 10000), loanTermMonths: Math.round(c(i.loanTermMonths, 1, 84, 36)), loanRatePct: c(i.loanRatePct, 0, 30, 0) };
    case 'equipment': return { equipmentCost: c(i.equipmentCost, 0, 1_000_000, 5000), equipmentType: (['general', 'solar', 'efficiency'] as const).includes(i.equipmentType as never) ? i.equipmentType : 'general' };
    case 'seasonal': return { dropPct: c(i.dropPct, 0, 100, 30), durationMonths: Math.round(c(i.durationMonths, 1, 4, 2)) };
  }
}

function side(p: ProfileData, b: MonthlyBreakdown, d: DataContext, opts: { newLoanAmount?: number; solar?: boolean; efficiency?: boolean; incomeForScore?: number; netForScore?: number }): SimSide {
  const sources = connectedSourcesCount(d);
  const credit = creditScore({
    connectedSources: sources,
    existingLoanPayment: num(p.loanPayments),
    monthlyIncome: opts.incomeForScore ?? b.sales,
    netCash: opts.netForScore ?? b.leftover,
    yearsInOperation: num(p.yearsInOperation),
    newLoanAmount: opts.newLoanAmount,
  });
  const green = greenScore({
    connectedSources: sources,
    hasReceipts: d.documentsUploaded > 0,
    sector: p.sector,
    solar: !!p.hasSolar || !!opts.solar,
    efficiency: !!p.energyEfficiency || !!opts.efficiency,
  });
  const leftover = opts.netForScore ?? b.leftover;
  const rw = runway(p.cashAvailable, leftover);
  return {
    breakdown: b,
    leftover: round(leftover, 3),
    monthlyCosts: round((opts.incomeForScore ?? b.sales) - leftover, 3),
    creditScore: credit.score,
    greenScore: d.greenAssessmentDone ? green.score : null,
    runwayMonths: rw.months,
    runwayCovers: rw.covers,
  };
}

export function simulate(scenario: ScenarioId, rawInputs: SimInputs, p: ProfileData, d: DataContext, from?: Date): SimResult {
  const inputs = normalizeInputs(scenario, rawInputs, p);
  const base = monthlyBreakdown(p);
  const before = side(p, base, d, {});

  // Per-month adjustments over the 4-month projection.
  const months = nextMonths(4, from);
  let monthIncome = months.map(() => base.sales);
  let monthExtraCost = months.map(() => 0);
  let monthlyCostChange = 0; // recurring change applied every month
  let utilitiesFactor = 1;
  let newLoanMonthlyPayment = 0;
  let solar = false;
  let efficiency = false;
  let newLoanAmount = 0;
  const lines: SimFormulaLine[] = [
    { labelKey: 'sim.formula.sales', value: base.sales, source: (p.fieldSources.monthlyRevenue?.source) ?? 'calculated' },
    { labelKey: 'sim.formula.costs', value: base.totalCosts, source: 'calculated' },
    { labelKey: 'sim.formula.leftoverBefore', value: base.leftover, source: 'calculated' },
  ];
  let rule: Msg = { key: 'sim.rule.none' };
  let resultLine: Msg = { key: 'sim.result.generic' };

  switch (scenario) {
    case 'hire': {
      const cost = num(inputs.hireCount) * num(inputs.hireSalary);
      monthlyCostChange = cost;
      lines.push({ labelKey: 'sim.formula.newSalaries', value: cost, source: 'scenario' });
      rule = { key: 'sim.rule.hire', params: { count: num(inputs.hireCount), salary: num(inputs.hireSalary), cost } };
      break;
    }
    case 'revenue_drop':
    case 'seasonal': {
      const pct = num(inputs.dropPct) / 100;
      const dur = num(inputs.durationMonths, 4);
      monthIncome = monthIncome.map((v, i) => (i < dur ? v * (1 - pct) : v));
      // Materials scale with sales.
      monthExtraCost = monthExtraCost.map((v, i) => (i < dur ? v - base.sales * pct * num(p.materialsRate) : v));
      lines.push({ labelKey: 'sim.formula.salesLost', value: round(base.sales * pct), source: 'scenario' });
      lines.push({ labelKey: 'sim.formula.materialsSaved', value: round(base.sales * pct * num(p.materialsRate)), source: 'calculated' });
      rule = { key: `sim.rule.${scenario}`, params: { pct: num(inputs.dropPct), months: dur } };
      break;
    }
    case 'rent_increase': {
      const inc = num(p.rent) * (num(inputs.rentIncreasePct) / 100);
      monthlyCostChange = inc;
      lines.push({ labelKey: 'sim.formula.rentIncrease', value: round(inc), source: 'scenario' });
      rule = { key: 'sim.rule.rent_increase', params: { rent: num(p.rent), pct: num(inputs.rentIncreasePct), inc: round(inc) } };
      break;
    }
    case 'late_payments': {
      const lateAmount = base.sales * (num(inputs.latePct) / 100);
      const deduction = lateAmount * (num(inputs.lateDays) / LATE_PAYMENT_DAYS_BASE);
      monthIncome = monthIncome.map((v, i) => (i === 0 ? Math.max(0, v - deduction) : i === 1 ? v + deduction : v));
      lines.push({ labelKey: 'sim.formula.lateThisMonth', value: round(deduction), source: 'calculated' });
      rule = { key: 'sim.rule.late_payments', params: { pct: num(inputs.latePct), days: num(inputs.lateDays), amount: round(lateAmount), deduction: round(deduction) } };
      break;
    }
    case 'new_loan': {
      newLoanAmount = num(inputs.loanAmount);
      newLoanMonthlyPayment = loanMonthlyPayment(newLoanAmount, num(inputs.loanRatePct), num(inputs.loanTermMonths));
      monthlyCostChange = newLoanMonthlyPayment;
      lines.push({ labelKey: 'sim.formula.loanPayment', value: round(newLoanMonthlyPayment), source: 'calculated' });
      rule = { key: num(inputs.loanRatePct) > 0 ? 'sim.rule.new_loan' : 'sim.rule.new_loan_norate', params: { amount: newLoanAmount, rate: num(inputs.loanRatePct), term: num(inputs.loanTermMonths), payment: round(newLoanMonthlyPayment) } };
      break;
    }
    case 'equipment': {
      const spread = num(inputs.equipmentCost) / ONE_OFF_SPREAD_MONTHS;
      solar = inputs.equipmentType === 'solar';
      efficiency = inputs.equipmentType === 'efficiency';
      utilitiesFactor = solar ? 1 - SOLAR_UTILITY_SAVING : efficiency ? 1 - EFFICIENCY_UTILITY_SAVING : 1;
      const saving = num(p.utilities) * (1 - utilitiesFactor);
      monthlyCostChange = spread - saving;
      lines.push({ labelKey: 'sim.formula.equipmentSpread', value: round(spread), source: 'calculated' });
      if (saving > 0) lines.push({ labelKey: 'sim.formula.utilitySaving', value: round(saving), source: 'calculated' });
      rule = { key: `sim.rule.equipment.${inputs.equipmentType}`, params: { cost: num(inputs.equipmentCost), spread: round(spread), months: ONE_OFF_SPREAD_MONTHS, saving: round(saving), utilities: num(p.utilities) } };
      break;
    }
  }

  const projection = months.map((month, i) => {
    const income = monthIncome[i];
    const expense = base.totalCosts + monthExtraCost[i] + monthlyCostChange;
    return { month, income: round(income, 3), expense: round(expense, 3), leftover: round(income - expense, 3), baselineLeftover: round(base.leftover, 3) };
  });

  const first = projection[0];
  const afterBreakdown: MonthlyBreakdown = {
    ...base,
    sales: first.income,
    totalCosts: first.expense,
    leftover: first.leftover,
  };
  const afterSide = side(p, afterBreakdown, d, {
    newLoanAmount,
    solar,
    efficiency,
    incomeForScore: first.income,
    netForScore: first.leftover,
  });
  // Temporary scenarios end inside (or right after) the 4 months: afterwards the
  // business is back to its current left over. Lasting changes keep the new level.
  const temporary = scenario === 'late_payments' || scenario === 'revenue_drop' || scenario === 'seasonal';
  const steadyLeftover = temporary ? base.leftover : first.leftover;
  const path = cashPath(num(p.cashAvailable), projection.map((m) => m.leftover), steadyLeftover);
  const after: SimSide = { ...afterSide, runwayMonths: path.months, runwayCovers: path.covers };
  lines.push({ labelKey: 'sim.formula.leftoverAfter', value: after.leftover, source: 'calculated' });

  resultLine = { key: `sim.result.${scenario}`, params: { ...(rule.params ?? {}), before: before.leftover, after: after.leftover } };

  // Insights — computed from user inputs only.
  const insights: SimInsight[] = [];
  const worst = projection.reduce((w, m) => (m.leftover < w.leftover ? m : w), projection[0]);
  if (worst.leftover < 0) {
    const cashInputs = [
      { labelKey: 'why.input.cashAvailable', value: num(p.cashAvailable), format: 'money' as const },
      ...projection.map((m) => ({ labelKey: 'why.input.leftoverInMonth', labelParams: { month: m.month }, value: m.leftover, format: 'money' as const })),
    ];
    if (path.covers) {
      insights.push({
        id: 'temporary_dip', key: 'sim.insight.dipCovered', params: { leftover: worst.leftover, lowest: path.lowest, month: projection[Math.max(0, path.lowestIndex)].month },
        why: { inputs: cashInputs, rule: { key: 'why.rule.runway.path', params: { cash: num(p.cashAvailable), lowest: path.lowest } } },
      });
    } else {
      insights.push({
        id: 'negative_cash_flow', key: temporary ? 'sim.insight.negativeTemporary' : 'sim.insight.negative', params: { leftover: worst.leftover, months: path.months ?? 0 },
        why: { inputs: cashInputs, rule: { key: 'why.rule.runway.pathShort', params: { cash: num(p.cashAvailable), months: path.months ?? 0 } } },
      });
    }
  }
  if (after.creditScore !== before.creditScore) {
    insights.push({
      id: 'score_change', key: 'sim.insight.scoreChange', params: { before: before.creditScore, after: after.creditScore, delta: after.creditScore - before.creditScore },
      why: { inputs: [{ labelKey: 'why.input.leftover', value: after.leftover, format: 'money' }, { labelKey: 'why.input.newLoanAmount', value: newLoanAmount, format: 'money' }], rule: { key: 'why.rule.credit.simChange' } },
    });
  }
  if (before.greenScore != null && after.greenScore != null && before.greenScore < GREEN_THRESHOLD && after.greenScore >= GREEN_THRESHOLD) {
    insights.push({
      id: 'green_unlocked', key: 'sim.insight.greenUnlocked', params: { before: before.greenScore, after: after.greenScore, threshold: GREEN_THRESHOLD },
      why: { inputs: [{ labelKey: 'why.input.solar', value: solar, format: 'bool' }, { labelKey: 'why.input.efficiency', value: efficiency, format: 'bool' }], rule: { key: 'why.rule.green.threshold', params: { threshold: GREEN_THRESHOLD, solar: GREEN_POINTS.solar, efficiency: GREEN_POINTS.efficiency } } },
    });
  }
  if (solar) {
    const saving = num(p.utilities) * SOLAR_UTILITY_SAVING;
    const payback = saving > 0 ? round(num(inputs.equipmentCost) / saving) : null;
    insights.push({
      id: 'solar_payback', key: payback == null ? 'sim.insight.solarNoUtilities' : 'sim.insight.solarPayback', params: { cost: num(inputs.equipmentCost), saving: round(saving), months: payback ?? 0 },
      why: { inputs: [{ labelKey: 'why.input.utilities', value: num(p.utilities), format: 'money' }, { labelKey: 'why.input.equipmentCost', value: num(inputs.equipmentCost), format: 'money' }], rule: { key: 'why.rule.solarPayback', params: { pct: SOLAR_UTILITY_SAVING * 100 } } },
    });
  }

  const src = (k: keyof ProfileData): FieldSource | 'missing' => (p[k] == null ? 'missing' : (p.fieldSources[k as string]?.source ?? 'entered'));
  return {
    scenario,
    inputs,
    before,
    after,
    projection,
    resultLine,
    insights,
    formula: { lines, rule },
    newLoanMonthlyPayment: round(newLoanMonthlyPayment),
    sources: {
      monthlyRevenue: src('monthlyRevenue'),
      materialsRate: src('materialsRate'),
      rent: src('rent'),
      utilities: src('utilities'),
      otherFixed: src('otherFixed'),
      avgSalary: src('avgSalary'),
      employees: src('employees'),
      loanPayments: src('loanPayments'),
      cashAvailable: src('cashAvailable'),
    },
  };
}
