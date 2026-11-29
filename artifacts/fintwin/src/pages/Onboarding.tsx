import { useCallback, useEffect, useMemo, useState, type ComponentType } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useRoute, useSearch } from 'wouter';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import { Navbar } from '@/components/layout/Navbar';
import { LoadingState, ErrorState } from '@/components/common/QueryState';
import { api, qk, PROFILE_DERIVED_KEYS, type ProfileView } from '@/lib/api';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import {
  ObProvider, STEPS, TOTAL_STEPS, isStepSlug, slugOf, stepNumber,
  type ObContextValue, type ProfilePatch, type ContinueOptions, type StepSlug,
} from '@/components/onboarding/shared';
import { StepRegistration } from '@/components/onboarding/StepRegistration';
import { StepBusiness } from '@/components/onboarding/StepBusiness';
import { StepSize } from '@/components/onboarding/StepSize';
import { StepClassification } from '@/components/onboarding/StepClassification';
import { StepConsent } from '@/components/onboarding/StepConsent';
import { StepConnect } from '@/components/onboarding/StepConnect';
import { StepNumbers } from '@/components/onboarding/StepNumbers';
import { StepAssessment } from '@/components/onboarding/StepAssessment';
import { StepReview } from '@/components/onboarding/StepReview';

const STEP_COMPONENTS: Record<StepSlug, ComponentType> = {
  registration: StepRegistration,
  business: StepBusiness,
  size: StepSize,
  classification: StepClassification,
  consent: StepConsent,
  connect: StepConnect,
  numbers: StepNumbers,
  assessment: StepAssessment,
  review: StepReview,
};

/** Steps whose content needs a wider card. */
const WIDE: StepSlug[] = ['connect', 'review'];

export default function Onboarding() {
  const { t } = useTranslation();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [, setLocation] = useLocation();
  const [, params] = useRoute<{ step: string }>('/onboarding/:step');
  const search = useSearch();
  const returnToReview = new URLSearchParams(search).get('return') === 'review';
  const rawStep = params?.step;

  const profileQ = useQuery({ queryKey: qk.profile, queryFn: api.profile });
  const consentsQ = useQuery({ queryKey: qk.consents, queryFn: api.consents });
  const [saving, setSaving] = useState(false);

  const profile = profileQ.data?.profile;
  const dataConsent = !!consentsQ.data?.consents.some((c) => c.type === 'data_processing' && !c.revokedAt);
  const loaded = !!profile && !!consentsQ.data;

  /* Where to resume: the saved step (confirmed → review; consent already given → connect). */
  const resumeSlug = useMemo<StepSlug | null>(() => {
    if (!profile) return null;
    if (profile.status === 'confirmed') return 'review';
    const saved = slugOf(profile.onboardingStep);
    return saved === 'consent' && dataConsent ? 'connect' : saved;
  }, [profile, dataConsent]);

  // /onboarding (or an unknown / not-yet-reached step) → the saved step.
  const allowed = !!profile && isStepSlug(rawStep)
    && (profile.status === 'confirmed' || stepNumber(rawStep) <= Math.max(profile.onboardingStep, 1));
  useEffect(() => {
    if (!loaded || !resumeSlug) return;
    if (!allowed) setLocation(`/onboarding/${resumeSlug}`, { replace: true });
  }, [loaded, allowed, resumeSlug, setLocation]);

  const step: StepSlug | null = allowed && isStepSlug(rawStep) ? rawStep : null;

  // Move focus to the new step's title for screen-reader and keyboard users.
  useEffect(() => {
    if (!step) return;
    const id = window.setTimeout(() => {
      if (window.location.hash) return;
      document.getElementById('ob-step-title')?.focus({ preventScroll: true });
    }, 50);
    return () => window.clearTimeout(id);
  }, [step]);

  const goTo = useCallback((slug: StepSlug, opts?: { replace?: boolean; hash?: string; keepReturn?: boolean }) => {
    const q = opts?.keepReturn ? '?return=review' : '';
    setLocation(`/onboarding/${slug}${q}${opts?.hash ? `#${opts.hash}` : ''}`, { replace: opts?.replace });
  }, [setLocation]);

  const nextOf = useCallback((s: StepSlug): StepSlug => {
    const n = slugOf(stepNumber(s) + 1);
    return n === 'consent' && dataConsent ? 'connect' : n;
  }, [dataConsent]);

  const prevStep: StepSlug | null = useMemo(() => {
    if (!step) return null;
    if (returnToReview) return 'review';
    if (step === 'registration') return null;
    const p = slugOf(stepNumber(step) - 1);
    return p === 'consent' && dataConsent ? 'classification' : p;
  }, [step, returnToReview, dataConsent]);

  const applyView = useCallback((v: ProfileView) => {
    qc.setQueryData(qk.profile, v);
    for (const key of PROFILE_DERIVED_KEYS) {
      if (key === qk.profile) continue;
      void qc.invalidateQueries({ queryKey: key });
    }
    void qc.invalidateQueries({ queryKey: qk.me });
  }, [qc]);

  const save = useCallback<ObContextValue['save']>(async (patch, opts) => {
    setSaving(true);
    try {
      const v = await api.updateProfile({ ...patch, ...(opts?.estimatedFields?.length ? { estimatedFields: opts.estimatedFields } : {}) });
      applyView(v);
      if (opts?.toast) toast({ title: opts.toast });
      return v;
    } catch {
      toast({ title: t('ob.saveError'), variant: 'destructive' });
      return null;
    } finally {
      setSaving(false);
    }
  }, [applyView, toast, t]);

  const saveAndContinue = useCallback(async (patch: ProfilePatch, opts?: ContinueOptions) => {
    if (!step || !profile) return false;
    const target: StepSlug = returnToReview ? 'review' : opts?.next ?? nextOf(step);
    const v = await save(
      { ...patch, onboardingStep: Math.max(profile.onboardingStep || 1, stepNumber(target)) },
      { estimatedFields: opts?.estimatedFields, toast: opts?.toast ?? (returnToReview ? t('ob.saved') : undefined) },
    );
    if (!v) return false;
    goTo(target);
    return true;
  }, [step, profile, returnToReview, nextOf, save, goTo, t]);

  const goBack = useCallback(() => {
    if (prevStep) goTo(prevStep);
  }, [prevStep, goTo]);

  const ctx: ObContextValue | null = profileQ.data && profile && step
    ? {
        view: profileQ.data, profile, step, returnToReview, dataConsent, save, saveAndContinue, saving,
        goTo: (s, o) => goTo(s, { ...o, keepReturn: false }), goBack, prevStep,
      }
    : null;

  const n = step ? stepNumber(step) : 0;
  const wide = step ? WIDE.includes(step) : false;
  const Current = step ? STEP_COMPONENTS[step] : null;

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <Navbar />
      <main id="main-content" className="flex-1 px-4 py-6 sm:py-10">
        <div className={cn('mx-auto w-full', wide ? 'max-w-3xl' : 'max-w-xl')}>
          {(profileQ.isError || consentsQ.isError) ? (
            <ErrorState
              message={t('ob.loadError')}
              onRetry={() => { void profileQ.refetch(); void consentsQ.refetch(); }}
            />
          ) : !ctx || !Current ? (
            <LoadingState />
          ) : (
            <>
              <div className="mb-6">
                <div className="flex items-center justify-between gap-3 text-xs font-medium text-muted-foreground mb-2">
                  <span>{t('ob.progress', { n, total: TOTAL_STEPS })}</span>
                  <span className="truncate">{t(`ob.steps.${step}`)}</span>
                </div>
                <div
                  className="h-2 w-full rounded-full bg-muted overflow-hidden"
                  role="progressbar"
                  aria-label={t('ob.progressAria')}
                  aria-valuemin={1}
                  aria-valuemax={TOTAL_STEPS}
                  aria-valuenow={n}
                  aria-valuetext={t('ob.progress', { n, total: TOTAL_STEPS })}
                >
                  <motion.div
                    className="h-full bg-primary rounded-full"
                    initial={false}
                    animate={{ width: `${(n / TOTAL_STEPS) * 100}%` }}
                    transition={{ duration: 0.35, ease: 'easeOut' }}
                  />
                </div>
                <ol className="sr-only">
                  {STEPS.map((s, i) => (
                    <li key={s} aria-current={s === step ? 'step' : undefined}>{t(`ob.steps.${s}`)}{i + 1 < n ? ` — ${t('ob.stepDone')}` : ''}</li>
                  ))}
                </ol>
              </div>
              <ObProvider value={ctx}>
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={step}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.18 }}
                  >
                    <Current />
                  </motion.div>
                </AnimatePresence>
              </ObProvider>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
