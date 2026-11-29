import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';

/** Marks anything simulated (registry, open banking, JoFotara, POS, payments, extraction). */
export function DemoBadge({ className, label }: { className?: string; label?: string }) {
  const { t } = useTranslation();
  return (
    <span className={cn('inline-flex items-center text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-full bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30', className)}>
      {label ?? t('ui.demo')}
    </span>
  );
}
