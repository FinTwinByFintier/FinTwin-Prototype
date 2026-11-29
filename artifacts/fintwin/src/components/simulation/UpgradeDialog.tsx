import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, CreditCard, Download, Loader2, ShieldCheck, XCircle } from 'lucide-react';
import { addMonths, cardBrand, cardDigits, expiryValid, formatCardNumber, luhnValid, type Plan } from '@workspace/core';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { InputOTP, InputOTPGroup, InputOTPSlot } from '@/components/ui/input-otp';
import { DemoBadge } from '@/components/common/DemoBadge';
import { useBilling, useConfig } from '@/components/billing/useBilling';
import { useLanguage } from '@/context/LanguageContext';
import { api, ApiError, qk, type CheckoutItem, type CheckoutStart, type Receipt } from '@/lib/api';
import { formatDate, formatMoney } from '@/lib/format';
import { cn } from '@/lib/utils';

/* Step-by-step demo checkout, used for subscriptions and one-off purchases:
   summary → card → one-time code (3-D Secure style) → processing → result.
   DEMO ONLY: only the test card 4242 4242 4242 4242 is accepted, the code is
   always 123456, and the API stores only the card brand and last 4 digits.
   The CVV is checked here and never sent. A licensed gateway's hosted fields
   and 3-D Secure would replace api.startCheckout / api.verifyCheckout. */

type Step = 'summary' | 'card' | 'otp' | 'processing' | 'success' | 'failure';

export function itemLabel(t: (k: string, o?: Record<string, unknown>) => string, item: CheckoutItem): string {
  if (item.kind === 'subscription') return t('billing.service.subscription', { plan: t(`billing.plan.${item.plan}`) });
  if (item.kind === 'simulation') return t('billing.service.simulation', { scenario: t(`sim.scenario.${item.scenario}`) });
  return t('billing.service.statements');
}

function BrandMark({ brand }: { brand: string }) {
  const label = brand === 'visa' ? 'VISA' : brand === 'mastercard' ? 'Mastercard' : brand === 'amex' ? 'AMEX' : null;
  return label ? (
    <span className="text-[10px] font-black tracking-wider px-1.5 py-0.5 rounded border bg-background text-foreground" aria-label={label}>{label}</span>
  ) : <CreditCard className="w-4 h-4 text-muted-foreground" aria-hidden />;
}

function DemoNote() {
  const { t } = useTranslation();
  return (
    <p className="flex items-start gap-2 text-[11px] text-muted-foreground border-t pt-3">
      <DemoBadge className="shrink-0" />
      <span>{t('pay.demoNote')}</span>
    </p>
  );
}

function Field({ id, label, error, hint, children }: { id: string; label: string; error?: string | null; hint?: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint && !error && <p id={`${id}-hint`} className="text-[11px] text-muted-foreground">{hint}</p>}
      {error && <p id={`${id}-err`} role="alert" className="text-xs text-destructive">{error}</p>}
    </div>
  );
}

export function CheckoutDialog({ open, onOpenChange, item, onSuccess }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  item: CheckoutItem | null;
  /** Called once the demo payment succeeded (never before). */
  onSuccess?: (receipt: Receipt) => void;
}) {
  const { t } = useTranslation();
  const { lang } = useLanguage();
  const qc = useQueryClient();
  const billing = useBilling(open);
  const config = useConfig();
  const uid = useId();
  const [step, setStep] = useState<Step>('summary');
  const [name, setName] = useState('');
  const [number, setNumber] = useState('');
  const [expiry, setExpiry] = useState('');
  const [cvv, setCvv] = useState('');
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [busy, setBusy] = useState(false);
  const [saveCard, setSaveCard] = useState(true);
  const [checkout, setCheckout] = useState<CheckoutStart | null>(null);
  const [otp, setOtp] = useState('');
  const [otpError, setOtpError] = useState<string | null>(null);
  const [resendIn, setResendIn] = useState(0);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);

  const reset = () => {
    setStep('summary'); setName(''); setNumber(''); setExpiry(''); setCvv(''); setErrors({}); setBusy(false);
    setCheckout(null); setOtp(''); setOtpError(null); setResendIn(0); setReceipt(null); setFailure(null);
  };
  useEffect(() => { if (!open) reset(); }, [open]);
  useEffect(() => {
    window.clearInterval(timer.current);
    if (resendIn > 0) timer.current = window.setInterval(() => setResendIn((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearInterval(timer.current);
  }, [resendIn > 0]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!item) return null;
  const b = billing.data;
  const plans = config.data?.plans ?? [];
  const price = checkout?.amountJod ?? (item.kind === 'subscription'
    ? plans.find((p) => p.id === item.plan)?.monthlyJod
    : item.kind === 'simulation' ? b?.pro.priceJod : b?.statements.priceJod);
  const recurring = item.kind === 'subscription';
  const renewal = recurring ? (checkout?.renewalDate ?? addMonths(new Date(), 1).toISOString()) : null;
  const label = itemLabel(t, item);

  const begin = async (body: Parameters<typeof api.startCheckout>[0]) => {
    setBusy(true);
    setFailure(null);
    try {
      const c = await api.startCheckout(body);
      setCheckout(c);
      setCvv(''); // never kept after the card step
      setNumber('');
      setOtp('');
      setOtpError(null);
      setResendIn(c.resendSeconds);
      setStep('otp');
    } catch (e) {
      const code = e instanceof ApiError ? e.code : 'error';
      if (code === 'card_declined') setErrors({ number: t('pay.err.declined') });
      else if (code === 'card_invalid') setErrors({ number: t('pay.err.number') });
      else if (code === 'card_expired') setErrors({ expiry: t('pay.err.expiry') });
      else if (code === 'already_subscribed' || code === 'not_needed') { setFailure(t('pay.err.notNeeded')); setStep('failure'); }
      else { setFailure(t('ui.errorGeneric')); setStep('failure'); }
    } finally {
      setBusy(false);
    }
  };

  const submitCard = (e: FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string | null> = {};
    const [mm, yy] = expiry.split('/').map((s) => Number(s));
    if (!name.trim()) errs.name = t('pay.err.name');
    if (!luhnValid(number)) errs.number = t('pay.err.number');
    if (!expiryValid(mm, yy)) errs.expiry = t('pay.err.expiry');
    if (!/^\d{3}$/.test(cvv)) errs.cvv = t('pay.err.cvv');
    setErrors(errs);
    if (Object.values(errs).some(Boolean)) return;
    void begin({ item, card: { name: name.trim(), number: cardDigits(number), expMonth: mm, expYear: yy } });
  };

  const verify = async (code: string) => {
    if (!checkout || code.length !== 6) return;
    setStep('processing');
    const minWait = new Promise((r) => window.setTimeout(r, 900));
    try {
      const [{ receipt: r }] = await Promise.all([api.verifyCheckout(checkout.checkoutId, code, saveCard), minWait]);
      setReceipt(r);
      setStep('success');
      void qc.invalidateQueries({ queryKey: qk.billing });
      void qc.invalidateQueries({ queryKey: ['billing-history'] });
      void qc.invalidateQueries({ queryKey: qk.me });
      onSuccess?.(r);
    } catch (e) {
      await minWait;
      const code2 = e instanceof ApiError ? e.code : 'error';
      if (code2 === 'otp_wrong') {
        const left = Number((e as ApiError).data.attemptsLeft ?? 0);
        setOtp('');
        setOtpError(t('pay.err.otp', { count: left }));
        setStep('otp');
      } else {
        setFailure(code2 === 'otp_blocked' ? t('pay.err.otpBlocked') : code2 === 'checkout_expired' ? t('pay.err.expired') : t('ui.errorGeneric'));
        setStep('failure');
        void qc.invalidateQueries({ queryKey: ['billing-history'] });
      }
    }
  };

  const resend = async () => {
    if (!checkout || resendIn > 0) return;
    try {
      await api.resendCode(checkout.checkoutId);
      setResendIn(checkout.resendSeconds);
      setOtpError(null);
    } catch {
      setFailure(t('pay.err.expired'));
      setStep('failure');
    }
  };

  const onExpiry = (v: string) => {
    const d = v.replace(/\D/g, '').slice(0, 4);
    setExpiry(d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d);
    setErrors((x) => ({ ...x, expiry: null }));
  };

  const stepIndex = { summary: 1, card: 2, otp: 3, processing: 4, success: 5, failure: 5 }[step];
  const priceText = price == null ? '—' : formatMoney(price, { decimals: Number.isInteger(price) ? 0 : 3 });

  let body: ReactNode;
  if (step === 'summary') {
    body = (
      <div className="space-y-4">
        <dl className="rounded-2xl border divide-y text-sm">
          <div className="flex justify-between gap-3 px-4 py-3"><dt className="text-muted-foreground">{t('pay.summary.item')}</dt><dd className="font-semibold text-end">{label}</dd></div>
          <div className="flex justify-between gap-3 px-4 py-3"><dt className="text-muted-foreground">{t('pay.summary.price')}</dt><dd className="font-bold text-end tabular-nums">{priceText}</dd></div>
          <div className="flex justify-between gap-3 px-4 py-3"><dt className="text-muted-foreground">{t('pay.summary.period')}</dt><dd className="text-end">{recurring ? t('pay.summary.monthly') : t('pay.summary.oneOff')}</dd></div>
          {renewal && <div className="flex justify-between gap-3 px-4 py-3"><dt className="text-muted-foreground">{t('pay.summary.renewal')}</dt><dd className="text-end">{formatDate(renewal)}</dd></div>}
        </dl>
        {b?.savedCard ? (
          <div className="space-y-2">
            <Button className="w-full h-11 rounded-full font-semibold gap-2" disabled={busy || price == null} onClick={() => void begin({ item, useSavedCard: true })}>
              {busy ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden /> : <BrandMark brand={b.savedCard.brand} />}
              {t('pay.summary.paySaved', { last4: b.savedCard.last4 })}
            </Button>
            <Button variant="outline" className="w-full h-11 rounded-full" onClick={() => setStep('card')}>{t('pay.summary.otherCard')}</Button>
          </div>
        ) : (
          <Button className="w-full h-11 rounded-full font-semibold" disabled={price == null} onClick={() => setStep('card')}>{t('pay.summary.continue')}</Button>
        )}
      </div>
    );
  } else if (step === 'card') {
    const brand = cardBrand(number);
    body = (
      <form onSubmit={submitCard} className="space-y-3.5" noValidate>
        <Field id={`${uid}-name`} label={t('pay.card.name')} error={errors.name}>
          <Input id={`${uid}-name`} value={name} onChange={(e) => { setName(e.target.value); setErrors((x) => ({ ...x, name: null })); }}
            autoComplete="cc-name" maxLength={120} className="h-11" aria-invalid={!!errors.name} aria-describedby={errors.name ? `${uid}-name-err` : undefined} />
        </Field>
        <Field id={`${uid}-num`} label={t('pay.card.number')} error={errors.number} hint={t('pay.card.numberHint')}>
          <div className="relative">
            <Input id={`${uid}-num`} value={formatCardNumber(number)} onChange={(e) => { setNumber(cardDigits(e.target.value).slice(0, 19)); setErrors((x) => ({ ...x, number: null })); }}
              inputMode="numeric" autoComplete="cc-number" dir="ltr" placeholder="4242 4242 4242 4242" className="h-11 tracking-wider pe-20 text-start"
              aria-invalid={!!errors.number} aria-describedby={errors.number ? `${uid}-num-err` : `${uid}-num-hint`} />
            <span className="absolute inset-y-0 end-3 flex items-center" aria-hidden><BrandMark brand={brand} /></span>
          </div>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field id={`${uid}-exp`} label={t('pay.card.expiry')} error={errors.expiry}>
            <Input id={`${uid}-exp`} value={expiry} onChange={(e) => onExpiry(e.target.value)} inputMode="numeric" autoComplete="cc-exp" dir="ltr"
              placeholder={t('pay.card.expiryPlaceholder')} className="h-11 text-start" aria-invalid={!!errors.expiry} aria-describedby={errors.expiry ? `${uid}-exp-err` : undefined} />
          </Field>
          <Field id={`${uid}-cvv`} label={t('pay.card.cvv')} error={errors.cvv}>
            <Input id={`${uid}-cvv`} type="password" value={cvv} onChange={(e) => { setCvv(e.target.value.replace(/\D/g, '').slice(0, 3)); setErrors((x) => ({ ...x, cvv: null })); }}
              inputMode="numeric" autoComplete="cc-csc" dir="ltr" placeholder="•••" className="h-11 text-start" aria-invalid={!!errors.cvv} aria-describedby={errors.cvv ? `${uid}-cvv-err` : undefined} />
          </Field>
        </div>
        <label className="flex items-center gap-2 text-sm cursor-pointer">
          <Checkbox checked={saveCard} onCheckedChange={(v) => setSaveCard(v === true)} />
          {t('pay.card.save')}
        </label>
        <div className="flex gap-2 pt-1">
          <Button type="button" variant="ghost" className="h-11 rounded-full" onClick={() => setStep('summary')}>{t('ui.back')}</Button>
          <Button type="submit" className="flex-1 h-11 rounded-full font-semibold" disabled={busy}>
            {busy ? <><Loader2 className="w-4 h-4 animate-spin me-2" aria-hidden />{t('pay.card.checking')}</> : t('pay.card.pay', { amount: priceText })}
          </Button>
        </div>
      </form>
    );
  } else if (step === 'otp' && checkout) {
    body = (
      <div className="space-y-4">
        <div className="flex items-start gap-3 rounded-2xl bg-muted/50 px-4 py-3">
          <ShieldCheck className="w-5 h-5 text-primary shrink-0 mt-0.5" aria-hidden />
          <div className="text-sm space-y-1">
            <p>{t('pay.otp.sent', { last2: checkout.phoneLast2 })}</p>
            <p className="font-semibold" dir="auto">{t('pay.otp.demoCode', { code: checkout.demoCode })}</p>
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor={`${uid}-otp`}>{t('pay.otp.label')}</Label>
          <div dir="ltr" className="flex justify-center">
            <InputOTP id={`${uid}-otp`} maxLength={6} value={otp} inputMode="numeric" pattern="^[0-9]*$" autoFocus
              onChange={(v) => { setOtp(v); setOtpError(null); }} onComplete={(v: string) => void verify(v)}
              aria-invalid={!!otpError} aria-describedby={otpError ? `${uid}-otp-err` : undefined}>
              <InputOTPGroup className="gap-2">
                {[0, 1, 2, 3, 4, 5].map((i) => <InputOTPSlot key={i} index={i} className="h-12 w-10 rounded-lg border text-lg first:rounded-lg last:rounded-lg" />)}
              </InputOTPGroup>
            </InputOTP>
          </div>
          {otpError && <p id={`${uid}-otp-err`} role="alert" className="text-xs text-destructive text-center">{otpError}</p>}
        </div>
        <div className="flex items-center justify-between gap-3 text-xs">
          <span className="text-muted-foreground">{t('pay.otp.card', { last4: checkout.card.last4 })}</span>
          <button type="button" onClick={() => void resend()} disabled={resendIn > 0}
            className="font-semibold text-primary disabled:text-muted-foreground disabled:cursor-not-allowed hover:underline rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            {resendIn > 0 ? t('pay.otp.resendIn', { s: resendIn }) : t('pay.otp.resend')}
          </button>
        </div>
        <Button className="w-full h-11 rounded-full font-semibold" disabled={otp.length !== 6} onClick={() => void verify(otp)}>{t('pay.otp.verify')}</Button>
      </div>
    );
  } else if (step === 'processing') {
    body = (
      <div className="py-10 flex flex-col items-center gap-3 text-center" role="status" aria-live="polite">
        <Loader2 className="w-8 h-8 animate-spin text-primary" aria-hidden />
        <p className="text-sm font-medium">{t('pay.processing')}</p>
      </div>
    );
  } else if (step === 'success' && receipt) {
    body = (
      <div className="space-y-4">
        <div className="flex flex-col items-center text-center gap-2" role="status">
          <CheckCircle2 className="w-10 h-10 text-emerald-600 dark:text-emerald-400" aria-hidden />
          <p className="font-semibold">{t('pay.success.title')}</p>
        </div>
        <dl className="rounded-2xl border divide-y text-sm">
          {([
            ['reference', <span key="r" dir="ltr" className="font-mono text-xs">{receipt.reference}</span>],
            ['date', formatDate(receipt.date)],
            ['item', label],
            ['amount', formatMoney(receipt.amountJod, { decimals: Number.isInteger(receipt.amountJod) ? 0 : 3 })],
            ['card', receipt.cardLast4 ? <span key="c" dir="ltr">•••• {receipt.cardLast4}</span> : '—'],
          ] as const).map(([k, v]) => (
            <div key={k} className="flex justify-between gap-3 px-4 py-2.5"><dt className="text-muted-foreground">{t(`pay.success.${k}`)}</dt><dd className="font-medium text-end">{v}</dd></div>
          ))}
        </dl>
        <div className="flex flex-col sm:flex-row gap-2">
          <Button variant="outline" className="flex-1 h-11 rounded-full gap-2" onClick={() => void api.downloadReceipt(receipt.paymentId, receipt.reference, lang)}>
            <Download className="w-4 h-4" aria-hidden />{t('pay.success.download')}
          </Button>
          <Button className="flex-1 h-11 rounded-full font-semibold" onClick={() => onOpenChange(false)}>{t('pay.success.done')}</Button>
        </div>
      </div>
    );
  } else {
    body = (
      <div className="space-y-4">
        <div className="flex flex-col items-center text-center gap-2" role="alert">
          <XCircle className="w-10 h-10 text-destructive" aria-hidden />
          <p className="font-semibold">{t('pay.failure.title')}</p>
          <p className="text-sm text-muted-foreground">{failure ?? t('ui.errorGeneric')}</p>
        </div>
        <div className="flex gap-2">
          <Button variant="ghost" className="flex-1 h-11 rounded-full" onClick={() => onOpenChange(false)}>{t('ui.close')}</Button>
          <Button className="flex-1 h-11 rounded-full font-semibold" onClick={reset}>{t('pay.failure.retry')}</Button>
        </div>
      </div>
    );
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { if (step !== 'processing') onOpenChange(o); }}>
      <DialogContent className="max-w-md w-[calc(100vw-2rem)] rounded-3xl max-h-[92vh] overflow-y-auto">
        <DialogHeader className="space-y-1">
          <DialogTitle className="flex items-center gap-2 flex-wrap">{t(`pay.step.${step}`)}<DemoBadge /></DialogTitle>
          <DialogDescription>{t('pay.stepOf', { n: Math.min(stepIndex, 5), total: 5 })} · {label}</DialogDescription>
        </DialogHeader>
        <div className={cn('h-1 rounded-full bg-muted overflow-hidden')} role="presentation">
          <div className="h-full bg-primary transition-[width]" style={{ width: `${(Math.min(stepIndex, 5) / 5) * 100}%` }} />
        </div>
        {body}
        <DemoNote />
      </DialogContent>
    </Dialog>
  );
}

/** Kept for existing imports: the subscription checkout for a plan. */
export function UpgradeDialog({ open, onOpenChange, plan, onUpgraded }: {
  open: boolean; onOpenChange: (open: boolean) => void; plan: Plan; onUpgraded?: () => void;
}) {
  return <CheckoutDialog open={open} onOpenChange={onOpenChange} item={{ kind: 'subscription', plan }} onSuccess={() => onUpgraded?.()} />;
}
