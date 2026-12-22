import {Loader2} from 'lucide-react';
import {WafrProvider, useWafr} from './context/WafrContext';
import {AppShell} from './components/AppShell';
import {PortalLoginView} from './components/PortalLoginView';
import {LandingPage} from './pages/LandingPage';
import {CustomerWalletPage} from './pages/CustomerWalletPage';
import {MerchantDashboardPage} from './pages/MerchantDashboardPage';
import {EmployeeDashboardPage} from './pages/EmployeeDashboardPage';
import {AdminDashboardPage} from './pages/AdminDashboardPage';
import {PointsStampsPage} from './pages/PointsStampsPage';
import {RewardsQrPage} from './pages/RewardsQrPage';
import {TransactionsPage} from './pages/TransactionsPage';

function AuthLoadingScreen() {
  return (
    <div className="min-h-screen bg-[#F4F7FB] flex items-center justify-center p-6">
      <div className="flex flex-col items-center gap-3 text-[#071022]">
        <Loader2 className="w-7 h-7 animate-spin text-[#1D63ED]" />
        <p className="text-sm font-medium text-slate-600">جارٍ التحقق من الجلسة...</p>
      </div>
    </div>
  );
}

function WafrRouter() {
  const {route, authUserProfile, authLoading} = useWafr();

  if (route === 'landing') {
    return <LandingPage />;
  }

  const isProtectedPortal = route === 'admin' || route === 'merchant' || route === 'employee';

  if (isProtectedPortal) {
    if (authLoading) {
      return <AuthLoadingScreen />;
    }
    if (!authUserProfile) {
      return <PortalLoginView />;
    }
  }

  // Enforce strict role-based destination
  let effectiveRoute = route;
  if (authUserProfile?.role === 'staff' && (route === 'admin' || route === 'merchant')) {
    effectiveRoute = 'employee';
  } else if (authUserProfile?.role === 'owner' && route === 'admin') {
    effectiveRoute = 'merchant';
  }

  return (
    <AppShell>
      {effectiveRoute === 'customer' && <CustomerWalletPage />}
      {effectiveRoute === 'merchant' && <MerchantDashboardPage />}
      {effectiveRoute === 'employee' && <EmployeeDashboardPage />}
      {effectiveRoute === 'admin' && <AdminDashboardPage />}
      {effectiveRoute === 'stamps' && <PointsStampsPage />}
      {effectiveRoute === 'rewards' && <RewardsQrPage />}
      {effectiveRoute === 'transactions' && <TransactionsPage />}
    </AppShell>
  );
}

export default function App() {
  return (
    <WafrProvider>
      <WafrRouter />
    </WafrProvider>
  );
}
