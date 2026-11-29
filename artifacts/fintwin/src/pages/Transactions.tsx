import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link } from 'wouter';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, CreditCard, FileText, Landmark, Layers, ReceiptText } from 'lucide-react';
import { Navbar } from '@/components/layout/Navbar';
import { Footer } from '@/components/layout/Footer';
import { Button } from '@/components/ui/button';
import { DemoBadge } from '@/components/common/DemoBadge';
import { EmptyState, ErrorState, LoadingState } from '@/components/common/QueryState';
import { TransactionRow } from '@/components/dashboard/TransactionRow';
import { api, qk } from '@/lib/api';
import { formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';

const FILTERS = [
  { key: 'all', icon: Layers },
  { key: 'bank_demo', icon: Landmark },
  { key: 'jofotara_demo', icon: ReceiptText },
  { key: 'pos_demo', icon: CreditCard },
  { key: 'document', icon: FileText },
] as const;
type FilterKey = (typeof FILTERS)[number]['key'];

const LIMIT = 500;

export default function Transactions() {
  const { t } = useTranslation();
  const [filter, setFilter] = useState<FilterKey>('all');
  const q = useQuery({
    queryKey: [...qk.transactions(filter), LIMIT],
    queryFn: () => api.transactions(filter, LIMIT),
    placeholderData: keepPreviousData,
  });

  const counts = q.data?.counts ?? {};
  const rows = q.data?.transactions ?? [];
  const total = counts[filter] ?? (filter === 'all' ? rows.length : 0);
  const showingStale = q.isPlaceholderData;

  return (
    <div className="min-h-screen flex flex-col font-sans bg-background">
      <Navbar />
      <main id="main" className="flex-grow container mx-auto px-4 py-6 max-w-3xl">
        <Button variant="ghost" size="sm" className="gap-1.5 text-muted-foreground -ms-2 mb-3" asChild>
          <Link href="/dashboard"><ArrowLeft className="w-4 h-4 rtl-flip" aria-hidden />{t('txn.back')}</Link>
        </Button>
        <div className="mb-5">
          <h1 className="text-2xl font-bold">{t('txn.title')}</h1>
          <p className="text-sm text-muted-foreground mt-0.5">{t('txn.sub')}</p>
        </div>

        <div role="group" aria-label={t('txn.filtersAria')} className="flex flex-wrap gap-2 mb-4">
          {FILTERS.map(({ key, icon: Icon }) => {
            const active = filter === key;
            const count = counts[key] ?? 0;
            return (
              <button
                key={key}
                type="button"
                aria-pressed={active}
                onClick={() => setFilter(key)}
                className={cn(
                  'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  active
                    ? 'bg-primary text-primary-foreground border-primary'
                    : 'bg-card text-muted-foreground border-border hover:text-foreground hover:border-foreground/30',
                )}
              >
                <Icon className="w-3.5 h-3.5" aria-hidden />
                {t(`txn.filter.${key}`)}
                {q.data && <span className={cn('ms-0.5 tabular-nums', active ? 'text-primary-foreground/80' : 'text-muted-foreground')}>{formatNumber(count)}</span>}
              </button>
            );
          })}
        </div>

        <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground mb-4">
          <DemoBadge />{t('txn.demoNote')}
        </p>

        {q.isLoading ? (
          <LoadingState />
        ) : q.isError || !q.data ? (
          <div className="bg-card border rounded-3xl shadow-sm"><ErrorState onRetry={() => q.refetch()} /></div>
        ) : rows.length === 0 ? (
          <div className="bg-card border rounded-3xl shadow-sm">
            <EmptyState
              title={t('txn.emptyTitle')}
              body={filter === 'all' ? t('txn.emptyAll') : t('txn.emptyFilter')}
              action={filter === 'all'
                ? <Button size="sm" variant="outline" asChild><Link href="/onboarding/connect">{t('txn.connect')}</Link></Button>
                : undefined}
            />
          </div>
        ) : (
          <>
            <p className="text-xs text-muted-foreground mb-2" aria-live="polite">
              {t('txn.showing', { shown: formatNumber(rows.length), total: formatNumber(Math.max(total, rows.length)) })}
            </p>
            <ul className={cn('bg-card border rounded-3xl p-2 sm:p-4 shadow-sm space-y-1 transition-opacity', showingStale && 'opacity-60')} aria-busy={showingStale}>
              {rows.map((tx) => <TransactionRow key={tx.id} tx={tx} />)}
            </ul>
          </>
        )}
      </main>
      <Footer />
    </div>
  );
}
