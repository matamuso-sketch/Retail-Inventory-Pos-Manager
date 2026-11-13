import React, { useState } from 'react';
import { RetailProvider, useRetail } from './context/RetailContext';
import { Navbar, NavTab } from './components/Navbar';
import { PosRegister } from './components/pos/PosRegister';
import { InventoryManager } from './components/inventory/InventoryManager';
import { PurchaseOrdersView } from './components/orders/PurchaseOrdersView';
import { GrnManager } from './components/grn/GrnManager';
import { CustomersView } from './components/customers/CustomersView';
import { ReportsHub } from './components/reports/ReportsHub';
import { StocktakeManagerView } from './components/stocktake/StocktakeManagerView';
import { BarcodeStationView } from './components/scanner/BarcodeStationView';
import { SubscriptionModal } from './components/subscription/SubscriptionModal';
import { ReportAdModal } from './components/subscription/ReportAdModal';
import { AISuggestionsModal } from './components/ai/AISuggestionsModal';
import { AuthModal } from './components/auth/AuthModal';
import { PinSwitchModal } from './components/auth/PinSwitchModal';
import { AccessDeniedCard } from './components/auth/AccessDeniedCard';
import { ConnectedDevicesModal } from './components/auth/ConnectedDevicesModal';
import { ExchangeRateModal } from './components/currency/ExchangeRateModal';
import { ShiftZReadView } from './components/shifts/ShiftZReadView';
import { UsersPermissionsView } from './components/users/UsersPermissionsView';
import { PurchaseOrder, ROLE_DEFINITIONS, SubscriptionLevel } from './types';
import { Database, Sparkles, Crown, ShieldCheck } from 'lucide-react';

function RetailApp() {
  const { subscriptionLevel, activeStoreUser, hasPermission, activeShift } = useRetail();
  const [currentTab, setCurrentTab] = useState<NavTab>('pos');

  // Modals state
  const [isSubscriptionModalOpen, setIsSubscriptionModalOpen] = useState(false);
  const [targetSubLevel, setTargetSubLevel] = useState<SubscriptionLevel | undefined>(undefined);
  const [isAdModalOpen, setIsAdModalOpen] = useState(false);
  const [isAiSuggestionsOpen, setIsAiSuggestionsOpen] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isPinSwitchOpen, setIsPinSwitchOpen] = useState(false);
  const [isConnectedDevicesOpen, setIsConnectedDevicesOpen] = useState(false);
  const [isExchangeRatesOpen, setIsExchangeRatesOpen] = useState(false);

  // Workflow bridge state: passing PO to GRN
  const [poForGrn, setPoForGrn] = useState<PurchaseOrder | null>(null);

  const handleOpenGrnForPo = (po: PurchaseOrder) => {
    setPoForGrn(po);
    setCurrentTab('grn');
  };

  const handleSelectTab = (tab: NavTab) => {
    setCurrentTab(tab);
    // If selecting reports on Level 1 (and user has permission), trigger the ReportAdModal!
    if (tab === 'reports' && subscriptionLevel === 1 && hasPermission('accessReports')) {
      setIsAdModalOpen(true);
    }
  };

  const canAccessShifts =
    hasPermission('accessPos') ||
    activeStoreUser.role === 'MANAGER' ||
    activeStoreUser.role === 'ADMIN' ||
    hasPermission('canManageUsers');

  return (
    <div className="min-h-screen bg-neutral-950 text-neutral-100 flex flex-col font-sans selection:bg-emerald-500 selection:text-neutral-950">
      {/* Top Navbar */}
      <Navbar
        currentTab={currentTab}
        onSelectTab={handleSelectTab}
        onOpenQuickScan={() => setCurrentTab('scanner')}
        onOpenAuth={() => setIsAuthModalOpen(true)}
        onOpenDevices={() => setIsConnectedDevicesOpen(true)}
        onOpenSubscriptionModal={() => {
          setTargetSubLevel(undefined);
          setIsSubscriptionModalOpen(true);
        }}
        onOpenAISuggestions={() => setIsAiSuggestionsOpen(true)}
        onOpenExchangeRates={() => setIsExchangeRatesOpen(true)}
        onOpenPinSwitch={() => setIsPinSwitchOpen(true)}
      />

      {/* Main Workspace Tabs */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">
        {currentTab === 'pos' &&
          (hasPermission('accessPos') ? (
            <PosRegister
              onOpenQuickScan={() => setCurrentTab('scanner')}
              onNavigateToOrders={(tab) => setCurrentTab(tab)}
              onOpenUpgradeModal={() => setIsSubscriptionModalOpen(true)}
              onOpenPinSwitch={() => setIsPinSwitchOpen(true)}
            />
          ) : (
            <AccessDeniedCard
              screenName="POS Register"
              requiredPermissionLabel="Access POS"
              onOpenPinSwitch={() => setIsPinSwitchOpen(true)}
            />
          ))}

        {currentTab === 'shifts' &&
          (canAccessShifts ? (
            <ShiftZReadView onShiftStarted={() => setCurrentTab('pos')} />
          ) : (
            <AccessDeniedCard
              screenName="Start of Day & Z-Read"
              requiredPermissionLabel="Access POS"
              onOpenPinSwitch={() => setIsPinSwitchOpen(true)}
            />
          ))}

        {currentTab === 'inventory' &&
          (hasPermission('accessInventory') ? (
            <InventoryManager
              onOpenQuickScan={() => setCurrentTab('scanner')}
              onOpenSubscriptionModal={() => setIsSubscriptionModalOpen(true)}
              onOpenAISuggestions={() => setIsAiSuggestionsOpen(true)}
            />
          ) : (
            <AccessDeniedCard
              screenName="Inventory Catalog"
              requiredPermissionLabel="Access Inventory"
              onOpenPinSwitch={() => setIsPinSwitchOpen(true)}
            />
          ))}

        {currentTab === 'orders' &&
          (hasPermission('accessInventory') ? (
            <PurchaseOrdersView onOpenGrnForPo={handleOpenGrnForPo} />
          ) : (
            <AccessDeniedCard
              screenName="Purchase Orders"
              requiredPermissionLabel="Access Inventory"
              onOpenPinSwitch={() => setIsPinSwitchOpen(true)}
            />
          ))}

        {currentTab === 'grn' &&
          (hasPermission('accessInventory') ? (
            <GrnManager
              initialPoForGrn={poForGrn}
              onClearInitialPo={() => setPoForGrn(null)}
              onNavigateToReports={() => handleSelectTab('reports')}
            />
          ) : (
            <AccessDeniedCard
              screenName="Goods Received (GRV)"
              requiredPermissionLabel="Access Inventory"
              onOpenPinSwitch={() => setIsPinSwitchOpen(true)}
            />
          ))}

        {currentTab === 'customers' &&
          (hasPermission('accessPos') || hasPermission('accessInventory') ? (
            <CustomersView />
          ) : (
            <AccessDeniedCard
              screenName="Credit Accounts"
              requiredPermissionLabel="Access POS or Access Inventory"
              onOpenPinSwitch={() => setIsPinSwitchOpen(true)}
            />
          ))}

        {currentTab === 'stocktake' &&
          (hasPermission('accessStockwalkExcel') ? (
            <StocktakeManagerView
              onOpenUpgradeModal={() => {
                setTargetSubLevel(2);
                setIsSubscriptionModalOpen(true);
              }}
              onOpenQuickScan={() => setCurrentTab('scanner')}
              onOpenPinSwitch={() => setIsPinSwitchOpen(true)}
            />
          ) : (
            <AccessDeniedCard
              screenName="Stockwalk & Excel Export"
              requiredPermissionLabel="Access Stockwalk Excel Export"
              onOpenPinSwitch={() => setIsPinSwitchOpen(true)}
            />
          ))}

        {currentTab === 'reports' &&
          (hasPermission('accessReports') ? (
            <ReportsHub
              onOpenAdModal={() => setIsAdModalOpen(true)}
              onOpenUpgradeModal={() => {
                setTargetSubLevel(2);
                setIsSubscriptionModalOpen(true);
              }}
              onOpenPinSwitch={() => setIsPinSwitchOpen(true)}
            />
          ) : (
            <AccessDeniedCard
              screenName="Reports & Cash Flow"
              requiredPermissionLabel="Access Reports"
              onOpenPinSwitch={() => setIsPinSwitchOpen(true)}
            />
          ))}

        {currentTab === 'scanner' &&
          (hasPermission('accessInventory') ? (
            <BarcodeStationView />
          ) : (
            <AccessDeniedCard
              screenName="Barcode Station"
              requiredPermissionLabel="Access Inventory"
              onOpenPinSwitch={() => setIsPinSwitchOpen(true)}
            />
          ))}

        {currentTab === 'users' && (
          <UsersPermissionsView onOpenPinSwitch={() => setIsPinSwitchOpen(true)} />
        )}
      </main>

      {/* Footer Status Bar */}
      <footer className="bg-neutral-950 border-t border-neutral-900 py-3 px-6 text-xs text-neutral-500">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          <div className="flex items-center space-x-3">
            <span className="flex items-center space-x-1.5 font-mono text-emerald-400 font-semibold">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>RETAILOS ENGINE V4.2 ACTIVE</span>
            </span>
            <span>&bull;</span>
            <span className="flex items-center space-x-1">
              <Database className="w-3.5 h-3.5 text-neutral-400" />
              <span>Firestore Real-Time Sync</span>
            </span>
            <span>&bull;</span>
            <span className="flex items-center space-x-1 text-purple-300">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>
                {activeStoreUser.displayName} ({ROLE_DEFINITIONS[activeStoreUser.role].badgeLabel})
              </span>
            </span>
          </div>

          <div className="flex items-center space-x-3 font-mono text-[11px] text-neutral-400">
            <button
              onClick={() => setCurrentTab('shifts')}
              className="hover:text-emerald-400 transition-colors cursor-pointer"
            >
              {activeShift ? `Shift: ${activeShift.shiftNumber} (${activeShift.tillName})` : 'Shift: Closed'}
            </button>
            <span>&bull;</span>
            <button
              onClick={() => setIsSubscriptionModalOpen(true)}
              className="hover:text-emerald-400 flex items-center space-x-1 cursor-pointer transition-colors"
            >
              <Crown className="w-3.5 h-3.5 text-amber-400" />
              <span>Subscription Tier: Level {subscriptionLevel}</span>
            </button>
          </div>
        </div>
      </footer>

      {/* Modals */}
      <SubscriptionModal
        isOpen={isSubscriptionModalOpen}
        onClose={() => setIsSubscriptionModalOpen(false)}
        targetLevel={targetSubLevel}
      />

      <ReportAdModal
        isOpen={isAdModalOpen}
        onClose={() => setIsAdModalOpen(false)}
        onUpgrade={() => {
          setTargetSubLevel(2);
          setIsSubscriptionModalOpen(true);
        }}
      />

      <AISuggestionsModal
        isOpen={isAiSuggestionsOpen}
        onClose={() => setIsAiSuggestionsOpen(false)}
        onOpenUpgradeModal={() => setIsSubscriptionModalOpen(true)}
        onNavigateToOrders={() => setCurrentTab('orders')}
      />

      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
      />

      <PinSwitchModal
        isOpen={isPinSwitchOpen}
        onClose={() => setIsPinSwitchOpen(false)}
      />

      <ConnectedDevicesModal
        isOpen={isConnectedDevicesOpen}
        onClose={() => setIsConnectedDevicesOpen(false)}
        onOpenAuth={() => {
          setIsConnectedDevicesOpen(false);
          setIsAuthModalOpen(true);
        }}
      />

      <ExchangeRateModal
        isOpen={isExchangeRatesOpen}
        onClose={() => setIsExchangeRatesOpen(false)}
      />
    </div>
  );
}

export function App() {
  return (
    <RetailProvider>
      <RetailApp />
    </RetailProvider>
  );
}

export default App;
