import React, { useState } from 'react';
import { RetailProvider, useRetail } from './context/RetailContext';
import { Navbar, NavTab } from './components/Navbar';
import { PosRegister } from './components/pos/PosRegister';
import { InventoryManager } from './components/inventory/InventoryManager';
import { PurchaseOrdersView } from './components/orders/PurchaseOrdersView';
import { GrnManager } from './components/grn/GrnManager';
import { ReportsHub } from './components/reports/ReportsHub';
import { StocktakeManagerView } from './components/stocktake/StocktakeManagerView';
import { BarcodeStationView } from './components/scanner/BarcodeStationView';
import { SubscriptionModal } from './components/subscription/SubscriptionModal';
import { ReportAdModal } from './components/subscription/ReportAdModal';
import { AISuggestionsModal } from './components/ai/AISuggestionsModal';
import { AuthModal } from './components/auth/AuthModal';
import { ConnectedDevicesModal } from './components/auth/ConnectedDevicesModal';
import { PurchaseOrder, SubscriptionLevel } from './types';
import { Database, Sparkles, Crown } from 'lucide-react';

function RetailApp() {
  const { subscriptionLevel } = useRetail();
  const [currentTab, setCurrentTab] = useState<NavTab>('pos');

  // Modals state
  const [isSubscriptionModalOpen, setIsSubscriptionModalOpen] = useState(false);
  const [targetSubLevel, setTargetSubLevel] = useState<SubscriptionLevel | undefined>(undefined);
  const [isAdModalOpen, setIsAdModalOpen] = useState(false);
  const [isAiSuggestionsOpen, setIsAiSuggestionsOpen] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isConnectedDevicesOpen, setIsConnectedDevicesOpen] = useState(false);

  // Workflow bridge state: passing PO to GRN
  const [poForGrn, setPoForGrn] = useState<PurchaseOrder | null>(null);

  const handleOpenGrnForPo = (po: PurchaseOrder) => {
    setPoForGrn(po);
    setCurrentTab('grn');
  };

  const handleSelectTab = (tab: NavTab) => {
    setCurrentTab(tab);
    // If selecting reports on Level 1, trigger the ReportAdModal!
    if (tab === 'reports' && subscriptionLevel === 1) {
      setIsAdModalOpen(true);
    }
  };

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
      />

      {/* Main Workspace Tabs */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">
        {currentTab === 'pos' && (
          <PosRegister
            onOpenQuickScan={() => setCurrentTab('scanner')}
            onNavigateToOrders={(tab) => setCurrentTab(tab)}
            onOpenUpgradeModal={() => setIsSubscriptionModalOpen(true)}
          />
        )}

        {currentTab === 'inventory' && (
          <InventoryManager
            onOpenQuickScan={() => setCurrentTab('scanner')}
            onOpenSubscriptionModal={() => setIsSubscriptionModalOpen(true)}
            onOpenAISuggestions={() => setIsAiSuggestionsOpen(true)}
          />
        )}

        {currentTab === 'orders' && (
          <PurchaseOrdersView onOpenGrnForPo={handleOpenGrnForPo} />
        )}

        {currentTab === 'grn' && (
          <GrnManager
            initialPoForGrn={poForGrn}
            onClearInitialPo={() => setPoForGrn(null)}
            onNavigateToReports={() => handleSelectTab('reports')}
          />
        )}

        {currentTab === 'stocktake' && (
          <StocktakeManagerView
            onOpenUpgradeModal={() => {
              setTargetSubLevel(2);
              setIsSubscriptionModalOpen(true);
            }}
            onOpenQuickScan={() => setCurrentTab('scanner')}
          />
        )}

        {currentTab === 'reports' && (
          <ReportsHub
            onOpenAdModal={() => setIsAdModalOpen(true)}
            onOpenUpgradeModal={() => {
              setTargetSubLevel(2);
              setIsSubscriptionModalOpen(true);
            }}
          />
        )}

        {currentTab === 'scanner' && <BarcodeStationView />}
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
            <span className="flex items-center space-x-1 text-indigo-400">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Gemini 3.8 Flash AI</span>
            </span>
          </div>

          <div className="flex items-center space-x-3 font-mono text-[11px] text-neutral-400">
            <span>Terminal: Online</span>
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

      <ConnectedDevicesModal
        isOpen={isConnectedDevicesOpen}
        onClose={() => setIsConnectedDevicesOpen(false)}
        onOpenAuth={() => {
          setIsConnectedDevicesOpen(false);
          setIsAuthModalOpen(true);
        }}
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
