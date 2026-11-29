import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import type { ScoreResult } from '@workspace/core';
import { Term } from '@/components/common/Term';
import { WhyButton } from '@/components/common/Why';
import { formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';

const clampPct = (n: number) => Math.max(0, Math.min(100, n));

/** Credit readiness / green score card: score, overall Why?, and one bar per component (all from the API). */
export function ScoreCard({ kind, result, icon, delay = 0 }: {
  kind: 'credit' | 'green';
  result: ScoreResult;
  icon: ReactNode;
  delay?: number;
}) {
  const { t } = useTranslation();
  const title = t(`score.${kind}.title`);
  const barColor = kind === 'credit' ? 'bg-primary' : 'bg-emerald-500';

  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay }}
      className="bg-card border rounded-3xl p-5 sm:p-6 shadow-sm"
      aria-label={title}
    >
      <div className="flex items-start justify-between gap-3 mb-4">
        <div className="min-w-0">
          <h2 className="text-xs text-muted-foreground uppercase tracking-wide font-medium mb-1">
            <Term id={kind} />
          </h2>
          <div className="flex items-end gap-1.5">
            <span className="text-4xl font-bold tabular-nums">{formatNumber(result.score)}</span>
            <span className="text-muted-foreground text-base mb-1">{t('dash.outOf100')}</span>
          </div>
          <WhyButton why={result.why} title={title} className="mt-1" />
        </div>
        <div className={cn('w-10 h-10 rounded-full flex items-center justify-center shrink-0', kind === 'credit' ? 'bg-primary/10 text-primary' : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400')} aria-hidden>
          {icon}
        </div>
      </div>

      <div className="mb-5">
        <div className="h-2 w-full bg-muted rounded-full overflow-hidden" role="presentation">
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${clampPct(result.score)}%` }}
            transition={{ duration: 0.9, delay: delay + 0.2, ease: 'easeOut' }}
            className={cn('h-full rounded-full', barColor)}
          />
        </div>
        <div className="flex justify-between text-xs text-muted-foreground mt-1.5" aria-hidden><span>0</span><span>100</span></div>
      </div>

      <h3 className="text-xs font-medium text-muted-foreground mb-2.5">{t(`dash.${kind}.parts`)}</h3>
      <ul className="space-y-2.5">
        {result.components.map((c) => {
          const label = t(`score.${kind}.${c.id}`);
          // Credit components are 0–100 sub-scores; green components are points on the 0–100 score scale.
          const pct = kind === 'credit' ? c.score : c.contribution;
          const value = kind === 'credit'
            ? t('dash.credit.partScore', { score: formatNumber(c.score) })
            : t('dash.green.points', { n: formatNumber(c.contribution) });
          return (
            <li key={c.id} className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="flex items-center gap-1.5 min-w-0">
                  <span className="truncate">{label}</span>
                  <WhyButton why={c.why} title={label} label="" className="shrink-0" />
                </span>
                <span className="flex items-center gap-1.5 shrink-0">
                  {kind === 'credit' && c.weight != null && (
                    <span className="text-muted-foreground">{t('dash.credit.weight', { pct: formatNumber(c.weight * 100) })}</span>
                  )}
                  <span className="font-semibold tabular-nums" dir="ltr">{value}</span>
                </span>
              </div>
              <div className="h-1.5 w-full bg-muted rounded-full overflow-hidden" role="presentation">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${clampPct(pct)}%` }}
                  transition={{ duration: 0.7, delay: delay + 0.35, ease: 'easeOut' }}
                  className={cn('h-full rounded-full', barColor)}
                />
              </div>
            </li>
          );
        })}
      </ul>
    </motion.section>
  );
}
