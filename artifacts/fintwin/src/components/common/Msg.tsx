import { useCallback, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { fmtParams, type Msg } from '@workspace/core';

/** Translate an engine message ({ key, params }) with numbers pre-formatted. */
export function useMsg() {
  const { t } = useTranslation();
  return useCallback(
    (m: Msg | null | undefined) => {
      if (!m) return '';
      const params = fmtParams(m.params, (k) => t(k));
      return t(m.key, params) as string;
    },
    [t],
  );
}

export function MsgText({ msg, className }: { msg: Msg | null | undefined; className?: string }) {
  const tm = useMsg();
  return <span className={className}>{tm(msg)}</span>;
}

/* A unit right after a number belongs to the highlighted figure: "50/100", "7 points", "2,095 JOD", "35%". */
const UNIT_AFTER = /^(\s?\/\s?100|\s?JOD|\s?أ\.د|\s?د\.أ|%|\s?points?|\s?نقاط|\s?نقطة|\s?months?|\s?أشهر|\s?شهر)/;
const MARK = /\u0001(\w+)\u0002/;

/**
 * Like MsgText, but every number in the message is shown as a key figure:
 * bold, brand gold and a little larger than the sentence around it.
 */
export function HighlightMsg({ msg, className }: { msg: Msg | null | undefined; className?: string }) {
  const { t } = useTranslation();
  if (!msg) return null;
  const formatted = fmtParams(msg.params, (k) => t(k));
  const marked: Record<string, string> = {};
  for (const [k, v] of Object.entries(msg.params ?? {})) marked[k] = typeof v === 'number' ? `\u0001${k}\u0002` : formatted[k];
  const parts = (t(msg.key, marked) as string).split(MARK);
  const out: ReactNode[] = [];
  for (let i = 0; i < parts.length; i++) {
    if (i % 2 === 0) { out.push(parts[i]); continue; }
    let unit = '';
    const next = parts[i + 1] ?? '';
    const m = next.match(UNIT_AFTER);
    if (m) { unit = m[0]; parts[i + 1] = next.slice(m[0].length); }
    out.push(<strong key={i} className="font-bold text-gold text-[1.15em] tabular-nums whitespace-nowrap">{formatted[parts[i]]}{unit}</strong>);
  }
  return <span className={className}>{out}</span>;
}
