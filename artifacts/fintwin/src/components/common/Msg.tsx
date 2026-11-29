import { useCallback } from 'react';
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
