import { useTranslation } from 'react-i18next';
import { Link } from 'wouter';
import { AlertCircle, CheckCircle2, Info, Lock, XCircle } from 'lucide-react';
import type { Criterion, EligibilityResult } from '@workspace/core';
import { MsgText, useMsg } from '@/components/common/Msg';
import { WhyButton } from '@/components/common/Why';
import { LockedHint } from '@/components/common/Locked';
import { cn } from '@/lib/utils';

export type Status = EligibilityResult['status'];

export function StatusBadge({ status, className }: { status: Status; className?: string }) {
  const { t } = useTranslation();
  const style = status === 'eligible'
    ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-500/30'
    : status === 'almost'
      ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30'
      : 'bg-red-500/10 text-red-700 dark:text-red-300 border-red-500/30';
  const Icon = status === 'eligible' ? CheckCircle2 : status === 'almost' ? AlertCircle : Lock;
  return (
    <span className={cn('inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full border whitespace-nowrap', style, className)}>
      <Icon className="w-3 h-3" aria-hidden />
      {t(`loanPage.status.${status}`)}
    </span>
  );
}

function VerdictIcon({ c }: { c: Criterion }) {
  const { t } = useTranslation();
  if (c.kind === 'info') return <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" aria-label={t('loanPage.verdict.info')} />;
  if (c.verdict === 'pass') return <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" aria-label={t('loanPage.verdict.pass')} />;
  if (c.verdict === 'marginal') return <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" aria-label={t('loanPage.verdict.marginal')} />;
  return <XCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" aria-label={t('loanPage.verdict.fail')} />;
}

/** One checklist row: label, actual vs. required, Why?, and the fix for unmet items. */
export function CriterionRow({ c, onAnchor }: { c: Criterion; onAnchor: (hash: string) => void }) {
  const { t } = useTranslation();
  const tm = useMsg();
  const unmet = c.kind !== 'info' && c.verdict !== 'pass';
  const isAnchor = c.fix?.href.startsWith('#');
  const fixLabel = c.fix ? tm(c.fix.label) : '';
  const fix = c.fix && unmet ? (
    isAnchor
      ? <button type="button" onClick={() => onAnchor(c.fix!.href)} className="text-xs font-semibold text-primary hover:underline">{fixLabel}</button>
      : <Link href={c.fix.href} className="text-xs font-semibold text-primary hover:underline">{fixLabel}</Link>
  ) : null;

  return (
    <li className="flex items-start gap-2.5 py-2 border-b last:border-0">
      <VerdictIcon c={c} />
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-sm font-medium"><MsgText msg={c.label} /></span>
          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-muted text-muted-foreground">{t(`loanPage.kind.${c.kind}`)}</span>
        </div>
        <p className="text-xs text-muted-foreground">
          {t('loanPage.actual')}: <span className="text-foreground font-medium"><MsgText msg={c.actual} /></span>
          <span className="mx-1.5" aria-hidden>·</span>
          {t('loanPage.required')}: <span className="text-foreground font-medium"><MsgText msg={c.required} /></span>
        </p>
        <div className="flex items-center gap-3 flex-wrap">
          <WhyButton why={c.why} title={tm(c.label)} />
          {unmet && c.kind === 'bank' && (
            <LockedHint
              reason={t('loanPage.lockReason', { label: tm(c.label), actual: tm(c.actual), required: tm(c.required) })}
              unlock={fixLabel || t('loanPage.lockUnlockDefault')}
              action={c.fix ? (isAnchor ? { label: fixLabel, onClick: () => onAnchor(c.fix!.href) } : { label: fixLabel, href: c.fix.href }) : undefined}
            />
          )}
          {fix}
        </div>
      </div>
    </li>
  );
}

export function CriteriaList({ criteria, onAnchor, grouped }: { criteria: Criterion[]; onAnchor: (hash: string) => void; grouped?: boolean }) {
  const { t } = useTranslation();
  if (!grouped) {
    return <ul>{criteria.map((c) => <CriterionRow key={c.id} c={c} onAnchor={onAnchor} />)}</ul>;
  }
  const groups = (['bank', 'readiness', 'info'] as const)
    .map((k) => ({ k, items: criteria.filter((c) => c.kind === k) }))
    .filter((g) => g.items.length);
  return (
    <div className="space-y-4">
      {groups.map((g) => (
        <section key={g.k} aria-label={t(`loanPage.group.${g.k}`)}>
          <h4 className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground mb-1">{t(`loanPage.group.${g.k}`)}</h4>
          <ul>{g.items.map((c) => <CriterionRow key={c.id} c={c} onAnchor={onAnchor} />)}</ul>
        </section>
      ))}
    </div>
  );
}
