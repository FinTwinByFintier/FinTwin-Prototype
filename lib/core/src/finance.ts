import type { ProfileData, Why, Msg } from './types';

/** Weeks per month used by the "Help me estimate" path. */
export const WEEKS_PER_MONTH = 4.33;

export const round = (n: number, dp = 0) => {
  const f = 10 ** dp;
  return Math.round((n + Number.EPSILON) * f) / f;
};

const n = (v: number | null | undefined) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

export interface MonthlyBreakdown {
  sales: number;
  materials: number;
  rent: number;
  utilities: number;
  otherFixed: number;
  fixedCosts: number;
  salaries: number;
  loanPayments: number;
  totalCosts: number;
  leftover: number;
}

/** sales − materials − fixed costs − salaries − loans = left over each month */
export function monthlyBreakdown(p: Pick<ProfileData,
  'monthlyRevenue' | 'materialsRate' | 'rent' | 'utilities' | 'otherFixed' | 'avgSalary' | 'employees' | 'loanPayments'>): MonthlyBreakdown {
  const sales = n(p.monthlyRevenue);
  const materials = sales * n(p.materialsRate);
  const rent = n(p.rent);
  const utilities = n(p.utilities);
  const otherFixed = n(p.otherFixed);
  const fixedCosts = rent + utilities + otherFixed;
  const salaries = n(p.employees) * n(p.avgSalary);
  const loanPayments = n(p.loanPayments);
  const totalCosts = materials + fixedCosts + salaries + loanPayments;
  return {
    sales: round(sales, 3),
    materials: round(materials, 3),
    rent, utilities, otherFixed,
    fixedCosts: round(fixedCosts, 3),
    salaries: round(salaries, 3),
    loanPayments,
    totalCosts: round(totalCosts, 3),
    leftover: round(sales - totalCosts, 3),
  };
}

export function leftoverWhy(b: MonthlyBreakdown): Why {
  return {
    inputs: [
      { labelKey: 'why.input.sales', value: b.sales, format: 'money' },
      { labelKey: 'why.input.materials', value: b.materials, format: 'money' },
      { labelKey: 'why.input.fixedCosts', value: b.fixedCosts, format: 'money' },
      { labelKey: 'why.input.salaries', value: b.salaries, format: 'money' },
      { labelKey: 'why.input.loanPayments', value: b.loanPayments, format: 'money' },
    ],
    rule: { key: 'why.rule.leftover', params: { sales: b.sales, materials: b.materials, fixed: b.fixedCosts, salaries: b.salaries, loans: b.loanPayments, leftover: b.leftover } },
  };
}

export interface Runway {
  /** null = cash covers costs (left over is zero or positive) */
  months: number | null;
  covers: boolean;
  why: Why;
}

/** Months your cash lasts = money available now ÷ monthly shortfall. */
export function runway(cashAvailable: number | null | undefined, leftover: number): Runway {
  const cash = n(cashAvailable);
  if (leftover >= 0) {
    return {
      months: null,
      covers: true,
      why: {
        inputs: [
          { labelKey: 'why.input.cashAvailable', value: cash, format: 'money' },
          { labelKey: 'why.input.leftover', value: leftover, format: 'money' },
        ],
        rule: { key: 'why.rule.runway.covers' },
      },
    };
  }
  const months = round(cash / Math.abs(leftover), 1);
  return {
    months,
    covers: false,
    why: {
      inputs: [
        { labelKey: 'why.input.cashAvailable', value: cash, format: 'money' },
        { labelKey: 'why.input.leftover', value: leftover, format: 'money' },
      ],
      rule: { key: 'why.rule.runway.shortfall', params: { cash, shortfall: Math.abs(leftover), months } },
    },
  };
}

export interface ProjectionMonth {
  /** YYYY-MM */
  month: string;
  income: number;
  expense: number;
  leftover: number;
}

/** The next N calendar months starting next month, as YYYY-MM. */
export function nextMonths(count: number, from: Date = new Date()): string[] {
  const out: string[] = [];
  for (let i = 1; i <= count; i++) {
    const d = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + i, 1));
    out.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`);
  }
  return out;
}

/** Flat 4-month projection — no hidden growth. */
export function baselineProjection(b: MonthlyBreakdown, from?: Date): ProjectionMonth[] {
  return nextMonths(4, from).map((month) => ({
    month,
    income: round(b.sales),
    expense: round(b.totalCosts),
    leftover: round(b.leftover),
  }));
}

export interface ReviewWarning extends Msg {
  id: 'materials_high' | 'zero_sales' | 'leftover_high';
}

/** Review-screen warnings from the spec: materials > 80% of sales, zero sales, > 70% left over. */
export function reviewWarnings(p: Pick<ProfileData, 'materialsRate'>, b: MonthlyBreakdown): ReviewWarning[] {
  const w: ReviewWarning[] = [];
  if (b.sales <= 0) w.push({ id: 'zero_sales', key: 'warning.zeroSales' });
  if (n(p.materialsRate) > 0.8) w.push({ id: 'materials_high', key: 'warning.materialsHigh', params: { pct: round(n(p.materialsRate) * 100) } });
  if (b.sales > 0 && b.leftover > 0.7 * b.sales) w.push({ id: 'leftover_high', key: 'warning.leftoverHigh', params: { pct: round((b.leftover / b.sales) * 100) } });
  return w;
}

/** Years between a YYYY-MM-DD date and today (one decimal). */
export function yearsSince(date: string, today: Date = new Date()): number {
  const d = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return 0;
  const ms = today.getTime() - d.getTime();
  return Math.max(0, round(ms / (365.25 * 24 * 3600 * 1000), 1));
}
