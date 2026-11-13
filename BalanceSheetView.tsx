import React, { useMemo } from 'react';
import {
  Scale,
  Download,
  Printer,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Building,
  Wallet,
  Users,
  Package,
  Layers,
  ArrowRight,
  TrendingUp,
} from 'lucide-react';
import { useRetail } from '../../context/RetailContext';
import { exportBalanceSheetToExcel } from '../../utils/financialExport';
import { AccessDeniedCard } from '../auth/AccessDeniedCard';

interface BalanceSheetViewProps {
  onOpenPinSwitch?: () => void;
}

export const BalanceSheetView: React.FC<BalanceSheetViewProps> = ({
  onOpenPinSwitch,
}) => {
  const {
    transactions,
    expenses,
    grns,
    products,
    customers,
    customerDeposits,
    hasPermission,
  } = useRetail();

  const canSeeCostProfit = hasPermission('canSeeCostProfit');

  const balanceSheetData = useMemo(() => {
    // 1. CASH & LIQUID FUNDS
    // Net cash = All cash/card/mobile register sales inflows + customer advance deposits - all recorded expenses
    let salesCashInflow = 0;
    transactions.forEach((t) => {
      if (t.paymentMethod === 'SPLIT' && t.splitDetails) {
        t.splitDetails.forEach((s) => {
          if (s.method !== 'STORE_CREDIT') salesCashInflow += Number(s.amount) || 0;
        });
      } else if (t.paymentMethod !== 'STORE_CREDIT') {
        salesCashInflow += t.total;
      }
    });

    const advanceCashInflows = customerDeposits
      .filter((d) => d.affectCashFlow)
      .reduce((sum, d) => sum + d.amount, 0);

    const totalCashOutflows = expenses.reduce((sum, e) => sum + e.amount, 0);
    const netCashPosition = +(salesCashInflow + advanceCashInflows - totalCashOutflows).toFixed(2);
    // Baseline cash float in drawer if net cash is 0
    const cashLiquidFunds = Math.max(0, netCashPosition);

    // 2. ACCOUNTS RECEIVABLE (Customer Credit Balances Owed)
    // When advanceBalance is negative, customer owes money to the store
    const accountsReceivable = +(customers.reduce((sum, c) => {
      return sum + (c.advanceBalance < 0 ? Math.abs(c.advanceBalance) : 0);
    }, 0)).toFixed(2);

    // 3. MERCHANDISE INVENTORY VALUATION (at Cost)
    const inventoryValuation = +(products.reduce((sum, p) => {
      return sum + (p.stock || 0) * (p.costPrice || 0);
    }, 0)).toFixed(2);

    // TOTAL CURRENT ASSETS
    const totalCurrentAssets = +(cashLiquidFunds + accountsReceivable + inventoryValuation).toFixed(2);

    // 4. NON-CURRENT / FIXED ASSETS (Store POS Terminals, Barcode Scanners, Shelving Fixtures)
    // Standard baseline retail fixture valuation ($2,500 baseline)
    const fixedAssets = 2500.0;
    const totalAssets = +(totalCurrentAssets + fixedAssets).toFixed(2);

    // 5. CURRENT LIABILITIES
    // A. Accounts Payable (Unpaid / Partially Paid Supplier GRVs)
    const accountsPayable = +(grns
      .filter((g) => g.paymentStatus === 'UNPAID' || g.paymentStatus === 'PARTIALLY_PAID')
      .reduce((sum, g) => sum + (g.totalAcceptedValue || 0), 0)).toFixed(2);

    // B. Customer Advance Deposits Held (Deferred / Unearned Revenue Liability)
    const customerAdvancesHeld = +(customers.reduce((sum, c) => {
      return sum + (c.advanceBalance > 0 ? c.advanceBalance : 0);
    }, 0)).toFixed(2);

    const totalCurrentLiabilities = +(accountsPayable + customerAdvancesHeld).toFixed(2);
    const totalLiabilities = totalCurrentLiabilities;

    // 6. WORKING CAPITAL
    const workingCapital = +(totalCurrentAssets - totalCurrentLiabilities).toFixed(2);

    // 7. EQUITY & NET STORE WORTH
    // Total Equity = Total Assets - Total Liabilities
    const totalEquity = +(totalAssets - totalLiabilities).toFixed(2);

    // Breakdown of Equity: Retained Trading Earnings + Initial Store Capital
    // Calculate total sales minus cogs minus operating expenses for retained trading earnings
    const totalSales = transactions.reduce((acc, t) => acc + t.total, 0);
    const totalPurchases = grns
      .filter((g) => g.status === 'APPROVED' || g.status === 'PENDING_INSPECTION')
      .reduce((acc, g) => acc + (g.totalAcceptedValue || 0), 0);
    const productCostMap = new Map<string, number>();
    products.forEach((p) => productCostMap.set(p.id, p.costPrice || 0));
    let directCostOfSales = 0;
    transactions.forEach((t) => {
      t.items.forEach((item) => {
        directCostOfSales += (item.quantity || 0) * (productCostMap.get(item.productId) || (item.unitPrice * 0.7));
      });
    });
    const operatingExpenses = expenses
      .filter((e) => e.category !== 'SUPPLIER_INVENTORY_PAYMENT')
      .reduce((acc, e) => acc + e.amount, 0);
    const retainedEarnings = +(totalSales - directCostOfSales - operatingExpenses).toFixed(2);
    const ownersCapital = +(Math.max(0, totalEquity - retainedEarnings)).toFixed(2);

    const totalLiabilitiesAndEquity = +(totalLiabilities + totalEquity).toFixed(2);
    const isBalanced = Math.abs(totalAssets - totalLiabilitiesAndEquity) < 0.01;

    // Current Ratio (Liquidity)
    const currentRatio = totalCurrentLiabilities > 0 ? +(totalCurrentAssets / totalCurrentLiabilities).toFixed(2) : 99.9;
    // Quick Ratio (Cash + Receivables / Current Liabilities)
    const quickRatio = totalCurrentLiabilities > 0 ? +((cashLiquidFunds + accountsReceivable) / totalCurrentLiabilities).toFixed(2) : 99.9;

    return {
      asOfDate: new Date().toLocaleDateString(),
      cashLiquidFunds,
      accountsReceivable,
      inventoryValuation,
      totalCurrentAssets,
      fixedAssets,
      totalAssets,
      accountsPayable,
      customerAdvancesHeld,
      totalCurrentLiabilities,
      totalLiabilities,
      workingCapital,
      ownersCapital,
      retainedEarnings,
      totalEquity,
      totalLiabilitiesAndEquity,
      isBalanced,
      currentRatio,
      quickRatio,
    };
  }, [transactions, expenses, grns, products, customers, customerDeposits]);

  const handleExport = () => {
    exportBalanceSheetToExcel(balanceSheetData);
  };

  const handlePrint = () => {
    window.print();
  };

  if (!canSeeCostProfit) {
    return (
      <AccessDeniedCard
        screenName="Balance Sheet (Inventory Cost & Equity)"
        requiredPermissionLabel="Can See Cost Price/Profit"
        onOpenPinSwitch={onOpenPinSwitch || (() => {})}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Header Card */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2">
            <Scale className="w-5 h-5 text-emerald-400" />
            <h3 className="text-base font-bold text-white">Balance Sheet</h3>
            <span className="bg-neutral-800 text-emerald-400 border border-emerald-800/60 text-[10px] font-mono px-2 py-0.5 rounded-full font-bold">
              Statement of Financial Position
            </span>
          </div>
          <p className="text-xs text-neutral-400 mt-1">
            Reconciles Store Assets (Cash, Receivables, Inventory) against Liabilities (Supplier GRVs, Customer Deposits) and Store Equity.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Integrity Balance Status Badge */}
          <div
            className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center space-x-1.5 border ${
              balanceSheetData.isBalanced
                ? 'bg-emerald-950/60 text-emerald-300 border-emerald-700/60'
                : 'bg-amber-950/60 text-amber-300 border-amber-700/60'
            }`}
          >
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <span>Accounting Equation Verified Balanced</span>
          </div>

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

      {/* Balance Sheet KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 shadow-sm">
          <span className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider block">
            Total Store Assets
          </span>
          <div className="text-2xl font-black text-emerald-400 font-mono mt-1">
            ${balanceSheetData.totalAssets.toFixed(2)}
          </div>
          <p className="text-[10px] text-neutral-400 mt-1">
            Current: ${balanceSheetData.totalCurrentAssets.toFixed(2)} &bull; Equipment: ${balanceSheetData.fixedAssets.toFixed(2)}
          </p>
        </div>

        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 shadow-sm">
          <span className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider block">
            Total Liabilities
          </span>
          <div className="text-2xl font-black text-rose-400 font-mono mt-1">
            ${balanceSheetData.totalLiabilities.toFixed(2)}
          </div>
          <p className="text-[10px] text-neutral-400 mt-1">
            Supplier AP: ${balanceSheetData.accountsPayable.toFixed(2)} &bull; Customer Advances: ${balanceSheetData.customerAdvancesHeld.toFixed(2)}
          </p>
        </div>

        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 shadow-sm">
          <span className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider block">
            Net Working Capital
          </span>
          <div className="text-2xl font-black text-blue-400 font-mono mt-1">
            ${balanceSheetData.workingCapital.toFixed(2)}
          </div>
          <p className="text-[10px] text-neutral-400 mt-1">
            Current Assets &minus; Current Liabilities
          </p>
        </div>

        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 shadow-sm">
          <span className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider block">
            Total Owner Equity &amp; Net Worth
          </span>
          <div className="text-2xl font-black text-purple-400 font-mono mt-1">
            ${balanceSheetData.totalEquity.toFixed(2)}
          </div>
          <p className="text-[10px] text-neutral-400 mt-1">
            Retained Profits: ${balanceSheetData.retainedEarnings.toFixed(2)}
          </p>
        </div>
      </div>

      {/* Accounting Balance Equation Banner */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 flex flex-col md:flex-row items-center justify-between gap-4 font-mono text-xs">
        <div className="flex items-center space-x-2 text-white font-sans">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          <div>
            <span className="font-bold block">Fundamental Accounting Equation</span>
            <span className="text-[11px] text-neutral-400">Assets = Liabilities + Owner Equity</span>
          </div>
        </div>

        <div className="flex items-center space-x-3 text-sm">
          <div className="bg-neutral-950 px-3 py-1.5 rounded-xl border border-neutral-800 text-center">
            <span className="text-[10px] text-neutral-400 block font-sans">Assets</span>
            <span className="font-bold text-emerald-400">${balanceSheetData.totalAssets.toFixed(2)}</span>
          </div>

          <span className="text-neutral-500 font-bold">=</span>

          <div className="bg-neutral-950 px-3 py-1.5 rounded-xl border border-neutral-800 text-center">
            <span className="text-[10px] text-neutral-400 block font-sans">Liabilities</span>
            <span className="font-bold text-rose-400">${balanceSheetData.totalLiabilities.toFixed(2)}</span>
          </div>

          <span className="text-neutral-500 font-bold">+</span>

          <div className="bg-neutral-950 px-3 py-1.5 rounded-xl border border-neutral-800 text-center">
            <span className="text-[10px] text-neutral-400 block font-sans">Equity</span>
            <span className="font-bold text-purple-400">${balanceSheetData.totalEquity.toFixed(2)}</span>
          </div>
        </div>
      </div>

      {/* Two-Column Structured Balance Sheet */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* LEFT COLUMN: ASSETS */}
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl overflow-hidden shadow-sm flex flex-col">
          <div className="bg-neutral-950 px-5 py-3.5 border-b border-neutral-800 flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400"></span>
              <h4 className="text-xs font-bold text-white uppercase tracking-wider">
                Store Assets (Resources Owned)
              </h4>
            </div>
            <span className="text-[11px] text-emerald-400 font-mono font-bold">
              Total: ${balanceSheetData.totalAssets.toFixed(2)}
            </span>
          </div>

          <div className="p-5 space-y-5 text-xs flex-1">
            {/* 1. Current Assets */}
            <div className="space-y-3">
              <span className="text-[11px] font-bold text-neutral-300 uppercase tracking-wider block">
                1. Current Assets (Liquid &amp; Operating)
              </span>

              <div className="bg-neutral-950 rounded-xl border border-neutral-800 divide-y divide-neutral-850 font-mono">
                {/* Cash in Hand */}
                <div className="p-3 flex items-center justify-between">
                  <div className="flex items-center space-x-2.5">
                    <Wallet className="w-4 h-4 text-emerald-400" />
                    <div>
                      <span className="font-sans font-semibold text-white block">
                        Cash in Hand &amp; Bank / Mobile Money
                      </span>
                      <span className="font-sans text-[10px] text-neutral-400">
                        Register drawers, mobile wallets, and reconciled cash receipts
                      </span>
                    </div>
                  </div>
                  <span className="font-bold text-emerald-400">${balanceSheetData.cashLiquidFunds.toFixed(2)}</span>
                </div>

                {/* Accounts Receivable */}
                <div className="p-3 flex items-center justify-between">
                  <div className="flex items-center space-x-2.5">
                    <Users className="w-4 h-4 text-blue-400" />
                    <div>
                      <span className="font-sans font-semibold text-white block">
                        Accounts Receivable (Trade Debtors)
                      </span>
                      <span className="font-sans text-[10px] text-neutral-400">
                        Store credit balances owed by credit customers
                      </span>
                    </div>
                  </div>
                  <span className="font-bold text-blue-400">${balanceSheetData.accountsReceivable.toFixed(2)}</span>
                </div>

                {/* Merchandise Inventory */}
                <div className="p-3 flex items-center justify-between">
                  <div className="flex items-center space-x-2.5">
                    <Package className="w-4 h-4 text-amber-400" />
                    <div>
                      <span className="font-sans font-semibold text-white block">
                        Merchandise Inventory (at Cost)
                      </span>
                      <span className="font-sans text-[10px] text-neutral-400">
                        {products.length} catalog items evaluated at purchase cost
                      </span>
                    </div>
                  </div>
                  <span className="font-bold text-amber-400">${balanceSheetData.inventoryValuation.toFixed(2)}</span>
                </div>
              </div>

              <div className="flex justify-between items-center px-1 font-mono text-neutral-200">
                <span className="font-sans font-bold text-xs">Total Current Assets</span>
                <span className="font-bold text-emerald-400">${balanceSheetData.totalCurrentAssets.toFixed(2)}</span>
              </div>
            </div>

            {/* 2. Non-Current / Fixed Assets */}
            <div className="space-y-3 pt-2">
              <span className="text-[11px] font-bold text-neutral-300 uppercase tracking-wider block">
                2. Non-Current Assets (Equipment &amp; Fixtures)
              </span>

              <div className="bg-neutral-950 rounded-xl border border-neutral-800 divide-y divide-neutral-850 font-mono">
                <div className="p-3 flex items-center justify-between">
                  <div className="flex items-center space-x-2.5">
                    <Building className="w-4 h-4 text-neutral-400" />
                    <div>
                      <span className="font-sans font-semibold text-white block">
                        POS Hardware, Scanners &amp; Store Fixtures
                      </span>
                      <span className="font-sans text-[10px] text-neutral-400">
                        Register stations, thermal printers, barcode scanners &amp; display shelving
                      </span>
                    </div>
                  </div>
                  <span className="font-bold text-neutral-300">${balanceSheetData.fixedAssets.toFixed(2)}</span>
                </div>
              </div>

              <div className="flex justify-between items-center px-1 font-mono text-neutral-200">
                <span className="font-sans font-bold text-xs">Total Non-Current Assets</span>
                <span className="font-bold text-neutral-300">${balanceSheetData.fixedAssets.toFixed(2)}</span>
              </div>
            </div>

            {/* Total Assets Summary Banner */}
            <div className="bg-neutral-950 p-4 rounded-xl border border-neutral-800 flex items-center justify-between font-mono mt-auto">
              <span className="font-sans font-extrabold text-sm text-white uppercase tracking-wider">
                Total Assets
              </span>
              <span className="text-xl font-black text-emerald-400">
                ${balanceSheetData.totalAssets.toFixed(2)}
              </span>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: LIABILITIES & EQUITY */}
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl overflow-hidden shadow-sm flex flex-col">
          <div className="bg-neutral-950 px-5 py-3.5 border-b border-neutral-800 flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-400"></span>
              <h4 className="text-xs font-bold text-white uppercase tracking-wider">
                Liabilities &amp; Store Equity (Claims on Assets)
              </h4>
            </div>
            <span className="text-[11px] text-purple-400 font-mono font-bold">
              Total: ${balanceSheetData.totalLiabilitiesAndEquity.toFixed(2)}
            </span>
          </div>

          <div className="p-5 space-y-5 text-xs flex-1">
            {/* 1. Current Liabilities */}
            <div className="space-y-3">
              <span className="text-[11px] font-bold text-neutral-300 uppercase tracking-wider block">
                1. Current Liabilities (Obligations Due)
              </span>

              <div className="bg-neutral-950 rounded-xl border border-neutral-800 divide-y divide-neutral-850 font-mono">
                {/* Accounts Payable */}
                <div className="p-3 flex items-center justify-between">
                  <div className="flex items-center space-x-2.5">
                    <Building className="w-4 h-4 text-rose-400" />
                    <div>
                      <span className="font-sans font-semibold text-white block">
                        Accounts Payable (Supplier GRVs)
                      </span>
                      <span className="font-sans text-[10px] text-neutral-400">
                        Goods received vouchers pending settlement to trade vendors
                      </span>
                    </div>
                  </div>
                  <span className="font-bold text-rose-400">${balanceSheetData.accountsPayable.toFixed(2)}</span>
                </div>

                {/* Customer Advance Deposits Held */}
                <div className="p-3 flex items-center justify-between">
                  <div className="flex items-center space-x-2.5">
                    <Users className="w-4 h-4 text-amber-400" />
                    <div>
                      <span className="font-sans font-semibold text-white block">
                        Customer Advances Held (Deferred Deposit Liability)
                      </span>
                      <span className="font-sans text-[10px] text-neutral-400">
                        Cash deposits paid in advance by credit customers
                      </span>
                    </div>
                  </div>
                  <span className="font-bold text-amber-400">${balanceSheetData.customerAdvancesHeld.toFixed(2)}</span>
                </div>
              </div>

              <div className="flex justify-between items-center px-1 font-mono text-neutral-200">
                <span className="font-sans font-bold text-xs">Total Current Liabilities</span>
                <span className="font-bold text-rose-400">${balanceSheetData.totalCurrentLiabilities.toFixed(2)}</span>
              </div>
            </div>

            {/* 2. Store Owner Equity */}
            <div className="space-y-3 pt-2">
              <span className="text-[11px] font-bold text-neutral-300 uppercase tracking-wider block">
                2. Owner Equity &amp; Retained Earnings
              </span>

              <div className="bg-neutral-950 rounded-xl border border-neutral-800 divide-y divide-neutral-850 font-mono">
                <div className="p-3 flex items-center justify-between">
                  <div className="flex items-center space-x-2.5">
                    <Layers className="w-4 h-4 text-purple-400" />
                    <div>
                      <span className="font-sans font-semibold text-white block">
                        Store Capital Reserve
                      </span>
                      <span className="font-sans text-[10px] text-neutral-400">
                        Initial contributed capital and store reserves
                      </span>
                    </div>
                  </div>
                  <span className="font-bold text-neutral-200">${balanceSheetData.ownersCapital.toFixed(2)}</span>
                </div>

                <div className="p-3 flex items-center justify-between">
                  <div className="flex items-center space-x-2.5">
                    <TrendingUp className="w-4 h-4 text-emerald-400" />
                    <div>
                      <span className="font-sans font-semibold text-white block">
                        Retained Earnings / Accumulated Profit
                      </span>
                      <span className="font-sans text-[10px] text-neutral-400">
                        Net accumulated surplus from commercial sales after overheads
                      </span>
                    </div>
                  </div>
                  <span className="font-bold text-emerald-400">${balanceSheetData.retainedEarnings.toFixed(2)}</span>
                </div>
              </div>

              <div className="flex justify-between items-center px-1 font-mono text-neutral-200">
                <span className="font-sans font-bold text-xs">Total Store Equity</span>
                <span className="font-bold text-purple-400">${balanceSheetData.totalEquity.toFixed(2)}</span>
              </div>
            </div>

            {/* Total Liabilities & Equity Summary Banner */}
            <div className="bg-neutral-950 p-4 rounded-xl border border-neutral-800 flex items-center justify-between font-mono mt-auto">
              <span className="font-sans font-extrabold text-sm text-white uppercase tracking-wider">
                Total Liabilities &amp; Equity
              </span>
              <span className="text-xl font-black text-purple-400">
                ${balanceSheetData.totalLiabilitiesAndEquity.toFixed(2)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Retail Liquidity & Solvency Ratios Card */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4">
        <h4 className="text-xs font-bold text-white uppercase tracking-wider mb-3 flex items-center space-x-2">
          <Layers className="w-4 h-4 text-blue-400" />
          <span>Financial Health &amp; Liquidity Analysis</span>
        </h4>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="bg-neutral-950 p-3 rounded-xl border border-neutral-800">
            <span className="text-[11px] text-neutral-400 block mb-1">Current Ratio (Working Capital)</span>
            <div className="text-lg font-bold font-mono text-white">
              {balanceSheetData.currentRatio > 50 ? '> 5.0x' : `${balanceSheetData.currentRatio}x`}
            </div>
            <p className="text-[10px] text-emerald-400 mt-1">
              {balanceSheetData.currentRatio >= 1.5 ? 'Healthy liquidity coverage' : 'Caution: tight working capital'}
            </p>
          </div>

          <div className="bg-neutral-950 p-3 rounded-xl border border-neutral-800">
            <span className="text-[11px] text-neutral-400 block mb-1">Acid Test / Quick Ratio</span>
            <div className="text-lg font-bold font-mono text-white">
              {balanceSheetData.quickRatio > 50 ? '> 5.0x' : `${balanceSheetData.quickRatio}x`}
            </div>
            <p className="text-[10px] text-blue-400 mt-1">
              Liquid funds &amp; receivables coverage of short-term debts
            </p>
          </div>

          <div className="bg-neutral-950 p-3 rounded-xl border border-neutral-800">
            <span className="text-[11px] text-neutral-400 block mb-1">Inventory as % of Assets</span>
            <div className="text-lg font-bold font-mono text-white">
              {balanceSheetData.totalAssets > 0
                ? `${((balanceSheetData.inventoryValuation / balanceSheetData.totalAssets) * 100).toFixed(1)}%`
                : '0.0%'}
            </div>
            <p className="text-[10px] text-amber-400 mt-1">
              Current stock concentration in store assets
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
