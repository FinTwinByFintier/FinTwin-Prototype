import { useTranslation } from 'react-i18next';
import { HelpCircle } from 'lucide-react';
import { fmtParams, type Why, type WhyInput } from '@workspace/core';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { formatMoney, formatNumber, formatPercent } from '@/lib/format';
import { useMsg } from './Msg';
import { cn } from '@/lib/utils';

function formatValue(i: WhyInput, t: (k: string) => string): string {
  const v = i.value;
  if (v == null || v === '') return '—';
  switch (i.format) {
    case 'money': return formatMoney(Number(v));
    case 'percent': return formatPercent(Number(v));
    case 'months': return `${formatNumber(Number(v), 1)} ${t('ui.unit.months')}`;
    case 'years': return `${formatNumber(Number(v), 1)} ${t('ui.unit.years')}`;
    case 'bool': return v ? t('common.yes') : t('common.no');
    case 'number': return formatNumber(Number(v), 1);
    default: return String(v);
  }
}

/** "Why?" — shows the inputs used and the rule in plain language. */
export function WhyButton({ why, title, className, label }: { why: Why | null | undefined; title?: string; className?: string; label?: string }) {
  const { t } = useTranslation();
  const tm = useMsg();
  if (!why) return null;
  return (
    <Popover>
      <PopoverTrigger
        className={cn('inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring', className)}
        aria-label={title ? `${t('ui.why')} — ${title}` : t('ui.why')}
      >
        <HelpCircle className="w-3.5 h-3.5" aria-hidden />
        {label ?? t('ui.why')}
      </PopoverTrigger>
      <PopoverContent className="w-80 text-sm" align="start">
        {title && <p className="font-semibold mb-2">{title}</p>}
        {why.inputs.length > 0 && (
          <>
            <p className="text-[11px] uppercase tracking-wide text-muted-foreground mb-1">{t('ui.whyInputs')}</p>
            <dl className="space-y-1 mb-3">
              {why.inputs.map((i, idx) => (
                <div key={idx} className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">{t(i.labelKey, fmtParams(i.labelParams, (k) => t(k)))}</dt>
                  <dd className="font-medium tabular-nums text-end">{formatValue(i, t)}</dd>
                </div>
              ))}
            </dl>
          </>
        )}
        <p className="text-[11px] uppercase tracking-wide text-muted-foreground mb-1">{t('ui.whyRule')}</p>
        <p className="leading-relaxed">{tm(why.rule)}</p>
      </PopoverContent>
    </Popover>
  );
}
