import { useEffect, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Trans, useTranslation } from 'react-i18next';
import { BadgeCheck, ExternalLink, Info, Loader2, Search } from 'lucide-react';
import { CCD_URL } from '@workspace/core';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { DemoBadge } from '@/components/common/DemoBadge';
import { useToast } from '@/hooks/use-toast';
import { api, ApiError, qk, type ProfileView } from '@/lib/api';
import { normalizeDigits } from '@/lib/format';
import { SectionCard, useInvalidateProfile } from './shared';

const BASE = (import.meta.env.BASE_URL ?? '/').replace(/\/$/, '');

/**
 * Registration number + demo registry re-lookup. An unregistered (or unverified)
 * business ticks the registry consent, then the lookup verifies it, which unlocks
 * JoFotara, POS and the loan products. Unknown numbers can be saved unverified.
 */
export function RegistrationSection({ view }: { view: ProfileView }) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const qc = useQueryClient();
  const invalidate = useInvalidateProfile();
  const p = view.profile;
  const verified = !!(p.isRegistered && p.registryVerified);

  const consentsQ = useQuery({ queryKey: qk.consents, queryFn: api.consents });
  const registryConsentActive = !!consentsQ.data?.consents.some((c) => c.type === 'registry' && !c.revokedAt);

  const [editing, setEditing] = useState(!verified);
  const [number, setNumber] = useState(p.registrationNumber ?? '');
  const [agree, setAgree] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    setEditing(!verified);
    setNumber(p.registrationNumber ?? '');
  }, [verified, p.registrationNumber]);

  const clean = normalizeDigits(number).trim();
  const validate = (): string | null => {
    if (!clean) return t('prof.reg.numberRequired');
    if (!/^\d{1,20}$/.test(clean)) return t('prof.reg.digitsOnly');
    return null;
  };

  const onSaved = async (next: ProfileView) => {
    qc.setQueryData(qk.profile, next);
    await invalidate();
  };

  const lookup = useMutation({
    mutationFn: async () => {
      if (!registryConsentActive) await api.grantConsent('registry');
      return api.registryLookup(clean);
    },
    onSuccess: async (next) => {
      setNotFound(false);
      setAgree(false);
      await onSaved(next);
      toast({ title: t('prof.reg.success'), description: t('prof.reg.successBody') });
    },
    onError: (e) => {
      void qc.invalidateQueries({ queryKey: qk.consents });
      if (e instanceof ApiError && e.code === 'not_found') { setNotFound(true); setError(null); }
      else if (e instanceof ApiError && e.code === 'consent_required') setError(t('prof.reg.consentRequired'));
      else if (e instanceof ApiError && e.code === 'validation_error') setError(t('prof.reg.digitsOnly'));
      else setError(t('prof.errors.generic'));
    },
  });

  const saveUnverified = useMutation({
    mutationFn: () => api.updateProfile({ isRegistered: true, registrationNumber: clean }),
    onSuccess: async (next) => {
      setNotFound(false);
      await onSaved(next);
      toast({ title: t('prof.reg.savedUnverified') });
    },
    onError: () => setError(t('prof.errors.generic')),
  });

  const busy = lookup.isPending || saveUnverified.isPending;

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    const v = validate();
    if (v) { setError(v); return; }
    if (!registryConsentActive && !agree) { setError(t('prof.reg.consentRequired')); return; }
    setError(null);
    setNotFound(false);
    lookup.mutate();
  };

  const statusBody = verified ? t('prof.reg.verifiedBody') : p.isRegistered ? t('prof.reg.unverifiedBody') : t('prof.reg.unregisteredBody');

  return (
    <SectionCard id="registration" title={t('prof.reg.title')} sub={t('prof.reg.sub')} actions={<DemoBadge />}>
      <div className={verified
        ? 'rounded-xl border border-emerald-500/30 bg-emerald-500/5 px-4 py-3 mb-4'
        : 'rounded-xl border bg-muted/30 px-4 py-3 mb-4'}
      >
        <p className="text-sm font-semibold flex items-center gap-2 flex-wrap">
          {verified
            ? <><BadgeCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" aria-hidden />{t('prof.status.verified')}<DemoBadge /></>
            : <><Info className="w-4 h-4 text-muted-foreground" aria-hidden />{p.isRegistered ? t('prof.status.registered') : t('prof.status.unregistered')}</>}
        </p>
        <p className="text-xs text-muted-foreground mt-1">{statusBody}</p>
        {verified && p.registrationNumber && (
          <p className="text-sm mt-2"><span className="text-muted-foreground">{t('prof.reg.number')}: </span><span className="font-semibold tabular-nums" dir="ltr">{p.registrationNumber}</span></p>
        )}
        {!p.isRegistered && (
          <a href={CCD_URL} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline mt-2 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            {t('prof.reg.ccdLink')}<ExternalLink className="w-3 h-3" aria-hidden />
          </a>
        )}
      </div>

      {verified && !editing ? (
        <Button type="button" variant="outline" size="sm" onClick={() => { setEditing(true); setNumber(''); setError(null); }}>
          {t('prof.reg.change')}
        </Button>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="prof-reg-number">{t('prof.reg.number')}</Label>
            <Input
              id="prof-reg-number"
              value={number}
              onChange={(e) => { setNumber(e.target.value); setError(null); setNotFound(false); }}
              inputMode="numeric"
              autoComplete="off"
              dir="ltr"
              maxLength={20}
              placeholder={t('prof.reg.numberExample')}
              aria-invalid={!!error}
              aria-describedby="prof-reg-help"
              className="h-11 text-start sm:max-w-xs"
            />
            <p id="prof-reg-help" className="text-xs text-muted-foreground">{t('prof.reg.numberHelp')} · {t('prof.reg.numberExample')}</p>
          </div>

          {registryConsentActive ? (
            <p className="text-xs text-muted-foreground flex items-center gap-1.5"><BadgeCheck className="w-3.5 h-3.5" aria-hidden />{t('prof.reg.consentActive')}</p>
          ) : (
            <div className="flex items-start gap-3 rounded-xl border p-3">
              <Checkbox id="prof-reg-consent" checked={agree} onCheckedChange={(v) => { setAgree(v === true); setError(null); }} className="mt-0.5" />
              <div className="space-y-1">
                <Label htmlFor="prof-reg-consent" className="text-sm font-medium leading-snug">{t('prof.reg.consentLabel')}</Label>
                <p className="text-xs text-muted-foreground">
                  <Trans
                    i18nKey="prof.reg.consentLinks"
                    components={{
                      terms: <a href={`${BASE}/terms`} target="_blank" rel="noreferrer" className="text-primary hover:underline" />,
                      privacy: <a href={`${BASE}/privacy`} target="_blank" rel="noreferrer" className="text-primary hover:underline" />,
                    }}
                  />
                </p>
              </div>
            </div>
          )}

          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          {notFound && (
            <div role="alert" className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 space-y-2">
              <p className="text-sm text-amber-900 dark:text-amber-200">{t('prof.reg.notFound')}</p>
              <p className="text-xs text-amber-900/80 dark:text-amber-200/80">{t('prof.reg.notFoundHint')}</p>
              <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => saveUnverified.mutate()}>
                {saveUnverified.isPending && <Loader2 className="w-4 h-4 me-2 animate-spin" aria-hidden />}
                {t('prof.reg.saveUnverified')}
              </Button>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" disabled={busy || (!registryConsentActive && !agree) || consentsQ.isLoading} className="gap-2">
              {lookup.isPending ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden /> : <Search className="w-4 h-4" aria-hidden />}
              {lookup.isPending ? t('prof.reg.looking') : t('prof.reg.lookup')}
            </Button>
            {verified && (
              <Button type="button" variant="ghost" disabled={busy} onClick={() => { setEditing(false); setNumber(p.registrationNumber ?? ''); setError(null); setNotFound(false); }}>
                {t('prof.reg.cancel')}
              </Button>
            )}
          </div>
          <p className="text-[11px] text-muted-foreground">{t('prof.reg.demoNote')}</p>
        </form>
      )}
    </SectionCard>
  );
}
