import { useTranslation } from 'react-i18next';
import { CreditCard, FileText, Landmark, ReceiptText, TrendingDown, TrendingUp } from 'lucide-react';
import type { FieldSource } from '@workspace/core';
import { SourceTag } from '@/components/common/SourceTag';
import type { Transaction } from '@/lib/api';
import { formatDate, formatMoney } from '@/lib/format';
import { cn } from '@/lib/utils';
import { localizeDemoText } from '@/lib/demoText';

const TAG_SOURCES = new Set<string>(['bank_demo', 'jofotara_demo', 'pos_demo', 'document', 'entered', 'estimated', 'registry_demo']);

export function sourceIcon(source: string) {
  if (source === 'jofotara_demo') return ReceiptText;
  if (source === 'pos_demo') return CreditCard;
  if (source === 'document') return FileText;
  return Landmark;
}

/** One transaction: date, description, counterparty, signed amount and source tag. */
export function TransactionRow({ tx }: { tx: Transaction }) {
  const { t } = useTranslation();
  const incoming = tx.direction === 'in';
  const Icon = sourceIcon(tx.source);
  const tagSource = (TAG_SOURCES.has(tx.source) ? tx.source : 'entered') as FieldSource;
  const amount = formatMoney(incoming ? Math.abs(tx.amount) : -Math.abs(tx.amount), { sign: true });

  return (
    <li className="flex items-center gap-3 sm:gap-4 p-3 rounded-2xl hover:bg-muted/40 transition-colors">
      <div
        className={cn(
          'w-9 h-9 rounded-xl flex items-center justify-center shrink-0',
          incoming ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' : 'bg-red-500/10 text-red-600 dark:text-red-400',
        )}
        aria-hidden
      >
        <Icon className="w-4 h-4" />
      </div>
      <div className="flex-grow min-w-0">
        <p className="text-sm font-medium truncate">{localizeDemoText(tx.description || tx.counterparty) || t('txn.noDescription')}</p>
        <p className="text-xs text-muted-foreground truncate">
          {[formatDate(tx.date), tx.description ? localizeDemoText(tx.counterparty) : null].filter(Boolean).join(' · ')}
        </p>
      </div>
      <div className="text-end shrink-0 flex flex-col items-end gap-1">
        <span
          className={cn('text-sm font-semibold flex items-center gap-1 tabular-nums', incoming ? 'text-emerald-600 dark:text-emerald-400' : 'text-foreground')}
         
        >
          {incoming
            ? <TrendingUp className="w-3.5 h-3.5" aria-hidden />
            : <TrendingDown className="w-3.5 h-3.5 text-muted-foreground" aria-hidden />}
          <span className="sr-only">{incoming ? t('txn.moneyIn') : t('txn.moneyOut')}</span>
          {amount}
        </span>
        <SourceTag info={tx.source === 'document' && tx.documentId ? { source: 'document', documentId: tx.documentId } : undefined} source={tagSource} />
      </div>
    </li>
  );
}
