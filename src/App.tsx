import React, { useEffect, useState } from 'react';
import { RetailProvider, useRetail } from './context/RetailContext';
import { AppTab } from './types/retail';
import { toLocalDateKey } from './utils/stockReport';
import { SplashScreen } from './components/branding/SplashScreen';
import { LandingPage } from './components/landing/LandingPage';
import { AuthEntryTab, LoginOnboardingScreen } from './components/auth/LoginOnboardingScreen';
import { AppShell } from './components/layout/AppShell';
import { DashboardView } from './components/dashboard/DashboardView';
import { PosWorkspace } from './components/pos/PosWorkspace';
import { InventoryManager } from './components/inventory/InventoryManager';
import { PurchaseOrdersView } from './components/orders/PurchaseOrdersView';
import { GrnManager } from './components/grv/GrnManager';
import { PartnersWorkspace } from './components/partners/PartnersWorkspace';
import { PromotionsView } from './components/promotions/PromotionsView';
import { QuotationsView } from './components/quotations/QuotationsView';
import { CommissionWorkspace } from './components/commission/CommissionWorkspace';
import { StocktakeManagerView } from './components/stockwalk/StocktakeManagerView';
import { ProductionView } from './components/production/ProductionView';
import { DayLockModal } from './components/shifts/DayLockModal';
import { ShiftZReadView } from './components/shifts/ShiftZReadView';
import { ReportsHub, ReportsHubTab } from './components/reports/ReportsHub';
import { ExpensesView } from './components/expenses/ExpensesView';
import { SyncLogView } from './components/sync/SyncLogView';
import { SettingsSection, SettingsView } from './components/settings/SettingsView';
import { PaywallModal } from './components/billing/PaywallModal';
import { RateAppModal } from './components/feedback/RateAppModal';
import { FeedbackModal } from './components/feedback/FeedbackModal';
import { PublicLegalManualPages } from './components/legal/PublicLegalManualPages';
import { resolveRouteGuard } from './utils/authAccess';
import {
  AppPathRoute,
  navigateToAppRoute,
  navigateToPublicPage,
  parseAppRouteFromLocation,
  parsePublicRouteFromLocation,
  PublicRouteState,
  subscribeAppRouteChanges,
  subscribePublicRouteChanges,
} from './utils/publicRoutes';

const MusoPosContent: React.FC = () => {
  const {
    activeUser,
    loginMode,
    switchLoginMode,
    activePermissions,
    isShopInitialized,
    staffUsers,
    shifts,
    isTrialExpired,
    isPaywallOpen,
    openPaywall,
    clearStatusToast,
    cloudTabRedirectRequested,
    clearCloudTabRedirect,
  } = useRetail();
  const todayKey = toLocalDateKey(new Date().toISOString());
  const hasUnclosedPriorDay = shifts.some((sh) => {
    if (sh.status !== 'OPEN') return false;
    const bDate = sh.businessDate || toLocalDateKey(sh.openedAt);
    return bDate < todayKey;
  });
  const [activeTab, setActiveTab] = useState<AppTab>('DASHBOARD');
  const [reportsInitialTab, setReportsInitialTab] = useState<ReportsHubTab | undefined>(undefined);
  const [settingsInitialSection, setSettingsInitialSection] = useState<SettingsSection>('PROFILE');
  const [focusedExpenseId, setFocusedExpenseId] = useState<string | null>(null);
  const [showSplash, setShowSplash] = useState(false);
  const [showAuthPortal, setShowAuthPortal] = useState(false);
  const [authInitialTab, setAuthInitialTab] = useState<AuthEntryTab>('PIN_LOGIN');
  const [routeDeniedMsg, setRouteDeniedMsg] = useState<string | null>(null);
  const [publicRoute, setPublicRoute] = useState<PublicRouteState>(() =>
    parsePublicRouteFromLocation()
  );
  const [appRoute, setAppRoute] = useState<AppPathRoute>(() =>
    parseAppRouteFromLocation()
  );
  const prevActiveUserIdRef = React.useRef<string>('');

  useEffect(() => {
    const unsubPublic = subscribePublicRouteChanges(setPublicRoute);
    const unsubApp = subscribeAppRouteChanges(setAppRoute);
    return () => {
      unsubPublic();
      unsubApp();
    };
  }, []);

  const routeGuard = resolveRouteGuard({
    activeUser,
    loginMode,
    appRoute,
  });

  // Synchronize URL and loginMode when authenticated or redirected by route guards
  useEffect(() => {
    if (publicRoute.route) return;
    const curId = activeUser?.id || '';
    const prevId = prevActiveUserIdRef.current;

    if (cloudTabRedirectRequested) {
      setAuthInitialTab('CLOUD');
      setShowAuthPortal(true);
      if (appRoute !== 'LOGIN') {
        navigateToAppRoute('LOGIN', true);
      }
      clearCloudTabRedirect();
      prevActiveUserIdRef.current = curId;
      return;
    }

    if (prevId && !curId) {
      // User just logged out -> land cleanly on Login page
      setAuthInitialTab('PIN_LOGIN');
      setShowAuthPortal(true);
      if (appRoute !== 'LOGIN') {
        navigateToAppRoute('LOGIN', true);
      }
    }
    prevActiveUserIdRef.current = curId;

    if (!activeUser) return;

    if (routeGuard.deniedMessage) {
      setRouteDeniedMsg(routeGuard.deniedMessage);
    }

    if (routeGuard.targetWorkspace === 'POS' && loginMode !== 'pos') {
      switchLoginMode('pos');
    } else if (
      routeGuard.targetWorkspace === 'BACKOFFICE' &&
      loginMode !== 'backoffice' &&
      activeUser.role !== 'CASHIER'
    ) {
      switchLoginMode('backoffice');
    }

    if (routeGuard.redirectTo) {
      navigateToAppRoute(routeGuard.redirectTo, true);
    }
  }, [
    publicRoute.route,
    activeUser,
    loginMode,
    appRoute,
    routeGuard.redirectTo,
    routeGuard.deniedMessage,
    routeGuard.targetWorkspace,
    switchLoginMode,
    cloudTabRedirectRequested,
    clearCloudTabRedirect,
  ]);

  const navigateTo = (tab: AppTab) => {
    clearStatusToast();
    setFocusedExpenseId(null);
    if (tab === 'POS') {
      if (activePermissions.canSellPos && !hasUnclosedPriorDay) {
        const res = switchLoginMode('pos');
        if (res.ok) {
          navigateToAppRoute('POS');
        }
      }
      return;
    }
    if (tab === 'REPORTS') {
      setReportsInitialTab(undefined);
    } else if (tab === 'STOCKWALK') {
      setReportsInitialTab('STOCKWALK');
    } else if (tab === 'SETTINGS') {
      setSettingsInitialSection('PROFILE');
    }
    setActiveTab(tab);
  };

  const openExpenseScreen = (expenseId?: string) => {
    clearStatusToast();
    setFocusedExpenseId(expenseId || null);
    setActiveTab('EXPENSES');
  };

  const openReportVisibilitySettings = () => {
    setFocusedExpenseId(null);
    setSettingsInitialSection('REPORTS');
    setActiveTab('SETTINGS');
  };

  // Whenever user logs in or switches, always land on Back Office Dashboard by default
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

  const handleLaunchApp = (initialTab: AuthEntryTab = 'PIN_LOGIN') => {
    setAuthInitialTab(initialTab);
    setShowAuthPortal(true);
    setShowSplash(false);
    navigateToAppRoute('LOGIN');
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  // Public Legal & User Manual pages (/privacy-policy, /user-manual, /terms) — accessible WITHOUT login and from inside the app
  if (publicRoute.route) {
    return (
      <PublicLegalManualPages
        route={publicRoute.route}
        initialSection={publicRoute.section}
        isAuthenticated={Boolean(activeUser)}
        onBack={() => navigateToPublicPage(null)}
      />
    );
  }

  // Unauthenticated routing: /pos, /backoffice, or /login open the redesigned Login Screen directly
  if (!activeUser) {
    const isDirectAuthPath =
      appRoute === 'LOGIN' || appRoute === 'POS' || appRoute === 'BACKOFFICE';
    if (!showAuthPortal && !isDirectAuthPath) {
      return (
        <LandingPage
          onLaunchApp={handleLaunchApp}
          hasExistingShop={isShopInitialized && staffUsers.length > 0}
        />
      );
    }

    return (
      <>
        {showSplash && <SplashScreen onComplete={() => setShowSplash(false)} />}
        <LoginOnboardingScreen
          initialTab={isDirectAuthPath && !showAuthPortal ? 'PIN_LOGIN' : authInitialTab}
          initialMode={appRoute === 'BACKOFFICE' ? 'backoffice' : 'pos'}
          onBackToLanding={() => {
            setShowAuthPortal(false);
            navigateToAppRoute('LANDING');
          }}
        />
      </>
    );
  }

  // Dedicated POS Till Workspace (completely separated from Back Office, DayLockModal, & admin menus)
  if (routeGuard.targetWorkspace === 'POS') {
    if (isTrialExpired) {
      return <PaywallModal isOpen blockingMode />;
    }
    return (
      <>
        {showSplash && <SplashScreen onComplete={() => setShowSplash(false)} />}
        <PosWorkspace
          deniedNotice={routeDeniedMsg}
          onDismissDenied={() => setRouteDeniedMsg(null)}
        />
        <PaywallModal isOpen={isPaywallOpen} />
        <RateAppModal />
        <FeedbackModal />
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
        return <DashboardView onNavigate={navigateTo} onOpenExpense={openExpenseScreen} />;
      case 'POS':
        return <DashboardView onNavigate={navigateTo} onOpenExpense={openExpenseScreen} />;
      case 'PRODUCTS':
        return activePermissions.canManageProducts ? (
          <InventoryManager />
        ) : (
          <DashboardView onNavigate={navigateTo} />
        );
      case 'ORDERS':
        return activePermissions.canManageOrders ? (
          <PurchaseOrdersView />
        ) : (
          <DashboardView onNavigate={navigateTo} />
        );
      case 'GRV':
        return activePermissions.canManageGrv ? (
          <GrnManager />
        ) : (
          <DashboardView onNavigate={navigateTo} />
        );
      case 'PARTNERS':
        return activePermissions.canManageCustomers || activePermissions.canManageSuppliers ? (
          <PartnersWorkspace />
        ) : (
          <DashboardView onNavigate={navigateTo} />
        );
      case 'PROMOTIONS':
        return <PromotionsView />;
      case 'QUOTATIONS':
        return activePermissions.canSellPos ||
          activePermissions.canManageCustomers ||
          activePermissions.canViewReports ? (
          <QuotationsView />
        ) : (
          <DashboardView onNavigate={navigateTo} />
        );
      case 'COMMISSION':
        return activePermissions.canSellPos ||
          activePermissions.canManageProducts ||
          activePermissions.canViewReports ? (
          <CommissionWorkspace />
        ) : (
          <DashboardView onNavigate={navigateTo} onOpenExpense={openExpenseScreen} />
        );
      case 'PRODUCTION':
        return activePermissions.canManageProducts ? (
          <ProductionView />
        ) : (
          <DashboardView onNavigate={navigateTo} />
        );
      case 'STOCKTAKE':
        return activePermissions.canDoStockwalk ? (
          <StocktakeManagerView />
        ) : (
          <DashboardView onNavigate={navigateTo} />
        );
      case 'STOCKWALK':
        return activePermissions.canViewReports ? (
          <ReportsHub
            initialTab="STOCKWALK"
            onOpenReportSettings={
              activePermissions.canManageSettings ? openReportVisibilitySettings : undefined
            }
          />
        ) : (
          <DashboardView onNavigate={navigateTo} />
        );
      case 'SHIFTS':
        return activePermissions.canManageShifts ? (
          <ShiftZReadView />
        ) : (
          <DashboardView onNavigate={navigateTo} />
        );
      case 'EXPENSES':
        return activePermissions.canAddExpenses ||
          activePermissions.canApproveExpenses ||
          activePermissions.canViewReports ? (
          <ExpensesView
            initialExpenseId={focusedExpenseId}
            onClearInitialExpense={() => setFocusedExpenseId(null)}
            onOpenCodesPage={
              activePermissions.canViewReports || activePermissions.canManageSettings
                ? () => {
                    setReportsInitialTab('EXPENSE_CODES');
                    setActiveTab('REPORTS');
                  }
                : undefined
            }
          />
        ) : (
          <DashboardView onNavigate={navigateTo} onOpenExpense={openExpenseScreen} />
        );
      case 'REPORTS':
        return activePermissions.canViewReports ||
          activePermissions.canAddExpenses ||
          activePermissions.canApproveExpenses ? (
          <ReportsHub
            initialTab={reportsInitialTab}
            onOpenReportSettings={
              activePermissions.canManageSettings ? openReportVisibilitySettings : undefined
            }
          />
        ) : (
          <DashboardView onNavigate={navigateTo} onOpenExpense={openExpenseScreen} />
        );
      case 'SYNC':
        return <SyncLogView />;
      case 'SETTINGS':
        return (
          <SettingsView
            initialSection={settingsInitialSection}
            onNavigate={navigateTo}
            onOpenExpenseCodes={() => {
              setReportsInitialTab('EXPENSE_CODES');
              setActiveTab('REPORTS');
            }}
          />
        );
      default:
        return <DashboardView onNavigate={navigateTo} onOpenExpense={openExpenseScreen} />;
    }
  };

  return (
    <>
      {showSplash && <SplashScreen onComplete={() => setShowSplash(false)} />}
      <AppShell activeTab={activeTab} onSelectTab={navigateTo} onOpenExpense={openExpenseScreen}>
        {renderWorkspace()}
      </AppShell>
      <DayLockModal />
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
