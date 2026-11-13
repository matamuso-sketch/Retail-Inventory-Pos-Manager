import React, { useState, useEffect, useMemo } from 'react';
import { useRetail } from '../../context/RetailContext';
import { ExpenseCategory, ExpensePaymentMethod, SUBSCRIPTION_PLANS } from '../../types';
import {
  BarChart3,
  TrendingUp,
  DollarSign,
  Plus,
  Wallet,
  Building,
  CreditCard,
  FileCheck2,
  Trash2,
  X,
  Zap,
  Smartphone,
  Users,
  Scale,
  PieChart,
} from 'lucide-react';
import { playSuccessChime } from '../../utils/audio';
import { AccessDeniedCard } from '../auth/AccessDeniedCard';
import { TradingProfitLossView } from './TradingProfitLossView';
import { BalanceSheetView } from './BalanceSheetView';
import { ExpensesValuationView } from './ExpensesValuationView';

export type ReportHubTab = 'CASH_FLOW' | 'PROFIT_LOSS' | 'BALANCE_SHEET' | 'EXPENSES_BY_GROUP';

interface ReportsHubProps {
  onOpenAdModal?: () => void;
  onOpenUpgradeModal: () => void;
  onOpenPinSwitch?: () => void;
}

export const ReportsHub: React.FC<ReportsHubProps> = ({
  onOpenAdModal,
  onOpenUpgradeModal,
  onOpenPinSwitch,
}) => {
  const {
    transactions,
    expenses,
    products,
    customerDeposits,
    customers,
    addExpense,
    deleteExpense,
    subscriptionLevel,
    hasPermission,
  } = useRetail();

  const currentPlan = SUBSCRIPTION_PLANS[subscriptionLevel];
  const canAccessReports = hasPermission('accessReports');
  const canSeeCostProfit = hasPermission('canSeeCostProfit');

  // Active Report Tab State
  const [activeReportTab, setActiveReportTab] = useState<ReportHubTab>('CASH_FLOW');

  // Trigger Ad Modal if Level 1 on first load of reports!
  useEffect(() => {
    if (canAccessReports && currentPlan.hasPopUpAds && onOpenAdModal) {
      onOpenAdModal();
    }
  }, []);

  // Add Expense Modal State
  const [isExpenseOpen, setIsExpenseOpen] = useState(false);
  const [expenseTitle, setExpenseTitle] = useState('');
  const [expenseCategory, setExpenseCategory] = useState<ExpenseCategory>('UTILITIES');
  const [expenseAmount, setExpenseAmount] = useState('');
  const [expenseMethod, setExpenseMethod] = useState<ExpensePaymentMethod>('CASH');
  const [paidTo, setPaidTo] = useState('');
  const [activeLedgerTab, setActiveLedgerTab] = useState<'OUTFLOWS' | 'CUSTOMER_ADVANCES'>('OUTFLOWS');

  // Cash Flow Calculations
  const metrics = useMemo(() => {
    const totalSales = transactions.reduce((acc, t) => acc + t.total, 0);

    let cashSales = 0;
    let cardSales = 0;
    let mobileSales = 0;
    let storeCreditSales = 0;
    let bankSales = 0;
    let checkSales = 0;

    transactions.forEach((t) => {
      if (t.paymentMethod === 'SPLIT' && t.splitDetails && t.splitDetails.length > 0) {
        t.splitDetails.forEach((s) => {
          const amt = Number(s.amount) || 0;
          if (s.method === 'CASH') cashSales += amt;
          else if (s.method === 'CARD') cardSales += amt;
          else if (s.method === 'MOBILE_PAY') mobileSales += amt;
          else if (s.method === 'STORE_CREDIT') storeCreditSales += amt;
          else if (s.method === 'BANK_TRANSFER') bankSales += amt;
          else if (s.method === 'CHECK') checkSales += amt;
        });
      } else {
        const amt = t.total;
        if (t.paymentMethod === 'CASH') cashSales += amt;
        else if (t.paymentMethod === 'CARD') cardSales += amt;
        else if (t.paymentMethod === 'MOBILE_PAY') mobileSales += amt;
        else if (t.paymentMethod === 'STORE_CREDIT') storeCreditSales += amt;
        else if (t.paymentMethod === 'BANK_TRANSFER') bankSales += amt;
        else if (t.paymentMethod === 'CHECK') checkSales += amt;
      }
    });

    // Customer Advance Cash Inflows (real cash intake into store)
    const customerAdvanceCashInflows = customerDeposits
      .filter((d) => d.affectCashFlow)
      .reduce((acc, d) => acc + d.amount, 0);

    const totalCashInflows = +(
      cashSales +
      cardSales +
      mobileSales +
      bankSales +
      checkSales +
      customerAdvanceCashInflows
    ).toFixed(2);

    const totalExpenses = expenses.reduce((acc, e) => acc + e.amount, 0);
    const supplierDisbursements = expenses
      .filter((e) => e.category === 'SUPPLIER_INVENTORY_PAYMENT')
      .reduce((acc, e) => acc + e.amount, 0);
    const operationalExpenses = totalExpenses - supplierDisbursements;

    const netCashflow = +(totalCashInflows - totalExpenses).toFixed(2);
    const totalCatalogValuation = products.reduce((acc, p) => acc + p.stock * p.costPrice, 0);
    const totalAdvanceHeld = customers.reduce((acc, c) => acc + (c.advanceBalance > 0 ? c.advanceBalance : 0), 0);

    return {
      totalSales,
      cashSales,
      cardSales,
      mobileSales,
      storeCreditSales,
      bankSales,
      checkSales,
      customerAdvanceCashInflows,
      totalCashInflows,
      totalExpenses,
      supplierDisbursements,
      operationalExpenses,
      netCashflow,
      totalCatalogValuation,
      totalAdvanceHeld,
    };
  }, [transactions, expenses, products, customerDeposits, customers]);

  const handleOpenAddExpenseWithCategory = (cat?: ExpenseCategory) => {
    if (cat) {
      setExpenseCategory(cat);
    }
    setIsExpenseOpen(true);
  };

  const handleCreateExpense = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseFloat(expenseAmount) || 0;
    if (amount <= 0 || !expenseTitle.trim()) return;

    addExpense({
      title: expenseTitle.trim(),
      category: expenseCategory,
      amount,
      date: new Date().toISOString(),
      paymentMethod: expenseMethod,
      paidTo: paidTo.trim() || 'Store Vendor',
    });

    playSuccessChime();
    setIsExpenseOpen(false);
    setExpenseTitle('');
    setExpenseAmount('');
    setPaidTo('');
  };

  if (!canAccessReports) {
    return (
      <AccessDeniedCard
        screenName="Reports & Cash Flow"
        requiredPermissionLabel="Access Reports"
        onOpenPinSwitch={onOpenPinSwitch || (() => {})}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-emerald-400" />
            <span>Reports, Cash Flow &amp; Financial Statements</span>
          </h2>
          <p className="text-xs text-neutral-400">
            Real-time balance reconciling register sales inflows with supplier stock intake (GRV), operating overheads, trading margins, and the balance sheet.
          </p>
        </div>

        <button
          onClick={() => handleOpenAddExpenseWithCategory()}
          className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition-all shadow-xs flex items-center space-x-1.5 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Record Expense</span>
        </button>
      </div>

      {/* Sub-Navigation Switcher Strip for Reports */}
      <div className="bg-neutral-950 p-1.5 rounded-2xl border border-neutral-800 flex flex-wrap gap-1.5 shadow-sm">
        <button
          onClick={() => setActiveReportTab('CASH_FLOW')}
          className={`flex items-center space-x-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeReportTab === 'CASH_FLOW'
              ? 'bg-neutral-800 text-emerald-400 shadow-xs'
              : 'text-neutral-400 hover:text-white hover:bg-neutral-900'
          }`}
        >
          <Wallet className="w-4 h-4" />
          <span>Cash Flow Statement</span>
        </button>

        <button
          onClick={() => setActiveReportTab('PROFIT_LOSS')}
          className={`flex items-center space-x-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeReportTab === 'PROFIT_LOSS'
              ? 'bg-neutral-800 text-emerald-400 shadow-xs'
              : 'text-neutral-400 hover:text-white hover:bg-neutral-900'
          }`}
        >
          <TrendingUp className="w-4 h-4" />
          <span>Trading Profit &amp; Loss</span>
        </button>

        <button
          onClick={() => setActiveReportTab('BALANCE_SHEET')}
          className={`flex items-center space-x-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeReportTab === 'BALANCE_SHEET'
              ? 'bg-neutral-800 text-emerald-400 shadow-xs'
              : 'text-neutral-400 hover:text-white hover:bg-neutral-900'
          }`}
        >
          <Scale className="w-4 h-4" />
          <span>Balance Sheet</span>
        </button>

        <button
          onClick={() => setActiveReportTab('EXPENSES_BY_GROUP')}
          className={`flex items-center space-x-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeReportTab === 'EXPENSES_BY_GROUP'
              ? 'bg-neutral-800 text-emerald-400 shadow-xs'
              : 'text-neutral-400 hover:text-white hover:bg-neutral-900'
          }`}
        >
          <PieChart className="w-4 h-4" />
          <span>Expenses Valuation by Group</span>
        </button>
      </div>

      {/* Level 1 Pop-up Ad Alert Banner */}
      {currentPlan.hasPopUpAds && (
        <div className="bg-amber-950/40 border border-amber-800/80 rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-amber-200">
          <div className="flex items-center space-x-2">
            <Zap className="w-4 h-4 text-amber-400 shrink-0" />
            <span>
              <strong>Level 1 Free Plan:</strong> Reports are ad-supported. Upgrade to{' '}
              <strong>Level 2 ($5.00/mo)</strong> to permanently remove all pop-up ads and unlock Stocktake audits.
            </span>
          </div>
          <button
            onClick={onOpenUpgradeModal}
            className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-lg text-xs cursor-pointer shrink-0 transition-colors shadow-xs"
          >
            Upgrade to Level 2 ($5/mo)
          </button>
        </div>
      )}

      {/* TAB CONTENT 1: CASH FLOW STATEMENT */}
      {activeReportTab === 'CASH_FLOW' && (
        <div className="space-y-6">
          {/* Financial KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 shadow-sm space-y-2">
              <span className="text-[11px] font-bold text-neutral-400 uppercase tracking-wider block">
                Total Cash Inflow
              </span>
              <div className="flex items-baseline space-x-1">
                <span className="text-2xl font-black text-emerald-400 font-mono">
                  +${metrics.totalCashInflows.toFixed(2)}
                </span>
              </div>
              <p className="text-[10px] text-neutral-400">
                Cash: ${metrics.cashSales.toFixed(2)} &bull; Mobile: ${metrics.mobileSales.toFixed(2)} &bull; Card: ${metrics.cardSales.toFixed(2)} &bull; Advances: +${metrics.customerAdvanceCashInflows.toFixed(2)}
              </p>
            </div>

            <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 shadow-sm space-y-2">
              <span className="text-[11px] font-bold text-neutral-400 uppercase tracking-wider block">
                Supplier GRV Disbursements
              </span>
              <div className="flex items-baseline space-x-1">
                <span className="text-2xl font-black text-rose-400 font-mono">
                  -${metrics.supplierDisbursements.toFixed(2)}
                </span>
              </div>
              <p className="text-[10px] text-neutral-500">
                Recorded cash outflows from Goods Received Vouchers
              </p>
            </div>

            <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 shadow-sm space-y-2">
              <span className="text-[11px] font-bold text-neutral-400 uppercase tracking-wider block">
                Operating Expenses
              </span>
              <div className="flex items-baseline space-x-1">
                <span className="text-2xl font-black text-neutral-200 font-mono">
                  -${metrics.operationalExpenses.toFixed(2)}
                </span>
              </div>
              <p className="text-[10px] text-neutral-500">
                Rent, utilities, packaging, and logistics
              </p>
            </div>

            <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 shadow-sm space-y-2">
              <span className="text-[11px] font-bold text-neutral-400 uppercase tracking-wider block">
                Net Cashflow Balance
              </span>
              <div className="flex items-baseline space-x-1">
                <span
                  className={`text-2xl font-black font-mono ${
                    metrics.netCashflow >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  ${metrics.netCashflow.toFixed(2)}
                </span>
              </div>
              <p className="text-[10px] text-neutral-500">
                Active customer advances held: ${metrics.totalAdvanceHeld.toFixed(2)} &bull; Catalog:{' '}
                {canSeeCostProfit ? `$${metrics.totalCatalogValuation.toFixed(2)}` : 'Restricted'}
              </p>
            </div>
          </div>

          {/* Sales Revenue Breakdown by Payment Tender */}
          <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <Wallet className="w-4 h-4 text-emerald-400" />
                <h3 className="text-xs font-bold text-white uppercase tracking-wider">
                  Sales Revenue by Payment Tender
                </h3>
              </div>
              <span className="text-xs font-mono font-bold text-emerald-400">
                Total Sales: ${metrics.totalSales.toFixed(2)}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-xs">
              <div className="bg-neutral-850 p-2.5 rounded-xl border border-neutral-800">
                <div className="flex items-center space-x-1.5 text-neutral-400 mb-1">
                  <DollarSign className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="text-[11px] font-semibold">Cash</span>
                </div>
                <div className="text-sm font-bold text-white font-mono">
                  ${metrics.cashSales.toFixed(2)}
                </div>
              </div>

              <div className="bg-neutral-850 p-2.5 rounded-xl border border-neutral-800">
                <div className="flex items-center space-x-1.5 text-neutral-400 mb-1">
                  <Smartphone className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="text-[11px] font-semibold">Mobile Money</span>
                </div>
                <div className="text-sm font-bold text-white font-mono">
                  ${metrics.mobileSales.toFixed(2)}
                </div>
              </div>

              <div className="bg-neutral-850 p-2.5 rounded-xl border border-neutral-800">
                <div className="flex items-center space-x-1.5 text-neutral-400 mb-1">
                  <CreditCard className="w-3.5 h-3.5 text-blue-400" />
                  <span className="text-[11px] font-semibold">Card</span>
                </div>
                <div className="text-sm font-bold text-white font-mono">
                  ${metrics.cardSales.toFixed(2)}
                </div>
              </div>

              <div className="bg-neutral-850 p-2.5 rounded-xl border border-neutral-800">
                <div className="flex items-center space-x-1.5 text-neutral-400 mb-1">
                  <Users className="w-3.5 h-3.5 text-amber-400" />
                  <span className="text-[11px] font-semibold">Customer Credit</span>
                </div>
                <div className="text-sm font-bold text-amber-300 font-mono">
                  ${metrics.storeCreditSales.toFixed(2)}
                </div>
              </div>

              <div className="bg-neutral-850 p-2.5 rounded-xl border border-neutral-800">
                <div className="flex items-center space-x-1.5 text-neutral-400 mb-1">
                  <Building className="w-3.5 h-3.5 text-purple-400" />
                  <span className="text-[11px] font-semibold">Bank Wire / EFT</span>
                </div>
                <div className="text-sm font-bold text-white font-mono">
                  ${metrics.bankSales.toFixed(2)}
                </div>
              </div>

              <div className="bg-neutral-850 p-2.5 rounded-xl border border-neutral-800">
                <div className="flex items-center space-x-1.5 text-neutral-400 mb-1">
                  <FileCheck2 className="w-3.5 h-3.5 text-teal-400" />
                  <span className="text-[11px] font-semibold">Check / Voucher</span>
                </div>
                <div className="text-sm font-bold text-white font-mono">
                  ${metrics.checkSales.toFixed(2)}
                </div>
              </div>
            </div>
          </div>

          {/* Cashflow Ledger (Expenses, Disbursements & Customer Advance Inflows) */}
          <div className="bg-neutral-900 border border-neutral-800 rounded-2xl overflow-hidden shadow-sm">
            <div className="p-4 border-b border-neutral-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div className="flex items-center space-x-2">
                <button
                  onClick={() => setActiveLedgerTab('OUTFLOWS')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    activeLedgerTab === 'OUTFLOWS'
                      ? 'bg-neutral-800 text-white shadow-xs'
                      : 'text-neutral-400 hover:text-white hover:bg-neutral-850'
                  }`}
                >
                  Cash Outflow Ledger ({expenses.length})
                </button>
                <button
                  onClick={() => setActiveLedgerTab('CUSTOMER_ADVANCES')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    activeLedgerTab === 'CUSTOMER_ADVANCES'
                      ? 'bg-neutral-800 text-emerald-400 shadow-xs'
                      : 'text-neutral-400 hover:text-white hover:bg-neutral-850'
                  }`}
                >
                  Customer Advance Inflows ({customerDeposits.length})
                </button>
              </div>
            </div>

            {activeLedgerTab === 'OUTFLOWS' ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-neutral-300">
                  <thead className="bg-neutral-950 text-neutral-400 uppercase text-[10px] border-b border-neutral-800">
                    <tr>
                      <th className="px-4 py-3">Expense #</th>
                      <th className="px-4 py-3">Title &amp; Notes</th>
                      <th className="px-4 py-3">Category</th>
                      <th className="px-4 py-3">Payment Method</th>
                      <th className="px-4 py-3">Paid To</th>
                      <th className="px-4 py-3">Amount</th>
                      <th className="px-4 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-800/80 font-mono">
                    {expenses.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="text-center py-10 text-neutral-500 font-sans">
                          No cash outflow expenses recorded.
                        </td>
                      </tr>
                    ) : (
                      expenses.map((exp) => (
                        <tr key={exp.id} className="hover:bg-neutral-850/60 transition-colors">
                          <td className="px-4 py-3 text-neutral-400">{exp.expenseNumber}</td>
                          <td className="px-4 py-3 font-sans text-white">
                            <div className="font-semibold">{exp.title}</div>
                            {exp.notes && <div className="text-[10px] text-neutral-400">{exp.notes}</div>}
                          </td>
                          <td className="px-4 py-3 font-sans">
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-neutral-800 text-neutral-300">
                              {exp.category}
                            </span>
                          </td>
                          <td className="px-4 py-3 font-sans text-neutral-300">{exp.paymentMethod}</td>
                          <td className="px-4 py-3 font-sans text-neutral-300">{exp.paidTo}</td>
                          <td className="px-4 py-3 font-bold text-rose-400">-${exp.amount.toFixed(2)}</td>
                          <td className="px-4 py-3 text-right font-sans">
                            <button
                              onClick={() => deleteExpense(exp.id)}
                              className="p-1 text-neutral-500 hover:text-rose-400 transition-colors cursor-pointer"
                              title="Delete expense entry"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-neutral-300">
                  <thead className="bg-neutral-950 text-neutral-400 uppercase text-[10px] border-b border-neutral-800">
                    <tr>
                      <th className="px-4 py-3">Voucher #</th>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3">Customer Account</th>
                      <th className="px-4 py-3">Payment Method</th>
                      <th className="px-4 py-3">Cash Inflow</th>
                      <th className="px-4 py-3">Advance Balance</th>
                      <th className="px-4 py-3">Received By</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-800/80 font-mono">
                    {customerDeposits.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="text-center py-10 text-neutral-500 font-sans">
                          No customer advance cash deposits on record.
                        </td>
                      </tr>
                    ) : (
                      customerDeposits.map((dep) => (
                        <tr key={dep.id} className="hover:bg-neutral-850/60 transition-colors">
                          <td className="px-4 py-3 font-bold text-emerald-400">{dep.depositNumber}</td>
                          <td className="px-4 py-3 text-neutral-400">
                            {new Date(dep.date).toLocaleDateString()}
                          </td>
                          <td className="px-4 py-3 font-sans text-white font-semibold">{dep.customerName}</td>
                          <td className="px-4 py-3 font-sans">
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-neutral-800 text-neutral-300">
                              {dep.paymentMethod}
                            </span>
                          </td>
                          <td className="px-4 py-3 font-bold text-emerald-400">+${dep.amount.toFixed(2)}</td>
                          <td className="px-4 py-3 text-neutral-200">
                            ${dep.previousBalance.toFixed(2)} &rarr; <strong className="text-emerald-300">${dep.newBalance.toFixed(2)}</strong>
                          </td>
                          <td className="px-4 py-3 font-sans text-neutral-400">{dep.receivedBy}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB CONTENT 2: TRADING PROFIT & LOSS ACCOUNT */}
      {activeReportTab === 'PROFIT_LOSS' && (
        <TradingProfitLossView onOpenPinSwitch={onOpenPinSwitch} />
      )}

      {/* TAB CONTENT 3: BALANCE SHEET */}
      {activeReportTab === 'BALANCE_SHEET' && (
        <BalanceSheetView onOpenPinSwitch={onOpenPinSwitch} />
      )}

      {/* TAB CONTENT 4: EXPENSES VALUATION BY GROUP */}
      {activeReportTab === 'EXPENSES_BY_GROUP' && (
        <ExpensesValuationView onOpenRecordModal={handleOpenAddExpenseWithCategory} />
      )}

      {/* RECORD EXPENSE MODAL */}
      {isExpenseOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-neutral-950/80 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-neutral-900 border border-neutral-700/80 rounded-2xl shadow-2xl max-w-md w-full text-neutral-100 overflow-hidden">
            <div className="bg-neutral-950 px-6 py-4 border-b border-neutral-800 flex items-center justify-between">
              <h4 className="text-sm font-bold text-white">Record Cash Outflow Expense</h4>
              <button
                onClick={() => setIsExpenseOpen(false)}
                className="text-neutral-400 hover:text-white p-1 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateExpense} className="p-6 space-y-4 text-xs font-sans">
              <div>
                <label className="text-neutral-300 font-semibold block mb-1">Expense Title</label>
                <input
                  type="text"
                  required
                  value={expenseTitle}
                  onChange={(e) => setExpenseTitle(e.target.value)}
                  placeholder="e.g. Electricity Bill, Packaging Bags..."
                  className="w-full bg-neutral-850 border border-neutral-700 rounded-xl px-3 py-2 text-white focus:ring-1 focus:ring-emerald-500 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="text-neutral-300 font-semibold block mb-1">Expense Group / Category</label>
                <select
                  value={expenseCategory}
                  onChange={(e) => setExpenseCategory(e.target.value as ExpenseCategory)}
                  className="w-full bg-neutral-850 border border-neutral-700 rounded-xl px-3 py-2 text-white focus:ring-1 focus:ring-emerald-500 focus:outline-hidden"
                >
                  <option value="UTILITIES">Utilities (Power, Water, Internet)</option>
                  <option value="RENT_LEASE">Rent &amp; Facility Lease</option>
                  <option value="PAYROLL_WAGES">Payroll &amp; Staff Wages</option>
                  <option value="PACKAGING_SUPPLIES">Packaging &amp; Bags</option>
                  <option value="STORE_SUPPLIES">Store Supplies &amp; Sundries</option>
                  <option value="MAINTENANCE_REPAIRS">Maintenance &amp; Repairs</option>
                  <option value="MARKETING_ADS">Marketing &amp; Advertising</option>
                  <option value="SOFTWARE_SUBSCRIPTIONS">Software &amp; Cloud Subscriptions</option>
                  <option value="LOGISTICS_FREIGHT">Logistics &amp; Freight</option>
                  <option value="DAMAGED_GOODS_WRITE_OFF">Damaged Goods &amp; Shrinkage Write-off</option>
                  <option value="SUPPLIER_INVENTORY_PAYMENT">Supplier Inventory Payment (GRV)</option>
                  <option value="TAXES_LICENSES">Taxes &amp; Municipal Licenses</option>
                  <option value="MISCELLANEOUS">Miscellaneous Overheads</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-neutral-300 font-semibold block mb-1">Amount ($)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={expenseAmount}
                    onChange={(e) => setExpenseAmount(e.target.value)}
                    placeholder="150.00"
                    className="w-full bg-neutral-850 border border-neutral-700 rounded-xl px-3 py-2 text-white font-mono focus:ring-1 focus:ring-emerald-500 focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="text-neutral-300 font-semibold block mb-1">Payment Method</label>
                  <select
                    value={expenseMethod}
                    onChange={(e) => setExpenseMethod(e.target.value as ExpensePaymentMethod)}
                    className="w-full bg-neutral-850 border border-neutral-700 rounded-xl px-3 py-2 text-white"
                  >
                    <option value="CASH">Cash Drawer</option>
                    <option value="BANK_TRANSFER">Bank Wire / EFT</option>
                    <option value="CARD">Card</option>
                    <option value="CHECK">Check</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="text-neutral-300 font-semibold block mb-1">Paid To (Vendor/Entity)</label>
                <input
                  type="text"
                  value={paidTo}
                  onChange={(e) => setPaidTo(e.target.value)}
                  placeholder="e.g. City Power Corp, Landlord, Packaging Ltd"
                  className="w-full bg-neutral-850 border border-neutral-700 rounded-xl px-3 py-2 text-white"
                />
              </div>

              <div className="pt-2 flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setIsExpenseOpen(false)}
                  className="px-4 py-2 bg-neutral-800 hover:bg-neutral-700 text-neutral-300 rounded-xl text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer shadow-xs"
                >
                  Save Outflow
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
