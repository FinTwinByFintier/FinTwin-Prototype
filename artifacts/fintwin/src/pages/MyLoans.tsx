import type { ReactNode } from 'react';
import { Link } from 'wouter';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, FileText, Landmark, Leaf, Wallet } from 'lucide-react';
import type { FieldSource } from '@workspace/core';
import { Navbar } from '@/components/layout/Navbar';
import { Footer } from '@/components/layout/Footer';
import { Button } from '@/components/ui/button';
import { DemoBadge } from '@/components/common/DemoBadge';
import { SourceTag } from '@/components/common/SourceTag';
import { EmptyState, ErrorState, LoadingState } from '@/components/common/QueryState';
import { api, qk, type ExistingLoan, type LoanApplication } from '@/lib/api';
import { formatDate, formatMoney, formatNumber } from '@/lib/format';
import { localizeDemoText } from '@/lib/demoText';

const KNOWN_SOURCES: Array<FieldSource> = ['entered', 'estimated', 'registry_demo', 'bank_demo', 'jofotara_demo', 'pos_demo', 'document'];
const asSource = (s: string): FieldSource => (KNOWN_SOURCES.includes(s as FieldSource) ? (s as FieldSource) : 'entered');

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-[10px] text-muted-foreground">{label}</dt>
      <dd className="text-sm font-semibold tabular-nums truncate">{children}</dd>
    </div>
  );
}

function ApplicationCard({ app }: { app: LoanApplication }) {
  const { t, i18n } = useTranslation();
  const green = app.productId === 'jkb-green';
  const purposeKey = `loans.purpose.${app.purpose}`;
  return (
    <article className="bg-card border rounded-3xl p-5 shadow-sm" aria-labelledby={`app-${app.id}`}>
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div className="min-w-0 flex items-start gap-3">
          <span className={green ? 'w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0' : 'w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0'} aria-hidden>
            {green ? <Leaf className="w-4 h-4" /> : <Landmark className="w-4 h-4" />}
          </span>
          <div className="min-w-0">
            <h3 id={`app-${app.id}`} className="font-semibold text-sm">
              {app.product ? `${t(app.product.nameKey)} — ${t(app.product.bankKey)}` : app.productId}
            </h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              {t('myLoansPage.reference')}: <span className="font-mono font-semibold text-foreground" dir="ltr">{app.reference}</span>
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-full px-2.5 py-1">
          <DemoBadge />{t('myLoansPage.demoStatus')}
        </span>
      </div>
      <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4">
        <Field label={t('myLoansPage.amount')}>{formatMoney(app.amount)}</Field>
        <Field label={t('myLoansPage.term')}>{t('myLoansPage.monthsValue', { n: formatNumber(app.termMonths) })}{app.graceMonths > 0 ? ` · ${t('myLoansPage.graceValue', { n: formatNumber(app.graceMonths) })}` : ''}</Field>
        <Field label={t('myLoansPage.purpose')}>{i18n.exists(purposeKey) ? t(purposeKey) : app.purpose}</Field>
        <Field label={t('myLoansPage.date')}>{formatDate(app.createdAt)}</Field>
      </dl>
    </article>
  );
}

function ExistingLoanRow({ loan }: { loan: ExistingLoan }) {
  const { t } = useTranslation();
  return (
    <li className="py-3 border-b last:border-0">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <p className="font-medium text-sm flex items-center gap-2 min-w-0"><span className="truncate">{localizeDemoText(loan.lender)}</span><SourceTag source={asSource(loan.source)} /></p>
        <p className="text-sm font-semibold tabular-nums">{t('myLoansPage.perMonth', { amount: formatMoney(loan.monthlyPayment) })}</p>
      </div>
      <dl className="grid grid-cols-2 sm:grid-cols-3 gap-3 mt-2">
        <Field label={t('myLoansPage.original')}>{loan.originalAmount != null ? formatMoney(loan.originalAmount) : t('myLoansPage.notAvailable')}</Field>
        <Field label={t('myLoansPage.remaining')}>{loan.remainingAmount != null ? formatMoney(loan.remainingAmount) : t('myLoansPage.notAvailable')}</Field>
        <Field label={t('myLoansPage.endDate')}>{loan.endDate ? formatDate(loan.endDate) : t('myLoansPage.notAvailable')}</Field>
      </dl>
    </li>
  );
}

export default function MyLoans() {
  const { t } = useTranslation();
  const appsQ = useQuery({ queryKey: qk.loanApplications, queryFn: api.loanApplications });
  const loansQ = useQuery({ queryKey: qk.existingLoans, queryFn: api.existingLoans });

  return (
    <div className="min-h-screen flex flex-col bg-background font-sans">
      <Navbar />
      <main id="main" className="flex-grow container mx-auto px-4 py-8 max-w-4xl space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold">{t('myLoansPage.title')}</h1>
            <p className="text-sm text-muted-foreground mt-1">{t('myLoansPage.subtitle')}</p>
          </div>
          <Button asChild className="gap-2 rounded-full self-start sm:self-auto">
            <Link href="/loans"><Landmark className="w-4 h-4" aria-hidden />{t('myLoansPage.explore')}<ArrowRight className="w-4 h-4 rtl-flip" aria-hidden /></Link>
          </Button>
        </div>

        <section aria-labelledby="ml-apps" className="space-y-3">
          <h2 id="ml-apps" className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground px-1 flex items-center gap-1.5">
            <FileText className="w-3.5 h-3.5" aria-hidden />{t('myLoansPage.applicationsTitle')}
          </h2>
          {appsQ.isLoading ? <LoadingState />
            : appsQ.isError || !appsQ.data ? <ErrorState onRetry={() => appsQ.refetch()} />
              : appsQ.data.applications.length === 0
                ? (
                  <div className="bg-card border rounded-3xl">
                    <EmptyState
                      title={t('myLoansPage.emptyApps.title')}
                      body={t('myLoansPage.emptyApps.body')}
                      action={<Button asChild variant="outline" className="mt-2"><Link href="/loans">{t('myLoansPage.explore')}</Link></Button>}
                    />
                  </div>
                )
                : <div className="space-y-3">{appsQ.data.applications.map((a) => <ApplicationCard key={a.id} app={a} />)}</div>}
        </section>

        <section aria-labelledby="ml-existing" className="space-y-3">
          <h2 id="ml-existing" className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground px-1 flex items-center gap-1.5">
            <Wallet className="w-3.5 h-3.5" aria-hidden />{t('myLoansPage.existingTitle')}
          </h2>
          <div className="bg-card border rounded-3xl px-5 py-2">
            {loansQ.isLoading ? <LoadingState />
              : loansQ.isError || !loansQ.data ? <ErrorState onRetry={() => loansQ.refetch()} />
                : loansQ.data.loans.length === 0
                  ? <EmptyState title={t('myLoansPage.emptyExisting.title')} body={t('myLoansPage.emptyExisting.body')}
                    action={<Button asChild variant="outline" className="mt-2"><Link href="/onboarding/assessment">{t('myLoansPage.emptyExisting.action')}</Link></Button>} />
                  : <ul>{loansQ.data.loans.map((l) => <ExistingLoanRow key={l.id} loan={l} />)}</ul>}
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
