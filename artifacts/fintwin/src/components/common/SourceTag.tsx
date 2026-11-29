import { useTranslation } from 'react-i18next';
import type { FieldSourceInfo, FieldSource } from '@workspace/core';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';

const STYLE: Record<FieldSource | 'missing', string> = {
  entered: 'bg-muted text-muted-foreground border-border',
  estimated: 'bg-sky-500/10 text-sky-800 dark:text-sky-300 border-sky-500/30',
  registry_demo: 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 border-emerald-500/30',
  bank_demo: 'bg-violet-500/10 text-violet-800 dark:text-violet-300 border-violet-500/30',
  jofotara_demo: 'bg-violet-500/10 text-violet-800 dark:text-violet-300 border-violet-500/30',
  pos_demo: 'bg-violet-500/10 text-violet-800 dark:text-violet-300 border-violet-500/30',
  document: 'bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-500/30',
  missing: 'bg-red-500/10 text-red-700 dark:text-red-300 border-red-500/30',
};

/** Small tag showing where a value came from. "From document" links to the file. */
export function SourceTag({ info, source, className }: { info?: FieldSourceInfo | null; source?: FieldSource | 'missing'; className?: string }) {
  const { t } = useTranslation();
  const s = (info?.source ?? source ?? 'entered') as FieldSource | 'missing';
  const cls = cn('inline-flex items-center text-[10px] font-semibold px-1.5 py-0.5 rounded-full border whitespace-nowrap', STYLE[s], className);
  const label = t(`ui.source.${s}`);
  if (s === 'document' && info?.documentId) {
    return (
      <a href={api.documentFileUrl(info.documentId)} target="_blank" rel="noreferrer" className={cn(cls, 'underline-offset-2 hover:underline')}>
        {label}
      </a>
    );
  }
  return <span className={cls}>{label}</span>;
}
