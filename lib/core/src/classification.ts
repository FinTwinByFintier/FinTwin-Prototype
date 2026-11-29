import type { Category, Why } from './types';

/* Jordan MSME classification — the rule from the master spec:
   Medium if ≥ 20 employees or ≥ 1,000,000 JOD annual revenue;
   Small if ≥ 5 employees or ≥ 100,000 JOD; otherwise Micro. */

export const CLASSIFICATION_THRESHOLDS = {
  medium: { employees: 20, revenue: 1_000_000 },
  small: { employees: 5, revenue: 100_000 },
} as const;

export interface ClassificationResult {
  category: Category;
  /** which input decided the category */
  decidingCriterion: 'employees' | 'revenue' | 'both' | 'neither';
  ranges: Record<Category, { employeesKey: string; revenueKey: string }>;
  why: Why;
}

export const CATEGORY_RANGES: ClassificationResult['ranges'] = {
  micro: { employeesKey: 'classification.range.micro.employees', revenueKey: 'classification.range.micro.revenue' },
  small: { employeesKey: 'classification.range.small.employees', revenueKey: 'classification.range.small.revenue' },
  medium: { employeesKey: 'classification.range.medium.employees', revenueKey: 'classification.range.medium.revenue' },
};

export function determineCategory(employees: number, annualRevenue: number): ClassificationResult {
  const e = Math.max(0, employees || 0);
  const r = Math.max(0, annualRevenue || 0);
  const { medium, small } = CLASSIFICATION_THRESHOLDS;

  let category: Category;
  let decidingCriterion: ClassificationResult['decidingCriterion'];

  const level = (t: { employees: number; revenue: number }) => ({ emp: e >= t.employees, rev: r >= t.revenue });
  const m = level(medium);
  const s = level(small);
  if (m.emp || m.rev) {
    category = 'medium';
    decidingCriterion = m.emp && m.rev ? 'both' : m.emp ? 'employees' : 'revenue';
  } else if (s.emp || s.rev) {
    category = 'small';
    decidingCriterion = s.emp && s.rev ? 'both' : s.emp ? 'employees' : 'revenue';
  } else {
    category = 'micro';
    decidingCriterion = 'neither';
  }

  return {
    category,
    decidingCriterion,
    ranges: CATEGORY_RANGES,
    why: {
      inputs: [
        { labelKey: 'why.input.employees', value: e, format: 'number' },
        { labelKey: 'why.input.annualRevenue', value: r, format: 'money' },
      ],
      rule: { key: `why.rule.classification.${category}.${decidingCriterion}`, params: { employees: e, revenue: r } },
    },
  };
}
