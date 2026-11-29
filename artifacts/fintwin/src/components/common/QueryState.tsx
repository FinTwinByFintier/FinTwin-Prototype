import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, Inbox, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export function LoadingState({ label, className }: { label?: string; className?: string }) {
  const { t } = useTranslation();
  return (
    <div role="status" aria-live="polite" className={cn('flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground', className)}>
      <Loader2 className="w-4 h-4 animate-spin" aria-hidden />
      {label ?? t('ui.loading')}
    </div>
  );
}

export function ErrorState({ onRetry, message, className }: { onRetry?: () => void; message?: string; className?: string }) {
  const { t } = useTranslation();
  return (
    <div role="alert" className={cn('flex flex-col items-center justify-center gap-3 py-10 text-center', className)}>
      <AlertTriangle className="w-6 h-6 text-destructive" aria-hidden />
      <p className="text-sm text-muted-foreground max-w-sm">{message ?? t('ui.errorGeneric')}</p>
      {onRetry && <Button variant="outline" size="sm" onClick={onRetry}>{t('ui.retry')}</Button>}
    </div>
  );
}

export function EmptyState({ title, body, action, icon, className }: { title: string; body?: string; action?: ReactNode; icon?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex flex-col items-center justify-center gap-2 py-10 text-center', className)}>
      <div className="w-10 h-10 rounded-full bg-muted flex items-center justify-center text-muted-foreground">{icon ?? <Inbox className="w-5 h-5" aria-hidden />}</div>
      <p className="font-medium">{title}</p>
      {body && <p className="text-sm text-muted-foreground max-w-sm">{body}</p>}
      {action}
    </div>
  );
}

/** Render loading / error (with Retry) / content for a react-query result. */
export function QueryBoundary<T>({ query, children, loadingLabel }: {
  query: { isLoading: boolean; isError: boolean; data: T | undefined; refetch: () => unknown; error?: unknown };
  children: (data: T) => ReactNode;
  loadingLabel?: string;
}) {
  if (query.isLoading) return <LoadingState label={loadingLabel} />;
  if (query.isError || query.data === undefined) return <ErrorState onRetry={() => query.refetch()} />;
  return <>{children(query.data)}</>;
}
