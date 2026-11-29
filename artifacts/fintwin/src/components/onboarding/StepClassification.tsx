import { useTranslation } from 'react-i18next';
import { Check, Scale } from 'lucide-react';
import type { Category } from '@workspace/core';
import { Button } from '@/components/ui/button';
import { WhyButton } from '@/components/common/Why';
import { cn } from '@/lib/utils';
import { Notice, StepCard, StepFooter, useFooterLabels, useOb } from './shared';

const CATEGORIES: Category[] = ['micro', 'small', 'medium'];

export function StepClassification() {
  const { t } = useTranslation();
  const { view, saveAndContinue, saving, goTo } = useOb();
  const { continueLabel } = useFooterLabels();
  const c = view.classification;

  return (
    <StepCard
      icon={<Scale className="w-7 h-7" />}
      title={t('ob.classification.title')}
      subtitle={t('ob.classification.subtitle')}
      footer={
        <StepFooter
          back={{ label: t('ob.classification.editInfo'), onClick: () => goTo('size') }}
          primary={{ label: continueLabel, onClick: () => void saveAndContinue({}), loading: saving, disabled: !c }}
        />
      }
    >
      {!c ? (
        <Notice tone="warning" role="alert" title={t('ob.classification.missing')}>
          <Button type="button" variant="outline" size="sm" className="mt-2 rounded-full" onClick={() => goTo('size')}>
            {t('ob.classification.editInfo')}
          </Button>
        </Notice>
      ) : (
        <>
          <div className="rounded-2xl bg-primary/10 border border-primary/30 p-5 text-center">
            <p className="text-xs font-bold tracking-wider uppercase text-muted-foreground">{t('ob.classification.classifiedAs')}</p>
            <p className="mt-2 text-2xl sm:text-3xl font-extrabold">{t(`classification.${c.category}`)}</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {t(c.ranges[c.category].employeesKey)} · {t(c.ranges[c.category].revenueKey)}
            </p>
            <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-xs">
              <span className="text-muted-foreground">{t(`ob.classification.deciding.${c.decidingCriterion}`)}</span>
              <WhyButton why={c.why} title={t('ob.classification.whyTitle')} />
            </div>
          </div>

          <div>
            <p className="text-sm font-medium mb-2">{t('ob.classification.rangesTitle')}</p>
            <ul className="space-y-2">
              {CATEGORIES.map((cat) => {
                const current = cat === c.category;
                return (
                  <li
                    key={cat}
                    aria-current={current ? 'true' : undefined}
                    className={cn(
                      'flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm',
                      current ? 'border-primary bg-primary/10' : 'border-border',
                    )}
                  >
                    <span>
                      <span className={cn('block font-semibold', !current && 'text-muted-foreground')}>{t(`classification.${cat}`)}</span>
                      <span className="block text-xs text-muted-foreground">
                        {t(c.ranges[cat].employeesKey)} · {t(c.ranges[cat].revenueKey)}
                      </span>
                    </span>
                    {current && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-foreground whitespace-nowrap">
                        <Check className="w-3.5 h-3.5" aria-hidden />{t('ob.classification.current')}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>

          <p className="text-sm text-muted-foreground text-center">{t('ob.classification.body')}</p>
        </>
      )}
    </StepCard>
  );
}
