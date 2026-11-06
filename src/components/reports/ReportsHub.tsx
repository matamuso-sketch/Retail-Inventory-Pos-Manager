import React, { useState, useEffect, useMemo } from 'react';
import { useRetail } from '../../context/RetailContext';
import { Expense, ExpenseCategory, ExpensePaymentMethod, SUBSCRIPTION_PLANS } from '../../types';
import {
  BarChart3,
  TrendingUp,
  TrendingDown,
  DollarSign,
  Plus,
  Calendar,
  Wallet,
  Building,
  CreditCard,
  FileCheck2,
  Trash2,
  CheckCircle2,
  X,
  Zap,
} from 'lucide-react';
import { playSuccessChime } from '../../utils/audio';

interface ReportsHubProps {
  onOpenAdModal?: () => void;
  onOpenUpgradeModal: () => void;
}

export const ReportsHub: React.FC<ReportsHubProps> = ({
  onOpenAdModal,
  onOpenUpgradeModal,
}) => {
  const {
    transactions,
    expenses,
    grns,
    products,
    addExpense,
    deleteExpense,
    subscriptionLevel,
  } = useRetail();

  const currentPlan = SUBSCRIPTION_PLANS[subscriptionLevel];

  // Trigger Ad Modal if Level 1 on first load of reports!
  useEffect(() => {
    if (currentPlan.hasPopUpAds && onOpenAdModal) {
      onOpenAdModal();
    }
  }, []);

  // Add Expense Modal
  const [isExpenseOpen, setIsExpenseOpen] = useState(false);
  const [expenseTitle, setExpenseTitle] = useState('');
  const [expenseCategory, setExpenseCategory] = useState<ExpenseCategory>('UTILITIES');
  const [expenseAmount, setExpenseAmount] = useState('');
  const [expenseMethod, setExpenseMethod] = useState<ExpensePaymentMethod>('CASH');
  const [paidTo, setPaidTo] = useState('');

  // Cash Flow Calculations
  const metrics = useMemo(() => {
    const totalSales = transactions.reduce((acc, t) => acc + t.total, 0);
    const cashSales = transactions
      .filter((t) => t.paymentMethod === 'CASH')
      .reduce((acc, t) => acc + t.total, 0);
    const cardSales = totalSales - cashSales;

    const totalExpenses = expenses.reduce((acc, e) => acc + e.amount, 0);
    const supplierDisbursements = expenses
      .filter((e) => e.category === 'SUPPLIER_INVENTORY_PAYMENT')
      .reduce((acc, e) => acc + e.amount, 0);
    const operationalExpenses = totalExpenses - supplierDisbursements;

    const netCashflow = +(totalSales - totalExpenses).toFixed(2);
    const totalCatalogValuation = products.reduce((acc, p) => acc + p.stock * p.costPrice, 0);

    return {
      totalSales,
      cashSales,
      cardSales,
      totalExpenses,
      supplierDisbursements,
      operationalExpenses,
      netCashflow,
      totalCatalogValuation,
    };
  }, [transactions, expenses, products]);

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

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-emerald-400" />
            <span>Store Financial Performance &amp; Cash Flow</span>
          </h2>
          <p className="text-xs text-neutral-400">
            Real-time balance reconciling register sales inflows with supplier stock intake (GRV) and operating outflows.
          </p>
        </div>

        <button
          onClick={() => setIsExpenseOpen(true)}
          className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition-all shadow-xs flex items-center space-x-1.5 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Record Expense</span>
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

      {/* Financial KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 shadow-sm space-y-2">
          <span className="text-[11px] font-bold text-neutral-400 uppercase tracking-wider block">
            Total Sales Inflow
          </span>
          <div className="flex items-baseline space-x-1">
            <span className="text-2xl font-black text-emerald-400 font-mono">
              ${metrics.totalSales.toFixed(2)}
            </span>
          </div>
          <p className="text-[10px] text-neutral-500">
            Cash: ${metrics.cashSales.toFixed(2)} &bull; Card: ${metrics.cardSales.toFixed(2)}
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
            Store inventory valuation: ${metrics.totalCatalogValuation.toFixed(2)}
          </p>
        </div>
      </div>

      {/* Cashflow Ledger (Expenses & Disbursements) */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl overflow-hidden shadow-sm">
        <div className="p-4 border-b border-neutral-800 flex items-center justify-between">
          <h3 className="text-xs font-bold text-white uppercase tracking-wider">
            Cash Outflow Ledger ({expenses.length} Records)
          </h3>
        </div>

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
      </div>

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
                    <option value="BANK_TRANSFER">Bank Wire</option>
                    <option value="CARD">Card</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="text-neutral-300 font-semibold block mb-1">Paid To (Vendor/Entity)</label>
                <input
                  type="text"
                  value={paidTo}
                  onChange={(e) => setPaidTo(e.target.value)}
                  placeholder="e.g. City Power Corp"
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
