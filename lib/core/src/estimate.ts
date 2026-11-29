import { round, WEEKS_PER_MONTH } from './finance';
import type { Why } from './types';

export interface EstimateInput {
  ordersPerWeek: number;
  avgPrice: number;
  costPerOrder: number;
}

export interface EstimateResult {
  ok: boolean;
  error?: 'cost_not_below_price' | 'invalid_input';
  monthlySales: number;
  annualRevenue: number;
  materialsRate: number;
  monthlyMaterials: number;
  why: Why;
}

/** Sales = orders × price × 4.33. Materials rate = cost ÷ price. Cost must be below price. */
export function estimateSales(input: EstimateInput): EstimateResult {
  const orders = Number(input.ordersPerWeek);
  const price = Number(input.avgPrice);
  const cost = Number(input.costPerOrder);
  const why: Why = {
    inputs: [
      { labelKey: 'why.input.ordersPerWeek', value: orders, format: 'number', source: 'estimated' },
      { labelKey: 'why.input.avgPrice', value: price, format: 'money', source: 'estimated' },
      { labelKey: 'why.input.costPerOrder', value: cost, format: 'money', source: 'estimated' },
    ],
    rule: { key: 'why.rule.estimate', params: { orders, price, weeks: WEEKS_PER_MONTH, cost } },
  };
  const bad = [orders, price, cost].some((v) => !Number.isFinite(v) || v < 0);
  if (bad) return { ok: false, error: 'invalid_input', monthlySales: 0, annualRevenue: 0, materialsRate: 0, monthlyMaterials: 0, why };
  if (price > 0 && cost >= price) {
    return { ok: false, error: 'cost_not_below_price', monthlySales: 0, annualRevenue: 0, materialsRate: 0, monthlyMaterials: 0, why };
  }
  const monthlySales = round(orders * price * WEEKS_PER_MONTH, 3);
  const materialsRate = price > 0 ? round(cost / price, 4) : 0;
  return {
    ok: true,
    monthlySales,
    annualRevenue: round(monthlySales * 12, 3),
    materialsRate,
    monthlyMaterials: round(monthlySales * materialsRate, 3),
    why,
  };
}
