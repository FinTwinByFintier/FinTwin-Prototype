import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'wouter';
import { CheckCircle2, ChevronDown, Clock, XCircle } from 'lucide-react';
import type { FieldSource, ProfileData } from '@workspace/core';
import { SourceTag } from '@/components/common/SourceTag';
import { DemoBadge } from '@/components/common/DemoBadge';
import { Term } from '@/components/common/Term';
import { WhyButton } from '@/components/common/Why';
import type { Connection, ProfileView, ScoresView } from '@/lib/api';
import { formatDate, formatMoney, formatNumber, formatPercent } from '@/lib/format';
import { cn } from '@/lib/utils';

type Completeness = 'complete' | 'partial' | 'missing';

interface Item {
  label: ReactNode;
  value: ReactNode | null;
  /** profile field whose source to show */
  field?: keyof ProfileData;
  source?: FieldSource | 'missing' | 'calculated';
  extra?: ReactNode;
}

function CompletenessBadge({ status }: { status: Completeness }) {
  const { t } = useTranslation();
  const map = {
    complete: { cls: 'text-emerald-800 bg-emerald-500/15 dark:text-emerald-300', Icon: CheckCircle2 },
    partial: { cls: 'text-amber-800 bg-amber-500/15 dark:text-amber-300', Icon: Clock },
    missing: { cls: 'text-red-700 bg-red-500/10 dark:text-red-300', Icon: XCircle },
  }[status];
  return (
    <span className={cn('text-[10px] font-bold px-2 py-0.5 rounded-full inline-flex items-center gap-1', map.cls)}>
      <map.Icon className="w-3 h-3" aria-hidden />{t(`loanPage.review.completeness.${status}`)}
    </span>
  );
}

function Section({ id, title, items, open, onToggle, footer }: {
  id: string; title: string; items: Item[]; open: boolean; onToggle: () => void; footer?: ReactNode;
}) {
  const { t } = useTranslation();
  const filled = items.filter((i) => i.value != null).length;
  const status: Completeness = filled === items.length ? 'complete' : filled === 0 ? 'missing' : 'partial';
  return (
    <div className="border rounded-2xl overflow-hidden bg-card">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={`review-${id}`}
        className="w-full flex items-center justify-between gap-3 px-5 py-4 hover:bg-muted/30 transition-colors text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className="flex items-center gap-3 flex-wrap">
          <span className="font-medium text-sm">{title}</span>
          <CompletenessBadge status={status} />
        </span>
        <ChevronDown className={cn('w-4 h-4 text-muted-foreground transition-transform shrink-0', open && 'rotate-180')} aria-hidden />
      </button>
      {open && (
        <div id={`review-${id}`} className="border-t px-5 py-4">
          <dl className="space-y-2.5">
            {items.map((item, idx) => (
              <div key={idx} className="flex flex-col sm:flex-row sm:items-start gap-1 sm:gap-4 text-xs">
                <dt className="text-muted-foreground sm:w-48 shrink-0">{item.label}</dt>
                <dd className="font-medium flex-grow flex items-center gap-2 flex-wrap">
                  {item.value ?? <span className="text-muted-foreground italic">{t('loanPage.notAvailable')}</span>}
                  {item.extra}
                </dd>
              </div>
            ))}
          </dl>
          {footer}
        </div>
      )}
    </div>
  );
}

/** Step 2: the profile the bank would see, built from the user's saved data only. */
export function ProfileReview({ profileView, scores, connections }: { profileView: ProfileView; scores: ScoresView; connections: Connection[] }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState<string | null>('identity');
  const p = profileView.profile;
  const m = profileView.monthly;
  const has = p.monthlyRevenue != null;
  const src = (field: keyof ProfileData) => (p[field] == null ? null : <SourceTag info={p.fieldSources[field as string]} />);
  const money = (v: number | null | undefined) => (v == null ? null : formatMoney(v));
  const yesNo = (v: boolean | null) => (v == null ? null : t(v ? 'common.yes' : 'common.no'));
  const toggle = (id: string) => setOpen((o) => (o === id ? null : id));

  const identity: Item[] = [
    { label: t('loanPage.review.businessName'), value: p.businessName, extra: src('businessName') },
    { label: t('loanPage.review.businessType'), value: p.businessType, extra: src('businessType') },
    { label: t('loanPage.review.sector'), value: p.sector, extra: src('sector') },
    {
      label: t('loanPage.review.registrationNumber'),
      value: p.isRegistered && p.registrationNumber ? p.registrationNumber : null,
      extra: p.isRegistered && p.registrationNumber ? <>{src('registrationNumber')}{p.registryVerified && <DemoBadge label={t('loanPage.review.verified')} />}</> : null,
    },
    { label: t('loanPage.review.licence'), value: yesNo(p.professionalLicence), extra: src('professionalLicence') },
    { label: t('loanPage.review.registrationDate'), value: p.registrationDate ? formatDate(p.registrationDate) : null, extra: src('registrationDate') },
    { label: t('loanPage.review.years'), value: p.yearsInOperation == null ? null : t('loanPage.review.yearsValue', { n: formatNumber(p.yearsInOperation, 1) }), extra: src('yearsInOperation') },
    { label: t('loanPage.review.employees'), value: p.employees == null ? null : formatNumber(p.employees), extra: src('employees') },
    {
      label: t('loanPage.review.category'),
      value: profileView.classification ? t(`classification.${profileView.classification.category}`) : null,
      extra: profileView.classification ? <WhyButton why={profileView.classification.why} title={t('loanPage.review.category')} /> : null,
    },
  ];

  const monthly: Item[] = [
    { label: t('why.input.sales'), value: money(p.monthlyRevenue), extra: src('monthlyRevenue') },
    { label: t('why.input.materials'), value: has ? money(m.materials) : null, extra: p.materialsRate != null ? <><span className="text-muted-foreground">({formatPercent(p.materialsRate * 100)})</span>{src('materialsRate')}</> : null },
    { label: t('loanPage.review.rent'), value: money(p.rent), extra: src('rent') },
    { label: t('why.input.utilities'), value: money(p.utilities), extra: src('utilities') },
    { label: t('loanPage.review.otherFixed'), value: money(p.otherFixed), extra: src('otherFixed') },
    { label: t('why.input.salaries'), value: has && p.avgSalary != null ? money(m.salaries) : null, extra: src('avgSalary') },
    { label: <Term id="leftover" />, value: has ? money(m.leftover) : null, extra: has ? <WhyButton why={profileView.leftoverWhy} title={t('ui.term.leftover.label')} /> : null },
  ];

  const repayment: Item[] = [
    { label: t('why.input.loanPayments'), value: money(p.loanPayments), extra: src('loanPayments') },
    { label: t('loanPage.review.existingLoans'), value: formatNumber(scores.existingLoans), extra: <Link href="/my-loans" className="text-primary hover:underline">{t('loanPage.review.seeLoans')}</Link> },
    { label: t('why.input.cashAvailable'), value: money(p.cashAvailable), extra: src('cashAvailable') },
    {
      label: t('why.input.collateral'),
      value: p.collateralAvailable == null ? null : p.collateralAvailable ? (p.collateralType || t('common.yes')) : t('common.no'),
      extra: src('collateralAvailable'),
    },
    { label: <Term id="credit" />, value: scores.hasNumbers ? t('loanPage.points', { n: scores.credit.score }) : null, extra: scores.hasNumbers ? <WhyButton why={scores.credit.why} title={t('ui.term.credit.label')} /> : null },
    scores.green
      ? { label: <Term id="green" />, value: t('loanPage.points', { n: scores.green.score }), extra: <WhyButton why={scores.green.why} title={t('ui.term.green.label')} /> }
      : { label: <Term id="green" />, value: t('loans.value.assessmentMissing'), extra: <Link href="/green-assessment" className="text-primary hover:underline">{t('loans.fix.completeGreenAssessment')}</Link> },
  ];

  const d = scores.dataContext;
  const data: Item[] = [
    ...connections.map((c) => ({
      label: t(`loanPage.review.source.${c.source}`),
      value: (
        <span>
          {c.provider ? `${c.provider} · ` : ''}
          {c.accounts.length > 0 ? `${t('loanPage.review.accounts', { n: c.accounts.length })} · ` : ''}
          {t('loanPage.review.connectedOn', { date: formatDate(c.connectedAt) })}
        </span>
      ),
      extra: <DemoBadge />,
    })),
    { label: t('why.input.bankMonths'), value: t('loanPage.review.monthsValue', { n: d.bankTransactionMonths }) },
    { label: t('why.input.documents'), value: formatNumber(d.documentsUploaded) },
    { label: t('why.input.bankStatement'), value: t(d.bankStatementUploaded ? 'common.yes' : 'common.no') },
    { label: t('why.input.financialStatements'), value: t(d.financialStatementsUploaded ? 'common.yes' : 'common.no') },
  ];
  if (connections.length === 0) data.unshift({ label: t('loanPage.review.connected'), value: null, extra: <Link href="/onboarding/connect" className="text-primary hover:underline">{t('loanPage.review.connectNow')}</Link> });

  return (
    <div className="space-y-3">
      <Section id="identity" title={t('loanPage.review.identity')} items={identity} open={open === 'identity'} onToggle={() => toggle('identity')}
        footer={<p className="text-[11px] text-muted-foreground mt-3"><Link href="/profile" className="text-primary hover:underline">{t('loanPage.review.editProfile')}</Link></p>} />
      <Section id="monthly" title={t('loanPage.review.monthly')} items={monthly} open={open === 'monthly'} onToggle={() => toggle('monthly')} />
      <Section id="repayment" title={t('loanPage.review.repayment')} items={repayment} open={open === 'repayment'} onToggle={() => toggle('repayment')} />
      <Section id="data" title={t('loanPage.review.data')} items={data} open={open === 'data'} onToggle={() => toggle('data')} />
    </div>
  );
}
