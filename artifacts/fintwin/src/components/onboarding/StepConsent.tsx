import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, ShieldCheck } from 'lucide-react';
import { api, qk } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { LegalLinks, Notice, StepCard, StepFooter, useFooterLabels, useOb } from './shared';

export function StepConsent() {
  const { t } = useTranslation();
  const { toast } = useToast();
  const qc = useQueryClient();
  const { saveAndContinue, saving, goBack, dataConsent } = useOb();
  const { backLabel, continueLabel } = useFooterLabels();
  const consentsQ = useQuery({ queryKey: qk.consents, queryFn: api.consents });
  const existing = consentsQ.data?.consents.find((c) => c.type === 'data_processing' && !c.revokedAt);

  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const boxId = useId();

  const agree = async () => {
    if (!agreed) return;
    setBusy(true);
    setFailed(false);
    try {
      await api.grantConsent('terms');
      await api.grantConsent('privacy');
      await api.grantConsent('data_processing');
      await qc.invalidateQueries({ queryKey: qk.consents });
      toast({ title: t('ob.consent.toast') });
      await saveAndContinue({}, { next: 'connect' });
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <StepCard
      icon={<ShieldCheck className="w-7 h-7" />}
      title={t('ob.consent.title')}
      subtitle={t('ob.consent.subtitle')}
      footer={
        dataConsent ? (
          <StepFooter
            back={{ label: backLabel, onClick: goBack }}
            primary={{ label: continueLabel, onClick: () => void saveAndContinue({}, { next: 'connect' }), loading: saving }}
          />
        ) : (
          <StepFooter
            back={{ label: backLabel, onClick: goBack }}
            primary={{ label: t('ob.consent.agree'), onClick: () => void agree(), disabled: !agreed, loading: busy || saving }}
          />
        )
      }
    >
      <div className="rounded-2xl border border-border bg-muted/40 p-4 text-sm leading-relaxed">
        {t('ob.consent.body')}
      </div>

      {dataConsent ? (
        <Notice tone="success" role="status" icon={<CheckCircle2 className="w-4 h-4" />} title={t('ob.consent.alreadyTitle')}>
          {existing ? t('ob.consent.alreadyBody', { date: formatDate(existing.grantedAt) }) : t('ob.consent.alreadyBodyNoDate')}
        </Notice>
      ) : (
        <div className="flex items-start gap-3">
          <Checkbox
            id={boxId}
            checked={agreed}
            onCheckedChange={(v) => setAgreed(v === true)}
            aria-required="true"
            aria-describedby={`${boxId}-legal`}
            className="mt-0.5"
          />
          <div className="text-sm">
            <Label htmlFor={boxId} className="font-normal leading-snug cursor-pointer">
              {t('ob.consent.checkbox')}<span className="text-destructive ms-0.5" aria-hidden>*</span>
            </Label>
            <p id={`${boxId}-legal`} className="text-xs text-muted-foreground mt-1"><LegalLinks /></p>
          </div>
        </div>
      )}

      {failed && <Notice tone="error" role="alert" title={t('ob.saveError')} />}
    </StepCard>
  );
}
