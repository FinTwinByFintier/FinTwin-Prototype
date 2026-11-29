import { useState } from 'react';
import { Link } from 'wouter';
import { useTranslation } from 'react-i18next';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CreditCard, Crown, Download, FileText, Loader2, Receipt as ReceiptIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { DemoBadge } from '@/components/common/DemoBadge';
import { MsgText } from '@/components/common/Msg';
import { EmptyState, ErrorState, LoadingState } from '@/components/common/QueryState';
import { useBilling } from '@/components/billing/useBilling';
import { useLanguage } from '@/context/LanguageContext';
import { useToast } from '@/hooks/use-toast';
import { api, qk, type BillingView } from '@/lib/api';
import { formatDate, formatMoney, formatMonth } from '@/lib/format';
import { cn } from '@/lib/utils';
import { SectionCard } from './shared';

const ALL = 'all';

function UsageRow({ label, used, included, mode }: { label: string; used: number; included: number | null; mode: 'free' | 'included' | 'paid' | 'subscribe' }) {
  const { t } = useTranslation();
  const pct = included ? Math.min(100, Math.round((used / included) * 100)) : 0;
  const text = mode === 'subscribe' ? t('billingPage.notAvailable')
    : mode === 'free' ? t('billingPage.usedFree', { used })
      : included ? t('billingPage.usedOf', { used: Math.min(used, included), included }) : t('billingPage.usedPayg', { used });
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-3 text-sm">
        <span className="font-medium">{label}</span>
        <span className="text-muted-foreground tabular-nums text-end">{text}</span>
      </div>
      {!!included && (
        <div className="h-1.5 rounded-full bg-muted overflow-hidden" role="progressbar" aria-label={label} aria-valuenow={Math.min(used, included)} aria-valuemin={0} aria-valuemax={included}>
          <div className={cn('h-full rounded-full', pct >= 100 ? 'bg-amber-500' : 'bg-primary')} style={{ width: `${pct}%` }} />
        </div>
      )}
    </div>
  );
}

function PlanCard({ b }: { b: BillingView }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const { toast } = useToast();
  const [confirm, setConfirm] = useState(false);
  const refresh = () => Promise.all([qc.invalidateQueries({ queryKey: qk.billing }), qc.invalidateQueries({ queryKey: qk.me })]);
  const cancel = useMutation({
    mutationFn: api.cancelSubscription,
    onSuccess: async () => { await refresh(); setConfirm(false); toast({ title: t('billingPage.cancelled', { date: formatDate(b.renewalDate) }) }); },
    onError: () => toast({ title: t('ui.errorGeneric'), variant: 'destructive' }),
  });
  const resume = useMutation({
    mutationFn: api.resumeSubscription,
    onSuccess: async () => { await refresh(); toast({ title: t('billingPage.resumed') }); },
    onError: () => toast({ title: t('ui.errorGeneric'), variant: 'destructive' }),
  });
  return (
    <SectionCard title={t('billingPage.plan')} actions={<DemoBadge />}>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-full bg-primary/15 text-primary flex items-center justify-center shrink-0" aria-hidden><Crown className="w-5 h-5" /></div>
          <div className="min-w-0">
            <p className="font-semibold">{t(`billing.plan.${b.plan}`)}</p>
            <p className="text-xs text-muted-foreground">
              {t(`billingPage.status.${b.status}`)}
              {b.renewalDate && <> · {t('billingPage.renewal')}: {formatDate(b.renewalDate)}</>}
            </p>
            {b.nextPlan && b.nextPlan !== b.plan && b.renewalDate && (
              <p className="text-xs text-amber-700 dark:text-amber-300 mt-1">{t('plans.nextPlan', { date: formatDate(b.renewalDate), plan: t(`billing.plan.${b.nextPlan}`) })}</p>
            )}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline"><Link href="/plans">{t('billingPage.changePlan')}</Link></Button>
          {b.status === 'active' && <Button variant="ghost" className="text-destructive hover:text-destructive" onClick={() => setConfirm(true)}>{t('billingPage.cancel')}</Button>}
          {b.status === 'cancelled' && (
            <Button variant="outline" onClick={() => resume.mutate()} disabled={resume.isPending}>
              {resume.isPending && <Loader2 className="w-4 h-4 me-2 animate-spin" aria-hidden />}{t('billingPage.resume')}
            </Button>
          )}
        </div>
      </div>
      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('billingPage.cancelTitle')}</AlertDialogTitle>
            <AlertDialogDescription>{t('billingPage.cancelBody', { date: formatDate(b.renewalDate) })}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('ui.cancel')}</AlertDialogCancel>
            <AlertDialogAction onClick={(e) => { e.preventDefault(); cancel.mutate(); }} disabled={cancel.isPending}>
              {cancel.isPending && <Loader2 className="w-4 h-4 me-2 animate-spin" aria-hidden />}{t('billingPage.cancelConfirm')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </SectionCard>
  );
}

function History() {
  const { t } = useTranslation();
  const { lang } = useLanguage();
  const { toast } = useToast();
  const [month, setMonth] = useState<string>(ALL);
  const [page, setPage] = useState(1);
  const m = month === ALL ? null : month;
  const q = useQuery({ queryKey: qk.billingHistory(m, page), queryFn: () => api.billingHistory(m, page) });
  const pages = q.data ? Math.max(1, Math.ceil(q.data.total / q.data.pageSize)) : 1;
  const months = q.data?.months ?? [];
  const fail = () => toast({ title: t('ui.errorGeneric'), variant: 'destructive' });

  return (
    <SectionCard
      title={t('billingPage.historyTitle')}
      actions={(
        <div className="flex flex-wrap items-center gap-2">
          <Select value={month} onValueChange={(v) => { setMonth(v); setPage(1); }}>
            <SelectTrigger className="h-9 w-44" aria-label={t('billingPage.monthFilter')}><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>{t('billingPage.allMonths')}</SelectItem>
              {months.map((mm) => <SelectItem key={mm} value={mm}>{formatMonth(mm)}</SelectItem>)}
            </SelectContent>
          </Select>
          <Button size="sm" variant="outline" className="h-9 gap-1.5" disabled={!q.data?.total} onClick={() => void api.downloadHistoryCsv(m, lang).catch(fail)}>
            <Download className="w-4 h-4" aria-hidden />{t('billingPage.csv')}
          </Button>
        </div>
      )}
    >
      {q.isLoading ? <LoadingState /> : q.isError || !q.data ? <ErrorState onRetry={() => q.refetch()} /> : q.data.payments.length === 0 ? (
        <EmptyState icon={<ReceiptIcon className="w-5 h-5" aria-hidden />} title={t('billingPage.empty')} />
      ) : (
        <>
          {/* Table on wider screens */}
          <div className="hidden sm:block overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs text-muted-foreground border-b">
                  {(['date', 'service', 'quantity', 'amount', 'status', 'receipt'] as const).map((c) => (
                    <th key={c} scope="col" className={cn('py-2 px-2 font-medium text-start', (c === 'amount' || c === 'quantity') && 'text-end')}>{t(`billingPage.col.${c}`)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {q.data.payments.map((p) => (
                  <tr key={p.paymentId} className="border-b last:border-0">
                    <td className="py-2.5 px-2 whitespace-nowrap">{formatDate(p.date)}</td>
                    <td className="py-2.5 px-2"><MsgText msg={p.service} /></td>
                    <td className="py-2.5 px-2 text-end tabular-nums">{p.quantity}</td>
                    <td className="py-2.5 px-2 text-end tabular-nums whitespace-nowrap">{formatMoney(p.amountJod)}</td>
                    <td className="py-2.5 px-2"><StatusPill status={p.status} /></td>
                    <td className="py-2.5 px-2">
                      {p.status === 'paid' ? (
                        <Button variant="link" size="sm" className="h-auto p-0" onClick={() => void api.downloadReceipt(p.paymentId, p.reference, lang).catch(fail)}>
                          <FileText className="w-3.5 h-3.5 me-1" aria-hidden />{t('billingPage.receipt')}
                        </Button>
                      ) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {/* List on phones */}
          <ul className="sm:hidden space-y-2">
            {q.data.payments.map((p) => (
              <li key={p.paymentId} className="rounded-xl border p-3 space-y-1.5 text-sm">
                <div className="flex justify-between gap-2"><span className="font-medium"><MsgText msg={p.service} /></span><span className="tabular-nums font-semibold whitespace-nowrap">{formatMoney(p.amountJod)}</span></div>
                <div className="flex justify-between items-center gap-2 text-xs text-muted-foreground">
                  <span>{formatDate(p.date)} · {t('billingPage.col.quantity')} {p.quantity}</span>
                  <StatusPill status={p.status} />
                </div>
                {p.status === 'paid' && (
                  <Button variant="link" size="sm" className="h-auto p-0 text-xs" onClick={() => void api.downloadReceipt(p.paymentId, p.reference, lang).catch(fail)}>
                    <FileText className="w-3.5 h-3.5 me-1" aria-hidden />{t('billingPage.receipt')}
                  </Button>
                )}
              </li>
            ))}
          </ul>
          {pages > 1 && (
            <div className="flex items-center justify-between gap-3 mt-4 text-sm">
              <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((x) => x - 1)}>{t('billingPage.prev')}</Button>
              <span className="text-muted-foreground">{t('billingPage.page', { page, pages })}</span>
              <Button size="sm" variant="outline" disabled={page >= pages} onClick={() => setPage((x) => x + 1)}>{t('billingPage.next')}</Button>
            </div>
          )}
        </>
      )}
    </SectionCard>
  );
}

function StatusPill({ status }: { status: string }) {
  const { t } = useTranslation();
  return (
    <span className={cn('inline-flex text-[11px] font-semibold px-2 py-0.5 rounded-full border whitespace-nowrap',
      status === 'paid' ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30' : 'bg-destructive/10 text-destructive border-destructive/30')}>
      {t(`billing.status.${status}`)}
    </span>
  );
}

/** Profile → Billing & usage: plan, this month's usage, saved demo card, payment history. */
export function BillingSection() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const { toast } = useToast();
  const billing = useBilling();
  const removeCard = useMutation({
    mutationFn: api.removeCard,
    onSuccess: async () => { await qc.invalidateQueries({ queryKey: qk.billing }); toast({ title: t('billingPage.cardRemoved') }); },
    onError: () => toast({ title: t('ui.errorGeneric'), variant: 'destructive' }),
  });

  if (billing.isLoading) return <LoadingState />;
  if (billing.isError || !billing.data) return <ErrorState onRetry={() => billing.refetch()} />;
  const b = billing.data;

  return (
    <div className="space-y-5" id="billing">
      <PlanCard b={b} />

      <SectionCard title={t('billingPage.usageTitle')}>
        <div className="space-y-4">
          <UsageRow label={t('billingPage.proSims')} used={b.pro.used} included={b.pro.included} mode={b.pro.mode === 'subscribe' ? 'subscribe' : b.pro.mode} />
          <UsageRow label={t('billingPage.statementSets')} used={b.statements.used} included={b.statements.included} mode={b.statements.mode} />
        </div>
      </SectionCard>

      <SectionCard title={t('billingPage.cardTitle')}>
        {b.savedCard ? (
          <div className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2 text-sm font-medium" dir="auto">
              <CreditCard className="w-4 h-4 text-muted-foreground" aria-hidden />
              <span dir="ltr">{t('billingPage.cardDemo', { last4: b.savedCard.last4 })}</span>
            </span>
            <Button variant="ghost" size="sm" onClick={() => removeCard.mutate()} disabled={removeCard.isPending}>
              {removeCard.isPending && <Loader2 className="w-4 h-4 me-2 animate-spin" aria-hidden />}{t('billingPage.removeCard')}
            </Button>
          </div>
        ) : <p className="text-sm text-muted-foreground">{t('billingPage.noCard')}</p>}
      </SectionCard>

      <History />
    </div>
  );
}
