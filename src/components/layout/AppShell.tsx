import React, { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Crown,
  FileCheck2,
  FileText,
  Home,
  LayoutGrid,
  Lock,
  MessageCircle,
  Package,
  PackageCheck,
  RefreshCw,
  Settings,
  ShoppingCart,
  Star,
  Tag,
  Truck,
  Users,
  X,
} from 'lucide-react';
import { useRetail } from '../../context/RetailContext';
import { AppTab, ROLE_DEFINITIONS } from '../../types/retail';
import { MusoPosMark } from '../branding/MusoPosLogo';
import { PWAInstallButton } from '../branding/PWAInstallButton';

interface AppShellProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  activeTab,
  onSelectTab,
  children,
}) => {
  const {
    shopProfile,
    activeUser,
    activePermissions,
    isOnline,
    isSyncing,
    pendingSync,
    isTrialExpired,
    statusToast,
    clearStatusToast,
    logoutUser,
    openPaywall,
    openRateModal,
    openFeedbackModal,
  } = useRetail();
  const [menuOpen, setMenuOpen] = useState(false);

  const pendingCount = pendingSync.length;
  const syncVisual = !isOnline
    ? {
        badgeClass: 'bg-rose-950/60 border-rose-700/70 text-rose-300',
        dotClass: 'bg-rose-500',
        label: pendingCount > 0 ? `Offline (${pendingCount})` : 'Offline',
      }
    : isSyncing || pendingCount > 0
    ? {
        badgeClass: 'bg-amber-950/60 border-amber-700/70 text-amber-300',
        dotClass: 'bg-amber-400 animate-pulse',
        label: pendingCount > 0 ? `Syncing (${pendingCount})` : 'Syncing',
      }
    : {
        badgeClass: 'bg-emerald-950/60 border-emerald-700/70 text-emerald-300',
        dotClass: 'bg-emerald-400',
        label: 'Synced',
      };

  const moreItems: Array<{
    tab: AppTab;
    label: string;
    icon: React.FC<{ className?: string }>;
    allowed: boolean;
  }> = [
    { tab: 'ORDERS', label: 'Purchase Orders', icon: Truck, allowed: activePermissions.canManageOrders },
    { tab: 'GRV', label: 'Receive GRV', icon: PackageCheck, allowed: activePermissions.canManageGrv },
    { tab: 'PROMOTIONS', label: 'Promotions', icon: Tag, allowed: true },
    {
      tab: 'QUOTATIONS',
      label: 'Quotations',
      icon: FileCheck2,
      allowed:
        activePermissions.canSellPos ||
        activePermissions.canManageCustomers ||
        activePermissions.canViewReports,
    },
    { tab: 'SHIFTS', label: 'Shifts / Z-Read', icon: Clock, allowed: activePermissions.canManageShifts },
    { tab: 'REPORTS', label: 'Reports Hub', icon: FileText, allowed: activePermissions.canViewReports },
    { tab: 'SYNC', label: 'Sync Log', icon: RefreshCw, allowed: true },
    { tab: 'SETTINGS', label: 'Settings & Plans', icon: Settings, allowed: activePermissions.canManageSettings },
  ];

  const handleNav = (tab: AppTab) => {
    onSelectTab(tab);
    setMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-neutral-950 print:bg-white text-neutral-100 print:text-black flex flex-col">
      {/* Compact 56px Top Header - fits cleanly on 360px phones without cutting off */}
      <header className="print:hidden sticky top-0 z-30 h-14 bg-neutral-950/95 backdrop-blur-xs border-b border-neutral-800 px-3 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => handleNav('DASHBOARD')}
          className="flex items-center gap-2 min-w-0 cursor-pointer text-left"
        >
          <MusoPosMark size={30} customLogoUrl={shopProfile.logoDataUrl || undefined} />
          <div className="min-w-0 leading-none">
            <div className="text-[16px] sm:text-[18px] font-extrabold text-white tracking-tight truncate">
              Muso Pos
            </div>
            {shopProfile.shopName && (
              <div className="text-[11px] text-neutral-400 truncate max-w-[110px] sm:max-w-[180px]">
                {shopProfile.shopName}
              </div>
            )}
          </div>
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* Online/Sync/Offline Status: Green=Synced, Yellow=Syncing, Red=Offline */}
          <button
            type="button"
            onClick={() => handleNav('SYNC')}
            className={`h-8 px-2 rounded-lg border text-[11px] font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${syncVisual.badgeClass}`}
            title="View Sync Status & Log"
          >
            <span className={`w-2 h-2 rounded-full shrink-0 ${syncVisual.dotClass}`} />
            <span>{syncVisual.label}</span>
          </button>

          <PWAInstallButton compact />

          {/* Active User Initials + Lock / Logout */}
          {activeUser && (
            <button
              type="button"
              onClick={logoutUser}
              className="h-8 px-2 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-[11px] font-bold text-neutral-200 flex items-center gap-1 whitespace-nowrap cursor-pointer"
              title={`Logged in as ${activeUser.displayName} (${ROLE_DEFINITIONS[activeUser.role].shortLabel}) - Tap to Lock`}
            >
              <span>{activeUser.initials}</span>
              <Lock className="w-3 h-3 text-neutral-400" />
            </button>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-5xl mx-auto px-2.5 sm:px-4 py-2.5 sm:py-4 pb-20">
        {statusToast && (
          <div className="mb-3 px-3 py-2.5 rounded-xl bg-emerald-950/70 border border-emerald-700 text-emerald-200 text-[13px] font-bold flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{statusToast}</span>
            </div>
            <button
              type="button"
              onClick={clearStatusToast}
              className="text-[12px] text-emerald-300 hover:text-white cursor-pointer px-1.5"
            >
              OK
            </button>
          </div>
        )}
        {children}
      </main>

      {/* Footer strictly "Muso Pos" */}
      <footer className="print:hidden pb-16 pt-2 text-center border-t border-neutral-900 bg-neutral-950">
        <span className="text-[12px] font-semibold text-neutral-500">Muso Pos</span>
      </footer>

      {/* Compact 5-item Bottom Navigation Bar fitting cleanly at 360px */}
      <nav className="print:hidden fixed bottom-0 inset-x-0 z-30 h-14 bg-neutral-950/95 backdrop-blur-xs border-t border-neutral-800 grid grid-cols-5 pb-safe">
        <button
          type="button"
          onClick={() => handleNav('DASHBOARD')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold cursor-pointer ${
            activeTab === 'DASHBOARD' ? 'text-emerald-400' : 'text-neutral-400'
          }`}
        >
          <Home className="w-4 h-4" />
          <span>Home</span>
        </button>

        <button
          type="button"
          onClick={() => handleNav('POS')}
          disabled={!activePermissions.canSellPos}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold cursor-pointer disabled:opacity-35 ${
            activeTab === 'POS' ? 'text-emerald-400' : 'text-neutral-400'
          }`}
        >
          {isTrialExpired ? <Lock className="w-4 h-4 text-amber-400" /> : <ShoppingCart className="w-4 h-4" />}
          <span>POS</span>
        </button>

        <button
          type="button"
          onClick={() => handleNav('PRODUCTS')}
          disabled={!activePermissions.canManageProducts}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold cursor-pointer disabled:opacity-35 ${
            activeTab === 'PRODUCTS' ? 'text-emerald-400' : 'text-neutral-400'
          }`}
        >
          {isTrialExpired ? <Lock className="w-4 h-4 text-amber-400" /> : <Package className="w-4 h-4" />}
          <span>Stock</span>
        </button>

        <button
          type="button"
          onClick={() => handleNav('PARTNERS')}
          disabled={
            !activePermissions.canManageCustomers && !activePermissions.canManageSuppliers
          }
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold cursor-pointer disabled:opacity-35 ${
            activeTab === 'PARTNERS' ? 'text-emerald-400' : 'text-neutral-400'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>Clients</span>
        </button>

        <button
          type="button"
          onClick={() => setMenuOpen((o) => !o)}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold cursor-pointer ${
            menuOpen ||
            [
              'ORDERS',
              'GRV',
              'PROMOTIONS',
              'QUOTATIONS',
              'SHIFTS',
              'REPORTS',
              'SYNC',
              'SETTINGS',
            ].includes(activeTab)
              ? 'text-emerald-400'
              : 'text-neutral-400'
          }`}
        >
          <LayoutGrid className="w-4 h-4" />
          <span>More</span>
        </button>
      </nav>

      {/* Compact "More" Workspace Sheet */}
      {menuOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/70 flex items-end sm:items-center justify-center p-3"
          onClick={() => setMenuOpen(false)}
        >
          <div
            className="w-full max-w-sm bg-neutral-900 border border-neutral-800 rounded-2xl p-4 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="text-[14px] font-bold text-white">Workspaces</span>
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                className="p-1 text-neutral-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {moreItems
                .filter((m) => m.allowed)
                .map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.tab}
                      type="button"
                      onClick={() => handleNav(item.tab)}
                      className={`min-h-[44px] px-3 py-2 rounded-xl border text-[12px] font-bold flex items-center gap-2 cursor-pointer transition-colors ${
                        activeTab === item.tab
                          ? 'bg-emerald-600 border-emerald-500 text-white'
                          : 'bg-neutral-950 border-neutral-800 text-neutral-200 hover:border-neutral-700'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
            </div>

            <div className="pt-2 border-t border-neutral-800 grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  openPaywall();
                }}
                className="min-h-[40px] px-2 rounded-xl bg-amber-950/50 border border-amber-700/60 text-amber-200 text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
              >
                <Crown className="w-3.5 h-3.5 shrink-0" />
                <span>Upgrade</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  openRateModal();
                }}
                className="min-h-[40px] px-2 rounded-xl bg-emerald-950/50 border border-emerald-700/60 text-emerald-300 text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
              >
                <Star className="w-3.5 h-3.5 shrink-0 fill-emerald-400" />
                <span>Rate App</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  openFeedbackModal();
                }}
                className="min-h-[40px] px-2 rounded-xl bg-neutral-950 border border-neutral-800 text-neutral-200 text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
              >
                <MessageCircle className="w-3.5 h-3.5 shrink-0 text-emerald-400" />
                <span>Feedback</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
