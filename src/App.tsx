import React, { useEffect, useState } from 'react';
import { RetailProvider, useRetail } from './context/RetailContext';
import { AppTab } from './types/retail';
import { SplashScreen } from './components/branding/SplashScreen';
import { LoginOnboardingScreen } from './components/auth/LoginOnboardingScreen';
import { AppShell } from './components/layout/AppShell';
import { DashboardView } from './components/dashboard/DashboardView';
import { PosRegister } from './components/pos/PosRegister';
import { InventoryManager } from './components/inventory/InventoryManager';
import { PurchaseOrdersView } from './components/orders/PurchaseOrdersView';
import { GrnManager } from './components/grv/GrnManager';
import { PartnersWorkspace } from './components/partners/PartnersWorkspace';
import { StocktakeManagerView } from './components/stockwalk/StocktakeManagerView';
import { ShiftZReadView } from './components/shifts/ShiftZReadView';
import { ReportsHub } from './components/reports/ReportsHub';
import { SyncLogView } from './components/sync/SyncLogView';
import { SettingsView } from './components/settings/SettingsView';
import { PaywallModal } from './components/billing/PaywallModal';
import { RateAppModal } from './components/feedback/RateAppModal';
import { FeedbackModal } from './components/feedback/FeedbackModal';

const MusoPosContent: React.FC = () => {
  const {
    activeUser,
    activePermissions,
    isTrialExpired,
    isPaywallOpen,
    openPaywall,
  } = useRetail();
  const [activeTab, setActiveTab] = useState<AppTab>('DASHBOARD');
  const [showSplash, setShowSplash] = useState(true);

  // Whenever user logs in or switches, always land on Dashboard first
  useEffect(() => {
    if (activeUser) {
      setActiveTab('DASHBOARD');
    }
  }, [activeUser?.id]);

  // Show Paywall automatically when 30-day free trial expires
  useEffect(() => {
    if (activeUser && isTrialExpired) {
      openPaywall();
    }
  }, [activeUser?.id, isTrialExpired, openPaywall]);

  // Mandatory Login page first — never skip directly to Dashboard
  if (!activeUser) {
    return (
      <>
        {showSplash && <SplashScreen onComplete={() => setShowSplash(false)} />}
        <LoginOnboardingScreen />
      </>
    );
  }

  const isLockedTab =
    isTrialExpired && (activeTab === 'POS' || activeTab === 'PRODUCTS');

  const renderWorkspace = () => {
    if (isLockedTab) {
      return <PaywallModal isOpen blockingMode />;
    }

    switch (activeTab) {
      case 'DASHBOARD':
        return <DashboardView onNavigate={setActiveTab} />;
      case 'POS':
        return activePermissions.canSellPos ? (
          <PosRegister />
        ) : (
          <DashboardView onNavigate={setActiveTab} />
        );
      case 'PRODUCTS':
        return activePermissions.canManageProducts ? (
          <InventoryManager />
        ) : (
          <DashboardView onNavigate={setActiveTab} />
        );
      case 'ORDERS':
        return activePermissions.canManageOrders ? (
          <PurchaseOrdersView />
        ) : (
          <DashboardView onNavigate={setActiveTab} />
        );
      case 'GRV':
        return activePermissions.canManageGrv ? (
          <GrnManager />
        ) : (
          <DashboardView onNavigate={setActiveTab} />
        );
      case 'PARTNERS':
        return activePermissions.canManageCustomers || activePermissions.canManageSuppliers ? (
          <PartnersWorkspace />
        ) : (
          <DashboardView onNavigate={setActiveTab} />
        );
      case 'STOCKWALK':
        return activePermissions.canDoStockwalk ? (
          <StocktakeManagerView />
        ) : (
          <DashboardView onNavigate={setActiveTab} />
        );
      case 'SHIFTS':
        return activePermissions.canManageShifts ? (
          <ShiftZReadView />
        ) : (
          <DashboardView onNavigate={setActiveTab} />
        );
      case 'REPORTS':
        return activePermissions.canViewReports ? (
          <ReportsHub />
        ) : (
          <DashboardView onNavigate={setActiveTab} />
        );
      case 'SYNC':
        return <SyncLogView />;
      case 'SETTINGS':
        return <SettingsView onNavigate={setActiveTab} />;
      default:
        return <DashboardView onNavigate={setActiveTab} />;
    }
  };

  return (
    <>
      {showSplash && <SplashScreen onComplete={() => setShowSplash(false)} />}
      <AppShell activeTab={activeTab} onSelectTab={setActiveTab}>
        {renderWorkspace()}
      </AppShell>
      <PaywallModal isOpen={isPaywallOpen && !isLockedTab} />
      <RateAppModal />
      <FeedbackModal />
    </>
  );
};

export function App() {
  return (
    <RetailProvider>
      <MusoPosContent />
    </RetailProvider>
  );
}

export default App;
