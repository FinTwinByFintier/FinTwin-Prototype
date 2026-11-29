/* Display formats (master spec §1):
   money "1,250 JOD" / "1,250 أ.د", Western digits, no decimals on dashboards,
   up to 3 decimals in inputs, dates as "10 Nov 2026". */

import i18n from '@/i18n';

export type Lang = 'en' | 'ar';
const lang = (): Lang => (i18n.language === 'ar' ? 'ar' : 'en');

export function formatNumber(n: number | null | undefined, maxDecimals = 0): string {
  if (n == null || !Number.isFinite(n)) return '—';
  return n.toLocaleString('en-US', { maximumFractionDigits: maxDecimals, minimumFractionDigits: 0 });
}

export const currencyLabel = (l: Lang = lang()) => (l === 'ar' ? 'أ.د' : 'JOD');

/** "1,250 JOD" — whole numbers by default (dashboards). */
export function formatMoney(n: number | null | undefined, opts: { decimals?: number; sign?: boolean; lang?: Lang } = {}): string {
  if (n == null || !Number.isFinite(n)) return '—';
  const decimals = opts.decimals ?? 0;
  const v = decimals === 0 ? Math.round(n) : n;
  const s = formatNumber(Math.abs(v), decimals);
  const sign = v < 0 ? '−' : opts.sign && v > 0 ? '+' : '';
  return `${sign}${s} ${currencyLabel(opts.lang)}`;
}

const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_AR = ['كانون الثاني', 'شباط', 'آذار', 'نيسان', 'أيار', 'حزيران', 'تموز', 'آب', 'أيلول', 'تشرين الأول', 'تشرين الثاني', 'كانون الأول'];

/** "10 Nov 2026" (Arabic: "10 تشرين الثاني 2026"). Accepts YYYY-MM-DD or ISO strings. */
export function formatDate(value: string | Date | null | undefined, l: Lang = lang()): string {
  if (!value) return '—';
  const d = typeof value === 'string' ? new Date(value.length === 10 ? `${value}T00:00:00Z` : value) : value;
  if (Number.isNaN(d.getTime())) return '—';
  const m = (l === 'ar' ? MONTHS_AR : MONTHS_EN)[d.getUTCMonth()];
  return `${d.getUTCDate()} ${m} ${d.getUTCFullYear()}`;
}

/** "YYYY-MM" → "Dec 2026" */
export function formatMonth(ym: string, l: Lang = lang()): string {
  const [y, m] = ym.split('-').map(Number);
  if (!y || !m) return ym;
  return `${(l === 'ar' ? MONTHS_AR : MONTHS_EN)[m - 1]} ${y}`;
}

export const formatPercent = (n: number | null | undefined, decimals = 0) =>
  n == null || !Number.isFinite(n) ? '—' : `${formatNumber(n, decimals)}%`;

/* ── Number input parsing ── */

const ARABIC_INDIC = '٠١٢٣٤٥٦٧٨٩';
const PERSIAN = '۰۱۲۳۴۵۶۷۸۹';

/** Convert Arabic-Indic / Persian digits and separators to Western form. */
export function normalizeDigits(raw: string): string {
  let out = '';
  for (const ch of raw) {
    const a = ARABIC_INDIC.indexOf(ch);
    const p = PERSIAN.indexOf(ch);
    if (a >= 0) out += String(a);
    else if (p >= 0) out += String(p);
    else if (ch === '٫') out += '.';
    else if (ch === '٬' || ch === '،') out += ',';
    else out += ch;
  }
  return out;
}

export type ParseError = 'letters' | 'negative' | 'exponent' | 'decimals' | 'format' | null;

/**
 * Parse a user-typed amount. Accepts commas and Arabic-Indic digits.
 * Rejects letters, negatives and e-notation; up to `maxDecimals` decimals.
 */
export function parseAmount(raw: string, maxDecimals = 3): { value: number | null; error: ParseError } {
  const s = normalizeDigits(raw).trim();
  if (s === '') return { value: null, error: null };
  if (/[eE]/.test(s)) return { value: null, error: 'exponent' };
  if (/-|−/.test(s)) return { value: null, error: 'negative' };
  if (/[^\d.,\s]/.test(s)) return { value: null, error: 'letters' };
  const clean = s.replace(/[,\s]/g, '');
  if (!/^\d*\.?\d*$/.test(clean) || clean === '.') return { value: null, error: 'format' };
  const dec = clean.split('.')[1];
  if (dec && dec.length > maxDecimals) return { value: null, error: 'decimals' };
  return { value: Number(clean), error: null };
}

/** Format a stored number for an input field (commas, up to 3 decimals). */
export const toInputString = (n: number | null | undefined, maxDecimals = 3) =>
  n == null || !Number.isFinite(n) ? '' : formatNumber(n, maxDecimals);
