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
  Users,
  Coins,
  Clock,
  ShieldCheck,
  KeyRound,
  Lock,
} from 'lucide-react';
import { useRetail } from '../context/RetailContext';
import { ROLE_DEFINITIONS, SUBSCRIPTION_PLANS } from '../types';

export type NavTab =
  | 'pos'
  | 'shifts'
  | 'inventory'
  | 'orders'
  | 'grn'
  | 'customers'
  | 'stocktake'
  | 'reports'
  | 'scanner'
  | 'users';

interface NavbarProps {
  currentTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  onOpenQuickScan: () => void;
  onRequestActivateStocktake?: () => void;
  onOpenAuth?: () => void;
  onOpenDevices?: () => void;
  onOpenSubscriptionModal: () => void;
  onOpenAISuggestions: () => void;
  onOpenExchangeRates?: () => void;
  onOpenPinSwitch: () => void;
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
  onOpenExchangeRates,
  onOpenPinSwitch,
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
    customers,
    exchangeRates,
    activeStoreUser,
    hasPermission,
    activeShift,
    pendingZReadShift,
  } = useRetail();

  const zigRate = exchangeRates.find((r) => r.code === 'ZiG')?.rate || 27.5;

  const [confirmReset, setConfirmReset] = useState(false);

  const cartItemCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const lowStockCount = products.filter((p) => p.stock <= p.minThreshold).length;
  const pendingGrnCount = grns.filter((g) => g.status === 'PENDING_INSPECTION').length;
  const customersWithAdvanceCount = customers.filter((c) => c.advanceBalance > 0).length;
  const isStocktakeActive = activeStocktake && activeStocktake.status === 'IN_PROGRESS';
  const currentPlan = SUBSCRIPTION_PLANS[subscriptionLevel];
  const activeRoleMeta = ROLE_DEFINITIONS[activeStoreUser.role];

  const handleTabClick = (tab: NavTab) => {
    if (tab === 'stocktake' && hasPermission('accessStockwalkExcel') && !currentPlan.stocktakeEnabled) {
      onOpenSubscriptionModal();
      return;
    }
    onSelectTab(tab);
    if (tab === 'stocktake' && hasPermission('accessStockwalkExcel') && !isStocktakeActive && onRequestActivateStocktake) {
      onRequestActivateStocktake();
    }
  };

  return (
    <header className="bg-neutral-900 text-white border-b border-neutral-800 sticky top-0 z-30 shadow-md">
      <div className="max-w-[1440px] mx-auto px-3 sm:px-5">
        <div className="flex items-center justify-between h-16 gap-2">
          {/* Logo & Store Info */}
          <div className="flex items-center space-x-2.5 shrink-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-600 flex items-center justify-center text-white font-bold shadow-xs">
              <Boxes className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <span className="font-bold text-base tracking-tight text-white">
                  RetailOS
                </span>
                <span className="text-[10px] bg-emerald-950 text-emerald-400 border border-emerald-800 px-1.5 py-0.5 rounded font-mono font-medium hidden xl:inline">
                  POS
                </span>
              </div>
              <p className="text-[10px] text-neutral-400 hidden 2xl:block">
                Store Operations &amp; Z-Read
              </p>
            </div>
          </div>

          {/* Center Navigation Tabs */}
          <nav className="hidden lg:flex items-center space-x-0.5 overflow-x-auto scrollbar-none">
            <button
              id="nav-pos"
              onClick={() => handleTabClick('pos')}
              className={`flex items-center space-x-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer shrink-0 ${
                currentTab === 'pos'
                  ? 'bg-neutral-800 text-white shadow-xs'
                  : 'text-neutral-300 hover:text-white hover:bg-neutral-800/70'
              }`}
            >
              <ShoppingCart className="w-3.5 h-3.5 text-emerald-400" />
              <span>POS</span>
              {!hasPermission('accessPos') && <Lock className="w-3 h-3 text-rose-400" />}
              {cartItemCount > 0 && (
                <span className="bg-emerald-500 text-neutral-950 text-[10px] font-black px-1.5 py-0.2 rounded-full">
                  {cartItemCount}
                </span>
              )}
            </button>

            <button
              id="nav-shifts"
              onClick={() => handleTabClick('shifts')}
              className={`flex items-center space-x-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer shrink-0 ${
                currentTab === 'shifts'
                  ? 'bg-neutral-800 text-white shadow-xs'
                  : 'text-neutral-300 hover:text-white hover:bg-neutral-800/70'
              }`}
            >
              <Clock className="w-3.5 h-3.5 text-amber-400" />
              <span>Shifts / Z-Read</span>
              {pendingZReadShift ? (
                <span className="bg-rose-500 text-white text-[9px] font-black px-1.5 py-0.2 rounded-full animate-pulse">
                  Approve
                </span>
              ) : activeShift ? (
                <span className="bg-emerald-500/20 text-emerald-300 border border-emerald-700 text-[9px] font-bold px-1.5 py-0.2 rounded-full">
                  OPEN
                </span>
              ) : (
                <span className="bg-amber-500/20 text-amber-300 border border-amber-700 text-[9px] font-bold px-1.5 py-0.2 rounded-full">
                  Start
                </span>
              )}
            </button>

            <button
              id="nav-inventory"
              onClick={() => handleTabClick('inventory')}
              className={`flex items-center space-x-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer shrink-0 ${
                currentTab === 'inventory'
                  ? 'bg-neutral-800 text-white shadow-xs'
                  : 'text-neutral-300 hover:text-white hover:bg-neutral-800/70'
              }`}
            >
              <Boxes className="w-3.5 h-3.5 text-sky-400" />
              <span>Inventory</span>
              {!hasPermission('accessInventory') && <Lock className="w-3 h-3 text-rose-400" />}
              {hasPermission('accessInventory') && lowStockCount > 0 && (
                <span className="bg-amber-500 text-neutral-950 text-[10px] font-bold px-1.5 py-0.2 rounded-full flex items-center space-x-0.5">
                  <AlertTriangle className="w-2.5 h-2.5 inline" />
                  <span>{lowStockCount}</span>
                </span>
              )}
            </button>

            <button
              id="nav-orders"
              onClick={() => handleTabClick('orders')}
              className={`flex items-center space-x-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer shrink-0 ${
                currentTab === 'orders'
                  ? 'bg-neutral-800 text-white shadow-xs'
                  : 'text-neutral-300 hover:text-white hover:bg-neutral-800/70'
              }`}
            >
              <ClipboardList className="w-3.5 h-3.5 text-amber-400" />
              <span>Orders</span>
              {!hasPermission('accessInventory') && <Lock className="w-3 h-3 text-rose-400" />}
            </button>

            <button
              id="nav-grn"
              onClick={() => handleTabClick('grn')}
              className={`flex items-center space-x-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer shrink-0 ${
                currentTab === 'grn'
                  ? 'bg-neutral-800 text-white shadow-xs'
                  : 'text-neutral-300 hover:text-white hover:bg-neutral-800/70'
              }`}
            >
              <FileCheck2 className="w-3.5 h-3.5 text-violet-400" />
              <span>GRV</span>
              {!hasPermission('accessInventory') && <Lock className="w-3 h-3 text-rose-400" />}
              {hasPermission('accessInventory') && pendingGrnCount > 0 && (
                <span className="bg-indigo-500 text-white text-[10px] font-bold px-1.5 py-0.2 rounded-full">
                  {pendingGrnCount}
                </span>
              )}
            </button>

            <button
              id="nav-customers"
              onClick={() => handleTabClick('customers')}
              className={`flex items-center space-x-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer shrink-0 ${
                currentTab === 'customers'
                  ? 'bg-neutral-800 text-white shadow-xs'
                  : 'text-neutral-300 hover:text-white hover:bg-neutral-800/70'
              }`}
            >
              <Users className="w-3.5 h-3.5 text-emerald-400" />
              <span>Credit</span>
              {customersWithAdvanceCount > 0 && (
                <span className="bg-emerald-500 text-neutral-950 text-[10px] font-black px-1.5 py-0.2 rounded-full">
                  {customersWithAdvanceCount}
                </span>
              )}
            </button>

            <button
              id="nav-stocktake"
              onClick={() => handleTabClick('stocktake')}
              className={`flex items-center space-x-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer shrink-0 ${
                currentTab === 'stocktake'
                  ? 'bg-neutral-800 text-white shadow-xs'
                  : 'text-neutral-300 hover:text-white hover:bg-neutral-800/70'
              }`}
            >
              <Scale className={`w-3.5 h-3.5 ${isStocktakeActive ? 'text-emerald-400 animate-pulse' : 'text-neutral-400'}`} />
              <span>Stockwalk</span>
              {!hasPermission('accessStockwalkExcel') ? (
                <Lock className="w-3 h-3 text-rose-400" />
              ) : !currentPlan.stocktakeEnabled ? (
                <span className="bg-neutral-800 text-amber-400 border border-amber-800/60 text-[9px] font-bold px-1.5 py-0.2 rounded uppercase">
                  Lvl 2+
                </span>
              ) : isStocktakeActive ? (
                <span className="bg-emerald-500 text-neutral-950 text-[10px] font-extrabold px-1.5 py-0.2 rounded-full uppercase">
                  Active
                </span>
              ) : (
                <span className="bg-emerald-950 text-emerald-400 text-[9px] font-bold px-1 py-0.2 rounded font-mono">
                  Excel
                </span>
              )}
            </button>

            <button
              id="nav-reports"
              onClick={() => handleTabClick('reports')}
              className={`flex items-center space-x-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer shrink-0 ${
                currentTab === 'reports'
                  ? 'bg-neutral-800 text-white shadow-xs'
                  : 'text-neutral-300 hover:text-white hover:bg-neutral-800/70'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5 text-emerald-400" />
              <span>Reports</span>
              {!hasPermission('accessReports') && <Lock className="w-3 h-3 text-rose-400" />}
            </button>

            <button
              id="nav-scanner"
              onClick={() => handleTabClick('scanner')}
              className={`flex items-center space-x-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer shrink-0 ${
                currentTab === 'scanner'
                  ? 'bg-neutral-800 text-white shadow-xs'
                  : 'text-neutral-300 hover:text-white hover:bg-neutral-800/70'
              }`}
            >
              <ScanBarcode className="w-3.5 h-3.5 text-emerald-400" />
              <span className="hidden xl:inline">Barcodes</span>
              {!hasPermission('accessInventory') && <Lock className="w-3 h-3 text-rose-400" />}
            </button>

            <button
              id="nav-users"
              onClick={() => handleTabClick('users')}
              className={`flex items-center space-x-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer shrink-0 ${
                currentTab === 'users'
                  ? 'bg-neutral-800 text-white shadow-xs'
                  : 'text-neutral-300 hover:text-white hover:bg-neutral-800/70'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5 text-purple-400" />
              <span>Users</span>
              {!hasPermission('canManageUsers') && <Lock className="w-3 h-3 text-rose-400" />}
            </button>
          </nav>

          {/* Right Action Tools: Staff PIN Switch, Rates, Subscription, AI, Devices, Auth */}
          <div className="flex items-center space-x-1.5 shrink-0">
            {/* Active Staff Operator & PIN Switcher */}
            <button
              onClick={onOpenPinSwitch}
              className="flex items-center space-x-1.5 bg-neutral-850 hover:bg-neutral-800 text-white border border-neutral-700 hover:border-emerald-500/70 px-2.5 py-1.5 rounded-xl text-xs font-semibold transition-all shadow-xs cursor-pointer"
              title="Switch active staff profile or enter 4-digit PIN"
            >
              <KeyRound className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span className="max-w-[85px] truncate">{activeStoreUser.displayName}</span>
              <span
                className={`hidden sm:inline-block text-[9px] font-bold px-1.5 py-0.2 rounded-full border ${activeRoleMeta.badgeColor}`}
              >
                {activeRoleMeta.badgeLabel}
              </span>
            </button>

            {/* Multi-Currency & Live Rates Button */}
            {onOpenExchangeRates && (
              <button
                onClick={onOpenExchangeRates}
                className="hidden sm:flex items-center space-x-1.5 bg-neutral-850 hover:bg-neutral-800 text-amber-300 border border-amber-600/40 px-2.5 py-1.5 rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer group"
                title="Live Multi-Currency Rates & EcoCash Converter (Click to edit rates)"
              >
                <Coins className="w-3.5 h-3.5 text-amber-400 group-hover:rotate-12 transition-transform" />
                <span className="hidden 2xl:inline font-mono text-[11px]">
                  1$ = {zigRate.toFixed(2)} ZiG
                </span>
                <span className="2xl:hidden font-mono text-[11px]">Rates</span>
              </button>
            )}

            {/* AI Suggestions Button */}
            <button
              onClick={onOpenAISuggestions}
              className="flex items-center space-x-1 bg-gradient-to-r from-purple-900/80 to-indigo-900/80 hover:from-purple-800 hover:to-indigo-800 text-indigo-200 border border-indigo-700/80 px-2.5 py-1.5 rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer group"
              title="Open Gemini AI Retail Suggestions & Store Advisor"
            >
              <Sparkles className="w-3.5 h-3.5 text-indigo-400 group-hover:scale-110 transition-transform" />
              <span className="hidden 2xl:inline">AI</span>
            </button>

            {/* Subscription Level Meter & Upgrade Button */}
            <button
              onClick={onOpenSubscriptionModal}
              className={`hidden md:flex items-center space-x-1 px-2 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer shadow-xs ${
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
              <span className="font-mono">L{subscriptionLevel}</span>
            </button>

            {/* Multi-Device Sync Indicator */}
            <button
              onClick={onOpenDevices}
              className="hidden xl:flex items-center space-x-1.5 bg-neutral-800/80 hover:bg-neutral-800 border border-neutral-700/80 px-2 py-1.5 rounded-xl text-xs transition-colors cursor-pointer"
              title="Internet connected devices & multi-device sync status"
            >
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
              </span>
              <Wifi className="w-3.5 h-3.5 text-emerald-400" />
              <span className="font-semibold text-neutral-300 text-[11px]">
                {connectedDevices.length > 0 ? connectedDevices.length : 1}
              </span>
            </button>

            {/* User Account / Login Button */}
            <button
              onClick={onOpenAuth}
              className={`flex items-center space-x-1 px-2 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer shadow-xs ${
                user
                  ? 'bg-neutral-800 hover:bg-neutral-700 text-neutral-200 border border-neutral-700'
                  : 'bg-emerald-600 hover:bg-emerald-500 text-white border border-emerald-500'
              }`}
              title={user ? `Cloud Sync: ${user.email || user.displayName}` : 'Cloud Sync Sign In'}
            >
              {user ? (
                <div className="w-4 h-4 rounded-full bg-emerald-700 text-white flex items-center justify-center text-[10px] font-bold">
                  {user.displayName ? user.displayName.charAt(0).toUpperCase() : (user.email ? user.email.charAt(0).toUpperCase() : 'U')}
                </div>
              ) : (
                <LogIn className="w-3.5 h-3.5" />
              )}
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
                className="p-1.5 text-neutral-400 hover:text-neutral-200 rounded-lg hover:bg-neutral-800 transition-colors cursor-pointer"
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
            POS {!hasPermission('accessPos') ? '🔒' : cartItemCount > 0 ? `(${cartItemCount})` : ''}
          </button>
          <button
            onClick={() => handleTabClick('shifts')}
            className={`px-3 py-1 rounded-md whitespace-nowrap font-medium ${
              currentTab === 'shifts' ? 'bg-emerald-600 text-white' : 'text-amber-300'
            }`}
          >
            Shifts / Z-Read {pendingZReadShift ? '(!)' : activeShift ? '●' : ''}
          </button>
          <button
            onClick={() => handleTabClick('inventory')}
            className={`px-3 py-1 rounded-md whitespace-nowrap font-medium ${
              currentTab === 'inventory' ? 'bg-emerald-600 text-white' : 'text-neutral-300'
            }`}
          >
            Inventory {!hasPermission('accessInventory') ? '🔒' : lowStockCount > 0 ? `(${lowStockCount})` : ''}
          </button>
          <button
            onClick={() => handleTabClick('orders')}
            className={`px-3 py-1 rounded-md whitespace-nowrap ${
              currentTab === 'orders' ? 'bg-emerald-600 text-white' : 'text-neutral-300'
            }`}
          >
            Orders {!hasPermission('accessInventory') ? '🔒' : ''}
          </button>
          <button
            onClick={() => handleTabClick('grn')}
            className={`px-3 py-1 rounded-md whitespace-nowrap ${
              currentTab === 'grn' ? 'bg-emerald-600 text-white' : 'text-neutral-300'
            }`}
          >
            GRV {!hasPermission('accessInventory') ? '🔒' : ''}
          </button>
          <button
            onClick={() => handleTabClick('customers')}
            className={`px-3 py-1 rounded-md whitespace-nowrap font-medium ${
              currentTab === 'customers' ? 'bg-emerald-600 text-white' : 'text-neutral-300'
            }`}
          >
            Credit {customersWithAdvanceCount > 0 ? `(${customersWithAdvanceCount})` : ''}
          </button>
          <button
            onClick={() => handleTabClick('stocktake')}
            className={`px-3 py-1 rounded-md whitespace-nowrap font-bold ${
              currentTab === 'stocktake'
                ? 'bg-emerald-600 text-white'
                : !hasPermission('accessStockwalkExcel')
                ? 'text-rose-400'
                : !currentPlan.stocktakeEnabled
                ? 'text-amber-400'
                : 'text-neutral-300'
            }`}
          >
            Stockwalk {!hasPermission('accessStockwalkExcel') ? '🔒' : !currentPlan.stocktakeEnabled ? 'Lvl 2+' : ''}
          </button>
          <button
            onClick={() => handleTabClick('reports')}
            className={`px-3 py-1 rounded-md whitespace-nowrap font-medium ${
              currentTab === 'reports' ? 'bg-emerald-600 text-white' : 'text-neutral-300'
            }`}
          >
            Reports {!hasPermission('accessReports') ? '🔒' : ''}
          </button>
          <button
            onClick={() => handleTabClick('users')}
            className={`px-3 py-1 rounded-md whitespace-nowrap font-medium ${
              currentTab === 'users' ? 'bg-emerald-600 text-white' : 'text-purple-300'
            }`}
          >
            Users {!hasPermission('canManageUsers') ? '🔒' : ''}
          </button>
        </div>
      </div>
    </header>
  );
};
