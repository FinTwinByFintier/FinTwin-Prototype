import { useCallback, useEffect, useMemo, useState, type ElementType, type ReactNode } from 'react';
import { Link, useLocation, useSearch } from 'wouter';
import { useTranslation } from 'react-i18next';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight, Banknote, Building, CheckCircle2, ChevronLeft, ChevronRight, Droplets, FileText, Globe, Info, Landmark, Leaf,
  Loader2, Recycle, Sparkles, Sun, Target, Truck, Users, Wand2, Zap,
} from 'lucide-react';
import { GREEN_PURPOSES, OTHER_PURPOSES, type EligibilityResult, type LoanProduct, type ProductId } from '@workspace/core';
import { Navbar } from '@/components/layout/Navbar';
import { Footer } from '@/components/layout/Footer';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { NumberField } from '@/components/common/NumberField';
import { MsgText, useMsg } from '@/components/common/Msg';
import { DemoBadge } from '@/components/common/DemoBadge';
import { EmptyState, ErrorState, LoadingState } from '@/components/common/QueryState';
import { CriteriaList, StatusBadge } from '@/components/loans/Criteria';
import { ProfileReview } from '@/components/loans/ProfileReview';
import { PaidMark } from '@/components/billing/ProBadge';
import { useExportReport } from '@/components/billing/PurchaseSheet';
import { api, ApiError, qk, type LoanApplication } from '@/lib/api';
import { formatDate, formatMoney, formatNumber } from '@/lib/format';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

/* Loan pre-screening and demo application (master spec §9).
   Steps: 1 select product → 2 profile review → 3 application form →
   4 readiness gate → submission success. Eligibility is always computed by
   the API; no rates are shown (none are given). */

type Product = LoanProduct & { eligibility: EligibilityResult };
type Step = 1 | 2 | 3 | 4;

interface AppForm {
  amount: number | null;
  termMonths: number | null;
  graceMonths: number | null;
  purpose: string;
  businessPlan: string;
  managementExperienceYears: string;
  teamSize: string;
  priorLoansRepaid: string;
  background: string;
  purposeDescription: string;
}

const TEXT_FIELDS = ['businessPlan', 'managementExperienceYears', 'teamSize', 'priorLoansRepaid', 'background', 'purposeDescription'] as const;
type TextField = (typeof TEXT_FIELDS)[number];
/** Fields filled by "Autofill (demo)" — free-text only, never numbers. */
const DEMO_FILL_FIELDS: TextField[] = ['businessPlan', 'priorLoansRepaid', 'background', 'purposeDescription'];

const PURPOSE_ICONS: Record<string, ElementType> = {
  renewable_energy: Sun,
  energy_efficiency: Zap,
  water_wastewater: Droplets,
  green_mobility: Truck,
  circular_economy: Recycle,
  working_capital: Banknote,
  equipment: Building,
  expansion: Globe,
  other: Target,
};

const EMPTY_FORM: AppForm = {
  amount: null, termMonths: null, graceMonths: null, purpose: '',
  businessPlan: '', managementExperienceYears: '', teamSize: '', priorLoansRepaid: '', background: '', purposeDescription: '',
};

function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const id = window.setTimeout(() => setV(value), ms);
    return () => window.clearTimeout(id);
  }, [value, ms]);
  return v;
}

/* ── Step indicator ─────────────────────────────────────────── */
function StepIndicator({ current, maxReached, onGo }: { current: Step; maxReached: Step; onGo: (s: Step) => void }) {
  const { t } = useTranslation();
  const labels = [t('loanPage.steps.select'), t('loanPage.steps.review'), t('loanPage.steps.form'), t('loanPage.steps.readiness')];
  return (
    <ol className="flex items-start justify-center gap-0 py-4" aria-label={t('loanPage.steps.aria')}>
      {labels.map((label, i) => {
        const s = (i + 1) as Step;
        const done = s < current;
        const active = s === current;
        const reachable = s <= maxReached;
        return (
          <li key={label} className="flex items-start">
            <button
              type="button"
              disabled={!reachable || active}
              onClick={() => onGo(s)}
              aria-current={active ? 'step' : undefined}
              className="flex flex-col items-center gap-1 w-16 sm:w-24 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default"
            >
              <span className={cn('w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold border-2 transition-colors',
                done ? 'bg-primary border-primary text-primary-foreground' : active ? 'border-primary text-primary bg-background' : 'border-muted text-muted-foreground bg-background')}>
                {done ? <CheckCircle2 className="w-4 h-4" aria-hidden /> : s}
              </span>
              <span className={cn('text-[10px] font-medium text-center leading-tight', active ? 'text-primary' : 'text-muted-foreground')}>{label}</span>
            </button>
            {i < labels.length - 1 && <span aria-hidden className={cn('w-4 sm:w-10 h-0.5 mt-3.5 rounded-full', done ? 'bg-primary' : 'bg-muted')} />}
          </li>
        );
      })}
    </ol>
  );
}

function StepHeader({ title, sub, children }: { title: string; sub?: string; children?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
      <div>
        <h2 className="text-xl font-bold mb-1">{title}</h2>
        {sub && <p className="text-sm text-muted-foreground">{sub}</p>}
      </div>
      {children}
    </div>
  );
}

function NavButtons({ onBack, onNext, nextLabel, nextIcon, nextDisabled }: { onBack?: () => void; onNext?: () => void; nextLabel?: string; nextIcon?: ReactNode; nextDisabled?: boolean }) {
  const { t } = useTranslation();
  return (
    <div className="flex justify-between gap-3 mt-6">
      {onBack ? <Button variant="outline" onClick={onBack} className="gap-2"><ChevronLeft className="w-4 h-4 rtl-flip" aria-hidden />{t('ui.back')}</Button> : <span />}
      {onNext && <Button onClick={onNext} disabled={nextDisabled} className="gap-2">{nextLabel ?? t('ui.continue')}{nextIcon ?? <ChevronRight className="w-4 h-4 rtl-flip" aria-hidden />}</Button>}
    </div>
  );
}

/* ── Product card (step 1) ──────────────────────────────────── */
function ProductCard({ product, selected, onSelect, onAnchor }: { product: Product; selected: boolean; onSelect: () => void; onAnchor: (h: string) => void }) {
  const { t } = useTranslation();
  const e = product.eligibility;
  const green = product.id === 'jkb-green';
  return (
    <article
      aria-labelledby={`product-${product.id}`}
      className={cn('p-5 rounded-2xl border-2 transition-all bg-card', selected ? 'border-primary shadow-sm' : 'border-border')}
    >
      <div className="flex items-start gap-4">
        <span className={cn('w-10 h-10 rounded-xl flex items-center justify-center shrink-0', green ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' : 'bg-primary/10 text-primary')} aria-hidden>
          {green ? <Leaf className="w-5 h-5" /> : <Landmark className="w-5 h-5" />}
        </span>
        <div className="flex-grow min-w-0">
          <div className="flex items-center gap-2 mb-1 flex-wrap">
            <span className={cn('text-[10px] font-bold uppercase tracking-wider', green ? 'text-emerald-700 dark:text-emerald-300' : 'text-primary')}>{t(product.tagKey)}</span>
            <span className="text-[11px] text-muted-foreground">{t(product.bankKey)}</span>
            <StatusBadge status={e.status} className="ms-auto" />
          </div>
          <h3 id={`product-${product.id}`} className="font-semibold text-base mb-0.5">{t(product.nameKey)} — {t(product.bankKey)}</h3>
          <p className="text-xs text-muted-foreground">{t(product.descriptionKey)}</p>
          {product.illustrative && (
            <p className="text-[11px] mt-2 inline-flex items-start gap-1.5 text-amber-800 dark:text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-lg px-2 py-1">
              <Info className="w-3.5 h-3.5 shrink-0 mt-px" aria-hidden />{t('loanPage.illustrative')}
            </p>
          )}
          <p className="text-xs mt-3 text-muted-foreground">
            {t('loanPage.creditInfo', { n: e.creditScore })}
          </p>
        </div>
      </div>
      <div className="mt-4 rounded-xl border bg-background/50 px-3">
        <CriteriaList criteria={e.criteria} onAnchor={onAnchor} />
      </div>
      <div className="mt-4 flex justify-end">
        <Button type="button" variant={selected ? 'default' : 'outline'} aria-pressed={selected} onClick={onSelect} className="gap-2">
          {selected ? <><CheckCircle2 className="w-4 h-4" aria-hidden />{t('loanPage.selected')}</> : t('loanPage.choose')}
        </Button>
      </div>
    </article>
  );
}

/* ── Page ───────────────────────────────────────────────────── */
export default function Loans() {
  const report = useExportReport();
  const { t, i18n } = useTranslation();
  const tm = useMsg();
  const qc = useQueryClient();
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  const search = useSearch();
  const params = new URLSearchParams(search);
  const urlStep = Math.min(4, Math.max(1, Number(params.get('step')) || 1)) as Step;
  const urlProduct = params.get('product') as ProductId | null;

  const productsQ = useQuery({ queryKey: qk.loanProducts, queryFn: api.loanProducts });
  const profileQ = useQuery({ queryKey: qk.profile, queryFn: api.profile });
  const scoresQ = useQuery({ queryKey: qk.scores, queryFn: api.scores });
  const connectionsQ = useQuery({ queryKey: qk.connections, queryFn: api.connections });

  const products = productsQ.data?.products ?? [];
  const product = products.find((p) => p.id === urlProduct) ?? null;
  const step: Step = product ? urlStep : 1;

  const [form, setForm] = useState<AppForm>(EMPTY_FORM);
  const [prefilled, setPrefilled] = useState(false);
  const [maxReached, setMaxReached] = useState<Step>(1);
  const [pendingAnchor, setPendingAnchor] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState<LoanApplication | null>(null);

  useEffect(() => { setMaxReached((m) => (step > m ? step : m)); }, [step]);

  // Pre-fill from the profile (only what the profile actually holds).
  useEffect(() => {
    if (prefilled || !profileQ.data) return;
    const p = profileQ.data.profile;
    setForm((f) => ({ ...f, teamSize: f.teamSize || (p.employees != null ? String(p.employees) : '') }));
    setPrefilled(true);
  }, [profileQ.data, prefilled]);

  const go = useCallback((s: Step, productId: ProductId | null = urlProduct) => {
    const q = new URLSearchParams();
    if (productId) q.set('product', productId);
    if (s > 1) q.set('step', String(s));
    const qs = q.toString();
    setLocation(`/loans${qs ? `?${qs}` : ''}`);
  }, [setLocation, urlProduct]);

  const selectProduct = (id: ProductId) => {
    const q = new URLSearchParams();
    q.set('product', id);
    setLocation(`/loans?${q.toString()}`, { replace: true });
    setSubmitted(null);
  };

  // '#purpose' / '#amount' / '#term' / '#form' → open the form step and scroll to the field.
  const onAnchor = useCallback((hash: string, productId?: ProductId) => {
    const id = productId ?? urlProduct;
    if (!id) return;
    setPendingAnchor(hash.slice(1));
    go(3, id);
  }, [go, urlProduct]);

  useEffect(() => {
    if (!pendingAnchor || step !== 3) return;
    const id = window.setTimeout(() => {
      const el = document.getElementById(pendingAnchor);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        const focusable = el.matches('input,textarea,button') ? el : el.querySelector<HTMLElement>('input,textarea,button');
        focusable?.focus({ preventScroll: true });
      }
      setPendingAnchor(null);
    }, 50);
    return () => window.clearTimeout(id);
  }, [pendingAnchor, step]);

  const set = <K extends keyof AppForm>(k: K, v: AppForm[K]) => setForm((f) => ({ ...f, [k]: v }));

  const filledCount = TEXT_FIELDS.filter((k) => form[k].trim()).length;
  const formCompletion = Math.round((filledCount / TEXT_FIELDS.length) * 100);
  const graceError = form.graceMonths != null && form.termMonths != null && form.graceMonths >= form.termMonths
    ? t('loanPage.form.graceError') : null;

  /* Live eligibility while the form changes (debounced). */
  const eligReq = useMemo(() => (product ? {
    productId: product.id,
    amount: form.amount,
    termMonths: form.termMonths,
    purpose: form.purpose || null,
    formCompletion: maxReached >= 3 ? formCompletion : undefined,
  } : null), [product, form.amount, form.termMonths, form.purpose, formCompletion, maxReached]);
  const debouncedReq = useDebounced(eligReq, 300);
  const eligQ = useQuery({
    queryKey: ['loan-eligibility', debouncedReq],
    queryFn: () => api.eligibility(debouncedReq!),
    enabled: !!debouncedReq && step >= 3,
    placeholderData: keepPreviousData,
  });
  const live: EligibilityResult | undefined = eligQ.data?.productId === product?.id ? eligQ.data : undefined;
  const eligibility = live ?? product?.eligibility;
  const eligStale = eligQ.isFetching || debouncedReq !== eligReq;

  const autofill = () => {
    setForm((f) => {
      const next = { ...f };
      for (const k of DEMO_FILL_FIELDS) if (!next[k].trim()) next[k] = t(`loanPage.demoFill.${k}`);
      return next;
    });
    toast({ title: t('loanPage.form.autofillDone') });
  };

  const canSubmit = !!live?.canSubmit && !eligStale && !graceError && form.amount != null && form.termMonths != null && !!form.purpose;

  const submit = async () => {
    if (!product || form.amount == null || form.termMonths == null || !form.purpose) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const formRecord: Record<string, string> = {};
      for (const k of TEXT_FIELDS) formRecord[k] = form[k].trim();
      const res = await api.applyForLoan({
        productId: product.id,
        amount: form.amount,
        termMonths: form.termMonths,
        graceMonths: form.graceMonths ?? 0,
        purpose: form.purpose,
        form: formRecord,
      });
      setSubmitted(res.application);
      void qc.invalidateQueries({ queryKey: qk.loanApplications });
      toast({ title: t('loanPage.success.toast') });
      window.scrollTo(0, 0);
    } catch (e) {
      if (e instanceof ApiError && e.code === 'not_eligible') {
        const tr = i18n.exists(e.message) ? t(e.message) : t('loanPage.submitFailed');
        setSubmitError(tr);
      } else setSubmitError(t('loanPage.submitFailed'));
    } finally {
      setSubmitting(false);
    }
  };

  /* ── Steps ── */
  const loadingAny = productsQ.isLoading;
  let content: ReactNode;

  if (loadingAny) content = <LoadingState />;
  else if (productsQ.isError) content = <ErrorState onRetry={() => productsQ.refetch()} />;
  else if (!products.length) content = <EmptyState title={t('loanPage.noProducts')} />;
  else if (submitted && product) {
    content = (
      <div className="max-w-md mx-auto text-center py-8">
        <div className="w-16 h-16 bg-emerald-500/15 rounded-full flex items-center justify-center mx-auto mb-5" aria-hidden>
          <CheckCircle2 className="w-8 h-8 text-emerald-600 dark:text-emerald-400" />
        </div>
        <h2 className="text-2xl font-bold mb-2">{t('loanPage.success.title')}</h2>
        <p className="text-muted-foreground mb-4">{t('loanPage.success.sub', { product: t(product.nameKey), bank: t(product.bankKey) })}</p>
        <p className="inline-flex items-center gap-2 text-xs font-semibold text-amber-800 dark:text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-full px-3 py-1 mb-5">
          <DemoBadge />{t('loanPage.demoSubmission')}
        </p>
        <dl className="bg-card border rounded-2xl p-4 mb-5 text-start space-y-2 text-xs">
          {[
            [t('loanPage.success.reference'), <span className="font-mono font-bold" dir="ltr">{submitted.reference}</span>],
            [t('loanPage.success.product'), t(product.nameKey)],
            [t('loanPage.success.bank'), t(product.bankKey)],
            [t('loanPage.form.amount'), formatMoney(submitted.amount)],
            [t('loanPage.form.term'), t('loanPage.monthsValue', { n: formatNumber(submitted.termMonths) })],
            [t('loanPage.form.grace'), t('loanPage.monthsValue', { n: formatNumber(submitted.graceMonths) })],
            [t('loanPage.form.purpose'), t(`loans.purpose.${submitted.purpose}`)],
            [t('loanPage.success.date'), formatDate(submitted.createdAt)],
          ].map(([k, v], i) => (
            <div key={i} className="flex justify-between gap-3"><dt className="text-muted-foreground">{k}</dt><dd className="font-semibold text-end">{v}</dd></div>
          ))}
        </dl>
        <div className="space-y-2">
          <Button asChild className="w-full gap-2"><Link href="/my-loans">{t('loanPage.success.myLoans')}<ArrowRight className="w-4 h-4 rtl-flip" aria-hidden /></Link></Button>
          <Button asChild variant="outline" className="w-full"><Link href="/dashboard">{t('loanPage.success.dashboard')}</Link></Button>
        </div>
      </div>
    );
  } else if (step === 1 || !product) {
    content = (
      <div className="max-w-3xl mx-auto">
        <StepHeader title={t('loanPage.step1.title')} sub={t('loanPage.step1.sub')} />
        <div className="space-y-4">
          {products.map((p) => (
            <ProductCard
              key={p.id}
              product={p}
              selected={p.id === urlProduct}
              onSelect={() => selectProduct(p.id)}
              onAnchor={(h) => onAnchor(h, p.id)}
            />
          ))}
        </div>
        <NavButtons onNext={() => go(2)} nextDisabled={!product} />
      </div>
    );
  } else if (step === 2) {
    const loading = profileQ.isLoading || scoresQ.isLoading || connectionsQ.isLoading;
    const error = profileQ.isError || scoresQ.isError || connectionsQ.isError;
    content = (
      <div className="max-w-3xl mx-auto">
        <StepHeader title={t('loanPage.step2.title')} sub={t('loanPage.step2.sub', { bank: t(product.bankKey) })} />
        {loading ? <LoadingState />
          : error || !profileQ.data || !scoresQ.data || !connectionsQ.data
            ? <ErrorState onRetry={() => { void profileQ.refetch(); void scoresQ.refetch(); void connectionsQ.refetch(); }} />
            : <ProfileReview profileView={profileQ.data} scores={scoresQ.data} connections={connectionsQ.data.connections} />}
        <NavButtons onBack={() => go(1)} onNext={() => go(3)} />
      </div>
    );
  } else if (step === 3) {
    content = (
      <div className="max-w-3xl mx-auto">
        {/* Completion + live status */}
        <div className="sticky top-16 z-10 bg-background/95 backdrop-blur border rounded-2xl px-4 sm:px-5 py-3 mb-5 flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="flex-grow">
            <div className="flex justify-between text-xs mb-1.5">
              <span className="font-medium">{t('loanPage.form.completion')}</span>
              <span className={cn('font-bold', formCompletion >= 60 ? 'text-emerald-700 dark:text-emerald-300' : 'text-amber-700 dark:text-amber-300')}>{formCompletion}%</span>
            </div>
            <div className="h-2 bg-muted rounded-full overflow-hidden" role="progressbar" aria-valuenow={formCompletion} aria-valuemin={0} aria-valuemax={100} aria-label={t('loanPage.form.completion')}>
              <div className={cn('h-full rounded-full transition-all', formCompletion >= 60 ? 'bg-emerald-500' : formCompletion >= 40 ? 'bg-amber-400' : 'bg-primary')} style={{ width: `${formCompletion}%` }} />
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0" aria-live="polite">
            {eligStale && <Loader2 className="w-3.5 h-3.5 animate-spin text-muted-foreground" aria-label={t('ui.loading')} />}
            {eligibility && <StatusBadge status={eligibility.status} />}
          </div>
        </div>

        <StepHeader title={t('loanPage.step3.title')} sub={t('loanPage.step3.sub')}>
          <Button type="button" variant="outline" size="sm" onClick={autofill} className="gap-2 border-dashed border-amber-500/50 shrink-0">
            <Wand2 className="w-3.5 h-3.5" aria-hidden />{t('loanPage.form.autofill')}<DemoBadge />
          </Button>
        </StepHeader>

        <div className="space-y-4">
          {/* Loan request */}
          <section className="bg-card border rounded-2xl p-5 space-y-4" aria-labelledby="loan-request">
            <h3 id="loan-request" className="font-semibold text-sm flex items-center gap-2"><Banknote className="w-4 h-4 text-muted-foreground" aria-hidden />{t('loanPage.form.requestTitle')}</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <NumberField id="amount" label={t('loanPage.form.amount')} value={form.amount} onChange={(v) => set('amount', v)} suffix={t('simPage.unit.currency')}
                help={product.maxAmountJod != null ? t('loanPage.form.amountHelpMax', { max: formatMoney(product.maxAmountJod) }) : t('loanPage.form.amountHelp')} maxDecimals={0} integer required />
              <NumberField id="term" label={t('loanPage.form.term')} value={form.termMonths} onChange={(v) => set('termMonths', v)} integer required suffix={t('loanPage.form.monthsSuffix')}
                help={product.maxTermMonths != null ? t('loanPage.form.termHelpMax', { max: product.maxTermMonths }) : t('loanPage.form.termHelp')} />
              <NumberField id="grace" label={t('loanPage.form.grace')} value={form.graceMonths} onChange={(v) => set('graceMonths', v)} integer suffix={t('loanPage.form.monthsSuffix')}
                help={t('loanPage.form.graceHelp')} error={graceError} />
            </div>
          </section>

          {/* Purpose */}
          <section id="purpose" tabIndex={-1} className="bg-card border rounded-2xl p-5 scroll-mt-40" aria-labelledby="loan-purpose">
            <h3 id="loan-purpose" className="font-semibold text-sm flex items-center gap-2 mb-1"><Target className="w-4 h-4 text-muted-foreground" aria-hidden />{t('loanPage.form.purpose')}<span className="text-destructive" aria-hidden>*</span></h3>
            {product.id === 'jkb-green' && <p className="text-xs text-muted-foreground mb-3">{t('loanPage.form.greenPurposeHint')}</p>}
            {[{ key: 'green', list: GREEN_PURPOSES as readonly string[] }, { key: 'other', list: OTHER_PURPOSES as readonly string[] }].map((g) => (
              <div key={g.key} className="mt-3">
                <p className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground mb-2">{t(`loanPage.form.purposeGroup.${g.key}`)}</p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2" role="radiogroup" aria-label={t(`loanPage.form.purposeGroup.${g.key}`)}>
                  {g.list.map((p) => {
                    const Icon = PURPOSE_ICONS[p] ?? Target;
                    const sel = form.purpose === p;
                    return (
                      <button
                        key={p}
                        type="button"
                        role="radio"
                        aria-checked={sel}
                        onClick={() => set('purpose', p)}
                        className={cn('flex flex-col items-center gap-1.5 p-3 rounded-xl border text-center transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                          sel ? 'border-primary bg-primary/5 text-primary' : 'hover:bg-muted/40 text-muted-foreground')}
                      >
                        <Icon className="w-4 h-4" aria-hidden />
                        <span className="text-[11px] font-medium leading-tight">{t(`loans.purpose.${p}`)}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </section>

          {/* Business plan & management (old manual inputs) */}
          <section id="form" tabIndex={-1} className="bg-card border rounded-2xl p-5 space-y-4 scroll-mt-40" aria-labelledby="loan-details">
            <h3 id="loan-details" className="font-semibold text-sm flex items-center gap-2"><FileText className="w-4 h-4 text-muted-foreground" aria-hidden />{t('loanPage.form.detailsTitle')}</h3>
            <div className="space-y-1.5">
              <Label htmlFor="f-businessPlan">{t('loanPage.form.businessPlan')}</Label>
              <Textarea id="f-businessPlan" value={form.businessPlan} maxLength={2000} onChange={(e) => set('businessPlan', e.target.value)}
                placeholder={t('loanPage.form.businessPlanPlaceholder')} className="min-h-[100px] text-sm resize-y" aria-describedby="f-businessPlan-help" />
              <p id="f-businessPlan-help" className="text-[11px] text-muted-foreground">{t('loanPage.form.businessPlanHelp')}</p>
            </div>
            <div>
              <p className="text-sm font-medium flex items-center gap-2 mb-2"><Users className="w-4 h-4 text-muted-foreground" aria-hidden />{t('loanPage.form.mgmtTitle')}</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {(['managementExperienceYears', 'teamSize', 'priorLoansRepaid', 'background'] as const).map((k) => (
                  <div key={k} className="space-y-1.5">
                    <Label htmlFor={`f-${k}`} className="text-xs flex items-center gap-2">
                      {t(`loanPage.form.${k}`)}
                      {k === 'teamSize' && profileQ.data?.profile.employees != null && form.teamSize === String(profileQ.data.profile.employees) && (
                        <span className="text-[10px] font-normal text-muted-foreground">{t('loanPage.form.fromProfile')}</span>
                      )}
                    </Label>
                    <Input id={`f-${k}`} value={form[k]} maxLength={2000} onChange={(e) => set(k, e.target.value)} placeholder={t(`loanPage.form.${k}Placeholder`)} className="h-10 text-sm" />
                  </div>
                ))}
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="f-purposeDescription">{t('loanPage.form.purposeDescription')}</Label>
              <Textarea id="f-purposeDescription" value={form.purposeDescription} maxLength={2000} onChange={(e) => set('purposeDescription', e.target.value)}
                placeholder={t('loanPage.form.purposeDescriptionPlaceholder')} className="min-h-[80px] text-sm resize-y" />
            </div>
          </section>
        </div>

        <NavButtons onBack={() => go(2)} onNext={() => go(4)} nextLabel={t('loanPage.step3.next')} nextIcon={<Sparkles className="w-4 h-4" aria-hidden />} />
      </div>
    );
  } else {
    content = (
      <div className="max-w-3xl mx-auto">
        <StepHeader title={t('loanPage.step4.title', { product: t(product.nameKey) })} sub={t(product.bankKey)} />
        {!eligibility || (eligQ.isLoading && !live) ? <LoadingState label={t('loanPage.step4.checking')} />
          : eligQ.isError && !live ? <ErrorState onRetry={() => eligQ.refetch()} />
            : (
              <div className="space-y-5">
                <div className={cn('border-2 rounded-2xl p-5',
                  eligibility.status === 'eligible' ? 'border-emerald-500/40 bg-emerald-500/5' : eligibility.status === 'almost' ? 'border-amber-500/40 bg-amber-500/5' : 'border-red-500/40 bg-red-500/5')}>
                  <div className="flex items-center justify-between gap-3 flex-wrap mb-2">
                    <h3 className="font-semibold">{t(`loanPage.step4.verdict.${eligibility.status}`)}</h3>
                    <span className="flex items-center gap-2">
                      {eligStale && <Loader2 className="w-3.5 h-3.5 animate-spin text-muted-foreground" aria-label={t('ui.loading')} />}
                      <StatusBadge status={eligibility.status} />
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground">{t('loanPage.creditInfo', { n: eligibility.creditScore })}</p>
                  {product.illustrative && <p className="text-[11px] text-muted-foreground mt-1">{t('loanPage.illustrative')}</p>}
                  {eligibility.lockedReasons.length > 0 && (
                    <p className="text-xs mt-2 text-red-700 dark:text-red-300">
                      {t('loanPage.step4.lockedBy', { list: eligibility.lockedReasons.map((m) => tm(m)).join(t('loanPage.listSeparator')) })}
                    </p>
                  )}
                </div>

                <div className="bg-card border rounded-2xl p-5" aria-live="polite">
                  <CriteriaList criteria={eligibility.criteria} onAnchor={(h) => onAnchor(h)} grouped />
                </div>

                <div className="bg-card border rounded-2xl p-5">
                  <p className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground mb-3">{t('loanPage.step4.summary')}</p>
                  <dl className="space-y-1.5 text-xs">
                    {[
                      [t('loanPage.review.businessName'), profileQ.data?.profile.businessName ?? null],
                      [t('loanPage.success.product'), `${t(product.nameKey)} — ${t(product.bankKey)}`],
                      [t('loanPage.form.amount'), form.amount != null ? formatMoney(form.amount) : null],
                      [t('loanPage.form.term'), form.termMonths != null ? t('loanPage.monthsValue', { n: formatNumber(form.termMonths) }) : null],
                      [t('loanPage.form.grace'), t('loanPage.monthsValue', { n: formatNumber(form.graceMonths ?? 0) })],
                      [t('loanPage.form.purpose'), form.purpose ? t(`loans.purpose.${form.purpose}`) : null],
                      [t('loanPage.form.completion'), `${formCompletion}%`],
                    ].map(([k, v], i) => (
                      <div key={i} className="flex justify-between gap-3 py-1 border-b last:border-0">
                        <dt className="text-muted-foreground">{k}</dt>
                        <dd className="font-semibold text-end">{v ?? <span className="italic text-muted-foreground font-normal">{t('loanPage.notAvailable')}</span>}</dd>
                      </div>
                    ))}
                  </dl>
                </div>

                {live?.submitBlockedReason && (
                  <div role="status" className="rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-900 dark:text-amber-200 flex items-start gap-2">
                    <Info className="w-4 h-4 shrink-0 mt-0.5" aria-hidden />
                    <MsgText msg={live.submitBlockedReason} />
                  </div>
                )}
                {graceError && <p className="text-xs text-destructive">{graceError}</p>}
                {submitError && <p role="alert" className="text-sm text-destructive">{submitError}</p>}

                <div className="space-y-2">
                  <Button onClick={submit} disabled={!canSubmit || submitting} className="w-full gap-2 h-11">
                    {submitting ? <><Loader2 className="w-4 h-4 animate-spin" aria-hidden />{t('loanPage.step4.submitting')}</> : <><CheckCircle2 className="w-4 h-4" aria-hidden />{t('loanPage.step4.submit')}</>}
                  </Button>
                  <p className="text-[11px] text-muted-foreground text-center">{t('loanPage.demoSubmission')}</p>
                </div>
              </div>
            )}
        <NavButtons onBack={() => go(3)} />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-background font-sans">
      <Navbar />
      <div className="border-b bg-muted/20">
        <div className="container mx-auto px-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-1 pt-3 lg:pt-0">
          <div className="flex items-center gap-2 text-xs flex-wrap">
            <span className="font-semibold">{t('loanPage.title')}</span>
            {product && <><span className="text-muted-foreground" aria-hidden>·</span><span className="text-primary font-semibold">{t(product.nameKey)} — {t(product.bankKey)}</span></>}
            <span className="text-muted-foreground" aria-hidden>·</span>
            <Link href="/my-loans" className="text-muted-foreground hover:text-foreground underline-offset-2 hover:underline">{t('loanPage.myLoansLink')}</Link>
          </div>
          {!submitted && <StepIndicator current={step} maxReached={product ? maxReached : 1} onGo={(s) => go(s)} />}
          <div className="flex lg:justify-end pb-2 lg:pb-0">
            <PaidMark state={report.state}>
              <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => void report.exportReport()} disabled={report.busy} aria-label={t('dash.actions.exportAria')}>
                {report.busy ? <Loader2 className="w-3.5 h-3.5 me-1.5 animate-spin" aria-hidden /> : <FileText className="w-3.5 h-3.5 me-1.5" aria-hidden />}{t('dash.actions.export')}
              </Button>
            </PaidMark>
            {report.sheet}
          </div>
        </div>
      </div>
      <main id="main" className="flex-grow container mx-auto px-4 py-8">
        {content}
      </main>
      <Footer />
    </div>
  );
}
