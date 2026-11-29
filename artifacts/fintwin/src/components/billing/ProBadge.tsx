import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Crown } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Small gold "Pro" marker pinned to the top-end corner of a paid button
 * (overlapping its edge). Wrap the button in <PaidMark>.
 */
export function ProBadge({ className }: { className?: string }) {
  const { t } = useTranslation();
  return (
    <span
      role="img"
      aria-label={t('pay.paidFeature')}
      title={t('pay.paidFeature')}
      className={cn(
        'pointer-events-none absolute -top-2 -end-2 z-10 inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5',
        'bg-primary text-primary-foreground text-[10px] font-bold leading-none shadow-sm ring-2 ring-background',
        className,
      )}
    >
      <Crown className="w-2.5 h-2.5" aria-hidden />
      {t('pay.pro')}
    </span>
  );
}

/** "Included · 3 left" — shown instead of the Pro badge while the plan still covers the action. */
export function IncludedHint({ left, className }: { left: number | null; className?: string }) {
  const { t } = useTranslation();
  return (
    <span
      className={cn(
        'pointer-events-none absolute -top-2 -end-2 z-10 inline-flex items-center rounded-full px-1.5 py-0.5 whitespace-nowrap',
        'bg-card text-muted-foreground border text-[10px] font-semibold leading-none shadow-sm',
        className,
      )}
    >
      {left == null ? t('pay.includedFree') : t('pay.includedLeft', { n: left })}
    </span>
  );
}

export type PaidState = { kind: 'paid' } | { kind: 'included'; left: number | null } | { kind: 'none' };

/** Positions the Pro badge / included hint on the corner of its child button. */
export function PaidMark({ state, children, className }: { state: PaidState; children: ReactNode; className?: string }) {
  return (
    <span className={cn('relative inline-flex', className)}>
      {children}
      {state.kind === 'paid' && <ProBadge />}
      {state.kind === 'included' && <IncludedHint left={state.left} />}
    </span>
  );
}
