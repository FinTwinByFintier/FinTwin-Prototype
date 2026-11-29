import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Calculator, ListChecks, Loader2, Users } from 'lucide-react';
import type { EstimateResult, InputMethod } from '@workspace/core';
import { api } from '@/lib/api';
import { formatMoney, formatPercent } from '@/lib/format';
import { NumberField } from '@/components/common/NumberField';
import { SourceTag } from '@/components/common/SourceTag';
import { WhyButton } from '@/components/common/Why';
import { ChoiceCard, FieldSource, Notice, StepCard, StepFooter, useFooterLabels, useOb } from './shared';

interface Answers { ordersPerWeek: number | null; avgPrice: number | null; costPerOrder: number | null }

/** Live estimate from the API (debounced). The web app never computes it. */
export function useEstimate(a: Answers, enabled: boolean) {
  const [result, setResult] = useState<EstimateResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [nonce, setNonce] = useState(0);
  const seq = useRef(0);
  const complete = a.ordersPerWeek != null && a.avgPrice != null && a.costPerOrder != null;

  useEffect(() => {
    if (!enabled || !complete) { setResult(null); setFailed(false); return; }
    const id = ++seq.current;
    setLoading(true);
    const timer = window.setTimeout(() => {
      api.estimate({ ordersPerWeek: a.ordersPerWeek!, avgPrice: a.avgPrice!, costPerOrder: a.costPerOrder! })
        .then((r) => { if (id === seq.current) { setResult(r); setFailed(false); } })
        .catch(() => { if (id === seq.current) { setResult(null); setFailed(true); } })
        .finally(() => { if (id === seq.current) setLoading(false); });
    }, 300);
    return () => window.clearTimeout(timer);
  }, [a.ordersPerWeek, a.avgPrice, a.costPerOrder, enabled, complete, nonce]);

  return { result, loading, failed, complete, retry: () => setNonce((n) => n + 1) };
}

export function StepSize() {
  const { t } = useTranslation();
  const { profile, saveAndContinue, saving, goBack } = useOb();
  const { continueLabel, backLabel } = useFooterLabels();

  const [employees, setEmployees] = useState<number | null>(profile.employees);
  const [method, setMethod] = useState<InputMethod | null>(profile.inputMethod);
  // Both methods keep their own answers, so switching never loses anything.
  const [knownRevenue, setKnownRevenue] = useState<number | null>(
    profile.fieldSources.annualRevenue?.source === 'estimated' ? null : profile.annualRevenue,
  );
  const [answers, setAnswers] = useState<Answers>({
    ordersPerWeek: profile.estimateAnswers?.ordersPerWeek ?? null,
    avgPrice: profile.estimateAnswers?.avgPrice ?? null,
    costPerOrder: profile.estimateAnswers?.costPerOrder ?? null,
  });
  const [tried, setTried] = useState(false);

  const est = useEstimate(answers, method === 'estimate');
  const costError = est.result?.error === 'cost_not_below_price' ? t('ob.size.costNotBelow') : null;
  const estimateOk = !!est.result?.ok && !est.loading;

  const hasAnswers = answers.ordersPerWeek != null || answers.avgPrice != null || answers.costPerOrder != null;
  const errors = {
    employees: employees == null ? t('ob.size.employeesRequired') : null,
    method: !method ? t('ob.size.methodRequired') : null,
    revenue: method === 'know' && knownRevenue == null ? t('ob.size.revenueRequired') : null,
    estimate: method === 'estimate' && !est.complete ? t('ob.size.estimateMissing') : null,
  };
  const valid = Object.values(errors).every((e) => !e) && (method !== 'estimate' || estimateOk);

  const onContinue = () => {
    setTried(true);
    if (!valid || !method || employees == null) return;
    const estimateAnswers = hasAnswers ? answers : profile.estimateAnswers;
    if (method === 'know') {
      void saveAndContinue({ employees, inputMethod: 'know', annualRevenue: knownRevenue, estimateAnswers });
    } else if (est.result?.ok) {
      void saveAndContinue(
        {
          employees, inputMethod: 'estimate', estimateAnswers: answers,
          annualRevenue: est.result.annualRevenue, monthlyRevenue: est.result.monthlySales, materialsRate: est.result.materialsRate,
        },
        { estimatedFields: ['annualRevenue', 'monthlyRevenue', 'materialsRate'] },
      );
    }
  };

  return (
    <StepCard
      icon={<Users className="w-7 h-7" />}
      title={t('ob.size.title')}
      subtitle={t('ob.size.subtitle')}
      footer={
        <StepFooter
          back={{ label: backLabel, onClick: goBack }}
          primary={{ label: continueLabel, onClick: onContinue, loading: saving, disabled: method === 'estimate' && est.complete && !estimateOk }}
        />
      }
    >
      <NumberField
        label={t('ob.size.employees')}
        value={employees}
        onChange={setEmployees}
        integer
        max={100000}
        required
        help={t('ob.size.employeesHelp')}
        example={t('ob.size.employeesExample')}
        error={tried ? errors.employees : null}
        adornment={<FieldSource profile={profile} field="employees" />}
      />

      <fieldset className="space-y-3">
        <legend className="text-sm font-medium mb-2">{t('ob.size.methodTitle')}</legend>
        <div role="radiogroup" aria-label={t('ob.size.methodTitle')} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <ChoiceCard selected={method === 'know'} onSelect={() => setMethod('know')} icon={<ListChecks className="w-5 h-5" />} title={t('ob.size.know')} body={t('ob.size.knowBody')} />
          <ChoiceCard selected={method === 'estimate'} onSelect={() => setMethod('estimate')} icon={<Calculator className="w-5 h-5" />} title={t('ob.size.estimate')} body={t('ob.size.estimateBody')} />
        </div>
        {tried && errors.method && <p role="alert" className="text-xs text-destructive">{errors.method}</p>}
      </fieldset>

      {method === 'know' && (
        <NumberField
          label={t('ob.size.annualRevenue')}
          value={knownRevenue}
          onChange={setKnownRevenue}
          required
          help={t('ob.size.annualRevenueHelp')}
          example={t('ob.size.annualRevenueExample')}
          suffix={t('ob.jod')}
          error={tried ? errors.revenue : null}
          adornment={profile.fieldSources.annualRevenue?.source !== 'estimated' ? <FieldSource profile={profile} field="annualRevenue" /> : null}
        />
      )}

      {method === 'estimate' && (
        <div className="space-y-4">
          <NumberField
            label={t('ob.size.orders')} value={answers.ordersPerWeek} integer max={1000000}
            onChange={(v) => setAnswers((a) => ({ ...a, ordersPerWeek: v }))}
            help={t('ob.size.ordersHelp')} example={t('ob.size.ordersExample')} required
          />
          <NumberField
            label={t('ob.size.price')} value={answers.avgPrice} suffix={t('ob.jod')}
            onChange={(v) => setAnswers((a) => ({ ...a, avgPrice: v }))}
            help={t('ob.size.priceHelp')} example={t('ob.size.priceExample')} required
          />
          <NumberField
            label={t('ob.size.cost')} value={answers.costPerOrder} suffix={t('ob.jod')}
            onChange={(v) => setAnswers((a) => ({ ...a, costPerOrder: v }))}
            help={t('ob.size.costHelp')} example={t('ob.size.costExample')} required
            error={costError}
          />
          {tried && errors.estimate && <p role="alert" className="text-xs text-destructive">{errors.estimate}</p>}
          <EstimateCard est={est} />
        </div>
      )}
    </StepCard>
  );
}

function EstimateCard({ est }: { est: ReturnType<typeof useEstimate> }) {
  const { t } = useTranslation();
  const r = est.result;
  return (
    <div className="rounded-2xl border border-primary/30 bg-primary/5 p-4" aria-live="polite">
      <div className="flex items-center justify-between gap-2 mb-3">
        <p className="font-semibold flex items-center gap-2">
          {t('ob.size.estimateCardTitle')}
          {est.loading && <Loader2 className="w-3.5 h-3.5 animate-spin text-muted-foreground" aria-label={t('ob.size.estimating')} />}
        </p>
        <div className="flex items-center gap-2">
          <SourceTag source="estimated" />
          {r?.ok && <WhyButton why={r.why} title={t('ob.size.estimateCardTitle')} />}
        </div>
      </div>
      {est.failed ? (
        <Notice tone="error" title={t('ob.size.estimateError')}>
          <button type="button" className="text-primary font-semibold hover:underline" onClick={est.retry}>{t('ui.retry')}</button>
        </Notice>
      ) : !est.complete ? (
        <p className="text-sm text-muted-foreground">{t('ob.size.estimateMissing')}</p>
      ) : r && !r.ok ? (
        <p className="text-sm text-muted-foreground">{r.error === 'cost_not_below_price' ? t('ob.size.costNotBelow') : t('ob.size.estimateInvalid')}</p>
      ) : r ? (
        <dl className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Stat label={t('ob.size.monthlySales')} value={formatMoney(r.monthlySales)} />
          <Stat label={t('ob.size.annualSales')} value={formatMoney(r.annualRevenue)} />
          <Stat label={t('ob.size.materialsRate')} value={formatPercent(r.materialsRate * 100)} />
        </dl>
      ) : (
        <p className="text-sm text-muted-foreground">{t('ob.size.estimating')}</p>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-card border border-border px-3 py-2">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-lg font-bold tabular-nums">{value}</dd>
    </div>
  );
}
