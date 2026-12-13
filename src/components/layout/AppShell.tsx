import React, { useState } from 'react';
import {
  Bell,
  CheckCircle2,
  ChefHat,
  Clock,
  Crown,
  FileCheck2,
  FileText,
  Handshake,
  Home,
  LayoutGrid,
  Lock,
  LogOut,
  MessageCircle,
  Package,
  PackageCheck,
  Receipt,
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
import {
  getUnreadNotificationsForUser,
  getVisibleNotificationsForUser,
  isNotificationReadByUser,
} from '../../utils/notificationUtils';
import { navigateToAppRoute } from '../../utils/publicRoutes';
import { getTodayLocalDateKey, toLocalDateKey } from '../../utils/stockReport';
import { MusoPosMark } from '../branding/MusoPosLogo';
import { PWAInstallButton } from '../branding/PWAInstallButton';

interface AppShellProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  onOpenExpense?: (expenseId?: string) => void;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  activeTab,
  onSelectTab,
  onOpenExpense,
  children,
}) => {
  const {
    shopProfile,
    activeUser,
    activePermissions,
    isOnline,
    isSyncing,
    pendingSync,
    shifts,
    notifications,
    markNotificationRead,
    markAllNotificationsRead,
    isTrialExpired,
    statusToast,
    clearStatusToast,
    switchLoginMode,
    logoutUser,
    openPaywall,
    openRateModal,
    openFeedbackModal,
  } = useRetail();
  const [menuOpen, setMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const visibleNotifications = getVisibleNotificationsForUser(
    notifications,
    activeUser,
    activePermissions.canApproveExpenses
  );
  const unreadNotifications = getUnreadNotificationsForUser(
    notifications,
    activeUser,
    activePermissions.canApproveExpenses
  );
  const unreadCount = unreadNotifications.length;

  const todayKey = getTodayLocalDateKey();
  const hasUnclosedPriorDay = shifts.some((sh) => {
    if (sh.status !== 'OPEN') return false;
    const bDate = sh.businessDate || toLocalDateKey(sh.openedAt);
    return bDate < todayKey;
  });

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
    { tab: 'PRODUCTION', label: 'Production', icon: ChefHat, allowed: activePermissions.canManageProducts },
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
    {
      tab: 'COMMISSION',
      label: 'Commission',
      icon: Handshake,
      allowed:
        activePermissions.canSellPos ||
        activePermissions.canManageProducts ||
        activePermissions.canViewReports,
    },
    { tab: 'SHIFTS', label: 'Shifts / Z-Read', icon: Clock, allowed: activePermissions.canManageShifts },
    {
      tab: 'EXPENSES',
      label: 'Expenses',
      icon: Receipt,
      allowed:
        activePermissions.canAddExpenses ||
        activePermissions.canApproveExpenses ||
        activePermissions.canViewReports,
    },
    { tab: 'REPORTS', label: 'Reports Hub', icon: FileText, allowed: activePermissions.canViewReports },
    { tab: 'SYNC', label: 'Sync Log', icon: RefreshCw, allowed: true },
    { tab: 'SETTINGS', label: 'Settings & Plans', icon: Settings, allowed: activePermissions.canManageSettings },
  ];

  const handleNav = (tab: AppTab) => {
    onSelectTab(tab);
    setMenuOpen(false);
    setNotifOpen(false);
  };

  const isFixedFooterTab =
    activeTab === 'POS' ||
    activeTab === 'ORDERS' ||
    activeTab === 'GRV' ||
    activeTab === 'COMMISSION';

  return (
    <div
      className={
        isFixedFooterTab
          ? 'h-screen overflow-hidden print:h-auto print:overflow-visible bg-neutral-950 print:bg-white text-neutral-100 print:text-black flex flex-col'
          : 'min-h-screen bg-neutral-950 print:bg-white text-neutral-100 print:text-black flex flex-col'
      }
    >
      {/* Compact 56px Top Header - fits cleanly on 360px phones without cutting off */}
      <header className="print:hidden sticky top-0 z-30 h-14 shrink-0 bg-neutral-950/95 backdrop-blur-xs border-b border-neutral-800 px-3 flex items-center justify-between gap-2">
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

        <div className="flex items-center gap-1.5 shrink-0 relative">
          {activePermissions.canSellPos && !hasUnclosedPriorDay && (
            <button
              type="button"
              onClick={() => {
                const res = switchLoginMode('pos');
                if (res.ok) navigateToAppRoute('POS');
              }}
              className="h-8 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold flex items-center gap-1 whitespace-nowrap cursor-pointer"
              title="Switch to dedicated POS Till mode"
            >
              <ShoppingCart className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Open POS Till</span>
              <span className="sm:hidden">POS Till</span>
            </button>
          )}

          {/* Online/Sync/Offline Status: Green=Synced, Yellow=Syncing, Red=Offline */}
          <button
            type="button"
            onClick={() => handleNav('SYNC')}
            className={`h-8 px-2 rounded-lg border text-[11px] font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${syncVisual.badgeClass}`}
            title={
              !isOnline && pendingCount > 0
                ? `${pendingCount} items waiting to sync - Tap to Sync Now`
                : 'View Sync Status & Log'
            }
          >
            <span className={`w-2 h-2 rounded-full shrink-0 ${syncVisual.dotClass}`} />
            <span>{syncVisual.label}</span>
          </button>

          {/* Notifications Bell */}
          {activeUser && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                className="relative h-8 w-8 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-neutral-200 flex items-center justify-center cursor-pointer"
                title={unreadCount > 0 ? `${unreadCount} unread notifications` : 'Notifications'}
                aria-label="Notifications"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[10px] font-extrabold flex items-center justify-center border border-neutral-950">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setNotifOpen(false)}
                  />
                  <div className="fixed sm:absolute right-2 sm:right-0 top-14 sm:top-10 z-50 w-[min(92vw,340px)] bg-neutral-900 border border-neutral-700 rounded-2xl shadow-2xl overflow-hidden">
                    <div className="px-3 py-2.5 border-b border-neutral-800 flex items-center justify-between gap-2">
                      <span className="text-[12px] font-bold text-white">
                        Notifications ({unreadCount} unread)
                      </span>
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={markAllNotificationsRead}
                          className="text-[11px] font-bold text-emerald-400 hover:text-emerald-300 cursor-pointer"
                        >
                          Mark all read
                        </button>
                      )}
                    </div>
                    <div className="max-h-72 overflow-y-auto divide-y divide-neutral-800">
                      {visibleNotifications.length === 0 ? (
                        <div className="p-4 text-center text-[12px] text-neutral-400">
                          No notifications yet.
                        </div>
                      ) : (
                        visibleNotifications.slice(0, 20).map((n) => {
                          const isRead = isNotificationReadByUser(n, activeUser.id);
                          return (
                            <button
                              key={n.id}
                              type="button"
                              onClick={() => {
                                markNotificationRead(n.id);
                                setNotifOpen(false);
                                if (onOpenExpense) {
                                  onOpenExpense(n.expenseId);
                                } else {
                                  handleNav('EXPENSES');
                                }
                              }}
                              className={`w-full text-left px-3 py-2.5 hover:bg-neutral-800/80 transition-colors cursor-pointer ${
                                !isRead ? 'bg-amber-950/25' : ''
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <span className="text-[12px] font-bold text-white leading-snug">
                                  {n.title}
                                </span>
                                {!isRead && (
                                  <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0 mt-1" />
                                )}
                              </div>
                              <p className="text-[11px] text-neutral-300 mt-0.5 leading-snug">
                                {n.message}
                              </p>
                              <div className="text-[10px] text-neutral-500 mt-1 font-mono">
                                {new Date(n.createdAt).toLocaleString()}
                              </div>
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          <PWAInstallButton compact />

          {/* Active User Initials + Lock / Logout */}
          {activeUser && (
            <button
              type="button"
              onClick={() => {
                logoutUser();
                navigateToAppRoute('LOGIN');
              }}
              className="h-8 px-2 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-[11px] font-bold text-neutral-200 flex items-center gap-1 whitespace-nowrap cursor-pointer"
              title={`Logged in as ${activeUser.displayName} (${ROLE_DEFINITIONS[activeUser.role].shortLabel}) - Logout`}
            >
              <span>{activeUser.initials}</span>
              <LogOut className="w-3 h-3 text-neutral-400" />
            </button>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main
        className={
          isFixedFooterTab
            ? 'flex-1 min-h-0 overflow-hidden flex flex-col w-full max-w-5xl mx-auto px-2.5 sm:px-4 pt-2 sm:pt-3 pb-14 print:overflow-visible print:pb-0'
            : 'flex-1 w-full max-w-5xl mx-auto px-2.5 sm:px-4 py-2.5 sm:py-4 pb-20'
        }
      >
        {statusToast && (
          <div className="mb-3 shrink-0 px-3 py-2.5 rounded-xl bg-emerald-950/70 border border-emerald-700 text-emerald-200 text-[13px] font-bold flex items-center justify-between gap-2">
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

      {/* Footer strictly "Muso Pos" (hidden on fixed-footer tabs so viewport stays locked at 100vh) */}
      {!isFixedFooterTab && (
        <footer className="print:hidden pb-16 pt-2 text-center border-t border-neutral-900 bg-neutral-950">
          <span className="text-[12px] font-semibold text-neutral-500">Muso Pos</span>
        </footer>
      )}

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
          disabled={!activePermissions.canSellPos || hasUnclosedPriorDay}
          title={hasUnclosedPriorDay ? 'Do End of Day to continue' : 'POS Register'}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
            activeTab === 'POS' ? 'text-emerald-400' : 'text-neutral-400'
          }`}
        >
          {isTrialExpired || hasUnclosedPriorDay ? (
            <Lock className="w-4 h-4 text-amber-400" />
          ) : (
            <ShoppingCart className="w-4 h-4" />
          )}
          <span className="truncate max-w-[68px]">
            {hasUnclosedPriorDay ? 'Do EOD' : 'POS'}
          </span>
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
              'PRODUCTION',
              'PROMOTIONS',
              'QUOTATIONS',
              'COMMISSION',
              'STOCKWALK',
              'SHIFTS',
              'EXPENSES',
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
