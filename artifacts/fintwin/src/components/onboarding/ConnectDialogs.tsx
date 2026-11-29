import { useEffect, useId, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Fingerprint, Landmark, Loader2, Lock } from 'lucide-react';
import type { ConsentType, DemoBank } from '@workspace/core';
import { api, ApiError, qk, PROFILE_DERIVED_KEYS } from '@/lib/api';
import { formatMoney } from '@/lib/format';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { DemoBadge } from '@/components/common/DemoBadge';
import { LoadingState, ErrorState } from '@/components/common/QueryState';
import { useLanguage } from '@/context/LanguageContext';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { LegalLinks, Notice } from './shared';

export type SourceConsent = Extract<ConsentType, 'open_banking' | 'jofotara' | 'pos' | 'documents'>;

const DIALOG_CLS = 'w-[calc(100%-2rem)] max-w-lg rounded-2xl sm:rounded-2xl';

/** Has the user an active (non-revoked) consent of this type? */
export function useHasConsent(type: ConsentType) {
  const q = useQuery({ queryKey: qk.consents, queryFn: api.consents });
  return !!q.data?.consents.some((c) => c.type === type && !c.revokedAt);
}

export function useRefreshAfterConnect() {
  const qc = useQueryClient();
  return () => { for (const key of [...PROFILE_DERIVED_KEYS, qk.me]) void qc.invalidateQueries({ queryKey: key }); };
}

/** Checkbox row used by every per-source consent. */
function ConsentCheckbox({ type, checked, onChange }: { type: SourceConsent; checked: boolean; onChange: (v: boolean) => void }) {
  const { t } = useTranslation();
  const id = useId();
  return (
    <div className="flex items-start gap-3">
      <Checkbox id={id} checked={checked} onCheckedChange={(v) => onChange(v === true)} aria-required="true" aria-describedby={`${id}-legal`} className="mt-0.5" />
      <div className="text-sm">
        <Label htmlFor={id} className="font-normal leading-snug cursor-pointer">
          {t(`ob.sourceConsent.checkbox.${type}`)}<span className="text-destructive ms-0.5" aria-hidden>*</span>
        </Label>
        <p id={`${id}-legal`} className="text-xs text-muted-foreground mt-1"><LegalLinks /></p>
      </div>
    </div>
  );
}

/** A small consent dialog shown the first time a data source connects. */
export function SourceConsentDialog({ type, open, onOpenChange, onAgreed }: {
  type: SourceConsent; open: boolean; onOpenChange: (o: boolean) => void; onAgreed: () => void;
}) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => { if (open) { setChecked(false); setFailed(false); } }, [open]);

  const agree = async () => {
    setBusy(true);
    setFailed(false);
    try {
      await api.grantConsent(type);
      await qc.invalidateQueries({ queryKey: qk.consents });
      onAgreed();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={DIALOG_CLS}>
        <DialogHeader className="text-start pe-8">
          <DialogTitle>{t('ob.sourceConsent.title', { source: t(`ob.sourceName.${type}`) })}</DialogTitle>
          <DialogDescription>{t(`ob.sourceConsent.body.${type}`)}</DialogDescription>
        </DialogHeader>
        <ul className="text-sm space-y-1.5 text-muted-foreground list-disc ps-5">
          <li>{t('ob.sourceConsent.readOnly')}</li>
          <li>{t('ob.sourceConsent.revoke')}</li>
        </ul>
        <ConsentCheckbox type={type} checked={checked} onChange={setChecked} />
        {failed && <Notice tone="error" role="alert" title={t('ob.saveError')} />}
        <DialogFooter className="gap-2 sm:gap-2">
          <Button type="button" variant="ghost" className="rounded-full" onClick={() => onOpenChange(false)}>{t('ui.cancel')}</Button>
          <Button type="button" className="rounded-full" disabled={!checked || busy} onClick={() => void agree()}>
            {busy && <Loader2 className="w-4 h-4 me-2 animate-spin" aria-hidden />}{t('ob.sourceConsent.agree')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Header of a simulated Sanad / bank authorization screen. */
function SanadHeader({ title, subtitle }: { title: string; subtitle?: ReactNode }) {
  const { t } = useTranslation();
  return (
    <div className="rounded-2xl border border-border bg-muted/40 p-4">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <p className="font-semibold flex items-center gap-2"><Fingerprint className="w-5 h-5 text-primary" aria-hidden />{title}</p>
        <DemoBadge />
      </div>
      {subtitle && <p className="text-sm text-muted-foreground mt-1">{subtitle}</p>}
      <p className="mt-3 text-xs font-semibold text-amber-900 dark:text-amber-200 bg-amber-500/10 border border-amber-500/30 rounded-lg px-3 py-2">
        {t('ob.demoNotReal')}
      </p>
    </div>
  );
}

/* ── Open banking ─────────────────────────────────────────────────── */

type ObStage = 'bank' | 'accounts' | 'authorize' | 'done';

export function OpenBankingDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { t } = useTranslation();
  const { lang } = useLanguage();
  const { toast } = useToast();
  const refresh = useRefreshAfterConnect();
  const qc = useQueryClient();
  const hasConsent = useHasConsent('open_banking');

  const [stage, setStage] = useState<ObStage>('bank');
  const [bank, setBank] = useState<DemoBank | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<{ accounts: number; transactions: number; loans: number } | null>(null);

  useEffect(() => {
    if (open) { setStage('bank'); setBank(null); setPicked([]); setAgreed(false); setError(null); setSummary(null); }
  }, [open]);

  const banksQ = useQuery({ queryKey: ['open-banking', 'banks'], queryFn: api.banks, enabled: open });
  const accountsQ = useQuery({
    queryKey: ['open-banking', 'accounts', bank?.id],
    queryFn: () => api.bankAccounts(bank!.id),
    enabled: open && !!bank && stage !== 'bank',
  });
  const bankName = (b: DemoBank | null) => (b ? (lang === 'ar' ? b.nameAr : b.name) : '');
  const accounts = accountsQ.data?.accounts ?? [];
  const selected = accounts.filter((a) => picked.includes(a.externalId));

  const approve = async () => {
    if (!bank || picked.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      if (!hasConsent) {
        await api.grantConsent('open_banking');
        await qc.invalidateQueries({ queryKey: qk.consents });
      }
      const r = await api.selectAccounts(bank.id, picked);
      setSummary(r);
      setStage('done');
      refresh();
    } catch (e) {
      setError(e instanceof ApiError && e.code === 'consent_required' ? t('ob.connect.needDataConsent') : t('ob.connect.connectError'));
    } finally {
      setBusy(false);
    }
  };

  const stages: ObStage[] = ['bank', 'accounts', 'authorize', 'done'];
  // The success toast is shown once the dialog closes (a toast inside an open dialog would take the Esc key first).
  const close = (o: boolean) => {
    if (!o && stage === 'done') toast({ title: t('ob.openBanking.doneTitle') });
    onOpenChange(o);
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className={DIALOG_CLS}>
        <DialogHeader className="text-start pe-8">
          <DialogTitle className="flex items-center gap-2 flex-wrap">
            <Landmark className="w-5 h-5 text-primary" aria-hidden />{t('ob.openBanking.dialogTitle')} <DemoBadge />
          </DialogTitle>
          <DialogDescription>{t(`ob.openBanking.stage.${stage}`)}</DialogDescription>
        </DialogHeader>
        <ol className="flex gap-1.5" aria-label={t('ob.progressAria')}>
          {stages.map((s, i) => (
            <li key={s} className={cn('h-1.5 flex-1 rounded-full', stages.indexOf(stage) >= i ? 'bg-primary' : 'bg-muted')}>
              <span className="sr-only">{t(`ob.openBanking.stage.${s}`)}</span>
            </li>
          ))}
        </ol>

        {stage === 'bank' && (
          banksQ.isLoading ? <LoadingState /> : banksQ.isError ? <ErrorState onRetry={() => void banksQ.refetch()} /> : (
            <div className="space-y-2" role="radiogroup" aria-label={t('ob.openBanking.stage.bank')}>
              <p className="text-xs text-muted-foreground">{t('ob.openBanking.bankHelp')}</p>
              {banksQ.data?.banks.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  role="radio"
                  aria-checked={bank?.id === b.id}
                  onClick={() => { setBank(b); setPicked([]); }}
                  className={cn(
                    'w-full flex items-center gap-3 rounded-xl border px-4 py-3 text-start text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    bank?.id === b.id ? 'border-primary bg-primary/10' : 'border-border hover:bg-muted/50',
                  )}
                >
                  <Landmark className="w-4 h-4 text-muted-foreground shrink-0" aria-hidden />
                  <span className="font-medium">{bankName(b)}</span>
                </button>
              ))}
            </div>
          )
        )}

        {stage === 'accounts' && (
          accountsQ.isLoading ? <LoadingState /> : accountsQ.isError ? <ErrorState onRetry={() => void accountsQ.refetch()} /> : (
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium mb-1">{t('ob.openBanking.accountsTitle', { bank: bankName(bank) })}</legend>
              <p className="text-xs text-muted-foreground mb-2">{t('ob.openBanking.accountsHelp')}</p>
              {accounts.map((a) => {
                const id = `acc-${a.externalId}`;
                const on = picked.includes(a.externalId);
                return (
                  <div key={a.externalId} className={cn('flex items-center gap-3 rounded-xl border px-4 py-3', on ? 'border-primary bg-primary/5' : 'border-border')}>
                    <Checkbox
                      id={id}
                      checked={on}
                      onCheckedChange={(v) => setPicked((p) => (v === true ? [...p, a.externalId] : p.filter((x) => x !== a.externalId)))}
                    />
                    <Label htmlFor={id} className="flex-1 min-w-0 cursor-pointer font-normal">
                      <span className="block font-medium">{t(`ob.openBanking.accountType.${a.accountType}`)}</span>
                      <span className="block text-xs text-muted-foreground tabular-nums" dir="ltr">{a.ibanMasked}</span>
                    </Label>
                    <span className="text-sm font-semibold tabular-nums whitespace-nowrap">{formatMoney(a.balance)}</span>
                  </div>
                );
              })}
            </fieldset>
          )
        )}

        {stage === 'authorize' && (
          <div className="space-y-4">
            <SanadHeader title={t('ob.openBanking.authTitle')} subtitle={t('ob.openBanking.authIntro', { bank: bankName(bank) })} />
            <div>
              <p className="text-sm font-medium mb-1">{t('ob.openBanking.authAccounts')}</p>
              <ul className="text-sm space-y-1">
                {selected.map((a) => (
                  <li key={a.externalId} className="flex justify-between gap-2">
                    <span>{t(`ob.openBanking.accountType.${a.accountType}`)}</span>
                    <span className="text-muted-foreground tabular-nums" dir="ltr">{a.ibanMasked}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <p className="text-sm font-medium mb-1">{t('ob.openBanking.scopesTitle')}</p>
              <ul className="text-sm space-y-1 text-muted-foreground">
                {(['scopeBalances', 'scopeTransactions', 'scopeLoans'] as const).map((k) => (
                  <li key={k} className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-primary shrink-0" aria-hidden />{t(`ob.openBanking.${k}`)}</li>
                ))}
              </ul>
            </div>
            <Notice tone="info" icon={<Lock className="w-4 h-4" />}>
              <p>{t('ob.openBanking.readOnly')}</p>
              <p className="mt-1">{t('ob.openBanking.validity')}</p>
            </Notice>
            {!hasConsent && <ConsentCheckbox type="open_banking" checked={agreed} onChange={setAgreed} />}
            {error && <Notice tone="error" role="alert" title={error} />}
          </div>
        )}

        {stage === 'done' && summary && (
          <Notice tone="success" role="status" icon={<CheckCircle2 className="w-5 h-5" />} title={t('ob.openBanking.doneTitle')}>
            {t('ob.openBanking.doneBody', { accounts: summary.accounts, transactions: summary.transactions, loans: summary.loans })}
          </Notice>
        )}

        <DialogFooter className="gap-2 sm:gap-2">
          {stage === 'bank' && <>
            <Button type="button" variant="ghost" className="rounded-full" onClick={() => onOpenChange(false)}>{t('ui.cancel')}</Button>
            <Button type="button" className="rounded-full" disabled={!bank} onClick={() => setStage('accounts')}>{t('ob.next')}</Button>
          </>}
          {stage === 'accounts' && <>
            <Button type="button" variant="ghost" className="rounded-full" onClick={() => setStage('bank')}>{t('ob.back')}</Button>
            <Button type="button" className="rounded-full" disabled={picked.length === 0} onClick={() => setStage('authorize')}>{t('ob.next')}</Button>
          </>}
          {stage === 'authorize' && <>
            <Button type="button" variant="ghost" className="rounded-full" onClick={() => setStage('accounts')} disabled={busy}>{t('ob.back')}</Button>
            <Button type="button" className="rounded-full" disabled={busy || (!hasConsent && !agreed)} onClick={() => void approve()}>
              {busy && <Loader2 className="w-4 h-4 me-2 animate-spin" aria-hidden />}{t('ob.approveDemo')}
            </Button>
          </>}
          {stage === 'done' && (
            <Button type="button" className="rounded-full" onClick={() => close(false)}>{t('ob.done')}</Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ── JoFotara / POS ───────────────────────────────────────────────── */

type SimpleStage = 'consent' | 'authorize' | 'done';

export function SimpleSourceDialog({ source, open, onOpenChange }: {
  source: 'jofotara' | 'pos'; open: boolean; onOpenChange: (o: boolean) => void;
}) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const qc = useQueryClient();
  const refresh = useRefreshAfterConnect();
  const hasConsent = useHasConsent(source);

  const [stage, setStage] = useState<SimpleStage>('authorize');
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);

  useEffect(() => {
    if (open) { setStage(hasConsent ? 'authorize' : 'consent'); setAgreed(false); setError(null); setResult(null); }
    // Only reset when the dialog opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const grant = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.grantConsent(source);
      await qc.invalidateQueries({ queryKey: qk.consents });
      setStage('authorize');
    } catch {
      setError(t('ob.saveError'));
    } finally {
      setBusy(false);
    }
  };

  const connect = async () => {
    setBusy(true);
    setError(null);
    try {
      if (source === 'jofotara') {
        const r = await api.connectJofotara();
        setResult(t('ob.jofotara.doneBody', { invoices: r.invoices, average: formatMoney(r.monthlyAverage) }));
      } else {
        const r = await api.connectPos();
        setResult(t('ob.pos.doneBody', { settlements: r.settlements }));
      }
      setStage('done');
      refresh();
    } catch (e) {
      setError(e instanceof ApiError && e.code === 'registration_required' ? t(`ob.${source}.lockReason`)
        : e instanceof ApiError && e.code === 'consent_required' ? t('ob.connect.needDataConsent')
        : t('ob.connect.connectError'));
    } finally {
      setBusy(false);
    }
  };

  const close = (o: boolean) => {
    if (!o && stage === 'done') toast({ title: t(`ob.${source}.doneTitle`) });
    onOpenChange(o);
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className={DIALOG_CLS}>
        <DialogHeader className="text-start pe-8">
          <DialogTitle className="flex items-center gap-2 flex-wrap">{t(`ob.${source}.dialogTitle`)} <DemoBadge /></DialogTitle>
          <DialogDescription>{t(`ob.sourceConsent.body.${source}`)}</DialogDescription>
        </DialogHeader>

        {stage === 'consent' && (
          <div className="space-y-3">
            <ul className="text-sm space-y-1.5 text-muted-foreground list-disc ps-5">
              <li>{t('ob.sourceConsent.readOnly')}</li>
              <li>{t('ob.sourceConsent.revoke')}</li>
            </ul>
            <ConsentCheckbox type={source} checked={agreed} onChange={setAgreed} />
          </div>
        )}

        {stage === 'authorize' && (
          source === 'jofotara' ? (
            <div className="space-y-3">
              <SanadHeader title={t('ob.jofotara.sanadTitle')} subtitle={t('ob.jofotara.sanadBody')} />
              <ul className="text-sm space-y-1 text-muted-foreground">
                {(['scopeInvoices', 'scopeRevenue'] as const).map((k) => (
                  <li key={k} className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-primary shrink-0" aria-hidden />{t(`ob.jofotara.${k}`)}</li>
                ))}
              </ul>
            </div>
          ) : (
            <div className="space-y-3">
              <SanadHeader title={t('ob.pos.confirmTitle')} subtitle={t('ob.pos.confirmBody')} />
            </div>
          )
        )}

        {stage === 'done' && result && (
          <Notice tone="success" role="status" icon={<CheckCircle2 className="w-5 h-5" />} title={t(`ob.${source}.doneTitle`)}>{result}</Notice>
        )}
        {error && <Notice tone="error" role="alert" title={error} />}

        <DialogFooter className="gap-2 sm:gap-2">
          {stage !== 'done' && (
            <Button type="button" variant="ghost" className="rounded-full" onClick={() => onOpenChange(false)} disabled={busy}>{t('ui.cancel')}</Button>
          )}
          {stage === 'consent' && (
            <Button type="button" className="rounded-full" disabled={!agreed || busy} onClick={() => void grant()}>
              {busy && <Loader2 className="w-4 h-4 me-2 animate-spin" aria-hidden />}{t('ob.sourceConsent.agree')}
            </Button>
          )}
          {stage === 'authorize' && (
            <Button type="button" className="rounded-full" disabled={busy} onClick={() => void connect()}>
              {busy && <Loader2 className="w-4 h-4 me-2 animate-spin" aria-hidden />}{t('ob.approveDemo')}
            </Button>
          )}
          {stage === 'done' && <Button type="button" className="rounded-full" onClick={() => close(false)}>{t('ob.done')}</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
