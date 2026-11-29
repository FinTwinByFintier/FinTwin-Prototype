import { useTranslation } from 'react-i18next';
import { Link } from 'wouter';
import { Lock } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';

/** Lock icon + popover explaining why something is locked and how to unlock it. */
export function LockedHint({ reason, unlock, action, className, label }: {
  reason: string; unlock: string; action?: { label: string; href?: string; onClick?: () => void }; className?: string; label?: string;
}) {
  const { t } = useTranslation();
  return (
    <Popover>
      <PopoverTrigger
        className={cn('inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-foreground rounded-full border border-border px-2 py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring', className)}
        aria-label={`${t('ui.locked')}: ${reason}`}
      >
        <Lock className="w-3.5 h-3.5" aria-hidden />
        {label ?? t('ui.locked')}
      </PopoverTrigger>
      <PopoverContent className="w-72 text-sm space-y-2">
        <p className="font-semibold flex items-center gap-1.5"><Lock className="w-4 h-4" aria-hidden />{t('ui.whyLocked')}</p>
        <p className="text-muted-foreground">{reason}</p>
        <p className="font-semibold">{t('ui.howToUnlock')}</p>
        <p className="text-muted-foreground">{unlock}</p>
        {action && (action.href
          ? <Link href={action.href} className="inline-block text-primary font-semibold hover:underline">{action.label}</Link>
          : <button type="button" onClick={action.onClick} className="text-primary font-semibold hover:underline">{action.label}</button>)}
      </PopoverContent>
    </Popover>
  );
}
