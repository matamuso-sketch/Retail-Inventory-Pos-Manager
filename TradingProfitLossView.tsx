import React, { useState, useMemo } from 'react';
import {
  TrendingUp,
  TrendingDown,
  Download,
  Printer,
  Calendar,
  Layers,
  Percent,
  Receipt,
  Tag,
  CheckCircle2,
  AlertTriangle,
  ArrowUpRight,
  ArrowDownRight,
} from 'lucide-react';
import { useRetail } from '../../context/RetailContext';
import { exportTradingProfitLossToExcel } from '../../utils/financialExport';
import { AccessDeniedCard } from '../auth/AccessDeniedCard';

interface TradingProfitLossViewProps {
  onOpenPinSwitch?: () => void;
}

export const TradingProfitLossView: React.FC<TradingProfitLossViewProps> = ({
  onOpenPinSwitch,
}) => {
  const {
    transactions,
    expenses,
    grns,
    products,
    stockMovements,
    stocktakeSessions,
    hasPermission,
  } = useRetail();

  const canSeeCostProfit = hasPermission('canSeeCostProfit');

  const [timeFilter, setTimeFilter] = useState<'ALL' | 'THIS_MONTH' | 'LAST_30_DAYS' | 'TODAY'>('ALL');

  // Filter transactions and expenses based on period
  const { filteredTransactions, filteredExpenses, filteredGrns, periodLabel } = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    const thirtyDaysAgo = now.getTime() - 30 * 24 * 60 * 60 * 1000;

    let txs = transactions;
    let exps = expenses;
    let grnList = grns;
    let label = 'All-Time Financial History';

    if (timeFilter === 'TODAY') {
      label = `Today (${now.toLocaleDateString()})`;
      txs = transactions.filter((t) => new Date(t.timestamp).getTime() >= startOfToday);
      exps = expenses.filter((e) => new Date(e.date).getTime() >= startOfToday);
      grnList = grns.filter((g) => new Date(g.receivedDate).getTime() >= startOfToday);
    } else if (timeFilter === 'THIS_MONTH') {
      label = `This Month (${now.toLocaleString('default', { month: 'long', year: 'numeric' })})`;
      txs = transactions.filter((t) => new Date(t.timestamp).getTime() >= startOfMonth);
      exps = expenses.filter((e) => new Date(e.date).getTime() >= startOfMonth);
      grnList = grns.filter((g) => new Date(g.receivedDate).getTime() >= startOfMonth);
    } else if (timeFilter === 'LAST_30_DAYS') {
      label = 'Trailing 30 Days';
      txs = transactions.filter((t) => new Date(t.timestamp).getTime() >= thirtyDaysAgo);
      exps = expenses.filter((e) => new Date(e.date).getTime() >= thirtyDaysAgo);
      grnList = grns.filter((g) => new Date(g.receivedDate).getTime() >= thirtyDaysAgo);
    }

    return {
      filteredTransactions: txs,
      filteredExpenses: exps,
      filteredGrns: grnList,
      periodLabel: label,
    };
  }, [transactions, expenses, grns, timeFilter]);

  // Financial Computations for Trading Account
  const financialData = useMemo(() => {
    // 1. Sales Revenue (at selling price)
    const salesRevenue = +(filteredTransactions.reduce((acc, t) => acc + t.total, 0)).toFixed(2);

    // 2. Purchases (Approved/Received Goods Received Vouchers)
    const purchases = +(filteredGrns
      .filter((g) => g.status === 'APPROVED' || g.status === 'PENDING_INSPECTION')
      .reduce((acc, g) => acc + (g.totalAcceptedValue || 0), 0)).toFixed(2);

    // 3. Current Physical Inventory Closing Stock Valuation (at Cost)
    const closingStock = +(products.reduce((acc, p) => acc + (p.stock || 0) * (p.costPrice || 0), 0)).toFixed(2);

    // 4. Sales at Cost (COGS from transaction line items)
    const productCostMap = new Map<string, number>();
    products.forEach((p) => productCostMap.set(p.id, p.costPrice || 0));

    let directCostOfSales = 0;
    filteredTransactions.forEach((t) => {
      t.items.forEach((item) => {
        const unitCost = productCostMap.get(item.productId) || (item.unitPrice * 0.7); // fallback 70% if unmapped
        directCostOfSales += (item.quantity || 0) * unitCost;
      });
    });

    // 5. Stock adjustments / shrinkage at cost
    const stockAdjustments = stockMovements
      .filter((m) => m.type === 'DAMAGE_WRITE_OFF' || m.type === 'ADJUSTMENT_SUB')
      .reduce((sum, m) => {
        const cost = productCostMap.get(m.productId) || 0;
        return sum + Math.abs(m.quantityChange) * cost;
      }, 0);

    const stocktakeVariance = stocktakeSessions.reduce((sum, s) => sum + s.totalVarianceValue, 0);

    // 6. Opening Stock (at Cost)
    // Formula: Opening Stock = Closing Stock - Purchases + SalesAtCost + Adjustments - Variances
    const computedOpeningStock = Math.max(
      0,
      closingStock - purchases + directCostOfSales + stockAdjustments - stocktakeVariance
    );
    const openingStock = +(computedOpeningStock).toFixed(2);

    // 7. Standard Retail Accounting COGS = Opening Stock + Purchases - Closing Stock
    // If opening stock + purchases is less than closing stock (e.g. stock added manually), fallback to direct line cost
    const formulaCogs = openingStock + purchases - closingStock;
    const cogs = +(formulaCogs > 0 ? formulaCogs : directCostOfSales).toFixed(2);

    // 8. Gross Profit = Sales Revenue - COGS
    const grossProfit = +(salesRevenue - cogs).toFixed(2);
    const grossProfitMargin = salesRevenue > 0 ? +((grossProfit / salesRevenue) * 100).toFixed(1) : 0;

    // 9. Operating Expenses Breakdown (Excluding Supplier Inventory Payments, which are in COGS/Purchases)
    const operatingExpensesList = filteredExpenses.filter((e) => e.category !== 'SUPPLIER_INVENTORY_PAYMENT');
    
    // Group operating expenses
    const categoryGroupMap = new Map<string, { amount: number; count: number }>();
    operatingExpensesList.forEach((e) => {
      const cat = e.category;
      const current = categoryGroupMap.get(cat) || { amount: 0, count: 0 };
      categoryGroupMap.set(cat, {
        amount: current.amount + e.amount,
        count: current.count + 1,
      });
    });

    const formattedOperatingExpenses = Array.from(categoryGroupMap.entries())
      .map(([cat, val]) => ({
        category: cat.replace(/_/g, ' '),
        amount: +val.amount.toFixed(2),
        count: val.count,
      }))
      .sort((a, b) => b.amount - a.amount);

    const totalOperatingExpenses = +(operatingExpensesList.reduce((acc, e) => acc + e.amount, 0)).toFixed(2);

    // 10. Net Profit = Gross Profit - Operating Expenses
    const netProfit = +(grossProfit - totalOperatingExpenses).toFixed(2);
    const netProfitMargin = salesRevenue > 0 ? +((netProfit / salesRevenue) * 100).toFixed(1) : 0;

    return {
      salesRevenue,
      openingStock,
      purchases,
      goodsAvailableForSale: +(openingStock + purchases).toFixed(2),
      closingStock,
      cogs,
      grossProfit,
      grossProfitMargin,
      operatingExpenses: formattedOperatingExpenses,
      totalOperatingExpenses,
      netProfit,
      netProfitMargin,
    };
  }, [
    filteredTransactions,
    filteredExpenses,
    filteredGrns,
    products,
    stockMovements,
    stocktakeSessions,
  ]);

  const handleExport = () => {
    exportTradingProfitLossToExcel({
      ...financialData,
      periodLabel,
    });
  };

  const handlePrint = () => {
    window.print();
  };

  if (!canSeeCostProfit) {
    return (
      <AccessDeniedCard
        screenName="Trading Profit & Loss Account"
        requiredPermissionLabel="Can See Cost Price/Profit"
        onOpenPinSwitch={onOpenPinSwitch || (() => {})}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* View Header with Filters and Actions */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2">
            <TrendingUp className="w-5 h-5 text-emerald-400" />
            <h3 className="text-base font-bold text-white">Trading, Profit and Loss Account</h3>
            <span className="bg-neutral-800 text-emerald-400 border border-emerald-800/60 text-[10px] font-mono px-2 py-0.5 rounded-full font-bold">
              Standard GAAP Statement
            </span>
          </div>
          <p className="text-xs text-neutral-400 mt-1">
            Reconciles commercial revenue, Opening &amp; Closing inventory valuation, Purchases (GRV), and operating overheads.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Period Filter Buttons */}
          <div className="bg-neutral-950 p-1 rounded-xl border border-neutral-800 flex items-center space-x-1 text-xs">
            <button
              onClick={() => setTimeFilter('ALL')}
              className={`px-2.5 py-1 rounded-lg font-semibold transition-all cursor-pointer ${
                timeFilter === 'ALL' ? 'bg-neutral-800 text-white shadow-xs' : 'text-neutral-400 hover:text-neutral-200'
              }`}
            >
              All Time
            </button>
            <button
              onClick={() => setTimeFilter('THIS_MONTH')}
              className={`px-2.5 py-1 rounded-lg font-semibold transition-all cursor-pointer ${
                timeFilter === 'THIS_MONTH' ? 'bg-neutral-800 text-white shadow-xs' : 'text-neutral-400 hover:text-neutral-200'
              }`}
            >
              This Month
            </button>
            <button
              onClick={() => setTimeFilter('LAST_30_DAYS')}
              className={`px-2.5 py-1 rounded-lg font-semibold transition-all cursor-pointer ${
                timeFilter === 'LAST_30_DAYS' ? 'bg-neutral-800 text-white shadow-xs' : 'text-neutral-400 hover:text-neutral-200'
              }`}
            >
              30 Days
            </button>
            <button
              onClick={() => setTimeFilter('TODAY')}
              className={`px-2.5 py-1 rounded-lg font-semibold transition-all cursor-pointer ${
                timeFilter === 'TODAY' ? 'bg-neutral-800 text-white shadow-xs' : 'text-neutral-400 hover:text-neutral-200'
              }`}
            >
              Today
            </button>
          </div>

          {/* Action Buttons */}
          <button
            onClick={handleExport}
            className="px-3 py-1.5 bg-emerald-800 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-colors flex items-center space-x-1.5 cursor-pointer shadow-xs"
            title="Download Excel spreadsheet"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Excel</span>
          </button>

          <button
            onClick={handlePrint}
            className="px-3 py-1.5 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 rounded-xl text-xs font-semibold transition-colors flex items-center space-x-1.5 cursor-pointer"
            title="Print or Save as PDF"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print</span>
          </button>
        </div>
      </div>

      {/* Top Financial Health KPI Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 shadow-sm">
          <span className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider block">
            Sales Turnover (Revenue)
          </span>
          <div className="text-xl font-black text-white font-mono mt-1">
            ${financialData.salesRevenue.toFixed(2)}
          </div>
          <p className="text-[10px] text-neutral-500 mt-1">
            {filteredTransactions.length} customer sales
          </p>
        </div>

        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 shadow-sm">
          <span className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider block">
            Cost of Goods Sold (COGS)
          </span>
          <div className="text-xl font-black text-amber-400 font-mono mt-1">
            ${financialData.cogs.toFixed(2)}
          </div>
          <p className="text-[10px] text-neutral-500 mt-1">
            Opening + Purchases &minus; Closing
          </p>
        </div>

        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 shadow-sm">
          <span className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider block">
            Gross Trading Profit
          </span>
          <div className="flex items-baseline space-x-1.5 mt-1">
            <span
              className={`text-xl font-black font-mono ${
                financialData.grossProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              ${financialData.grossProfit.toFixed(2)}
            </span>
            <span
              className={`text-[11px] font-bold font-mono px-1.5 py-0.2 rounded ${
                financialData.grossProfit >= 0
                  ? 'bg-emerald-950 text-emerald-300'
                  : 'bg-rose-950 text-rose-300'
              }`}
            >
              {financialData.grossProfitMargin}%
            </span>
          </div>
          <p className="text-[10px] text-neutral-500 mt-1">Trading gross margin</p>
        </div>

        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 shadow-sm">
          <span className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider block">
            Operating Overheads
          </span>
          <div className="text-xl font-black text-rose-300 font-mono mt-1">
            ${financialData.totalOperatingExpenses.toFixed(2)}
          </div>
          <p className="text-[10px] text-neutral-500 mt-1">
            {financialData.operatingExpenses.length} expense groups
          </p>
        </div>

        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 shadow-sm">
          <span className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider block">
            Net Profit Before Tax
          </span>
          <div className="flex items-baseline space-x-1.5 mt-1">
            <span
              className={`text-xl font-black font-mono ${
                financialData.netProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              ${financialData.netProfit.toFixed(2)}
            </span>
            <span
              className={`text-[11px] font-bold font-mono px-1.5 py-0.2 rounded ${
                financialData.netProfit >= 0
                  ? 'bg-emerald-950 text-emerald-300'
                  : 'bg-rose-950 text-rose-300'
              }`}
            >
              {financialData.netProfitMargin}%
            </span>
          </div>
          <p className="text-[10px] text-neutral-500 mt-1">Net store earnings</p>
        </div>
      </div>

      {/* Main Ledger Split: Trading Account vs Profit & Loss */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* PART 1: TRADING ACCOUNT */}
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl overflow-hidden shadow-sm flex flex-col">
          <div className="bg-neutral-950 px-5 py-3.5 border-b border-neutral-800 flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
              <h4 className="text-xs font-bold text-white uppercase tracking-wider">
                Part I: Trading Account (Commercial Margin)
              </h4>
            </div>
            <span className="text-[11px] text-neutral-400 font-mono">{periodLabel}</span>
          </div>

          <div className="p-5 space-y-4 flex-1 text-xs">
            {/* Sales Revenue */}
            <div className="flex items-center justify-between pb-3 border-b border-neutral-800">
              <div>
                <span className="font-bold text-white text-sm">Gross Sales Revenue</span>
                <p className="text-[11px] text-neutral-400">Total consumer register receipts at selling price</p>
              </div>
              <span className="font-mono font-bold text-sm text-emerald-400">
                ${financialData.salesRevenue.toFixed(2)}
              </span>
            </div>

            {/* COGS Schedule */}
            <div className="space-y-2.5 pt-1">
              <div className="text-[11px] font-bold text-neutral-300 uppercase tracking-wider flex items-center space-x-1.5">
                <Layers className="w-3.5 h-3.5 text-amber-400" />
                <span>Cost of Goods Sold (COGS) Schedule</span>
              </div>

              <div className="bg-neutral-950 p-3.5 rounded-xl border border-neutral-800/80 space-y-2 font-mono">
                <div className="flex justify-between items-center text-neutral-300">
                  <span className="font-sans text-[11px]">Opening Stock (at Cost)</span>
                  <span>${financialData.openingStock.toFixed(2)}</span>
                </div>

                <div className="flex justify-between items-center text-neutral-300">
                  <span className="font-sans text-[11px] text-emerald-400">
                    (+) Add: Purchases / Supplier Deliveries (GRV)
                  </span>
                  <span className="text-emerald-400">+${financialData.purchases.toFixed(2)}</span>
                </div>

                <div className="flex justify-between items-center text-neutral-400 pt-1 border-t border-neutral-850 text-[11px]">
                  <span className="font-sans">Goods Available for Sale</span>
                  <span>${financialData.goodsAvailableForSale.toFixed(2)}</span>
                </div>

                <div className="flex justify-between items-center text-rose-300">
                  <span className="font-sans text-[11px]">
                    (&minus;) Less: Closing Stock Valuation (at Cost)
                  </span>
                  <span>-${financialData.closingStock.toFixed(2)}</span>
                </div>

                <div className="flex justify-between items-center pt-2 border-t border-neutral-800 font-bold text-white">
                  <span className="font-sans text-xs">Total Cost of Goods Sold</span>
                  <span className="text-amber-400">${financialData.cogs.toFixed(2)}</span>
                </div>
              </div>
            </div>

            {/* Gross Profit Summary Banner */}
            <div className="bg-emerald-950/40 border border-emerald-800/60 rounded-xl p-4 flex items-center justify-between">
              <div>
                <span className="text-xs font-bold text-emerald-300 block">
                  Gross Profit (Carried Down to P&amp;L)
                </span>
                <span className="text-[11px] text-emerald-400/80">
                  Sales Revenue (${financialData.salesRevenue.toFixed(2)}) &minus; COGS (${financialData.cogs.toFixed(2)})
                </span>
              </div>
              <div className="text-right">
                <span className="text-lg font-black font-mono text-emerald-400 block">
                  ${financialData.grossProfit.toFixed(2)}
                </span>
                <span className="text-[10px] font-bold text-emerald-300 font-mono">
                  {financialData.grossProfitMargin}% Margin
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* PART 2: PROFIT & LOSS ACCOUNT */}
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl overflow-hidden shadow-sm flex flex-col">
          <div className="bg-neutral-950 px-5 py-3.5 border-b border-neutral-800 flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <span className="w-2 h-2 rounded-full bg-blue-400"></span>
              <h4 className="text-xs font-bold text-white uppercase tracking-wider">
                Part II: Profit and Loss Account (Net Earnings)
              </h4>
            </div>
            <span className="text-[11px] text-neutral-400 font-mono">Operating Overheads</span>
          </div>

          <div className="p-5 space-y-4 flex-1 text-xs">
            {/* Gross Profit Brought Forward */}
            <div className="flex items-center justify-between pb-3 border-b border-neutral-800">
              <div>
                <span className="font-bold text-white text-sm">Gross Profit Brought Forward</span>
                <p className="text-[11px] text-neutral-400">Transferred from Trading Account above</p>
              </div>
              <span className="font-mono font-bold text-sm text-emerald-400">
                ${financialData.grossProfit.toFixed(2)}
              </span>
            </div>

            {/* Operating Overheads Breakdown */}
            <div className="space-y-2">
              <div className="text-[11px] font-bold text-neutral-300 uppercase tracking-wider flex items-center justify-between">
                <span>Operating Overheads &amp; Administrative Expenses</span>
                <span className="text-neutral-500 font-mono">Amount ($)</span>
              </div>

              {financialData.operatingExpenses.length === 0 ? (
                <div className="p-4 bg-neutral-950 rounded-xl border border-neutral-800 text-center text-neutral-500">
                  No operating expenses recorded for this period.
                </div>
              ) : (
                <div className="bg-neutral-950 rounded-xl border border-neutral-800 divide-y divide-neutral-850 max-h-48 overflow-y-auto">
                  {financialData.operatingExpenses.map((exp) => (
                    <div key={exp.category} className="p-2.5 flex items-center justify-between font-mono">
                      <div className="font-sans flex items-center space-x-2">
                        <span className="w-1.5 h-1.5 rounded-full bg-neutral-600"></span>
                        <span className="text-neutral-200 capitalize">{exp.category.toLowerCase()}</span>
                        <span className="text-[10px] text-neutral-500">({exp.count} entries)</span>
                      </div>
                      <span className="text-neutral-300 font-semibold">-${exp.amount.toFixed(2)}</span>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex justify-between items-center px-1 font-mono pt-1 text-neutral-300">
                <span className="font-sans font-bold text-xs">Total Operating Expenses</span>
                <span className="font-bold text-rose-300">-${financialData.totalOperatingExpenses.toFixed(2)}</span>
              </div>
            </div>

            {/* Net Profit Summary Banner */}
            <div
              className={`rounded-xl p-4 flex items-center justify-between border ${
                financialData.netProfit >= 0
                  ? 'bg-emerald-950/40 border-emerald-800/80'
                  : 'bg-rose-950/40 border-rose-800/80'
              }`}
            >
              <div>
                <div className="flex items-center space-x-1.5">
                  {financialData.netProfit >= 0 ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-rose-400" />
                  )}
                  <span className="text-xs font-bold text-white">
                    {financialData.netProfit >= 0 ? 'Net Trading Profit' : 'Net Trading Loss'}
                  </span>
                </div>
                <p className="text-[11px] text-neutral-400 mt-0.5">
                  Gross Profit &minus; Operating Expenses
                </p>
              </div>
              <div className="text-right">
                <span
                  className={`text-xl font-black font-mono block ${
                    financialData.netProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  ${financialData.netProfit.toFixed(2)}
                </span>
                <span
                  className={`text-[10px] font-bold font-mono ${
                    financialData.netProfit >= 0 ? 'text-emerald-300' : 'text-rose-300'
                  }`}
                >
                  {financialData.netProfitMargin}% Net Margin
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
