import React, { useState, useMemo } from 'react';
import { useLending } from '../../context/LendingContext';
import { CashflowTransaction, CashflowType, CashflowCategory } from '../../types';
import { formatCurrency } from '../../utils/loanCalculations';
import {
  Wallet,
  ArrowUpRight,
  ArrowDownRight,
  DollarSign,
  Calendar,
  Filter,
  Search,
  Plus,
  TrendingUp,
  CreditCard,
  Building,
} from 'lucide-react';

export const CashflowTreasuryView: React.FC = () => {
  const {
    cashflows,
    loans,
    treasuryAvailableCash,
    profitMetrics,
    addCashflowEntry,
    simulatedDate,
  } = useLending();

  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [showAddTxModal, setShowAddTxModal] = useState(false);

  // New Transaction Form
  const [txType, setTxType] = useState<CashflowType>('outflow');
  const [txCategory, setTxCategory] = useState<CashflowCategory>('operational_expense');
  const [txAmount, setTxAmount] = useState<number>(2500);
  const [txDesc, setTxDesc] = useState('');
  const [txRef, setTxRef] = useState(`TX-${Date.now().toString().slice(-6)}`);

  // Breakdown of Totals
  const { totalInflows, totalOutflows, netCashflow } = useMemo(() => {
    let inTotal = 0;
    let outTotal = 0;
    cashflows.forEach((c) => {
      if (c.type === 'inflow') inTotal += c.amount;
      else outTotal += c.amount;
    });
    return {
      totalInflows: Math.round(inTotal * 100) / 100,
      totalOutflows: Math.round(outTotal * 100) / 100,
      netCashflow: Math.round((inTotal - outTotal) * 100) / 100,
    };
  }, [cashflows]);

  // Projected Inflows from upcoming loan schedules across next 6 months
  const upcomingProjections = useMemo(() => {
    const monthlyBuckets: { [month: string]: { principal: number; interest: number; total: number } } = {};
    const refDate = new Date(simulatedDate);

    loans.forEach((loan) => {
      if (loan.status !== 'active') return;
      loan.schedule.forEach((item) => {
        if (item.status !== 'paid') {
          const due = new Date(item.dueDate);
          const monthKey = due.toISOString().slice(0, 7); // YYYY-MM
          if (!monthlyBuckets[monthKey]) {
            monthlyBuckets[monthKey] = { principal: 0, interest: 0, total: 0 };
          }
          monthlyBuckets[monthKey].principal += item.principalDue;
          monthlyBuckets[monthKey].interest += item.interestDue;
          monthlyBuckets[monthKey].total += item.totalDue;
        }
      });
    });

    return Object.entries(monthlyBuckets)
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(0, 6)
      .map(([month, data]) => ({
        month,
        principal: Math.round(data.principal),
        interest: Math.round(data.interest),
        total: Math.round(data.total),
      }));
  }, [loans, simulatedDate]);

  // Filtered transactions
  const filteredCashflows = useMemo(() => {
    return cashflows.filter((item) => {
      const matchesType = typeFilter === 'all' ? true : item.type === typeFilter;
      const matchesSearch =
        item.description.toLowerCase().includes(searchTerm.toLowerCase()) ||
        item.reference.toLowerCase().includes(searchTerm.toLowerCase()) ||
        item.category.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (item.borrowerName && item.borrowerName.toLowerCase().includes(searchTerm.toLowerCase()));

      return matchesType && matchesSearch;
    });
  }, [cashflows, typeFilter, searchTerm]);

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (txAmount <= 0 || !txDesc) return;

    addCashflowEntry({
      date: simulatedDate,
      type: txType,
      category: txCategory,
      amount: Number(txAmount),
      description: txDesc,
      reference: txRef,
    });

    setShowAddTxModal(false);
    setTxDesc('');
    setTxRef(`TX-${Date.now().toString().slice(-6)}`);
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">Treasury Cashflow &amp; Liquidity</h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Monitor real-time cash inflows, disbursements, operating expenses, and future amortized collections.
          </p>
        </div>
        <button
          onClick={() => setShowAddTxModal(true)}
          className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white px-3.5 py-1.5 rounded-lg text-xs font-medium shadow-sm transition active:scale-[0.98] self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Record Treasury Transaction</span>
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Treasury Available Cash */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400 uppercase tracking-wider">Treasury Liquidity</span>
            <Wallet className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-bold text-white font-mono mt-2">
            {formatCurrency(treasuryAvailableCash)}
          </div>
          <span className="text-xs text-slate-500 block mt-1">Available to fund new credit</span>
        </div>

        {/* Total Inflows */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400 uppercase tracking-wider">Total Cash Inflows</span>
            <ArrowDownRight className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-bold text-emerald-400 font-mono mt-2">
            +{formatCurrency(totalInflows)}
          </div>
          <span className="text-xs text-slate-500 block mt-1">
            Interest + Principal + Fees + Equity
          </span>
        </div>

        {/* Total Outflows */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400 uppercase tracking-wider">Total Cash Outflows</span>
            <ArrowUpRight className="w-4 h-4 text-rose-400" />
          </div>
          <div className="text-2xl font-bold text-slate-200 font-mono mt-2">
            -{formatCurrency(totalOutflows)}
          </div>
          <span className="text-xs text-slate-500 block mt-1">
            Disbursements + Capital Costs + Opex
          </span>
        </div>

        {/* Net Cashflow */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400 uppercase tracking-wider">Net Cash Position</span>
            <TrendingUp className="w-4 h-4 text-cyan-400" />
          </div>
          <div className="text-2xl font-bold text-cyan-400 font-mono mt-2">
            {formatCurrency(netCashflow)}
          </div>
          <span className="text-xs text-slate-500 block mt-1">
            Lifetime Net Cash Generated
          </span>
        </div>
      </div>

      {/* 6-Month Projected Inflow Runway */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-200">
              6-Month Cash Inflow Runway Forecast
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Scheduled contract principal and interest repayments expected from active borrowers.
            </p>
          </div>
          <div className="text-xs text-emerald-400 font-semibold font-mono">
            {upcomingProjections.reduce((sum, p) => sum + p.total, 0) > 0 &&
              `Total: ${formatCurrency(upcomingProjections.reduce((sum, p) => sum + p.total, 0))}`}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {upcomingProjections.map((item) => (
            <div
              key={item.month}
              className="bg-slate-950 border border-slate-800 rounded-lg p-3 text-xs space-y-1 font-mono"
            >
              <span className="text-[11px] text-slate-400 font-sans block font-semibold">
                {item.month}
              </span>
              <div className="text-sm font-bold text-white pt-1">
                {formatCurrency(item.total)}
              </div>
              <div className="text-[10px] text-emerald-400">
                Int: {formatCurrency(item.interest)}
              </div>
              <div className="text-[10px] text-slate-400">
                Prin: {formatCurrency(item.principal)}
              </div>
            </div>
          ))}

          {upcomingProjections.length === 0 && (
            <div className="col-span-6 text-center py-4 text-slate-500 text-xs font-sans">
              No active upcoming repayment schedules in this period.
            </div>
          )}
        </div>
      </div>

      {/* Transaction Filter and Search */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-1.5 w-full sm:w-auto">
          {['all', 'inflow', 'outflow'].map((f) => (
            <button
              key={f}
              onClick={() => setTypeFilter(f)}
              className={`px-3 py-1.5 rounded-lg font-medium transition ${
                typeFilter === f
                  ? 'bg-slate-800 text-white border border-slate-700'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {f === 'all' ? 'All Cashflows' : f === 'inflow' ? 'Cash Inflows (+)' : 'Cash Outflows (-)'}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search description, reference, borrower..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-9 pr-3 py-1.5 text-slate-200 placeholder-slate-600 focus:outline-none focus:border-emerald-500"
          />
        </div>
      </div>

      {/* Main Cashflow Ledger Table */}
      <div className="border border-slate-800 rounded-xl overflow-hidden bg-slate-950">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-900/90 text-slate-400 border-b border-slate-800 font-medium">
              <tr>
                <th className="py-2.5 px-4">Date</th>
                <th className="py-2.5 px-4">Category</th>
                <th className="py-2.5 px-4">Description / Entity</th>
                <th className="py-2.5 px-4">Reference</th>
                <th className="py-2.5 px-4 text-right">Amount ($)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 font-mono">
              {filteredCashflows.map((tx) => {
                const isInflow = tx.type === 'inflow';
                return (
                  <tr key={tx.id} className="hover:bg-slate-900/40 transition">
                    <td className="py-3 px-4 text-slate-300 font-sans">{tx.date}</td>
                    <td className="py-3 px-4 font-sans">
                      <span className="font-semibold text-slate-200 block uppercase text-[11px]">
                        {tx.category.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-sans">
                      <div className="text-slate-100 font-medium">{tx.description}</div>
                      {tx.borrowerName && (
                        <div className="text-[11px] text-slate-500 font-mono">
                          Borrower: {tx.borrowerName} ({tx.loanId})
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-slate-400">{tx.reference}</td>
                    <td className="py-3 px-4 text-right">
                      <span
                        className={`font-bold font-mono text-sm ${
                          isInflow ? 'text-emerald-400' : 'text-slate-300'
                        }`}
                      >
                        {isInflow ? '+' : '-'}
                        {formatCurrency(tx.amount)}
                      </span>
                    </td>
                  </tr>
                );
              })}

              {filteredCashflows.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-500 font-sans">
                    No transactions matching search filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Record Manual Transaction Modal */}
      {showAddTxModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-xl max-w-md w-full p-6 text-slate-100 space-y-4">
            <h3 className="text-base font-bold text-white">Record Treasury Cashflow Transaction</h3>
            <form onSubmit={handleAddSubmit} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-slate-400 mb-1">Direction</label>
                  <select
                    value={txType}
                    onChange={(e) => setTxType(e.target.value as CashflowType)}
                    className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-slate-200"
                  >
                    <option value="inflow">Cash Inflow (+)</option>
                    <option value="outflow">Cash Outflow (-)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Category</label>
                  <select
                    value={txCategory}
                    onChange={(e) => setTxCategory(e.target.value as CashflowCategory)}
                    className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-slate-200"
                  >
                    <option value="capital_injection">Equity Capital Injection</option>
                    <option value="operational_expense">Operational Expense</option>
                    <option value="cost_of_funds">Cost of Funds / Capital Provider</option>
                    <option value="collateral_recovery">Collateral Liquidation Proceeds</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-slate-400 mb-1">Amount ($)</label>
                <input
                  type="number"
                  step="0.01"
                  value={txAmount}
                  onChange={(e) => setTxAmount(Number(e.target.value))}
                  className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-slate-200 font-mono font-semibold"
                  required
                />
              </div>

              <div>
                <label className="block text-slate-400 mb-1">Description</label>
                <input
                  type="text"
                  placeholder="e.g. Legal lien filing fees or Treasury deposit"
                  value={txDesc}
                  onChange={(e) => setTxDesc(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-slate-200"
                  required
                />
              </div>

              <div>
                <label className="block text-slate-400 mb-1">Reference Code</label>
                <input
                  type="text"
                  value={txRef}
                  onChange={(e) => setTxRef(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-slate-200 font-mono"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="submit"
                  className="flex-1 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded font-medium text-xs transition"
                >
                  Log Transaction
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddTxModal(false)}
                  className="px-3 py-2 text-slate-400 hover:text-white text-xs"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
