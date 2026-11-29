import { Link } from 'wouter';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Leaf, Lightbulb, RotateCcw } from 'lucide-react';
import { GREEN_POINTS, GREEN_THRESHOLD, GREEN_SECTORS } from '@workspace/core';
import { Navbar } from '@/components/layout/Navbar';
import { Footer } from '@/components/layout/Footer';
import { Button } from '@/components/ui/button';
import { WhyButton } from '@/components/common/Why';
import { Term } from '@/components/common/Term';
import { LoadingState, ErrorState } from '@/components/common/QueryState';
import { GreenScorePrompt } from '@/components/dashboard/ScoreCard';
import { api, qk } from '@/lib/api';

/* Green score page: the official Green score from the server, its breakdown,
   and options that would raise it — each one an existing scoring rule. */

export default function GreenScore() {
  const { t, i18n } = useTranslation();
  const scores = useQuery({ queryKey: qk.scores, queryFn: api.scores });
  const assessment = useQuery({ queryKey: qk.greenAssessment, queryFn: api.greenAssessment });

  return (
    <div className="min-h-screen flex flex-col font-sans bg-background">
      <Navbar />
      <main id="main" className="flex-grow container mx-auto px-4 py-10 max-w-3xl">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <h1 className="text-2xl font-bold flex items-center gap-2"><Leaf className="w-6 h-6 text-emerald-600" aria-hidden /><Term id="green" /></h1>
          <Button asChild variant="outline" className="gap-2"><Link href="/green-assessment"><RotateCcw className="w-4 h-4" aria-hidden />{assessment.data?.answers ? t('green.edit') : t('green.start')}</Link></Button>
        </div>
        {scores.isLoading ? <LoadingState /> : scores.isError || !scores.data ? <ErrorState onRetry={() => scores.refetch()} /> : !scores.data.green ? <GreenScorePrompt /> : (() => {
          const g = scores.data.green;
          const comps = Object.fromEntries(g.components.map((c) => [c.id, c.contribution]));
          const options = [
            !comps.solar && { key: 'solar', points: GREEN_POINTS.solar, href: '/green-assessment' },
            !comps.efficiency && { key: 'efficiency', points: GREEN_POINTS.efficiency, href: '/green-assessment' },
            scores.data.connectedSources < 4 && { key: 'sources', points: GREEN_POINTS.perSource, href: '/onboarding/connect' },
            !comps.receipts && { key: 'receipts', points: GREEN_POINTS.receipts, href: '/onboarding/connect' },
          ].filter(Boolean) as Array<{ key: string; points: number; href: string }>;
          return (
            <div className="space-y-6">
              <section className="bg-card border rounded-3xl p-6" aria-labelledby="gs-score">
                <div className="flex items-end gap-3 mb-3">
                  <span id="gs-score" className="text-5xl font-bold tabular-nums">{g.score}</span>
                  <span className="text-muted-foreground mb-1.5">/ 100</span>
                  <WhyButton why={g.why} title={t('score.green.title')} className="mb-2 ms-auto" />
                </div>
                <div className="h-2.5 rounded-full bg-muted overflow-hidden mb-2" role="progressbar" aria-valuenow={g.score} aria-valuemin={0} aria-valuemax={100} aria-label={t('score.green.title')}>
                  <div className="h-full bg-emerald-500" style={{ width: `${g.score}%` }} />
                </div>
                <p className="text-xs text-muted-foreground mb-2">{t('dash.green.indicative')}</p>
                <p className="text-sm text-muted-foreground">
                  {g.score >= GREEN_THRESHOLD ? t('green.meets', { threshold: GREEN_THRESHOLD }) : t('green.below', { threshold: GREEN_THRESHOLD, gap: GREEN_THRESHOLD - g.score })}
                </p>
                <ul className="mt-5 divide-y">
                  {g.components.map((c) => (
                    <li key={c.id} className="flex items-center justify-between py-2.5 text-sm gap-3">
                      <span>{t(`score.green.${c.id}`)}</span>
                      <span className="flex items-center gap-3">
                        <span className="font-semibold tabular-nums">{c.contribution}</span>
                        <WhyButton why={c.why} title={t(`score.green.${c.id}`)} />
                      </span>
                    </li>
                  ))}
                </ul>
              </section>

              <section className="bg-card border rounded-3xl p-6">
                <h2 className="font-semibold mb-4 flex items-center gap-2"><Lightbulb className="w-5 h-5 text-primary" aria-hidden />{t('green.optionsTitle')}</h2>
                {options.length === 0 ? <p className="text-sm text-muted-foreground">{t('green.noOptions')}</p> : (
                  <ul className="space-y-3">
                    {options.map((o) => (
                      <li key={o.key} className="flex items-start justify-between gap-3 border rounded-2xl p-4">
                        <div>
                          <p className="text-sm font-medium">{t(`green.option.${o.key}`, { points: o.points })}</p>
                          <p className="text-xs text-muted-foreground mt-0.5">{t('green.optionRule', { points: o.points })}</p>
                        </div>
                        <Link href={o.href} className="text-sm font-semibold text-primary shrink-0 inline-flex items-center gap-1 hover:underline">{t('green.go')}<ArrowRight className="w-3.5 h-3.5 rtl-flip" aria-hidden /></Link>
                      </li>
                    ))}
                  </ul>
                )}
                <p className="text-xs text-muted-foreground mt-4">{t('green.sectorNote', { sectors: GREEN_SECTORS.map((s) => t(`green.sector.${s}`)).join(i18n.language === 'ar' ? '، ' : ', ') })}</p>
              </section>

              <div className="flex flex-wrap gap-3">
                <Button asChild className="gap-2"><Link href="/loans">{t('green.checkLoans')}<ArrowRight className="w-4 h-4 rtl-flip" aria-hidden /></Link></Button>
                <Button asChild variant="outline"><Link href="/simulation?scenario=equipment">{t('green.trySim')}</Link></Button>
              </div>
            </div>
          );
        })()}
      </main>
      <Footer />
    </div>
  );
}
