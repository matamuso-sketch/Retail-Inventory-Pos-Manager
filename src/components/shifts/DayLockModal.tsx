import React, { useMemo, useState } from 'react';
import { AlertTriangle, Calendar, DollarSign, Lock, LogOut, Play } from 'lucide-react';
import { useRetail } from '../../context/RetailContext';
import { computeCashFlowStatement } from '../../utils/financialReports';
import { formatUsd, round2 } from '../../utils/packUtils';
import { getTodayLocalDateKey, toLocalDateKey } from '../../utils/stockReport';

export const DayLockModal: React.FC = () => {
  const {
    activeUser,
    loginMode,
    shifts,
    sales,
    customerTransactions,
    grns,
    supplierTransactions,
    expenses,
    productionVariances,
    products,
    openShift,
    closeShift,
    logoutUser,
  } = useRetail();

  const [drawerCash, setDrawerCash] = useState('0');
  const [floatChange, setFloatChange] = useState('0');
  const [eodCounted, setEodCounted] = useState('');
  const [shortageReason, setShortageReason] = useState('');
  const [formError, setFormError] = useState('');

  const todayKey = getTodayLocalDateKey();

  // Case B: Unclosed shift from a prior business day (must close prior day first -> then immediately SOD today)
  const priorUnclosedShift = useMemo(() => {
    return (
      shifts
        .filter((sh) => {
          if (sh.status !== 'OPEN') return false;
          const bDate = sh.businessDate || toLocalDateKey(sh.openedAt);
          return bDate < todayKey;
        })
        .sort((a, b) => {
          const da = a.businessDate || a.openedAt;
          const db = b.businessDate || b.openedAt;
          return da.localeCompare(db);
        })[0] || null
    );
  }, [shifts, todayKey]);

  // Case A: First login of the day (no shift opened yet for todayKey)
  const hasTodayShift = useMemo(() => {
    return shifts.some((sh) => {
      const bDate = sh.businessDate || toLocalDateKey(sh.openedAt);
      return bDate === todayKey;
    });
  }, [shifts, todayKey]);

  const priorDateKey = priorUnclosedShift
    ? priorUnclosedShift.businessDate || toLocalDateKey(priorUnclosedShift.openedAt)
    : '';

  const priorCashFlow = useMemo(() => {
    if (!priorDateKey) return null;
    return computeCashFlowStatement({
      dateFrom: priorDateKey,
      dateTo: priorDateKey,
      shifts,
      sales,
      customerTransactions,
      grns,
      supplierTransactions,
      expenses,
      productionVariances,
      products,
    });
  }, [
    priorDateKey,
    shifts,
    sales,
    customerTransactions,
    grns,
    supplierTransactions,
    expenses,
    productionVariances,
    products,
  ]);

  if (!activeUser || loginMode === 'pos' || activeUser.role === 'CASHIER') return null;
  if (!priorUnclosedShift && hasTodayShift) return null;

  // MODE 1: Forced Prior-Day End of Day (Case B)
  if (priorUnclosedShift && priorCashFlow) {
    const priorDateObj = new Date(`${priorDateKey}T12:00:00`);
    const weekdayName = Number.isNaN(priorDateObj.getTime())
      ? priorDateKey
      : priorDateObj.toLocaleDateString('en-US', { weekday: 'long' });
    const parsedCounted = eodCounted === '' ? NaN : Number(eodCounted);
    const hasCounted = !Number.isNaN(parsedCounted) && parsedCounted >= 0;
    const diffUsd = hasCounted
      ? round2(parsedCounted - priorCashFlow.closingCashShouldBeUsd)
      : 0;
    const isShort = hasCounted && diffUsd < -0.009;

    const handleClosePriorDay = (e: React.FormEvent) => {
      e.preventDefault();
      if (!hasCounted) {
        setFormError('Enter Cash Counted in Drawer before closing the day.');
        return;
      }
      if (isShort && !shortageReason.trim()) {
        setFormError('Cash is Short — please enter a Note / Reason before closing.');
        return;
      }
      setFormError('');
      closeShift(priorUnclosedShift.id, parsedCounted, shortageReason.trim());
      setEodCounted('');
      setShortageReason('');
      setDrawerCash('0');
      setFloatChange('0');
    };

    return (
      <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center p-3 overflow-y-auto">
        <form
          onSubmit={handleClosePriorDay}
          className="w-full max-w-md bg-neutral-900 border border-rose-700 rounded-2xl p-4 space-y-3 my-auto shadow-2xl"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2.5">
              <div className="p-2 rounded-xl bg-rose-950/70 border border-rose-700 text-rose-400 shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-[16px] font-extrabold text-white leading-snug">
                  You did not close {weekdayName}. Close {weekdayName} first.
                </h2>
                <p className="text-[12px] text-neutral-400 mt-0.5">
                  Business Date: <span className="font-mono text-neutral-200">{priorDateKey}</span> · Opened by {priorUnclosedShift.cashierName}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={logoutUser}
              className="px-2.5 py-1.5 rounded-lg bg-neutral-950 border border-neutral-800 text-[11px] font-bold text-neutral-400 hover:text-white flex items-center gap-1 cursor-pointer shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Switch</span>
            </button>
          </div>

          {/* Full EOD Financial Breakdown matching Cash Flow Statement */}
          <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-3 space-y-1.5 text-[12px] font-mono">
            <div className="flex justify-between text-neutral-300">
              <span>Cash Sales</span>
              <span className="text-white font-bold">{formatUsd(priorCashFlow.cashSalesUsd)}</span>
            </div>
            <div className="flex justify-between text-neutral-300">
              <span>EcoCash Sales</span>
              <span className="text-white font-bold">{formatUsd(priorCashFlow.ecoCashSalesUsd)}</span>
            </div>
            <div className="flex justify-between text-neutral-300">
              <span>Bank / Card Sales</span>
              <span className="text-white font-bold">{formatUsd(priorCashFlow.bankSalesUsd)}</span>
            </div>
            <div className="flex justify-between text-neutral-300">
              <span>Credit Sales</span>
              <span className="text-amber-300 font-bold">{formatUsd(priorCashFlow.creditSalesUsd)}</span>
            </div>
            <div className="border-t border-neutral-800 pt-1.5 flex justify-between text-emerald-400 font-bold text-[13px]">
              <span>Total Sales</span>
              <span>{formatUsd(priorCashFlow.totalSalesUsd)}</span>
            </div>
            <div className="border-t border-neutral-800 pt-1.5 flex justify-between text-neutral-400">
              <span>Opening Cash (SOD)</span>
              <span>{formatUsd(priorCashFlow.openingCashUsd)}</span>
            </div>
            <div className="flex justify-between text-neutral-400">
              <span>Cash IN (Sales + Debt Paid)</span>
              <span>+{formatUsd(priorCashFlow.totalCashInUsd)}</span>
            </div>
            <div className="flex justify-between text-neutral-400">
              <span>Cash OUT (GRV + Exp + Wastage)</span>
              <span>-{formatUsd(priorCashFlow.totalCashOutUsd)}</span>
            </div>
            <div className="border-t border-neutral-800 pt-1.5 flex justify-between text-white font-extrabold text-[13px]">
              <span>Closing Cash (Should Be)</span>
              <span>{formatUsd(priorCashFlow.closingCashShouldBeUsd)}</span>
            </div>
          </div>

          <div className="space-y-2.5">
            <div>
              <label className="text-[12px] text-neutral-300 font-bold block mb-1">
                Cash Counted in Drawer ($)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                autoFocus
                value={eodCounted}
                onChange={(e) => {
                  setEodCounted(e.target.value);
                  setFormError('');
                }}
                placeholder="0.00"
                className="w-full min-h-[44px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-white font-mono text-[15px]"
              />
            </div>

            {hasCounted && (
              <div
                className={`rounded-xl border px-3 py-2 flex items-center justify-between text-[13px] font-mono font-bold ${
                  diffUsd < -0.009
                    ? 'bg-rose-950/60 border-rose-700 text-rose-300'
                    : 'bg-emerald-950/50 border-emerald-700/70 text-emerald-300'
                }`}
              >
                <span>Difference ({diffUsd >= 0 ? 'Over' : 'Short'})</span>
                <span>
                  {diffUsd >= 0 ? '+' : ''}
                  {formatUsd(diffUsd)}
                </span>
              </div>
            )}

            {isShort && (
              <div>
                <label className="text-[12px] text-rose-300 font-bold block mb-1">
                  Note / Reason Required for Shortage *
                </label>
                <input
                  type="text"
                  required
                  value={shortageReason}
                  onChange={(e) => {
                    setShortageReason(e.target.value);
                    setFormError('');
                  }}
                  placeholder="Explain cash shortage..."
                  className="w-full min-h-[40px] bg-neutral-950 border border-rose-700 rounded-xl px-3 text-white text-[13px]"
                />
              </div>
            )}

            {formError && (
              <div className="text-[12px] font-bold text-rose-300 bg-rose-950/50 border border-rose-800 rounded-xl px-3 py-2">
                {formError}
              </div>
            )}
          </div>

          <button
            type="submit"
            className="w-full min-h-[46px] bg-rose-600 hover:bg-rose-500 text-white rounded-xl font-extrabold text-[14px] flex items-center justify-center gap-2 cursor-pointer"
          >
            <Lock className="w-4 h-4" />
            <span>End of Day for {weekdayName}</span>
          </button>
        </form>
      </div>
    );
  }

  // MODE 2: Start of Day (First login of the business day — blocks everything until completed)
  const todayObj = new Date(`${todayKey}T12:00:00`);
  const todayDisplay = Number.isNaN(todayObj.getTime())
    ? todayKey
    : todayObj.toLocaleDateString('en-US', {
        weekday: 'long',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
  const totalOpeningPreview = round2(
    Math.max(0, Number(drawerCash) || 0) + Math.max(0, Number(floatChange) || 0)
  );

  const handleStartDay = (e: React.FormEvent) => {
    e.preventDefault();
    openShift({
      openingCashInDrawerUsd: Math.max(0, Number(drawerCash) || 0),
      floatChangeUsd: Math.max(0, Number(floatChange) || 0),
      businessDate: todayKey,
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center p-3 overflow-y-auto">
      <form
        onSubmit={handleStartDay}
        className="w-full max-w-md bg-neutral-900 border border-emerald-700/70 rounded-2xl p-4 space-y-3.5 my-auto shadow-2xl"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-2.5">
            <div className="p-2 rounded-xl bg-emerald-950/70 border border-emerald-700 text-emerald-400 shrink-0">
              <Calendar className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-[17px] font-extrabold text-white">
                Start of Day - {todayDisplay}
              </h2>
              <p className="text-[12px] text-neutral-400">
                First login for the day ({activeUser.displayName}). Enter drawer cash to begin trading.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={logoutUser}
            className="px-2.5 py-1.5 rounded-lg bg-neutral-950 border border-neutral-800 text-[11px] font-bold text-neutral-400 hover:text-white flex items-center gap-1 cursor-pointer shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Switch</span>
          </button>
        </div>

        <div className="space-y-3">
          <div>
            <label className="text-[12px] text-neutral-300 font-bold block mb-1">
              Opening Cash in Drawer ($)
            </label>
            <div className="relative">
              <DollarSign className="w-4 h-4 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="number"
                step="0.01"
                min="0"
                required
                autoFocus
                value={drawerCash}
                onChange={(e) => setDrawerCash(e.target.value)}
                className="w-full min-h-[44px] bg-neutral-950 border border-neutral-700 rounded-xl pl-8 pr-3 text-white font-mono text-[15px]"
              />
            </div>
          </div>

          <div>
            <label className="text-[12px] text-neutral-300 font-bold block mb-1">
              Float / Change ($)
            </label>
            <div className="relative">
              <DollarSign className="w-4 h-4 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={floatChange}
                onChange={(e) => setFloatChange(e.target.value)}
                className="w-full min-h-[44px] bg-neutral-950 border border-neutral-700 rounded-xl pl-8 pr-3 text-white font-mono text-[15px]"
              />
            </div>
          </div>

          <div className="bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2.5 flex items-center justify-between text-[13px] font-mono">
            <span className="text-neutral-400">Total Opening Drawer</span>
            <span className="text-emerald-400 font-extrabold text-[15px]">
              {formatUsd(totalOpeningPreview)}
            </span>
          </div>
        </div>

        <button
          type="submit"
          className="w-full min-h-[46px] bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-extrabold text-[14px] flex items-center justify-center gap-2 cursor-pointer"
        >
          <Play className="w-4 h-4" />
          <span>Start Day</span>
        </button>
      </form>
    </div>
  );
};
