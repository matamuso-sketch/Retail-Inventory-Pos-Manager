import React, { useState } from 'react';
import { useLending } from '../../context/LendingContext';
import { LoanApplication, CollateralAssetType } from '../../types';
import { formatCurrency } from '../../utils/loanCalculations';
import {
  X,
  CreditCard,
  Calendar,
  AlertCircle,
  CheckCircle,
  Clock,
  Shield,
  Plus,
  Coins,
  Receipt,
  Download,
  Percent,
} from 'lucide-react';

interface LoanServicingModalProps {
  loan: LoanApplication | null;
  onClose: () => void;
}

export const LoanServicingModal: React.FC<LoanServicingModalProps> = ({ loan, onClose }) => {
  const {
    recordPayment,
    addCollateralToLoan,
    updateCollateralItem,
    disburseLoan,
    updateLoanStatus,
    simulatedDate,
  } = useLending();

  const [paymentAmount, setPaymentAmount] = useState<number>(0);
  const [paymentMethod, setPaymentMethod] = useState<'Bank Transfer' | 'Wire / ACH' | 'Debit Card' | 'Cheque' | 'Cash'>('Bank Transfer');
  const [paymentRef, setPaymentRef] = useState(`REF-${Date.now().toString().slice(-6)}`);
  const [paymentSuccessMsg, setPaymentSuccessMsg] = useState<string | null>(null);

  // Revaluation modal/state
  const [editingCollateralId, setEditingCollateralId] = useState<string | null>(null);
  const [newValuation, setNewValuation] = useState<number>(0);

  // Add collateral substate
  const [showAddAsset, setShowAddAsset] = useState(false);
  const [assetType, setAssetType] = useState<CollateralAssetType>('equipment');
  const [assetTitle, setAssetTitle] = useState('');
  const [assetMarket, setAssetMarket] = useState<number>(20000);
  const [assetTitleRef, setAssetTitleRef] = useState('');

  if (!loan) return null;

  // Pre-fill payment amount with current total due or next installment
  const handlePrefillDue = () => {
    setPaymentAmount(loan.totalCurrentDue > 0 ? loan.totalCurrentDue : loan.nextPaymentDueAmount);
  };

  const handlePrefillPayoff = () => {
    // Payoff is remaining balance + any current unpaid interest & penalties
    setPaymentAmount(loan.remainingBalance + loan.currentInterestDue + loan.currentPenaltyDue);
  };

  const handleExecutePayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (paymentAmount <= 0) {
      alert('Please enter a valid payment amount greater than zero');
      return;
    }

    const result = recordPayment(
      loan.id,
      paymentAmount,
      paymentMethod,
      paymentRef,
      `Payment processed on ${simulatedDate}`
    );

    setPaymentSuccessMsg(
      `Payment recorded successfully! Allocated: ${formatCurrency(result.allocatedPrincipal)} Principal, ${formatCurrency(result.allocatedInterest)} Interest, ${formatCurrency(result.allocatedLateFee)} Fees.`
    );
    setPaymentAmount(0);
    setPaymentRef(`REF-${Date.now().toString().slice(-6)}`);
    setTimeout(() => setPaymentSuccessMsg(null), 6000);
  };

  const handleSaveCollateralUpdate = (collateralId: string) => {
    if (newValuation <= 0) return;
    updateCollateralItem(collateralId, {
      marketValue: newValuation,
      liquidationValue: Math.round(newValuation * 0.75),
      valuationDate: simulatedDate,
    });
    setEditingCollateralId(null);
  };

  const handleAddCollateralSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!assetTitle) return;
    addCollateralToLoan(loan.id, {
      assetType,
      title: assetTitle,
      description: `Additional collateral pledged on ${simulatedDate}`,
      marketValue: assetMarket,
      liquidationValue: Math.round(assetMarket * 0.75),
      titleReference: assetTitleRef || 'REG-PENDING',
      status: 'pledged',
      valuationDate: simulatedDate,
      condition: 'good',
    });
    setShowAddAsset(false);
    setAssetTitle('');
    setAssetTitleRef('');
  };

  const handleExportCsv = () => {
    const headers = ['Installment', 'Due Date', 'Principal Due', 'Interest Due', 'Total Due', 'Paid Amount', 'Status', 'Balance Remaining'];
    const rows = loan.schedule.map((s) => [
      s.installmentNumber,
      s.dueDate,
      s.principalDue,
      s.interestDue,
      s.totalDue,
      s.paidAmount,
      s.status,
      s.balanceRemaining,
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `${loan.applicationNumber}-Schedule.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6">
      <div className="bg-slate-900 border border-slate-800 rounded-xl shadow-2xl w-full max-w-6xl max-h-[94vh] flex flex-col text-slate-100 overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between bg-slate-900/90">
          <div className="flex items-center gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-white tracking-tight">{loan.borrower.fullName}</h2>
                <span className="text-slate-500 font-mono text-xs">· {loan.id}</span>
                <span className="text-slate-500 font-mono text-xs">· {loan.borrower.businessName || 'Individual'}</span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                {loan.purpose} · Disbursed on {loan.disbursementDate || loan.applicationDate} · Maturity: {loan.maturityDate}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleExportCsv}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded text-xs font-medium transition"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Success Alert */}
        {paymentSuccessMsg && (
          <div className="bg-emerald-950/40 border-b border-emerald-800 px-6 py-2.5 text-xs text-emerald-300 flex items-center gap-2">
            <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{paymentSuccessMsg}</span>
          </div>
        )}

        {/* Modal Content - 2 Columns */}
        <div className="grid grid-cols-1 lg:grid-cols-12 flex-1 overflow-y-auto divide-y lg:divide-y-0 lg:divide-x divide-slate-800">
          {/* Left Column: Loan Metrics & Payment Processing (5 cols) */}
          <div className="lg:col-span-5 p-6 space-y-5 overflow-y-auto bg-slate-950/60">
            {/* Top Cards: Balance & Interest Due */}
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-3.5">
                <span className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold block mb-1">
                  Principal Balance
                </span>
                <span className="text-xl font-bold text-white font-mono">
                  {formatCurrency(loan.remainingBalance)}
                </span>
                <span className="text-[11px] text-slate-500 block mt-1">
                  of {formatCurrency(loan.approvedAmount)} approved
                </span>
              </div>

              <div className={`border rounded-xl p-3.5 ${loan.totalCurrentDue > 0 ? 'bg-amber-950/20 border-amber-800/50' : 'bg-slate-900 border-slate-800'}`}>
                <span className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold block mb-1">
                  Current Due Now
                </span>
                <span className={`text-xl font-bold font-mono ${loan.totalCurrentDue > 0 ? 'text-amber-400' : 'text-slate-300'}`}>
                  {formatCurrency(loan.totalCurrentDue)}
                </span>
                <span className="text-[11px] text-slate-400 block mt-1">
                  {loan.daysPastDue > 0 ? `${loan.daysPastDue} days overdue` : `Due: ${loan.nextPaymentDueDate}`}
                </span>
              </div>
            </div>

            {/* Interest Calculation When Due Breakdown Box */}
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-slate-800 text-xs">
                <span className="font-semibold text-slate-200 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                  <Percent className="w-3.5 h-3.5 text-emerald-400" />
                  Interest &amp; Due Breakdown
                </span>
                <span className="font-mono text-slate-400">
                  {loan.interestRateAnnual}% APR ({loan.interestType.replace('_', ' ')})
                </span>
              </div>

              <div className="space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-400">Principal Installment Due:</span>
                  <span className="font-mono text-slate-200">{formatCurrency(loan.currentPrincipalDue)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Accrued Interest Due:</span>
                  <span className="font-mono text-emerald-400 font-semibold">{formatCurrency(loan.currentInterestDue)}</span>
                </div>
                {loan.currentPenaltyDue > 0 && (
                  <div className="flex justify-between text-rose-400">
                    <span>Late Penalty Accrued:</span>
                    <span className="font-mono font-semibold">+{formatCurrency(loan.currentPenaltyDue)}</span>
                  </div>
                )}
                <div className="pt-2 border-t border-slate-800 flex justify-between font-medium">
                  <span className="text-slate-300">Total Immediate Dues:</span>
                  <span className="font-mono text-white text-sm font-bold">
                    {formatCurrency(loan.totalCurrentDue)}
                  </span>
                </div>
              </div>

              {/* Grace period and penalty policy explanation */}
              <div className="bg-slate-950 p-2.5 rounded border border-slate-800/80 text-[11px] text-slate-400 space-y-1">
                <div>
                  <span className="text-slate-300 font-medium">Grace Period:</span> {loan.gracePeriodDays} days after due date before penalties trigger.
                </div>
                <div>
                  <span className="text-slate-300 font-medium">Penalty Rate:</span> {loan.latePenaltyRate}% per annum applied to unpaid balance.
                </div>
              </div>
            </div>

            {/* Status Actions (e.g. if pending or approved) */}
            {loan.status === 'pending_approval' && (
              <div className="bg-amber-950/30 border border-amber-800/60 rounded-xl p-4 space-y-2">
                <span className="text-xs font-semibold text-amber-300 block">Pending Underwriting Review</span>
                <div className="flex gap-2 pt-1">
                  <button
                    onClick={() => updateLoanStatus(loan.id, 'approved')}
                    className="flex-1 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded text-xs font-medium transition"
                  >
                    Approve Loan
                  </button>
                  <button
                    onClick={() => updateLoanStatus(loan.id, 'rejected')}
                    className="flex-1 py-1.5 bg-rose-900/60 hover:bg-rose-800 text-rose-200 rounded text-xs font-medium transition"
                  >
                    Reject Loan
                  </button>
                </div>
              </div>
            )}

            {loan.status === 'approved' && (
              <div className="bg-emerald-950/30 border border-emerald-800/60 rounded-xl p-4 space-y-2">
                <span className="text-xs font-semibold text-emerald-300 block">Approved &amp; Ready for Funding</span>
                <button
                  onClick={() => disburseLoan(loan.id)}
                  className="w-full py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded text-xs font-medium transition shadow-sm"
                >
                  Disburse Capital &amp; Deduct Origination Fee ({formatCurrency(loan.originationFeeAmount)})
                </button>
              </div>
            )}

            {/* Record Payment Form (for active or defaulted loans) */}
            {(loan.status === 'active' || loan.status === 'defaulted') && (
              <form onSubmit={handleExecutePayment} className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between pb-2 border-b border-slate-800">
                  <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-200">
                    <Receipt className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Process Repayment</span>
                  </div>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={handlePrefillDue}
                      className="px-2 py-0.5 text-[11px] bg-slate-800 hover:bg-slate-700 text-slate-300 rounded font-medium"
                    >
                      Fill Due
                    </button>
                    <button
                      type="button"
                      onClick={handlePrefillPayoff}
                      className="px-2 py-0.5 text-[11px] bg-slate-800 hover:bg-slate-700 text-slate-300 rounded font-medium"
                    >
                      Full Payoff
                    </button>
                  </div>
                </div>

                <div className="space-y-2 text-xs">
                  <div>
                    <label className="block text-slate-400 mb-1">Payment Amount ($)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={paymentAmount || ''}
                      onChange={(e) => setPaymentAmount(Number(e.target.value))}
                      placeholder="0.00"
                      className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-2 text-slate-100 font-mono text-base font-semibold focus:outline-none focus:border-emerald-500"
                      required
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-slate-400 mb-1">Payment Method</label>
                      <select
                        value={paymentMethod}
                        onChange={(e) => setPaymentMethod(e.target.value as any)}
                        className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-slate-200 text-xs"
                      >
                        <option value="Bank Transfer">Bank Transfer / ACH</option>
                        <option value="Wire / ACH">Wire Transfer</option>
                        <option value="Debit Card">Debit Card</option>
                        <option value="Cheque">Cheque</option>
                        <option value="Cash">Cash</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-slate-400 mb-1">Transaction Ref #</label>
                      <input
                        type="text"
                        value={paymentRef}
                        onChange={(e) => setPaymentRef(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-slate-200 text-xs font-mono"
                      />
                    </div>
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded font-medium text-xs shadow-sm transition active:scale-[0.99] flex items-center justify-center gap-1.5"
                >
                  <CreditCard className="w-3.5 h-3.5" />
                  <span>Execute Waterfall Allocation</span>
                </button>

                <p className="text-[10px] text-slate-500 text-center">
                  Waterfall priority: Penalties first &rarr; Accrued Interest &rarr; Principal Balance
                </p>
              </form>
            )}

            {/* Collateral Summary & Live LTV */}
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5 text-emerald-400" />
                  Collateral &amp; LTV Health
                </span>
                <button
                  onClick={() => setShowAddAsset(!showAddAsset)}
                  className="text-xs text-emerald-400 hover:text-emerald-300 font-medium flex items-center gap-1"
                >
                  <Plus className="w-3 h-3" />
                  <span>Add Asset</span>
                </button>
              </div>

              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400">Current Market LTV:</span>
                <span className={`font-mono font-bold ${loan.ltvRatio <= 65 ? 'text-emerald-400' : loan.ltvRatio <= 80 ? 'text-amber-400' : 'text-rose-400'}`}>
                  {loan.ltvRatio}%
                </span>
              </div>

              {/* Progress bar */}
              <div className="w-full bg-slate-950 rounded-full h-1.5 overflow-hidden">
                <div
                  className={`h-full ${loan.ltvRatio <= 65 ? 'bg-emerald-500' : loan.ltvRatio <= 80 ? 'bg-amber-500' : 'bg-rose-500'}`}
                  style={{ width: `${Math.min(100, loan.ltvRatio)}%` }}
                />
              </div>

              {/* Collateral Assets List */}
              <div className="space-y-2 pt-1">
                {loan.collateralList.map((c) => (
                  <div key={c.id} className="bg-slate-950 p-2.5 rounded border border-slate-800/80 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-slate-200">{c.title}</span>
                      <button
                        onClick={() => {
                          setEditingCollateralId(c.id);
                          setNewValuation(c.marketValue);
                        }}
                        className="text-[11px] text-emerald-400 hover:underline"
                      >
                        Revalue
                      </button>
                    </div>
                    <div className="flex items-center justify-between text-slate-400 text-[11px] mt-1 font-mono">
                      <span>Market: {formatCurrency(c.marketValue)}</span>
                      <span>Liq: {formatCurrency(c.liquidationValue)}</span>
                    </div>

                    {editingCollateralId === c.id && (
                      <div className="mt-2 pt-2 border-t border-slate-800 flex items-center gap-2">
                        <input
                          type="number"
                          value={newValuation}
                          onChange={(e) => setNewValuation(Number(e.target.value))}
                          className="bg-slate-900 border border-slate-700 px-2 py-1 rounded text-xs text-white font-mono w-28"
                        />
                        <button
                          onClick={() => handleSaveCollateralUpdate(c.id)}
                          className="px-2 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded text-xs"
                        >
                          Save
                        </button>
                        <button
                          onClick={() => setEditingCollateralId(null)}
                          className="px-2 py-1 text-slate-400 hover:text-white text-xs"
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* Add Asset Sub-form */}
              {showAddAsset && (
                <form onSubmit={handleAddCollateralSubmit} className="bg-slate-950 p-3 rounded border border-slate-800 space-y-2 text-xs">
                  <div className="font-medium text-slate-300">Pledge Additional Collateral</div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-slate-400 mb-0.5">Asset Type</label>
                      <select
                        value={assetType}
                        onChange={(e) => setAssetType(e.target.value as CollateralAssetType)}
                        className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1 text-slate-200"
                      >
                        <option value="real_estate">Real Estate</option>
                        <option value="vehicle">Vehicle / Fleet</option>
                        <option value="equipment">Machinery</option>
                        <option value="securities">Securities</option>
                        <option value="inventory">Inventory</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-slate-400 mb-0.5">Title / Description</label>
                      <input
                        type="text"
                        value={assetTitle}
                        onChange={(e) => setAssetTitle(e.target.value)}
                        placeholder="Asset title"
                        className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1 text-slate-200"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-slate-400 mb-0.5">Market Value ($)</label>
                      <input
                        type="number"
                        value={assetMarket}
                        onChange={(e) => setAssetMarket(Number(e.target.value))}
                        className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1 text-slate-200 font-mono"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-slate-400 mb-0.5">Deed / Serial #</label>
                      <input
                        type="text"
                        value={assetTitleRef}
                        onChange={(e) => setAssetTitleRef(e.target.value)}
                        placeholder="Ref ID"
                        className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1 text-slate-200"
                      />
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      className="px-3 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded font-medium text-xs"
                    >
                      Pledge Asset
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowAddAsset(false)}
                      className="px-3 py-1 text-slate-400 hover:text-white text-xs"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>

          {/* Right Column: Full Amortization Table & Repayment History (7 cols) */}
          <div className="lg:col-span-7 p-6 space-y-4 overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-200">
                  Amortization &amp; Servicing Schedule
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Track dynamic interest calculations, installments due, penalties, and payment allocations.
                </p>
              </div>
              <div className="text-right text-xs">
                <span className="text-slate-400">Total Interest Realized: </span>
                <span className="font-mono font-bold text-emerald-400">
                  {formatCurrency(loan.totalInterestPaid)}
                </span>
                <span className="text-slate-500"> / {formatCurrency(loan.totalInterestProjected)}</span>
              </div>
            </div>

            {/* Schedule Table */}
            <div className="border border-slate-800 rounded-xl overflow-hidden bg-slate-950">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-900/90 text-slate-400 border-b border-slate-800 font-medium">
                    <tr>
                      <th className="py-2.5 px-3">#</th>
                      <th className="py-2.5 px-3">Due Date</th>
                      <th className="py-2.5 px-3">Principal</th>
                      <th className="py-2.5 px-3">Interest Due</th>
                      <th className="py-2.5 px-3">Penalty</th>
                      <th className="py-2.5 px-3 text-right">Total Due</th>
                      <th className="py-2.5 px-3 text-center">Status</th>
                      <th className="py-2.5 px-3 text-right">Balance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 font-mono">
                    {loan.schedule.map((item) => {
                      const isOverdue = item.status === 'overdue';
                      const isGrace = item.status === 'grace_period';
                      const isPaid = item.status === 'paid';

                      return (
                        <tr
                          key={item.installmentNumber}
                          className={`transition ${
                            isOverdue
                              ? 'bg-rose-950/20 text-rose-200'
                              : isGrace
                              ? 'bg-amber-950/20 text-amber-200'
                              : isPaid
                              ? 'text-slate-400 bg-slate-900/20'
                              : 'text-slate-200 hover:bg-slate-900/40'
                          }`}
                        >
                          <td className="py-2 px-3 font-semibold">{item.installmentNumber}</td>
                          <td className="py-2 px-3">{item.dueDate}</td>
                          <td className="py-2 px-3">{formatCurrency(item.principalDue)}</td>
                          <td className="py-2 px-3 text-emerald-400">{formatCurrency(item.interestDue)}</td>
                          <td className="py-2 px-3">
                            {item.latePenaltyAccrued > 0 ? (
                              <span className="text-rose-400 font-bold">
                                +{formatCurrency(item.latePenaltyAccrued)}
                              </span>
                            ) : (
                              <span className="text-slate-600">-</span>
                            )}
                          </td>
                          <td className="py-2 px-3 text-right font-medium text-white">
                            {formatCurrency(item.totalDue + item.latePenaltyAccrued)}
                          </td>
                          <td className="py-2 px-3 text-center">
                            {isPaid ? (
                              <span className="text-emerald-400 flex items-center justify-center gap-1">
                                <CheckCircle className="w-3 h-3" />
                                <span>Paid</span>
                              </span>
                            ) : isOverdue ? (
                              <span className="text-rose-400 font-semibold flex items-center justify-center gap-1">
                                <AlertCircle className="w-3 h-3" />
                                <span>{item.daysOverdue}d Late</span>
                              </span>
                            ) : isGrace ? (
                              <span className="text-amber-400 flex items-center justify-center gap-1">
                                <Clock className="w-3 h-3" />
                                <span>Grace</span>
                              </span>
                            ) : (
                              <span className="text-slate-500">Upcoming</span>
                            )}
                          </td>
                          <td className="py-2 px-3 text-right text-slate-300">
                            {formatCurrency(item.balanceRemaining)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
