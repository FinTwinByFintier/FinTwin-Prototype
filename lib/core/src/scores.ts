import type { DataContext, ProfileData, Why } from './types';
import { round } from './finance';

/* Credit readiness and green score formulas, moved unchanged from the former
   client-side simulationEngine.ts (same weights and thresholds). */

export const CREDIT_WEIGHTS = { paymentHistory: 0.35, cashFlow: 0.25, businessAge: 0.2, dataCoverage: 0.2 } as const;
export const GREEN_SECTORS = ['Food & Hospitality', 'Agriculture', 'Small Manufacturing'];
export const GREEN_POINTS = { base: 38, perSource: 5, receipts: 5, greenSector: 5, solar: 8, efficiency: 5 } as const;
export const TOTAL_SOURCES = 4;

export interface ScoreComponent {
  id: string;
  /** 0–100 component score (or points for green) */
  score: number;
  weight: number | null;
  contribution: number;
  why: Why;
}

export interface ScoreResult {
  score: number;
  components: ScoreComponent[];
  why: Why;
}

export function connectedSourcesCount(d: DataContext): number {
  return [d.openBankingConnected, d.jofotaraConnected, d.posConnected, d.documentsUploaded > 0].filter(Boolean).length;
}

const clamp = (v: number, lo = 0, hi = 100) => Math.min(hi, Math.max(lo, v));

export interface CreditInputs {
  connectedSources: number;
  existingLoanPayment: number;
  monthlyIncome: number;
  netCash: number;
  yearsInOperation: number;
  newLoanAmount?: number;
}

export function creditScore(i: CreditInputs): ScoreResult {
  const paymentHistory = Math.min(100, 50 + i.connectedSources * 10 + (i.existingLoanPayment > 0 ? 15 : 0));
  const ratio = i.monthlyIncome > 0 ? Math.max(-1, Math.min(1, i.netCash / i.monthlyIncome)) : -1;
  const cashFlow = Math.round(50 + ratio * 50);
  const businessAge = Math.min(100, i.yearsInOperation * 12);
  const dataCoverage = Math.round((i.connectedSources / TOTAL_SOURCES) * 100);
  const debtPenalty = (i.newLoanAmount ?? 0) > 0 ? Math.min(15, (i.newLoanAmount ?? 0) / 3000) : 0;

  const raw =
    paymentHistory * CREDIT_WEIGHTS.paymentHistory +
    cashFlow * CREDIT_WEIGHTS.cashFlow +
    businessAge * CREDIT_WEIGHTS.businessAge +
    dataCoverage * CREDIT_WEIGHTS.dataCoverage -
    debtPenalty;
  const score = clamp(Math.round(raw));

  const components: ScoreComponent[] = [
    {
      id: 'paymentHistory', score: paymentHistory, weight: CREDIT_WEIGHTS.paymentHistory,
      contribution: round(paymentHistory * CREDIT_WEIGHTS.paymentHistory, 1),
      why: {
        inputs: [
          { labelKey: 'why.input.connectedSources', value: i.connectedSources, format: 'number', source: 'connections' },
          { labelKey: 'why.input.loanPayments', value: i.existingLoanPayment, format: 'money' },
        ],
        rule: { key: 'why.rule.credit.paymentHistory', params: { sources: i.connectedSources, bonus: i.existingLoanPayment > 0 ? 15 : 0, score: paymentHistory } },
      },
    },
    {
      id: 'cashFlow', score: cashFlow, weight: CREDIT_WEIGHTS.cashFlow,
      contribution: round(cashFlow * CREDIT_WEIGHTS.cashFlow, 1),
      why: {
        inputs: [
          { labelKey: 'why.input.sales', value: round(i.monthlyIncome), format: 'money' },
          { labelKey: 'why.input.leftover', value: round(i.netCash), format: 'money' },
        ],
        rule: { key: 'why.rule.credit.cashFlow', params: { ratio: round(ratio * 100), score: cashFlow } },
      },
    },
    {
      id: 'businessAge', score: businessAge, weight: CREDIT_WEIGHTS.businessAge,
      contribution: round(businessAge * CREDIT_WEIGHTS.businessAge, 1),
      why: {
        inputs: [{ labelKey: 'why.input.yearsInOperation', value: i.yearsInOperation, format: 'years' }],
        rule: { key: 'why.rule.credit.businessAge', params: { years: i.yearsInOperation, score: businessAge } },
      },
    },
    {
      id: 'dataCoverage', score: dataCoverage, weight: CREDIT_WEIGHTS.dataCoverage,
      contribution: round(dataCoverage * CREDIT_WEIGHTS.dataCoverage, 1),
      why: {
        inputs: [{ labelKey: 'why.input.connectedSources', value: i.connectedSources, format: 'number', source: 'connections' }],
        rule: { key: 'why.rule.credit.dataCoverage', params: { sources: i.connectedSources, total: TOTAL_SOURCES, score: dataCoverage } },
      },
    },
  ];
  if (debtPenalty > 0) {
    components.push({
      id: 'newLoanPenalty', score: -round(debtPenalty, 1), weight: null, contribution: -round(debtPenalty, 1),
      why: {
        inputs: [{ labelKey: 'why.input.newLoanAmount', value: i.newLoanAmount ?? 0, format: 'money' }],
        rule: { key: 'why.rule.credit.newLoanPenalty', params: { penalty: round(debtPenalty, 1) } },
      },
    });
  }

  return {
    score,
    components,
    why: {
      inputs: components.map((c) => ({ labelKey: `score.credit.${c.id}`, value: c.contribution, format: 'number' as const })),
      rule: { key: 'why.rule.credit.total', params: { score } },
    },
  };
}

export interface GreenInputs {
  connectedSources: number;
  hasReceipts: boolean;
  sector: string | null;
  solar: boolean;
  efficiency: boolean;
}

export function greenScore(i: GreenInputs): ScoreResult {
  const isGreenSector = GREEN_SECTORS.some((s) => (i.sector ?? '').includes(s));
  const parts: Array<[string, number, Why]> = [
    ['base', GREEN_POINTS.base, { inputs: [], rule: { key: 'why.rule.green.base', params: { points: GREEN_POINTS.base } } }],
    ['dataSources', i.connectedSources * GREEN_POINTS.perSource, {
      inputs: [{ labelKey: 'why.input.connectedSources', value: i.connectedSources, format: 'number', source: 'connections' }],
      rule: { key: 'why.rule.green.dataSources', params: { sources: i.connectedSources, per: GREEN_POINTS.perSource } },
    }],
    ['receipts', i.hasReceipts ? GREEN_POINTS.receipts : 0, {
      inputs: [{ labelKey: 'why.input.documents', value: i.hasReceipts, format: 'bool', source: 'connections' }],
      rule: { key: 'why.rule.green.receipts', params: { points: GREEN_POINTS.receipts } },
    }],
    ['greenSector', isGreenSector ? GREEN_POINTS.greenSector : 0, {
      inputs: [{ labelKey: 'why.input.sector', value: i.sector ?? '', format: 'text' }],
      rule: { key: 'why.rule.green.sector', params: { points: GREEN_POINTS.greenSector, sectors: GREEN_SECTORS.join(', ') } },
    }],
    ['solar', i.solar ? GREEN_POINTS.solar : 0, {
      inputs: [{ labelKey: 'why.input.solar', value: i.solar, format: 'bool' }],
      rule: { key: 'why.rule.green.solar', params: { points: GREEN_POINTS.solar } },
    }],
    ['efficiency', i.efficiency ? GREEN_POINTS.efficiency : 0, {
      inputs: [{ labelKey: 'why.input.efficiency', value: i.efficiency, format: 'bool' }],
      rule: { key: 'why.rule.green.efficiency', params: { points: GREEN_POINTS.efficiency } },
    }],
  ];
  const total = clamp(parts.reduce((s, [, p]) => s + p, 0));
  return {
    score: total,
    components: parts.map(([id, p, why]) => ({ id, score: p, weight: null, contribution: p, why })),
    why: {
      inputs: parts.map(([id, p]) => ({ labelKey: `score.green.${id}`, value: p, format: 'number' as const })),
      rule: { key: 'why.rule.green.total', params: { score: total } },
    },
  };
}

/** Scores for a saved profile + data context. */
export function profileScores(p: ProfileData, d: DataContext, leftover: number) {
  const sources = connectedSourcesCount(d);
  const credit = creditScore({
    connectedSources: sources,
    existingLoanPayment: p.loanPayments ?? 0,
    monthlyIncome: p.monthlyRevenue ?? 0,
    netCash: leftover,
    yearsInOperation: p.yearsInOperation ?? 0,
  });
  const green = greenScore({
    connectedSources: sources,
    hasReceipts: d.documentsUploaded > 0,
    sector: p.sector,
    solar: !!p.hasSolar,
    efficiency: !!p.energyEfficiency,
  });
  return { credit, green, connectedSources: sources };
}
