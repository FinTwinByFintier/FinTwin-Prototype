import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { BadgeCheck, CheckCircle2, ExternalLink, Landmark, Link2, Receipt, ScanLine, ShieldCheck, Store } from 'lucide-react';
import { CCD_URL, DEMO_BANKS } from '@workspace/core';
import { api, qk, type Connection } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { DemoBadge } from '@/components/common/DemoBadge';
import { LockedHint } from '@/components/common/Locked';
import { ErrorState } from '@/components/common/QueryState';
import { useLanguage } from '@/context/LanguageContext';
import { cn } from '@/lib/utils';
import { OpenBankingDialog, SimpleSourceDialog } from './ConnectDialogs';
import { DocumentsSection } from './ConnectDocuments';
import { StepCard, StepFooter, useFooterLabels, useOb } from './shared';

export function StepConnect() {
  const { t } = useTranslation();
  const { lang } = useLanguage();
  const { profile, saveAndContinue, saving, goBack, returnToReview } = useOb();
  const { backLabel } = useFooterLabels();
  const connQ = useQuery({ queryKey: qk.connections, queryFn: api.connections });
  const docsQ = useQuery({ queryKey: qk.documents, queryFn: api.documents });

  const [dialog, setDialog] = useState<'open_banking' | 'jofotara' | 'pos' | null>(null);
  const [activity, setActivity] = useState(false);

  const registered = profile.isRegistered === true && !!profile.registrationNumber;
  const conns = connQ.data?.connections ?? [];
  const bySource = (s: Connection['source']) => conns.filter((c) => c.source === s && c.status === 'connected');
  const anyData = activity || conns.length > 0 || (docsQ.data?.documents.length ?? 0) > 0;

  // Deep link from the assessment step: /onboarding/connect#documents
  useEffect(() => {
    if (window.location.hash !== '#documents') return;
    const id = window.setTimeout(() => document.getElementById('documents')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 300);
    return () => window.clearTimeout(id);
  }, []);

  const bankLabel = (c: Connection) => {
    const b = DEMO_BANKS.find((x) => x.id === c.provider);
    return b ? (lang === 'ar' ? b.nameAr : b.name) : String(c.meta.bankName ?? '');
  };

  const ob = bySource('open_banking');
  const jo = bySource('jofotara');
  const pos = bySource('pos');

  const lock = (source: 'jofotara' | 'pos') => (
    <LockedHint
      reason={t(`ob.${source}.lockReason`)}
      unlock={t('ob.connect.unlock')}
      action={{ label: t('ob.connect.unlockAction'), href: '/profile#registration' }}
    />
  );

  const primaryLabel = returnToReview ? t('ob.saveReturn') : anyData ? t('ob.continue') : t('ob.connect.skip');

  return (
    <StepCard
      icon={<Link2 className="w-7 h-7" />}
      title={t('ob.connect.title')}
      subtitle={t('ob.connect.subtitle')}
      footer={
        <StepFooter
          back={{ label: backLabel, onClick: goBack }}
          primary={{ label: primaryLabel, onClick: () => void saveAndContinue({}), loading: saving, noArrow: !anyData && !returnToReview }}
        />
      }
    >
      <div className="rounded-2xl border border-border bg-muted/40 p-4">
        <p className="font-semibold text-sm flex items-center gap-2 mb-2"><ShieldCheck className="w-4 h-4 text-primary" aria-hidden />{t('ob.connect.security.title')}</p>
        <ul className="grid gap-1.5 sm:grid-cols-2 text-xs text-muted-foreground">
          {(['s1', 's2', 's3', 's4', 's5'] as const).map((k) => (
            <li key={k} className="flex gap-2"><CheckCircle2 className="w-3.5 h-3.5 mt-0.5 shrink-0 text-primary" aria-hidden /><span>{t(`ob.connect.security.${k}`)}</span></li>
          ))}
        </ul>
      </div>

      {connQ.isError && <ErrorState className="py-4" onRetry={() => void connQ.refetch()} />}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <SourceCard
          icon={<Landmark className="w-5 h-5" />}
          title={t('ob.openBanking.title')}
          body={t('ob.openBanking.body')}
          connected={ob.length > 0}
          status={ob.length > 0 ? ob.map((c) => t('ob.openBanking.summary', { bank: bankLabel(c), n: c.accounts.length })).join(' · ') : null}
          action={
            <Button type="button" variant={ob.length ? 'outline' : 'default'} className="rounded-full" onClick={() => setDialog('open_banking')}>
              {ob.length ? t('ob.openBanking.another') : t('ob.connect.connect')}
            </Button>
          }
        />
        <SourceCard
          icon={<Receipt className="w-5 h-5" />}
          title={t('ob.jofotara.title')}
          body={t('ob.jofotara.body')}
          connected={jo.length > 0}
          status={jo.length > 0 ? t('ob.jofotara.summary', { n: Number(jo[0].meta.invoices ?? 0) }) : null}
          locked={!registered}
          action={!registered ? lock('jofotara') : jo.length ? null : (
            <Button type="button" className="rounded-full" onClick={() => setDialog('jofotara')}>{t('ob.connect.connect')}</Button>
          )}
        />
        <SourceCard
          icon={<Store className="w-5 h-5" />}
          title={t('ob.pos.title')}
          body={t('ob.pos.body')}
          connected={pos.length > 0}
          status={pos.length > 0 ? t('ob.pos.summary', { n: Number(pos[0].meta.batches ?? 0) }) : null}
          locked={!registered}
          action={!registered ? lock('pos') : pos.length ? null : (
            <Button type="button" className="rounded-full" onClick={() => setDialog('pos')}>{t('ob.connect.connect')}</Button>
          )}
        />
        <SourceCard
          id="documents"
          icon={<ScanLine className="w-5 h-5" />}
          title={t('ob.docs.title')}
          tagline={t('ob.docs.tagline')}
          body={t('ob.docs.body')}
          connected={(docsQ.data?.documents.length ?? 0) > 0}
          status={null}
        >
          <DocumentsSection onActivity={() => setActivity(true)} />
        </SourceCard>
      </div>

      {!registered && (
        <div className="rounded-2xl border border-primary/40 bg-primary/5 p-4 sm:p-5">
          <p className="font-semibold flex items-center gap-2"><BadgeCheck className="w-5 h-5 text-primary" aria-hidden />{t('ob.official.title')}</p>
          <p className="text-sm text-muted-foreground mt-1">{t('ob.official.body')}</p>
          <ul className="mt-2 text-sm space-y-1 list-disc ps-5">
            {(['jofotara', 'pos', 'loans', 'simulations'] as const).map((k) => <li key={k}>{t(`ob.official.${k}`)}</li>)}
          </ul>
          <a
            href={CCD_URL} target="_blank" rel="noreferrer"
            className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {t('ob.official.link')}<ExternalLink className="w-3.5 h-3.5" aria-hidden /><span className="sr-only">{t('ob.opensNewTab')}</span>
          </a>
          <p className="text-xs text-muted-foreground mt-2">{t('ob.official.after')}</p>
        </div>
      )}

      <OpenBankingDialog open={dialog === 'open_banking'} onOpenChange={(o) => setDialog(o ? 'open_banking' : null)} />
      {registered && (
        <>
          <SimpleSourceDialog source="jofotara" open={dialog === 'jofotara'} onOpenChange={(o) => setDialog(o ? 'jofotara' : null)} />
          <SimpleSourceDialog source="pos" open={dialog === 'pos'} onOpenChange={(o) => setDialog(o ? 'pos' : null)} />
        </>
      )}
    </StepCard>
  );
}

function SourceCard({ id, icon, title, tagline, body, connected, status, locked, action, children }: {
  id?: string; icon: ReactNode; title: string; tagline?: string; body: string; connected: boolean; status: string | null;
  locked?: boolean; action?: ReactNode; children?: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <section
      id={id}
      aria-label={title}
      className={cn(
        'scroll-mt-24 rounded-2xl border p-4 flex flex-col gap-3',
        connected ? 'border-emerald-500/40 bg-emerald-500/5' : 'border-border bg-card',
        locked && 'bg-muted/30',
      )}
    >
      <div className="flex items-start gap-3">
        <span className={cn('w-10 h-10 rounded-full flex items-center justify-center shrink-0', locked ? 'bg-muted text-muted-foreground' : 'bg-primary/15 text-primary')} aria-hidden>
          {icon}
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold flex items-center gap-2 flex-wrap">{title} <DemoBadge /></h2>
          {tagline && <p className="text-xs font-medium text-muted-foreground">{tagline}</p>}
        </div>
      </div>
      <p className="text-sm text-muted-foreground">{body}</p>
      {connected && (
        <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-300 flex items-start gap-1.5" role="status">
          <CheckCircle2 className="w-3.5 h-3.5 mt-0.5 shrink-0" aria-hidden />
          <span>{t('ob.connect.connected')}{status ? ` · ${status}` : ''}</span>
        </p>
      )}
      {children}
      {action && <div className="mt-auto pt-1">{action}</div>}
    </section>
  );
}
