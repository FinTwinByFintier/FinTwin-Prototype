import { useEffect, useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Crown, Loader2, Lock } from 'lucide-react';
import { FREE_SCENARIOS, SCENARIOS } from '@workspace/core';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { DemoBadge } from '@/components/common/DemoBadge';
import { useAuth } from '@/context/AuthContext';
import { api, ApiError, qk, type Me } from '@/lib/api';
import { formatMoney } from '@/lib/format';
import { useToast } from '@/hooks/use-toast';

const PREMIUM_SCENARIOS = SCENARIOS.filter((s) => !FREE_SCENARIOS.includes(s));

/**
 * FinTwin Premium upgrade screen with the demo checkout. Only the test card
 * is accepted by the API; nothing is stored. No CVV / expiry is asked for.
 */
export function UpgradeDialog({ open, onOpenChange, onUpgraded }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onUpgraded?: () => void;
}) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const qc = useQueryClient();
  const { toast } = useToast();
  const cardId = useId();
  const [card, setCard] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const config = useQuery({ queryKey: qk.config, queryFn: api.config, staleTime: 5 * 60_000, enabled: open });

  useEffect(() => {
    if (!open) { setCard(''); setError(null); }
  }, [open]);

  const isPremium = user?.plan === 'premium';

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!card.trim()) { setError(t('upgrade.cardRequired')); return; }
    setBusy(true);
    setError(null);
    try {
      const res = await api.upgrade(card);
      qc.setQueryData<Me | null>(qk.me, (old) => (old ? { ...old, user: res.user } : old));
      toast({ title: t('upgrade.successTitle'), description: t('upgrade.successBody') });
      onOpenChange(false);
      onUpgraded?.();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'card_declined') setError(t('upgrade.declined'));
      else setError(t('ui.errorGeneric'));
    } finally {
      setBusy(false);
    }
  };

  const price = config.data?.premiumPriceJod;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm w-[calc(100vw-2rem)] rounded-3xl p-0 overflow-hidden max-h-[90vh] overflow-y-auto">
        <div className="bg-primary/10 border-b border-primary/20 px-6 pt-6 pb-5 flex flex-col items-center text-center gap-2">
          <div className="w-12 h-12 rounded-2xl bg-primary/20 flex items-center justify-center" aria-hidden>
            <Crown className="w-6 h-6 text-primary" />
          </div>
          <DialogHeader className="space-y-1 sm:text-center">
            <DialogTitle className="text-xl font-bold text-center">{t('upgrade.title')}</DialogTitle>
            <DialogDescription className="text-muted-foreground text-sm text-center">{t('upgrade.subtitle')}</DialogDescription>
          </DialogHeader>
        </div>

        <div className="px-6 py-5 space-y-5">
          <div className="space-y-2.5">
            <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">{t('upgrade.unlocks')}</p>
            <ul className="space-y-2">
              {PREMIUM_SCENARIOS.map((s) => (
                <li key={s} className="flex items-center gap-3 text-sm">
                  <span className="w-7 h-7 rounded-lg bg-primary/10 flex items-center justify-center shrink-0" aria-hidden>
                    {isPremium ? <CheckCircle2 className="w-3.5 h-3.5 text-primary" /> : <Lock className="w-3.5 h-3.5 text-primary" />}
                  </span>
                  {t(`sim.scenario.${s}`)}
                </li>
              ))}
            </ul>
          </div>

          <div className="bg-muted/50 rounded-2xl px-4 py-3 flex items-center justify-between gap-3">
            <span className="text-sm text-muted-foreground">{t('upgrade.price')}</span>
            <span className="text-sm font-bold text-end">
              {config.isLoading ? <Loader2 className="w-4 h-4 animate-spin" aria-label={t('ui.loading')} />
                : price != null ? t('upgrade.pricePerMonth', { price: formatMoney(price) })
                  : t('upgrade.comingSoon')}
            </span>
          </div>

          {isPremium ? (
            <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden />
              {t('upgrade.alreadyPremium')}
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-3" noValidate>
              <div className="flex items-center gap-2">
                <p className="text-sm font-semibold">{t('upgrade.checkoutTitle')}</p>
                <DemoBadge />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor={cardId}>{t('upgrade.cardLabel')}</Label>
                <Input
                  id={cardId}
                  value={card}
                  onChange={(e) => { setCard(e.target.value); setError(null); }}
                  inputMode="numeric"
                  autoComplete="off"
                  dir="ltr"
                  maxLength={30}
                  placeholder="4242 4242 4242 4242"
                  aria-invalid={!!error}
                  aria-describedby={`${cardId}-hint${error ? ` ${cardId}-err` : ''}`}
                  className="h-11 text-start tracking-wider"
                />
                <p id={`${cardId}-hint`} className="text-xs text-muted-foreground">{t('upgrade.cardHint')}</p>
                {error && <p id={`${cardId}-err`} role="alert" className="text-xs text-destructive">{error}</p>}
              </div>
              <Button type="submit" className="w-full h-11 rounded-full font-semibold" disabled={busy}>
                {busy ? <><Loader2 className="w-4 h-4 animate-spin me-2" aria-hidden />{t('upgrade.processing')}</> : t('upgrade.submit')}
              </Button>
            </form>
          )}
          <Button type="button" variant="ghost" className="w-full h-10 rounded-full text-muted-foreground" onClick={() => onOpenChange(false)}>
            {isPremium ? t('ui.close') : t('upgrade.later')}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
