import { useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { Link } from 'wouter';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle, ArrowRight, BarChart3, BadgeCheck, Building, CheckCircle2, ChevronDown, ChevronRight, Circle, FileEdit, FileText,
  FlaskConical, Landmark, Leaf, Lightbulb, Loader2, PiggyBank, Receipt, ShoppingBag, Sparkles, Timer, Wallet,
} from 'lucide-react';
import { TOTAL_SOURCES, type Insight } from '@workspace/core';
import { Navbar } from '@/components/layout/Navbar';
import { Footer } from '@/components/layout/Footer';
import { Button } from '@/components/ui/button';
import { Term } from '@/components/common/Term';
import { WhyButton } from '@/components/common/Why';
import { HighlightMsg, MsgText, useMsg } from '@/components/common/Msg';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { PaidMark } from '@/components/billing/ProBadge';
import { useExportReport } from '@/components/billing/PurchaseSheet';
import { DemoBadge } from '@/components/common/DemoBadge';
import { SourceTag } from '@/components/common/SourceTag';
import { EmptyState, ErrorState, LoadingState } from '@/components/common/QueryState';
import { GreenScorePrompt, ScoreCard } from '@/components/dashboard/ScoreCard';
import { CashFlowChart } from '@/components/dashboard/CashFlowChart';
import { TransactionRow } from '@/components/dashboard/TransactionRow';
import { sectorLabel } from '@/components/profile/labels';
import { api, qk, type ExistingLoan, type ProfileView, type ScoresView } from '@/lib/api';
import { formatDate, formatMoney, formatMonth } from '@/lib/format';
import { cn } from '@/lib/utils';
import { localizeDemoText } from '@/lib/demoText';

const cardCls = 'bg-card border rounded-3xl p-5 sm:p-6 shadow-sm';

function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen flex flex-col font-sans bg-background">
      <Navbar />
      <main id="main" className="flex-grow container mx-auto px-4 py-6 sm:py-8">{children}</main>
      <Footer />
    </div>
  );
}

/** Key-figure card: small label, large bold number. `featured` = the most prominent one (cash runway). */
function StatCard({ icon, label, children, why, delay = 0, featured = false }: { icon: ReactNode; label: ReactNode; children: ReactNode; why?: ReactNode; delay?: number; featured?: boolean }) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay }}
      className={cn('border rounded-2xl px-5 py-4 shadow-sm min-w-0', featured ? 'bg-primary/10 border-primary/60 ring-1 ring-primary/40' : 'bg-card')}
    >
      <div className="flex items-start justify-between gap-2 mb-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className={cn('w-8 h-8 rounded-xl flex items-center justify-center shrink-0', featured ? 'bg-primary/20 text-foreground' : 'bg-muted text-muted-foreground')} aria-hidden>{icon}</div>
          <h2 className={cn('text-xs min-w-0', featured ? 'font-semibold text-foreground' : 'text-muted-foreground')}>{label}</h2>
        </div>
        {why}
      </div>
      {children}
    </motion.section>
  );
}

/* ── Header ── */
function Header({ profile, scores }: { profile: ProfileView; scores: ScoresView }) {
  const { t } = useTranslation();
  const report = useExportReport();
  const p = profile.profile;
  const cls = scores.classification;
  return (
    <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-6 gap-4">
      <div className="min-w-0">
        <h1 className="text-2xl font-bold mb-1.5 break-words">{p.businessName || t('dash.yourBusiness')}</h1>
        <div className="flex items-center text-muted-foreground text-sm gap-2 flex-wrap">
          {cls && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 text-foreground border border-primary/30 px-2.5 py-0.5 text-xs font-semibold">
              <Building className="w-3.5 h-3.5" aria-hidden />
              <span className="sr-only">{t('dash.categoryLabel')}: </span>
              {t(`classification.${cls.category}`)}
              <WhyButton why={cls.why} title={t('dash.categoryLabel')} label="" />
            </span>
          )}
          {p.sector && <span>{sectorLabel(t, p.sector)}</span>}
          {p.registryVerified ? (
            <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
              <BadgeCheck className="w-3.5 h-3.5" aria-hidden />{t('dash.status.verified')}<DemoBadge className="ms-1" />
            </span>
          ) : p.isRegistered ? (
            <span className="inline-flex items-center gap-1"><CheckCircle2 className="w-3.5 h-3.5" aria-hidden />{t('dash.status.registered')}</span>
          ) : (
            <Link href="/profile#registration" className="inline-flex items-center gap-1 hover:text-foreground underline-offset-2 hover:underline">
              <Circle className="w-3.5 h-3.5" aria-hidden />{t('dash.status.unregistered')}
            </Link>
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <PaidMark state={report.state}>
          <Button variant="outline" size="sm" onClick={() => void report.exportReport()} disabled={report.busy} aria-label={t('dash.actions.exportAria')}>
            {report.busy ? <Loader2 className="w-4 h-4 me-2 animate-spin" aria-hidden /> : <FileText className="w-4 h-4 me-2" aria-hidden />}{t('dash.actions.export')}
          </Button>
        </PaidMark>
        {report.sheet}
        <Button variant="outline" size="sm" asChild>
          <Link href="/onboarding/review"><FileEdit className="w-4 h-4 me-2" aria-hidden />{t('dash.actions.edit')}</Link>
        </Button>
        <Button variant="outline" size="sm" asChild>
          <Link href="/loans"><Landmark className="w-4 h-4 me-2" aria-hidden />{t('dash.actions.loans')}</Link>
        </Button>
        <Button size="sm" asChild>
          <Link href="/simulation"><FlaskConical className="w-4 h-4 me-2" aria-hidden />{t('dash.actions.simulate')}</Link>
        </Button>
      </div>
    </div>
  );
}

/* ── Key figures: monthly sales, left over, cash runway (most prominent), monthly costs ── */
function KeyFigures({ scores, cashAvailable }: { scores: ScoresView; cashAvailable: number | null }) {
  const { t } = useTranslation();
  const [costsOpen, setCostsOpen] = useState(false);
  const m = scores.monthly;
  const rw = scores.runway;
  const negative = m.leftover < 0;
  let runwayText: string;
  if (rw.covers) runwayText = t('ui.cashCovers');
  else {
    const whole = Math.floor(rw.months ?? 0);
    runwayText = whole < 1 ? t('dash.runway.lessThanOne') : t('dash.runway.months', { n: whole });
  }
  const costRows: Array<[string, number]> = [
    ['why.input.materials', m.materials],
    ['why.input.fixedCosts', m.fixedCosts],
    ['why.input.salaries', m.salaries],
    ['why.input.loanPayments', m.loanPayments],
  ];
  const num = 'font-bold text-3xl leading-tight tabular-nums';

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6 items-start">
      <StatCard icon={<ShoppingBag className="w-4 h-4" />} label={t('dash.sales.title')}>
        <p className={num}>{formatMoney(m.sales)}</p>
        <p className="text-xs mt-1 text-muted-foreground">{t('dash.sales.sub')}</p>
      </StatCard>

      <StatCard icon={<Wallet className="w-4 h-4" />} label={<Term id="leftover" />} why={<WhyButton why={scores.leftoverWhy} title={t('ui.term.leftover.label')} />} delay={0.03}>
        <p className={cn(num, negative ? 'text-red-600 dark:text-red-400' : 'text-foreground')}>{formatMoney(m.leftover, { sign: true })}</p>
        <p className={cn('text-xs mt-1', negative ? 'text-red-600 dark:text-red-400' : 'text-muted-foreground')}>
          {negative ? t('dash.leftover.negative') : t('dash.leftover.fromSales', { sales: formatMoney(m.sales) })}
        </p>
      </StatCard>

      <StatCard featured icon={<Timer className="w-4 h-4" />} label={<Term id="runway" />} why={<WhyButton why={rw.why} title={t('ui.term.runway.label')} />} delay={0.06}>
        <p className={cn('font-extrabold leading-tight', rw.covers ? 'text-2xl text-emerald-700 dark:text-emerald-400' : 'text-4xl text-amber-700 dark:text-amber-400')}>
          {runwayText}
        </p>
        {cashAvailable != null && <p className="text-xs mt-1 text-foreground/70">{t('dash.runway.cash', { cash: formatMoney(cashAvailable) })}</p>}
      </StatCard>

      <StatCard icon={<Receipt className="w-4 h-4" />} label={t('dash.costs.title')} delay={0.09}>
        <p className={num}>{formatMoney(m.totalCosts)}</p>
        <Collapsible open={costsOpen} onOpenChange={setCostsOpen}>
          <CollapsibleTrigger className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-foreground/80 hover:text-foreground rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            {t('dash.costs.details')}<ChevronDown className={cn('w-3.5 h-3.5 transition-transform', costsOpen && 'rotate-180')} aria-hidden />
          </CollapsibleTrigger>
          <CollapsibleContent>
            <dl className="space-y-1.5 text-xs border-t pt-2.5 mt-2.5">
              {costRows.map(([key, v]) => (
                <div key={key} className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">{t(key)}</dt>
                  <dd className="font-medium tabular-nums">{formatMoney(v)}</dd>
                </div>
              ))}
            </dl>
          </CollapsibleContent>
        </Collapsible>
      </StatCard>
    </div>
  );
}

/* ── Recent transactions ── */
function RecentTransactions() {
  const { t } = useTranslation();
  const q = useQuery({ queryKey: [...qk.transactions('all'), 5], queryFn: () => api.transactions('all', 5) });
  const total = q.data?.counts.all ?? 0;
  return (
    <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className={cardCls} aria-labelledby="dash-txns">
      <div className="flex items-start justify-between gap-3 mb-4">
        <div className="min-w-0">
          <h2 id="dash-txns" className="font-semibold">{t('dash.txns.title')}</h2>
          <p className="text-xs text-muted-foreground mt-0.5">{t('dash.txns.sub')}</p>
        </div>
        {total > 0 && (
          <Button variant="ghost" size="sm" className="text-primary text-xs shrink-0" asChild>
            <Link href="/transactions">{t('dash.txns.viewAll')} <ChevronRight className="w-4 h-4 ms-1 rtl-flip" aria-hidden /></Link>
          </Button>
        )}
      </div>
      {q.isLoading ? <LoadingState /> : q.isError || !q.data ? <ErrorState onRetry={() => q.refetch()} /> : q.data.transactions.length === 0 ? (
        <EmptyState
          title={t('dash.txns.emptyTitle')}
          body={t('dash.txns.emptyBody')}
          action={<Button size="sm" variant="outline" asChild><Link href="/onboarding/connect">{t('dash.txns.connect')}</Link></Button>}
        />
      ) : (
        <ul className="space-y-1">
          {q.data.transactions.map((tx) => <TransactionRow key={tx.id} tx={tx} />)}
        </ul>
      )}
    </motion.section>
  );
}

/* ── Existing loans (only when loans exist) ── */
function ExistingLoans() {
  const { t } = useTranslation();
  const q = useQuery({ queryKey: qk.existingLoans, queryFn: api.existingLoans });
  const loans: ExistingLoan[] = q.data?.loans ?? [];
  if (loans.length === 0) return null;
  return (
    <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }} className={cardCls} aria-labelledby="dash-loans">
      <div className="flex items-start gap-3 mb-4">
        <div className="w-9 h-9 bg-muted rounded-xl flex items-center justify-center shrink-0 text-muted-foreground" aria-hidden><PiggyBank className="w-4 h-4" /></div>
        <div className="min-w-0">
          <h2 id="dash-loans" className="font-semibold text-sm">{t('dash.loans.title')}</h2>
          <p className="text-xs text-muted-foreground mt-0.5">{t('dash.loans.sub')}</p>
        </div>
      </div>
      <ul className="space-y-3">
        {loans.map((l) => (
          <li key={l.id} className="rounded-2xl border p-3.5 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <p className="text-sm font-medium break-words min-w-0">{localizeDemoText(l.lender)}</p>
              <SourceTag source={l.source === 'bank_demo' ? 'bank_demo' : 'entered'} className="shrink-0" />
            </div>
            <dl className="grid grid-cols-2 gap-2 text-xs">
              <div>
                <dt className="text-muted-foreground">{t('dash.loans.monthly')}</dt>
                <dd className="font-semibold tabular-nums">{formatMoney(l.monthlyPayment)}</dd>
              </div>
              {l.remainingAmount != null && (
                <div>
                  <dt className="text-muted-foreground">{t('dash.loans.remaining')}</dt>
                  <dd className="font-semibold tabular-nums">{formatMoney(l.remainingAmount)}</dd>
                </div>
              )}
            </dl>
            {l.endDate && <p className="text-[11px] text-muted-foreground">{t('dash.loans.ends', { date: formatDate(l.endDate) })}</p>}
          </li>
        ))}
      </ul>
    </motion.section>
  );
}

/* ── Smart insights ── */
const SEVERITY: Record<Insight['severity'], { icon: typeof AlertTriangle; cls: string }> = {
  warning: { icon: AlertTriangle, cls: 'bg-amber-500/10 text-amber-700 dark:text-amber-400' },
  info: { icon: Lightbulb, cls: 'bg-sky-500/10 text-sky-700 dark:text-sky-400' },
  positive: { icon: Sparkles, cls: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400' },
};

function Insights() {
  const { t } = useTranslation();
  const tm = useMsg();
  const q = useQuery({ queryKey: qk.insights, queryFn: api.insights });
  return (
    <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className={cardCls} aria-labelledby="dash-insights">
      <div className="mb-4">
        <h2 id="dash-insights" className="font-semibold text-sm">{t('dash.insights.title')}</h2>
        <p className="text-xs text-muted-foreground mt-0.5">{t('dash.insights.sub')}</p>
      </div>
      {q.isLoading ? <LoadingState /> : q.isError || !q.data ? <ErrorState onRetry={() => q.refetch()} /> : q.data.insights.length === 0 ? (
        <EmptyState title={t('dash.insights.empty')} />
      ) : (
        <ul className="grid grid-cols-1 md:grid-cols-2 gap-3 items-start">
          {q.data.insights.map((ins) => {
            const s = SEVERITY[ins.severity] ?? SEVERITY.info;
            const Icon = s.icon;
            const title = tm(ins.title);
            return (
              <li key={ins.id} className="rounded-2xl border p-3.5">
                <div className="flex items-start gap-3">
                  <div className={cn('w-8 h-8 rounded-xl flex items-center justify-center shrink-0', s.cls)} aria-hidden><Icon className="w-4 h-4" /></div>
                  <div className="min-w-0 flex-grow space-y-1">
                    <p className="text-[10px] uppercase tracking-wide font-semibold text-muted-foreground">{t(`dash.insights.severity.${ins.severity}`)}</p>
                    <p className="text-sm font-semibold leading-snug"><HighlightMsg msg={ins.title} /></p>
                    <p className="text-sm text-muted-foreground leading-relaxed"><HighlightMsg msg={ins.body} /></p>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <WhyButton why={ins.why} title={title} />
                      <Link href={ins.nextStep.href} className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                        <MsgText msg={ins.nextStep.label} />
                        <ArrowRight className="w-3.5 h-3.5 rtl-flip" aria-hidden />
                      </Link>
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </motion.section>
  );
}

/* ── Data coverage (real connected sources) ── */
function Coverage({ scores }: { scores: ScoresView }) {
  const { t } = useTranslation();
  const d = scores.dataContext;
  const items: Array<{ key: string; on: boolean; detail?: string }> = [
    { key: 'openBanking', on: d.openBankingConnected, detail: d.openBankingConnected && d.bankTransactionMonths > 0 ? t('dash.coverage.bankMonths', { n: d.bankTransactionMonths }) : undefined },
    { key: 'jofotara', on: d.jofotaraConnected },
    { key: 'pos', on: d.posConnected },
    { key: 'documents', on: d.documentsUploaded > 0, detail: d.documentsUploaded > 0 ? t('dash.coverage.docsCount', { n: d.documentsUploaded }) : undefined },
  ];
  const pct = Math.round((scores.connectedSources / TOTAL_SOURCES) * 100);
  return (
    <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className={cardCls} aria-labelledby="dash-coverage">
      <div className="flex items-center justify-between gap-2 mb-1">
        <h2 id="dash-coverage" className="font-semibold text-sm flex items-center gap-2">{t('dash.coverage.title')}<DemoBadge /></h2>
      </div>
      <p className="text-xs text-muted-foreground mb-3">{t('dash.coverage.sub', { n: scores.connectedSources, total: TOTAL_SOURCES })}</p>
      <div className="h-1.5 w-full bg-muted rounded-full overflow-hidden mb-4" role="presentation">
        <div className="h-full bg-primary rounded-full transition-[width]" style={{ width: `${pct}%` }} />
      </div>
      <ul className="space-y-2.5">
        {items.map((it) => (
          <li key={it.key} className="flex items-center gap-2.5 text-xs">
            {it.on
              ? <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden />
              : <Circle className="w-4 h-4 text-muted-foreground shrink-0" aria-hidden />}
            <span className="flex-grow min-w-0">
              <span className="font-medium">{t(`dash.coverage.${it.key}`)}</span>
              {it.detail && <span className="text-muted-foreground"> · {it.detail}</span>}
            </span>
            <span className={cn('shrink-0', it.on ? 'text-emerald-700 dark:text-emerald-400' : 'text-muted-foreground')}>
              {it.on ? t('dash.coverage.connected') : t('dash.coverage.notConnected')}
            </span>
          </li>
        ))}
      </ul>
      {scores.connectedSources < TOTAL_SOURCES && (
        <Button variant="outline" size="sm" className="w-full mt-4" asChild>
          <Link href="/onboarding/connect">{t('dash.coverage.connectMore')}</Link>
        </Button>
      )}
    </motion.section>
  );
}

/* ── Page ── */
export default function Dashboard() {
  const { t } = useTranslation();
  const scoresQ = useQuery({ queryKey: qk.scores, queryFn: api.scores });
  const profileQ = useQuery({ queryKey: qk.profile, queryFn: api.profile });

  if (scoresQ.isLoading || profileQ.isLoading) return <Shell><LoadingState /></Shell>;
  if (scoresQ.isError || profileQ.isError || !scoresQ.data || !profileQ.data) {
    return <Shell><ErrorState onRetry={() => { void scoresQ.refetch(); void profileQ.refetch(); }} /></Shell>;
  }
  const scores = scoresQ.data;
  const profile = profileQ.data;

  if (scores.profileStatus !== 'confirmed' || profile.profile.status !== 'confirmed' || !scores.hasNumbers) {
    return (
      <Shell>
        <div className={cn(cardCls, 'max-w-xl mx-auto mt-6')}>
          <EmptyState
            icon={<BarChart3 className="w-5 h-5" aria-hidden />}
            title={t('dash.empty.title')}
            body={t('dash.empty.body')}
            action={<Button asChild className="mt-2"><Link href="/onboarding">{t('dash.empty.cta')} <ArrowRight className="w-4 h-4 ms-1 rtl-flip" aria-hidden /></Link></Button>}
          />
        </div>
      </Shell>
    );
  }

  return (
    <Shell>
      <Header profile={profile} scores={scores} />
      <KeyFigures scores={scores} cashAvailable={profile.profile.cashAvailable} />

      {/* Cash flow: full width, the clearest emphasis on the page */}
      <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.12 }} className={cn(cardCls, 'mb-6')} aria-labelledby="dash-chart">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 mb-4">
          <div>
            <h2 id="dash-chart" className="text-lg font-bold">{t('dash.chart.title')}</h2>
            <p className="text-sm text-muted-foreground mt-0.5">{t('dash.chart.sub')}</p>
          </div>
          <div className="flex items-center gap-5 text-sm font-medium shrink-0" aria-hidden>
            <span className="flex items-center gap-2"><span className="w-3 h-3 rounded-sm bg-primary inline-block" />{t('dash.chart.income')}</span>
            <span className="flex items-center gap-2"><span className="w-3 h-3 rounded-sm bg-muted-foreground/40 inline-block" />{t('dash.chart.expense')}</span>
          </div>
        </div>
        <CashFlowChart projection={scores.projection} className="h-72 sm:h-80 w-full" />
        <ul className="sr-only">
          {scores.projection.map((p) => (
            <li key={p.month}>{`${formatMonth(p.month)}: ${t('dash.chart.income')} ${formatMoney(p.income)}, ${t('dash.chart.expense')} ${formatMoney(p.expense)}`}</li>
          ))}
        </ul>
      </motion.section>

      {/* Scores: the number first, details on demand */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-6 items-start">
        <ScoreCard kind="credit" result={scores.credit} icon={<BarChart3 className="w-5 h-5" />} delay={0.15} />
        {scores.green ? <ScoreCard kind="green" result={scores.green} icon={<Leaf className="w-5 h-5" />} delay={0.18} /> : <GreenScorePrompt delay={0.18} />}
      </div>

      <div className="mb-6"><Insights /></div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <div className="lg:col-span-2 min-w-0"><RecentTransactions /></div>
        <div className="space-y-6 min-w-0">
          <ExistingLoans />
          <Coverage scores={scores} />
        </div>
      </div>
    </Shell>
  );
}
