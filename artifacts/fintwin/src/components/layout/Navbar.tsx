import { useState } from 'react';
import { Link, useLocation } from 'wouter';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { ChevronDown, CreditCard, Crown, LogOut, Menu, Moon, RotateCcw, Sun, User as UserIcon, FileEdit, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { cn } from '@/lib/utils';
import { useLanguage } from '@/context/LanguageContext';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import { Logo } from '@/components/common/Logo';
import { api } from '@/lib/api';
import { useToast } from '@/hooks/use-toast';

const APP_LINKS = [
  { href: '/', key: 'home' },
  { href: '/dashboard', key: 'dashboard' },
  { href: '/simulation', key: 'simulation' },
  { href: '/loans', key: 'loans' },
] as const;

export function Navbar() {
  const [location, setLocation] = useLocation();
  const { t } = useTranslation();
  const { lang, toggleLanguage } = useLanguage();
  const { theme, toggleTheme } = useTheme();
  const { user, logout } = useAuth();
  const qc = useQueryClient();
  const { toast } = useToast();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetting, setResetting] = useState(false);

  const brandHref = user ? '/dashboard' : '/';
  const isActive = (href: string) => (href === '/' ? location === '/' : location === href || location.startsWith(`${href}/`));
  const links = user ? APP_LINKS : APP_LINKS.filter((l) => l.href === '/');

  const handleLogout = async () => {
    // Leave the protected page first (a public page) so it neither refetches without a
    // session nor bounces to /login?next=…; then end the session and show the login page.
    setMobileOpen(false);
    setLocation('/');
    await logout();
    setLocation('/login');
  };

  const handleReset = async () => {
    setResetting(true);
    try {
      await api.resetDemo();
      await qc.invalidateQueries();
      toast({ title: t('nav.resetDone') });
      setConfirmReset(false);
      setLocation('/dashboard');
    } catch {
      toast({ title: t('ui.errorGeneric'), variant: 'destructive' });
    } finally {
      setResetting(false);
    }
  };

  // Profile → Billing & usage tab. The Profile page follows hash changes, so signal one.
  const openBilling = () => {
    setLocation('/profile#billing');
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  };

  const langLabel = lang === 'en' ? 'عربي' : 'English';

  return (
    <header className="sticky top-0 z-50 w-full border-b bg-background/85 backdrop-blur-md">
      <div className="container mx-auto px-4 h-16 flex items-center justify-between gap-3">
        <div className="flex items-center gap-6 min-w-0">
          <Link href={brandHref} className="flex items-center shrink-0 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label={t('nav.homeAria')}>
            <Logo responsive height={32} />
          </Link>
          <nav className="hidden md:flex items-center gap-1 text-sm font-medium" aria-label={t('nav.mainAria')}>
            {links.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                aria-current={isActive(l.href) ? 'page' : undefined}
                className={cn(
                  'px-3 py-1.5 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  isActive(l.href) ? 'bg-primary/15 text-foreground font-semibold' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {t(`nav.link.${l.key}`)}
              </Link>
            ))}
            {!user && (
              <Link href="/how-it-works" aria-current={location === '/how-it-works' ? 'page' : undefined}
                className={cn('px-3 py-1.5 rounded-full transition-colors', location === '/how-it-works' ? 'bg-primary/15 text-foreground font-semibold' : 'text-muted-foreground hover:text-foreground')}>
                {t('nav.howItWorks')}
              </Link>
            )}
          </nav>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={toggleLanguage}
            aria-label={t('lang.switchAriaLabel')}
            className="text-xs font-semibold px-3 py-1.5 rounded-full border border-border text-muted-foreground hover:text-foreground hover:border-foreground/30 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {langLabel}
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? t('nav.lightMode') : t('nav.darkMode')}
            className="p-2 rounded-full text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          {user ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="gap-1.5 px-2 max-w-[11rem]">
                  <span className="w-7 h-7 rounded-full bg-primary/20 text-foreground flex items-center justify-center text-xs font-bold shrink-0">
                    {(user.name || user.email).slice(0, 1).toUpperCase()}
                  </span>
                  <span className="hidden sm:inline truncate text-sm">{user.name || user.email}</span>
                  <ChevronDown className="w-3.5 h-3.5 opacity-60" aria-hidden />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel className="text-xs font-normal text-muted-foreground truncate">{user.email}</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => setLocation('/profile')}><UserIcon className="w-4 h-4 me-2" />{t('nav.profile')}</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setLocation('/onboarding/review')}><FileEdit className="w-4 h-4 me-2" />{t('nav.editFinancial')}</DropdownMenuItem>
                <DropdownMenuItem onSelect={openBilling}><CreditCard className="w-4 h-4 me-2" />{t('nav.billing')}</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setLocation('/plans')}><Crown className="w-4 h-4 me-2" />{t('nav.plans')}</DropdownMenuItem>
                {user.isDemo && (
                  <DropdownMenuItem onSelect={() => setConfirmReset(true)}><RotateCcw className="w-4 h-4 me-2" />{t('nav.resetDemo')}</DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={handleLogout} className="text-destructive focus:text-destructive"><LogOut className="w-4 h-4 me-2" />{t('nav.logout')}</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <>
              <Button variant="ghost" asChild className="hidden sm:inline-flex"><Link href="/login">{t('nav.login')}</Link></Button>
              <Button asChild className="hidden sm:inline-flex"><Link href="/signup">{t('nav.getStarted')}</Link></Button>
            </>
          )}

          <button
            type="button"
            className="md:hidden p-2 rounded-full text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label={mobileOpen ? t('nav.closeMenu') : t('nav.openMenu')}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((o) => !o)}
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <nav className="md:hidden border-t bg-background px-4 py-3 space-y-1" aria-label={t('nav.mainAria')}>
          {links.map((l) => (
            <Link key={l.href} href={l.href} onClick={() => setMobileOpen(false)} aria-current={isActive(l.href) ? 'page' : undefined}
              className={cn('block px-3 py-2 rounded-lg text-sm', isActive(l.href) ? 'bg-primary/15 font-semibold' : 'text-muted-foreground')}>
              {t(`nav.link.${l.key}`)}
            </Link>
          ))}
          {!user && (
            <>
              <Link href="/how-it-works" onClick={() => setMobileOpen(false)} className="block px-3 py-2 rounded-lg text-sm text-muted-foreground">{t('nav.howItWorks')}</Link>
              <Link href="/login" onClick={() => setMobileOpen(false)} className="block px-3 py-2 rounded-lg text-sm text-muted-foreground">{t('nav.login')}</Link>
              <Link href="/signup" onClick={() => setMobileOpen(false)} className="block px-3 py-2 rounded-lg text-sm font-semibold">{t('nav.getStarted')}</Link>
            </>
          )}
        </nav>
      )}

      <AlertDialog open={confirmReset} onOpenChange={setConfirmReset}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('nav.resetConfirmTitle')}</AlertDialogTitle>
            <AlertDialogDescription>{t('nav.resetConfirmBody')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('ui.cancel')}</AlertDialogCancel>
            <AlertDialogAction onClick={(e) => { e.preventDefault(); void handleReset(); }} disabled={resetting}>{t('nav.resetDemo')}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </header>
  );
}
