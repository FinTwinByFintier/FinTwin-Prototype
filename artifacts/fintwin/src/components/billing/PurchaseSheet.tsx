import { useCallback, useState, type ReactNode } from 'react';
import { Link } from 'wouter';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Crown, Loader2 } from 'lucide-react';
import type { Plan } from '@workspace/core';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { DemoBadge } from '@/components/common/DemoBadge';
import { CheckoutDialog, itemLabel } from '@/components/simulation/UpgradeDialog';
import { useLanguage } from '@/context/LanguageContext';
import { useToast } from '@/hooks/use-toast';
import { api, ApiError, qk, type CheckoutItem, type Receipt } from '@/lib/api';
import { formatMoney } from '@/lib/format';
import { useBilling, useConfig, statementsState } from './useBilling';
import type { PaidState } from './ProBadge';

/**
 * Opened by every paid action: pay once, or subscribe / see the plans.
 * The paid action itself runs only after `onPaid` (a successful demo payment).
 */
export function PurchaseSheet({ open, onOpenChange, item, onPaid }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  item: CheckoutItem | null;
  /** After a successful payment: a one-off receipt, or a subscription (then retry from the plan). */
  onPaid: (receipt: Receipt) => void;
}) {
  const { t } = useTranslation();
  const billing = useBilling(open);
  const config = useConfig();
  const [checkout, setCheckout] = useState<CheckoutItem | null>(null);
  const b = billing.data;
  if (!item) return null;

  const planOf = (id: Plan) => config.data?.plans.find((p) => p.id === id);
  const subscribePlan: Plan | undefined = b && !b.subscribed ? b.subscribablePlans[0] : undefined;
  const sub = subscribePlan ? planOf(subscribePlan) : undefined;
  const mustSubscribe = item.kind === 'simulation' && b?.pro.mode === 'subscribe';
  const oneOff = item.kind === 'simulation' ? b?.pro.priceJod : item.kind === 'statements' ? b?.statements.priceJod : undefined;

  const choose = (c: CheckoutItem) => { onOpenChange(false); setCheckout(c); };

  let options: ReactNode;
  if (!b || !config.data) options = <div className="py-6 flex justify-center"><Loader2 className="w-5 h-5 animate-spin" aria-label={t('ui.loading')} /></div>;
  else {
    options = (
      <div className="space-y-3">
        {mustSubscribe && <p className="text-sm text-muted-foreground">{t('pay.sheet.proOnPlans')}</p>}
        {!mustSubscribe && oneOff != null && (
          <button type="button" onClick={() => choose(item)}
            className="w-full text-start rounded-2xl border-2 border-primary bg-primary/5 px-4 py-3.5 hover:bg-primary/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <span className="flex items-center justify-between gap-3">
              <span className="font-semibold">{t('pay.sheet.payOnce')}</span>
              <span className="font-bold tabular-nums">{formatMoney(oneOff)}</span>
            </span>
            <span className="block text-xs text-muted-foreground mt-0.5">{itemLabel(t, item)}</span>
          </button>
        )}
        {subscribePlan && sub && (
          <button type="button" onClick={() => choose({ kind: 'subscription', plan: subscribePlan })}
            className="w-full text-start rounded-2xl border px-4 py-3.5 hover:bg-muted/40 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <span className="flex items-center justify-between gap-3">
              <span className="font-semibold flex items-center gap-1.5"><Crown className="w-4 h-4 text-primary" aria-hidden />{t('pay.sheet.subscribe', { plan: t(`billing.plan.${subscribePlan}`) })}</span>
              <span className="font-bold tabular-nums">{t('plans.perMonth', { price: formatMoney(sub.monthlyJod) })}</span>
            </span>
            <span className="block text-xs text-muted-foreground mt-0.5">
              {t('pay.sheet.subscribeIncludes', { sims: sub.includedProSimulations, sets: sub.includedStatementSets ?? 0 })}
            </span>
          </button>
        )}
        <Button variant="ghost" asChild className="w-full rounded-full">
          <Link href="/plans" onClick={() => onOpenChange(false)}>{t('pay.sheet.seePlans')}<ArrowRight className="w-4 h-4 ms-1 rtl-flip" aria-hidden /></Link>
        </Button>
      </div>
    );
  }

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent side="bottom" className="rounded-t-3xl max-w-lg mx-auto">
          <SheetHeader className="mb-4">
            <SheetTitle className="flex items-center gap-2 flex-wrap">{t(item.kind === 'statements' ? 'pay.sheet.titleStatements' : 'pay.sheet.titlePro')}<DemoBadge /></SheetTitle>
            <SheetDescription>{t(item.kind === 'statements' ? 'pay.sheet.bodyStatements' : 'pay.sheet.bodyPro')}</SheetDescription>
          </SheetHeader>
          {options}
          <p className="text-[11px] text-muted-foreground mt-4">{t('pay.demoNote')}</p>
        </SheetContent>
      </Sheet>
      <CheckoutDialog open={!!checkout} onOpenChange={(o) => { if (!o) setCheckout(null); }} item={checkout} onSuccess={onPaid} />
    </>
  );
}

/**
 * "Export report" (one set of financial statements): free on Micro, from the plan while
 * included, otherwise the purchase sheet. The PDF downloads only after the set is claimed
 * or the demo payment succeeded.
 */
export function useExportReport() {
  const { t } = useTranslation();
  const { lang } = useLanguage();
  const qc = useQueryClient();
  const { toast } = useToast();
  const billing = useBilling();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const download = useCallback(async (usageEventId: number) => {
    await api.downloadReport(usageEventId, lang);
    void qc.invalidateQueries({ queryKey: qk.billing });
  }, [lang, qc]);

  const exportReport = useCallback(async () => {
    setBusy(true);
    try {
      const r = await api.useFeature({ kind: 'statements' });
      await download(r.usageEventId);
    } catch (e) {
      if (e instanceof ApiError && e.status === 402) setSheetOpen(true);
      else toast({ title: t('ui.errorGeneric'), variant: 'destructive' });
    } finally {
      setBusy(false);
    }
  }, [download, t, toast]);

  const onPaid = useCallback((r: Receipt) => {
    if (r.usageEventId) void download(r.usageEventId).catch(() => toast({ title: t('ui.errorGeneric'), variant: 'destructive' }));
    else void exportReport(); // subscribed: the set now comes from the plan
  }, [download, exportReport, t, toast]);

  const state: PaidState = statementsState(billing.data);
  const sheet = <PurchaseSheet open={sheetOpen} onOpenChange={setSheetOpen} item={{ kind: 'statements' }} onPaid={onPaid} />;
  return { exportReport, busy, state, sheet };
}
