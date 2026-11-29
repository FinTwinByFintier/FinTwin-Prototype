import { useEffect, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, ClipboardList, Circle, Loader2, Plus, Trash2 } from 'lucide-react';
import type { DocumentType, FieldSource as FieldSourceT, ProfileData } from '@workspace/core';
import { api, qk, type DocumentMeta, type ExistingLoan } from '@/lib/api';
import { formatDate, formatMoney } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { NumberField } from '@/components/common/NumberField';
import { SourceTag } from '@/components/common/SourceTag';
import { LoadingState, ErrorState, EmptyState } from '@/components/common/QueryState';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { COLLATERAL_TYPES, FieldSource, Notice, StepCard, StepFooter, useFooterLabels, useLabels, useOb } from './shared';
import { localizeDemoText } from '@/lib/demoText';

type Section = 'capital' | 'date' | 'loans' | 'collateral' | 'otherIncome' | 'licence' | 'documents';

const today = () => new Date().toISOString().slice(0, 10);

function requiredDocs(p: ProfileData): DocumentType[] {
  return p.isRegistered ? ['bank_statement', 'financial_statement', 'registration_certificate'] : ['bank_statement', 'financial_statement'];
}
const uploadedTypes = (docs: DocumentMeta[]) => new Set(docs.map((d) => d.extraction?.documentType ?? d.documentType).filter(Boolean));

/** Only what is still missing — decided once when the step opens, so sections don't vanish while typing. */
function missingSections(p: ProfileData, loans: ExistingLoan[], docs: DocumentMeta[]): Section[] {
  const out: Section[] = [];
  if (p.capitalJod == null) out.push('capital');
  if (p.registrationDate == null) out.push('date');
  if (loans.length === 0 && p.loanPayments !== 0) out.push('loans');
  if (p.collateralAvailable == null || (p.collateralAvailable && !p.collateralType)) out.push('collateral');
  if (p.otherIncome == null) out.push('otherIncome');
  if (!p.isRegistered && p.professionalLicence == null) out.push('licence');
  const up = uploadedTypes(docs);
  if (requiredDocs(p).some((d) => !up.has(d))) out.push('documents');
  return out;
}

export function StepAssessment() {
  const { t } = useTranslation();
  const { profile, saveAndContinue, saving, goBack, goTo } = useOb();
  const { continueLabel, backLabel } = useFooterLabels();
  const labels = useLabels();
  const loansQ = useQuery({ queryKey: qk.existingLoans, queryFn: api.existingLoans });
  const docsQ = useQuery({ queryKey: qk.documents, queryFn: api.documents });
  const registered = profile.isRegistered === true;

  const [sections, setSections] = useState<Section[] | null>(null);
  useEffect(() => {
    if (sections === null && loansQ.data && docsQ.data) setSections(missingSections(profile, loansQ.data.loans, docsQ.data.documents));
  }, [sections, loansQ.data, docsQ.data, profile]);

  const [capital, setCapital] = useState<number | null>(profile.capitalJod);
  const [date, setDate] = useState(profile.registrationDate ?? '');
  const [collateral, setCollateral] = useState<boolean | null>(profile.collateralAvailable);
  const [collateralType, setCollateralType] = useState(profile.collateralType ?? '');
  const [otherIncome, setOtherIncome] = useState<number | null>(profile.otherIncome);
  const [licence, setLicence] = useState<boolean | null>(profile.professionalLicence);
  const [tried, setTried] = useState(false);
  const dateId = useId();
  const typeId = useId();

  const has = (s: Section) => !!sections?.includes(s);
  const dateInvalid = !!date && (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date > today() || date < '1900-01-01');
  const typeMissing = has('collateral') && collateral === true && !collateralType;

  const onContinue = () => {
    setTried(true);
    if (dateInvalid || typeMissing) return;
    const patch: Partial<ProfileData> = {};
    if (has('capital')) patch.capitalJod = capital;
    if (has('date')) patch.registrationDate = date || null;
    if (has('collateral')) { patch.collateralAvailable = collateral; patch.collateralType = collateral ? collateralType : null; }
    if (has('otherIncome')) patch.otherIncome = otherIncome;
    if (has('licence')) patch.professionalLicence = licence;
    void saveAndContinue(patch);
  };

  const loading = loansQ.isLoading || docsQ.isLoading || sections === null;
  const failed = loansQ.isError || docsQ.isError;

  return (
    <StepCard
      icon={<ClipboardList className="w-7 h-7" />}
      title={t('ob.assessment.title')}
      subtitle={t('ob.assessment.subtitle')}
      footer={<StepFooter back={{ label: backLabel, onClick: goBack }} primary={{ label: continueLabel, onClick: onContinue, loading: saving, disabled: loading }} />}
    >
      {failed ? (
        <ErrorState onRetry={() => { void loansQ.refetch(); void docsQ.refetch(); }} />
      ) : loading ? (
        <LoadingState />
      ) : sections!.length === 0 ? (
        <EmptyState icon={<CheckCircle2 className="w-5 h-5 text-primary" aria-hidden />} title={t('ob.assessment.nothingTitle')} body={t('ob.assessment.nothingBody')} />
      ) : (
        <>
          {has('capital') && (
            <NumberField
              label={t(registered ? 'ob.business.capital' : 'ob.business.capitalUnregistered')}
              value={capital} onChange={setCapital} suffix={t('ob.jod')}
              help={t(registered ? 'ob.business.capitalHelp' : 'ob.business.capitalHelpUnregistered')}
              example={t('ob.business.capitalExample')}
              adornment={<FieldSource profile={profile} field="capitalJod" />}
            />
          )}

          {has('date') && (
            <div className="space-y-1.5">
              <Label htmlFor={dateId}>{t(registered ? 'ob.business.date' : 'ob.business.dateUnregistered')}</Label>
              <Input
                id={dateId} type="date" value={date} max={today()} min="1900-01-01"
                onChange={(e) => setDate(e.target.value)} aria-invalid={dateInvalid} aria-describedby={`${dateId}-help`}
                className={cn('h-11', dateInvalid && 'border-destructive')}
              />
              <p id={`${dateId}-help`} className={cn('text-xs', dateInvalid ? 'text-destructive' : 'text-muted-foreground')}>
                {dateInvalid ? t('ob.business.dateInvalid') : t(registered ? 'ob.business.dateHelp' : 'ob.business.dateHelpUnregistered')}
              </p>
            </div>
          )}

          {has('loans') && <LoansSection loans={loansQ.data?.loans ?? []} />}

          {has('collateral') && (
            <fieldset className="space-y-3">
              <legend className="text-sm font-medium mb-2 flex items-center gap-2 flex-wrap">
                {t('ob.assessment.collateralQ')}<FieldSource profile={profile} field="collateralAvailable" />
              </legend>
              <YesNo value={collateral} onChange={setCollateral} label={t('ob.assessment.collateralQ')} />
              <p className="text-xs text-muted-foreground">{t('ob.assessment.collateralHelp')}</p>
              {collateral === true && (
                <div className="space-y-1.5">
                  <Label htmlFor={typeId}>{t('ob.assessment.collateralType')}<span className="text-destructive ms-0.5" aria-hidden>*</span></Label>
                  <Select value={collateralType} onValueChange={setCollateralType}>
                    <SelectTrigger id={typeId} className={cn('h-11', tried && typeMissing && 'border-destructive')} aria-invalid={tried && typeMissing}>
                      <SelectValue placeholder={t('ob.business.typePlaceholder')} />
                    </SelectTrigger>
                    <SelectContent>
                      {COLLATERAL_TYPES.map((c) => <SelectItem key={c} value={c}>{labels.collateral(c)}</SelectItem>)}
                    </SelectContent>
                  </Select>
                  {tried && typeMissing && <p className="text-xs text-destructive">{t('ob.business.chooseOne')}</p>}
                </div>
              )}
            </fieldset>
          )}

          {has('otherIncome') && (
            <NumberField
              label={t('ob.assessment.otherIncome')} value={otherIncome} onChange={setOtherIncome} suffix={t('ob.jod')}
              help={t('ob.assessment.otherIncomeHelp')} example={t('ob.assessment.otherIncomeExample')}
              adornment={<FieldSource profile={profile} field="otherIncome" />}
            />
          )}

          {has('licence') && (
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium mb-2">{t('ob.assessment.licence')}</legend>
              <YesNo value={licence} onChange={setLicence} label={t('ob.assessment.licence')} />
              <p className="text-xs text-muted-foreground">{t('ob.assessment.licenceHelp')}</p>
            </fieldset>
          )}

          {has('documents') && (
            <div className="rounded-2xl border border-border p-4 space-y-3">
              <div>
                <p className="font-semibold text-sm">{t('ob.assessment.docsTitle')}</p>
                <p className="text-xs text-muted-foreground">{t('ob.assessment.docsHelp')}</p>
              </div>
              <ul className="space-y-1.5 text-sm">
                {requiredDocs(profile).map((d) => {
                  const ok = uploadedTypes(docsQ.data?.documents ?? []).has(d);
                  return (
                    <li key={d} className="flex items-center justify-between gap-3">
                      <span className="flex items-center gap-2">
                        {ok ? <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" aria-hidden /> : <Circle className="w-4 h-4 text-muted-foreground" aria-hidden />}
                        {t(`extraction.type.${d}`)}
                      </span>
                      <span className={cn('text-xs', ok ? 'text-emerald-800 dark:text-emerald-300' : 'text-muted-foreground')}>
                        {ok ? t('ob.assessment.uploaded') : t('ob.assessment.notUploaded')}
                      </span>
                    </li>
                  );
                })}
              </ul>
              <Button type="button" variant="outline" size="sm" className="rounded-full" onClick={() => goTo('connect', { hash: 'documents' })}>
                {t('ob.assessment.goDocs')}
              </Button>
            </div>
          )}
        </>
      )}
    </StepCard>
  );
}

function YesNo({ value, onChange, label }: { value: boolean | null; onChange: (v: boolean) => void; label: string }) {
  const { t } = useTranslation();
  return (
    <div role="radiogroup" aria-label={label} className="grid grid-cols-2 gap-2">
      {[true, false].map((v) => (
        <button
          key={String(v)}
          type="button"
          role="radio"
          aria-checked={value === v}
          onClick={() => onChange(v)}
          className={cn(
            'rounded-xl border-2 px-3 py-2.5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
            value === v ? 'border-primary bg-primary/10' : 'border-border hover:border-primary/50',
          )}
        >
          {v ? t('common.yes') : t('common.no')}
        </button>
      ))}
    </div>
  );
}

const LOAN_SOURCE: Record<string, FieldSourceT> = { bank_demo: 'bank_demo', entered: 'entered', document: 'document' };

/** Existing loans: list, add a manual one, remove. Installments follow the list. */
function LoansSection({ loans }: { loans: ExistingLoan[] }) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const qc = useQueryClient();
  const { save } = useOb();
  const lenderId = useId();
  const endId = useId();
  const [lender, setLender] = useState('');
  const [payment, setPayment] = useState<number | null>(null);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [end, setEnd] = useState('');
  const [busy, setBusy] = useState<number | 'add' | null>(null);
  const [tried, setTried] = useState(false);
  const [error, setError] = useState(false);

  /** Monthly installments = the sum of every listed loan's monthly payment. */
  const syncInstallments = async () => {
    const { loans: fresh } = await qc.fetchQuery({ queryKey: qk.existingLoans, queryFn: api.existingLoans, staleTime: 0 });
    const total = Math.round(fresh.reduce((s, l) => s + Number(l.monthlyPayment || 0), 0) * 1000) / 1000;
    await save({ loanPayments: total });
  };

  const add = async () => {
    setTried(true);
    if (!lender.trim() || payment == null) return;
    setBusy('add');
    setError(false);
    try {
      await api.addExistingLoan({ lender: lender.trim(), monthlyPayment: payment, remainingAmount: remaining, endDate: end || null });
      await syncInstallments();
      toast({ title: t('ob.assessment.loanAdded') });
      setLender(''); setPayment(null); setRemaining(null); setEnd(''); setTried(false);
    } catch {
      setError(true);
    } finally {
      setBusy(null);
    }
  };

  const remove = async (id: number) => {
    setBusy(id);
    setError(false);
    try {
      await api.deleteExistingLoan(id);
      await syncInstallments();
      toast({ title: t('ob.assessment.loanRemoved') });
    } catch {
      setError(true);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="rounded-2xl border border-border p-4 space-y-4">
      <div>
        <p className="font-semibold text-sm">{t('ob.assessment.loansTitle')}</p>
        <p className="text-xs text-muted-foreground">{t('ob.assessment.loansHelp')}</p>
      </div>
      {loans.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('ob.assessment.loansEmpty')}</p>
      ) : (
        <ul className="space-y-2">
          {loans.map((l) => (
            <li key={l.id} className="flex items-center gap-3 rounded-xl border border-border px-3 py-2 text-sm">
              <span className="flex-1 min-w-0">
                <span className="flex items-center gap-2 flex-wrap font-medium"><span className="truncate" dir="auto">{localizeDemoText(l.lender)}</span><SourceTag source={LOAN_SOURCE[l.source] ?? 'entered'} /></span>
                <span className="block text-xs text-muted-foreground">
                  {t('ob.assessment.loanLine', { payment: formatMoney(l.monthlyPayment) })}
                  {l.endDate ? ` · ${t('ob.assessment.until', { date: formatDate(l.endDate) })}` : ''}
                </span>
              </span>
              <Button
                type="button" variant="ghost" size="icon" className="rounded-full shrink-0"
                onClick={() => void remove(l.id)} disabled={busy !== null}
                aria-label={t('ob.assessment.removeLoan', { lender: l.lender })}
              >
                {busy === l.id ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden /> : <Trash2 className="w-4 h-4" aria-hidden />}
              </Button>
            </li>
          ))}
        </ul>
      )}

      <div className="space-y-3 border-t border-border pt-4">
        <p className="text-sm font-medium">{t('ob.assessment.addTitle')}</p>
        <div className="space-y-1.5">
          <Label htmlFor={lenderId}>{t('ob.assessment.lender')}<span className="text-destructive ms-0.5" aria-hidden>*</span></Label>
          <Input
            id={lenderId} value={lender} maxLength={120} dir="auto" placeholder={t('ob.assessment.lenderExample')}
            onChange={(e) => setLender(e.target.value)} aria-invalid={tried && !lender.trim()} className="h-11"
          />
          {tried && !lender.trim() && <p className="text-xs text-destructive">{t('ob.numbers.required')}</p>}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <NumberField
            label={t('ob.assessment.monthlyPayment')} value={payment} onChange={setPayment} required suffix={t('ob.jod')}
            example={t('ob.assessment.monthlyPaymentExample')} error={tried && payment == null ? t('ob.numbers.required') : null}
          />
          <NumberField
            label={t('ob.assessment.remaining')} value={remaining} onChange={setRemaining} suffix={t('ob.jod')}
            example={t('ob.assessment.remainingExample')} adornment={<span className="text-xs font-normal text-muted-foreground">{t('ob.optional')}</span>}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={endId} className="flex items-center gap-2">{t('ob.assessment.endDate')}<span className="text-xs font-normal text-muted-foreground">{t('ob.optional')}</span></Label>
          <Input id={endId} type="date" value={end} min={today()} onChange={(e) => setEnd(e.target.value)} className="h-11" />
        </div>
        {error && <Notice tone="error" role="alert" title={t('ob.saveError')} />}
        <Button type="button" variant="outline" className="rounded-full" onClick={() => void add()} disabled={busy !== null}>
          {busy === 'add' ? <Loader2 className="w-4 h-4 me-2 animate-spin" aria-hidden /> : <Plus className="w-4 h-4 me-2" aria-hidden />}
          {t('ob.assessment.addLoan')}
        </Button>
      </div>
    </div>
  );
}
