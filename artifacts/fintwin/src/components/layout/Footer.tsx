import { Link } from 'wouter';
import { useTranslation } from 'react-i18next';
import { Logo } from '@/components/common/Logo';
import { useAuth } from '@/context/AuthContext';

export function Footer() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const linkCls = 'hover:text-foreground transition-colors rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

  return (
    <footer className="w-full border-t bg-card text-card-foreground">
      <div className="container mx-auto px-4 py-12">
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-8">
          <div className="sm:col-span-2">
            <Link href={user ? '/dashboard' : '/'} className="inline-block mb-4" aria-label={t('nav.homeAria')}>
              <Logo height={28} />
            </Link>
            <p className="text-muted-foreground text-sm max-w-sm mb-6">{t('footer.tagline')}</p>
            <div className="text-xs font-medium px-3 py-1 bg-muted text-muted-foreground rounded-full inline-block">{t('footer.badge')}</div>
          </div>
          <div>
            <h2 className="font-medium mb-4 text-base">{t('footer.platformTitle')}</h2>
            <ul className="space-y-2 text-sm text-muted-foreground">
              <li><Link href="/how-it-works" className={linkCls}>{t('footer.howItWorks')}</Link></li>
              <li><Link href="/security" className={linkCls}>{t('footer.dataSecurity')}</Link></li>
              <li><Link href="/integrations" className={linkCls}>{t('footer.supportedIntegrations')}</Link></li>
              <li><Link href="/investor-discovery" className={linkCls}>{t('footer.futureVision')}</Link></li>
            </ul>
          </div>
          <div>
            <h2 className="font-medium mb-4 text-base">{t('footer.legalTitle')}</h2>
            <ul className="space-y-2 text-sm text-muted-foreground">
              <li><Link href="/terms" className={linkCls}>{t('footer.terms')}</Link></li>
              <li><Link href="/privacy" className={linkCls}>{t('footer.privacyPolicy')}</Link></li>
            </ul>
          </div>
        </div>
        <div className="mt-12 pt-8 border-t text-center text-sm text-muted-foreground">
          {t('footer.copyright', { year: new Date().getFullYear() })}
        </div>
      </div>
    </footer>
  );
}
