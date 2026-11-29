import { useQuery } from '@tanstack/react-query';
import type { ScenarioId } from '@workspace/core';
import { api, qk, type BillingView } from '@/lib/api';
import type { PaidState } from './ProBadge';

export const useBilling = (enabled = true) => useQuery({ queryKey: qk.billing, queryFn: api.billing, enabled, staleTime: 30_000 });
export const useConfig = () => useQuery({ queryKey: qk.config, queryFn: api.config, staleTime: 5 * 60_000 });

/** Marker for "Export report" / financial statements: free on Micro, included while usage is left, else Pro. */
export function statementsState(b: BillingView | undefined): PaidState {
  if (!b) return { kind: 'none' };
  if (b.statements.mode === 'free') return { kind: 'none' };
  if (b.statements.mode === 'included') return { kind: 'included', left: b.statements.left };
  return { kind: 'paid' };
}

/** Marker for a Pro scenario: an open run is already paid for; included while usage is left, else Pro. */
export function proState(b: BillingView | undefined, s: ScenarioId): PaidState {
  if (!b) return { kind: 'none' };
  if (b.openProRuns.includes(s)) return { kind: 'none' };
  if (b.pro.mode === 'included') return { kind: 'included', left: b.pro.left };
  return { kind: 'paid' };
}
