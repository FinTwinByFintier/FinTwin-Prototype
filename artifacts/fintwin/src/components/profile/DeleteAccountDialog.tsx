import { useEffect, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'wouter';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { api, ApiError } from '@/lib/api';
import { ConfirmDialog } from './shared';

/** Delete account → log out → home. The demo account can't be deleted (API returns demo_account). */
export function DeleteAccountDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const { logout } = useAuth();
  const [, navigate] = useLocation();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { if (open) setError(null); }, [open]);

  const del = useMutation({
    mutationFn: () => api.deleteAccount(),
    onSuccess: async () => {
      // Leave the protected page first so it doesn't bounce to /login, then clear the session cache.
      onOpenChange(false);
      navigate('/');
      try { await logout(); } catch { /* the server already ended the session */ }
      toast({ title: t('prof.delete.done') });
    },
    onError: (e) => setError(e instanceof ApiError && e.code === 'demo_account' ? t('prof.delete.demo') : t('prof.errors.generic')),
  });

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t('prof.delete.confirmTitle')}
      body={<><p>{t('prof.delete.body')}</p><p>{t('prof.delete.confirmBody')}</p></>}
      confirmLabel={t('prof.delete.confirm')}
      busyLabel={t('prof.delete.deleting')}
      busy={del.isPending}
      error={error}
      onConfirm={() => del.mutate()}
    />
  );
}
