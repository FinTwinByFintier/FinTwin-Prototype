import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { FileText, Loader2, Pencil, ScanLine, Upload } from 'lucide-react';
import { ALLOWED_UPLOAD_TYPES, DOCUMENT_TYPES, MAX_UPLOAD_BYTES, type DocumentType, type ExtractionField } from '@workspace/core';
import { api, ApiError, qk, type DocumentMeta } from '@/lib/api';
import { formatDate, formatMoney, parseAmount } from '@/lib/format';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { DemoBadge } from '@/components/common/DemoBadge';
import { SourceTag } from '@/components/common/SourceTag';
import { LoadingState, ErrorState, EmptyState } from '@/components/common/QueryState';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { SourceConsentDialog, useHasConsent, useRefreshAfterConnect } from './ConnectDialogs';
import { Notice } from './shared';

const confidenceLevel = (c: number) => (c >= 0.9 ? 'high' : c >= 0.8 ? 'medium' : 'low');
const CONF_STYLE = {
  high: 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 border-emerald-500/30',
  medium: 'bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-500/30',
  low: 'bg-red-500/10 text-red-700 dark:text-red-300 border-red-500/30',
} as const;

interface ReviewTarget { id: number; filename: string; documentType: DocumentType; documentDate: string; fields: ExtractionField[] }

/** "Digitize receipts" — upload, demo extraction, review, then apply chosen values. */
export function DocumentsSection({ onActivity }: { onActivity?: () => void }) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const hasConsent = useHasConsent('documents');
  const docsQ = useQuery({ queryKey: qk.documents, queryFn: api.documents });
  const refresh = useRefreshAfterConnect();
  const inputRef = useRef<HTMLInputElement>(null);
  const inputId = useId();

  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'upload' | 'extract' | null>(null);
  const [pending, setPending] = useState<File | null>(null);
  const [consentOpen, setConsentOpen] = useState(false);
  const [review, setReview] = useState<ReviewTarget | null>(null);

  const validate = (f: File): string | null => {
    if (!ALLOWED_UPLOAD_TYPES.includes(f.type)) return t('ob.docs.badType');
    if (f.size > MAX_UPLOAD_BYTES) return t('ob.docs.tooLarge');
    return null;
  };

  const process = async (file: File) => {
    setError(null);
    setBusy('upload');
    try {
      const { document } = await api.uploadDocument(file);
      setBusy('extract');
      const ex = await api.extractDocument(document.id);
      refresh();
      onActivity?.();
      setReview({ id: document.id, filename: document.filename, documentType: ex.documentType, documentDate: ex.documentDate, fields: ex.fields });
    } catch (e) {
      const code = e instanceof ApiError ? e.code : '';
      setError(code === 'file_too_large' ? t('ob.docs.tooLarge') : code === 'unsupported_type' ? t('ob.docs.badType')
        : code === 'consent_required' ? t('ob.connect.needDataConsent') : t('ob.docs.uploadError'));
      refresh();
    } finally {
      setBusy(null);
    }
  };

  const onFile = (f: File | undefined) => {
    if (inputRef.current) inputRef.current.value = '';
    if (!f) return;
    const err = validate(f);
    if (err) { setError(err); return; }
    if (!hasConsent) { setPending(f); setConsentOpen(true); return; }
    void process(f);
  };

  const docs = docsQ.data?.documents ?? [];

  return (
    <div className="space-y-3">
      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => onFile(e.target.files?.[0])}
      />
      <Button type="button" variant="outline" className="rounded-full w-full sm:w-auto" disabled={!!busy} onClick={() => inputRef.current?.click()}>
        {busy ? <Loader2 className="w-4 h-4 me-2 animate-spin" aria-hidden /> : <Upload className="w-4 h-4 me-2" aria-hidden />}
        {busy === 'upload' ? t('ob.docs.uploading') : busy === 'extract' ? t('ob.docs.extracting') : t('ob.docs.upload')}
      </Button>
      <p className="text-xs text-muted-foreground">{t('ob.docs.limits')}</p>
      {error && <p role="alert" className="text-xs text-destructive">{error}</p>}

      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">{t('ob.docs.listTitle')}</p>
        {docsQ.isLoading ? <LoadingState className="py-4" /> : docsQ.isError ? <ErrorState className="py-4" onRetry={() => void docsQ.refetch()} /> : docs.length === 0 ? (
          <EmptyState className="py-4" title={t('ob.docs.empty')} icon={<FileText className="w-5 h-5" aria-hidden />} />
        ) : (
          <ul className="space-y-2">
            {docs.map((d) => <DocumentRow key={d.id} doc={d} onReview={(r) => setReview(r)} />)}
          </ul>
        )}
      </div>

      <SourceConsentDialog
        type="documents"
        open={consentOpen}
        onOpenChange={(o) => { setConsentOpen(o); if (!o) setPending(null); }}
        onAgreed={() => { const f = pending; setConsentOpen(false); setPending(null); if (f) void process(f); }}
      />
      <ExtractionReview target={review} onClose={() => setReview(null)} onApplied={() => { refresh(); onActivity?.(); }} />
    </div>
  );
}

function DocumentRow({ doc, onReview }: { doc: DocumentMeta; onReview: (r: ReviewTarget) => void }) {
  const { t } = useTranslation();
  const type = doc.extraction?.documentType ?? doc.documentType;
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-border px-3 py-2 text-sm">
      <FileText className="w-4 h-4 text-muted-foreground shrink-0" aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="block font-medium truncate" dir="auto">{doc.filename}</span>
        <span className="block text-xs text-muted-foreground">
          {type ? t(`extraction.type.${type}`) : ''} · {t(`ob.docs.status.${doc.status}`)}
        </span>
      </span>
      <span className="flex items-center gap-2">
        {doc.status === 'applied' && <SourceTag info={{ source: 'document', documentId: doc.id }} />}
        {doc.extraction && doc.status !== 'applied' && (
          <Button
            type="button" size="sm" variant="outline" className="rounded-full h-8"
            onClick={() => onReview({ id: doc.id, filename: doc.filename, documentType: doc.extraction!.documentType, documentDate: doc.extraction!.documentDate, fields: doc.extraction!.fields })}
          >
            {t('ob.docs.review')}
          </Button>
        )}
        <a
          href={api.documentFileUrl(doc.id)} target="_blank" rel="noreferrer"
          className="text-xs font-semibold text-primary hover:underline rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label={t('ob.docs.viewNamed', { name: doc.filename })}
        >
          {t('ob.docs.view')}
        </a>
      </span>
    </li>
  );
}

interface RowState { key: string; keep: boolean; value: string; editing: boolean; error: string | null }

function ExtractionReview({ target, onClose, onApplied }: { target: ReviewTarget | null; onClose: () => void; onApplied: () => void }) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const [data, setData] = useState<ReviewTarget | null>(target);
  const [rows, setRows] = useState<RowState[]>([]);
  const [busy, setBusy] = useState<'extract' | 'apply' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const typeId = useId();

  const init = (r: ReviewTarget) => {
    setData(r);
    setRows(r.fields.map((f) => ({ key: f.key, keep: true, value: String(f.value), editing: false, error: null })));
    setError(null);
  };
  useEffect(() => { if (target) init(target); }, [target]);

  const changeType = async (type: DocumentType) => {
    if (!data || type === data.documentType) return;
    setBusy('extract');
    setError(null);
    try {
      const ex = await api.extractDocument(data.id, type);
      init({ ...data, documentType: ex.documentType, documentDate: ex.documentDate, fields: ex.fields });
    } catch {
      setError(t('ob.docs.extractError'));
    } finally {
      setBusy(null);
    }
  };

  const update = (key: string, patch: Partial<RowState>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  const apply = async () => {
    if (!data) return;
    const kept = rows.filter((r) => r.keep);
    if (kept.length === 0) { setError(t('ob.docs.noneKept')); return; }
    const out: Array<{ key: string; value: string | number }> = [];
    let bad = false;
    const checked = rows.map((r) => {
      if (!r.keep) return r;
      const f = data.fields.find((x) => x.key === r.key)!;
      if (f.format === 'money' || f.format === 'percent') {
        const p = parseAmount(r.value);
        if (p.error || p.value == null) { bad = true; return { ...r, error: t('ob.docs.invalidNumber'), editing: true }; }
        out.push({ key: r.key, value: p.value });
      } else if (f.format === 'date') {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(r.value)) { bad = true; return { ...r, error: t('ob.docs.invalidDate'), editing: true }; }
        out.push({ key: r.key, value: r.value });
      } else {
        if (!r.value.trim()) { bad = true; return { ...r, error: t('ob.docs.invalidText'), editing: true }; }
        out.push({ key: r.key, value: r.value.trim() });
      }
      return { ...r, error: null };
    });
    setRows(checked);
    if (bad) return;
    setBusy('apply');
    setError(null);
    try {
      await api.applyDocument(data.id, out);
      toast({ title: t('ob.docs.applied') });
      onApplied();
      onClose();
    } catch {
      setError(t('ob.docs.applyError'));
    } finally {
      setBusy(null);
    }
  };

  const display = (f: ExtractionField, raw: string) => {
    if (f.format === 'money') { const p = parseAmount(raw); return p.value != null ? formatMoney(p.value, { decimals: 3 }) : raw; }
    if (f.format === 'date') return formatDate(raw);
    return raw;
  };

  return (
    <Dialog open={!!target} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="w-[calc(100%-2rem)] max-w-2xl rounded-2xl sm:rounded-2xl">
        <DialogHeader className="text-start pe-8">
          <DialogTitle className="flex items-center gap-2 flex-wrap"><ScanLine className="w-5 h-5 text-primary" aria-hidden />{t('ob.docs.reviewTitle')}</DialogTitle>
          <DialogDescription className="truncate" dir="auto">{data?.filename}</DialogDescription>
        </DialogHeader>

        <p className="flex items-center gap-2 flex-wrap text-xs font-semibold text-amber-900 dark:text-amber-200 bg-amber-500/10 border border-amber-500/30 rounded-lg px-3 py-2">
          <DemoBadge />{t('ob.docs.demoBanner')}
        </p>

        {data && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor={typeId}>{t('ob.docs.docType')}</Label>
                <Select value={data.documentType} onValueChange={(v) => void changeType(v as DocumentType)} disabled={!!busy}>
                  <SelectTrigger id={typeId} className="h-10"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {DOCUMENT_TYPES.map((d) => <SelectItem key={d} value={d}>{t(`extraction.type.${d}`)}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <p className="text-sm font-medium">{t('ob.docs.docDate')}</p>
                <p className="h-10 flex items-center text-sm">{formatDate(data.documentDate)}</p>
              </div>
            </div>

            {busy === 'extract' ? <LoadingState label={t('ob.docs.extracting')} className="py-6" /> : (
              <ul className="space-y-2" aria-label={t('ob.docs.fieldsAria')}>
                {data.fields.map((f) => {
                  const r = rows.find((x) => x.key === f.key);
                  if (!r) return null;
                  const level = confidenceLevel(f.confidence);
                  const keepId = `keep-${data.id}-${f.key}`;
                  const valId = `val-${data.id}-${f.key}`;
                  return (
                    <li key={f.key} className={cn('rounded-xl border px-3 py-2.5', r.keep ? 'border-border' : 'border-dashed border-border opacity-70')}>
                      <div className="flex items-center gap-3 flex-wrap">
                        <Checkbox id={keepId} checked={r.keep} onCheckedChange={(v) => update(f.key, { keep: v === true })} aria-label={t('ob.docs.keep', { label: t(f.label) })} />
                        <Label htmlFor={keepId} className="flex-1 min-w-[8rem] cursor-pointer">
                          <span className="block">{t(f.label)}</span>
                          <span className="block text-xs font-normal text-muted-foreground">
                            {f.profileField ? t('ob.docs.toProfile') : data.documentType === 'receipt' ? t('ob.docs.toTransaction') : t('ob.docs.infoOnly')}
                          </span>
                        </Label>
                        <span className={cn('text-[10px] font-semibold px-1.5 py-0.5 rounded-full border whitespace-nowrap', CONF_STYLE[level])}>
                          {t('ob.docs.confidence')}: {t(`ob.docs.conf.${level}`)}
                        </span>
                      </div>
                      <div className="mt-2 flex items-center gap-2 ps-7">
                        {r.editing ? (
                          <div className="flex-1 space-y-1">
                            <Label htmlFor={valId} className="sr-only">{t(f.label)}</Label>
                            <Input
                              id={valId}
                              type={f.format === 'date' ? 'date' : 'text'}
                              inputMode={f.format === 'money' || f.format === 'percent' ? 'decimal' : undefined}
                              dir={f.format === 'text' ? 'auto' : 'ltr'}
                              value={r.value}
                              autoFocus
                              onChange={(e) => update(f.key, { value: e.target.value, error: null })}
                              aria-invalid={!!r.error}
                              className="h-9 text-start"
                            />
                            {r.error && <p className="text-xs text-destructive">{r.error}</p>}
                          </div>
                        ) : (
                          <span className="flex-1 font-semibold tabular-nums" dir="auto">{display(f, r.value)}</span>
                        )}
                        <Button
                          type="button" size="sm" variant="ghost" className="h-8 rounded-full"
                          onClick={() => update(f.key, { editing: !r.editing })}
                          aria-label={r.editing ? t('ob.docs.doneEditing', { label: t(f.label) }) : t('ob.docs.edit', { label: t(f.label) })}
                        >
                          <Pencil className="w-3.5 h-3.5 me-1" aria-hidden />{r.editing ? t('ob.done') : t('ui.edit')}
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
            <p className="text-xs text-muted-foreground">{t('ob.docs.nothingUntil')}</p>
            {error && <Notice tone="error" role="alert" title={error} />}
          </div>
        )}

        <DialogFooter className="gap-2 sm:gap-2">
          <Button type="button" variant="ghost" className="rounded-full" onClick={onClose} disabled={busy === 'apply'}>{t('ob.docs.later')}</Button>
          <Button type="button" className="rounded-full" onClick={() => void apply()} disabled={!!busy || !rows.some((r) => r.keep)}>
            {busy === 'apply' && <Loader2 className="w-4 h-4 me-2 animate-spin" aria-hidden />}{t('ob.docs.use')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
