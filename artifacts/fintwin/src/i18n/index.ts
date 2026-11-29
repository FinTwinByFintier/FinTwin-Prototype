import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { coreEn, coreAr } from '@workspace/core';
import en from './en.json';
import ar from './ar.json';

/* Translations are merged from:
   1. the engine catalog in @workspace/core (Why?, insights, simulation, loans),
   2. the original app strings (en.json / ar.json),
   3. one file per area in ./locales/{en,ar}/*.json.
   Every string exists in English and Arabic. */

type Tree = Record<string, unknown>;
function deepMerge(target: Tree, src: Tree): Tree {
  for (const [k, v] of Object.entries(src)) {
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      target[k] = deepMerge((target[k] as Tree) ?? {}, v as Tree);
    } else target[k] = v;
  }
  return target;
}

const areaFiles = import.meta.glob<{ default: Tree }>('./locales/*/*.json', { eager: true });
function build(lang: 'en' | 'ar', core: Tree, base: Tree): Tree {
  const out = deepMerge({}, core);
  deepMerge(out, base);
  for (const [path, mod] of Object.entries(areaFiles)) {
    if (path.includes(`/locales/${lang}/`)) deepMerge(out, mod.default);
  }
  return out;
}

const STORAGE_KEY = 'fintwin_lang';
function initialLanguage(): 'en' | 'ar' {
  try {
    const v = window.localStorage.getItem(STORAGE_KEY);
    if (v === 'ar' || v === 'en') return v;
  } catch { /* storage unavailable */ }
  return 'en';
}

export function applyDocumentLanguage(lang: 'en' | 'ar') {
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  try { window.localStorage.setItem(STORAGE_KEY, lang); } catch { /* ignore */ }
}

const lng = initialLanguage();
i18n.use(initReactI18next).init({
  resources: {
    en: { translation: build('en', coreEn as unknown as Tree, en as Tree) },
    ar: { translation: build('ar', coreAr as unknown as Tree, ar as Tree) },
  },
  lng,
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
  returnNull: false,
});
applyDocumentLanguage(lng);

export default i18n;
