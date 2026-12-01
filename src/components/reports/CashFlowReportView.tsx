import React, { useMemo, useState } from 'react';
import { Banknote } from 'lucide-react';
import { useRetail } from '../../context/RetailContext';
import { DEFAULT_CATEGORIES } from '../../types/retail';
import { downloadCashFlowToCsv, downloadCashFlowToExcel } from '../../utils/excelExport';
import { computeCashFlowStatement } from '../../utils/financialReports';
import { formatUsd } from '../../utils/packUtils';
import { downloadCashFlowPdf } from '../../utils/pdfExport';
import { getMonthStartLocalDateKey, getTodayLocalDateKey } from '../../utils/stockReport';
import { ReportExportBar } from './ReportExportBar';

export const CashFlowReportView: React.FC = () => {
  const {
    shifts,
    sales,
    customerTransactions,
    grns,
    supplierTransactions,
    expenses,
    productionVariances,
    products,
    departments,
    shopProfile,
  } = useRetail();

  const [dateFrom, setDateFrom] = useState(getMonthStartLocalDateKey);
  const [dateTo, setDateTo] = useState(getTodayLocalDateKey);
  const [departmentFilter, setDepartmentFilter] = useState('ALL');

  const departmentOptions = useMemo(() => {
    const set = new Set<string>([
      ...departments.map((d) => d.name),
      ...products.map((p) => p.category || 'Other'),
      ...DEFAULT_CATEGORIES,
    ]);
    return Array.from(set).filter(Boolean).sort();
  }, [departments, products]);

  const cf = useMemo(
    () =>
      computeCashFlowStatement({
        dateFrom,
        dateTo,
        departmentFilter,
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
      dateFrom,
      dateTo,
      departmentFilter,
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

  return (
    <div className="space-y-3">
      <div className="print:hidden flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Banknote className="w-4 h-4 text-emerald-400" />
          <h2 className="text-[15px] font-bold text-white">Cash Flow Statement</h2>
        </div>

        <ReportExportBar
          onExportPdf={() => downloadCashFlowPdf(cf, shopProfile)}
          onExportExcel={() => downloadCashFlowToExcel(cf, shopProfile.shopName)}
          onExportCsv={() => downloadCashFlowToCsv(cf, shopProfile.shopName)}
        />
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
          <label className="text-[11px] text-neutral-400 block mb-1">Department</label>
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
      <div className="hidden print:block border-b border-black pb-2 text-black">
        <h1 className="text-[18px] font-bold">
          {shopProfile.shopName || 'Muso Pos'} — Cash Flow Statement
        </h1>
        <p className="text-[12px]">
          Period: {dateFrom || 'Start'} to {dateTo || 'Today'} · Department: {departmentFilter}
        </p>
      </div>

      {/* Cash Flow Statement Table Card */}
      <div className="bg-neutral-900 print:bg-white border border-neutral-800 print:border-neutral-300 rounded-2xl p-4 space-y-3 text-[13px] print:text-black">
        {/* Opening */}
        <div className="flex items-center justify-between bg-neutral-950 print:bg-neutral-100 border border-neutral-800 print:border-neutral-300 rounded-xl px-3 py-2.5">
          <div>
            <span className="font-bold text-white print:text-black">Opening Cash (from SOD)</span>
            <span className="block text-[11px] text-neutral-400 print:text-neutral-600 font-mono">
              Drawer: {formatUsd(cf.openingCashInDrawerUsd)} · Float/Change:{' '}
              {formatUsd(cf.openingFloatChangeUsd)}
            </span>
          </div>
          <span className="font-mono tabular-nums font-extrabold text-[15px] text-white print:text-black">
            {formatUsd(cf.openingCashUsd)}
          </span>
        </div>

        {/* Cash IN */}
        <div className="space-y-1.5 border-b border-neutral-800 print:border-neutral-300 pb-3">
          <div className="text-[11px] font-bold uppercase tracking-wide text-emerald-400 print:text-black">
            Cash IN
          </div>
          <div className="flex justify-between">
            <span className="text-neutral-300 print:text-black">Cash Sales</span>
            <span className="font-mono tabular-nums text-white print:text-black">
              {formatUsd(cf.cashSalesUsd)}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-neutral-300 print:text-black">EcoCash Sales</span>
            <span className="font-mono tabular-nums text-white print:text-black">
              {formatUsd(cf.ecoCashSalesUsd)}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-neutral-300 print:text-black">Bank / Card Sales</span>
            <span className="font-mono tabular-nums text-white print:text-black">
              {formatUsd(cf.bankSalesUsd)}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-neutral-300 print:text-black">Customer Debt Paid</span>
            <span className="font-mono tabular-nums text-white print:text-black">
              {formatUsd(cf.customerDebtPaidUsd)}
            </span>
          </div>
          <div className="flex justify-between pt-1.5 border-t border-neutral-800/80 print:border-neutral-300 font-bold">
            <span className="text-emerald-300 print:text-black">Total Cash IN</span>
            <span className="font-mono tabular-nums text-emerald-400 print:text-black">
              +{formatUsd(cf.totalCashInUsd)}
            </span>
          </div>
        </div>

        {/* Cash OUT */}
        <div className="space-y-1.5 border-b border-neutral-800 print:border-neutral-300 pb-3">
          <div className="text-[11px] font-bold uppercase tracking-wide text-rose-400 print:text-black">
            Cash OUT
          </div>
          <div className="flex justify-between">
            <span className="text-neutral-300 print:text-black">
              Supplier Payments (GRV &amp; Debt Paid)
            </span>
            <span className="font-mono tabular-nums text-neutral-200 print:text-black">
              ({formatUsd(cf.supplierPaymentsUsd)})
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-neutral-300 print:text-black">Expenses Paid</span>
            <span className="font-mono tabular-nums text-neutral-200 print:text-black">
              ({formatUsd(cf.expensesPaidUsd)})
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-neutral-300 print:text-black">
              Production Wastage / Variance
            </span>
            <span className="font-mono tabular-nums text-neutral-200 print:text-black">
              ({formatUsd(cf.productionWastageUsd)})
            </span>
          </div>
          <div className="flex justify-between pt-1.5 border-t border-neutral-800/80 print:border-neutral-300 font-bold">
            <span className="text-rose-300 print:text-black">Total Cash OUT</span>
            <span className="font-mono tabular-nums text-rose-400 print:text-black">
              ({formatUsd(cf.totalCashOutUsd)})
            </span>
          </div>
        </div>

        {/* Closing & EOD Comparison */}
        <div className="space-y-2">
          <div className="flex justify-between items-center font-bold">
            <span className="text-white print:text-black">Closing Cash (Should Be)</span>
            <span className="font-mono tabular-nums text-[15px] text-white print:text-black">
              {formatUsd(cf.closingCashShouldBeUsd)}
            </span>
          </div>

          <div className="flex justify-between items-center">
            <span className="text-neutral-300 print:text-black">
              {cf.hasClosedEod ? 'Cash Counted (from EOD)' : 'Cash Counted (EOD Pending)'}
            </span>
            <span className="font-mono tabular-nums font-bold text-white print:text-black">
              {cf.hasClosedEod ? formatUsd(cf.cashCountedUsd) : '-'}
            </span>
          </div>

          <div
            className={`flex justify-between items-center rounded-xl px-3.5 py-2.5 border font-bold ${
              !cf.hasClosedEod
                ? 'bg-neutral-950 border-neutral-800 text-neutral-400'
                : cf.differenceUsd < -0.009
                ? 'bg-rose-950/50 border-rose-700 text-rose-300'
                : 'bg-emerald-950/45 border-emerald-700/70 text-emerald-300'
            } print:bg-neutral-100 print:border-neutral-400 print:text-black`}
          >
            <span>
              Over / Short Difference (Matches EOD)
              {cf.hasClosedEod ? (cf.differenceUsd >= 0 ? ' · Over' : ' · Short') : ''}
            </span>
            <span className="font-mono tabular-nums text-[16px]">
              {cf.hasClosedEod
                ? `${cf.differenceUsd >= 0 ? '+' : ''}${formatUsd(cf.differenceUsd)}`
                : 'Pending EOD'}
            </span>
          </div>

          {cf.creditSalesUsd > 0 && (
            <div className="text-[11px] text-amber-300 print:text-black font-mono pt-1">
              Note: Credit Sales in period (not cash IN): {formatUsd(cf.creditSalesUsd)} · Total
              Shop Sales: {formatUsd(cf.totalSalesUsd)}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
