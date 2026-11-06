import React, { useState } from 'react';
import {
  Boxes,
  ShoppingCart,
  ClipboardList,
  FileCheck2,
  ScanBarcode,
  RotateCcw,
  AlertTriangle,
  Scale,
  BarChart3,
  Wifi,
  LogIn,
  Crown,
  Sparkles,
  Zap,
} from 'lucide-react';
import { useRetail } from '../context/RetailContext';
import { SUBSCRIPTION_PLANS, SubscriptionLevel } from '../types';

export type NavTab = 'pos' | 'inventory' | 'orders' | 'grn' | 'stocktake' | 'reports' | 'scanner';

interface NavbarProps {
  currentTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  onOpenQuickScan: () => void;
  onRequestActivateStocktake?: () => void;
  onOpenAuth?: () => void;
  onOpenDevices?: () => void;
  onOpenSubscriptionModal: () => void;
  onOpenAISuggestions: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentTab,
  onSelectTab,
  onOpenQuickScan,
  onRequestActivateStocktake,
  onOpenAuth,
  onOpenDevices,
  onOpenSubscriptionModal,
  onOpenAISuggestions,
}) => {
  const {
    products,
    cart,
    grns,
    activeStocktake,
    resetToSampleData,
    user,
    connectedDevices,
    subscriptionLevel,
  } = useRetail();

  const [confirmReset, setConfirmReset] = useState(false);

  const cartItemCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const lowStockCount = products.filter((p) => p.stock <= p.minThreshold).length;
  const pendingGrnCount = grns.filter((g) => g.status === 'PENDING_INSPECTION').length;
  const isStocktakeActive = activeStocktake && activeStocktake.status === 'IN_PROGRESS';
  const currentPlan = SUBSCRIPTION_PLANS[subscriptionLevel];

  const handleTabClick = (tab: NavTab) => {
    if (tab === 'stocktake' && !currentPlan.stocktakeEnabled) {
      // Level 1 users need Level 2 for stocktake
      onOpenSubscriptionModal();
      return;
    }
    onSelectTab(tab);
    if (tab === 'stocktake' && !isStocktakeActive && onRequestActivateStocktake) {
      onRequestActivateStocktake();
    }
  };

  return (
    <header className="bg-neutral-900 text-white border-b border-neutral-800 sticky top-0 z-30 shadow-md">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="flex items-center justify-between h-16 gap-2">
          {/* Logo & Store Info */}
          <div className="flex items-center space-x-3 shrink-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-600 flex items-center justify-center text-white font-bold shadow-xs">
              <Boxes className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <span className="font-bold text-lg tracking-tight text-white">
                  RetailOS
                </span>
                <span className="text-[10px] bg-emerald-950 text-emerald-400 border border-emerald-800 px-1.5 py-0.5 rounded font-mono font-medium hidden sm:inline">
                  POS &amp; Catalog
                </span>
              </div>
              <p className="text-[10px] text-neutral-400 hidden md:block">
                Store Inventory &amp; Point of Sale
              </p>
            </div>
          </div>

          {/* Center Navigation Tabs */}
          <nav className="hidden lg:flex items-center space-x-1">
            <button
              id="nav-pos"
              onClick={() => handleTabClick('pos')}
              className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                currentTab === 'pos'
                  ? 'bg-neutral-800 text-white shadow-xs'
                  : 'text-neutral-300 hover:text-white hover:bg-neutral-800/70'
              }`}
            >
              <ShoppingCart className="w-4 h-4 text-emerald-400" />
              <span>POS Register</span>
              {cartItemCount > 0 && (
                <span className="bg-emerald-500 text-neutral-950 text-[10px] font-black px-1.5 py-0.2 rounded-full">
                  {cartItemCount}
                </span>
              )}
            </button>

            <button
              id="nav-inventory"
              onClick={() => handleTabClick('inventory')}
              className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                currentTab === 'inventory'
                  ? 'bg-neutral-800 text-white shadow-xs'
                  : 'text-neutral-300 hover:text-white hover:bg-neutral-800/70'
              }`}
            >
              <Boxes className="w-4 h-4 text-sky-400" />
              <span>Inventory</span>
              {lowStockCount > 0 && (
                <span className="bg-amber-500 text-neutral-950 text-[10px] font-bold px-1.5 py-0.2 rounded-full flex items-center space-x-0.5">
                  <AlertTriangle className="w-2.5 h-2.5 inline" />
                  <span>{lowStockCount}</span>
                </span>
              )}
            </button>

            <button
              id="nav-orders"
              onClick={() => handleTabClick('orders')}
              className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                currentTab === 'orders'
                  ? 'bg-neutral-800 text-white shadow-xs'
                  : 'text-neutral-300 hover:text-white hover:bg-neutral-800/70'
              }`}
            >
              <ClipboardList className="w-4 h-4 text-amber-400" />
              <span>Purchase Orders</span>
            </button>

            <button
              id="nav-grn"
              onClick={() => handleTabClick('grn')}
              className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                currentTab === 'grn'
                  ? 'bg-neutral-800 text-white shadow-xs'
                  : 'text-neutral-300 hover:text-white hover:bg-neutral-800/70'
              }`}
            >
              <FileCheck2 className="w-4 h-4 text-violet-400" />
              <span>Goods Received (GRV)</span>
              {pendingGrnCount > 0 && (
                <span className="bg-indigo-500 text-white text-[10px] font-bold px-1.5 py-0.2 rounded-full">
                  {pendingGrnCount}
                </span>
              )}
            </button>

            <button
              id="nav-stocktake"
              onClick={() => handleTabClick('stocktake')}
              className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                currentTab === 'stocktake'
                  ? 'bg-neutral-800 text-white shadow-xs'
                  : 'text-neutral-300 hover:text-white hover:bg-neutral-800/70'
              }`}
            >
              <Scale className={`w-4 h-4 ${isStocktakeActive ? 'text-emerald-400 animate-pulse' : 'text-neutral-400'}`} />
              <span>Stocktake</span>
              {!currentPlan.stocktakeEnabled ? (
                <span className="bg-neutral-800 text-amber-400 border border-amber-800/60 text-[9px] font-bold px-1.5 py-0.2 rounded uppercase">
                  Lvl 2+
                </span>
              ) : isStocktakeActive ? (
                <span className="bg-emerald-500 text-neutral-950 text-[10px] font-extrabold px-1.5 py-0.2 rounded-full uppercase">
                  Active
                </span>
              ) : null}
            </button>

            <button
              id="nav-reports"
              onClick={() => handleTabClick('reports')}
              className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                currentTab === 'reports'
                  ? 'bg-neutral-800 text-white shadow-xs'
                  : 'text-neutral-300 hover:text-white hover:bg-neutral-800/70'
              }`}
            >
              <BarChart3 className="w-4 h-4 text-emerald-400" />
              <span>Reports &amp; Cash Flow</span>
              {currentPlan.hasPopUpAds && (
                <span className="text-[9px] bg-amber-500/20 text-amber-400 border border-amber-500/30 px-1 py-0.2 rounded font-mono">
                  Ad
                </span>
              )}
            </button>

            <button
              id="nav-scanner"
              onClick={() => handleTabClick('scanner')}
              className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                currentTab === 'scanner'
                  ? 'bg-neutral-800 text-white shadow-xs'
                  : 'text-neutral-300 hover:text-white hover:bg-neutral-800/70'
              }`}
            >
              <ScanBarcode className="w-4 h-4 text-emerald-400" />
              <span>Barcodes</span>
            </button>
          </nav>

          {/* Right Action Tools: Subscription, AI, Devices, Auth */}
          <div className="flex items-center space-x-2 shrink-0">
            {/* AI Suggestions Button */}
            <button
              onClick={onOpenAISuggestions}
              className="flex items-center space-x-1.5 bg-gradient-to-r from-purple-900/80 to-indigo-900/80 hover:from-purple-800 hover:to-indigo-800 text-indigo-200 border border-indigo-700/80 px-2.5 py-1.5 rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer group"
              title="Open Gemini AI Retail Suggestions & Store Advisor"
            >
              <Sparkles className="w-3.5 h-3.5 text-indigo-400 group-hover:scale-110 transition-transform" />
              <span className="hidden sm:inline">AI Advisor</span>
            </button>

            {/* Subscription Level Meter & Upgrade Button */}
            <button
              onClick={onOpenSubscriptionModal}
              className={`flex items-center space-x-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer shadow-xs ${
                subscriptionLevel === 4
                  ? 'bg-amber-950/80 text-amber-300 border-amber-700/80 hover:bg-amber-900/80'
                  : subscriptionLevel === 3
                  ? 'bg-sky-950/80 text-sky-300 border-sky-700/80 hover:bg-sky-900/80'
                  : subscriptionLevel === 2
                  ? 'bg-emerald-950/80 text-emerald-300 border-emerald-700/80 hover:bg-emerald-900/80'
                  : 'bg-neutral-800 text-neutral-300 border-neutral-700 hover:border-emerald-500'
              }`}
              title={`Active Plan: ${currentPlan.name}. Click to view or upgrade levels.`}
            >
              <Crown className="w-3.5 h-3.5 shrink-0" />
              <span className="font-mono">Lvl {subscriptionLevel}</span>
              <span className="hidden sm:inline text-[10px] text-neutral-400 font-mono">
                ({products.length}/{currentPlan.productLimit >= 99999 ? '∞' : currentPlan.productLimit})
              </span>
            </button>

            {/* Multi-Device Sync Indicator */}
            <button
              onClick={onOpenDevices}
              className="hidden sm:flex items-center space-x-1.5 bg-neutral-800/80 hover:bg-neutral-800 border border-neutral-700/80 px-2.5 py-1.5 rounded-xl text-xs transition-colors cursor-pointer"
              title="Internet connected devices & multi-device sync status"
            >
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
              </span>
              <Wifi className="w-3.5 h-3.5 text-emerald-400" />
              <span className="font-semibold text-neutral-300 hidden md:inline text-[11px]">
                {connectedDevices.length > 0 ? `${connectedDevices.length} Online` : 'Connected'}
              </span>
            </button>

            {/* User Account / Login Button */}
            <button
              onClick={onOpenAuth}
              className={`flex items-center space-x-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer shadow-xs ${
                user
                  ? 'bg-neutral-800 hover:bg-neutral-700 text-neutral-200 border border-neutral-700'
                  : 'bg-emerald-600 hover:bg-emerald-500 text-white border border-emerald-500'
              }`}
              title={user ? `Signed in as ${user.email || user.displayName}` : 'Log in / connect multiple terminals'}
            >
              {user ? (
                <>
                  <div className="w-4 h-4 rounded-full bg-emerald-700 text-white flex items-center justify-center text-[10px] font-bold">
                    {user.displayName ? user.displayName.charAt(0).toUpperCase() : (user.email ? user.email.charAt(0).toUpperCase() : 'U')}
                  </div>
                  <span className="max-w-[80px] truncate hidden md:inline">
                    {user.displayName || user.email?.split('@')[0]}
                  </span>
                </>
              ) : (
                <>
                  <LogIn className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">Sign In</span>
                </>
              )}
            </button>

            {/* Quick Barcode Scan */}
            <button
              onClick={onOpenQuickScan}
              className="hidden xl:flex items-center space-x-1.5 bg-neutral-800 hover:bg-neutral-700 text-white px-2.5 py-1.5 rounded-xl text-xs font-semibold border border-neutral-700 transition-colors shadow-2xs cursor-pointer"
              title="Quick Barcode Scanner"
            >
              <ScanBarcode className="w-3.5 h-3.5 text-emerald-400" />
              <span>Scan</span>
            </button>

            {/* Reset sample data */}
            {confirmReset ? (
              <div className="flex items-center space-x-1 bg-rose-950/80 border border-rose-800/80 rounded-lg p-1 text-[10px]">
                <span className="text-rose-300 px-1 font-semibold">Reset?</span>
                <button
                  onClick={() => {
                    resetToSampleData();
                    setConfirmReset(false);
                  }}
                  className="px-1.5 py-0.5 bg-rose-600 hover:bg-rose-500 text-white font-bold rounded cursor-pointer"
                >
                  Yes
                </button>
                <button
                  onClick={() => setConfirmReset(false)}
                  className="px-1 py-0.5 bg-neutral-800 text-neutral-300 rounded cursor-pointer"
                >
                  No
                </button>
              </div>
            ) : (
              <button
                onClick={() => setConfirmReset(true)}
                className="p-2 text-neutral-400 hover:text-neutral-200 rounded-lg hover:bg-neutral-800 transition-colors cursor-pointer"
                title="Reset to sample demo store data"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Mobile Navigation Row */}
        <div className="flex lg:hidden overflow-x-auto py-2 space-x-1 border-t border-neutral-800 text-xs scrollbar-none">
          <button
            onClick={() => handleTabClick('pos')}
            className={`px-3 py-1 rounded-md whitespace-nowrap font-medium ${
              currentTab === 'pos' ? 'bg-emerald-600 text-white' : 'text-neutral-300'
            }`}
          >
            POS Register {cartItemCount > 0 ? `(${cartItemCount})` : ''}
          </button>
          <button
            onClick={() => handleTabClick('inventory')}
            className={`px-3 py-1 rounded-md whitespace-nowrap font-medium ${
              currentTab === 'inventory' ? 'bg-emerald-600 text-white' : 'text-neutral-300'
            }`}
          >
            Inventory {lowStockCount > 0 ? `(${lowStockCount} Low)` : ''}
          </button>
          <button
            onClick={() => handleTabClick('orders')}
            className={`px-3 py-1 rounded-md whitespace-nowrap ${
              currentTab === 'orders' ? 'bg-emerald-600 text-white' : 'text-neutral-300'
            }`}
          >
            Orders
          </button>
          <button
            onClick={() => handleTabClick('grn')}
            className={`px-3 py-1 rounded-md whitespace-nowrap ${
              currentTab === 'grn' ? 'bg-emerald-600 text-white' : 'text-neutral-300'
            }`}
          >
            GRV Intake
          </button>
          <button
            onClick={() => handleTabClick('stocktake')}
            className={`px-3 py-1 rounded-md whitespace-nowrap font-bold ${
              currentTab === 'stocktake'
                ? 'bg-emerald-600 text-white'
                : !currentPlan.stocktakeEnabled
                ? 'text-amber-400'
                : 'text-neutral-300'
            }`}
          >
            Stocktake {!currentPlan.stocktakeEnabled ? '🔒 Lvl 2+' : isStocktakeActive ? '● Active' : ''}
          </button>
          <button
            onClick={() => handleTabClick('reports')}
            className={`px-3 py-1 rounded-md whitespace-nowrap font-medium ${
              currentTab === 'reports' ? 'bg-emerald-600 text-white' : 'text-neutral-300'
            }`}
          >
            Reports &amp; Cash Flow {currentPlan.hasPopUpAds ? '(Ad)' : ''}
          </button>
        </div>
      </div>
    </header>
  );
};
