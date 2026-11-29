import { Link } from 'wouter';
import { useTranslation } from 'react-i18next';
import { Compass } from 'lucide-react';
import { Navbar } from '@/components/layout/Navbar';
import { Footer } from '@/components/layout/Footer';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/context/AuthContext';

export default function NotFound() {
  const { t } = useTranslation();
  const { user } = useAuth();
  return (
    <div className="min-h-screen flex flex-col font-sans bg-background">
      <Navbar />
      <main id="main" className="flex-grow flex items-center justify-center px-4 py-16">
        <div className="bg-card border rounded-3xl p-8 max-w-md w-full text-center">
          <div className="w-14 h-14 rounded-full bg-primary/15 text-primary flex items-center justify-center mx-auto mb-4" aria-hidden><Compass className="w-6 h-6" /></div>
          <p className="text-sm font-semibold text-muted-foreground mb-1">404</p>
          <h1 className="text-2xl font-bold mb-2">{t('notFound.title')}</h1>
          <p className="text-sm text-muted-foreground mb-6">{t('notFound.body')}</p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <Button variant="outline" onClick={() => window.history.back()}>{t('ui.back')}</Button>
            <Button asChild><Link href={user ? '/dashboard' : '/'}>{user ? t('home.goToDashboard') : t('notFound.home')}</Link></Button>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
