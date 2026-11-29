import { Link } from 'wouter';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, ArrowRight, Building2, FileText, Landmark, Lock, Receipt, Scale, ShieldCheck, Store, Workflow } from 'lucide-react';
import { Navbar } from '@/components/layout/Navbar';
import { Footer } from '@/components/layout/Footer';
import { Button } from '@/components/ui/button';
import { DemoBadge } from '@/components/common/DemoBadge';
import { useAuth } from '@/context/AuthContext';

type Kind = 'howItWorks' | 'security' | 'integrations' | 'terms' | 'privacy';

const ICONS: Record<Kind, typeof Workflow> = {
  howItWorks: Workflow, security: ShieldCheck, integrations: Landmark, terms: Scale, privacy: Lock,
};

/** Static information pages linked from the navbar and footer. */
export default function InfoPage({ kind }: { kind: Kind }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const Icon = ICONS[kind];
  const legal = kind === 'terms' || kind === 'privacy';
  const sections = t(`info.${kind}.sections`, { returnObjects: true }) as Array<{ title: string; body: string }>;

  return (
    <div className="min-h-screen flex flex-col font-sans bg-background">
      <Navbar />
      <main id="main" className="flex-grow container mx-auto px-4 py-12 max-w-3xl">
        <div className="flex items-center gap-3 mb-3">
          <div className="w-12 h-12 rounded-full bg-primary/15 text-primary flex items-center justify-center" aria-hidden><Icon className="w-6 h-6" /></div>
          <h1 className="text-3xl font-bold">{t(`info.${kind}.title`)}</h1>
        </div>
        <p className="text-muted-foreground mb-8">{t(`info.${kind}.intro`)}</p>

        {legal && (
          <div role="note" className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 mb-8 flex gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-700 dark:text-amber-300 shrink-0" aria-hidden />
            <div className="text-sm">
              <p className="font-semibold text-amber-900 dark:text-amber-200">{t('info.placeholderTitle')}</p>
              <p className="text-amber-900/80 dark:text-amber-200/80 mt-1">{t('info.placeholderBody')}</p>
              <p className="text-amber-900/80 dark:text-amber-200/80 mt-1">{t('info.version')}: 2026-11-placeholder</p>
            </div>
          </div>
        )}

        {kind === 'integrations' && (
          <div className="grid sm:grid-cols-2 gap-4 mb-10">
            {([['openBanking', Landmark], ['jofotara', FileText], ['pos', Store], ['documents', Receipt], ['registry', Building2], ['sanad', ShieldCheck]] as const).map(([k, I]) => (
              <div key={k} className="bg-card border rounded-2xl p-5">
                <div className="flex items-center justify-between mb-2">
                  <I className="w-5 h-5 text-primary" aria-hidden />
                  <DemoBadge />
                </div>
                <h2 className="font-semibold">{t(`info.integrations.items.${k}.title`)}</h2>
                <p className="text-sm text-muted-foreground mt-1">{t(`info.integrations.items.${k}.body`)}</p>
              </div>
            ))}
          </div>
        )}

        <div className="space-y-6">
          {Array.isArray(sections) && sections.map((s, i) => (
            <section key={i} className="bg-card border rounded-2xl p-6">
              <h2 className="font-semibold text-lg mb-2">{kind === 'howItWorks' ? `${i + 1}. ` : ''}{s.title}</h2>
              <p className="text-sm text-muted-foreground leading-relaxed whitespace-pre-line">{s.body}</p>
            </section>
          ))}
        </div>

        {kind === 'howItWorks' && (
          <div className="mt-10 text-center">
            <Button asChild size="lg" className="rounded-full gap-2">
              <Link href={user ? '/dashboard' : '/signup'}>{user ? t('home.goToDashboard') : t('home.getStarted')}<ArrowRight className="w-4 h-4 rtl-flip" aria-hidden /></Link>
            </Button>
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
}
