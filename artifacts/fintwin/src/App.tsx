import { lazy, Suspense, useEffect } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { Route, Switch, Redirect, Router as WouterRouter, useLocation } from 'wouter';
import { queryClient } from '@/lib/queryClient';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import { AuthProvider } from '@/context/AuthContext';
import { LanguageProvider } from '@/context/LanguageContext';
import { ThemeProvider } from '@/context/ThemeContext';
import { Protected } from '@/components/common/ProtectedRoute';
import { LoadingState } from '@/components/common/QueryState';
import NotFound from '@/pages/not-found';
import Home from '@/pages/Home';
import { Login, Signup, ForgotPassword, ResetPassword, SanadDemo } from '@/pages/Auth';
import InfoPage from '@/pages/InfoPage';
const Onboarding = lazy(() => import('@/pages/Onboarding'));
const Dashboard = lazy(() => import('@/pages/Dashboard'));
const Transactions = lazy(() => import('@/pages/Transactions'));
const Simulation = lazy(() => import('@/pages/Simulation'));
const Loans = lazy(() => import('@/pages/Loans'));
const MyLoans = lazy(() => import('@/pages/MyLoans'));
const Profile = lazy(() => import('@/pages/Profile'));
const GreenAssessment = lazy(() => import('@/pages/GreenAssessment'));
const GreenScore = lazy(() => import('@/pages/GreenScore'));
const InvestorDiscovery = lazy(() => import('@/pages/InvestorDiscovery'));
const Plans = lazy(() => import('@/pages/Plans'));

/** Scroll to top on route change (keeps Back behaviour natural). */
function ScrollReset() {
  const [location] = useLocation();
  useEffect(() => {
    if (!window.location.hash) window.scrollTo(0, 0);
  }, [location]);
  return null;
}

function Routes() {
  return (
    <>
      <ScrollReset />
      <Suspense fallback={<div className="min-h-screen flex items-center justify-center"><LoadingState /></div>}>
      <Switch>
        <Route path="/" component={Home} />
        <Route path="/login" component={Login} />
        <Route path="/signup" component={Signup} />
        <Route path="/get-started"><Redirect to="/signup" replace /></Route>
        <Route path="/forgot-password" component={ForgotPassword} />
        <Route path="/reset-password" component={ResetPassword} />
        <Route path="/sanad-demo" component={SanadDemo} />
        <Route path="/how-it-works">{() => <InfoPage kind="howItWorks" />}</Route>
        <Route path="/security">{() => <InfoPage kind="security" />}</Route>
        <Route path="/integrations">{() => <InfoPage kind="integrations" />}</Route>
        <Route path="/terms">{() => <InfoPage kind="terms" />}</Route>
        <Route path="/privacy">{() => <InfoPage kind="privacy" />}</Route>
        <Route path="/investor-discovery" component={InvestorDiscovery} />
        <Route path="/plans" component={Plans} />

        <Route path="/onboarding">{() => <Protected component={Onboarding} />}</Route>
        <Route path="/onboarding/:step">{() => <Protected component={Onboarding} />}</Route>
        <Route path="/dashboard">{() => <Protected component={Dashboard} />}</Route>
        <Route path="/transactions">{() => <Protected component={Transactions} />}</Route>
        <Route path="/simulation">{() => <Protected component={Simulation} />}</Route>
        <Route path="/loans">{() => <Protected component={Loans} />}</Route>
        <Route path="/loan-prescreening"><Redirect to="/loans" replace /></Route>
        <Route path="/my-loans">{() => <Protected component={MyLoans} />}</Route>
        <Route path="/profile">{() => <Protected component={Profile} />}</Route>
        <Route path="/green-assessment">{() => <Protected component={GreenAssessment} />}</Route>
        <Route path="/green-score">{() => <Protected component={GreenScore} />}</Route>
        <Route component={NotFound} />
      </Switch>
      </Suspense>
    </>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <AuthProvider>
          <LanguageProvider>
            <TooltipProvider delayDuration={200}>
              <WouterRouter base={import.meta.env.BASE_URL?.replace(/\/$/, '') || ''}>
                <Routes />
              </WouterRouter>
              <Toaster />
            </TooltipProvider>
          </LanguageProvider>
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
