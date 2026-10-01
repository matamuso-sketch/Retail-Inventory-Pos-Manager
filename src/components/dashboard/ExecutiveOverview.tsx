import React from 'react';
import { useLending } from '../../context/LendingContext';
import { formatCurrency } from '../../utils/loanCalculations';
import { LoanApplication } from '../../types';
import {
  TrendingUp,
  Wallet,
  ShieldCheck,
  AlertTriangle,
  ArrowUpRight,
  ArrowDownRight,
  DollarSign,
  ChevronRight,
  Sparkles,
  PieChart,
} from 'lucide-react';

interface ExecutiveOverviewProps {
  onOpenServicing: (loan: LoanApplication) => void;
  onOpenNewApplication: () => void;
  onNavigateTab: (tab: string) => void;
}

export const ExecutiveOverview: React.FC<ExecutiveOverviewProps> = ({
  onOpenServicing,
  onOpenNewApplication,
  onNavigateTab,
}) => {
  const {
    loans,
    cashflows,
    profitMetrics,
    treasuryAvailableCash,
    totalPledgedCollateral,
    portfolioWeightedLtv,
    simulatedDate,
  } = useLending();

  const activeLoans = loans.filter((l) => l.status === 'active');
  const overdueLoans = activeLoans.filter((l) => l.daysPastDue > 0 || l.currentPenaltyDue > 0);
  const pendingLoans = loans.filter((l) => l.status === 'pending_approval' || l.status === 'approved');

  // Recent cashflow transactions (last 5)
  const recentCashflows = cashflows.slice(0, 5);

  return (
    <div className="space-y-6">
      {/* Top Welcome & KPI Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">Executive Credit &amp; Cashflow Summary</h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Portfolio performance, collateral risk exposure, real-time interest accrued, and profit generation as of{' '}
            <span className="text-slate-200 font-mono font-medium">{simulatedDate}</span>.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => onNavigateTab('calculator')}
            className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-lg text-xs font-medium transition border border-slate-700"
          >
            Quick Quote Calculator
          </button>
          <button
            onClick={onOpenNewApplication}
            className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-medium shadow-sm transition"
          >
            + New Loan Application
          </button>
        </div>
      </div>

      {/* Main 4 Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Active Loan Portfolio */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 hover:border-slate-700 transition">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400 uppercase tracking-wider">Active Portfolio</span>
            <div className="w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-bold text-white font-mono">
              {formatCurrency(profitMetrics.activePrincipalOutstanding)}
            </div>
            <div className="text-xs text-slate-400 mt-1 flex items-center gap-2">
              <span className="text-emerald-400 font-medium">{activeLoans.length} Active Loans</span>
              <span>·</span>
              <span>Yield: {profitMetrics.portfolioYieldAnnualized}% APR</span>
            </div>
          </div>
        </div>

        {/* Card 2: Treasury Liquidity */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 hover:border-slate-700 transition">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400 uppercase tracking-wider">Treasury Liquidity</span>
            <div className="w-8 h-8 rounded-lg bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center text-cyan-400">
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-bold text-white font-mono">
              {formatCurrency(treasuryAvailableCash)}
            </div>
            <div className="text-xs text-slate-400 mt-1 flex items-center gap-2">
              <span className="text-slate-300">Ready to lend</span>
              <span>·</span>
              <button
                onClick={() => onNavigateTab('cashflow')}
                className="text-cyan-400 hover:underline"
              >
                Cashflow Ledger &rarr;
              </button>
            </div>
          </div>
        </div>

        {/* Card 3: Pledged Collateral */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 hover:border-slate-700 transition">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400 uppercase tracking-wider">Collateral Backing</span>
            <div className="w-8 h-8 rounded-lg bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400">
              <ShieldCheck className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-bold text-white font-mono">
              {formatCurrency(totalPledgedCollateral)}
            </div>
            <div className="text-xs text-slate-400 mt-1 flex items-center gap-2">
              <span className={`font-semibold ${portfolioWeightedLtv <= 65 ? 'text-emerald-400' : 'text-amber-400'}`}>
                {portfolioWeightedLtv}% LTV
              </span>
              <span>·</span>
              <span>High Asset Security</span>
            </div>
          </div>
        </div>

        {/* Card 4: Net Profit Generated */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 hover:border-slate-700 transition">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400 uppercase tracking-wider">Net Profit Realized</span>
            <div className="w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
              <DollarSign className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-bold text-emerald-400 font-mono">
              {formatCurrency(profitMetrics.netProfit)}
            </div>
            <div className="text-xs text-slate-400 mt-1 flex items-center gap-2">
              <span className="text-slate-300 font-medium">NIM: {profitMetrics.netInterestMargin}%</span>
              <span>·</span>
              <button
                onClick={() => onNavigateTab('profitability')}
                className="text-emerald-400 hover:underline"
              >
                P&amp;L Analysis &rarr;
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Overdue / Dues Attention Banner if any loans have overdue or current dues */}
      {overdueLoans.length > 0 && (
        <div className="bg-rose-950/20 border border-rose-900/40 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-semibold text-rose-200">
                Action Required: {overdueLoans.length} Loan{overdueLoans.length > 1 ? 's' : ''} with Overdue Installments
              </h3>
              <p className="text-xs text-rose-300/80 mt-0.5">
                Installment payments are past grace period. Late penalties accrued and interest calculated when due.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {overdueLoans.map((l) => (
              <button
                key={l.id}
                onClick={() => onOpenServicing(l)}
                className="px-3 py-1.5 bg-rose-900/60 hover:bg-rose-800 text-rose-100 rounded text-xs font-medium transition flex items-center gap-1.5"
              >
                <span>Service {l.borrower.fullName}</span>
                <span className="font-mono font-bold text-white">({formatCurrency(l.totalCurrentDue)})</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Main Grid: Active Loans Servicing Table + Cashflow Mini-Stream */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Active Loans & Dues Servicing (8 cols) */}
        <div className="lg:col-span-8 bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-200">
                Loan Portfolio Servicing &amp; Dues
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Current dues, accrued interest, collateral coverage, and 1-click repayment recording.
              </p>
            </div>
            <button
              onClick={() => onNavigateTab('loans')}
              className="text-xs text-emerald-400 hover:text-emerald-300 font-medium flex items-center gap-1"
            >
              <span>View All Applications</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Table */}
          <div className="border border-slate-800 rounded-lg overflow-hidden bg-slate-950">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-900/90 text-slate-400 border-b border-slate-800 font-medium">
                  <tr>
                    <th className="py-2.5 px-3">Borrower / Business</th>
                    <th className="py-2.5 px-3">Principal Balance</th>
                    <th className="py-2.5 px-3">Rate &amp; Terms</th>
                    <th className="py-2.5 px-3">Collateral &amp; LTV</th>
                    <th className="py-2.5 px-3">Due Status</th>
                    <th className="py-2.5 px-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 font-mono">
                  {loans.slice(0, 5).map((loan) => {
                    const isOverdue = loan.daysPastDue > 0;
                    return (
                      <tr key={loan.id} className="hover:bg-slate-900/40 transition">
                        <td className="py-3 px-3 font-sans">
                          <div className="font-semibold text-slate-200">{loan.borrower.fullName}</div>
                          <div className="text-[11px] text-slate-500 font-mono">
                            {loan.id} · {loan.borrower.businessName || 'Individual'}
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-semibold text-white">{formatCurrency(loan.remainingBalance)}</div>
                          <div className="text-[11px] text-slate-500">
                            of {formatCurrency(loan.approvedAmount)}
                          </div>
                        </td>
                        <td className="py-3 px-3 font-sans">
                          <div className="text-emerald-400 font-medium font-mono">{loan.interestRateAnnual}% APR</div>
                          <div className="text-[11px] text-slate-500">
                            {loan.tenureMonths}m · {loan.frequency}
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-1.5">
                            <span className={`font-semibold ${loan.ltvRatio <= 65 ? 'text-emerald-400' : 'text-amber-400'}`}>
                              {loan.ltvRatio}% LTV
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {formatCurrency(loan.totalCollateralMarketValue)}
                          </div>
                        </td>
                        <td className="py-3 px-3 font-sans">
                          {loan.status === 'active' ? (
                            isOverdue ? (
                              <div>
                                <span className="text-rose-400 font-semibold block">
                                  {formatCurrency(loan.totalCurrentDue)} Overdue
                                </span>
                                <span className="text-[11px] text-rose-500 font-mono">{loan.daysPastDue}d late</span>
                              </div>
                            ) : (
                              <div>
                                <span className="text-slate-300 block">{formatCurrency(loan.nextPaymentDueAmount)}</span>
                                <span className="text-[11px] text-slate-500 font-mono">Due {loan.nextPaymentDueDate}</span>
                              </div>
                            )
                          ) : (
                            <span className="text-slate-500 uppercase text-[11px]">
                              {loan.status.replace('_', ' ')}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-right">
                          <button
                            onClick={() => onOpenServicing(loan)}
                            className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white rounded text-xs font-medium font-sans transition"
                          >
                            Service Loan
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Right: Cashflow Stream & Profitability Drivers (4 cols) */}
        <div className="lg:col-span-4 space-y-6">
          {/* Cashflow Stream */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-200">
                  Recent Cash Flows
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">Disbursements &amp; Collections</p>
              </div>
              <button
                onClick={() => onNavigateTab('cashflow')}
                className="text-xs text-cyan-400 hover:underline"
              >
                All Ledger
              </button>
            </div>

            <div className="space-y-2.5">
              {recentCashflows.map((tx) => {
                const isInflow = tx.type === 'inflow';
                return (
                  <div
                    key={tx.id}
                    className="p-2.5 bg-slate-950 border border-slate-800/80 rounded-lg flex items-center justify-between text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <div
                        className={`w-6 h-6 rounded flex items-center justify-center shrink-0 ${
                          isInflow
                            ? 'bg-emerald-500/10 text-emerald-400'
                            : 'bg-rose-500/10 text-rose-400'
                        }`}
                      >
                        {isInflow ? (
                          <ArrowDownRight className="w-3.5 h-3.5" />
                        ) : (
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        )}
                      </div>
                      <div>
                        <div className="font-medium text-slate-200 truncate max-w-[160px]">
                          {tx.category.replace('_', ' ').toUpperCase()}
                        </div>
                        <div className="text-[10px] text-slate-500">{tx.date}</div>
                      </div>
                    </div>
                    <div className="text-right font-mono font-semibold">
                      <span className={isInflow ? 'text-emerald-400' : 'text-slate-300'}>
                        {isInflow ? '+' : '-'}
                        {formatCurrency(tx.amount)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Profit Breakdown Snapshot */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-200">
                Profitability Sources
              </h3>
              <PieChart className="w-4 h-4 text-emerald-400" />
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex justify-between py-1 border-b border-slate-800">
                <span className="text-slate-400">Gross Interest Income:</span>
                <span className="font-mono text-emerald-400 font-medium">
                  {formatCurrency(profitMetrics.grossInterestEarned)}
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-800">
                <span className="text-slate-400">Origination Fees:</span>
                <span className="font-mono text-slate-200 font-medium">
                  {formatCurrency(profitMetrics.originationFeesEarned)}
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-800">
                <span className="text-slate-400">Cost of Capital Outflows:</span>
                <span className="font-mono text-rose-400">
                  -{formatCurrency(profitMetrics.costOfCapital)}
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-800">
                <span className="text-slate-400">Operating Expenses:</span>
                <span className="font-mono text-rose-400">
                  -{formatCurrency(profitMetrics.operatingExpenses)}
                </span>
              </div>
              <div className="flex justify-between pt-1 font-semibold">
                <span className="text-white">Net Lending Margin (NIM):</span>
                <span className="font-mono text-emerald-400">{profitMetrics.netInterestMargin}%</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
