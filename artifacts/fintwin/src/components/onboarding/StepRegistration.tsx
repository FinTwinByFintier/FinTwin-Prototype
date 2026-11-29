import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocation } from 'wouter';
import { Building2, CheckCircle2, PencilLine, SearchX } from 'lucide-react';
import { REGISTRY_DEMO_FIRST, REGISTRY_DEMO_LAST } from '@workspace/core';
import { api, ApiError, qk, PROFILE_DERIVED_KEYS } from '@/lib/api';
import { normalizeDigits } from '@/lib/format';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Button } from '@/components/ui/button';
import { DemoBadge } from '@/components/common/DemoBadge';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { ChoiceCard, LegalLinks, Notice, StepCard, StepFooter, stepNumber, useFooterLabels, useOb } from './shared';

type Choice = 'yes' | 'no' | null;

export function StepRegistration() {
  const { t } = useTranslation();
  const { toast } = useToast();
  const qc = useQueryClient();
  const { profile, saveAndContinue, saving, returnToReview, prevStep, goBack } = useOb();
  const [, setLocation] = useLocation();
  const { continueLabel, backLabel } = useFooterLabels();
  const consentsQ = useQuery({ queryKey: qk.consents, queryFn: api.consents });
  const registryConsent = !!consentsQ.data?.consents.some((c) => c.type === 'registry' && !c.revokedAt);

  const [choice, setChoice] = useState<Choice>(profile.isRegistered == null ? null : profile.isRegistered ? 'yes' : 'no');
  const [number, setNumber] = useState(profile.registrationNumber ?? '');
  const [numberErr, setNumberErr] = useState<string | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [agreeErr, setAgreeErr] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notFound, setNotFound] = useState<string | null>(null);
  const [lookupErr, setLookupErr] = useState(false);

  const numId = useId();
  const agreeId = useId();
  const unchangedVerified = profile.registryVerified && profile.registrationNumber === number && number !== '';

  const onNumber = (raw: string) => {
    const s = normalizeDigits(raw);
    setNotFound(null);
    setLookupErr(false);
    if (/[^\d]/.test(s)) {
      setNumberErr(t('ob.registration.digitsOnly'));
      setNumber(s.replace(/\D/g, '').slice(0, 20));
      return;
    }
    setNumberErr(null);
    setNumber(s.slice(0, 20));
  };

  // After a lookup, always show the auto-filled business details (keeping ?return=review).
  const next = () => setLocation(`/onboarding/business${returnToReview ? '?return=review' : ''}`);

  const lookup = async () => {
    if (!number) { setNumberErr(t('ob.registration.numberRequired')); return; }
    if (!agreed) { setAgreeErr(true); return; }
    setBusy(true);
    setNotFound(null);
    setLookupErr(false);
    try {
      // The registry consent is stored before the first lookup — no lookup happens without it.
      await api.grantConsent('registry');
      void qc.invalidateQueries({ queryKey: qk.consents });
      const res = await api.registryLookup(number);
      // Save the step (and pick up the registry-filled profile).
      const v = await api.updateProfile({ onboardingStep: Math.max(profile.onboardingStep || 1, stepNumber('business')) });
      qc.setQueryData(qk.profile, v);
      for (const key of PROFILE_DERIVED_KEYS) if (key !== qk.profile) void qc.invalidateQueries({ queryKey: key });
      void qc.invalidateQueries({ queryKey: qk.me });
      toast({ title: t('ob.registration.verifiedToast', { name: res.record.businessName }) });
      next();
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) setNotFound(number);
      else setLookupErr(true);
    } finally {
      setBusy(false);
    }
  };

  const continueManually = () =>
    saveAndContinue({ isRegistered: true, registrationNumber: number || null }, { next: 'business' });

  const onPrimary = () => {
    if (choice === 'no') { void saveAndContinue({ isRegistered: false }, { next: 'business' }); return; }
    if (choice === 'yes') {
      if (unchangedVerified) { void saveAndContinue({ isRegistered: true }, { next: 'business' }); return; }
      void lookup();
    }
  };

  const primaryLabel = choice === 'yes' && !unchangedVerified
    ? (busy ? t('ob.registration.lookingUp') : t('ob.registration.lookup'))
    : continueLabel;

  return (
    <StepCard
      icon={<Building2 className="w-7 h-7" />}
      title={t('ob.registration.title')}
      subtitle={t('ob.registration.subtitle')}
      footer={
        <StepFooter
          back={prevStep ? { label: backLabel, onClick: goBack } : null}
          primary={{ label: primaryLabel, onClick: onPrimary, disabled: !choice || saving, loading: busy || saving }}
        />
      }
    >
      <div role="radiogroup" aria-labelledby="ob-step-title" className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <ChoiceCard
          selected={choice === 'yes'}
          onSelect={() => setChoice('yes')}
          icon={<CheckCircle2 className="w-5 h-5" />}
          title={t('ob.registration.yesTitle')}
          body={t('ob.registration.yesBody')}
        />
        <ChoiceCard
          selected={choice === 'no'}
          onSelect={() => setChoice('no')}
          icon={<PencilLine className="w-5 h-5" />}
          title={t('ob.registration.noTitle')}
          body={t('ob.registration.noBody')}
        />
      </div>
      <p className="text-xs text-center text-muted-foreground">{t('ob.registration.note')}</p>

      {choice === 'yes' && (
        <div className="space-y-4 rounded-2xl border border-border p-4 bg-background/50">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <Label htmlFor={numId}>
                {t('ob.registration.numberLabel')}<span className="text-destructive ms-0.5" aria-hidden>*</span>
              </Label>
              <DemoBadge />
            </div>
            <Input
              id={numId}
              inputMode="numeric"
              autoComplete="off"
              dir="ltr"
              value={number}
              maxLength={20}
              placeholder={String(REGISTRY_DEMO_FIRST)}
              onChange={(e) => onNumber(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') onPrimary(); }}
              aria-invalid={!!numberErr}
              aria-describedby={`${numId}-help`}
              className={cn('h-11 text-start', numberErr && 'border-destructive focus-visible:ring-destructive')}
            />
            <p id={`${numId}-help`} className={cn('text-xs', numberErr ? 'text-destructive' : 'text-muted-foreground')}>
              {numberErr ?? t('ob.registration.numberHelp')}
            </p>
            <p className="text-xs text-muted-foreground">
              {t('ob.registration.demoHint', { first: REGISTRY_DEMO_FIRST, last: REGISTRY_DEMO_LAST })}
            </p>
          </div>

          {!unchangedVerified && (
            <div className="space-y-1.5">
              <div className="flex items-start gap-3">
                <Checkbox
                  id={agreeId}
                  checked={agreed}
                  onCheckedChange={(v) => { setAgreed(v === true); setAgreeErr(false); }}
                  aria-required="true"
                  aria-invalid={agreeErr || undefined}
                  aria-describedby={`${agreeId}-legal`}
                  className="mt-0.5"
                />
                <div className="text-sm leading-snug">
                  <Label htmlFor={agreeId} className="font-normal leading-snug cursor-pointer">
                    {t('ob.registration.consentLabel')}<span className="text-destructive ms-0.5" aria-hidden>*</span>
                  </Label>
                  <p id={`${agreeId}-legal`} className="text-xs text-muted-foreground mt-1"><LegalLinks /></p>
                  {registryConsent && <p className="text-xs text-muted-foreground mt-1">{t('ob.registration.consentOnFile')}</p>}
                </div>
              </div>
              {agreeErr && <p role="alert" className="text-xs text-destructive">{t('ob.registration.consentRequired')}</p>}
            </div>
          )}

          {unchangedVerified && (
            <Notice tone="success" icon={<CheckCircle2 className="w-4 h-4" />} title={t('ob.registration.alreadyVerified', { name: profile.businessName ?? '' })} />
          )}

          {notFound && (
            <Notice tone="warning" role="alert" icon={<SearchX className="w-4 h-4" />} title={t('ob.registration.notFoundTitle')}>
              <p>{t('ob.registration.notFoundBody', { number: notFound, first: REGISTRY_DEMO_FIRST, last: REGISTRY_DEMO_LAST })}</p>
              <Button type="button" variant="outline" size="sm" className="mt-2 rounded-full" onClick={() => void continueManually()} disabled={saving}>
                {t('ob.registration.continueManually')}
              </Button>
            </Notice>
          )}
          {lookupErr && (
            <Notice tone="error" role="alert" title={t('ob.registration.lookupError')}>
              <Button type="button" variant="outline" size="sm" className="mt-2 rounded-full" onClick={() => void lookup()}>
                {t('ui.retry')}
              </Button>
            </Notice>
          )}
        </div>
      )}
    </StepCard>
  );
}
