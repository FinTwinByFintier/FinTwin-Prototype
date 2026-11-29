import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'wouter';
import { AlertTriangle, ClipboardCheck, Pencil } from 'lucide-react';
import type { ReviewWarning, Why } from '@workspace/core';
import type { ProfileView } from '@/lib/api';
import { formatDate, formatMoney, formatNumber, formatPercent } from '@/lib/format';
import { SourceTag } from '@/components/common/SourceTag';
import { MsgText } from '@/components/common/Msg';
import { Term } from '@/components/common/Term';
import { WhyButton } from '@/components/common/Why';
import { cn } from '@/lib/utils';
import { StepCard, StepFooter, useLabels, useOb, type StepSlug } from './shared';

interface Row { label: string; value: string | null; field?: string; calculated?: boolean; step?: StepSlug; extra?: ReactNode }

/** A "Why?" for each review warning, built only from the server's monthly numbers. */
function warningWhy(w: ReviewWarning, m: ProfileView['monthly']): Why {
  switch (w.id) {
    case 'materials_high':
      return { inputs: [{ labelKey: 'why.input.sales', value: m.sales, format: 'money' }, { labelKey: 'why.input.materials', value: m.materials, format: 'money' }], rule: { key: 'why.rule.materialsHigh' } };
    case 'zero_sales':
      return { inputs: [{ labelKey: 'why.input.sales', value: m.sales, format: 'money' }], rule: { key: 'ob.review.warnWhy.zeroSales' } };
    default:
      return { inputs: [{ labelKey: 'why.input.sales', value: m.sales, format: 'money' }, { labelKey: 'why.input.leftover', value: m.leftover, format: 'money' }], rule: { key: 'ob.review.warnWhy.leftoverHigh' } };
  }
}

export function StepReview() {
  const { t } = useTranslation();
  const labels = useLabels();
  const [, setLocation] = useLocation();
  const { view, profile: p, save, saving, goBack } = useOb();
  const m = view.monthly;
  const c = view.classification;
  const registered = p.isRegistered === true;
  const money = (n: number | null) => (n == null ? null : formatMoney(n));
  const yesNo = (b: boolean | null) => (b == null ? null : b ? t('common.yes') : t('common.no'));
  const salesStep: StepSlug = p.inputMethod === 'estimate' ? 'size' : 'numbers';

  const business: Row[] = [
    { label: t('ob.business.name'), value: p.businessName, field: 'businessName' },
    { label: t('ob.business.type'), value: labels.businessType(p.businessType) || null, field: 'businessType' },
    { label: t('ob.business.sector'), value: labels.sector(p.sector) || null, field: 'sector' },
    registered
      ? { label: t('ob.business.registrationNumber'), value: p.registrationNumber, field: 'registrationNumber', step: 'registration',
          extra: p.registryVerified ? <span className="text-[10px] font-semibold text-emerald-800 dark:text-emerald-300">{t('ob.review.verified')}</span> : null }
      : { label: t('ob.review.registered'), value: t('common.no'), step: 'registration' },
    { label: t(registered ? 'ob.business.date' : 'ob.business.dateUnregistered'), value: p.registrationDate ? formatDate(p.registrationDate) : null, field: 'registrationDate' },
    { label: t('ob.business.years'), value: p.yearsInOperation == null ? null : t('ob.business.yearsValue', { n: formatNumber(p.yearsInOperation, 1) }), field: 'yearsInOperation' },
    { label: t(registered ? 'ob.business.capital' : 'ob.business.capitalUnregistered'), value: money(p.capitalJod), field: 'capitalJod' },
    { label: t('ob.size.employees'), value: p.employees == null ? null : formatNumber(p.employees), field: 'employees', step: 'size' },
    ...(!registered ? [{ label: t('ob.assessment.licence'), value: yesNo(p.professionalLicence), field: 'professionalLicence', step: 'assessment' as StepSlug }] : []),
  ];

  const sales: Row[] = [
    { label: t('ob.review.method'), value: p.inputMethod ? t(`ob.review.methodValue.${p.inputMethod}`) : null, field: 'inputMethod', step: 'size' },
    { label: t('ob.size.annualRevenue'), value: money(p.annualRevenue), field: 'annualRevenue', step: 'size' },
    { label: t('ob.numbers.sales.label'), value: money(p.monthlyRevenue), field: 'monthlyRevenue' },
    ...(p.inputMethod !== 'estimate' ? [{ label: t('ob.numbers.pattern.label'), value: p.revenuePattern ? t(`ob.numbers.pattern.${p.revenuePattern}`) : null, field: 'revenuePattern' }] : []),
    ...(p.revenuePattern && p.revenuePattern !== 'steady' ? [{ label: t('ob.numbers.low.label'), value: money(p.lowMonthRevenue), field: 'lowMonthRevenue' }] : []),
    { label: t('ob.numbers.materials.label'), value: p.materialsRate == null ? null : formatPercent(p.materialsRate * 100, 1), field: 'materialsRate' },
  ];

  const costs: Row[] = [
    { label: t('ob.review.materialsMonthly'), value: formatMoney(m.materials), calculated: true },
    { label: t('ob.numbers.rent.label'), value: money(p.rent), field: 'rent' },
    { label: t('ob.numbers.utilities.label'), value: money(p.utilities), field: 'utilities' },
    { label: t('ob.numbers.otherFixed.label'), value: money(p.otherFixed), field: 'otherFixed' },
    ...((p.employees ?? 0) > 0 ? [{ label: t('ob.numbers.avgSalary.label'), value: money(p.avgSalary), field: 'avgSalary' }] : []),
    { label: t('ob.review.salariesMonthly'), value: formatMoney(m.salaries), calculated: true },
  ];

  const moneyRows: Row[] = [
    { label: t('ob.numbers.cashAvailable.label'), value: money(p.cashAvailable), field: 'cashAvailable' },
    { label: t('ob.numbers.loanPayments.label'), value: money(p.loanPayments), field: 'loanPayments' },
    { label: t('ob.assessment.otherIncome'), value: money(p.otherIncome), field: 'otherIncome', step: 'assessment' },
    {
      label: t('ob.review.collateral'),
      value: p.collateralAvailable == null ? null : p.collateralAvailable ? (labels.collateral(p.collateralType) || t('common.yes')) : t('common.no'),
      field: 'collateralAvailable', step: 'assessment',
    },
  ];

  const confirm = async () => {
    const v = await save({ status: 'confirmed', onboardingStep: 9 }, { toast: t('ob.review.confirmedToast') });
    if (v) setLocation('/dashboard');
  };

  return (
    <StepCard
      icon={<ClipboardCheck className="w-7 h-7" />}
      title={t('ob.review.title')}
      subtitle={t('ob.review.subtitle')}
      footer={
        <StepFooter
          back={{ label: t('ob.back'), onClick: goBack }}
          primary={{ label: t('ob.review.confirm'), onClick: () => void confirm(), loading: saving }}
        />
      }
    >
      {/* Category + the monthly formula */}
      <div className="rounded-2xl border border-primary/30 bg-primary/5 p-4 space-y-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div>
            <p className="text-xs font-bold tracking-wider uppercase text-muted-foreground">{t('ob.classification.classifiedAs')}</p>
            <p className="text-lg font-extrabold">{c ? t(`classification.${c.category}`) : t('ui.notSet')}</p>
          </div>
          {c && <WhyButton why={c.why} title={t('ob.classification.whyTitle')} />}
        </div>
        <div>
          <p className="text-sm font-semibold flex items-center gap-2 flex-wrap"><Term id="leftover" /><WhyButton why={view.leftoverWhy} title={t('ui.term.leftover.label')} /></p>
          <p className="text-xs text-muted-foreground mt-1">{t('ob.review.formula')}</p>
          <div className="mt-3 flex flex-wrap items-end gap-x-2 gap-y-2 text-sm">
            {([
              ['sales', m.sales], ['materials', m.materials], ['fixedCosts', m.fixedCosts], ['salaries', m.salaries], ['loans', m.loanPayments],
            ] as const).map(([k, v], i) => (
              <span key={k} className="flex items-end gap-2">
                {i > 0 && <span className="pb-0.5 text-muted-foreground" aria-hidden>−</span>}
                <span className="flex flex-col">
                  <span className="text-[11px] text-muted-foreground">{t(`ob.numbers.live.${k}`)}</span>
                  <span className="font-semibold tabular-nums">{formatNumber(v)}</span>
                </span>
              </span>
            ))}
            <span className="flex items-end gap-2">
              <span className="pb-0.5 text-muted-foreground" aria-hidden>=</span>
              <span className="flex flex-col">
                <span className="text-[11px] text-muted-foreground">{t('ui.term.leftover.label')}</span>
                <span className={cn('font-bold text-base tabular-nums', m.leftover < 0 && 'text-destructive')}>{formatMoney(m.leftover)}</span>
              </span>
            </span>
          </div>
        </div>
      </div>

      {view.warnings.length > 0 && (
        <div role="alert" className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4">
          <p className="font-semibold text-sm text-amber-900 dark:text-amber-200 flex items-center gap-2 mb-2">
            <AlertTriangle className="w-4 h-4" aria-hidden />{t('ob.review.warningsTitle')}
          </p>
          <ul className="space-y-2 text-sm">
            {view.warnings.map((w) => (
              <li key={w.id} className="flex items-start justify-between gap-3">
                <MsgText msg={w} />
                <WhyButton why={warningWhy(w, m)} className="shrink-0" />
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <ReviewCard title={t('ob.review.business')} editStep="business" rows={business} />
        <ReviewCard title={t('ob.review.sales')} editStep={salesStep} rows={sales} />
        <ReviewCard title={t('ob.review.costs')} editStep="numbers" rows={costs} />
        <ReviewCard title={t('ob.review.money')} editStep="numbers" rows={moneyRows} />
      </div>
    </StepCard>
  );
}

function ReviewCard({ title, editStep, rows }: { title: string; editStep: StepSlug; rows: Row[] }) {
  const { t } = useTranslation();
  const { profile } = useOb();
  const link = 'inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';
  return (
    <section className="rounded-2xl border border-border p-4" aria-label={title}>
      <div className="flex items-center justify-between gap-2 mb-3">
        <h2 className="font-semibold">{title}</h2>
        <Link href={`/onboarding/${editStep}?return=review`} className={link} aria-label={t('ob.review.editSection', { section: title })}>
          <Pencil className="w-3.5 h-3.5" aria-hidden />{t('ui.edit')}
        </Link>
      </div>
      <dl className="space-y-2 text-sm">
        {rows.map((r) => (
          <div key={r.label} className="flex items-start justify-between gap-3">
            <dt className="text-muted-foreground min-w-0">{r.label}</dt>
            <dd className="text-end min-w-0">
              <span className={cn('font-medium break-words', !r.value && 'text-muted-foreground font-normal')} dir="auto">{r.value ?? t('ui.notSet')}</span>
              <span className="mt-0.5 flex items-center justify-end gap-1.5 flex-wrap">
                {r.calculated
                  ? <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full border border-border bg-muted text-muted-foreground">{t('ob.review.calculated')}</span>
                  : r.value == null ? <SourceTag source="missing" />
                  : r.field && profile.fieldSources[r.field] ? <SourceTag info={profile.fieldSources[r.field]} /> : null}
                {r.extra}
                {r.step && r.step !== editStep && (
                  <Link href={`/onboarding/${r.step}?return=review`} className={link} aria-label={t('ob.review.editField', { field: r.label })}>
                    <Pencil className="w-3 h-3" aria-hidden />
                  </Link>
                )}
              </span>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
