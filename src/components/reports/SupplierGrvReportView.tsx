import React, { useMemo, useState } from 'react';
import { PackageCheck, Scale } from 'lucide-react';
import { useRetail } from '../../context/RetailContext';
import { DEFAULT_CATEGORIES } from '../../types/retail';
import { computeSummarisedBalanceReport } from '../../utils/balancesReport';
import {
  downloadBalancesSummarisedToCsv,
  downloadBalancesSummarisedToExcel,
  downloadGrnToExcel,
} from '../../utils/excelExport';
import { formatUsd, round2 } from '../../utils/packUtils';
import { downloadBalancesSummarisedPdf, downloadGrnPdf } from '../../utils/pdfExport';
import {
  getMonthStartLocalDateKey,
  getTodayLocalDateKey,
  toLocalDateKey,
} from '../../utils/stockReport';
import { ReportExportBar } from './ReportExportBar';

type SupplierGrvTab = 'DEBT' | 'GRVS';

export const SupplierGrvReportView: React.FC = () => {
  const {
    suppliers,
    customers,
    sales,
    customerTransactions,
    grns,
    supplierTransactions,
    products,
    departments,
    shopProfile,
  } = useRetail();

  const [subTab, setSubTab] = useState<SupplierGrvTab>('DEBT');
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

  const productDeptMap = useMemo(() => {
    const map = new Map<string, string>();
    products.forEach((p) => map.set(p.id, (p.category || 'Other').trim().toLowerCase()));
    return map;
  }, [products]);

  const supplierSummary = useMemo(
    () =>
      computeSummarisedBalanceReport({
        entityType: 'SUPPLIER',
        customers,
        suppliers,
        sales,
        customerTransactions,
        grns,
        supplierTransactions,
        products,
        departmentFilter,
        dateFrom,
        dateTo,
      }),
    [
      customers,
      suppliers,
      sales,
      customerTransactions,
      grns,
      supplierTransactions,
      products,
      departmentFilter,
      dateFrom,
      dateTo,
    ]
  );

  const filteredGrns = useMemo(() => {
    const fromKey = dateFrom || '0000-01-01';
    const toKey = dateTo || '9999-12-31';
    const deptClean = departmentFilter.trim().toLowerCase();
    return grns.filter((g) => {
      const dk = toLocalDateKey(g.createdAt);
      if (dk < fromKey || dk > toKey) return false;
      if (deptClean !== 'all') {
        const hasDept = g.items.some(
          (it) => (productDeptMap.get(it.productId) || 'other') === deptClean
        );
        if (!hasDept) return false;
      }
      return true;
    });
  }, [grns, dateFrom, dateTo, departmentFilter, productDeptMap]);

  const grvTotals = useMemo(() => {
    const totalCost = round2(filteredGrns.reduce((s, g) => s + (Number(g.totalCostUsd) || 0), 0));
    const totalPaid = round2(filteredGrns.reduce((s, g) => s + (Number(g.paidUsd) || 0), 0));
    const totalCredit = round2(
      filteredGrns.reduce((s, g) => s + (Number(g.creditBalanceUsd) || 0), 0)
    );
    return { totalCost, totalPaid, totalCredit };
  }, [filteredGrns]);

  return (
    <div className="space-y-3">
      <div className="print:hidden flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <PackageCheck className="w-4 h-4 text-emerald-400" />
          <h2 className="text-[15px] font-bold text-white">Supplier &amp; GRV Report</h2>
        </div>

        <ReportExportBar
          onExportPdf={() => downloadBalancesSummarisedPdf(supplierSummary, shopProfile)}
          onExportExcel={() =>
            downloadBalancesSummarisedToExcel(supplierSummary, shopProfile.shopName || 'Muso Pos')
          }
          onExportCsv={() =>
            downloadBalancesSummarisedToCsv(supplierSummary, shopProfile.shopName || 'Muso Pos')
          }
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

      {/* Sub-tabs */}
      <div className="print:hidden grid grid-cols-2 gap-1 bg-neutral-900 p-1 rounded-xl border border-neutral-800">
        <button
          type="button"
          onClick={() => setSubTab('DEBT')}
          className={`min-h-[34px] rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
            subTab === 'DEBT' ? 'bg-emerald-600 text-white' : 'text-neutral-400 hover:text-white'
          }`}
        >
          <Scale className="w-3.5 h-3.5" />
          <span>Supplier Debt Balances ({supplierSummary.rows.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('GRVS')}
          className={`min-h-[34px] rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
            subTab === 'GRVS' ? 'bg-emerald-600 text-white' : 'text-neutral-400 hover:text-white'
          }`}
        >
          <PackageCheck className="w-3.5 h-3.5" />
          <span>GRV Receipts ({filteredGrns.length})</span>
        </button>
      </div>

      {subTab === 'DEBT' && (
        <div className="bg-neutral-900 print:bg-white border border-neutral-800 print:border-black rounded-2xl overflow-x-auto">
          <table className="w-full text-left text-[12px] print:text-black">
            <thead className="bg-neutral-950 print:bg-neutral-100 text-neutral-400 print:text-black border-b border-neutral-800 print:border-black">
              <tr>
                <th className="py-2.5 px-3">Supplier</th>
                <th className="py-2.5 px-3 text-right">Opening</th>
                <th className="py-2.5 px-3 text-right">GRVs (+)</th>
                <th className="py-2.5 px-3 text-right">Paid (-)</th>
                <th className="py-2.5 px-3 text-right">Closing Debt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-800 print:divide-neutral-300 font-mono">
              {supplierSummary.rows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 px-3 text-center font-sans text-neutral-400">
                    No suppliers match this filter.
                  </td>
                </tr>
              ) : (
                supplierSummary.rows.map((row) => (
                  <tr key={row.entityId} className="hover:bg-neutral-800/40">
                    <td className="py-2 px-3 font-sans">
                      <div className="font-bold text-white print:text-black">{row.entityName}</div>
                      {row.phone && (
                        <div className="text-[11px] text-neutral-400 font-mono">{row.phone}</div>
                      )}
                    </td>
                    <td className="py-2 px-3 text-right">{formatUsd(row.openingBalance)}</td>
                    <td className="py-2 px-3 text-right text-amber-400 print:text-black">
                      {formatUsd(row.totalIn)}
                    </td>
                    <td className="py-2 px-3 text-right text-emerald-400 print:text-black">
                      {formatUsd(row.totalOut)}
                    </td>
                    <td className="py-2 px-3 text-right font-bold text-white print:text-black">
                      {formatUsd(row.closingBalance)}
                    </td>
                  </tr>
                ))
              )}
              {supplierSummary.rows.length > 0 && (
                <tr className="bg-neutral-950 print:bg-neutral-100 font-extrabold border-t-2 border-neutral-700 print:border-black">
                  <td className="py-2.5 px-3 font-sans text-white print:text-black">TOTAL</td>
                  <td className="py-2.5 px-3 text-right">
                    {formatUsd(supplierSummary.totals.openingBalance)}
                  </td>
                  <td className="py-2.5 px-3 text-right text-amber-400 print:text-black">
                    {formatUsd(supplierSummary.totals.totalIn)}
                  </td>
                  <td className="py-2.5 px-3 text-right text-emerald-400 print:text-black">
                    {formatUsd(supplierSummary.totals.totalOut)}
                  </td>
                  <td className="py-2.5 px-3 text-right text-emerald-400 print:text-black">
                    {formatUsd(supplierSummary.totals.closingBalance)}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {subTab === 'GRVS' && (
        <div className="space-y-2.5">
          <div className="grid grid-cols-3 gap-2 text-[12px]">
            <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-2.5">
              <span className="text-[11px] text-neutral-400 block">GRV Total Cost</span>
              <span className="text-[15px] font-extrabold font-mono text-white">
                {formatUsd(grvTotals.totalCost)}
              </span>
            </div>
            <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-2.5">
              <span className="text-[11px] text-neutral-400 block">Paid at Receipt</span>
              <span className="text-[15px] font-extrabold font-mono text-emerald-400">
                {formatUsd(grvTotals.totalPaid)}
              </span>
            </div>
            <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-2.5">
              <span className="text-[11px] text-neutral-400 block">Credit Balance</span>
              <span className="text-[15px] font-extrabold font-mono text-amber-400">
                {formatUsd(grvTotals.totalCredit)}
              </span>
            </div>
          </div>

          <div className="space-y-1.5">
            {filteredGrns.length === 0 ? (
              <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 text-center text-[12px] text-neutral-400">
                No GRV receipts match this date range / department.
              </div>
            ) : (
              filteredGrns.map((grn) => (
                <div
                  key={grn.id}
                  className="bg-neutral-900 border border-neutral-800 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 text-[12px]"
                >
                  <div>
                    <div className="font-mono font-bold text-white">
                      {grn.grnNumber}{' '}
                      <span className="font-sans font-semibold text-emerald-400">
                        · {grn.supplierName}
                      </span>
                    </div>
                    <div className="text-neutral-400">
                      {new Date(grn.createdAt).toLocaleString()} · {grn.items.length} items ·{' '}
                      {grn.paymentType}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-extrabold text-white text-[14px]">
                      {formatUsd(grn.totalCostUsd)}
                    </span>
                    <button
                      type="button"
                      onClick={() => downloadGrnPdf(grn, shopProfile, products)}
                      className="h-7 px-2 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-[11px] font-bold cursor-pointer"
                    >
                      PDF
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadGrnToExcel(grn, shopProfile.shopName, products)}
                      className="h-7 px-2 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-[11px] font-bold cursor-pointer"
                    >
                      Excel
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
