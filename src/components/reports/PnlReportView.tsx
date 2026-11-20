import React, { useMemo, useState } from 'react';
import { BarChart3, Download, FileSpreadsheet, Printer } from 'lucide-react';
import { useRetail } from '../../context/RetailContext';
import { DEFAULT_CATEGORIES } from '../../types/retail';
import { downloadPnlToExcel } from '../../utils/excelExport';
import { computePnlReport } from '../../utils/financialReports';
import { formatUsd } from '../../utils/packUtils';
import { downloadPnlPdf } from '../../utils/pdfExport';
import { getMonthStartLocalDateKey, getTodayLocalDateKey } from '../../utils/stockReport';

interface PnlReportViewProps {
  embedded?: boolean;
}

export const PnlReportView: React.FC<PnlReportViewProps> = ({ embedded = false }) => {
  const { sales, expenses, products, departments, shopProfile } = useRetail();

  const [dateFrom, setDateFrom] = useState(getMonthStartLocalDateKey);
  const [dateTo, setDateTo] = useState(getTodayLocalDateKey);
  const [departmentFilter, setDepartmentFilter] = useState('ALL');

  const departmentOptions = useMemo(() => {
    const set = new Set<string>([
      ...departments.map((d) => d.name),
      ...products.map((p) => p.category || 'Other'),
      ...expenses.map((e) => e.category || 'Operations'),
      ...DEFAULT_CATEGORIES,
    ]);
    return Array.from(set).filter(Boolean).sort();
  }, [departments, products, expenses]);

  const pnl = useMemo(
    () =>
      computePnlReport({
        sales,
        expenses,
        products,
        dateFrom,
        dateTo,
        departmentFilter,
      }),
    [sales, expenses, products, dateFrom, dateTo, departmentFilter]
  );

  return (
    <div className="space-y-3">
      {/* Header & Exports */}
      <div className="print:hidden flex flex-wrap items-center justify-between gap-2">
        {!embedded ? (
          <div>
            <h1 className="text-[18px] font-bold text-white">Profit &amp; Loss Statement</h1>
            <p className="text-[12px] text-neutral-400">
              Sales, Cost of Goods Sold, Gross Profit %, and Approved Expenses grouped by Code + Name
            </p>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-emerald-400" />
            <h2 className="text-[15px] font-bold text-white">Profit &amp; Loss (P&amp;L)</h2>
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
            onClick={() => downloadPnlPdf(pnl, shopProfile)}
            className="min-h-[36px] px-3 bg-neutral-800 hover:bg-neutral-700 text-emerald-300 rounded-xl text-[12px] font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Save as PDF</span>
          </button>
          <button
            type="button"
            onClick={() => downloadPnlToExcel(pnl, shopProfile.shopName)}
            className="min-h-[36px] px-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-[12px] font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Save as Excel</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="print:hidden bg-neutral-900 border border-neutral-800 rounded-2xl p-3 grid grid-cols-1 sm:grid-cols-3 gap-2 text-[12px]">
        <div>
          <label className="text-[11px] text-neutral-400 block mb-1">Date From</label>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white font-mono"
          />
        </div>
        <div>
          <label className="text-[11px] text-neutral-400 block mb-1">Date To</label>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white font-mono"
          />
        </div>
        <div>
          <label className="text-[11px] text-neutral-400 block mb-1">Department / Category</label>
          <select
            value={departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value)}
            className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white"
          >
            <option value="ALL">All Departments</option>
            {departmentOptions.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Print-only Header */}
      <div className="hidden print:block border-b border-neutral-300 pb-2 text-black">
        <h1 className="text-[18px] font-bold">
          {shopProfile.shopName || 'Muso Pos'} — Profit &amp; Loss Statement
        </h1>
        <p className="text-[12px]">
          Period: {dateFrom || 'Start'} to {dateTo || 'Today'} · Department: {departmentFilter}
        </p>
      </div>

      {/* P&L Statement Card */}
      <div className="bg-neutral-900 print:bg-white border border-neutral-800 print:border-neutral-300 rounded-2xl p-4 space-y-3 text-[13px] print:text-black">
        <div className="space-y-2 border-b border-neutral-800 print:border-neutral-300 pb-3">
          <div className="flex items-center justify-between">
            <span className="text-neutral-200 print:text-black font-semibold">
              Sales (at Selling Price)
            </span>
            <span className="font-mono tabular-nums font-extrabold text-white print:text-black text-[15px]">
              {formatUsd(pnl.salesRevenue)}
            </span>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-neutral-400 print:text-neutral-700">
              Less: Cost of Goods Sold (at Cost Price)
            </span>
            <span className="font-mono tabular-nums text-neutral-300 print:text-black">
              ({formatUsd(pnl.cogs)})
            </span>
          </div>

          <div className="flex items-center justify-between bg-emerald-950/35 print:bg-neutral-100 border border-emerald-800/50 print:border-neutral-300 rounded-xl px-3 py-2">
            <div>
              <span className="font-bold text-white print:text-black">= Gross Profit</span>
              <span
                className={`ml-2 font-mono text-[11px] font-bold ${
                  pnl.grossProfitPct >= 0 ? 'text-emerald-400 print:text-black' : 'text-rose-400'
                }`}
              >
                GP {pnl.grossProfitPct.toFixed(1)}%
              </span>
            </div>
            <span
              className={`font-mono tabular-nums font-extrabold text-[15px] ${
                pnl.grossProfit >= 0 ? 'text-emerald-400 print:text-black' : 'text-rose-400'
              }`}
            >
              {formatUsd(pnl.grossProfit)}
            </span>
          </div>
        </div>

        {/* Less: Expenses (pulled live from Expenses grouped by Code + Name) */}
        <div className="space-y-2 border-b border-neutral-800 print:border-neutral-300 pb-3">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-bold uppercase tracking-wide text-neutral-400 print:text-neutral-700">
              Less: Expenses (Approved in Period)
            </span>
            <span className="text-[11px] text-neutral-500">Grouped by Code + Name</span>
          </div>

          {pnl.expenseGroups.length === 0 ? (
            <div className="text-[12px] text-neutral-500 py-2">
              0 approved expenses recorded for this period / department.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-[12px]">
                <thead>
                  <tr className="text-left text-neutral-400 print:text-neutral-700 border-b border-neutral-800 print:border-neutral-300">
                    <th className="py-1.5 pr-2">Code</th>
                    <th className="py-1.5 pr-2">Expense Name</th>
                    <th className="py-1.5 pr-2">Category</th>
                    <th className="py-1.5 pr-2 text-right">Count</th>
                    <th className="py-1.5 text-right">Total (USD)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-800/70 print:divide-neutral-200">
                  {pnl.expenseGroups.map((grp) => (
                    <tr key={`${grp.expenseCode}-${grp.expenseName}`}>
                      <td className="py-1.5 pr-2 font-mono font-bold text-emerald-400 print:text-black">
                        {grp.expenseCode}
                      </td>
                      <td className="py-1.5 pr-2 text-white print:text-black font-semibold">
                        {grp.expenseName}
                      </td>
                      <td className="py-1.5 pr-2 text-neutral-400 print:text-neutral-700">
                        {grp.category}
                      </td>
                      <td className="py-1.5 pr-2 text-right font-mono tabular-nums text-neutral-300 print:text-black">
                        {grp.count}
                      </td>
                      <td className="py-1.5 text-right font-mono tabular-nums font-bold text-rose-300 print:text-black">
                        {formatUsd(grp.totalUsd)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="flex items-center justify-between pt-1">
            <span className="font-bold text-neutral-200 print:text-black">Total Expenses</span>
            <span className="font-mono tabular-nums font-bold text-rose-400 print:text-black">
              ({formatUsd(pnl.totalExpenses)})
            </span>
          </div>
        </div>

        {/* Net Profit Before Tax */}
        <div
          className={`flex items-center justify-between rounded-xl px-3.5 py-3 border ${
            pnl.netProfitBeforeTax >= 0
              ? 'bg-emerald-950/40 border-emerald-700/70'
              : 'bg-rose-950/40 border-rose-700/70'
          } print:bg-neutral-100 print:border-neutral-400`}
        >
          <div>
            <span className="text-[15px] font-extrabold text-white print:text-black">
              = Net Profit Before Tax
            </span>
            <span
              className={`ml-2 font-mono text-[12px] font-bold ${
                pnl.netProfitBeforeTax >= 0 ? 'text-emerald-400 print:text-black' : 'text-rose-400'
              }`}
            >
              Net {pnl.netProfitPct.toFixed(1)}%
            </span>
          </div>
          <span
            className={`font-mono tabular-nums font-extrabold text-[18px] ${
              pnl.netProfitBeforeTax >= 0
                ? 'text-emerald-400 print:text-black'
                : 'text-rose-400 print:text-black'
            }`}
          >
            {formatUsd(pnl.netProfitBeforeTax)}
          </span>
        </div>
      </div>
    </div>
  );
};
