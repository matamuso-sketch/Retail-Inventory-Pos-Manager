import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Printer,
  Scale,
  Settings2,
} from 'lucide-react';
import { useRetail } from '../../context/RetailContext';
import { downloadBalanceSheetToExcel } from '../../utils/excelExport';
import { computeBalanceSheetReport } from '../../utils/financialReports';
import { formatUsd } from '../../utils/packUtils';
import { downloadBalanceSheetPdf } from '../../utils/pdfExport';
import { getTodayLocalDateKey } from '../../utils/stockReport';

interface BalanceSheetViewProps {
  embedded?: boolean;
}

export const BalanceSheetView: React.FC<BalanceSheetViewProps> = ({ embedded = false }) => {
  const {
    products,
    sales,
    customers,
    customerTransactions,
    suppliers,
    grns,
    supplierTransactions,
    stockwalks,
    stockAdjustments,
    departments,
    expenses,
    shopProfile,
    activePermissions,
    updateShopProfile,
  } = useRetail();

  const [asAtDate, setAsAtDate] = useState(getTodayLocalDateKey);
  const [showOpeningSetup, setShowOpeningSetup] = useState(false);

  const [openCash, setOpenCash] = useState(String(shopProfile.openingCashUsd ?? 0));
  const [openBank, setOpenBank] = useState(String(shopProfile.openingBankUsd ?? 0));
  const [openMobile, setOpenMobile] = useState(String(shopProfile.openingMobileMoneyUsd ?? 0));
  const [openCap, setOpenCap] = useState(String(shopProfile.openingCapitalUsd ?? 0));
  const [drawingsInput, setDrawingsInput] = useState(String(shopProfile.drawingsUsd ?? 0));
  const [setupSavedMsg, setSetupSavedMsg] = useState('');

  const bs = useMemo(
    () =>
      computeBalanceSheetReport({
        asAtDate,
        products,
        sales,
        customers,
        customerTransactions,
        suppliers,
        grns,
        supplierTransactions,
        stockwalks,
        stockAdjustments,
        departments,
        expenses,
        shopProfile,
      }),
    [
      asAtDate,
      products,
      sales,
      customers,
      customerTransactions,
      suppliers,
      grns,
      supplierTransactions,
      stockwalks,
      stockAdjustments,
      departments,
      expenses,
      shopProfile,
    ]
  );

  const handleSaveOpeningBalances = (e: React.FormEvent) => {
    e.preventDefault();
    updateShopProfile({
      openingCashUsd: Number(openCash) || 0,
      openingBankUsd: Number(openBank) || 0,
      openingMobileMoneyUsd: Number(openMobile) || 0,
      openingCapitalUsd: Number(openCap) || 0,
      drawingsUsd: Number(drawingsInput) || 0,
    });
    setSetupSavedMsg('Opening balances & drawings updated.');
  };

  return (
    <div className="space-y-3">
      {/* Header & Actions */}
      <div className="print:hidden flex flex-wrap items-center justify-between gap-2">
        {!embedded ? (
          <div>
            <h1 className="text-[18px] font-bold text-white">Balance Sheet</h1>
            <p className="text-[12px] text-neutral-400">
              Assets, Liabilities, Equity &amp; Accounting Balance Check as at selected date
            </p>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <Scale className="w-4 h-4 text-emerald-400" />
            <h2 className="text-[15px] font-bold text-white">Balance Sheet</h2>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => window.print()}
            className="min-h-[36px] px-3 bg-neutral-800 hover:bg-neutral-700 text-white rounded-xl text-[12px] font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print</span>
          </button>
          <button
            type="button"
            onClick={() => downloadBalanceSheetPdf(bs, shopProfile)}
            className="min-h-[36px] px-3 bg-neutral-800 hover:bg-neutral-700 text-emerald-300 rounded-xl text-[12px] font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Save as PDF</span>
          </button>
          <button
            type="button"
            onClick={() => downloadBalanceSheetToExcel(bs, shopProfile.shopName)}
            className="min-h-[36px] px-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-[12px] font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Save as Excel</span>
          </button>
        </div>
      </div>

      {/* Filter Bar & Balance Check */}
      <div className="print:hidden bg-neutral-900 border border-neutral-800 rounded-2xl p-3 flex flex-wrap items-end justify-between gap-2 text-[12px]">
        <div className="flex flex-wrap items-end gap-2">
          <div>
            <label className="text-[11px] text-neutral-400 block mb-1">As At Date</label>
            <input
              type="date"
              value={asAtDate}
              onChange={(e) => setAsAtDate(e.target.value)}
              className="min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white font-mono"
            />
          </div>
          {activePermissions.canManageSettings && (
            <button
              type="button"
              onClick={() => {
                setOpenCash(String(shopProfile.openingCashUsd ?? 0));
                setOpenBank(String(shopProfile.openingBankUsd ?? 0));
                setOpenMobile(String(shopProfile.openingMobileMoneyUsd ?? 0));
                setOpenCap(String(shopProfile.openingCapitalUsd ?? 0));
                setDrawingsInput(String(shopProfile.drawingsUsd ?? 0));
                setSetupSavedMsg('');
                setShowOpeningSetup((v) => !v);
              }}
              className="min-h-[38px] px-3 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 rounded-xl font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Settings2 className="w-3.5 h-3.5 text-emerald-400" />
              <span>Opening Capital &amp; Drawings</span>
            </button>
          )}
        </div>

        {/* Balance Status Indicator */}
        <div
          className={`px-3 py-2 rounded-xl border font-bold flex items-center gap-2 ${
            bs.isBalanced
              ? 'bg-emerald-950/60 border-emerald-600 text-emerald-300'
              : 'bg-rose-950/60 border-rose-600 text-rose-300'
          }`}
        >
          {bs.isBalanced ? (
            <>
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>BALANCED</span>
            </>
          ) : (
            <>
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>OUT OF BALANCE (Diff: {formatUsd(bs.difference)})</span>
            </>
          )}
        </div>
      </div>

      {/* Collapsible Opening Capital / Cash / Drawings Setup */}
      {showOpeningSetup && activePermissions.canManageSettings && (
        <form
          onSubmit={handleSaveOpeningBalances}
          className="print:hidden bg-neutral-900 border border-neutral-700 rounded-2xl p-3.5 space-y-2.5 text-[12px]"
        >
          <div className="font-bold text-white">Opening Balances, Capital &amp; Drawings</div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            <div>
              <label className="text-[11px] text-neutral-400 block mb-1">Opening Cash</label>
              <input
                type="number"
                step="0.01"
                value={openCash}
                onChange={(e) => setOpenCash(e.target.value)}
                className="w-full min-h-[36px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white font-mono"
              />
            </div>
            <div>
              <label className="text-[11px] text-neutral-400 block mb-1">Opening Bank</label>
              <input
                type="number"
                step="0.01"
                value={openBank}
                onChange={(e) => setOpenBank(e.target.value)}
                className="w-full min-h-[36px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white font-mono"
              />
            </div>
            <div>
              <label className="text-[11px] text-neutral-400 block mb-1">Opening Mobile Money</label>
              <input
                type="number"
                step="0.01"
                value={openMobile}
                onChange={(e) => setOpenMobile(e.target.value)}
                className="w-full min-h-[36px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white font-mono"
              />
            </div>
            <div>
              <label className="text-[11px] text-neutral-400 block mb-1">Opening Capital</label>
              <input
                type="number"
                step="0.01"
                value={openCap}
                onChange={(e) => setOpenCap(e.target.value)}
                className="w-full min-h-[36px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white font-mono"
              />
            </div>
            <div>
              <label className="text-[11px] text-neutral-400 block mb-1">Drawings</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={drawingsInput}
                onChange={(e) => setDrawingsInput(e.target.value)}
                className="w-full min-h-[36px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white font-mono"
              />
            </div>
          </div>
          <div className="flex items-center justify-between gap-2">
            {setupSavedMsg ? (
              <span className="text-emerald-400 font-semibold">{setupSavedMsg}</span>
            ) : (
              <span className="text-[11px] text-neutral-400">
                Set initial cash/bank/capital balances so Opening Assets = Opening Capital.
              </span>
            )}
            <button
              type="submit"
              className="min-h-[36px] px-4 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold cursor-pointer"
            >
              Save Balances
            </button>
          </div>
        </form>
      )}

      {/* Print-only Header */}
      <div className="hidden print:block border-b border-neutral-300 pb-2 text-black">
        <h1 className="text-[18px] font-bold">
          {shopProfile.shopName || 'Muso Pos'} — Balance Sheet
        </h1>
        <p className="text-[12px]">
          As At: {bs.asAtDate} · Status:{' '}
          {bs.isBalanced ? 'BALANCED' : `OUT OF BALANCE (${formatUsd(bs.difference)})`}
        </p>
      </div>

      {/* Balance Sheet Sections */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 text-[13px] print:text-black">
        {/* ASSETS */}
        <div className="bg-neutral-900 print:bg-white border border-neutral-800 print:border-neutral-300 rounded-2xl p-4 space-y-2.5">
          <div className="text-[13px] font-extrabold uppercase tracking-wide text-emerald-400 print:text-black border-b border-neutral-800 print:border-neutral-300 pb-2">
            Assets
          </div>
          <div className="space-y-2">
            <div className="flex justify-between">
              <span className="text-neutral-300 print:text-black">Cash on Hand</span>
              <span className="font-mono tabular-nums font-bold text-white print:text-black">
                {formatUsd(bs.cashOnHand)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-300 print:text-black">Bank</span>
              <span className="font-mono tabular-nums font-bold text-white print:text-black">
                {formatUsd(bs.bankBalance)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-300 print:text-black">Mobile Money</span>
              <span className="font-mono tabular-nums font-bold text-white print:text-black">
                {formatUsd(bs.mobileMoneyBalance)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-300 print:text-black">
                Stock at Cost (Closing Stock)
              </span>
              <span className="font-mono tabular-nums font-bold text-white print:text-black">
                {formatUsd(bs.stockAtCost)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-300 print:text-black">
                Customer Balances (what customers owe you)
              </span>
              <span className="font-mono tabular-nums font-bold text-emerald-300 print:text-black">
                {formatUsd(bs.customerBalances)}
              </span>
            </div>
          </div>

          <div className="flex justify-between items-center border-t border-neutral-800 print:border-neutral-400 pt-2.5 text-[15px]">
            <span className="font-extrabold text-white print:text-black">Total Assets</span>
            <span className="font-mono tabular-nums font-extrabold text-emerald-400 print:text-black">
              {formatUsd(bs.totalAssets)}
            </span>
          </div>
        </div>

        {/* LIABILITIES + EQUITY */}
        <div className="space-y-3">
          <div className="bg-neutral-900 print:bg-white border border-neutral-800 print:border-neutral-300 rounded-2xl p-4 space-y-2.5">
            <div className="text-[13px] font-extrabold uppercase tracking-wide text-amber-400 print:text-black border-b border-neutral-800 print:border-neutral-300 pb-2">
              Liabilities
            </div>
            <div className="space-y-2">
              <div className="flex justify-between">
                <span className="text-neutral-300 print:text-black">
                  Supplier Balances (what you owe suppliers)
                </span>
                <span className="font-mono tabular-nums font-bold text-amber-300 print:text-black">
                  {formatUsd(bs.supplierBalances)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-300 print:text-black">
                  Unpaid Expenses / Accruals
                </span>
                <span className="font-mono tabular-nums font-bold text-amber-300 print:text-black">
                  {formatUsd(bs.unpaidExpensesAccruals)}
                </span>
              </div>
            </div>
            <div className="flex justify-between items-center border-t border-neutral-800 print:border-neutral-400 pt-2.5 text-[14px]">
              <span className="font-extrabold text-white print:text-black">Total Liabilities</span>
              <span className="font-mono tabular-nums font-extrabold text-amber-400 print:text-black">
                {formatUsd(bs.totalLiabilities)}
              </span>
            </div>
          </div>

          <div className="bg-neutral-900 print:bg-white border border-neutral-800 print:border-neutral-300 rounded-2xl p-4 space-y-2.5">
            <div className="text-[13px] font-extrabold uppercase tracking-wide text-sky-400 print:text-black border-b border-neutral-800 print:border-neutral-300 pb-2">
              Equity
            </div>
            <div className="space-y-2">
              <div className="flex justify-between">
                <span className="text-neutral-300 print:text-black">Opening Capital</span>
                <span className="font-mono tabular-nums font-bold text-white print:text-black">
                  {formatUsd(bs.openingCapital)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-300 print:text-black">
                  Net Profit (from P&amp;L for period)
                </span>
                <span
                  className={`font-mono tabular-nums font-bold ${
                    bs.netProfitForPeriod >= 0 ? 'text-emerald-400 print:text-black' : 'text-rose-400'
                  }`}
                >
                  {formatUsd(bs.netProfitForPeriod)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-300 print:text-black">Less: Drawings</span>
                <span className="font-mono tabular-nums font-bold text-rose-300 print:text-black">
                  ({formatUsd(bs.drawings)})
                </span>
              </div>
            </div>
            <div className="flex justify-between items-center border-t border-neutral-800 print:border-neutral-400 pt-2.5 text-[14px]">
              <span className="font-extrabold text-white print:text-black">Total Equity</span>
              <span className="font-mono tabular-nums font-extrabold text-sky-400 print:text-black">
                {formatUsd(bs.totalEquity)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Equation Check Summary Row */}
      <div
        className={`rounded-2xl p-4 border flex flex-wrap items-center justify-between gap-2 text-[14px] ${
          bs.isBalanced
            ? 'bg-emerald-950/35 border-emerald-700/70'
            : 'bg-rose-950/35 border-rose-700/70'
        } print:bg-neutral-100 print:border-neutral-400 print:text-black`}
      >
        <div className="space-y-0.5">
          <div className="font-extrabold text-white print:text-black">
            Check: Total Assets ({formatUsd(bs.totalAssets)}) = Total Liabilities + Equity (
            {formatUsd(bs.totalLiabilitiesAndEquity)})
          </div>
          {!bs.isBalanced && (
            <div className="text-[12px] text-rose-300 print:text-black font-semibold">
              Difference: {formatUsd(bs.difference)} (Adjust Opening Capital / Opening Cash &amp; Bank balances in Settings or above to reconcile)
            </div>
          )}
        </div>
        <div
          className={`text-[15px] font-extrabold font-mono ${
            bs.isBalanced ? 'text-emerald-400 print:text-black' : 'text-rose-400 print:text-black'
          }`}
        >
          {bs.isBalanced ? 'BALANCED' : 'OUT OF BALANCE'}
        </div>
      </div>
    </div>
  );
};
