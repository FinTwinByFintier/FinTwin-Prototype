import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, ShieldCheck, XCircle } from 'lucide-react';
import type { ConsentType } from '@workspace/core';
import { Button } from '@/components/ui/button';
import { EmptyState, ErrorState, LoadingState } from '@/components/common/QueryState';
import { useToast } from '@/hooks/use-toast';
import { api, qk, type Consent } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import { consentLabel, NON_REVOCABLE_CONSENTS } from './labels';
import { ConfirmDialog, SectionCard, useApiErrorMessage, useInvalidateProfile } from './shared';

/** "Your consents": every consent with its dates and version; revoke with an explanation of the effect. */
export function ConsentsSection({ onOfferDelete }: { onOfferDelete: () => void }) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const invalidate = useInvalidateProfile();
  const errMsg = useApiErrorMessage();
  const q = useQuery({ queryKey: qk.consents, queryFn: api.consents });
  const [target, setTarget] = useState<Consent | null>(null);
  const [error, setError] = useState<string | null>(null);

  const revoke = useMutation({
    mutationFn: (type: ConsentType) => api.revokeConsent(type),
    onSuccess: async (res) => {
      setTarget(null);
      await invalidate();
      toast({ title: t('prof.consents.done') });
      if (res.effects?.offerAccountDeletion) onOfferDelete();
    },
    onError: (e) => setError(errMsg(e)),
  });

  return (
    <SectionCard title={t('prof.consents.title')} sub={t('prof.consents.sub')} id="consents">
      {q.isLoading ? <LoadingState /> : q.isError || !q.data ? <ErrorState onRetry={() => q.refetch()} /> : q.data.consents.length === 0 ? (
        <EmptyState title={t('prof.consents.empty')} icon={<ShieldCheck className="w-5 h-5" aria-hidden />} />
      ) : (
        <ul className="divide-y">
          {q.data.consents.map((c) => {
            const active = !c.revokedAt;
            const revocable = active && !NON_REVOCABLE_CONSENTS.has(c.type);
            return (
              <li key={c.id} className="py-3.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center gap-3">
                <div className="flex items-start gap-3 flex-grow min-w-0">
                  {active
                    ? <CheckCircle2 className="w-4 h-4 mt-0.5 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden />
                    : <XCircle className="w-4 h-4 mt-0.5 text-muted-foreground shrink-0" aria-hidden />}
                  <div className="min-w-0">
                    <p className="text-sm font-medium flex items-center gap-2 flex-wrap">
                      {consentLabel(t, c.type)}
                      <span className={cn('text-[10px] font-semibold px-1.5 py-0.5 rounded-full border',
                        active ? 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 border-emerald-500/30' : 'bg-muted text-muted-foreground border-border')}>
                        {active ? t('prof.consents.active') : t('prof.consents.revokedBadge')}
                      </span>
                    </p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {[
                        t('prof.consents.granted', { date: formatDate(c.grantedAt) }),
                        t('prof.consents.version', { v: c.version }),
                        c.revokedAt ? t('prof.consents.revoked', { date: formatDate(c.revokedAt) }) : null,
                      ].filter(Boolean).join(' · ')}
                    </p>
                    {active && NON_REVOCABLE_CONSENTS.has(c.type) && (
                      <p className="text-[11px] text-muted-foreground mt-0.5">{t('prof.consents.required')}</p>
                    )}
                  </div>
                </div>
                {revocable && (
                  <Button variant="outline" size="sm" className="shrink-0 self-start sm:self-center" onClick={() => { setError(null); setTarget(c); }}>
                    {t('prof.consents.revoke')}
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <ConfirmDialog
        open={!!target}
        onOpenChange={(o) => { if (!o) setTarget(null); }}
        title={target ? t('prof.consents.confirmTitle', { name: consentLabel(t, target.type) }) : ''}
        body={target ? <p>{t(`prof.consents.effect.${target.type}`)}</p> : null}
        confirmLabel={t('prof.consents.confirm')}
        busyLabel={t('prof.consents.revoking')}
        busy={revoke.isPending}
        error={error}
        onConfirm={() => { if (target) revoke.mutate(target.type); }}
      />
    </SectionCard>
  );
}
