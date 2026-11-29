import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link } from 'wouter';
import { Crown, Eye, EyeOff, Info, Loader2, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { useAuth } from '@/context/AuthContext';
import { useLanguage } from '@/context/LanguageContext';
import { useToast } from '@/hooks/use-toast';
import { api, qk, type Me, type User } from '@/lib/api';
import { SectionCard, useApiErrorMessage } from './shared';

function PasswordInput({ id, value, onChange, autoComplete, describedBy }: { id: string; value: string; onChange: (v: string) => void; autoComplete: string; describedBy?: string }) {
  const { t } = useTranslation();
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Input id={id} type={show ? 'text' : 'password'} value={value} onChange={(e) => onChange(e.target.value)} autoComplete={autoComplete}
        className="h-11 pe-11" dir="ltr" aria-describedby={describedBy} />
      <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? t('prof.account.hidePassword') : t('prof.account.showPassword')}
        className="absolute inset-y-0 end-0 px-3 flex items-center text-muted-foreground hover:text-foreground rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        {show ? <EyeOff className="w-4 h-4" aria-hidden /> : <Eye className="w-4 h-4" aria-hidden />}
      </button>
    </div>
  );
}

function SubBlock({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="border-t pt-5 first:border-t-0 first:pt-0">
      <h3 className="text-sm font-semibold mb-3">{title}</h3>
      {children}
    </div>
  );
}

function useSetUser() {
  const qc = useQueryClient();
  return (user: User) => {
    const me = qc.getQueryData<Me | null>(qk.me);
    if (me) qc.setQueryData<Me | null>(qk.me, (old) => (old ? { ...old, user } : old));
    void qc.invalidateQueries({ queryKey: qk.me });
  };
}

/** Name, email, language, password, plan and the delete-account entry point. */
export function AccountSection({ onDelete }: { onDelete: () => void }) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const { user } = useAuth();
  const { lang, setLanguage } = useLanguage();
  const setUser = useSetUser();
  const errMsg = useApiErrorMessage();
  const isDemo = !!user?.isDemo;

  /* Name */
  const [name, setName] = useState(user?.name ?? '');
  useEffect(() => { setName(user?.name ?? ''); }, [user?.name]);
  const [nameErr, setNameErr] = useState<string | null>(null);
  const nameM = useMutation({
    mutationFn: () => api.updateAccount({ name: name.trim() }),
    onSuccess: ({ user: u }) => { setUser(u); setNameErr(null); toast({ title: t('prof.account.nameSaved') }); },
    onError: (e) => setNameErr(errMsg(e)),
  });
  const submitName = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) { setNameErr(t('prof.errors.nameRequired')); return; }
    nameM.mutate();
  };

  /* Email */
  const [email, setEmail] = useState('');
  const [emailPw, setEmailPw] = useState('');
  const [emailErr, setEmailErr] = useState<string | null>(null);
  const emailM = useMutation({
    mutationFn: () => api.updateAccount({ email: email.trim(), currentPassword: emailPw }),
    onSuccess: ({ user: u }) => { setUser(u); setEmail(''); setEmailPw(''); setEmailErr(null); toast({ title: t('prof.account.emailSaved') }); },
    onError: (e) => setEmailErr(errMsg(e)),
  });
  const submitEmail = (e: FormEvent) => {
    e.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) { setEmailErr(t('prof.errors.invalid_email')); return; }
    if (!emailPw) { setEmailErr(t('prof.errors.currentRequired')); return; }
    emailM.mutate();
  };

  /* Password */
  const [curPw, setCurPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [pwErr, setPwErr] = useState<string | null>(null);
  const pwM = useMutation({
    mutationFn: () => api.updateAccount({ currentPassword: curPw, newPassword: newPw }),
    onSuccess: ({ user: u }) => { setUser(u); setCurPw(''); setNewPw(''); setPwErr(null); toast({ title: t('prof.account.passwordSaved') }); },
    onError: (e) => setPwErr(errMsg(e)),
  });
  const submitPw = (e: FormEvent) => {
    e.preventDefault();
    if (!curPw) { setPwErr(t('prof.errors.currentRequired')); return; }
    if (newPw.length < 8) { setPwErr(t('prof.errors.passwordShort')); return; }
    pwM.mutate();
  };

  const changeLanguage = (v: string) => {
    const next = v === 'ar' ? 'ar' : 'en';
    if (next === lang) return;
    setLanguage(next);
    toast({ title: t('prof.account.languageSaved', { lng: next }) });
  };

  const plan = user?.plan ?? 'free';

  return (
    <div className="space-y-5">
      <SectionCard title={t('prof.account.title')}>
        <div className="space-y-5">
          <SubBlock title={t('prof.account.name')}>
            <form onSubmit={submitName} className="flex flex-col sm:flex-row gap-3 sm:items-start" noValidate>
              <div className="flex-grow space-y-1.5">
                <Label htmlFor="acc-name" className="sr-only">{t('prof.account.name')}</Label>
                <Input id="acc-name" value={name} onChange={(e) => { setName(e.target.value); setNameErr(null); }} maxLength={120} autoComplete="name" className="h-11"
                  aria-invalid={!!nameErr} aria-describedby={nameErr ? 'acc-name-err' : undefined} />
                {nameErr && <p id="acc-name-err" role="alert" className="text-xs text-destructive">{nameErr}</p>}
              </div>
              <Button type="submit" variant="outline" className="h-11" disabled={nameM.isPending || name.trim() === (user?.name ?? '')}>
                {nameM.isPending && <Loader2 className="w-4 h-4 me-2 animate-spin" aria-hidden />}{t('prof.account.saveName')}
              </Button>
            </form>
          </SubBlock>

          <SubBlock title={t('prof.account.language')}>
            <RadioGroup value={lang} onValueChange={changeLanguage} className="flex flex-wrap gap-3" aria-label={t('prof.account.language')}>
              {(['en', 'ar'] as const).map((l) => (
                <Label key={l} htmlFor={`acc-lang-${l}`} className="flex items-center gap-2 rounded-xl border px-4 py-2.5 cursor-pointer has-[:checked]:border-primary has-[:checked]:bg-primary/5">
                  <RadioGroupItem id={`acc-lang-${l}`} value={l} />
                  <span lang={l}>{l === 'en' ? t('prof.account.langEn') : t('prof.account.langAr')}</span>
                </Label>
              ))}
            </RadioGroup>
            <p className="text-xs text-muted-foreground mt-2">{t('prof.account.languageHelp')}</p>
          </SubBlock>

          <SubBlock title={t('prof.account.emailTitle')}>
            <p className="text-sm mb-3"><span className="text-muted-foreground">{t('prof.account.currentEmail')}: </span><span className="font-medium break-all" dir="ltr">{user?.email}</span></p>
            {isDemo && <p className="text-xs text-muted-foreground flex items-start gap-1.5 mb-3"><Info className="w-3.5 h-3.5 mt-0.5 shrink-0" aria-hidden />{t('prof.account.demoNote')}</p>}
            <form onSubmit={submitEmail} className="space-y-3" noValidate>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="acc-email">{t('prof.account.newEmail')}</Label>
                  <Input id="acc-email" type="email" value={email} onChange={(e) => { setEmail(e.target.value); setEmailErr(null); }} autoComplete="email" dir="ltr" className="h-11" disabled={isDemo} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="acc-email-pw">{t('prof.account.currentPassword')}</Label>
                  <PasswordInput id="acc-email-pw" value={emailPw} onChange={(v) => { setEmailPw(v); setEmailErr(null); }} autoComplete="current-password" describedBy="acc-email-help" />
                </div>
              </div>
              <p id="acc-email-help" className="text-xs text-muted-foreground">{t('prof.account.emailHelp')}</p>
              {emailErr && <p role="alert" className="text-sm text-destructive">{emailErr}</p>}
              <Button type="submit" variant="outline" disabled={isDemo || emailM.isPending || !email.trim()}>
                {emailM.isPending && <Loader2 className="w-4 h-4 me-2 animate-spin" aria-hidden />}{t('prof.account.saveEmail')}
              </Button>
            </form>
          </SubBlock>

          <SubBlock title={t('prof.account.passwordTitle')}>
            <form onSubmit={submitPw} className="space-y-3" noValidate>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="acc-cur-pw">{t('prof.account.currentPassword')}</Label>
                  <PasswordInput id="acc-cur-pw" value={curPw} onChange={(v) => { setCurPw(v); setPwErr(null); }} autoComplete="current-password" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="acc-new-pw">{t('prof.account.newPassword')}</Label>
                  <PasswordInput id="acc-new-pw" value={newPw} onChange={(v) => { setNewPw(v); setPwErr(null); }} autoComplete="new-password" describedBy="acc-new-pw-help" />
                  <p id="acc-new-pw-help" className="text-xs text-muted-foreground">{t('prof.account.newPasswordHelp')}</p>
                </div>
              </div>
              {pwErr && <p role="alert" className="text-sm text-destructive">{pwErr}</p>}
              <Button type="submit" variant="outline" disabled={isDemo || pwM.isPending || !curPw || !newPw}>
                {pwM.isPending && <Loader2 className="w-4 h-4 me-2 animate-spin" aria-hidden />}{t('prof.account.savePassword')}
              </Button>
            </form>
          </SubBlock>
        </div>
      </SectionCard>

      <SectionCard title={t('prof.account.planTitle')}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-primary/15 text-primary flex items-center justify-center shrink-0" aria-hidden><Crown className="w-5 h-5" /></div>
            <div>
              <p className="font-semibold">{t(`prof.account.plan.${plan}`)}</p>
              <p className="text-xs text-muted-foreground">{plan === 'premium' ? t('prof.account.premiumBody') : t('prof.account.freeBody')}</p>
            </div>
          </div>
          {plan !== 'premium' && (
            <Button asChild><Link href="/simulation?upgrade=1">{t('prof.account.upgrade')}</Link></Button>
          )}
        </div>
      </SectionCard>

      <SectionCard title={t('prof.delete.title')} className="border-destructive/30">
        <p className="text-sm text-muted-foreground mb-4">{t('prof.delete.body')}</p>
        {isDemo && <p className="text-xs text-muted-foreground mb-3 flex items-start gap-1.5"><Info className="w-3.5 h-3.5 mt-0.5 shrink-0" aria-hidden />{t('prof.delete.demo')}</p>}
        <Button variant="destructive" onClick={onDelete} className="gap-2">
          <Trash2 className="w-4 h-4" aria-hidden />{t('prof.delete.button')}
        </Button>
      </SectionCard>
    </div>
  );
}
