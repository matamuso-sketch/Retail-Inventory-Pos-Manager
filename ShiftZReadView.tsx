import React, { useState, useMemo } from 'react';
import { useRetail } from '../../context/RetailContext';
import { ShiftSession } from '../../types';
import { exportZReadToExcel, printZReadPdf } from '../../utils/zReadExport';
import {
  PlayCircle,
  StopCircle,
  Printer,
  Download,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  DollarSign,
  Smartphone,
  CreditCard,
  Building,
  Lock,
  Clock,
  Calculator,
  FileSpreadsheet,
  KeyRound,
  AlertCircle,
  Eye,
  X,
} from 'lucide-react';

interface ShiftZReadViewProps {
  onShiftStarted?: () => void;
}

const TILL_OPTIONS = [
  'Till 1 - Main Counter',
  'Till 2 - Express Lane',
  'Till 3 - Mobile / Floor',
  'Till 4 - Wholesale Desk',
];

export const ShiftZReadView: React.FC<ShiftZReadViewProps> = ({ onShiftStarted }) => {
  const {
    activeStoreUser,
    shifts,
    activeShift,
    pendingZReadShift,
    startShift,
    computeShiftMetrics,
    submitEndOfDayZRead,
    approveZRead,
  } = useRetail();

  // Start of Day Form State
  const [selectedTill, setSelectedTill] = useState(TILL_OPTIONS[0]);
  const [openingCashFloat, setOpeningCashFloat] = useState('100.00');
  const [openingEcoCash, setOpeningEcoCash] = useState('0.00');
  const [openingCard, setOpeningCard] = useState('0.00');
  const [openingBank, setOpeningBank] = useState('0.00');
  const [startError, setStartError] = useState<string | null>(null);

  // End of Day Z-Read Counted Form State
  const [isClosingMode, setIsClosingMode] = useState(false);
  const [countedCashAtHand, setCountedCashAtHand] = useState('');
  const [actualEcoCash, setActualEcoCash] = useState('');
  const [actualCard, setActualCard] = useState('');
  const [actualBank, setActualBank] = useState('');
  const [cashierNotes, setCashierNotes] = useState('');
  const [eodError, setEodError] = useState<string | null>(null);

  // Manager Approval State
  const [managerPin, setManagerPin] = useState('');
  const [managerNotes, setManagerNotes] = useState('');
  const [approvalError, setApprovalError] = useState<string | null>(null);

  // Denomination Counter Helper
  const [showDenomHelper, setShowDenomHelper] = useState(false);
  const [denoms, setDenoms] = useState<Record<string, number>>({
    '100': 0,
    '50': 0,
    '20': 0,
    '10': 0,
    '5': 0,
    '1': 0,
    '0.25': 0,
  });

  // View Past Z-Read Modal
  const [viewingShift, setViewingShift] = useState<ShiftSession | null>(null);

  // Live calculated metrics for active shift
  const liveActiveShift = useMemo(() => {
    if (!activeShift) return null;
    return computeShiftMetrics(activeShift);
  }, [activeShift, computeShiftMetrics]);

  // Live variances while entering End of Day balances
  const countedCashNum = parseFloat(countedCashAtHand) || 0;
  const actualEcoNum = parseFloat(actualEcoCash) || 0;
  const actualCardNum = parseFloat(actualCard) || 0;
  const actualBankNum = parseFloat(actualBank) || 0;

  const liveVariances = useMemo(() => {
    if (!liveActiveShift) {
      return { cashVar: 0, ecoVar: 0, cardVar: 0, bankVar: 0, totalVar: 0 };
    }
    const cashVar = +(countedCashNum - liveActiveShift.expectedCash).toFixed(2);
    const ecoVar = +(actualEcoNum - liveActiveShift.expectedEcoCash).toFixed(2);
    const cardVar = +(actualCardNum - liveActiveShift.expectedCard).toFixed(2);
    const bankVar = +(actualBankNum - liveActiveShift.expectedBank).toFixed(2);
    const totalVar = +(cashVar + ecoVar + cardVar + bankVar).toFixed(2);
    return { cashVar, ecoVar, cardVar, bankVar, totalVar };
  }, [liveActiveShift, countedCashNum, actualEcoNum, actualCardNum, actualBankNum]);

  const handleStartDay = (e: React.FormEvent) => {
    e.preventDefault();
    setStartError(null);
    try {
      startShift({
        tillName: selectedTill,
        openingCashFloat: parseFloat(openingCashFloat) || 0,
        openingEcoCash: parseFloat(openingEcoCash) || 0,
        openingCard: parseFloat(openingCard) || 0,
        openingBank: parseFloat(openingBank) || 0,
      });
      if (onShiftStarted) onShiftStarted();
    } catch (err) {
      setStartError(err instanceof Error ? err.message : 'Unable to start shift.');
    }
  };

  const handleOpenCloseForm = () => {
    if (!liveActiveShift) return;
    setCountedCashAtHand(liveActiveShift.expectedCash.toFixed(2));
    setActualEcoCash(liveActiveShift.expectedEcoCash.toFixed(2));
    setActualCard(liveActiveShift.expectedCard.toFixed(2));
    setActualBank(liveActiveShift.expectedBank.toFixed(2));
    setCashierNotes('');
    setEodError(null);
    setIsClosingMode(true);
  };

  const handleApplyDenoms = () => {
    const sum = Object.entries(denoms).reduce(
      (acc, [val, count]) => acc + parseFloat(val) * (count || 0),
      0
    );
    setCountedCashAtHand(sum.toFixed(2));
    setShowDenomHelper(false);
  };

  const handleSubmitZRead = (e: React.FormEvent) => {
    e.preventDefault();
    if (!liveActiveShift) return;
    setEodError(null);

    if (countedCashAtHand === '' || actualEcoCash === '' || actualCard === '' || actualBank === '') {
      setEodError('Please enter counted cash at hand and actual EcoCash, Card, and Bank balances.');
      return;
    }

    try {
      submitEndOfDayZRead({
        shiftId: liveActiveShift.id,
        countedCashAtHand: countedCashNum,
        actualEcoCash: actualEcoNum,
        actualCard: actualCardNum,
        actualBank: actualBankNum,
        cashierNotes,
      });
      setIsClosingMode(false);
      setManagerPin('');
      setManagerNotes('');
      setApprovalError(null);
    } catch (err) {
      setEodError(err instanceof Error ? err.message : 'Error submitting Z-Read.');
    }
  };

  const handleApproveZRead = (e: React.FormEvent, shiftId: string) => {
    e.preventDefault();
    setApprovalError(null);
    try {
      approveZRead({
        shiftId,
        managerPin: managerPin.trim() || undefined,
        managerNotes,
      });
      setManagerPin('');
      setManagerNotes('');
    } catch (err) {
      setApprovalError(err instanceof Error ? err.message : 'Approval failed.');
    }
  };

  const isManagerOrAdmin = activeStoreUser.role === 'ADMIN' || activeStoreUser.role === 'MANAGER';

  const formatVariance = (v: number) => {
    const sign = v > 0 ? '+' : '';
    return `${sign}$${v.toFixed(2)}`;
  };

  const getVarianceBadge = (v: number) => {
    if (Math.abs(v) < 0.01) {
      return 'bg-emerald-950 text-emerald-300 border-emerald-700';
    }
    if (v > 0) {
      return 'bg-amber-950 text-amber-300 border-amber-700';
    }
    return 'bg-rose-950 text-rose-300 border-rose-700';
  };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <Calculator className="w-5 h-5 text-emerald-400" />
            <span>Start of Day &amp; End of Day Z-Read Reconciliation</span>
          </h2>
          <p className="text-xs text-neutral-400 mt-0.5">
            Open your till with opening floats before POS sales, balance expected Cash/EcoCash/Card/Bank against actual counts, and obtain Manager Z-Read approval.
          </p>
        </div>

        <div className="flex items-center space-x-2">
          {activeShift ? (
            <span className="px-3 py-1.5 rounded-xl bg-emerald-950/80 border border-emerald-700 text-emerald-300 text-xs font-mono font-bold flex items-center space-x-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>SHIFT OPEN: {activeShift.shiftNumber} ({activeShift.tillName})</span>
            </span>
          ) : pendingZReadShift ? (
            <span className="px-3 py-1.5 rounded-xl bg-amber-950/80 border border-amber-700 text-amber-300 text-xs font-mono font-bold flex items-center space-x-1.5">
              <Clock className="w-3.5 h-3.5" />
              <span>Z-READ PENDING APPROVAL: {pendingZReadShift.shiftNumber}</span>
            </span>
          ) : (
            <span className="px-3 py-1.5 rounded-xl bg-neutral-800 border border-neutral-700 text-neutral-300 text-xs font-mono font-bold">
              NO ACTIVE SHIFT (START OF DAY REQUIRED)
            </span>
          )}
        </div>
      </div>

      {/* CASE 1: PENDING Z-READ MANAGER APPROVAL BLOCKER */}
      {pendingZReadShift && (
        <div className="bg-neutral-900 border-2 border-amber-600/80 rounded-2xl overflow-hidden shadow-xl">
          <div className="bg-amber-950/50 px-5 py-4 border-b border-amber-800/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center space-x-2.5">
              <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0" />
              <div>
                <h3 className="text-sm font-bold text-white">
                  Z-Read Awaiting Manager Approval: {pendingZReadShift.shiftNumber}
                </h3>
                <p className="text-[11px] text-amber-200/90">
                  No new shift or sales can start until a Manager or Admin approves this submitted Z-Read.
                </p>
              </div>
            </div>

            <div className="flex items-center space-x-2">
              <button
                onClick={() => printZReadPdf(pendingZReadShift)}
                className="px-3 py-1.5 bg-neutral-800 hover:bg-neutral-700 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print / PDF</span>
              </button>
              <button
                onClick={() => exportZReadToExcel(pendingZReadShift)}
                className="px-3 py-1.5 bg-emerald-800 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Excel (.csv)</span>
              </button>
            </div>
          </div>

          <div className="p-5 space-y-5 text-xs">
            {/* Reconciliation Table */}
            <div className="overflow-x-auto bg-neutral-950 rounded-xl border border-neutral-800">
              <table className="w-full text-left text-xs text-neutral-300">
                <thead className="bg-neutral-900 text-neutral-400 uppercase text-[10px] border-b border-neutral-800">
                  <tr>
                    <th className="px-4 py-2.5">Tender Channel</th>
                    <th className="px-4 py-2.5 text-right">Opening</th>
                    <th className="px-4 py-2.5 text-right">Sales (+)</th>
                    <th className="px-4 py-2.5 text-right">Ref / Exp (-)</th>
                    <th className="px-4 py-2.5 text-right">Expected</th>
                    <th className="px-4 py-2.5 text-right">Actual Counted</th>
                    <th className="px-4 py-2.5 text-right">Variance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-850 font-mono">
                  <tr>
                    <td className="px-4 py-2.5 font-sans font-bold text-white">Cash Drawer</td>
                    <td className="px-4 py-2.5 text-right">${pendingZReadShift.openingCashFloat.toFixed(2)}</td>
                    <td className="px-4 py-2.5 text-right text-emerald-400">+${pendingZReadShift.cashSales.toFixed(2)}</td>
                    <td className="px-4 py-2.5 text-right text-rose-400">
                      -${(pendingZReadShift.cashRefunds + pendingZReadShift.cashExpenses).toFixed(2)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-bold text-white">${pendingZReadShift.expectedCash.toFixed(2)}</td>
                    <td className="px-4 py-2.5 text-right font-bold text-emerald-300">
                      ${(pendingZReadShift.countedCashAtHand ?? 0).toFixed(2)}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <span className={`px-2 py-0.5 rounded border text-[11px] font-bold ${getVarianceBadge(pendingZReadShift.cashVariance ?? 0)}`}>
                        {formatVariance(pendingZReadShift.cashVariance ?? 0)}
                      </span>
                    </td>
                  </tr>

                  <tr>
                    <td className="px-4 py-2.5 font-sans font-bold text-white">EcoCash / Mobile Money</td>
                    <td className="px-4 py-2.5 text-right">${pendingZReadShift.openingEcoCash.toFixed(2)}</td>
                    <td className="px-4 py-2.5 text-right text-emerald-400">+${pendingZReadShift.ecoCashSales.toFixed(2)}</td>
                    <td className="px-4 py-2.5 text-right text-rose-400">-${pendingZReadShift.ecoCashRefunds.toFixed(2)}</td>
                    <td className="px-4 py-2.5 text-right font-bold text-white">${pendingZReadShift.expectedEcoCash.toFixed(2)}</td>
                    <td className="px-4 py-2.5 text-right font-bold text-emerald-300">
                      ${(pendingZReadShift.actualEcoCash ?? 0).toFixed(2)}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <span className={`px-2 py-0.5 rounded border text-[11px] font-bold ${getVarianceBadge(pendingZReadShift.ecoCashVariance ?? 0)}`}>
                        {formatVariance(pendingZReadShift.ecoCashVariance ?? 0)}
                      </span>
                    </td>
                  </tr>

                  <tr>
                    <td className="px-4 py-2.5 font-sans font-bold text-white">Card Terminal</td>
                    <td className="px-4 py-2.5 text-right">${pendingZReadShift.openingCard.toFixed(2)}</td>
                    <td className="px-4 py-2.5 text-right text-emerald-400">+${pendingZReadShift.cardSales.toFixed(2)}</td>
                    <td className="px-4 py-2.5 text-right text-rose-400">-${pendingZReadShift.cardRefunds.toFixed(2)}</td>
                    <td className="px-4 py-2.5 text-right font-bold text-white">${pendingZReadShift.expectedCard.toFixed(2)}</td>
                    <td className="px-4 py-2.5 text-right font-bold text-emerald-300">
                      ${(pendingZReadShift.actualCard ?? 0).toFixed(2)}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <span className={`px-2 py-0.5 rounded border text-[11px] font-bold ${getVarianceBadge(pendingZReadShift.cardVariance ?? 0)}`}>
                        {formatVariance(pendingZReadShift.cardVariance ?? 0)}
                      </span>
                    </td>
                  </tr>

                  <tr>
                    <td className="px-4 py-2.5 font-sans font-bold text-white">Bank Transfer / EFT</td>
                    <td className="px-4 py-2.5 text-right">${pendingZReadShift.openingBank.toFixed(2)}</td>
                    <td className="px-4 py-2.5 text-right text-emerald-400">+${pendingZReadShift.bankSales.toFixed(2)}</td>
                    <td className="px-4 py-2.5 text-right text-rose-400">-${pendingZReadShift.bankExpenses.toFixed(2)}</td>
                    <td className="px-4 py-2.5 text-right font-bold text-white">${pendingZReadShift.expectedBank.toFixed(2)}</td>
                    <td className="px-4 py-2.5 text-right font-bold text-emerald-300">
                      ${(pendingZReadShift.actualBank ?? 0).toFixed(2)}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <span className={`px-2 py-0.5 rounded border text-[11px] font-bold ${getVarianceBadge(pendingZReadShift.bankVariance ?? 0)}`}>
                        {formatVariance(pendingZReadShift.bankVariance ?? 0)}
                      </span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Manager Approval Form */}
            <form
              onSubmit={(e) => handleApproveZRead(e, pendingZReadShift.id)}
              className="bg-neutral-950 p-4 rounded-xl border border-neutral-800 space-y-3"
            >
              <div className="flex items-center space-x-2">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                <span className="font-bold text-white">Manager Authorization to Close Shift</span>
              </div>

              {approvalError && (
                <div className="p-2.5 bg-rose-950/80 border border-rose-800 rounded-lg text-rose-200 flex items-center space-x-2">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>{approvalError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
                {!isManagerOrAdmin ? (
                  <div>
                    <label className="text-neutral-300 font-semibold block mb-1">
                      Manager / Admin PIN Required *
                    </label>
                    <input
                      type="password"
                      required
                      value={managerPin}
                      onChange={(e) => setManagerPin(e.target.value)}
                      placeholder="Enter Manager PIN (e.g. 5678 or 1234)"
                      className="w-full bg-neutral-900 border border-neutral-700 rounded-xl px-3 py-2 text-white font-mono tracking-widest focus:ring-1 focus:ring-emerald-500 focus:outline-hidden"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="text-neutral-300 font-semibold block mb-1">
                      Authorizing Officer
                    </label>
                    <div className="bg-neutral-900 border border-neutral-800 rounded-xl px-3 py-2 text-emerald-400 font-bold">
                      {activeStoreUser.displayName} ({activeStoreUser.role})
                    </div>
                  </div>
                )}

                <div>
                  <label className="text-neutral-300 font-semibold block mb-1">Manager Approval Notes</label>
                  <input
                    type="text"
                    value={managerNotes}
                    onChange={(e) => setManagerNotes(e.target.value)}
                    placeholder="e.g. Verified cash bag and bank batch slip"
                    className="w-full bg-neutral-900 border border-neutral-700 rounded-xl px-3 py-2 text-white"
                  />
                </div>

                <button
                  type="submit"
                  className="py-2.5 px-4 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl text-xs transition-colors flex items-center justify-center space-x-1.5 cursor-pointer shadow-xs"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Approve Z-Read &amp; Close Shift</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CASE 2: NO ACTIVE SHIFT & NO PENDING Z-READ -> START OF DAY SCREEN */}
      {!activeShift && !pendingZReadShift && (
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl overflow-hidden shadow-lg max-w-2xl mx-auto">
          <div className="bg-neutral-950 px-6 py-4 border-b border-neutral-800 flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <PlayCircle className="w-5 h-5 text-emerald-400" />
              <h3 className="text-sm font-bold text-white">Start of Day &mdash; Open Till &amp; Opening Floats</h3>
            </div>
            <span className="text-[11px] font-mono text-neutral-400">
              Cashier: <strong className="text-emerald-400">{activeStoreUser.displayName}</strong>
            </span>
          </div>

          <form onSubmit={handleStartDay} className="p-6 space-y-4 text-xs">
            {startError && (
              <div className="p-3 bg-rose-950/80 border border-rose-800 rounded-xl text-rose-200 flex items-center space-x-2">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>{startError}</span>
              </div>
            )}

            <div>
              <label className="text-neutral-300 font-bold block mb-1.5">Select Till / Register Station</label>
              <select
                value={selectedTill}
                onChange={(e) => setSelectedTill(e.target.value)}
                className="w-full bg-neutral-950 border border-neutral-700 rounded-xl px-3 py-2.5 text-white font-semibold cursor-pointer focus:ring-1 focus:ring-emerald-500 focus:outline-hidden"
              >
                {TILL_OPTIONS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="bg-neutral-950 p-3.5 rounded-xl border border-neutral-800 space-y-1.5">
                <label className="text-neutral-300 font-bold flex items-center space-x-1.5">
                  <DollarSign className="w-4 h-4 text-emerald-400" />
                  <span>Opening Cash Float ($)</span>
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={openingCashFloat}
                  onChange={(e) => setOpeningCashFloat(e.target.value)}
                  className="w-full bg-neutral-900 border border-neutral-700 rounded-lg px-3 py-2 text-white font-mono text-sm focus:ring-1 focus:ring-emerald-500 focus:outline-hidden"
                />
              </div>

              <div className="bg-neutral-950 p-3.5 rounded-xl border border-neutral-800 space-y-1.5">
                <label className="text-neutral-300 font-bold flex items-center space-x-1.5">
                  <Smartphone className="w-4 h-4 text-emerald-400" />
                  <span>Opening EcoCash Balance ($)</span>
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={openingEcoCash}
                  onChange={(e) => setOpeningEcoCash(e.target.value)}
                  className="w-full bg-neutral-900 border border-neutral-700 rounded-lg px-3 py-2 text-white font-mono text-sm focus:ring-1 focus:ring-emerald-500 focus:outline-hidden"
                />
              </div>

              <div className="bg-neutral-950 p-3.5 rounded-xl border border-neutral-800 space-y-1.5">
                <label className="text-neutral-300 font-bold flex items-center space-x-1.5">
                  <CreditCard className="w-4 h-4 text-blue-400" />
                  <span>Opening Card Batch ($)</span>
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={openingCard}
                  onChange={(e) => setOpeningCard(e.target.value)}
                  className="w-full bg-neutral-900 border border-neutral-700 rounded-lg px-3 py-2 text-white font-mono text-sm focus:ring-1 focus:ring-emerald-500 focus:outline-hidden"
                />
              </div>

              <div className="bg-neutral-950 p-3.5 rounded-xl border border-neutral-800 space-y-1.5">
                <label className="text-neutral-300 font-bold flex items-center space-x-1.5">
                  <Building className="w-4 h-4 text-purple-400" />
                  <span>Opening Bank Balance ($)</span>
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={openingBank}
                  onChange={(e) => setOpeningBank(e.target.value)}
                  className="w-full bg-neutral-900 border border-neutral-700 rounded-lg px-3 py-2 text-white font-mono text-sm focus:ring-1 focus:ring-emerald-500 focus:outline-hidden"
                />
              </div>
            </div>

            <div className="pt-2">
              <button
                type="submit"
                className="w-full py-3 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl text-sm transition-all shadow-md flex items-center justify-center space-x-2 cursor-pointer"
              >
                <PlayCircle className="w-5 h-5" />
                <span>Start Day &amp; Open POS Register</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* CASE 3: ACTIVE OPEN SHIFT -> LIVE TRACKING & END OF DAY Z-READ CLOSURE */}
      {liveActiveShift && (
        <div className="space-y-6">
          {/* Active Shift KPI & Formula Cards */}
          <div className="bg-neutral-900 border border-neutral-800 rounded-2xl overflow-hidden shadow-sm">
            <div className="bg-neutral-950 px-5 py-4 border-b border-neutral-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center space-x-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
                  <h3 className="text-sm font-bold text-white">
                    Active Shift: {liveActiveShift.shiftNumber} &bull; {liveActiveShift.tillName}
                  </h3>
                </div>
                <p className="text-[11px] text-neutral-400 mt-0.5">
                  Opened by <strong className="text-neutral-200">{liveActiveShift.cashierName}</strong> at{' '}
                  {new Date(liveActiveShift.startedAt).toLocaleString()} &bull; {liveActiveShift.transactionCount} sales, {liveActiveShift.refundCount} refunds
                </p>
              </div>

              {!isClosingMode && (
                <button
                  onClick={handleOpenCloseForm}
                  className="px-4 py-2 bg-amber-600 hover:bg-amber-500 text-white rounded-xl text-xs font-bold transition-all shadow-xs flex items-center space-x-1.5 cursor-pointer"
                >
                  <StopCircle className="w-4 h-4" />
                  <span>End of Day / Run Z-Read</span>
                </button>
              )}
            </div>

            <div className="p-5 grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
              {/* Cash Reconciliation Formula Box */}
              <div className="bg-neutral-950 p-4 rounded-xl border border-neutral-800 space-y-2.5 font-mono">
                <span className="font-sans text-xs font-bold text-white uppercase tracking-wider flex items-center space-x-1.5 pb-2 border-b border-neutral-800">
                  <DollarSign className="w-4 h-4 text-emerald-400" />
                  <span>Expected Cash Drawer Formula</span>
                </span>

                <div className="flex justify-between text-neutral-300">
                  <span className="font-sans">Opening Cash Float</span>
                  <span>+${liveActiveShift.openingCashFloat.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-emerald-400">
                  <span className="font-sans">(+) Cash Sales (incl. Split Cash)</span>
                  <span>+${liveActiveShift.cashSales.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-rose-400">
                  <span className="font-sans">(-) Cash Refunds Issued</span>
                  <span>-${liveActiveShift.cashRefunds.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-rose-400">
                  <span className="font-sans">(-) Cash Drawer Expenses</span>
                  <span>-${liveActiveShift.cashExpenses.toFixed(2)}</span>
                </div>

                <div className="flex justify-between items-center pt-2.5 border-t border-neutral-800 text-sm font-black text-white">
                  <span className="font-sans">Expected Cash At Hand</span>
                  <span className="text-emerald-400">${liveActiveShift.expectedCash.toFixed(2)}</span>
                </div>
              </div>

              {/* Other Tender Balances (EcoCash, Card, Bank Transfer) */}
              <div className="bg-neutral-950 p-4 rounded-xl border border-neutral-800 space-y-2.5 font-mono">
                <span className="font-sans text-xs font-bold text-white uppercase tracking-wider flex items-center space-x-1.5 pb-2 border-b border-neutral-800">
                  <CreditCard className="w-4 h-4 text-blue-400" />
                  <span>Expected Digital &amp; Bank Balances (incl. Split)</span>
                </span>

                <div className="flex justify-between text-neutral-300">
                  <span className="font-sans">
                    EcoCash (Open ${liveActiveShift.openingEcoCash.toFixed(2)} + Sales ${liveActiveShift.ecoCashSales.toFixed(2)} - Ref ${liveActiveShift.ecoCashRefunds.toFixed(2)})
                  </span>
                  <span className="font-bold text-emerald-400">${liveActiveShift.expectedEcoCash.toFixed(2)}</span>
                </div>

                <div className="flex justify-between text-neutral-300">
                  <span className="font-sans">
                    Card (Open ${liveActiveShift.openingCard.toFixed(2)} + Sales ${liveActiveShift.cardSales.toFixed(2)} - Ref ${liveActiveShift.cardRefunds.toFixed(2)})
                  </span>
                  <span className="font-bold text-blue-400">${liveActiveShift.expectedCard.toFixed(2)}</span>
                </div>

                <div className="flex justify-between text-neutral-300">
                  <span className="font-sans">
                    Bank Transfer (Open ${liveActiveShift.openingBank.toFixed(2)} + Sales ${liveActiveShift.bankSales.toFixed(2)} - Exp ${liveActiveShift.bankExpenses.toFixed(2)})
                  </span>
                  <span className="font-bold text-purple-400">${liveActiveShift.expectedBank.toFixed(2)}</span>
                </div>

                <div className="flex justify-between items-center pt-2.5 border-t border-neutral-800 text-[11px] text-neutral-400">
                  <span className="font-sans">
                    Credit Sales: ${liveActiveShift.creditSales.toFixed(2)} &bull; Check: ${liveActiveShift.checkSales.toFixed(2)}
                  </span>
                  <span className="font-bold text-white">
                    Gross Sales: ${liveActiveShift.totalGrossSales.toFixed(2)}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* END OF DAY COUNTING & Z-READ SUBMISSION FORM */}
          {isClosingMode && (
            <form
              onSubmit={handleSubmitZRead}
              className="bg-neutral-900 border-2 border-emerald-700/70 rounded-2xl p-6 space-y-5 shadow-xl text-xs"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-neutral-800">
                <div>
                  <h3 className="text-sm font-bold text-white">
                    End of Day Reconciliation &mdash; Enter Actual Counted Balances
                  </h3>
                  <p className="text-[11px] text-neutral-400">
                    Count physical cash in drawer and verify EcoCash, Card, and Bank totals before submitting Z-Read for Manager approval.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setShowDenomHelper(!showDenomHelper)}
                  className="px-3 py-1.5 bg-neutral-800 hover:bg-neutral-750 text-emerald-300 border border-neutral-700 rounded-xl text-xs font-bold flex items-center space-x-1.5 cursor-pointer self-start"
                >
                  <Calculator className="w-3.5 h-3.5" />
                  <span>{showDenomHelper ? 'Hide Note Counter' : 'Cash Denomination Counter'}</span>
                </button>
              </div>

              {eodError && (
                <div className="p-3 bg-rose-950/80 border border-rose-800 rounded-xl text-rose-200 flex items-center space-x-2">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>{eodError}</span>
                </div>
              )}

              {/* Optional Cash Denomination Counter */}
              {showDenomHelper && (
                <div className="bg-neutral-950 p-4 rounded-xl border border-neutral-800 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-neutral-200">Quick Cash Note &amp; Coin Tally</span>
                    <button
                      type="button"
                      onClick={handleApplyDenoms}
                      className="px-3 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-bold cursor-pointer"
                    >
                      Apply Total ($
                      {Object.entries(denoms)
                        .reduce((a, [v, c]) => a + parseFloat(v) * (c || 0), 0)
                        .toFixed(2)}
                      )
                    </button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 font-mono">
                    {Object.keys(denoms).map((denomKey) => (
                      <div key={denomKey} className="bg-neutral-900 p-2 rounded-lg border border-neutral-800">
                        <label className="text-[10px] text-neutral-400 block mb-1">${denomKey} qty</label>
                        <input
                          type="number"
                          min="0"
                          value={denoms[denomKey] || ''}
                          onChange={(e) =>
                            setDenoms((prev) => ({
                              ...prev,
                              [denomKey]: parseInt(e.target.value, 10) || 0,
                            }))
                          }
                          className="w-full bg-neutral-950 border border-neutral-700 rounded px-2 py-1 text-white text-xs"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Counted vs Expected Input Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-neutral-950 p-4 rounded-xl border border-neutral-800 space-y-2">
                  <div className="flex justify-between items-center">
                    <span className="font-bold text-white">Counted Cash At Hand ($)</span>
                    <span className="text-[10px] font-mono text-neutral-400">
                      Exp: ${liveActiveShift.expectedCash.toFixed(2)}
                    </span>
                  </div>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={countedCashAtHand}
                    onChange={(e) => setCountedCashAtHand(e.target.value)}
                    className="w-full bg-neutral-900 border border-neutral-700 rounded-xl px-3 py-2 text-white font-mono text-sm focus:ring-1 focus:ring-emerald-500 focus:outline-hidden"
                  />
                  <div className="flex justify-between items-center text-[11px] font-mono">
                    <span className="text-neutral-500 font-sans">Variance:</span>
                    <span className={`px-2 py-0.5 rounded border font-bold ${getVarianceBadge(liveVariances.cashVar)}`}>
                      {formatVariance(liveVariances.cashVar)}
                    </span>
                  </div>
                </div>

                <div className="bg-neutral-950 p-4 rounded-xl border border-neutral-800 space-y-2">
                  <div className="flex justify-between items-center">
                    <span className="font-bold text-white">Actual EcoCash ($)</span>
                    <span className="text-[10px] font-mono text-neutral-400">
                      Exp: ${liveActiveShift.expectedEcoCash.toFixed(2)}
                    </span>
                  </div>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={actualEcoCash}
                    onChange={(e) => setActualEcoCash(e.target.value)}
                    className="w-full bg-neutral-900 border border-neutral-700 rounded-xl px-3 py-2 text-white font-mono text-sm focus:ring-1 focus:ring-emerald-500 focus:outline-hidden"
                  />
                  <div className="flex justify-between items-center text-[11px] font-mono">
                    <span className="text-neutral-500 font-sans">Variance:</span>
                    <span className={`px-2 py-0.5 rounded border font-bold ${getVarianceBadge(liveVariances.ecoVar)}`}>
                      {formatVariance(liveVariances.ecoVar)}
                    </span>
                  </div>
                </div>

                <div className="bg-neutral-950 p-4 rounded-xl border border-neutral-800 space-y-2">
                  <div className="flex justify-between items-center">
                    <span className="font-bold text-white">Actual Card Batch ($)</span>
                    <span className="text-[10px] font-mono text-neutral-400">
                      Exp: ${liveActiveShift.expectedCard.toFixed(2)}
                    </span>
                  </div>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={actualCard}
                    onChange={(e) => setActualCard(e.target.value)}
                    className="w-full bg-neutral-900 border border-neutral-700 rounded-xl px-3 py-2 text-white font-mono text-sm focus:ring-1 focus:ring-emerald-500 focus:outline-hidden"
                  />
                  <div className="flex justify-between items-center text-[11px] font-mono">
                    <span className="text-neutral-500 font-sans">Variance:</span>
                    <span className={`px-2 py-0.5 rounded border font-bold ${getVarianceBadge(liveVariances.cardVar)}`}>
                      {formatVariance(liveVariances.cardVar)}
                    </span>
                  </div>
                </div>

                <div className="bg-neutral-950 p-4 rounded-xl border border-neutral-800 space-y-2">
                  <div className="flex justify-between items-center">
                    <span className="font-bold text-white">Actual Bank Balance ($)</span>
                    <span className="text-[10px] font-mono text-neutral-400">
                      Exp: ${liveActiveShift.expectedBank.toFixed(2)}
                    </span>
                  </div>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={actualBank}
                    onChange={(e) => setActualBank(e.target.value)}
                    className="w-full bg-neutral-900 border border-neutral-700 rounded-xl px-3 py-2 text-white font-mono text-sm focus:ring-1 focus:ring-emerald-500 focus:outline-hidden"
                  />
                  <div className="flex justify-between items-center text-[11px] font-mono">
                    <span className="text-neutral-500 font-sans">Variance:</span>
                    <span className={`px-2 py-0.5 rounded border font-bold ${getVarianceBadge(liveVariances.bankVar)}`}>
                      {formatVariance(liveVariances.bankVar)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pt-2 border-t border-neutral-800">
                <div className="flex-1">
                  <label className="text-neutral-300 font-semibold block mb-1">Cashier Notes / Variance Explanation</label>
                  <input
                    type="text"
                    value={cashierNotes}
                    onChange={(e) => setCashierNotes(e.target.value)}
                    placeholder="Optional notes on over/short cash or terminal settlement..."
                    className="w-full bg-neutral-950 border border-neutral-700 rounded-xl px-3 py-2 text-white"
                  />
                </div>

                <div className="flex items-center space-x-3">
                  <div className="text-right font-mono">
                    <span className="text-[10px] text-neutral-400 block font-sans">Total Net Variance</span>
                    <span className={`text-base font-black ${Math.abs(liveVariances.totalVar) < 0.01 ? 'text-emerald-400' : liveVariances.totalVar > 0 ? 'text-amber-400' : 'text-rose-400'}`}>
                      {formatVariance(liveVariances.totalVar)}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setIsClosingMode(false)}
                    className="px-4 py-2.5 bg-neutral-800 hover:bg-neutral-700 text-neutral-300 rounded-xl font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl transition-colors cursor-pointer shadow-md"
                  >
                    Submit Z-Read for Approval
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      )}

      {/* Z-READ HISTORY & ARCHIVE TABLE */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl overflow-hidden shadow-sm">
        <div className="px-5 py-3.5 bg-neutral-950 border-b border-neutral-800 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
            <h3 className="text-xs font-bold text-white uppercase tracking-wider">
              Shift &amp; Z-Read Audit Archive ({shifts.length})
            </h3>
          </div>
          <span className="text-[11px] text-neutral-400">Printable PDF &amp; Excel (.csv) Ready</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-neutral-300">
            <thead className="bg-neutral-950/80 text-neutral-400 uppercase text-[10px] border-b border-neutral-800">
              <tr>
                <th className="px-4 py-3">Z-Read #</th>
                <th className="px-4 py-3">Till &amp; Cashier</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Expected Cash</th>
                <th className="px-4 py-3 text-right">Counted Cash</th>
                <th className="px-4 py-3 text-right">Total Variance</th>
                <th className="px-4 py-3">Approved By</th>
                <th className="px-4 py-3 text-right">Export / Print</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-800/80 font-mono">
              {shifts.length === 0 ? (
                <tr>
                  <td colSpan={8} className="text-center py-10 text-neutral-500 font-sans">
                    No shifts recorded yet. Use Start of Day above to open your first till shift.
                  </td>
                </tr>
              ) : (
                shifts.map((s) => {
                  const computed = s.status === 'OPEN' ? computeShiftMetrics(s) : s;
                  const variance = computed.totalVariance ?? 0;
                  return (
                    <tr key={s.id} className="hover:bg-neutral-850/60 transition-colors">
                      <td className="px-4 py-3 font-bold text-emerald-400">{computed.shiftNumber}</td>
                      <td className="px-4 py-3 font-sans">
                        <div className="font-semibold text-white">{computed.tillName}</div>
                        <div className="text-[10px] text-neutral-400">
                          {computed.cashierName} &bull; {new Date(computed.startedAt).toLocaleString()}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-sans">
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                            s.status === 'APPROVED'
                              ? 'bg-emerald-950 text-emerald-300 border-emerald-800'
                              : s.status === 'PENDING_APPROVAL'
                              ? 'bg-amber-950 text-amber-300 border-amber-800'
                              : 'bg-blue-950 text-blue-300 border-blue-800'
                          }`}
                        >
                          {s.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right text-white">${computed.expectedCash.toFixed(2)}</td>
                      <td className="px-4 py-3 text-right text-emerald-300">
                        {computed.countedCashAtHand !== undefined
                          ? `$${computed.countedCashAtHand.toFixed(2)}`
                          : '—'}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {computed.totalVariance !== undefined ? (
                          <span className={`px-2 py-0.5 rounded border text-[11px] font-bold ${getVarianceBadge(variance)}`}>
                            {formatVariance(variance)}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-4 py-3 font-sans text-neutral-300">
                        {computed.approvedBy || (s.status === 'PENDING_APPROVAL' ? 'Awaiting Manager' : 'Open')}
                      </td>
                      <td className="px-4 py-3 text-right font-sans">
                        <div className="flex items-center justify-end space-x-1.5">
                          <button
                            onClick={() => setViewingShift(computed)}
                            className="p-1.5 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 rounded-lg cursor-pointer"
                            title="Inspect Full Z-Read Breakdown"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => printZReadPdf(computed)}
                            className="px-2 py-1 bg-neutral-800 hover:bg-neutral-700 text-white rounded-lg text-[11px] font-semibold flex items-center space-x-1 cursor-pointer"
                            title="Print / Save Z-Read as PDF"
                          >
                            <Printer className="w-3 h-3" />
                            <span>PDF</span>
                          </button>
                          <button
                            onClick={() => exportZReadToExcel(computed)}
                            className="px-2 py-1 bg-emerald-900/70 hover:bg-emerald-800 text-emerald-300 border border-emerald-700/60 rounded-lg text-[11px] font-semibold flex items-center space-x-1 cursor-pointer"
                            title="Download Excel (.csv)"
                          >
                            <Download className="w-3 h-3" />
                            <span>Excel</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Z-READ INSPECT MODAL */}
      {viewingShift && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-neutral-950/80 backdrop-blur-sm overflow-y-auto">
          <div className="bg-neutral-900 border border-neutral-700 rounded-2xl shadow-2xl max-w-2xl w-full text-neutral-100 overflow-hidden my-6">
            <div className="bg-neutral-950 px-6 py-4 border-b border-neutral-800 flex items-center justify-between">
              <div>
                <h4 className="text-sm font-bold text-white">Z-Read Statement: {viewingShift.shiftNumber}</h4>
                <p className="text-[11px] text-neutral-400">
                  {viewingShift.tillName} &bull; Cashier: {viewingShift.cashierName}
                </p>
              </div>
              <button
                onClick={() => setViewingShift(null)}
                className="text-neutral-400 hover:text-white p-1 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
                <div className="bg-neutral-950 p-3 rounded-xl border border-neutral-800">
                  <span className="text-[10px] text-neutral-400 block font-sans">Expected Cash</span>
                  <span className="text-sm font-bold text-white">${viewingShift.expectedCash.toFixed(2)}</span>
                </div>
                <div className="bg-neutral-950 p-3 rounded-xl border border-neutral-800">
                  <span className="text-[10px] text-neutral-400 block font-sans">Counted Cash</span>
                  <span className="text-sm font-bold text-emerald-400">
                    ${(viewingShift.countedCashAtHand ?? 0).toFixed(2)}
                  </span>
                </div>
                <div className="bg-neutral-950 p-3 rounded-xl border border-neutral-800">
                  <span className="text-[10px] text-neutral-400 block font-sans">Gross Sales</span>
                  <span className="text-sm font-bold text-white">${viewingShift.totalGrossSales.toFixed(2)}</span>
                </div>
                <div className="bg-neutral-950 p-3 rounded-xl border border-neutral-800">
                  <span className="text-[10px] text-neutral-400 block font-sans">Net Variance</span>
                  <span className="text-sm font-bold text-amber-400">
                    {formatVariance(viewingShift.totalVariance ?? 0)}
                  </span>
                </div>
              </div>

              <div className="bg-neutral-950 p-4 rounded-xl border border-neutral-800 space-y-2 font-mono">
                <div className="flex justify-between">
                  <span className="font-sans text-neutral-400">EcoCash Expected / Actual</span>
                  <span>
                    ${viewingShift.expectedEcoCash.toFixed(2)} / ${(viewingShift.actualEcoCash ?? 0).toFixed(2)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="font-sans text-neutral-400">Card Expected / Actual</span>
                  <span>
                    ${viewingShift.expectedCard.toFixed(2)} / ${(viewingShift.actualCard ?? 0).toFixed(2)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="font-sans text-neutral-400">Bank Expected / Actual</span>
                  <span>
                    ${viewingShift.expectedBank.toFixed(2)} / ${(viewingShift.actualBank ?? 0).toFixed(2)}
                  </span>
                </div>
              </div>

              <div className="flex justify-end space-x-2 pt-2">
                <button
                  onClick={() => printZReadPdf(viewingShift)}
                  className="px-4 py-2 bg-neutral-800 hover:bg-neutral-700 text-white rounded-xl font-bold flex items-center space-x-1.5 cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>Print / Save PDF</span>
                </button>
                <button
                  onClick={() => exportZReadToExcel(viewingShift)}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold flex items-center space-x-1.5 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Export Excel (.csv)</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
