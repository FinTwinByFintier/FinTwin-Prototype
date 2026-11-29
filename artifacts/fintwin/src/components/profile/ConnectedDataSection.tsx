import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link } from 'wouter';
import { CreditCard, ExternalLink, FileText, Landmark, ReceiptText } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DemoBadge } from '@/components/common/DemoBadge';
import { EmptyState, ErrorState, LoadingState } from '@/components/common/QueryState';
import { useToast } from '@/hooks/use-toast';
import { api, qk, type Connection, type DocumentMeta } from '@/lib/api';
import { formatDate, formatMoney, formatNumber } from '@/lib/format';
import { ConfirmDialog, SectionCard, useApiErrorMessage, useInvalidateProfile } from './shared';
import { localizeDemoText } from '@/lib/demoText';

const SOURCE_ICON = { open_banking: Landmark, jofotara: ReceiptText, pos: CreditCard } as const;

function connectionName(t: (k: string) => string, c: Connection): string {
  const base = t(`prof.data.source.${c.source}`);
  const bank = typeof c.meta?.bankName === 'string' ? localizeDemoText(c.meta.bankName) : null;
  return bank ? `${base} — ${bank}` : base;
}

/** "Connected data": connections (with their accounts) and uploaded documents, each removable. */
export function ConnectedDataSection() {
  const { t } = useTranslation();
  const { toast } = useToast();
  const invalidate = useInvalidateProfile();
  const errMsg = useApiErrorMessage();
  const connQ = useQuery({ queryKey: qk.connections, queryFn: api.connections });
  const docsQ = useQuery({ queryKey: qk.documents, queryFn: api.documents });

  const [conn, setConn] = useState<Connection | null>(null);
  const [doc, setDoc] = useState<DocumentMeta | null>(null);
  const [error, setError] = useState<string | null>(null);

  const disconnect = useMutation({
    mutationFn: (id: number) => api.disconnect(id),
    onSuccess: async () => { setConn(null); await invalidate(); toast({ title: t('prof.data.disconnected') }); },
    onError: (e) => setError(errMsg(e)),
  });
  const removeDoc = useMutation({
    mutationFn: (id: number) => api.deleteDocument(id),
    onSuccess: async () => { setDoc(null); await invalidate(); toast({ title: t('prof.data.removed') }); },
    onError: (e) => setError(errMsg(e)),
  });

  const connectAction = (
    <Button size="sm" variant="outline" asChild><Link href="/onboarding/connect">{t('prof.data.connect')}</Link></Button>
  );

  return (
    <SectionCard title={t('prof.data.title')} sub={t('prof.data.sub')} id="data" actions={connectAction}>
      <div className="space-y-6">
        <div>
          <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">{t('prof.data.connections')}<DemoBadge /></h3>
          {connQ.isLoading ? <LoadingState /> : connQ.isError || !connQ.data ? <ErrorState onRetry={() => connQ.refetch()} /> : connQ.data.connections.length === 0 ? (
            <EmptyState title={t('prof.data.noConnections')} className="py-6" />
          ) : (
            <ul className="space-y-3">
              {connQ.data.connections.map((c) => {
                const Icon = SOURCE_ICON[c.source] ?? Landmark;
                const invoices = typeof c.meta?.invoices === 'number' ? c.meta.invoices : null;
                return (
                  <li key={c.id} className="rounded-xl border p-4">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-muted flex items-center justify-center shrink-0 text-muted-foreground" aria-hidden><Icon className="w-4 h-4" /></div>
                        <div className="min-w-0">
                          <p className="text-sm font-medium break-words">{connectionName(t, c)}</p>
                          <p className="text-xs text-muted-foreground">
                            {[t('prof.data.connectedOn', { date: formatDate(c.connectedAt) }), invoices != null ? t('prof.data.invoices', { n: formatNumber(invoices) }) : null].filter(Boolean).join(' · ')}
                          </p>
                        </div>
                      </div>
                      <Button variant="outline" size="sm" className="shrink-0 self-start" onClick={() => { setError(null); setConn(c); }}>
                        {t('prof.data.disconnect')}
                      </Button>
                    </div>
                    {c.accounts.length > 0 && (
                      <ul className="mt-3 space-y-2">
                        {c.accounts.map((a) => (
                          <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted/40 px-3 py-2 text-xs">
                            <span className="min-w-0">
                              <span className="font-medium">{t(`prof.data.accountType.${a.accountType}`, { defaultValue: a.accountType })}</span>
                              <span className="text-muted-foreground ms-2"><span className="tabular-nums" dir="ltr">{a.ibanMasked}</span></span>
                            </span>
                            {a.balance != null && (
                              <span><span className="text-muted-foreground">{t('prof.data.balance')}: </span><span className="font-semibold tabular-nums">{formatMoney(a.balance)}</span></span>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div>
          <h3 className="text-sm font-semibold mb-3">{t('prof.data.documents')}</h3>
          {docsQ.isLoading ? <LoadingState /> : docsQ.isError || !docsQ.data ? <ErrorState onRetry={() => docsQ.refetch()} /> : docsQ.data.documents.length === 0 ? (
            <EmptyState title={t('prof.data.noDocuments')} className="py-6" />
          ) : (
            <ul className="space-y-3">
              {docsQ.data.documents.map((d) => {
                const type = d.documentType ?? d.extraction?.documentType ?? null;
                return (
                  <li key={d.id} className="rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-muted flex items-center justify-center shrink-0 text-muted-foreground" aria-hidden><FileText className="w-4 h-4" /></div>
                      <div className="min-w-0">
                        <a href={api.documentFileUrl(d.id)} target="_blank" rel="noreferrer" className="text-sm font-medium break-all hover:underline inline-flex items-center gap-1 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                          {d.filename}<ExternalLink className="w-3 h-3 shrink-0" aria-hidden /><span className="sr-only">({t('prof.data.openFile')})</span>
                        </a>
                        <p className="text-xs text-muted-foreground">
                          {[
                            type ? t(`extraction.type.${type}`) : t('prof.data.unknownType'),
                            t(`prof.data.status.${d.status}`),
                            t('prof.data.sizeKb', { kb: formatNumber(d.sizeBytes / 1024) }),
                            t('prof.data.uploadedOn', { date: formatDate(d.createdAt) }),
                          ].join(' · ')}
                        </p>
                      </div>
                    </div>
                    <Button variant="outline" size="sm" className="shrink-0 self-start sm:self-center" onClick={() => { setError(null); setDoc(d); }}>
                      {t('prof.data.remove')}
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={!!conn}
        onOpenChange={(o) => { if (!o) setConn(null); }}
        title={conn ? t('prof.data.disconnectTitle', { name: connectionName(t, conn) }) : ''}
        body={<p>{t('prof.data.disconnectBody')}</p>}
        confirmLabel={t('prof.data.disconnect')}
        busyLabel={t('prof.data.disconnecting')}
        busy={disconnect.isPending}
        error={error}
        onConfirm={() => { if (conn) disconnect.mutate(conn.id); }}
      />
      <ConfirmDialog
        open={!!doc}
        onOpenChange={(o) => { if (!o) setDoc(null); }}
        title={doc ? t('prof.data.removeTitle', { name: doc.filename }) : ''}
        body={<p>{t('prof.data.removeBody')}</p>}
        confirmLabel={t('prof.data.remove')}
        busyLabel={t('prof.data.removing')}
        busy={removeDoc.isPending}
        error={error}
        onConfirm={() => { if (doc) removeDoc.mutate(doc.id); }}
      />
    </SectionCard>
  );
}
