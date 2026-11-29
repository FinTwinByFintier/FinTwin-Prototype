import type { DataContext, ProfileData, Msg, Why } from './types';
import { monthlyBreakdown, round, runway } from './finance';
import { profileScores } from './scores';
import { GREEN_THRESHOLD } from './loans';

export interface Insight {
  id: string;
  severity: 'warning' | 'info' | 'positive';
  /** what we noticed */
  title: Msg;
  /** the numbers */
  body: Msg;
  why: Why;
  nextStep: { label: Msg; href: string };
}

/** Smart insights — each rule is explicit and uses only saved data. */
export function buildInsights(p: ProfileData, d: DataContext): Insight[] {
  const b = monthlyBreakdown(p);
  const out: Insight[] = [];
  const { credit, green, connectedSources } = profileScores(p, d, b.leftover);

  if (b.sales > 0 && b.leftover < 0) {
    const rw = runway(p.cashAvailable, b.leftover);
    out.push({
      id: 'negative_leftover', severity: 'warning',
      title: { key: 'insight.negativeLeftover.title' },
      body: { key: 'insight.negativeLeftover.body', params: { sales: round(b.sales), costs: round(b.totalCosts), leftover: round(b.leftover), months: rw.months ?? 0 } },
      why: rw.why,
      nextStep: { label: { key: 'insight.next.runSimulation' }, href: '/simulation' },
    });
  }

  if ((p.materialsRate ?? 0) > 0.8) {
    out.push({
      id: 'materials_high', severity: 'warning',
      title: { key: 'insight.materialsHigh.title' },
      body: { key: 'insight.materialsHigh.body', params: { pct: round((p.materialsRate ?? 0) * 100), materials: round(b.materials), sales: round(b.sales) } },
      why: { inputs: [{ labelKey: 'why.input.materialsRate', value: round((p.materialsRate ?? 0) * 100), format: 'percent' }], rule: { key: 'why.rule.materialsHigh' } },
      nextStep: { label: { key: 'insight.next.reviewCosts' }, href: '/onboarding/review' },
    });
  }

  if (b.sales > 0) {
    const dti = round((b.loanPayments / b.sales) * 100);
    if (dti >= 35) {
      out.push({
        id: 'debt_high', severity: 'warning',
        title: { key: 'insight.debtHigh.title' },
        body: { key: 'insight.debtHigh.body', params: { dti, loans: round(b.loanPayments), sales: round(b.sales) } },
        why: { inputs: [{ labelKey: 'why.input.loanPayments', value: b.loanPayments, format: 'money' }, { labelKey: 'why.input.sales', value: b.sales, format: 'money' }], rule: { key: 'why.rule.loans.dti', params: { dti } } },
        nextStep: { label: { key: 'insight.next.runSimulation' }, href: '/simulation' },
      });
    }
  }

  if (connectedSources < 2) {
    out.push({
      id: 'data_low', severity: 'info',
      title: { key: 'insight.dataLow.title' },
      body: { key: 'insight.dataLow.body', params: { n: connectedSources } },
      why: { inputs: [{ labelKey: 'why.input.connectedSources', value: connectedSources, format: 'number', source: 'connections' }], rule: { key: 'why.rule.loans.dataCompleteness' } },
      nextStep: { label: { key: 'insight.next.connect' }, href: '/onboarding/connect' },
    });
  }

  // Weakest credit component (excluding a penalty).
  const weakest = [...credit.components].filter((c) => c.weight != null).sort((a, z) => a.score - z.score)[0];
  if (weakest && weakest.score < 100) {
    out.push({
      id: 'credit_weakest', severity: 'info',
      title: { key: 'insight.creditWeakest.title', params: { component: `score.credit.${weakest.id}` } },
      body: { key: `insight.creditWeakest.body.${weakest.id}`, params: { score: weakest.score, total: credit.score } },
      why: weakest.why,
      nextStep: weakest.id === 'cashFlow'
        ? { label: { key: 'insight.next.runSimulation' }, href: '/simulation' }
        : weakest.id === 'businessAge'
          ? { label: { key: 'insight.next.checkLoans' }, href: '/loans' }
          : { label: { key: 'insight.next.connect' }, href: '/onboarding/connect' },
    });
  }

  if (!d.greenAssessmentDone) {
    // No green score yet — the dashboard asks for the green assessment instead.
  } else if (green.score < GREEN_THRESHOLD) {
    out.push({
      id: 'green_below', severity: 'info',
      title: { key: 'insight.greenBelow.title', params: { gap: GREEN_THRESHOLD - green.score } },
      body: { key: 'insight.greenBelow.body', params: { score: green.score, threshold: GREEN_THRESHOLD, gap: GREEN_THRESHOLD - green.score } },
      why: green.why,
      nextStep: { label: { key: 'insight.next.tryEquipment' }, href: '/simulation?scenario=equipment' },
    });
  } else {
    out.push({
      id: 'green_ok', severity: 'positive',
      title: { key: 'insight.greenOk.title' },
      body: { key: 'insight.greenOk.body', params: { score: green.score, threshold: GREEN_THRESHOLD } },
      why: green.why,
      nextStep: { label: { key: 'insight.next.checkLoans' }, href: '/loans' },
    });
  }

  if (!p.isRegistered) {
    out.push({
      id: 'unregistered', severity: 'info',
      title: { key: 'insight.unregistered.title' },
      body: { key: 'insight.unregistered.body' },
      why: { inputs: [{ labelKey: 'why.input.registrationNumber', value: '', format: 'text' }], rule: { key: 'why.rule.unregistered' } },
      nextStep: { label: { key: 'insight.next.addRegistration' }, href: '/profile#registration' },
    });
  }

  if (b.sales > 0 && b.leftover >= 0 && (p.materialsRate ?? 0) <= 0.8) {
    out.push({
      id: 'positive_leftover', severity: 'positive',
      title: { key: 'insight.positiveLeftover.title' },
      body: { key: 'insight.positiveLeftover.body', params: { leftover: round(b.leftover), sales: round(b.sales) } },
      why: { inputs: [{ labelKey: 'why.input.leftover', value: b.leftover, format: 'money' }], rule: { key: 'why.rule.leftover', params: { sales: b.sales, materials: b.materials, fixed: b.fixedCosts, salaries: b.salaries, loans: b.loanPayments, leftover: b.leftover } } },
      nextStep: { label: { key: 'insight.next.runSimulation' }, href: '/simulation' },
    });
  }

  return out;
}
