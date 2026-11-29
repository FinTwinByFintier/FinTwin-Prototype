import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { Link } from 'wouter';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, BadgeCheck, Building2, CheckCircle2, Circle, CreditCard, Database, ShieldCheck, UserCog } from 'lucide-react';
import { Navbar } from '@/components/layout/Navbar';
import { Footer } from '@/components/layout/Footer';
import { Button } from '@/components/ui/button';
import { DemoBadge } from '@/components/common/DemoBadge';
import { ErrorState, LoadingState } from '@/components/common/QueryState';
import { BusinessSection } from '@/components/profile/BusinessSection';
import { RegistrationSection } from '@/components/profile/RegistrationSection';
import { AccountSection } from '@/components/profile/AccountSection';
import { BillingSection } from '@/components/profile/BillingSection';
import { ConsentsSection } from '@/components/profile/ConsentsSection';
import { ConnectedDataSection } from '@/components/profile/ConnectedDataSection';
import { DeleteAccountDialog } from '@/components/profile/DeleteAccountDialog';
import { sectorLabel } from '@/components/profile/labels';
import { useAuth } from '@/context/AuthContext';
import { api, qk } from '@/lib/api';
import { cn } from '@/lib/utils';

type Tab = 'business' | 'account' | 'billing' | 'consents' | 'data';
const TABS: { id: Tab; icon: typeof Building2 }[] = [
  { id: 'business', icon: Building2 },
  { id: 'account', icon: UserCog },
  { id: 'billing', icon: CreditCard },
  { id: 'consents', icon: ShieldCheck },
  { id: 'data', icon: Database },
];

function tabFromHash(hash: string): Tab {
  const h = hash.replace(/^#/, '');
  if (h === 'account' || h === 'billing' || h === 'consents' || h === 'data') return h;
  return 'business'; // '#business', '#registration' and no hash
}

export default function Profile() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const profileQ = useQuery({ queryKey: qk.profile, queryFn: api.profile });
  const [tab, setTab] = useState<Tab>(() => tabFromHash(window.location.hash));
  const [deleteOpen, setDeleteOpen] = useState(false);

  // Follow hash changes (e.g. /profile#registration links from locks elsewhere).
  useEffect(() => {
    const onHash = () => setTab(tabFromHash(window.location.hash));
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  // Scroll to the registration section once the data is on screen.
  const loaded = !!profileQ.data;
  useEffect(() => {
    if (!loaded || window.location.hash !== '#registration') return;
    const id = window.setTimeout(() => document.getElementById('registration')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
    return () => window.clearTimeout(id);
  }, [loaded]);

  const selectTab = (next: Tab) => {
    setTab(next);
    try { window.history.replaceState(window.history.state, '', `${window.location.pathname}${window.location.search}#${next}`); } catch { /* ignore */ }
  };

  const view = profileQ.data;
  const p = view?.profile;

  return (
    <div className="min-h-screen flex flex-col font-sans bg-background">
      <Navbar />
      <main id="main" className="flex-grow container mx-auto px-4 py-6 sm:py-8 max-w-3xl">
        <Button variant="ghost" size="sm" className="gap-1.5 text-muted-foreground -ms-2 mb-3" asChild>
          <Link href="/dashboard"><ArrowLeft className="w-4 h-4 rtl-flip" aria-hidden />{t('prof.back')}</Link>
        </Button>
        <h1 className="text-2xl font-bold mb-5">{t('prof.pageTitle')}</h1>

        {profileQ.isLoading ? <LoadingState /> : profileQ.isError || !view || !p ? (
          <div className="bg-card border rounded-3xl"><ErrorState onRetry={() => profileQ.refetch()} /></div>
        ) : (
          <>
            <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="bg-card border rounded-3xl p-5 sm:p-6 mb-6 flex items-center gap-4 sm:gap-5">
              <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-primary/10 flex items-center justify-center shrink-0" aria-hidden>
                <span className="text-primary font-bold text-2xl">{(p.businessName || user?.name || 'F').trim().charAt(0).toUpperCase()}</span>
              </div>
              <div className="min-w-0">
                <p className="font-bold text-lg sm:text-xl break-words">{p.businessName || t('prof.yourBusiness')}</p>
                <p className="text-sm text-muted-foreground mt-0.5">
                  {[p.sector ? sectorLabel(t, p.sector) : null, view.classification ? t(`classification.${view.classification.category}`) : null].filter(Boolean).join(' · ')}
                </p>
                <p className="text-xs font-medium mt-1 flex items-center gap-1.5 flex-wrap">
                  {p.registryVerified ? (
                    <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400"><BadgeCheck className="w-3.5 h-3.5" aria-hidden />{t('prof.status.verified')}<DemoBadge className="ms-1" /></span>
                  ) : p.isRegistered ? (
                    <span className="inline-flex items-center gap-1 text-muted-foreground"><CheckCircle2 className="w-3.5 h-3.5" aria-hidden />{t('prof.status.registered')}</span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-muted-foreground"><Circle className="w-3.5 h-3.5" aria-hidden />{t('prof.status.unregistered')}</span>
                  )}
                </p>
              </div>
            </motion.div>

            <div role="tablist" aria-label={t('prof.tabsAria')} className="flex flex-wrap gap-1.5 mb-6">
              {TABS.map(({ id, icon: Icon }) => (
                <button
                  key={id}
                  id={`prof-tab-${id}`}
                  role="tab"
                  type="button"
                  aria-selected={tab === id}
                  aria-controls={`prof-panel-${id}`}
                  onClick={() => selectTab(id)}
                  className={cn(
                    'flex items-center gap-1.5 px-4 py-2 rounded-full text-sm font-medium whitespace-nowrap transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    tab === id ? 'bg-primary text-primary-foreground shadow-sm' : 'bg-muted/50 text-muted-foreground hover:bg-muted hover:text-foreground',
                  )}
                >
                  <Icon className="w-3.5 h-3.5" aria-hidden />
                  {t(`prof.tabs.${id}`)}
                </button>
              ))}
            </div>

            <motion.div
              key={tab}
              id={`prof-panel-${tab}`}
              role="tabpanel"
              aria-labelledby={`prof-tab-${tab}`}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.15 }}
              className="space-y-5"
            >
              {tab === 'business' && (
                <>
                  <BusinessSection view={view} />
                  <RegistrationSection view={view} />
                </>
              )}
              {tab === 'account' && <AccountSection onDelete={() => setDeleteOpen(true)} />}
              {tab === 'billing' && <BillingSection />}
              {tab === 'consents' && <ConsentsSection onOfferDelete={() => setDeleteOpen(true)} />}
              {tab === 'data' && <ConnectedDataSection />}
            </motion.div>
          </>
        )}
      </main>
      <Footer />
      <DeleteAccountDialog open={deleteOpen} onOpenChange={setDeleteOpen} />
    </div>
  );
}
