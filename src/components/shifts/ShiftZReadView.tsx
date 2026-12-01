import React, { useMemo, useState } from 'react';
import { Calendar, Clock, Lock, Play } from 'lucide-react';
import { useRetail } from '../../context/RetailContext';
import { computeDailySummary } from '../../utils/dailySummary';
import { downloadDailySummaryToCsv, downloadDailySummaryToExcel } from '../../utils/excelExport';
import { computeCashFlowStatement } from '../../utils/financialReports';
import { formatUsd, round2 } from '../../utils/packUtils';
import { downloadDailySummaryPdf } from '../../utils/pdfExport';
import { getTodayLocalDateKey, toLocalDateKey } from '../../utils/stockReport';
import { ReportExportBar } from '../reports/ReportExportBar';

export const ShiftZReadView: React.FC = () => {
  const {
    shifts,
    activeShift,
    activeUser,
    sales,
    customerTransactions,
    grns,
    supplierTransactions,
    expenses,
    productionVariances,
    products,
    shopProfile,
    openShift,
    closeShift,
  } = useRetail();
  const [openingDrawerCash, setOpeningDrawerCash] = useState('0');
  const [openingFloatChange, setOpeningFloatChange] = useState('0');
  const [closingCounted, setClosingCounted] = useState('');
  const [shortageReason, setShortageReason] = useState('');
  const [eodError, setEodError] = useState('');
  const [summaryDate, setSummaryDate] = useState(getTodayLocalDateKey);

  const dailySummary = useMemo(
    () =>
      computeDailySummary({
        date: summaryDate || getTodayLocalDateKey(),
        sales,
        expenses,
        shifts,
      }),
    [summaryDate, sales, expenses, shifts]
  );

  const activeShiftDateKey = activeShift
    ? activeShift.businessDate || toLocalDateKey(activeShift.openedAt)
    : getTodayLocalDateKey();

  const activeCashFlow = useMemo(
    () =>
      computeCashFlowStatement({
        dateFrom: activeShiftDateKey,
        dateTo: activeShiftDateKey,
        shifts,
        sales,
        customerTransactions,
        grns,
        supplierTransactions,
        expenses,
        productionVariances,
        products,
      }),
    [
      activeShiftDateKey,
      shifts,
      sales,
      customerTransactions,
      grns,
      supplierTransactions,
      expenses,
      productionVariances,
      products,
    ]
  );

  const parsedCounted = closingCounted === '' ? NaN : Number(closingCounted);
  const hasCounted = !Number.isNaN(parsedCounted) && parsedCounted >= 0;
  const eodDiffUsd = hasCounted
    ? round2(parsedCounted - activeCashFlow.closingCashShouldBeUsd)
    : 0;
  const isEodShort = hasCounted && eodDiffUsd < -0.009;

  const handleOpenShift = (e: React.FormEvent) => {
    e.preventDefault();
    openShift({
      openingCashInDrawerUsd: Math.max(0, Number(openingDrawerCash) || 0),
      floatChangeUsd: Math.max(0, Number(openingFloatChange) || 0),
      businessDate: getTodayLocalDateKey(),
    });
    setOpeningDrawerCash('0');
    setOpeningFloatChange('0');
  };

  const handleCloseShift = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeShift) return;
    if (!hasCounted) {
      setEodError('Enter Cash Counted in Drawer.');
      return;
    }
    if (isEodShort && !shortageReason.trim()) {
      setEodError('Cash is Short — please enter a Note / Reason before closing.');
      return;
    }
    setEodError('');
    closeShift(activeShift.id, parsedCounted, shortageReason.trim());
    setClosingCounted('');
    setShortageReason('');
  };

  return (
    <div className="space-y-3">
      <div className="print:hidden">
        <h1 className="text-[18px] font-bold text-white">Shifts, SOD / EOD &amp; Z-Read</h1>
        <p className="text-[12px] text-neutral-400">
          Daily Summary export (PDF, Excel, CSV), SOD drawer cash, and EOD reconciliation
        </p>
      </div>

      {/* Print-only Header */}
      <div className="hidden print:block border-b border-black pb-2 mb-2 text-black">
        <div className="text-[18px] font-extrabold">
          {shopProfile.shopName || 'Muso Pos'} — Daily Summary ({dailySummary.date})
        </div>
        <div className="text-[12px]">
          Sales: {dailySummary.salesCount} ({formatUsd(dailySummary.grossSalesUsd)}) · GP:{' '}
          {formatUsd(dailySummary.grossProfitUsd)} · Expenses:{' '}
          {formatUsd(dailySummary.totalExpensesUsd)}
        </div>
      </div>

      {/* DAILY SUMMARY REPORT & EXPORTS */}
      <div className="bg-neutral-900 print:bg-white border border-neutral-800 print:border-black rounded-2xl p-3.5 space-y-3 text-[12px]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-emerald-400 print:text-black" />
            <h2 className="text-[14px] font-bold text-white print:text-black">
              Daily Summary Report
            </h2>
          </div>
          <input
            type="date"
            value={summaryDate}
            onChange={(e) => setSummaryDate(e.target.value)}
            className="print:hidden min-h-[34px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white font-mono text-[12px]"
          />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <div className="bg-neutral-950 print:bg-neutral-50 border border-neutral-800 print:border-neutral-300 rounded-xl p-2.5">
            <span className="text-[11px] text-neutral-400 print:text-black block">
              Daily Sales ({dailySummary.salesCount})
            </span>
            <span className="text-[15px] font-extrabold font-mono text-emerald-400 print:text-black block mt-0.5">
              {formatUsd(dailySummary.grossSalesUsd)}
            </span>
            <span className="text-[10px] text-neutral-500">
              {dailySummary.itemsSoldUnits} units sold
            </span>
          </div>

          <div className="bg-neutral-950 print:bg-neutral-50 border border-neutral-800 print:border-neutral-300 rounded-xl p-2.5">
            <span className="text-[11px] text-neutral-400 print:text-black block">
              Gross Profit ({dailySummary.grossProfitPct.toFixed(1)}%)
            </span>
            <span className="text-[15px] font-extrabold font-mono text-white print:text-black block mt-0.5">
              {formatUsd(dailySummary.grossProfitUsd)}
            </span>
            <span className="text-[10px] text-neutral-500">
              COGS: {formatUsd(dailySummary.cogsUsd)}
            </span>
          </div>

          <div className="bg-neutral-950 print:bg-neutral-50 border border-neutral-800 print:border-neutral-300 rounded-xl p-2.5">
            <span className="text-[11px] text-neutral-400 print:text-black block">
              Expenses ({dailySummary.expensesCount})
            </span>
            <span className="text-[15px] font-extrabold font-mono text-rose-400 print:text-black block mt-0.5">
              {formatUsd(dailySummary.totalExpensesUsd)}
            </span>
            <span className="text-[10px] text-neutral-500">
              Cash paid: {formatUsd(dailySummary.cashExpensesUsd)}
            </span>
          </div>

          <div className="bg-neutral-950 print:bg-neutral-50 border border-neutral-800 print:border-neutral-300 rounded-xl p-2.5">
            <span className="text-[11px] text-neutral-400 print:text-black block">
              Expected Drawer Cash
            </span>
            <span className="text-[15px] font-extrabold font-mono text-white print:text-black block mt-0.5">
              {formatUsd(dailySummary.expectedCashUsd)}
            </span>
            <span className="text-[10px] text-neutral-500">
              Net Cash Flow: {formatUsd(dailySummary.netCashFlowUsd)}
            </span>
          </div>
        </div>

        {dailySummary.tenderBreakdown.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {dailySummary.tenderBreakdown.map((t) => (
              <span
                key={t.method}
                className="px-2.5 py-1 rounded-lg bg-neutral-950 border border-neutral-800 text-[11px] font-mono text-neutral-200 print:text-black"
              >
                {t.method}:{' '}
                <strong className="text-emerald-400 print:text-black">
                  {formatUsd(t.amountUsd)}
                </strong>{' '}
                ({t.count})
              </span>
            ))}
          </div>
        )}

        <ReportExportBar
          compact
          onExportPdf={() => downloadDailySummaryPdf(dailySummary, shopProfile)}
          onExportExcel={() => downloadDailySummaryToExcel(dailySummary, shopProfile.shopName)}
          onExportCsv={() => downloadDailySummaryToCsv(dailySummary, shopProfile.shopName)}
        />
      </div>

      {!activeShift ? (
        <form
          onSubmit={handleOpenShift}
          className="print:hidden bg-neutral-900 border border-neutral-800 rounded-2xl p-4 space-y-3 text-[13px]"
        >
          <div className="flex items-center gap-2 font-bold text-white">
            <Play className="w-4 h-4 text-emerald-400" />
            <span>Start of Day / Open Shift ({activeUser?.displayName})</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                Opening Cash in Drawer (USD)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={openingDrawerCash}
                onChange={(e) => setOpeningDrawerCash(e.target.value)}
                className="w-full min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-white font-mono"
              />
            </div>
            <div>
              <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                Float / Change (USD)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={openingFloatChange}
                onChange={(e) => setOpeningFloatChange(e.target.value)}
                className="w-full min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-white font-mono"
              />
            </div>
          </div>
          <button
            type="submit"
            className="w-full min-h-[42px] bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold cursor-pointer"
          >
            Start Shift
          </button>
        </form>
      ) : (
        <form
          onSubmit={handleCloseShift}
          className="print:hidden bg-neutral-900 border border-emerald-700/60 rounded-2xl p-4 space-y-3 text-[13px]"
        >
          <div className="flex items-center justify-between">
            <div className="font-bold text-emerald-400">
              End of Day (EOD) · {activeShift.cashierName} ({activeShiftDateKey})
            </div>
            <span className="text-[11px] font-mono text-neutral-400">
              {new Date(activeShift.openedAt).toLocaleTimeString()}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 bg-neutral-950 border border-neutral-800 rounded-xl p-2.5 text-[12px] font-mono">
            <div>
              <span className="text-neutral-500 block">Cash Sales</span>
              <span className="text-white font-bold">{formatUsd(activeCashFlow.cashSalesUsd)}</span>
            </div>
            <div>
              <span className="text-neutral-500 block">EcoCash</span>
              <span className="text-white font-bold">{formatUsd(activeCashFlow.ecoCashSalesUsd)}</span>
            </div>
            <div>
              <span className="text-neutral-500 block">Bank</span>
              <span className="text-white font-bold">{formatUsd(activeCashFlow.bankSalesUsd)}</span>
            </div>
            <div>
              <span className="text-neutral-500 block">Credit Sales</span>
              <span className="text-amber-300 font-bold">
                {formatUsd(activeCashFlow.creditSalesUsd)}
              </span>
            </div>
            <div>
              <span className="text-neutral-500 block">Total Sales</span>
              <span className="text-emerald-400 font-bold">
                {formatUsd(activeCashFlow.totalSalesUsd)}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-neutral-950 border border-neutral-800 rounded-xl p-2.5 text-[12px] font-mono">
            <div>
              <span className="text-neutral-500 block">Opening Cash</span>
              <span className="text-white font-bold">
                {formatUsd(activeCashFlow.openingCashUsd)}
              </span>
            </div>
            <div>
              <span className="text-neutral-500 block">Cash IN (incl. Debt)</span>
              <span className="text-emerald-400 font-bold">
                +{formatUsd(activeCashFlow.totalCashInUsd)}
              </span>
            </div>
            <div>
              <span className="text-neutral-500 block">Cash OUT (GRV/Exp/Var)</span>
              <span className="text-rose-400 font-bold">
                -{formatUsd(activeCashFlow.totalCashOutUsd)}
              </span>
            </div>
            <div>
              <span className="text-neutral-500 block">Should Be in Drawer</span>
              <span className="text-white font-extrabold">
                {formatUsd(activeCashFlow.closingCashShouldBeUsd)}
              </span>
            </div>
          </div>

          <div>
            <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
              Cash Counted in Drawer (USD)
            </label>
            <input
              type="number"
              step="0.01"
              min="0"
              required
              value={closingCounted}
              onChange={(e) => {
                setClosingCounted(e.target.value);
                setEodError('');
              }}
              placeholder="0.00"
              className="w-full min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-white font-mono"
            />
          </div>

          {hasCounted && (
            <div
              className={`rounded-xl border px-3 py-2 flex items-center justify-between text-[13px] font-mono font-bold ${
                isEodShort
                  ? 'bg-rose-950/60 border-rose-700 text-rose-300'
                  : 'bg-emerald-950/50 border-emerald-700/70 text-emerald-300'
              }`}
            >
              <span>Difference ({eodDiffUsd >= 0 ? 'Over' : 'Short'})</span>
              <span>
                {eodDiffUsd >= 0 ? '+' : ''}
                {formatUsd(eodDiffUsd)}
              </span>
            </div>
          )}

          {isEodShort && (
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
                  setEodError('');
                }}
                placeholder="Explain cash shortage before closing..."
                className="w-full min-h-[40px] bg-neutral-950 border border-rose-700 rounded-xl px-3 text-white text-[13px]"
              />
            </div>
          )}

          {eodError && (
            <div className="text-[12px] font-bold text-rose-300 bg-rose-950/50 border border-rose-800 rounded-xl px-3 py-2">
              {eodError}
            </div>
          )}

          <button
            type="submit"
            className="w-full min-h-[42px] bg-amber-600 hover:bg-amber-500 text-white rounded-xl font-bold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Lock className="w-4 h-4" />
            <span>Close Day / End of Day (Z-Read)</span>
          </button>
        </form>
      )}

      <div className="space-y-2">
        <h2 className="text-[14px] font-bold text-white print:text-black">
          Shift History ({shifts.length})
        </h2>
        {shifts.length === 0 ? (
          <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 text-center text-[12px] text-neutral-400">
            <Clock className="w-6 h-6 mx-auto mb-1 text-neutral-500" />
            0 shifts recorded yet.
          </div>
        ) : (
          shifts.map((sh) => {
            const bDate = sh.businessDate || toLocalDateKey(sh.openedAt);
            const expected = Number(sh.expectedClosingCashUsd ?? sh.expectedCashUsd) || 0;
            const diff =
              sh.status === 'CLOSED'
                ? round2((Number(sh.closingCountedUsd) || 0) - expected)
                : 0;
            return (
              <div
                key={sh.id}
                className="bg-neutral-900 print:bg-white border border-neutral-800 print:border-neutral-300 rounded-xl p-3 flex items-center justify-between gap-2 text-[12px]"
              >
                <div>
                  <div className="font-bold text-white print:text-black">
                    {sh.cashierName} ·{' '}
                    <span className="font-mono text-neutral-300 print:text-black">{bDate}</span> ·{' '}
                    <span
                      className={
                        sh.status === 'OPEN'
                          ? 'text-emerald-400 print:text-black'
                          : 'text-neutral-400'
                      }
                    >
                      {sh.status}
                    </span>
                  </div>
                  <div className="text-neutral-400 print:text-neutral-700">
                    Open {formatUsd(sh.openingFloatUsd)} · Should Be {formatUsd(expected)}
                    {sh.shortageReason ? ` · Note: ${sh.shortageReason}` : ''}
                  </div>
                </div>
                <div className="text-right font-mono">
                  <div className="font-bold text-white print:text-black">
                    {formatUsd(sh.salesTotalUsd)}
                  </div>
                  {sh.status === 'CLOSED' && (
                    <div className={diff >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                      Diff: {diff >= 0 ? '+' : ''}
                      {formatUsd(diff)}
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

