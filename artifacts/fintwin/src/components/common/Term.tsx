import { useTranslation } from 'react-i18next';
import { Info } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

export type TermId = 'credit' | 'green' | 'leftover' | 'runway';

/** One of the four standard terms, with a plain-language tooltip. */
export function Term({ id, className, iconOnly }: { id: TermId; className?: string; iconOnly?: boolean }) {
  const { t } = useTranslation();
  return (
    <span className={cn('inline-flex items-center gap-1', className)}>
      {!iconOnly && <span>{t(`ui.term.${id}.label`)}</span>}
      <Tooltip>
        <TooltipTrigger type="button" className="text-muted-foreground hover:text-foreground rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label={t(`ui.term.${id}.help`)}>
          <Info className="w-3.5 h-3.5" aria-hidden />
        </TooltipTrigger>
        <TooltipContent className="max-w-xs bg-foreground text-background text-xs leading-relaxed">{t(`ui.term.${id}.help`)}</TooltipContent>
      </Tooltip>
    </span>
  );
}
