import { useState, type ReactNode } from 'react';
import { Link } from 'wouter';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { ArrowRight, ChevronDown, Leaf } from 'lucide-react';
import type { ScoreResult } from '@workspace/core';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Term } from '@/components/common/Term';
import { WhyButton } from '@/components/common/Why';
import { formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';

const clampPct = (n: number) => Math.max(0, Math.min(100, n));

/** "See how it's calculated" open state, remembered for this browser session. */
function useSessionToggle(key: string): [boolean, (v: boolean) => void] {
  const [open, setOpen] = useState(() => {
    try { return window.sessionStorage.getItem(key) === '1'; } catch { return false; }
  });
  const set = (v: boolean) => {
    setOpen(v);
    try { window.sessionStorage.setItem(key, v ? '1' : '0'); } catch { /* storage unavailable */ }
  };
  return [open, set];
}

const cardCls = 'bg-card border rounded-3xl p-5 sm:p-6 shadow-sm';

/** Green score before the green assessment: no number, only the way to get one. */
export function GreenScorePrompt({ delay = 0 }: { delay?: number }) {
  const { t } = useTranslation();
  return (
    <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay }} className={cardCls} aria-labelledby="green-prompt">
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0" aria-hidden><Leaf className="w-5 h-5" /></div>
        <div className="min-w-0 space-y-1">
          <h2 className="text-xs text-muted-foreground uppercase tracking-wide font-medium"><Term id="green" /></h2>
          <p id="green-prompt" className="text-lg font-bold leading-snug">{t('dash.green.findOut')}</p>
          <p className="text-sm text-muted-foreground">{t('dash.green.findOutBody')}</p>
        </div>
      </div>
      <Button asChild className="mt-4 rounded-full gap-1.5">
        <Link href="/green-assessment">{t('dash.green.start')}<ArrowRight className="w-4 h-4 rtl-flip" aria-hidden /></Link>
      </Button>
    </motion.section>
  );
}

/** Credit readiness / green score: the number first; the breakdown on demand (all from the API). */
export function ScoreCard({ kind, result, icon, delay = 0 }: {
  kind: 'credit' | 'green';
  result: ScoreResult;
  icon: ReactNode;
  delay?: number;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useSessionToggle(`fintwin.scoreDetails.${kind}`);
  const title = t(`score.${kind}.title`);
  const barColor = kind === 'credit' ? 'bg-primary' : 'bg-emerald-500';

  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay }}
      className={cardCls}
      aria-label={title}
    >
      <div className="flex items-start justify-between gap-3 mb-3">
        <div className="min-w-0">
          <h2 className="text-xs text-muted-foreground uppercase tracking-wide font-medium mb-1"><Term id={kind} /></h2>
          <div className="flex items-end gap-1.5">
            <span className="text-4xl font-bold tabular-nums">{formatNumber(result.score)}</span>
            <span className="text-muted-foreground text-base mb-1">{t('dash.outOf100')}</span>
          </div>
          <p className="text-xs text-muted-foreground mt-1">{t(`dash.${kind}.short`)}</p>
        </div>
        <div className={cn('w-10 h-10 rounded-full flex items-center justify-center shrink-0', kind === 'credit' ? 'bg-primary/10 text-primary' : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400')} aria-hidden>
          {icon}
        </div>
      </div>

      <div className="h-2 w-full bg-muted rounded-full overflow-hidden" role="progressbar" aria-label={title} aria-valuenow={result.score} aria-valuemin={0} aria-valuemax={100}>
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${clampPct(result.score)}%` }}
          transition={{ duration: 0.9, delay: delay + 0.2, ease: 'easeOut' }}
          className={cn('h-full rounded-full', barColor)}
        />
      </div>

      {kind === 'green' && <p className="text-[11px] text-muted-foreground mt-2.5 leading-relaxed">{t('dash.green.indicative')}</p>}

      <Collapsible open={open} onOpenChange={setOpen} className="mt-3">
        <CollapsibleTrigger className="inline-flex items-center gap-1 text-xs font-semibold text-foreground/80 hover:text-foreground rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          {t('dash.scoreDetails')}
          <ChevronDown className={cn('w-3.5 h-3.5 transition-transform', open && 'rotate-180')} aria-hidden />
        </CollapsibleTrigger>
        <CollapsibleContent className="pt-3">
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <h3 className="text-xs font-medium text-muted-foreground">{t(`dash.${kind}.parts`)}</h3>
            <WhyButton why={result.why} title={title} />
          </div>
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
                    <div className={cn('h-full rounded-full', barColor)} style={{ width: `${clampPct(pct)}%` }} />
                  </div>
                </li>
              );
            })}
          </ul>
        </CollapsibleContent>
      </Collapsible>
    </motion.section>
  );
}
