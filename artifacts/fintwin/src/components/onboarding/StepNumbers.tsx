import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Wallet } from 'lucide-react';
import type { ProfileData, RevenuePattern } from '@workspace/core';
import type { ProfileView } from '@/lib/api';
import { formatMoney, formatPercent } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { NumberField } from '@/components/common/NumberField';
import { Term } from '@/components/common/Term';
import { WhyButton } from '@/components/common/Why';
import { cn } from '@/lib/utils';
import { FieldSource, Notice, StepCard, StepFooter, useFooterLabels, useOb } from './shared';

/** The cost and money questions shared by 7a and 7b. */
type MoneyKey = 'rent' | 'utilities' | 'otherFixed' | 'avgSalary' | 'cashAvailable' | 'loanPayments';
const MONEY_KEYS: MoneyKey[] = ['rent', 'utilities', 'otherFixed', 'avgSalary', 'cashAvailable', 'loanPayments'];
const PATTERNS: RevenuePattern[] = ['steady', 'seasonal', 'irregular'];

const moneyKeysFor = (p: ProfileData) => MONEY_KEYS.filter((k) => k !== 'avgSalary' || (p.employees ?? 0) > 0);

export function StepNumbers() {
  const { profile } = useOb();
  return profile.inputMethod === 'estimate' ? <EstimateNumbers /> : <KnownNumbers />;
}

function MoneyField({ k, value, onChange, error }: {
  k: MoneyKey; value: number | null; onChange: (v: number | null) => void; error?: string | null;
}) {
  const { t } = useTranslation();
  const { profile } = useOb();
  return (
    <NumberField
        label={t(`ob.numbers.${k}.label`)}
        value={value}
        onChange={onChange}
        help={t(`ob.numbers.${k}.help`)}
        example={t(`ob.numbers.${k}.example`)}
        suffix={t('ob.jod')}
        required
        error={error}
      adornment={<FieldSource profile={profile} field={k} />}
    />
  );
}

/* ── 7a: I know my numbers ─────────────────────────────────────────── */

function KnownNumbers() {
  const { t } = useTranslation();
  const { profile, saveAndContinue, saving, goBack } = useOb();
  const { continueLabel, backLabel } = useFooterLabels();
  const keys = moneyKeysFor(profile);

  const [sales, setSales] = useState<number | null>(profile.monthlyRevenue);
  const [pattern, setPattern] = useState<RevenuePattern | null>(profile.revenuePattern);
  const [low, setLow] = useState<number | null>(profile.lowMonthRevenue);
  const [rate, setRate] = useState<number | null>(profile.materialsRate);
  const [money, setMoney] = useState<Record<MoneyKey, number | null>>(() =>
    Object.fromEntries(MONEY_KEYS.map((k) => [k, profile[k]])) as Record<MoneyKey, number | null>);
  const [tried, setTried] = useState(false);

  const req = t('ob.numbers.required');
  const errors: Record<string, string | null> = {
    sales: sales == null ? req : null,
    pattern: !pattern ? t('ob.numbers.patternRequired') : null,
    low: pattern && pattern !== 'steady' && low != null && sales != null && low > sales ? t('ob.numbers.lowAboveSales') : null,
    rate: rate == null ? req : null,
    ...Object.fromEntries(keys.map((k) => [k, money[k] == null ? req : null])),
  };
  const valid = Object.values(errors).every((e) => !e);
  const err = (k: string) => (tried ? errors[k] : k === 'low' ? errors.low : null);

  const onContinue = () => {
    setTried(true);
    if (!valid) return;
    const patch: Partial<ProfileData> = {
      monthlyRevenue: sales,
      revenuePattern: pattern,
      lowMonthRevenue: pattern === 'steady' ? null : low,
      materialsRate: rate,
    };
    for (const k of keys) patch[k] = money[k];
    void saveAndContinue(patch);
  };

  return (
    <StepCard
      icon={<Wallet className="w-7 h-7" />}
      title={t('ob.numbers.title')}
      subtitle={t('ob.numbers.subtitle')}
      footer={<StepFooter back={{ label: backLabel, onClick: goBack }} primary={{ label: continueLabel, onClick: onContinue, loading: saving }} />}
    >
      <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">{t('ob.numbers.salesSection')}</h2>
      <NumberField
        label={t('ob.numbers.sales.label')} value={sales} onChange={setSales} required suffix={t('ob.jod')}
        help={t('ob.numbers.sales.help')} example={t('ob.numbers.sales.example')} error={err('sales')}
        adornment={<FieldSource profile={profile} field="monthlyRevenue" />}
      />

      <fieldset>
        <legend className="text-sm font-medium mb-2 flex items-center gap-2 flex-wrap">
          <span>{t('ob.numbers.pattern.label')}<span className="text-destructive ms-0.5" aria-hidden>*</span></span>
          <FieldSource profile={profile} field="revenuePattern" />
        </legend>
        <div role="radiogroup" aria-label={t('ob.numbers.pattern.label')} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {PATTERNS.map((p) => (
            <button
              key={p}
              type="button"
              role="radio"
              aria-checked={pattern === p}
              onClick={() => setPattern(p)}
              className={cn(
                'rounded-xl border-2 px-3 py-2.5 text-start text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                pattern === p ? 'border-primary bg-primary/10' : 'border-border hover:border-primary/50',
              )}
            >
              <span className="block font-semibold">{t(`ob.numbers.pattern.${p}`)}</span>
              <span className="block text-xs text-muted-foreground">{t(`ob.numbers.pattern.${p}Help`)}</span>
            </button>
          ))}
        </div>
        {err('pattern') && <p role="alert" className="text-xs text-destructive mt-1">{err('pattern')}</p>}
      </fieldset>

      {pattern && pattern !== 'steady' && (
        <NumberField
          label={t('ob.numbers.low.label')} value={low} onChange={setLow} suffix={t('ob.jod')}
          help={t('ob.numbers.low.help')} example={t('ob.numbers.low.example')} error={err('low')}
          adornment={<FieldSource profile={profile} field="lowMonthRevenue" />}
        />
      )}

      <NumberField
        label={t('ob.numbers.materials.label')}
        value={rate == null ? null : rate * 100}
        onChange={(v) => setRate(v == null ? null : v / 100)}
        max={100} maxDecimals={2} suffix="%" required
        help={t('ob.numbers.materials.help')} example={t('ob.numbers.materials.example')} error={err('rate')}
        adornment={<FieldSource profile={profile} field="materialsRate" />}
      />

      <h2 className="pt-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground">{t('ob.numbers.costsSection')}</h2>
      {keys.filter((k) => k !== 'cashAvailable' && k !== 'loanPayments').map((k) => (
        <MoneyField key={k} k={k} value={money[k]} onChange={(v) => setMoney((m) => ({ ...m, [k]: v }))} error={err(k)} />
      ))}
      <h2 className="pt-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground">{t('ob.numbers.moneySection')}</h2>
      {(['cashAvailable', 'loanPayments'] as const).map((k) => (
        <MoneyField key={k} k={k} value={money[k]} onChange={(v) => setMoney((m) => ({ ...m, [k]: v }))} error={err(k)} />
      ))}
    </StepCard>
  );
}

/* ── 7b: Help me estimate — one question at a time ─────────────────── */

function EstimateNumbers() {
  const { t } = useTranslation();
  const { profile, view, save, saveAndContinue, saving, goBack, goTo } = useOb();
  const { continueLabel, backLabel } = useFooterLabels();
  const keys = moneyKeysFor(profile);
  const firstOpen = keys.findIndex((k) => profile[k] == null);
  const [index, setIndex] = useState(firstOpen === -1 ? 0 : firstOpen);
  const [values, setValues] = useState<Record<MoneyKey, number | null>>(() =>
    Object.fromEntries(MONEY_KEYS.map((k) => [k, profile[k]])) as Record<MoneyKey, number | null>);
  const [tried, setTried] = useState(false);

  const key = keys[index];
  const value = values[key];
  const last = index === keys.length - 1;
  const hasEstimate = profile.monthlyRevenue != null && profile.materialsRate != null;

  const next = async () => {
    setTried(true);
    if (value == null) return;
    if (last) { void saveAndContinue({ [key]: value }); return; }
    const v = await save({ [key]: value });
    if (v) { setTried(false); setIndex((i) => i + 1); }
  };
  const back = () => {
    setTried(false);
    if (index === 0) goBack();
    else setIndex((i) => i - 1);
  };

  return (
    <StepCard
      icon={<Wallet className="w-7 h-7" />}
      title={t('ob.numbers.title')}
      subtitle={t('ob.numbers.subtitleEstimate')}
      footer={
        <StepFooter
          back={{ label: index === 0 ? backLabel : t('ob.back'), onClick: back }}
          primary={{ label: last ? continueLabel : t('ob.next'), onClick: () => void next(), loading: saving, noArrow: false }}
        />
      }
    >
      {!hasEstimate && (
        <Notice tone="warning" role="alert" title={t('ob.numbers.noEstimate')}>
          <Button type="button" variant="outline" size="sm" className="mt-2 rounded-full" onClick={() => goTo('size')}>{t('ob.numbers.changeEstimate')}</Button>
        </Notice>
      )}

      <div className="rounded-2xl border border-border p-4 space-y-3">
        <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>{t('ob.numbers.questionOf', { n: index + 1, total: keys.length })}</span>
          <div className="flex gap-1" aria-hidden>
            {keys.map((k, i) => <span key={k} className={cn('h-1.5 w-5 rounded-full', i <= index ? 'bg-primary' : 'bg-muted')} />)}
          </div>
        </div>
        <MoneyField
          key={key}
          k={key}
          value={value}
          onChange={(v) => setValues((m) => ({ ...m, [key]: v }))}
          error={tried && value == null ? t('ob.numbers.required') : null}
        />
      </div>

      <LiveMonthly onChangeEstimate={() => goTo('size')} profile={profile} monthly={view.monthly} leftoverWhy={view.leftoverWhy} />
    </StepCard>
  );
}

function LiveMonthly({ profile, monthly, leftoverWhy, onChangeEstimate }: {
  profile: ProfileData; monthly: ProfileView['monthly']; leftoverWhy: ProfileView['leftoverWhy']; onChangeEstimate: () => void;
}) {
  const { t } = useTranslation();
  const rows: Array<{ label: string; value: number; tag?: ReactNode; minus?: boolean }> = [
    { label: t('ob.numbers.live.sales'), value: monthly.sales, tag: <FieldSource profile={profile} field="monthlyRevenue" /> },
    { label: t('ob.numbers.live.materials'), value: monthly.materials, tag: <FieldSource profile={profile} field="materialsRate" />, minus: true },
    { label: t('ob.numbers.live.fixedCosts'), value: monthly.fixedCosts, minus: true },
    { label: t('ob.numbers.live.salaries'), value: monthly.salaries, minus: true },
    { label: t('ob.numbers.live.loans'), value: monthly.loanPayments, minus: true },
  ];
  return (
    <div className="rounded-2xl border border-primary/30 bg-primary/5 p-4" aria-live="polite">
      <div className="flex items-center justify-between gap-2 mb-3 flex-wrap">
        <p className="font-semibold">{t('ob.numbers.live.title')}</p>
      </div>
      <dl className="space-y-1.5 text-sm">
        {rows.map((r) => (
          <div key={r.label} className="flex items-center justify-between gap-3">
            <dt className="text-muted-foreground flex items-center gap-2 flex-wrap">{r.minus ? '− ' : ''}{r.label}{r.tag}</dt>
            <dd className="font-medium tabular-nums whitespace-nowrap">{formatMoney(r.value)}</dd>
          </div>
        ))}
        <div className="flex items-center justify-between gap-3 border-t border-border pt-2 mt-2">
          <dt className="font-semibold flex items-center gap-2 flex-wrap">= <Term id="leftover" /> <WhyButton why={leftoverWhy} title={t('ui.term.leftover.label')} /></dt>
          <dd className={cn('font-bold tabular-nums whitespace-nowrap', monthly.leftover < 0 && 'text-destructive')}>{formatMoney(monthly.leftover)}</dd>
        </div>
      </dl>
      <p className="mt-3 text-xs text-muted-foreground">
        {profile.fieldSources.monthlyRevenue?.source === 'estimated' && profile.fieldSources.materialsRate?.source === 'estimated' && profile.materialsRate != null
          ? t('ob.numbers.fromEstimate', { pct: formatPercent(profile.materialsRate * 100) })
          : t('ob.numbers.fromSources')}{' '}
        <button type="button" onClick={onChangeEstimate} className="text-primary font-semibold hover:underline rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          {t('ob.numbers.changeEstimate')}
        </button>
      </p>
    </div>
  );
}
