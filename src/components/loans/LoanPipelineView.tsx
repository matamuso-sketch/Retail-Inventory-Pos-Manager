import React, { useState, useMemo } from 'react';
import { useLending } from '../../context/LendingContext';
import { LoanApplication, LoanStatus } from '../../types';
import { formatCurrency } from '../../utils/loanCalculations';
import {
  Search,
  Filter,
  CheckCircle,
  Clock,
  AlertTriangle,
  ChevronRight,
  Shield,
  Coins,
  Plus,
} from 'lucide-react';

interface LoanPipelineViewProps {
  onOpenServicing: (loan: LoanApplication) => void;
  onOpenNewApplication: () => void;
}

export const LoanPipelineView: React.FC<LoanPipelineViewProps> = ({
  onOpenServicing,
  onOpenNewApplication,
}) => {
  const { loans, updateLoanStatus, disburseLoan } = useLending();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [riskFilter, setRiskFilter] = useState<string>('all');

  const filteredLoans = useMemo(() => {
    return loans.filter((loan) => {
      const matchesSearch =
        loan.borrower.fullName.toLowerCase().includes(search.toLowerCase()) ||
        loan.applicationNumber.toLowerCase().includes(search.toLowerCase()) ||
        (loan.borrower.businessName && loan.borrower.businessName.toLowerCase().includes(search.toLowerCase())) ||
        loan.purpose.toLowerCase().includes(search.toLowerCase());

      const matchesStatus =
        statusFilter === 'all'
          ? true
          : statusFilter === 'overdue'
          ? loan.status === 'active' && loan.daysPastDue > 0
          : loan.status === statusFilter;

      const matchesRisk = riskFilter === 'all' ? true : loan.riskRating === riskFilter;

      return matchesSearch && matchesStatus && matchesRisk;
    });
  }, [loans, search, statusFilter, riskFilter]);

  const statusTabs = [
    { id: 'all', label: 'All Records', count: loans.length },
    { id: 'active', label: 'Active Loans', count: loans.filter((l) => l.status === 'active').length },
    { id: 'pending_approval', label: 'Pending Review', count: loans.filter((l) => l.status === 'pending_approval').length },
    { id: 'approved', label: 'Approved (Pending Disb.)', count: loans.filter((l) => l.status === 'approved').length },
    { id: 'overdue', label: 'Overdue Dues', count: loans.filter((l) => l.status === 'active' && l.daysPastDue > 0).length },
    { id: 'paid_off', label: 'Paid Off', count: loans.filter((l) => l.status === 'paid_off').length },
  ];

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">Loan Applications &amp; Portfolio Servicing</h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Review applicant underwriting, monitor dynamic interest when due, verify collateral pledges, and disburse capital.
          </p>
        </div>
        <button
          onClick={onOpenNewApplication}
          className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white px-3.5 py-1.5 rounded-lg text-xs font-medium shadow-sm transition active:scale-[0.98] self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>New Application</span>
        </button>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-4">
        {/* Interactive Segmented Filter Controls */}
        <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-800 pb-3">
          {statusTabs.map((tab) => {
            const isActive = statusFilter === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors flex items-center gap-1.5 ${
                  isActive
                    ? 'bg-slate-800 text-white border border-slate-700 shadow-xs'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
                }`}
              >
                <span>{tab.label}</span>
                <span className="text-[11px] text-slate-500 font-mono">({tab.count})</span>
              </button>
            );
          })}
        </div>

        {/* Search & Risk Filter Controls */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
          <div className="relative w-full sm:w-80">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search borrower, business, ref number..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-9 pr-3 py-2 text-slate-200 placeholder-slate-600 focus:outline-none focus:border-emerald-500"
            />
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <span className="text-slate-400 whitespace-nowrap">Risk Tier:</span>
            <select
              value={riskFilter}
              onChange={(e) => setRiskFilter(e.target.value)}
              className="bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-200 focus:outline-none focus:border-emerald-500"
            >
              <option value="all">All Risk Levels</option>
              <option value="Low">Low Risk (Prime)</option>
              <option value="Moderate">Moderate Risk</option>
              <option value="Elevated">Elevated Risk</option>
              <option value="High">High Risk</option>
            </select>
          </div>
        </div>
      </div>

      {/* Main Loan Applications Table */}
      <div className="border border-slate-800 rounded-xl overflow-hidden bg-slate-950">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-900/90 text-slate-400 border-b border-slate-800 font-medium">
              <tr>
                <th className="py-3 px-4">Borrower &amp; Application</th>
                <th className="py-3 px-4">Approved Principal</th>
                <th className="py-3 px-4">Rate &amp; Structure</th>
                <th className="py-3 px-4">Collateral Value &amp; LTV</th>
                <th className="py-3 px-4">Current Due &amp; Status</th>
                <th className="py-3 px-4">Risk Rating</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 font-mono">
              {filteredLoans.map((loan) => {
                const isOverdue = loan.daysPastDue > 0;
                return (
                  <tr key={loan.id} className="hover:bg-slate-900/40 transition">
                    {/* Borrower */}
                    <td className="py-3 px-4 font-sans">
                      <div className="font-semibold text-slate-100">{loan.borrower.fullName}</div>
                      <div className="text-[11px] text-slate-500 font-mono flex items-center gap-1.5 mt-0.5">
                        <span>{loan.id}</span>
                        <span>·</span>
                        <span>{loan.borrower.businessName || loan.borrower.employmentType}</span>
                      </div>
                      <div className="text-[11px] text-slate-400 mt-1 max-w-xs truncate">
                        {loan.purpose}
                      </div>
                    </td>

                    {/* Principal */}
                    <td className="py-3 px-4">
                      <div className="font-semibold text-white">
                        {formatCurrency(loan.approvedAmount)}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Bal: {formatCurrency(loan.remainingBalance)}
                      </div>
                      <div className="text-[10px] text-slate-600">
                        Paid: {formatCurrency(loan.totalPrincipalPaid)}
                      </div>
                    </td>

                    {/* Rate & Method */}
                    <td className="py-3 px-4 font-sans">
                      <div className="text-emerald-400 font-semibold font-mono">
                        {loan.interestRateAnnual}% APR
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {loan.tenureMonths} mos · {loan.frequency}
                      </div>
                      <div className="text-[10px] text-slate-500 capitalize">
                        {loan.interestType.replace(/_/g, ' ')}
                      </div>
                    </td>

                    {/* Collateral & LTV */}
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2">
                        <span
                          className={`font-semibold font-mono ${
                            loan.ltvRatio <= 65
                              ? 'text-emerald-400'
                              : loan.ltvRatio <= 80
                              ? 'text-amber-400'
                              : 'text-rose-400'
                          }`}
                        >
                          {loan.ltvRatio}% LTV
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400">
                        Market: {formatCurrency(loan.totalCollateralMarketValue)}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        {loan.collateralList.length} asset{loan.collateralList.length > 1 ? 's' : ''} pledged
                      </div>
                    </td>

                    {/* Dues & Status */}
                    <td className="py-3 px-4 font-sans">
                      {loan.status === 'active' ? (
                        isOverdue ? (
                          <div>
                            <span className="text-rose-400 font-bold block font-mono">
                              {formatCurrency(loan.totalCurrentDue)}
                            </span>
                            <span className="text-[11px] text-rose-500 font-medium">
                              Overdue ({loan.daysPastDue}d late)
                            </span>
                            <span className="text-[10px] text-slate-500 block font-mono">
                              Interest: {formatCurrency(loan.currentInterestDue)}
                            </span>
                          </div>
                        ) : (
                          <div>
                            <span className="text-slate-200 font-mono font-medium block">
                              {formatCurrency(loan.nextPaymentDueAmount)}
                            </span>
                            <span className="text-[11px] text-slate-400">
                              Due: {loan.nextPaymentDueDate}
                            </span>
                          </div>
                        )
                      ) : (
                        <div className="text-slate-400 uppercase text-[11px] font-medium">
                          {loan.status.replace('_', ' ')}
                        </div>
                      )}
                    </td>

                    {/* Risk Rating */}
                    <td className="py-3 px-4 font-sans">
                      <div
                        className={`font-semibold ${
                          loan.riskRating === 'Low'
                            ? 'text-emerald-400'
                            : loan.riskRating === 'Moderate'
                            ? 'text-cyan-400'
                            : loan.riskRating === 'Elevated'
                            ? 'text-amber-400'
                            : 'text-rose-400'
                        }`}
                      >
                        {loan.riskRating}
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono">
                        Score: {loan.riskScore}/100
                      </div>
                      <div className="text-[10px] text-slate-500">
                        {loan.borrower.creditTier}
                      </div>
                    </td>

                    {/* Actions */}
                    <td className="py-3 px-4 text-right font-sans space-x-1.5 whitespace-nowrap">
                      {loan.status === 'pending_approval' && (
                        <button
                          onClick={() => updateLoanStatus(loan.id, 'approved')}
                          className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded text-xs font-medium transition"
                        >
                          Approve
                        </button>
                      )}

                      {loan.status === 'approved' && (
                        <button
                          onClick={() => disburseLoan(loan.id)}
                          className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded text-xs font-medium transition"
                        >
                          Disburse
                        </button>
                      )}

                      <button
                        onClick={() => onOpenServicing(loan)}
                        className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white rounded text-xs font-medium transition"
                      >
                        Service &amp; Repay
                      </button>
                    </td>
                  </tr>
                );
              })}

              {filteredLoans.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-500 font-sans">
                    No loan applications matching the current criteria.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
