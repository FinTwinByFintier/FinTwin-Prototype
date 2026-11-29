import { useCallback, useEffect, useMemo, useRef, useState, type ElementType, type ReactNode } from 'react';
import { Link, useLocation, useSearch } from 'wouter';
import { Trans, useTranslation } from 'react-i18next';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle, ArrowDown, ArrowRight, ArrowUp, Calculator, ChevronDown, Clock, Compass, CreditCard, Crown, History, Home as HomeIcon,
  Landmark, Leaf, Loader2, Minus, Package, Play, Sun, TrendingDown, Users, Snowflake, Sparkles,
} from 'lucide-react';
import { SCENARIOS, isProScenario, type FieldSource, type ScenarioId, type SimInputs, type SimResult, type SimSide } from '@workspace/core';
import { Navbar } from '@/components/layout/Navbar';
import { Footer } from '@/components/layout/Footer';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { MsgText } from '@/components/common/Msg';
import { WhyButton } from '@/components/common/Why';
import { SourceTag } from '@/components/common/SourceTag';
import { Term } from '@/components/common/Term';
import { EmptyState, ErrorState, LoadingState } from '@/components/common/QueryState';
import { SimSlider, SimChoice } from '@/components/simulation/SimSlider';
import { SimChart } from '@/components/simulation/SimChart';
import { PurchaseSheet } from '@/components/billing/PurchaseSheet';
import { PaidMark } from '@/components/billing/ProBadge';
import { proState, useBilling, useConfig } from '@/components/billing/useBilling';
import { GuidedTour, type TourStep } from '@/components/simulation/GuidedTour';
import { useAuth } from '@/context/AuthContext';
import { api, ApiError, qk, type Me, type Receipt, type SimRun } from '@/lib/api';
import { formatDate, formatMoney, formatNumber, formatPercent } from '@/lib/format';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

/* What-if simulation. Every number comes from POST /api/simulate — the
   browser only collects slider values and displays the server result. */

type Result = SimResult & { id: number | null };
type Status = 'loading' | 'ready' | 'error' | 'incomplete';

const SCENARIO_ICONS: Record<ScenarioId, ElementType> = {
  hire: Users,
  revenue_drop: TrendingDown,
  rent_increase: HomeIcon,
  late_payments: Clock,
  new_loan: CreditCard,
  equipment: Package,
  seasonal: Snowflake,
};

type Unit = 'money' | 'percent' | 'months' | 'people' | 'rate';
type Control =
  | { kind: 'slider'; key: keyof SimInputs; min: number; max: number; step: number; unit: Unit; editable?: boolean; maxDecimals?: number }
  | { kind: 'choice'; key: 'lateDays' | 'equipmentType'; options: Array<number | string> };

/* Slider ranges follow normalizeInputs() in @workspace/core (hire count capped at 10 here). */
const CONTROLS: Record<ScenarioId, Control[]> = {
  hire: [
    { kind: 'slider', key: 'hireCount', min: 1, max: 10, step: 1, unit: 'people' },
    { kind: 'slider', key: 'hireSalary', min: 0, max: 10000, step: 10, unit: 'money', editable: true },
  ],
  revenue_drop: [
    { kind: 'slider', key: 'dropPct', min: 0, max: 100, step: 1, unit: 'percent' },
    { kind: 'slider', key: 'durationMonths', min: 1, max: 4, step: 1, unit: 'months' },
  ],
  rent_increase: [
    { kind: 'slider', key: 'rentIncreasePct', min: 0, max: 200, step: 1, unit: 'percent' },
  ],
  late_payments: [
    { kind: 'slider', key: 'latePct', min: 0, max: 100, step: 1, unit: 'percent' },
    { kind: 'choice', key: 'lateDays', options: [30, 60, 90] },
  ],
  new_loan: [
    { kind: 'slider', key: 'loanAmount', min: 0, max: 1_500_000, step: 500, unit: 'money', editable: true },
    { kind: 'slider', key: 'loanTermMonths', min: 1, max: 84, step: 1, unit: 'months' },
    { kind: 'slider', key: 'loanRatePct', min: 0, max: 30, step: 0.25, unit: 'rate', editable: true, maxDecimals: 2 },
  ],
  equipment: [
    { kind: 'slider', key: 'equipmentCost', min: 0, max: 1_000_000, step: 500, unit: 'money', editable: true },
    { kind: 'choice', key: 'equipmentType', options: ['general', 'solar', 'efficiency'] },
  ],
  seasonal: [
    { kind: 'slider', key: 'dropPct', min: 0, max: 100, step: 1, unit: 'percent' },
    { kind: 'slider', key: 'durationMonths', min: 1, max: 4, step: 1, unit: 'months' },
  ],
};

const SOURCE_LABEL_KEYS: Record<string, string> = {
  monthlyRevenue: 'why.input.sales',
  materialsRate: 'why.input.materialsRate',
  rent: 'simPage.input.rent',
  utilities: 'why.input.utilities',
  otherFixed: 'simPage.input.otherFixed',
  avgSalary: 'simPage.input.avgSalary',
  employees: 'why.input.employees',
  loanPayments: 'why.input.loanPayments',
  cashAvailable: 'why.input.cashAvailable',
};

const isFieldSource = (s: string | undefined): s is FieldSource | 'missing' =>
  !!s && s !== 'scenario' && s !== 'calculated';

/* ── Small building blocks ─────────────────────────────────── */

function Card({ children, className, innerRef, ...rest }: { children: ReactNode; className?: string; innerRef?: React.Ref<HTMLDivElement> } & React.HTMLAttributes<HTMLDivElement>) {
  return <div ref={innerRef} className={cn('bg-card border rounded-3xl p-5 shadow-sm', className)} {...rest}>{children}</div>;
}

function SectionTitle({ children, id }: { children: ReactNode; id?: string }) {
  return <h2 id={id} className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground px-1 mb-3">{children}</h2>;
}

function Trend({ before, after, higherBetter }: { before: number; after: number; higherBetter: boolean }) {
  const { t } = useTranslation();
  if (before === after) {
    return <span className="inline-flex items-center gap-0.5 text-[10px] font-medium text-muted-foreground bg-muted px-1.5 py-0.5 rounded-full"><Minus className="w-2.5 h-2.5" aria-hidden />{t('simPage.noChange')}</span>;
  }
  const up = after > before;
  const good = higherBetter ? up : !up;
  const Icon = up ? ArrowUp : ArrowDown;
  return (
    <span className={cn('inline-flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded-full',
      good ? 'text-emerald-700 bg-emerald-500/15 dark:text-emerald-300' : 'text-red-700 bg-red-500/15 dark:text-red-300')}>
      <Icon className="w-2.5 h-2.5" aria-hidden />
      {t(good ? 'simPage.better' : 'simPage.worse')}
    </span>
  );
}

function BeforeAfter({ label, before, after, beforeValue, afterValue, higherBetter, alert }: {
  label: ReactNode; before: string; after: string; beforeValue: number; afterValue: number; higherBetter: boolean; alert?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <div className={cn('rounded-2xl border px-4 py-3', alert ? 'border-red-500/40 bg-red-500/5' : 'bg-background/50')}>
      <div className="text-xs text-muted-foreground mb-2 flex items-center justify-between gap-2 flex-wrap">
        <span className="font-medium">{label}</span>
        <Trend before={beforeValue} after={afterValue} higherBetter={higherBetter} />
      </div>
      <div className="flex items-end justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[10px] uppercase tracking-wide text-muted-foreground">{t('simPage.now')}</p>
          <p className="text-sm font-semibold tabular-nums">{before}</p>
        </div>
        <ArrowRight className="w-4 h-4 text-muted-foreground shrink-0 mb-1 rtl-flip" aria-hidden />
        <div className="min-w-0 text-end">
          <p className="text-[10px] uppercase tracking-wide text-muted-foreground">{t('simPage.inScenario')}</p>
          <p className={cn('text-base font-bold tabular-nums', alert && 'text-red-600 dark:text-red-400')}>{after}</p>
        </div>
      </div>
    </div>
  );
}

function SourceChip({ source }: { source: string | undefined }) {
  const { t } = useTranslation();
  if (isFieldSource(source)) return <SourceTag source={source} />;
  return (
    <span className="inline-flex items-center text-[10px] font-semibold px-1.5 py-0.5 rounded-full border whitespace-nowrap bg-primary/10 text-primary border-primary/30">
      {t(source === 'scenario' ? 'simPage.source.scenario' : 'simPage.source.calculated')}
    </span>
  );
}

/* ── Page ──────────────────────────────────────────────────── */

export default function Simulation() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const qc = useQueryClient();
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  const search = useSearch();
  const billingQ = useBilling();
  const config = useConfig();
  const billing = billingQ.data;
  /** A Pro scenario can run when its "Run" is still open. */
  const isOpen = useCallback((s: ScenarioId) => !isProScenario(s) || !!billing?.openProRuns.includes(s), [billing]);

  const profileQ = useQuery({ queryKey: qk.profile, queryFn: api.profile });
  const runsQ = useQuery({ queryKey: qk.simulations, queryFn: api.simulations });

  const [scenario, setScenario] = useState<ScenarioId>('hire');
  const [inputsBy, setInputsBy] = useState<Partial<Record<ScenarioId, SimInputs>>>({});
  const [result, setResult] = useState<Result | null>(null);
  const [status, setStatus] = useState<Status>('loading');
  const [pending, setPending] = useState(false);
  const [savedFlash, setSavedFlash] = useState(false);
  const [formulaOpen, setFormulaOpen] = useState(false);
  /** Pro scenario shown with its "Run" panel (no open run yet). */
  const [gated, setGated] = useState<ScenarioId | null>(null);
  const [gatedInputs, setGatedInputs] = useState<SimInputs | undefined>(undefined);
  const [purchaseOpen, setPurchaseOpen] = useState(false);
  const [starting, setStarting] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);

  const seq = useRef(0);
  const timer = useRef<number | undefined>(undefined);
  const flashTimer = useRef<number | undefined>(undefined);
  const inputsRef = useRef(inputsBy);
  inputsRef.current = inputsBy;
  const scenarioRef = useRef(scenario);
  scenarioRef.current = scenario;

  /* Tour targets */
  const pickerRef = useRef<HTMLDivElement>(null);
  const slidersRef = useRef<HTMLDivElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  const cardsRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<HTMLDivElement>(null);
  const applyRef = useRef<HTMLAnchorElement>(null);

  const run = useCallback(async (s: ScenarioId, inputs: SimInputs, save: boolean, init = false) => {
    const my = ++seq.current;
    setPending(true);
    try {
      const r = await api.simulate(s, inputs, save);
      if (save) {
        void qc.invalidateQueries({ queryKey: qk.simulations });
        window.clearTimeout(flashTimer.current);
        setSavedFlash(true);
        flashTimer.current = window.setTimeout(() => setSavedFlash(false), 2500);
      }
      if (my !== seq.current) return; // a newer request is on its way
      // First run of a scenario: take the server's defaults (from the user's data).
      if (init) setInputsBy((prev) => ({ ...prev, [s]: r.inputs }));
      setResult(r);
      setStatus('ready');
    } catch (e) {
      if (my !== seq.current) return;
      if (e instanceof ApiError && e.status === 400 && e.code === 'profile_incomplete') setStatus('incomplete');
      else if (e instanceof ApiError && e.status === 402) {
        // The Pro run is no longer open: show its "Run" panel again.
        setGated(s);
        setGatedInputs(inputs);
        void qc.invalidateQueries({ queryKey: qk.billing });
        setStatus((st) => (st === 'loading' ? 'ready' : st));
      } else setStatus('error');
    } finally {
      if (my === seq.current) setPending(false);
    }
  }, [qc]);

  const start = useCallback((s: ScenarioId, inputs?: SimInputs) => {
    window.clearTimeout(timer.current);
    setGated(null);
    setScenario(s);
    const known = inputs ?? inputsRef.current[s];
    if (inputs) setInputsBy((prev) => ({ ...prev, [s]: inputs }));
    void run(s, known ?? {}, false, !known);
  }, [run]);

  const select = useCallback((s: ScenarioId, inputs?: SimInputs) => {
    if (!isOpen(s)) {
      // Pro scenario without an open run: nothing runs (or costs) until "Run" is pressed.
      window.clearTimeout(timer.current);
      setScenario(s);
      setGated(s);
      setGatedInputs(inputs);
      return;
    }
    start(s, inputs);
  }, [isOpen, start]);

  /** "Run" on a Pro scenario: from the plan while included, otherwise the purchase sheet. */
  const runPro = useCallback(async (s: ScenarioId) => {
    setStarting(true);
    try {
      await api.useFeature({ kind: 'simulation', scenario: s });
      await qc.invalidateQueries({ queryKey: qk.billing });
      start(s, gatedInputs);
    } catch (e) {
      if (e instanceof ApiError && (e.status === 402 || e.status === 403)) setPurchaseOpen(true);
      else toast({ title: t('ui.errorGeneric'), variant: 'destructive' });
    } finally {
      setStarting(false);
    }
  }, [qc, start, gatedInputs, toast, t]);

  const onPaid = useCallback((r: Receipt) => {
    const s = gated ?? scenario;
    if (r.kind === 'simulation') {
      void qc.invalidateQueries({ queryKey: qk.billing }).then(() => start(s, gatedInputs));
    } else {
      void runPro(s); // subscribed: the run now comes from the plan
    }
  }, [gated, scenario, qc, start, gatedInputs, runPro]);

  // First load — only once the profile has monthly numbers (otherwise the empty state shows).
  const started = useRef(false);
  const hasNumbers = profileQ.data ? profileQ.data.profile.monthlyRevenue != null : null;
  useEffect(() => {
    if (started.current) return;
    if (hasNumbers === true || profileQ.isError) {
      started.current = true;
      void run('hire', {}, false, true);
    }
  }, [hasNumbers, profileQ.isError, run]);
  useEffect(() => () => { window.clearTimeout(timer.current); window.clearTimeout(flashTimer.current); }, []);

  // Old links (?upgrade=1) now go to the plans.
  useEffect(() => {
    if (new URLSearchParams(search).get('upgrade') === '1') setLocation('/plans', { replace: true });
  }, [search, setLocation]);

  const setValue = (key: keyof SimInputs, v: number | string, commit: boolean) => {
    const s = scenarioRef.current;
    const next = { ...(inputsRef.current[s] ?? {}), [key]: v } as SimInputs;
    inputsRef.current = { ...inputsRef.current, [s]: next };
    setInputsBy(inputsRef.current);
    window.clearTimeout(timer.current);
    if (commit) void run(s, next, true);
    else timer.current = window.setTimeout(() => void run(s, next, false), 150);
  };

  /* Guided tour: first visit only (stored on the user); "Guide me" replays it. */
  const tourShown = useRef(false);
  useEffect(() => {
    if (user && !user.tourCompleted && status === 'ready' && !tourShown.current && !purchaseOpen) {
      tourShown.current = true;
      setTourOpen(true);
    }
  }, [user, status, purchaseOpen]);

  const closeTour = useCallback((completed: boolean) => {
    setTourOpen(false);
    if (user && !user.tourCompleted) {
      api.updateAccount({ tourCompleted: true })
        .then((r) => qc.setQueryData<Me | null>(qk.me, (old) => (old ? { ...old, user: r.user } : old)))
        .catch(() => toast({ title: t('ui.toast.error'), variant: 'destructive' }));
    }
    if (completed) toast({ title: t('simPage.tour.doneToast') });
  }, [user, qc, toast, t]);

  const tourSteps = useMemo<TourStep[]>(() => (
    (['picker', 'sliders', 'result', 'cards', 'chart', 'apply'] as const).map((k) => ({
      target: { picker: pickerRef, sliders: slidersRef, result: resultRef, cards: cardsRef, chart: chartRef, apply: applyRef }[k],
      title: t(`simPage.tour.${k}.title`),
      body: t(`simPage.tour.${k}.body`),
    }))
  ), [t]);

  const restore = (r: SimRun) => select(r.scenario, r.inputs);

  const profile = profileQ.data?.profile;
  const noNumbers = status === 'incomplete' || (profileQ.isSuccess && profile?.monthlyRevenue == null);
  const inputs = inputsBy[scenario] ?? {};
  const shown = result;

  /* Formatting helpers */
  const fmtUnit = (unit: Unit, v: number) => {
    switch (unit) {
      case 'money': return formatMoney(v);
      case 'percent': return formatPercent(v);
      case 'months': return t('simPage.unit.months', { n: formatNumber(v) });
      case 'people': return t('simPage.unit.people', { n: formatNumber(v) });
      case 'rate': return v === 0 ? t('simPage.rateNotSet') : formatPercent(v, 2);
    }
  };
  const runwayText = (side: SimSide) =>
    side.runwayCovers ? t('ui.cashCovers') : side.runwayMonths != null ? t('simPage.unit.months', { n: formatNumber(side.runwayMonths, 1) }) : '—';

  const applyButton = (ref?: React.Ref<HTMLAnchorElement>) => (
    <Button asChild className="gap-2 rounded-full">
      <Link href="/loans" ref={ref}>
        <Landmark className="w-4 h-4" aria-hidden />
        {t('simPage.applyLoan')}
        <ArrowRight className="w-4 h-4 rtl-flip" aria-hidden />
      </Link>
    </Button>
  );

  const helpFor = (key: keyof SimInputs): string | undefined => {
    if (key === 'hireSalary') return profile?.avgSalary != null ? t('simPage.help.hireSalary', { amount: formatMoney(profile.avgSalary) }) : t('simPage.help.hireSalaryNone');
    if (key === 'loanRatePct') return t('simPage.help.loanRate');
    if (key === 'loanTermMonths') return t('simPage.help.loanTerm');
    if (key === 'equipmentCost') return t('simPage.help.equipmentCost');
    if (key === 'rentIncreasePct') return profile?.rent != null ? t('simPage.help.rent', { amount: formatMoney(profile.rent) }) : undefined;
    return undefined;
  };

  /* ── Render ── */
  let body: ReactNode;
  if (noNumbers) {
    body = (
      <Card>
        <EmptyState
          icon={<Calculator className="w-5 h-5" aria-hidden />}
          title={t('simPage.empty.title')}
          body={t('simPage.empty.body')}
          action={<Button asChild className="mt-2"><Link href="/onboarding">{t('simPage.empty.action')}</Link></Button>}
        />
      </Card>
    );
  } else if ((status === 'loading' || profileQ.isLoading) && !result) {
    body = <LoadingState label={t('simPage.loading')} />;
  } else if (status === 'error' && !result) {
    body = <Card><ErrorState onRetry={() => select(scenario)} /></Card>;
  } else {
    body = (
      <div className="space-y-6">
        {/* Scenario picker */}
        <section aria-labelledby="sim-picker">
          <SectionTitle id="sim-picker">{t('simPage.pickerTitle')}</SectionTitle>
          <div ref={pickerRef} className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
            {SCENARIOS.map((s) => {
              const Icon = SCENARIO_ICONS[s];
              const pro = isProScenario(s);
              const active = scenario === s;
              return (
                <PaidMark key={s} state={pro ? proState(billing, s) : { kind: 'none' }} className="flex">
                  <button
                    type="button"
                    onClick={() => select(s)}
                    aria-pressed={active}
                    aria-label={pro ? `${t(`sim.scenario.${s}`)} — ${t('simPage.proScenario')}` : undefined}
                    className={cn(
                      'w-full flex flex-col gap-1.5 px-3 py-2.5 rounded-xl border text-start transition-all text-xs font-medium min-h-[64px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      active ? 'border-primary bg-primary/10 text-primary shadow-sm' : 'bg-card hover:border-primary/40 hover:bg-muted/40',
                    )}
                  >
                    <span className="flex items-center gap-2 w-full">
                      <Icon className="w-4 h-4 shrink-0" aria-hidden />
                      <span className="leading-tight flex-1">{t(`sim.scenario.${s}`)}</span>
                    </span>
                    {pro && <span className="text-[10px] leading-tight text-muted-foreground">{billing?.openProRuns.includes(s) ? t('simPage.proOpen') : t('simPage.proScenario')}</span>}
                  </button>
                </PaidMark>
              );
            })}
          </div>
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          {/* Controls */}
          <div className="lg:col-span-2 space-y-6">
            {gated !== scenario && <section aria-labelledby="sim-controls">
              <SectionTitle id="sim-controls">{t('simPage.controlsTitle', { scenario: t(`sim.scenario.${scenario}`) })}</SectionTitle>
              <Card innerRef={slidersRef} className="space-y-5">
                {CONTROLS[scenario].map((c) => {
                  const label = t(`simPage.control.${scenario}.${c.key}`);
                  if (c.kind === 'choice') {
                    const options = c.options.map((o) => ({
                      value: o,
                      label: c.key === 'lateDays' ? t('simPage.unit.days', { n: o }) : t(`simPage.equipmentType.${o}`),
                    }));
                    return (
                      <SimChoice
                        key={c.key}
                        label={label}
                        value={inputs[c.key] as number | string | undefined}
                        options={options}
                        onSelect={(v) => setValue(c.key, v, true)}
                      />
                    );
                  }
                  const v = Number(inputs[c.key] ?? c.min);
                  return (
                    <SimSlider
                      key={c.key}
                      label={label}
                      value={v}
                      min={c.min}
                      max={c.max}
                      step={c.step}
                      display={fmtUnit(c.unit, v)}
                      minLabel={c.unit === 'rate' ? formatPercent(c.min) : fmtUnit(c.unit, c.min)}
                      maxLabel={fmtUnit(c.unit, c.max)}
                      editable={c.editable}
                      editLabel={t('simPage.exactValue', { label })}
                      suffix={c.unit === 'money' ? t('simPage.unit.currency') : c.unit === 'rate' ? '%' : undefined}
                      maxDecimals={c.maxDecimals ?? 0}
                      help={helpFor(c.key)}
                      onChange={(n) => setValue(c.key, n, false)}
                      onCommit={(n) => setValue(c.key, n, true)}
                    />
                  );
                })}
              </Card>
            </section>}

            {/* Recent runs */}
            <section aria-labelledby="sim-runs">
              <div className="flex items-center justify-between">
                <SectionTitle id="sim-runs"><span className="inline-flex items-center gap-1.5"><History className="w-3.5 h-3.5" aria-hidden />{t('simPage.runs.title')}</span></SectionTitle>
                <span role="status" aria-live="polite" className="text-[11px] text-emerald-700 dark:text-emerald-300 mb-3">{savedFlash ? t('simPage.runs.saved') : ''}</span>
              </div>
              <Card className="p-3">
                {runsQ.isLoading ? <LoadingState className="py-6" />
                  : runsQ.isError ? <ErrorState className="py-6" onRetry={() => runsQ.refetch()} />
                    : !runsQ.data?.simulations.length ? <EmptyState className="py-6" title={t('simPage.runs.emptyTitle')} body={t('simPage.runs.emptyBody')} />
                      : (
                        <ul className="space-y-1.5">
                          {runsQ.data.simulations.map((r) => {
                            const locked = !isOpen(r.scenario);
                            return (
                              <li key={r.id}>
                                <button
                                  type="button"
                                  onClick={() => restore(r)}
                                  className="w-full text-start rounded-xl border px-3 py-2.5 hover:bg-muted/40 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                  aria-label={t('simPage.runs.restoreAria', { scenario: t(`sim.scenario.${r.scenario}`), date: formatDate(r.createdAt) })}
                                >
                                  <span className="flex items-center justify-between gap-2">
                                    <span className="text-xs font-semibold flex items-center gap-1.5">
                                      {locked && <Crown className="w-3 h-3 text-gold" aria-label={t('pay.paidFeature')} />}
                                      {t(`sim.scenario.${r.scenario}`)}
                                    </span>
                                    <span className="text-[10px] text-muted-foreground">{formatDate(r.createdAt)}</span>
                                  </span>
                                  <span className="block text-[11px] text-muted-foreground mt-0.5" dir="auto">
                                    {t('simPage.runs.summary', { before: formatMoney(r.result.before.leftover), after: formatMoney(r.result.after.leftover) })}
                                  </span>
                                </button>
                              </li>
                            );
                          })}
                        </ul>
                      )}
              </Card>
            </section>
          </div>

          {/* Results */}
          <div className={cn('lg:col-span-3 space-y-5 transition-opacity duration-200', pending && 'opacity-70')} aria-busy={pending}>
            {status === 'error' && (
              <div role="alert" className="rounded-2xl border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm flex items-center justify-between gap-3">
                <span className="flex items-center gap-2"><AlertTriangle className="w-4 h-4 text-destructive shrink-0" aria-hidden />{t('simPage.runError')}</span>
                <Button size="sm" variant="outline" onClick={() => select(scenario)}>{t('ui.retry')}</Button>
              </div>
            )}
            {gated === scenario && (
              <Card className="space-y-4" aria-labelledby="sim-gate-title">
                <div className="flex items-start gap-3">
                  <span className="w-10 h-10 rounded-xl bg-primary/15 flex items-center justify-center shrink-0" aria-hidden><Crown className="w-5 h-5 text-gold" /></span>
                  <div className="min-w-0 space-y-1">
                    <h3 id="sim-gate-title" className="font-semibold">{t('simPage.gate.title', { scenario: t(`sim.scenario.${scenario}`) })}</h3>
                    <p className="text-sm text-muted-foreground">
                      {billing?.pro.mode === 'included'
                        ? t('simPage.gate.included', { left: billing.pro.left, minutes: config.data?.proSimulationWindowMinutes ?? 60 })
                        : billing?.pro.mode === 'subscribe' ? t('simPage.gate.subscribe')
                          : t('simPage.gate.paid', { price: formatMoney(billing?.pro.priceJod ?? 0), minutes: config.data?.proSimulationWindowMinutes ?? 60 })}
                    </p>
                  </div>
                </div>
                <PaidMark state={proState(billing, scenario)}>
                  <Button className="gap-2 rounded-full" onClick={() => void runPro(scenario)} disabled={starting || !billing}>
                    {starting ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden /> : <Play className="w-4 h-4" aria-hidden />}{t('simPage.gate.run')}
                  </Button>
                </PaidMark>
              </Card>
            )}
            {shown && gated !== scenario && (
              <>
                <div ref={resultRef} className="bg-primary/5 border border-primary/20 rounded-3xl p-4 flex items-start gap-3" aria-live="polite">
                  <span className="w-8 h-8 rounded-xl bg-primary/15 flex items-center justify-center shrink-0 mt-0.5" aria-hidden>
                    {pending ? <Loader2 className="w-4 h-4 text-primary animate-spin" /> : <Sparkles className="w-4 h-4 text-primary" />}
                  </span>
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-widest text-primary mb-1">{t('simPage.resultTitle')}</p>
                    <p className="text-sm font-medium text-foreground leading-relaxed"><MsgText msg={shown.resultLine} /></p>
                  </div>
                </div>

                <Card innerRef={cardsRef}>
                  <h3 className="font-semibold text-sm mb-3">{t('simPage.beforeAfter')}</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <BeforeAfter label={<Term id="leftover" />} before={formatMoney(shown.before.leftover)} after={formatMoney(shown.after.leftover)}
                      beforeValue={shown.before.leftover} afterValue={shown.after.leftover} higherBetter alert={shown.after.leftover < 0} />
                    <BeforeAfter label={t('simPage.monthlyCosts')} before={formatMoney(shown.before.monthlyCosts)} after={formatMoney(shown.after.monthlyCosts)}
                      beforeValue={shown.before.monthlyCosts} afterValue={shown.after.monthlyCosts} higherBetter={false} />
                    <BeforeAfter label={<Term id="credit" />} before={t('simPage.points', { n: shown.before.creditScore })} after={t('simPage.points', { n: shown.after.creditScore })}
                      beforeValue={shown.before.creditScore} afterValue={shown.after.creditScore} higherBetter />
                    {shown.before.greenScore != null && shown.after.greenScore != null && (
                      <BeforeAfter label={<Term id="green" />} before={t('simPage.points', { n: shown.before.greenScore })} after={t('simPage.points', { n: shown.after.greenScore })}
                        beforeValue={shown.before.greenScore} afterValue={shown.after.greenScore} higherBetter />
                    )}
                    <BeforeAfter
                      label={<Term id="runway" />}
                      before={runwayText(shown.before)}
                      after={runwayText(shown.after)}
                      beforeValue={shown.before.runwayCovers ? Number.POSITIVE_INFINITY : shown.before.runwayMonths ?? 0}
                      afterValue={shown.after.runwayCovers ? Number.POSITIVE_INFINITY : shown.after.runwayMonths ?? 0}
                      higherBetter
                      alert={!shown.after.runwayCovers}
                    />
                    {shown.scenario === 'new_loan' && (
                      <div className="rounded-2xl border px-4 py-3 bg-background/50">
                        <p className="text-xs text-muted-foreground font-medium mb-2">{t('simPage.newLoanPayment')}</p>
                        <p className="text-base font-bold tabular-nums">{formatMoney(shown.newLoanMonthlyPayment)}</p>
                        {!(Number(shown.inputs.loanRatePct) > 0) && <p className="text-[11px] text-amber-700 dark:text-amber-300 mt-1">{t('simPage.help.loanRate')}</p>}
                      </div>
                    )}
                  </div>
                </Card>

                <Card innerRef={chartRef}>
                  <div className="mb-3">
                    <h3 className="font-semibold text-sm">{t('simPage.chart.title')}</h3>
                    <p className="text-xs text-muted-foreground mt-0.5">{t('simPage.chart.subtitle')}</p>
                  </div>
                  <SimChart projection={shown.projection} scenario={shown.scenario} />
                </Card>

                {shown.insights.length > 0 && (
                  <Card>
                    <h3 className="font-semibold text-sm mb-3">{t('simPage.insightsTitle')}</h3>
                    <ul className="space-y-3">
                      {shown.insights.map((ins) => {
                        const Icon = ins.id === 'negative_cash_flow' || ins.id === 'temporary_dip' ? AlertTriangle : ins.id === 'score_change' ? Compass : ins.id === 'green_unlocked' ? Leaf : Sun;
                        return (
                          <li key={ins.id} className="flex items-start gap-3">
                            <span className={cn('w-8 h-8 rounded-xl flex items-center justify-center shrink-0',
                              ins.id === 'negative_cash_flow' ? 'bg-red-500/10 text-red-600 dark:text-red-400' : ins.id === 'temporary_dip' ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300' : ins.id === 'green_unlocked' || ins.id === 'solar_payback' ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' : 'bg-primary/10 text-primary')} aria-hidden>
                              <Icon className="w-4 h-4" />
                            </span>
                            <div className="min-w-0 flex-1 space-y-1">
                              <p className="text-sm leading-relaxed"><MsgText msg={ins} /></p>
                              <div className="flex items-center gap-3 flex-wrap">
                                <WhyButton why={ins.why} title={t(`simPage.insight.${ins.id}`)} />
                                {(ins.id === 'green_unlocked' || ins.id === 'score_change') && (
                                  <Link href="/loans" className="text-xs font-medium text-primary hover:underline">{t(`simPage.option.${ins.id}`)}</Link>
                                )}
                              </div>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </Card>
                )}

                {/* How this was calculated */}
                <Card className="p-0 overflow-hidden">
                  <Collapsible open={formulaOpen} onOpenChange={setFormulaOpen}>
                    <CollapsibleTrigger className="w-full flex items-center justify-between gap-3 px-5 py-4 text-start hover:bg-muted/30 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                      <span className="font-semibold text-sm flex items-center gap-2"><Calculator className="w-4 h-4 text-muted-foreground" aria-hidden />{t('simPage.formula.title')}</span>
                      <ChevronDown className={cn('w-4 h-4 text-muted-foreground transition-transform', formulaOpen && 'rotate-180')} aria-hidden />
                    </CollapsibleTrigger>
                    <CollapsibleContent className="border-t px-5 py-4 space-y-4">
                      <dl className="space-y-2">
                        {shown.formula.lines.map((l, i) => (
                          <div key={`${l.labelKey}-${i}`} className="flex items-center justify-between gap-3 text-sm">
                            <dt className="text-muted-foreground flex items-center gap-2 flex-wrap min-w-0">{t(l.labelKey)}<SourceChip source={l.source} /></dt>
                            <dd className="font-semibold tabular-nums shrink-0">{formatMoney(l.value)}</dd>
                          </div>
                        ))}
                      </dl>
                      <div className="rounded-xl bg-muted/50 px-3 py-2.5 text-sm">
                        <p className="text-[11px] uppercase tracking-wide text-muted-foreground mb-1">{t('simPage.formula.rule')}</p>
                        <MsgText msg={shown.formula.rule} />
                      </div>
                      <div>
                        <p className="text-[11px] uppercase tracking-wide text-muted-foreground mb-2">{t('simPage.formula.sources')}</p>
                        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5">
                          {Object.entries(shown.sources).map(([k, src]) => (
                            <li key={k} className="flex items-center justify-between gap-2 text-xs">
                              <span className="text-muted-foreground">{t(SOURCE_LABEL_KEYS[k] ?? k)}</span>
                              <SourceTag source={src} />
                            </li>
                          ))}
                        </ul>
                      </div>
                    </CollapsibleContent>
                  </Collapsible>
                </Card>

                <p className="text-xs text-muted-foreground leading-relaxed px-1">
                  <Trans i18nKey="simPage.disclosure" components={{ terms: <Link href="/terms" className="text-primary underline underline-offset-2" /> }} />
                </p>
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-background font-sans">
      <Navbar />
      <main id="main" className="flex-grow container mx-auto px-4 py-6 sm:py-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold">{t('simPage.title')}</h1>
            <p className="text-sm text-muted-foreground mt-1 max-w-2xl">{t('simPage.subtitle')}</p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {!noNumbers && status !== 'loading' && (
              <Button variant="outline" className="gap-2 rounded-full" onClick={() => setTourOpen(true)}>
                <Compass className="w-4 h-4" aria-hidden />{t('simPage.guideMe')}
              </Button>
            )}
            {applyButton(applyRef)}
          </div>
        </div>

        {body}

        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 border-t pt-6">
          <p className="text-sm text-muted-foreground">{t('simPage.applyHint')}</p>
          {applyButton()}
        </div>
      </main>
      <Footer />

      <PurchaseSheet open={purchaseOpen} onOpenChange={setPurchaseOpen} item={{ kind: 'simulation', scenario: gated ?? scenario }} onPaid={onPaid} />
      <GuidedTour open={tourOpen} steps={tourSteps} onClose={closeTour} />
    </div>
  );
}
