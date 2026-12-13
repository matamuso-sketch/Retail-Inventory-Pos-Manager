import React, { useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  ChefHat,
  ClipboardCheck,
  Clock,
  FileText,
  Handshake,
  Lock,
  Package,
  PackageCheck,
  Receipt,
  Settings,
  ShoppingCart,
  Truck,
  Users,
} from 'lucide-react';
import { useRetail } from '../../context/RetailContext';
import { AppTab, ROLE_DEFINITIONS } from '../../types/retail';
import {
  getUnreadNotificationsForUser,
  getVisibleNotificationsForUser,
  isNotificationReadByUser,
} from '../../utils/notificationUtils';
import { formatUsd, getTrialDaysLeft, round2 } from '../../utils/packUtils';
import { computeSummarisedBalanceReport } from '../../utils/balancesReport';
import { toLocalDateKey } from '../../utils/stockReport';
import { computeSupplierDebtSummaries } from '../../utils/supplierDebt';
import { getDispatchOutstandingValueUsd } from '../../utils/commissionUtils';
import { navigateToAppRoute } from '../../utils/publicRoutes';
import { DashboardCharts } from './DashboardCharts';

interface DashboardViewProps {
  onNavigate: (tab: AppTab) => void;
  onOpenExpense?: (expenseId?: string) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  onNavigate,
  onOpenExpense,
}) => {
  const {
    shopProfile,
    subscription,
    activeUser,
    activePermissions,
    products,
    sales,
    customers,
    customerTransactions,
    suppliers,
    grns,
    supplierTransactions,
    shifts,
    activeShift,
    commissionSellers,
    commissionDispatches,
    notifications,
    markNotificationRead,
    markAllNotificationsRead,
    logoutUser,
  } = useRetail();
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

  const todayStr = toLocalDateKey(new Date().toISOString());
  const todaySales = sales.filter((s) => toLocalDateKey(s.createdAt) === todayStr);
  const todayRevenueUsd = round2(todaySales.reduce((sum, s) => sum + s.totalUsd, 0));
  const todayProfitUsd = round2(todaySales.reduce((sum, s) => sum + s.profitUsd, 0));

  const totalUnits = round2(products.reduce((sum, p) => sum + p.stockUnits, 0));
  const inventoryValueUsd = round2(
    products.reduce((sum, p) => sum + Math.max(0, p.stockUnits) * p.unitCost, 0)
  );
  const lowStockCount = products.filter((p) => p.stockUnits <= p.reorderLevel).length;

  // Match Customer Debt Report closing balance exactly
  const customerDebtReport = computeSummarisedBalanceReport({
    entityType: 'CUSTOMER',
    customers,
    suppliers,
    sales,
    customerTransactions,
    grns,
    supplierTransactions,
    dateFrom: todayStr,
    dateTo: todayStr,
  });
  const customerOwedUsd = customerDebtReport.totals.closingBalance;
  const supplierDebtUsd = round2(
    computeSupplierDebtSummaries(suppliers, grns, supplierTransactions).reduce(
      (sum, s) => sum + s.outstandingDebtUsd,
      0
    )
  );

  const canAccessCommission =
    activePermissions.canSellPos ||
    activePermissions.canManageProducts ||
    activePermissions.canViewReports;
  const commissionStockOutUsd = round2(
    commissionDispatches.reduce((sum, d) => sum + getDispatchOutstandingValueUsd(d), 0)
  );
  const commissionOwedToShopUsd = round2(
    commissionSellers.reduce(
      (sum, s) => sum + (s.balanceOwedUsd < 0 ? Math.abs(s.balanceOwedUsd) : 0),
      0
    )
  );
  const commissionYouOweUsd = round2(
    commissionSellers.reduce(
      (sum, s) => sum + (s.balanceOwedUsd > 0 ? s.balanceOwedUsd : 0),
      0
    )
  );

  // SOD / EOD Shift status checks
  const openShift = activeShift || shifts.find((s) => s.status === 'OPEN') || null;
  const hasUnclosedPriorDay = shifts.some((sh) => {
    if (sh.status !== 'OPEN') return false;
    const bDate = sh.businessDate || toLocalDateKey(sh.openedAt);
    return bDate < todayStr;
  });
  const todayClosedShift = shifts.find(
    (s) => s.status === 'CLOSED' && toLocalDateKey(s.closedAt || s.openedAt) === todayStr
  );
  const latestShiftToday = openShift || todayClosedShift || null;
  const eodPending = Boolean(openShift) || (todaySales.length > 0 && !todayClosedShift);
  const unclosedDateIso = openShift?.openedAt || new Date().toISOString();
  const unclosedDayName = new Date(unclosedDateIso).toLocaleDateString('en-US', {
    weekday: 'long',
  });

  const trialDaysLeft = getTrialDaysLeft(subscription.trialEndsAt);

  const quickActions: Array<{
    tab: AppTab;
    label: string;
    icon: React.FC<{ className?: string }>;
    allowed: boolean;
    accent?: boolean;
    disabled?: boolean;
  }> = [
    {
      tab: 'POS',
      label: hasUnclosedPriorDay ? 'Do End of Day to continue' : 'Open POS Till',
      icon: ShoppingCart,
      allowed: activePermissions.canSellPos,
      accent: !hasUnclosedPriorDay,
      disabled: hasUnclosedPriorDay,
    },
    { tab: 'PRODUCTS', label: 'Products', icon: Package, allowed: activePermissions.canManageProducts },
    { tab: 'ORDERS', label: 'Orders', icon: Truck, allowed: activePermissions.canManageOrders },
    { tab: 'GRV', label: 'GRV', icon: PackageCheck, allowed: activePermissions.canManageGrv },
    { tab: 'PRODUCTION', label: 'Production', icon: ChefHat, allowed: activePermissions.canManageProducts },
    {
      tab: 'PARTNERS',
      label: 'Clients',
      icon: Users,
      allowed: activePermissions.canManageCustomers || activePermissions.canManageSuppliers,
    },
    {
      tab: 'COMMISSION',
      label: 'Commission',
      icon: Handshake,
      allowed: canAccessCommission,
    },
    { tab: 'STOCKTAKE', label: 'Stocktake', icon: ClipboardCheck, allowed: activePermissions.canDoStockwalk },
    {
      tab: 'EXPENSES',
      label: 'Expenses',
      icon: Receipt,
      allowed:
        activePermissions.canAddExpenses ||
        activePermissions.canApproveExpenses ||
        activePermissions.canViewReports,
    },
    { tab: 'REPORTS', label: 'Reports', icon: FileText, allowed: activePermissions.canViewReports },
    { tab: 'SHIFTS', label: 'Shifts', icon: Clock, allowed: activePermissions.canManageShifts },
    { tab: 'SETTINGS', label: 'Settings', icon: Settings, allowed: activePermissions.canManageSettings },
  ];

  return (
    <div className="space-y-2.5">
      {/* Compact Welcome Strip */}
      <div className="flex items-center justify-between gap-2 bg-neutral-900 border border-neutral-800 rounded-xl px-3 py-2">
        <div className="min-w-0">
          <h1 className="text-[18px] font-bold text-white leading-tight truncate">
            {shopProfile.shopName || 'Muso Pos'}
          </h1>
          <p className="text-[12px] text-neutral-400 truncate">
            {activeUser?.displayName} · {activeUser ? ROLE_DEFINITIONS[activeUser.role].shortLabel : 'Staff'}
            {' · '}
            <span className="text-emerald-400 font-semibold">
              {subscription.plan === 'TRIAL'
                ? `Trial (${trialDaysLeft}d)`
                : subscription.plan}
            </span>
          </p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setNotifOpen((o) => !o)}
            className="relative h-8 w-8 rounded-lg bg-neutral-950 hover:bg-neutral-800 border border-neutral-700 text-neutral-200 flex items-center justify-center cursor-pointer"
            title={unreadCount > 0 ? `${unreadCount} unread notifications` : 'Notifications'}
            aria-label="Home notifications"
          >
            <Bell className="w-3.5 h-3.5" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[10px] font-extrabold flex items-center justify-center border border-neutral-900">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              logoutUser();
              navigateToAppRoute('LOGIN');
            }}
            className="h-8 px-2.5 rounded-lg bg-neutral-950 hover:bg-neutral-800 border border-neutral-700 text-[12px] font-semibold text-neutral-300 flex items-center gap-1 shrink-0 cursor-pointer"
          >
            <Lock className="w-3 h-3" />
            <span>Switch</span>
          </button>
        </div>
      </div>

      {/* Notifications Dropdown Panel */}
      {(notifOpen || unreadCount > 0) && (
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl overflow-hidden">
          {unreadCount > 0 && !notifOpen ? (
            <button
              type="button"
              onClick={() => {
                const first = unreadNotifications[0];
                markNotificationRead(first.id);
                if (onOpenExpense) {
                  onOpenExpense(first.expenseId);
                } else {
                  onNavigate('EXPENSES');
                }
              }}
              className="w-full px-3 py-2 bg-amber-950/40 hover:bg-amber-950/60 text-left flex items-center justify-between gap-2 cursor-pointer"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0" />
                <span className="text-[12px] font-bold text-amber-200 truncate">
                  {unreadNotifications[0].message}
                </span>
              </div>
              <span className="text-[11px] font-bold text-rose-300 shrink-0">
                {unreadCount > 1 ? `+${unreadCount - 1} more` : 'Open'}
              </span>
            </button>
          ) : (
            notifOpen && (
              <div>
                <div className="px-3 py-2 border-b border-neutral-800 flex items-center justify-between">
                  <span className="text-[12px] font-bold text-white">
                    Notifications ({unreadCount} unread)
                  </span>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={markAllNotificationsRead}
                      className="text-[11px] font-bold text-emerald-400 cursor-pointer"
                    >
                      Mark all read
                    </button>
                  )}
                </div>
                {visibleNotifications.length === 0 ? (
                  <div className="p-3 text-[12px] text-neutral-400">No notifications yet.</div>
                ) : (
                  <div className="max-h-56 overflow-y-auto divide-y divide-neutral-800">
                    {visibleNotifications.slice(0, 12).map((n) => {
                      const read = isNotificationReadByUser(n, activeUser?.id);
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
                              onNavigate('EXPENSES');
                            }
                          }}
                          className={`w-full text-left px-3 py-2 hover:bg-neutral-800/70 cursor-pointer ${
                            !read ? 'bg-amber-950/25' : ''
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[12px] font-bold text-white">{n.title}</span>
                            {!read && <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0" />}
                          </div>
                          <p className="text-[11px] text-neutral-300 mt-0.5">{n.message}</p>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )
          )}
        </div>
      )}

      {/* SOD Status & Red EOD Unclosed Banner */}
      {latestShiftToday && (
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl px-3 py-2 flex items-center gap-2 text-[12px]">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="text-neutral-200 font-medium truncate">
            Day Opened by <span className="font-bold text-white">{latestShiftToday.cashierName}</span>{' '}
            at{' '}
            <span className="font-mono text-emerald-300">
              {new Date(latestShiftToday.openedAt).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
              })}
            </span>{' '}
            - Opening Cash{' '}
            <span className="font-mono font-bold text-white">
              {formatUsd(latestShiftToday.openingFloatUsd)}
            </span>
          </span>
        </div>
      )}

      {eodPending && (
        <button
          type="button"
          onClick={() => onNavigate('SHIFTS')}
          className="w-full px-3 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 border border-rose-400/60 text-white text-[13px] font-black flex items-center justify-between gap-2 cursor-pointer shadow-lg"
        >
          <span className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{unclosedDayName} Not Closed - Close Now</span>
          </span>
          <span className="text-[11px] bg-rose-950/50 px-2 py-0.5 rounded-lg shrink-0">
            Open EOD &rarr;
          </span>
        </button>
      )}

      {/* Compact 2x2 Stat Cards Grid */}
      <div className="grid grid-cols-2 gap-2">
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-2.5">
          <span className="text-[12px] text-neutral-400 block truncate">Today Sales</span>
          <span className="text-[18px] font-extrabold font-mono tabular-nums text-emerald-400 block mt-0.5 truncate">
            {formatUsd(todayRevenueUsd)}
          </span>
          <span className="text-[11px] text-neutral-500 block truncate">
            {todaySales.length} {todaySales.length === 1 ? 'receipt' : 'receipts'}
          </span>
        </div>

        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-2.5">
          <span className="text-[12px] text-neutral-400 block truncate">Stock Value</span>
          <span className="text-[18px] font-extrabold font-mono tabular-nums text-white block mt-0.5 truncate">
            {formatUsd(inventoryValueUsd)}
          </span>
          <span className="text-[11px] text-neutral-500 block truncate">
            {totalUnits} units · {lowStockCount} low
          </span>
        </div>

        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-2.5">
          <span className="text-[12px] text-neutral-400 block truncate">Today Profit</span>
          <span className="text-[18px] font-extrabold font-mono tabular-nums text-white block mt-0.5 truncate">
            {formatUsd(todayProfitUsd)}
          </span>
          <span className="text-[11px] text-neutral-500 block truncate">
            {products.length} products
          </span>
        </div>

        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-2.5">
          <span className="text-[12px] text-neutral-400 block truncate">Cust / Supp Debt</span>
          <span className="text-[18px] font-extrabold font-mono tabular-nums text-amber-400 block mt-0.5 truncate">
            {formatUsd(customerOwedUsd)}
          </span>
          <span className="text-[11px] text-neutral-500 block truncate">
            Supp owed: {formatUsd(supplierDebtUsd)}
          </span>
        </div>
      </div>

      {/* Commission Sellers Summary Card */}
      {canAccessCommission && (
        <button
          type="button"
          onClick={() => onNavigate('COMMISSION')}
          className="w-full text-left bg-neutral-900 hover:bg-neutral-800/80 border border-neutral-800 hover:border-amber-500/40 rounded-xl p-2.5 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-bold text-neutral-300 flex items-center gap-1.5">
              <Handshake className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span>Commission Sellers</span>
            </span>
            <span className="text-[11px] font-semibold text-neutral-400">
              {commissionSellers.length} {commissionSellers.length === 1 ? 'seller' : 'sellers'} &rarr;
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2 mt-2">
            <div className="bg-neutral-950 border border-neutral-800 rounded-lg px-2.5 py-1.5">
              <span className="text-[11px] text-neutral-400 block truncate">Stock Out</span>
              <span className="text-[16px] font-extrabold font-mono tabular-nums text-amber-400 block truncate">
                {formatUsd(commissionStockOutUsd)}
              </span>
            </div>
            <div className="bg-neutral-950 border border-neutral-800 rounded-lg px-2.5 py-1.5">
              <span className="text-[11px] text-neutral-400 block truncate">Sellers Owe You</span>
              <span
                className={`text-[16px] font-extrabold font-mono tabular-nums block truncate ${
                  commissionOwedToShopUsd > 0 ? 'text-rose-400' : 'text-emerald-400'
                }`}
              >
                {formatUsd(commissionOwedToShopUsd)}
              </span>
              {commissionYouOweUsd > 0 && (
                <span className="text-[10px] font-semibold text-emerald-400 block truncate">
                  You owe: {formatUsd(commissionYouOweUsd)}
                </span>
              )}
            </div>
          </div>
        </button>
      )}

      {/* Compact Quick Actions */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-2.5 space-y-2">
        <span className="text-[12px] font-bold text-neutral-300 block">Quick Actions</span>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
          {quickActions
            .filter((a) => a.allowed)
            .map((action) => {
              const Icon = action.icon;
              return (
                <button
                  key={action.tab}
                  type="button"
                  disabled={action.disabled}
                  onClick={() => onNavigate(action.tab)}
                  className={`min-h-[40px] px-1.5 py-1.5 rounded-lg border text-[11px] sm:text-[12px] font-bold flex items-center justify-center gap-1 transition-colors ${
                    action.disabled
                      ? 'bg-neutral-900 border-neutral-800 text-neutral-500 opacity-60 cursor-not-allowed'
                      : action.accent
                      ? 'bg-emerald-600 hover:bg-emerald-500 border-emerald-500 text-white cursor-pointer'
                      : 'bg-neutral-950 hover:bg-neutral-800 border-neutral-800 text-neutral-200 cursor-pointer'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{action.label}</span>
                </button>
              );
            })}
        </div>
      </div>

      {/* Daily Revenue Trend & Top Product Categories (Recharts) */}
      <DashboardCharts sales={sales} products={products} />

      {/* Compact Recent Receipts Preview (Max 2 rows to fit cleanly on one 360px screen) */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-2.5 space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="text-[12px] font-bold text-neutral-300">Recent Sales</span>
          {activePermissions.canViewReports && (
            <button
              type="button"
              onClick={() => onNavigate('REPORTS')}
              className="text-[12px] font-semibold text-emerald-400 cursor-pointer"
            >
              View All
            </button>
          )}
        </div>
        {sales.length === 0 ? (
          <p className="text-[12px] text-neutral-500 py-1">
            0 sales recorded yet. Open POS to make your first sale.
          </p>
        ) : (
          <div className="divide-y divide-neutral-800">
            {sales.slice(0, 2).map((s) => (
              <div
                key={s.id}
                className="py-1.5 flex items-center justify-between gap-2 text-[12px]"
              >
                <div className="min-w-0">
                  <span className="font-mono font-bold text-white">{s.receiptNumber}</span>
                  <span className="text-neutral-400 ml-1.5 truncate">
                    {s.cashierName}
                  </span>
                </div>
                <span className="font-mono font-bold text-emerald-400 shrink-0">
                  {formatUsd(s.totalUsd)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
