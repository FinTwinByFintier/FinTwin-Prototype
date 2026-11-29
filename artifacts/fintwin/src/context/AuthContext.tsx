import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, ApiError, qk, type Me, type User } from '@/lib/api';
import i18n, { applyDocumentLanguage } from '@/i18n';

interface AuthValue {
  me: Me | null;
  user: User | null;
  loading: boolean;
  /** Called after login/register/Sanad-demo with the returned payload. */
  setSession: (me: Me) => void;
  logout: () => Promise<void>;
  refresh: () => Promise<unknown>;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const meQuery = useQuery<Me | null>({
    queryKey: qk.me,
    queryFn: async () => {
      try {
        const me = await api.me();
        return me && me.user ? me : null;
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) return null;
        throw e;
      }
    },
    staleTime: 60_000,
  });
  // React Query delivers cache updates on a later tick, but the router re-renders
  // synchronously. After login/logout we therefore commit the new session to React
  // state first (flushSync), so the very next navigation already sees it. The override
  // is dropped as soon as the query catches up.
  const [override, setOverride] = useState<{ me: Me | null } | null>(null);
  useEffect(() => { setOverride(null); }, [meQuery.data]);
  const me = override ? override.me : meQuery.data ?? null;

  // Restore the user's saved language on load.
  useEffect(() => {
    const lang = me?.user.language;
    if (lang && lang !== i18n.language) {
      void i18n.changeLanguage(lang);
      applyDocumentLanguage(lang);
    }
  }, [me?.user.language]);

  // Drop every cached query except the session itself, so the previous user's data
  // is never shown. (queryClient.clear() would also detach the active `me` observer
  // above, leaving this context stuck on the old session.)
  const resetCache = useCallback((next: Me | null) => {
    flushSync(() => setOverride({ me: next }));
    qc.cancelQueries({ predicate: (q) => q.queryKey[0] !== qk.me[0] });
    qc.removeQueries({ predicate: (q) => q.queryKey[0] !== qk.me[0] });
    qc.setQueryData(qk.me, next);
  }, [qc]);

  const setSession = useCallback((next: Me) => resetCache(next), [resetCache]);

  const logout = useCallback(async () => {
    try { await api.logout(); } finally {
      resetCache(null);
    }
  }, [resetCache]);

  return (
    <AuthContext.Provider value={{ me, user: me?.user ?? null, loading: !override && meQuery.isLoading, setSession, logout, refresh: meQuery.refetch }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const v = useContext(AuthContext);
  if (!v) throw new Error('useAuth outside AuthProvider');
  return v;
}

/** Where to send a signed-in user: unfinished onboarding → onboarding, else dashboard. */
export function homeFor(me: Me | null): string {
  if (!me) return '/';
  return me.onboarding.status === 'confirmed' ? '/dashboard' : '/onboarding';
}
