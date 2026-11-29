import { useEffect, type ComponentType } from 'react';
import { useLocation } from 'wouter';
import { useAuth } from '@/context/AuthContext';
import { LoadingState } from './QueryState';

/** Redirects to /login?next=… when signed out, and returns afterwards. */
export function Protected({ component: C }: { component: ComponentType }) {
  const { user, loading } = useAuth();
  const [location, setLocation] = useLocation();
  useEffect(() => {
    if (!loading && !user) {
      const next = `${location}${window.location.search}`;
      setLocation(`/login?next=${encodeURIComponent(next)}`, { replace: true });
    }
  }, [loading, user, location, setLocation]);
  if (loading || !user) return <div className="min-h-screen flex items-center justify-center"><LoadingState /></div>;
  return <C />;
}
