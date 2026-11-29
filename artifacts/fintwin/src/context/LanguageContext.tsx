import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import i18n, { applyDocumentLanguage } from '@/i18n';
import { api, qk, type Me } from '@/lib/api';

type Lang = 'en' | 'ar';

interface LanguageContextValue {
  lang: Lang;
  isRTL: boolean;
  setLanguage: (l: Lang) => void;
  toggleLanguage: () => void;
}

const LanguageContext = createContext<LanguageContextValue>({
  lang: 'en', isRTL: false, setLanguage: () => {}, toggleLanguage: () => {},
});

export function LanguageProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [lang, setLang] = useState<Lang>(i18n.language === 'ar' ? 'ar' : 'en');

  useEffect(() => {
    const onChange = (l: string) => setLang(l === 'ar' ? 'ar' : 'en');
    i18n.on('languageChanged', onChange);
    return () => { i18n.off('languageChanged', onChange); };
  }, []);

  const setLanguage = useCallback((next: Lang) => {
    void i18n.changeLanguage(next);
    applyDocumentLanguage(next);
    // Save the language on the user when signed in.
    const me = qc.getQueryData<Me | null>(qk.me);
    if (me && me.user.language !== next) {
      qc.setQueryData<Me | null>(qk.me, { ...me, user: { ...me.user, language: next as Me["user"]["language"] } } as Me);
      api.updateAccount({ language: next }).catch(() => { /* non-blocking */ });
    }
  }, [qc]);

  const toggleLanguage = useCallback(() => setLanguage(lang === 'en' ? 'ar' : 'en'), [lang, setLanguage]);

  return (
    <LanguageContext.Provider value={{ lang, isRTL: lang === 'ar', setLanguage, toggleLanguage }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  return useContext(LanguageContext);
}
