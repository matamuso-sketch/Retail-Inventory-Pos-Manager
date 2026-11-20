import React from 'react';
import {
  ClipboardCheck,
  Clock,
  FileSpreadsheet,
  FileText,
  Lock,
  Package,
  PackageCheck,
  Settings,
  ShoppingCart,
  Truck,
  Users,
} from 'lucide-react';
import { useRetail } from '../../context/RetailContext';
import { AppTab, ROLE_DEFINITIONS } from '../../types/retail';
import { formatUsd, getTrialDaysLeft } from '../../utils/packUtils';
import { computeSupplierDebtSummaries } from '../../utils/supplierDebt';
import { DashboardCharts } from './DashboardCharts';

interface DashboardViewProps {
  onNavigate: (tab: AppTab) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({ onNavigate }) => {
  const {
    shopProfile,
    subscription,
    activeUser,
    activePermissions,
    products,
    sales,
    customers,
    suppliers,
    grns,
    supplierTransactions,
    logoutUser,
  } = useRetail();

  const todayStr = new Date().toISOString().slice(0, 10);
  const todaySales = sales.filter((s) => s.createdAt.slice(0, 10) === todayStr);
  const todayRevenueUsd = todaySales.reduce((sum, s) => sum + s.totalUsd, 0);
  const todayProfitUsd = todaySales.reduce((sum, s) => sum + s.profitUsd, 0);

  const totalUnits = products.reduce((sum, p) => sum + p.stockUnits, 0);
  const inventoryValueUsd = products.reduce(
    (sum, p) => sum + p.stockUnits * p.unitCost,
    0
  );
  const lowStockCount = products.filter((p) => p.stockUnits <= p.reorderLevel).length;

  const customerOwedUsd = customers.reduce((sum, c) => sum + c.balanceOwedUsd, 0);
  const supplierDebtUsd = computeSupplierDebtSummaries(
    suppliers,
    grns,
    supplierTransactions
  ).reduce((sum, s) => sum + s.outstandingDebtUsd, 0);

  const trialDaysLeft = getTrialDaysLeft(subscription.trialEndsAt);

  const quickActions: Array<{
    tab: AppTab;
    label: string;
    icon: React.FC<{ className?: string }>;
    allowed: boolean;
    accent?: boolean;
  }> = [
    { tab: 'POS', label: 'POS Sell', icon: ShoppingCart, allowed: activePermissions.canSellPos, accent: true },
    { tab: 'PRODUCTS', label: 'Products', icon: Package, allowed: activePermissions.canManageProducts },
    { tab: 'ORDERS', label: 'Orders', icon: Truck, allowed: activePermissions.canManageOrders },
    { tab: 'GRV', label: 'GRV', icon: PackageCheck, allowed: activePermissions.canManageGrv },
    {
      tab: 'PARTNERS',
      label: 'Clients',
      icon: Users,
      allowed: activePermissions.canManageCustomers || activePermissions.canManageSuppliers,
    },
    { tab: 'STOCKTAKE', label: 'Stocktake', icon: ClipboardCheck, allowed: activePermissions.canDoStockwalk },
    { tab: 'STOCKWALK', label: 'Stockwalk', icon: FileSpreadsheet, allowed: activePermissions.canViewReports },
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
        <button
          type="button"
          onClick={logoutUser}
          className="h-8 px-2.5 rounded-lg bg-neutral-950 hover:bg-neutral-800 border border-neutral-700 text-[12px] font-semibold text-neutral-300 flex items-center gap-1 shrink-0 cursor-pointer"
        >
          <Lock className="w-3 h-3" />
          <span>Switch</span>
        </button>
      </div>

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
                  onClick={() => onNavigate(action.tab)}
                  className={`min-h-[40px] px-1.5 py-1.5 rounded-lg border text-[11px] sm:text-[12px] font-bold flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer transition-colors ${
                    action.accent
                      ? 'bg-emerald-600 hover:bg-emerald-500 border-emerald-500 text-white'
                      : 'bg-neutral-950 hover:bg-neutral-800 border-neutral-800 text-neutral-200'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{action.label}</span>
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
