import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useLocation, useSearch } from 'wouter';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { ArrowRight, Eye, EyeOff, KeyRound, Loader2, LogIn, Mail, ShieldCheck, UserPlus, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { Navbar } from '@/components/layout/Navbar';
import { Footer } from '@/components/layout/Footer';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { DemoBadge } from '@/components/common/DemoBadge';
import { api, ApiError, type Me } from '@/lib/api';
import { useAuth, homeFor } from '@/context/AuthContext';
import { useLanguage } from '@/context/LanguageContext';

/* Email + password auth, the simulated Sanad sign-in, and the demo
   forgot/reset password flow. */

function useNext(): string | null {
  const search = useSearch();
  const next = new URLSearchParams(search).get('next');
  // Only allow same-app relative paths.
  return next && next.startsWith('/') && !next.startsWith('//') ? next : null;
}

function AuthShell({ icon, title, subtitle, children, footer }: { icon: ReactNode; title: string; subtitle?: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="min-h-screen flex flex-col font-sans bg-background">
      <Navbar />
      <main id="main" className="flex-grow flex items-center justify-center px-4 py-12 sm:py-16">
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="max-w-md w-full">
          <div className="bg-card border rounded-3xl p-6 sm:p-8 shadow-sm">
            <div className="flex flex-col items-center text-center mb-6">
              <div className="w-14 h-14 rounded-full bg-primary/15 text-primary flex items-center justify-center mb-4" aria-hidden>{icon}</div>
              <h1 className="text-2xl font-bold">{title}</h1>
              {subtitle && <p className="text-sm text-muted-foreground mt-1.5">{subtitle}</p>}
            </div>
            {children}
          </div>
          {footer && <div className="text-center text-sm text-muted-foreground mt-6">{footer}</div>}
        </motion.div>
      </main>
      <Footer />
    </div>
  );
}

function PasswordInput({ id, value, onChange, autoComplete, describedBy }: { id: string; value: string; onChange: (v: string) => void; autoComplete: string; describedBy?: string }) {
  const { t } = useTranslation();
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Input id={id} type={show ? 'text' : 'password'} value={value} onChange={(e) => onChange(e.target.value)} autoComplete={autoComplete}
        className="h-11 pe-11" aria-describedby={describedBy} dir="ltr" />
      <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? t('auth.hidePassword') : t('auth.showPassword')}
        className="absolute inset-y-0 end-0 px-3 flex items-center text-muted-foreground hover:text-foreground rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
      </button>
    </div>
  );
}

function errorText(e: unknown, t: (k: string) => string): string {
  if (e instanceof ApiError) {
    const key = `auth.error.${e.code}`;
    const tr = t(key);
    return tr !== key ? tr : e.message;
  }
  return t('ui.errorGeneric');
}

function SanadButton({ next }: { next: string | null }) {
  const { t } = useTranslation();
  return (
    <Button asChild variant="outline" className="w-full h-auto min-h-11 py-2 gap-2 whitespace-normal text-center">
      <Link href={`/sanad-demo${next ? `?next=${encodeURIComponent(next)}` : ''}`}>
        <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden />
        <span>{t('auth.continueSanad')}</span>
      </Link>
    </Button>
  );
}

function Divider() {
  const { t } = useTranslation();
  return (
    <div className="flex items-center gap-3 my-5 text-xs text-muted-foreground">
      <span className="h-px flex-1 bg-border" />{t('auth.or')}<span className="h-px flex-1 bg-border" />
    </div>
  );
}

/** Redirect signed-in visitors away from auth screens. */
function useRedirectIfSignedIn(next: string | null) {
  const { me, loading } = useAuth();
  const [, setLocation] = useLocation();
  useEffect(() => {
    if (!loading && me) setLocation(next ?? homeFor(me), { replace: true });
  }, [loading, me, next, setLocation]);
}

export function Login() {
  const { t } = useTranslation();
  const next = useNext();
  const { setSession } = useAuth();
  const [, setLocation] = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useRedirectIfSignedIn(next);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!email.trim() || !password) { setError(t('auth.error.missing')); return; }
    setBusy(true);
    try {
      const me = await api.login({ email, password });
      setSession(me);
      setLocation(next ?? homeFor(me), { replace: true });
    } catch (err) {
      setError(errorText(err, t));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell icon={<LogIn className="w-6 h-6" />} title={t('auth.login.title')} subtitle={t('auth.login.subtitle')}
      footer={<>{t('auth.login.noAccount')} <Link href={`/signup${next ? `?next=${encodeURIComponent(next)}` : ''}`} className="text-foreground font-semibold underline-offset-2 hover:underline">{t('auth.login.createOne')}</Link></>}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <div className="space-y-1.5">
          <Label htmlFor="login-email">{t('auth.email')}</Label>
          <Input id="login-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" className="h-11" dir="ltr" />
        </div>
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="login-password">{t('auth.password')}</Label>
            <Link href="/forgot-password" className="text-xs text-muted-foreground hover:text-foreground underline-offset-2 hover:underline">{t('auth.forgot')}</Link>
          </div>
          <PasswordInput id="login-password" value={password} onChange={setPassword} autoComplete="current-password" />
        </div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <Button type="submit" className="w-full h-11 gap-2" disabled={busy}>
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : null}{t('auth.login.submit')}
        </Button>
      </form>
      <Divider />
      <SanadButton next={next} />
    </AuthShell>
  );
}

export function Signup() {
  const { t } = useTranslation();
  const next = useNext();
  const { setSession } = useAuth();
  const { lang } = useLanguage();
  const [, setLocation] = useLocation();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useRedirectIfSignedIn(next);
  const tooShort = password.length > 0 && password.length < 8;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) { setError(t('auth.error.invalid_email')); return; }
    if (password.length < 8) { setError(t('auth.passwordRule')); return; }
    setBusy(true);
    try {
      const me = await api.register({ email: email.trim(), password, name: name.trim(), language: lang });
      setSession(me);
      setLocation(next ?? '/onboarding', { replace: true });
    } catch (err) {
      setError(errorText(err, t));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell icon={<UserPlus className="w-6 h-6" />} title={t('auth.signup.title')} subtitle={t('auth.signup.subtitle')}
      footer={<>{t('auth.signup.haveAccount')} <Link href="/login" className="text-foreground font-semibold underline-offset-2 hover:underline">{t('auth.signup.login')}</Link></>}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <div className="space-y-1.5">
          <Label htmlFor="su-name">{t('auth.name')} <span className="text-muted-foreground font-normal">({t('ui.optional')})</span></Label>
          <Input id="su-name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" className="h-11" maxLength={120} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="su-email">{t('auth.email')}</Label>
          <Input id="su-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" className="h-11" dir="ltr" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="su-password">{t('auth.password')}</Label>
          <PasswordInput id="su-password" value={password} onChange={setPassword} autoComplete="new-password" describedBy="su-pw-help" />
          <p id="su-pw-help" className={tooShort ? 'text-xs text-destructive' : 'text-xs text-muted-foreground'}>{t('auth.passwordRule')}</p>
        </div>
        <p className="text-xs text-muted-foreground">{t('auth.signup.noThirdParty')}</p>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <Button type="submit" className="w-full h-11 gap-2" disabled={busy}>
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : null}{t('auth.signup.submit')}<ArrowRight className="w-4 h-4 rtl-flip" aria-hidden />
        </Button>
      </form>
      <Divider />
      <SanadButton next={next} />
    </AuthShell>
  );
}

/** Simulated Sanad screen — collects nothing and signs into the shared demo account. */
export function SanadDemo() {
  const { t } = useTranslation();
  const next = useNext();
  const { setSession } = useAuth();
  const [, setLocation] = useLocation();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const approve = async () => {
    setBusy(true);
    setError('');
    try {
      const me: Me = await api.sanadDemo();
      setSession(me);
      setLocation(next ?? homeFor(me), { replace: true });
    } catch (err) {
      setError(errorText(err, t));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell icon={<ShieldCheck className="w-6 h-6" />} title={t('auth.sanad.title')} subtitle={t('auth.sanad.subtitle')}>
      <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 mb-5 flex gap-3">
        <AlertTriangle className="w-5 h-5 text-amber-700 dark:text-amber-300 shrink-0" aria-hidden />
        <div className="text-sm">
          <p className="font-semibold text-amber-900 dark:text-amber-200 flex items-center gap-2">{t('auth.sanad.warning')} <DemoBadge /></p>
          <p className="text-amber-900/80 dark:text-amber-200/80 mt-1">{t('auth.sanad.explain')}</p>
        </div>
      </div>
      <ul className="text-sm space-y-2 mb-6">
        {(['scope1', 'scope2', 'scope3'] as const).map((k) => (
          <li key={k} className="flex gap-2"><CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" aria-hidden />{t(`auth.sanad.${k}`)}</li>
        ))}
      </ul>
      {error && <p role="alert" className="text-sm text-destructive mb-3">{error}</p>}
      <div className="flex flex-col-reverse sm:flex-row gap-3">
        <Button variant="ghost" className="sm:flex-1" onClick={() => window.history.length > 1 ? window.history.back() : setLocation('/login')}>{t('ui.cancel')}</Button>
        <Button className="sm:flex-1 gap-2" onClick={approve} disabled={busy}>
          {busy && <Loader2 className="w-4 h-4 animate-spin" />}{t('auth.sanad.approve')}
        </Button>
      </div>
    </AuthShell>
  );
}

export function ForgotPassword() {
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ path: string | null; minutes: number } | null>(null);
  const [error, setError] = useState('');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!email.trim()) { setError(t('auth.error.missing')); return; }
    setBusy(true);
    try {
      const r = await api.forgotPassword(email.trim());
      setDone({ path: r.demoResetPath, minutes: r.expiresInMinutes });
    } catch (err) {
      setError(errorText(err, t));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell icon={<Mail className="w-6 h-6" />} title={t('auth.forgotPage.title')} subtitle={t('auth.forgotPage.subtitle')}
      footer={<Link href="/login" className="text-foreground font-semibold underline-offset-2 hover:underline">{t('auth.backToLogin')}</Link>}>
      {done ? (
        <div className="space-y-4">
          <p className="text-sm">{done.path ? t('auth.forgotPage.sent') : t('auth.forgotPage.noEmail')}</p>
          {done.path && (
            <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 space-y-2">
              <p className="text-sm font-semibold flex items-center gap-2">{t('auth.forgotPage.demoLabel')} <DemoBadge /></p>
              <Link href={done.path} className="block text-sm font-medium text-foreground underline break-all" dir="ltr">{window.location.origin}{done.path}</Link>
              <p className="text-xs text-muted-foreground">{t('auth.forgotPage.expiry', { minutes: done.minutes })}</p>
            </div>
          )}
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="fp-email">{t('auth.email')}</Label>
            <Input id="fp-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" className="h-11" dir="ltr" />
          </div>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <Button type="submit" className="w-full h-11 gap-2" disabled={busy}>{busy && <Loader2 className="w-4 h-4 animate-spin" />}{t('auth.forgotPage.submit')}</Button>
        </form>
      )}
    </AuthShell>
  );
}

export function ResetPassword() {
  const { t } = useTranslation();
  const search = useSearch();
  const token = useMemo(() => new URLSearchParams(search).get('token') ?? '', [search]);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (password.length < 8) { setError(t('auth.passwordRule')); return; }
    setBusy(true);
    try {
      await api.resetPassword(token, password);
      setDone(true);
    } catch (err) {
      setError(errorText(err, t));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell icon={<KeyRound className="w-6 h-6" />} title={t('auth.resetPage.title')} subtitle={t('auth.resetPage.subtitle')}
      footer={<Link href="/login" className="text-foreground font-semibold underline-offset-2 hover:underline">{t('auth.backToLogin')}</Link>}>
      {!token ? (
        <p role="alert" className="text-sm text-destructive">{t('auth.error.invalid_or_expired')}</p>
      ) : done ? (
        <div className="space-y-4 text-center">
          <p className="text-sm">{t('auth.resetPage.done')}</p>
          <Button asChild className="w-full h-11"><Link href="/login">{t('auth.login.submit')}</Link></Button>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="rp-password">{t('auth.newPassword')}</Label>
            <PasswordInput id="rp-password" value={password} onChange={setPassword} autoComplete="new-password" describedBy="rp-help" />
            <p id="rp-help" className="text-xs text-muted-foreground">{t('auth.passwordRule')}</p>
          </div>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <Button type="submit" className="w-full h-11 gap-2" disabled={busy}>{busy && <Loader2 className="w-4 h-4 animate-spin" />}{t('auth.resetPage.submit')}</Button>
        </form>
      )}
    </AuthShell>
  );
}
