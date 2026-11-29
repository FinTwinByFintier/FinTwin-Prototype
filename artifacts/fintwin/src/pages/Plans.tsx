import { useState } from 'react';
import { Link } from 'wouter';
import { useTranslation } from 'react-i18next';
import { Check, Crown, Info, Minus } from 'lucide-react';
import type { Plan } from '@workspace/core';
import { Navbar } from '@/components/layout/Navbar';
import { Footer } from '@/components/layout/Footer';
import { Button } from '@/components/ui/button';
import { DemoBadge } from '@/components/common/DemoBadge';
import { ErrorState, LoadingState } from '@/components/common/QueryState';
import { CheckoutDialog } from '@/components/simulation/UpgradeDialog';
import { useBilling, useConfig } from '@/components/billing/useBilling';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { formatDate, formatMoney } from '@/lib/format';
import { cn } from '@/lib/utils';

/* Plans: Micro (Free), Small, Medium. Every price comes from GET /api/config. */

function Line({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-2 text-sm">
      {ok ? <Check className="w-4 h-4 mt-0.5 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden /> : <Minus className="w-4 h-4 mt-0.5 text-muted-foreground shrink-0" aria-hidden />}
      <span className={cn(!ok && 'text-muted-foreground')}>{children}</span>
    </li>
  );
}

export default function Plans() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { toast } = useToast();
  const config = useConfig();
  const billing = useBilling(!!user);
  const [buy, setBuy] = useState<Plan | null>(null);
  const b = billing.data;

  let body: React.ReactNode;
  if (config.isLoading || (user && billing.isLoading)) body = <LoadingState />;
  else if (config.isError || !config.data) body = <ErrorState onRetry={() => config.refetch()} />;
  else {
    const c = config.data;
    body = (
      <>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-start">
          {c.plans.map((p) => {
            // Highlight the plan that applies to the user. "Current plan" means subscribed to it
            // (or Micro, which needs no subscription); an unsubscribed Small/Medium business sees Subscribe.
            const highlight = b?.plan === p.id;
            const current = !!b && (b.subscribed ? b.plan === p.id : p.id === 'micro' && b.plan === 'micro');
            const forSize = b?.sizePlan === p.id;
            const canSubscribe = !!b && !b.subscribed && b.subscribablePlans.includes(p.id);
            return (
              <section key={p.id} aria-labelledby={`plan-${p.id}`}
                className={cn('bg-card border rounded-3xl p-6 shadow-sm flex flex-col gap-5', highlight && 'border-primary ring-2 ring-primary/40')}>
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <h2 id={`plan-${p.id}`} className="text-lg font-bold flex items-center gap-1.5">
                      {p.id !== 'micro' && <Crown className="w-4 h-4 text-primary" aria-hidden />}{t(`billing.plan.${p.id}`)}
                    </h2>
                    {current ? <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-primary text-primary-foreground">{t('plans.current')}</span>
                      : forSize ? <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full border">{t('plans.yourSize')}</span> : null}
                  </div>
                  <p className="text-xs text-muted-foreground">{t(`classification.${p.id}`)}</p>
                  <p className="text-3xl font-bold tabular-nums pt-2">{p.monthlyJod === 0 ? t('plans.free') : t('plans.perMonth', { price: formatMoney(p.monthlyJod) })}</p>
                </div>

                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">{t('plans.includedTitle')}</h3>
                  <ul className="space-y-2">
                    <Line ok>{p.proScenarios ? t('plans.allScenarios') : t('plans.coreScenarios')}</Line>
                    {p.proScenarios ? <Line ok>{t('plans.proSims', { n: p.includedProSimulations })}</Line> : <Line ok={false}>{t('plans.noPro')}</Line>}
                    {p.includedStatementSets == null
                      ? <Line ok>{t('plans.statementsFree')}</Line>
                      : <Line ok>{t('plans.statementSets', { count: p.includedStatementSets })}</Line>}
                  </ul>
                </div>

                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">{t('plans.payg')}</h3>
                  {p.monthlyJod === 0 && p.statementSetJod === 0 ? (
                    <p className="text-sm">{t('plans.neverCharged')}</p>
                  ) : (
                    <ul className="space-y-1.5 text-sm">
                      <li>{t('plans.extraSim', { price: formatMoney(p.extraSimulationJod) })}</li>
                      <li>{t('plans.statementSet', { price: formatMoney(p.statementSetJod) })}</li>
                    </ul>
                  )}
                </div>

                <div className="mt-auto space-y-2">
                  {!user ? (
                    <Button asChild className="w-full rounded-full"><Link href="/signup">{t('nav.getStarted')}</Link></Button>
                  ) : current ? (
                    <>
                      <Button variant="outline" className="w-full rounded-full" disabled>{t('plans.current')}</Button>
                      {b?.renewalDate && (
                        <p className="text-xs text-muted-foreground text-center">
                          {b.status === 'cancelled' ? t('plans.cancelledUntil', { date: formatDate(b.renewalDate) }) : t('plans.renewsOn', { date: formatDate(b.renewalDate) })}
                        </p>
                      )}
                    </>
                  ) : canSubscribe ? (
                    <Button className="w-full rounded-full font-semibold" onClick={() => setBuy(p.id)}>{t('plans.subscribe')}</Button>
                  ) : (
                    <Button variant="outline" className="w-full rounded-full" disabled>{t(`classification.${p.id}`)}</Button>
                  )}
                </div>
              </section>
            );
          })}
        </div>

        <div className="mt-6 space-y-1.5 text-xs text-muted-foreground">
          {b?.nextPlan && b.nextPlan !== b.plan && b.renewalDate && (
            <p className="text-amber-700 dark:text-amber-300">{t('plans.nextPlan', { date: formatDate(b.renewalDate), plan: t(`billing.plan.${b.nextPlan}`) })}</p>
          )}
          <p className="flex items-start gap-1.5"><Info className="w-3.5 h-3.5 mt-0.5 shrink-0" aria-hidden />{t('plans.proList')}</p>
          <p>{t('plans.runNote', { minutes: c.proSimulationWindowMinutes })}</p>
          <p>{t('plans.tempNote')}</p>
          <p className="flex items-center gap-2"><DemoBadge />{t('pay.demoNote')}</p>
        </div>
      </>
    );
  }

  return (
    <div className="min-h-screen flex flex-col font-sans bg-background">
      <Navbar />
      <main id="main" className="flex-grow container mx-auto px-4 py-8 max-w-5xl">
        <div className="mb-6">
          <h1 className="text-2xl font-bold">{t('plans.title')}</h1>
          <p className="text-sm text-muted-foreground mt-1">{t('plans.subtitle')}</p>
        </div>
        {body}
      </main>
      <Footer />
      <CheckoutDialog
        open={!!buy}
        onOpenChange={(o) => { if (!o) setBuy(null); }}
        item={buy ? { kind: 'subscription', plan: buy } : null}
        onSuccess={() => { if (buy) toast({ title: t('plans.subscribedToast', { plan: t(`billing.plan.${buy}`) }) }); }}
      />
    </div>
  );
}
