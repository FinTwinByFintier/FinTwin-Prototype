import type { DataContext, ProfileData, Msg, Why } from './types';
import { connectedSourcesCount } from './scores';
import { monthlyBreakdown, round } from './finance';

/* Two products only (master spec §9). Bank criteria are exactly those listed
   in the spec; FinTwin's own readiness checks (repayment capacity, data
   completeness, application completeness) are kept from the existing
   prescreening steps with their existing thresholds. */

/** Existing green-score threshold from the previous green product. */
export const GREEN_THRESHOLD = 55;

export const GREEN_PURPOSES = ['renewable_energy', 'energy_efficiency', 'water_wastewater', 'green_mobility', 'circular_economy'] as const;
export const OTHER_PURPOSES = ['working_capital', 'equipment', 'expansion', 'other'] as const;
export type LoanPurpose = (typeof GREEN_PURPOSES)[number] | (typeof OTHER_PURPOSES)[number];

export type ProductId = 'jkb-green' | 'cab-msme';

export interface LoanProduct {
  id: ProductId;
  bank: string;
  bankKey: string;
  nameKey: string;
  descriptionKey: string;
  tagKey: string;
  maxAmountJod: number | null;
  maxTermMonths: number | null;
  illustrative: boolean;
  allowedPurposes: LoanPurpose[];
}

export const LOAN_PRODUCTS: LoanProduct[] = [
  {
    id: 'jkb-green', bank: 'Jordan Kuwait Bank', bankKey: 'loans.bank.jkb', nameKey: 'loans.product.jkbGreen.name',
    descriptionKey: 'loans.product.jkbGreen.description', tagKey: 'loans.tag.green',
    maxAmountJod: null, maxTermMonths: null, illustrative: true,
    allowedPurposes: [...GREEN_PURPOSES],
  },
  {
    id: 'cab-msme', bank: 'Cairo Amman Bank', bankKey: 'loans.bank.cab', nameKey: 'loans.product.cabMsme.name',
    descriptionKey: 'loans.product.cabMsme.description', tagKey: 'loans.tag.msme',
    maxAmountJod: 1_500_000, maxTermMonths: 84, illustrative: false,
    allowedPurposes: [...GREEN_PURPOSES, ...OTHER_PURPOSES],
  },
];

export type Verdict = 'pass' | 'marginal' | 'fail';
export type EligibilityStatus = 'eligible' | 'almost' | 'locked';

export interface Criterion {
  id: string;
  kind: 'bank' | 'readiness' | 'info';
  label: Msg;
  actual: Msg;
  required: Msg;
  verdict: Verdict;
  fix?: { label: Msg; href: string };
  why: Why;
}

export interface EligibilityRequest {
  productId: ProductId;
  amount?: number | null;
  termMonths?: number | null;
  purpose?: string | null;
  /** 0–100: share of the application form that is filled in */
  formCompletion?: number;
}

export interface EligibilityResult {
  productId: ProductId;
  status: EligibilityStatus;
  canSubmit: boolean;
  submitBlockedReason: Msg | null;
  criteria: Criterion[];
  creditScore: number;
  /** null until the green assessment is completed */
  greenScore: number | null;
  lockedReasons: Msg[];
}

const yes = (b: boolean): Msg => ({ key: b ? 'common.yes' : 'common.no' });

export function evaluateEligibility(
  req: EligibilityRequest,
  p: ProfileData,
  d: DataContext,
  scores: { credit: number; green: number | null },
): EligibilityResult {
  const product = LOAN_PRODUCTS.find((x) => x.id === req.productId);
  if (!product) throw new Error(`Unknown product ${req.productId}`);
  const registered = !!p.isRegistered && !!(p.registrationNumber ?? '').trim();
  const years = p.yearsInOperation ?? 0;
  const criteria: Criterion[] = [];
  const amount = req.amount ?? null;
  const term = req.termMonths ?? null;

  criteria.push({
    id: 'creditScore', kind: 'info',
    label: { key: 'loans.criteria.creditScore' },
    actual: { key: 'loans.value.points', params: { n: scores.credit } },
    required: { key: 'loans.value.infoOnly' },
    verdict: 'pass',
    why: { inputs: [{ labelKey: 'score.credit.title', value: scores.credit, format: 'number', source: 'calculated' }], rule: { key: 'why.rule.loans.creditInfo' } },
  });

  if (product.id === 'jkb-green') {
    const purposeOk = !!req.purpose && (GREEN_PURPOSES as readonly string[]).includes(req.purpose);
    criteria.push({
      id: 'greenPurpose', kind: 'bank',
      label: { key: 'loans.criteria.greenPurpose' },
      actual: req.purpose ? { key: `loans.purpose.${req.purpose}` } : { key: 'loans.value.notSelected' },
      required: { key: 'loans.value.greenPurposes' },
      verdict: purposeOk ? 'pass' : 'fail',
      fix: purposeOk ? undefined : { label: { key: 'loans.fix.choosePurpose' }, href: '#purpose' },
      why: { inputs: [{ labelKey: 'why.input.purpose', value: req.purpose ?? '', format: 'text' }], rule: { key: 'why.rule.loans.greenPurpose' } },
    });
    if (scores.green == null) {
      // No green score until the green assessment is done: ask for the form instead of a number.
      criteria.push({
        id: 'greenScore', kind: 'bank',
        label: { key: 'loans.criteria.greenScore' },
        actual: { key: 'loans.value.assessmentMissing' },
        required: { key: 'loans.value.atLeastPoints', params: { n: GREEN_THRESHOLD } },
        verdict: 'fail',
        fix: { label: { key: 'loans.fix.completeGreenAssessment' }, href: '/green-assessment' },
        why: { inputs: [], rule: { key: 'why.rule.loans.greenScore', params: { threshold: GREEN_THRESHOLD } } },
      });
    } else {
      criteria.push({
        id: 'greenScore', kind: 'bank',
        label: { key: 'loans.criteria.greenScore' },
        actual: { key: 'loans.value.points', params: { n: scores.green } },
        required: { key: 'loans.value.atLeastPoints', params: { n: GREEN_THRESHOLD } },
        verdict: scores.green >= GREEN_THRESHOLD ? 'pass' : 'fail',
        fix: scores.green >= GREEN_THRESHOLD ? undefined : { label: { key: 'loans.fix.greenScore' }, href: '/simulation' },
        why: { inputs: [{ labelKey: 'score.green.title', value: scores.green, format: 'number', source: 'calculated' }], rule: { key: 'why.rule.loans.greenScore', params: { threshold: GREEN_THRESHOLD } } },
      });
    }
    criteria.push({
      id: 'registered', kind: 'bank',
      label: { key: 'loans.criteria.registered' },
      actual: yes(registered),
      required: { key: 'loans.value.required' },
      verdict: registered ? 'pass' : 'fail',
      fix: registered ? undefined : { label: { key: 'loans.fix.addRegistration' }, href: '/profile#registration' },
      why: { inputs: [{ labelKey: 'why.input.registrationNumber', value: p.registrationNumber ?? '', format: 'text' }], rule: { key: 'why.rule.loans.registered' } },
    });
  } else {
    const regOrLicence = registered || !!p.professionalLicence;
    criteria.push({
      id: 'registrationOrLicence', kind: 'bank',
      label: { key: 'loans.criteria.registrationOrLicence' },
      actual: { key: registered ? 'loans.value.registered' : p.professionalLicence ? 'loans.value.licence' : 'loans.value.neither' },
      required: { key: 'loans.value.required' },
      verdict: regOrLicence ? 'pass' : 'fail',
      fix: regOrLicence ? undefined : { label: { key: 'loans.fix.addRegistration' }, href: '/profile#registration' },
      why: { inputs: [{ labelKey: 'why.input.registrationNumber', value: p.registrationNumber ?? '', format: 'text' }, { labelKey: 'why.input.professionalLicence', value: !!p.professionalLicence, format: 'bool' }], rule: { key: 'why.rule.loans.registrationOrLicence' } },
    });
    const bankOk = d.bankTransactionMonths >= 6 || d.bankStatementUploaded;
    criteria.push({
      id: 'bankHistory', kind: 'bank',
      label: { key: 'loans.criteria.bankHistory' },
      actual: d.bankStatementUploaded ? { key: 'loans.value.statementsUploaded' } : { key: 'loans.value.months', params: { n: d.bankTransactionMonths } },
      required: { key: 'loans.value.sixMonthsOrStatements' },
      verdict: bankOk ? 'pass' : 'fail',
      fix: bankOk ? undefined : { label: { key: 'loans.fix.connectBank' }, href: '/onboarding/connect' },
      why: { inputs: [{ labelKey: 'why.input.bankMonths', value: d.bankTransactionMonths, format: 'months', source: 'connections' }, { labelKey: 'why.input.bankStatement', value: d.bankStatementUploaded, format: 'bool', source: 'connections' }], rule: { key: 'why.rule.loans.bankHistory' } },
    });
    const ageOk = years >= 2 || d.financialStatementsUploaded;
    criteria.push({
      id: 'yearsOrStatements', kind: 'bank',
      label: { key: 'loans.criteria.yearsOrStatements' },
      actual: d.financialStatementsUploaded ? { key: 'loans.value.statementsUploaded' } : { key: 'loans.value.years', params: { n: years } },
      required: { key: 'loans.value.twoYearsOrStatements' },
      verdict: ageOk ? 'pass' : 'fail',
      fix: ageOk ? undefined : { label: { key: 'loans.fix.uploadFinancials' }, href: '/onboarding/connect' },
      why: { inputs: [{ labelKey: 'why.input.yearsInOperation', value: years, format: 'years' }, { labelKey: 'why.input.financialStatements', value: d.financialStatementsUploaded, format: 'bool', source: 'connections' }], rule: { key: 'why.rule.loans.yearsOrStatements' } },
    });
    criteria.push({
      id: 'collateral', kind: 'bank',
      label: { key: 'loans.criteria.collateral' },
      actual: p.collateralAvailable ? { key: 'loans.value.declared', params: { type: p.collateralType ?? '' } } : { key: 'loans.value.notDeclared' },
      required: { key: 'loans.value.required' },
      verdict: p.collateralAvailable ? 'pass' : 'fail',
      fix: p.collateralAvailable ? undefined : { label: { key: 'loans.fix.declareCollateral' }, href: '/onboarding/assessment' },
      why: { inputs: [{ labelKey: 'why.input.collateral', value: !!p.collateralAvailable, format: 'bool' }], rule: { key: 'why.rule.loans.collateral' } },
    });
    if (amount != null) {
      const ok = amount > 0 && amount <= (product.maxAmountJod ?? Infinity);
      criteria.push({
        id: 'amount', kind: 'bank',
        label: { key: 'loans.criteria.amount' },
        actual: { key: 'loans.value.money', params: { n: amount } },
        required: { key: 'loans.value.maxMoney', params: { n: product.maxAmountJod ?? 0 } },
        verdict: ok ? 'pass' : 'fail',
        fix: ok ? undefined : { label: { key: 'loans.fix.changeAmount' }, href: '#amount' },
        why: { inputs: [{ labelKey: 'why.input.amount', value: amount, format: 'money' }], rule: { key: 'why.rule.loans.amount', params: { max: product.maxAmountJod ?? 0 } } },
      });
    }
    if (term != null) {
      const ok = term > 0 && term <= (product.maxTermMonths ?? Infinity);
      criteria.push({
        id: 'term', kind: 'bank',
        label: { key: 'loans.criteria.term' },
        actual: { key: 'loans.value.months', params: { n: term } },
        required: { key: 'loans.value.maxMonths', params: { n: product.maxTermMonths ?? 0 } },
        verdict: ok ? 'pass' : 'fail',
        fix: ok ? undefined : { label: { key: 'loans.fix.changeTerm' }, href: '#term' },
        why: { inputs: [{ labelKey: 'why.input.term', value: term, format: 'months' }], rule: { key: 'why.rule.loans.term', params: { max: product.maxTermMonths ?? 0 } } },
      });
    }
  }

  // FinTwin readiness checks (existing prescreening steps & thresholds).
  const b = monthlyBreakdown(p);
  const dti = b.sales > 0 ? round((b.loanPayments / b.sales) * 100) : b.loanPayments > 0 ? 100 : 0;
  criteria.push({
    id: 'repayment', kind: 'readiness',
    label: { key: 'loans.criteria.repayment' },
    actual: { key: 'loans.value.dti', params: { n: dti } },
    required: { key: 'loans.value.below', params: { n: 40 } },
    verdict: dti < 35 ? 'pass' : dti < 40 ? 'marginal' : 'fail',
    fix: dti < 35 ? undefined : { label: { key: 'loans.fix.reduceDebt' }, href: '/simulation' },
    why: { inputs: [{ labelKey: 'why.input.loanPayments', value: b.loanPayments, format: 'money' }, { labelKey: 'why.input.sales', value: b.sales, format: 'money' }], rule: { key: 'why.rule.loans.dti', params: { dti } } },
  });
  const sources = connectedSourcesCount(d);
  criteria.push({
    id: 'dataCompleteness', kind: 'readiness',
    label: { key: 'loans.criteria.dataCompleteness' },
    actual: { key: 'loans.value.sources', params: { n: sources } },
    required: { key: 'loans.value.atLeastSources', params: { n: 2 } },
    verdict: sources >= 2 ? 'pass' : sources === 1 ? 'marginal' : 'fail',
    fix: sources >= 2 ? undefined : { label: { key: 'loans.fix.connectSources' }, href: '/onboarding/connect' },
    why: { inputs: [{ labelKey: 'why.input.connectedSources', value: sources, format: 'number', source: 'connections' }], rule: { key: 'why.rule.loans.dataCompleteness' } },
  });
  if (req.formCompletion != null) {
    const c = Math.round(req.formCompletion);
    criteria.push({
      id: 'applicationCompleteness', kind: 'readiness',
      label: { key: 'loans.criteria.applicationCompleteness' },
      actual: { key: 'loans.value.percent', params: { n: c } },
      required: { key: 'loans.value.atLeastPercent', params: { n: 60 } },
      verdict: c >= 60 ? 'pass' : c >= 40 ? 'marginal' : 'fail',
      fix: c >= 60 ? undefined : { label: { key: 'loans.fix.completeForm' }, href: '#form' },
      why: { inputs: [{ labelKey: 'why.input.formCompletion', value: c, format: 'percent' }], rule: { key: 'why.rule.loans.applicationCompleteness' } },
    });
  }

  const bankFails = criteria.filter((c) => c.kind === 'bank' && c.verdict !== 'pass');
  const readinessGaps = criteria.filter((c) => c.kind === 'readiness' && c.verdict !== 'pass');
  const status: EligibilityStatus = bankFails.length > 0 ? 'locked' : readinessGaps.length > 0 ? 'almost' : 'eligible';
  const lockedReasons = bankFails.map((c) => c.label);

  let submitBlockedReason: Msg | null = null;
  if (!registered) submitBlockedReason = { key: 'loans.submitBlocked.unregistered' };
  else if (status === 'locked') submitBlockedReason = { key: 'loans.submitBlocked.locked' };
  else if (amount == null || term == null || !req.purpose) submitBlockedReason = { key: 'loans.submitBlocked.incomplete' };

  return {
    productId: product.id,
    status,
    canSubmit: submitBlockedReason == null,
    submitBlockedReason,
    criteria,
    creditScore: scores.credit,
    greenScore: scores.green,
    lockedReasons,
  };
}
