import { coreEn } from './en';
import { coreAr } from './ar';
import type { Language, Msg } from '../types';

export { coreEn, coreAr };
export const coreMessages = { en: coreEn, ar: coreAr } as const;

/** Format a number for display: thousands separators, Western digits. */
export function fmtNumber(n: number, maxDecimals?: number): string {
  const dp = maxDecimals ?? (Number.isInteger(n) || Math.abs(n) >= 10 ? 0 : 1);
  return n.toLocaleString('en-US', { maximumFractionDigits: dp, minimumFractionDigits: 0 });
}

/** Pre-format numeric params so templates show "1,250" not "1250.004". */
export function fmtParams(params: Record<string, string | number> | undefined, translateKey?: (k: string) => string) {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(params ?? {})) {
    if (typeof v === 'number') out[k] = fmtNumber(v);
    else if (translateKey && /^\d{4}-(0[1-9]|1[0-2])$/.test(v)) out[k] = `${translateKey(`month.m${v.slice(5)}`)} ${v.slice(0, 4)}`;
    else if (translateKey && /^[a-z]+(\.[a-zA-Z_]+)+$/.test(v)) out[k] = translateKey(v);
    else out[k] = v;
  }
  return out;
}

function lookup(obj: unknown, key: string): string | undefined {
  let cur: unknown = obj;
  for (const part of key.split('.')) {
    if (cur && typeof cur === 'object' && part in (cur as Record<string, unknown>)) cur = (cur as Record<string, unknown>)[part];
    else return undefined;
  }
  return typeof cur === 'string' ? cur : undefined;
}

/** Minimal translator for server-side use (PDF report). */
export function translate(lang: Language, key: string, params?: Record<string, string | number>): string {
  const tpl = lookup(coreMessages[lang], key) ?? lookup(coreMessages.en, key) ?? key;
  const p = fmtParams(params, (k) => translate(lang, k));
  return tpl.replace(/\{\{(\w+)\}\}/g, (_, name) => p[name] ?? '');
}

export const tMsg = (lang: Language, m: Msg) => translate(lang, m.key, m.params);
