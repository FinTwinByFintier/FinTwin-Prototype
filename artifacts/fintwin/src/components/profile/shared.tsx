import { useCallback, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Loader2 } from 'lucide-react';
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { ApiError, PROFILE_DERIVED_KEYS, qk } from '@/lib/api';
import { cn } from '@/lib/utils';

export function SectionCard({ title, sub, children, id, className, actions }: {
  title: ReactNode; sub?: ReactNode; children: ReactNode; id?: string; className?: string; actions?: ReactNode;
}) {
  const headingId = id ? `${id}-title` : undefined;
  return (
    <section id={id} aria-labelledby={headingId} className={cn('bg-card border rounded-2xl p-5 sm:p-6 scroll-mt-24', className)}>
      <div className="flex flex-wrap items-start justify-between gap-3 mb-5">
        <div className="min-w-0">
          <h2 id={headingId} className="font-semibold text-sm uppercase tracking-wider text-muted-foreground">{title}</h2>
          {sub && <p className="text-sm text-muted-foreground mt-1">{sub}</p>}
        </div>
        {actions}
      </div>
      {children}
    </section>
  );
}

/** Invalidate everything derived from the profile, plus the signed-in user. */
export function useInvalidateProfile() {
  const qc = useQueryClient();
  return useCallback(async () => {
    await Promise.all([
      ...PROFILE_DERIVED_KEYS.map((k) => qc.invalidateQueries({ queryKey: k as readonly unknown[] })),
      qc.invalidateQueries({ queryKey: qk.me }),
    ]);
  }, [qc]);
}

/** Map an API error code to a translated, user-facing message. */
export function useApiErrorMessage() {
  const { t } = useTranslation();
  return useCallback((e: unknown): string => {
    if (e instanceof ApiError) {
      const known = ['wrong_password', 'demo_account', 'email_unavailable', 'invalid_email'];
      if (known.includes(e.code)) return t(`prof.errors.${e.code}`);
    }
    return t('prof.errors.generic');
  }, [t]);
}

/** Controlled confirmation dialog (Esc closes; confirm stays open while busy). */
export function ConfirmDialog({ open, onOpenChange, title, body, confirmLabel, busyLabel, busy, onConfirm, destructive = true, error }: {
  open: boolean; onOpenChange: (o: boolean) => void; title: string; body: ReactNode; confirmLabel: string; busyLabel?: string;
  busy?: boolean; onConfirm: () => void; destructive?: boolean; error?: string | null;
}) {
  const { t } = useTranslation();
  return (
    <AlertDialog open={open} onOpenChange={(o) => { if (!busy) onOpenChange(o); }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-2 text-sm text-muted-foreground">{body}</div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>{t('ui.cancel')}</AlertDialogCancel>
          <Button variant={destructive ? 'destructive' : 'default'} onClick={onConfirm} disabled={busy}>
            {busy && <Loader2 className="w-4 h-4 me-2 animate-spin" aria-hidden />}
            {busy && busyLabel ? busyLabel : confirmLabel}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
