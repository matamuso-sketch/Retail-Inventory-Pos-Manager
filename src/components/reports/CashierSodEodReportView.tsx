import React, { useMemo, useState } from 'react';
import { Clock } from 'lucide-react';
import { useRetail } from '../../context/RetailContext';
import { DEFAULT_CATEGORIES } from '../../types/retail';
import {
  downloadCashierSodEodToCsv,
  downloadCashierSodEodToExcel,
} from '../../utils/excelExport';
import { formatUsd, round2 } from '../../utils/packUtils';
import { downloadCashierSodEodPdf } from '../../utils/pdfExport';
import {
  getMonthStartLocalDateKey,
  getTodayLocalDateKey,
  toLocalDateKey,
} from '../../utils/stockReport';
import { ReportExportBar } from './ReportExportBar';

export const CashierSodEodReportView: React.FC = () => {
  const { shifts, sales, staffUsers, products, departments, shopProfile } = useRetail();

  const [dateFrom, setDateFrom] = useState(getMonthStartLocalDateKey);
  const [dateTo, setDateTo] = useState(getTodayLocalDateKey);
  const [departmentFilter, setDepartmentFilter] = useState('ALL');
  const [cashierFilter, setCashierFilter] = useState('ALL');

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

  const filteredSalesForDept = useMemo(() => {
    if (departmentFilter === 'ALL') return sales;
    const target = departmentFilter.trim().toLowerCase();
    return sales
      .map((s) => {
        const matchingItems = s.items.filter(
          (it) => (productDeptMap.get(it.productId) || 'other') === target
        );
        if (matchingItems.length === 0) return null;
        const total = round2(matchingItems.reduce((sum, it) => sum + (Number(it.lineTotal) || 0), 0));
        return { ...s, items: matchingItems, totalUsd: total };
      })
      .filter((s): s is NonNullable<typeof s> => Boolean(s));
  }, [sales, departmentFilter, productDeptMap]);

  const filteredShifts = useMemo(() => {
    const fromKey = dateFrom || '0000-01-01';
    const toKey = dateTo || '9999-12-31';
    return shifts.filter((sh) => {
      const dk = sh.businessDate || toLocalDateKey(sh.openedAt);
      if (dk < fromKey || dk > toKey) return false;
      if (cashierFilter !== 'ALL' && sh.cashierId !== cashierFilter) return false;
      if (departmentFilter !== 'ALL') {
        const hasDeptSales = filteredSalesForDept.some((s) => s.shiftId === sh.id);
        if (!hasDeptSales) return false;
      }
      return true;
    });
  }, [shifts, dateFrom, dateTo, cashierFilter, departmentFilter, filteredSalesForDept]);

  const summary = useMemo(() => {
    const totalOpen = round2(filteredShifts.reduce((s, sh) => s + sh.openingFloatUsd, 0));
    const totalSales = round2(
      filteredShifts.reduce((s, sh) => {
        const shiftSales = filteredSalesForDept
          .filter((sl) => sl.shiftId === sh.id)
          .reduce((acc, sl) => acc + (Number(sl.totalUsd) || 0), 0);
        return s + (departmentFilter === 'ALL' ? shiftSales || sh.salesTotalUsd : shiftSales);
      }, 0)
    );
    const totalDiff = round2(
      filteredShifts.reduce((s, sh) => {
        if (sh.status !== 'CLOSED') return s;
        const expected = Number(sh.expectedClosingCashUsd ?? sh.expectedCashUsd) || 0;
        return s + ((Number(sh.closingCountedUsd) || 0) - expected);
      }, 0)
    );
    return { totalOpen, totalSales, totalDiff };
  }, [filteredShifts, filteredSalesForDept, departmentFilter]);

  return (
    <div className="space-y-3">
      <div className="print:hidden flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Clock className="w-4 h-4 text-emerald-400" />
          <h2 className="text-[15px] font-bold text-white">Cashier / SOD-EOD Report</h2>
        </div>

        <ReportExportBar
          onExportPdf={() =>
            downloadCashierSodEodPdf({
              shifts: filteredShifts,
              sales: filteredSalesForDept,
              dateFrom,
              dateTo,
              shopProfile,
            })
          }
          onExportExcel={() =>
            downloadCashierSodEodToExcel({
              shifts: filteredShifts,
              sales: filteredSalesForDept,
              dateFrom,
              dateTo,
              shopName: shopProfile.shopName,
            })
          }
          onExportCsv={() =>
            downloadCashierSodEodToCsv({
              shifts: filteredShifts,
              sales: filteredSalesForDept,
              dateFrom,
              dateTo,
              shopName: shopProfile.shopName,
            })
          }
        />
      </div>

      {/* Filters */}
      <div className="print:hidden bg-neutral-900 border border-neutral-800 rounded-2xl p-3 grid grid-cols-1 sm:grid-cols-4 gap-2 text-[12px]">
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
        <div>
          <label className="text-[11px] text-neutral-400 block mb-1">Cashier</label>
          <select
            value={cashierFilter}
            onChange={(e) => setCashierFilter(e.target.value)}
            className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white"
          >
            <option value="ALL">All Staff</option>
            {staffUsers.map((u) => (
              <option key={u.id} value={u.id}>
                {u.displayName}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-3 gap-2 text-[12px]">
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-2.5">
          <span className="text-[11px] text-neutral-400 block">Shifts</span>
          <span className="text-[16px] font-extrabold font-mono text-white">
            {filteredShifts.length}
          </span>
        </div>
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-2.5">
          <span className="text-[11px] text-neutral-400 block">Total Sales</span>
          <span className="text-[16px] font-extrabold font-mono text-emerald-400">
            {formatUsd(summary.totalSales)}
          </span>
        </div>
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-2.5">
          <span className="text-[11px] text-neutral-400 block">Net Over/Short</span>
          <span
            className={`text-[16px] font-extrabold font-mono ${
              summary.totalDiff < -0.009 ? 'text-rose-400' : 'text-emerald-400'
            }`}
          >
            {summary.totalDiff >= 0 ? '+' : ''}
            {formatUsd(summary.totalDiff)}
          </span>
        </div>
      </div>

      {/* Table */}
      <div className="bg-neutral-900 print:bg-white border border-neutral-800 print:border-black rounded-2xl overflow-x-auto">
        <table className="w-full text-left text-[12px] print:text-black">
          <thead className="bg-neutral-950 print:bg-neutral-100 text-neutral-400 print:text-black border-b border-neutral-800 print:border-black">
            <tr>
              <th className="py-2.5 px-3 whitespace-nowrap">Date</th>
              <th className="py-2.5 px-3 whitespace-nowrap">Opened By</th>
              <th className="py-2.5 px-3 text-right whitespace-nowrap">Open Cash</th>
              <th className="py-2.5 px-3 text-right whitespace-nowrap">Sales</th>
              <th className="py-2.5 px-3 text-right whitespace-nowrap">Should Be</th>
              <th className="py-2.5 px-3 text-right whitespace-nowrap">Counted</th>
              <th className="py-2.5 px-3 text-right whitespace-nowrap">Diff</th>
              <th className="py-2.5 px-3 whitespace-nowrap">Status / Note</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-800 print:divide-neutral-300 font-mono">
            {filteredShifts.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-6 px-3 text-center font-sans text-neutral-400">
                  No shifts recorded for this filter.
                </td>
              </tr>
            ) : (
              filteredShifts.map((sh) => {
                const shiftSales = filteredSalesForDept
                  .filter((sl) => sl.shiftId === sh.id)
                  .reduce((acc, sl) => acc + (Number(sl.totalUsd) || 0), 0);
                const salesDisp =
                  departmentFilter === 'ALL' ? shiftSales || sh.salesTotalUsd : shiftSales;
                const expected = Number(sh.expectedClosingCashUsd ?? sh.expectedCashUsd) || 0;
                const diff =
                  sh.status === 'CLOSED'
                    ? round2((Number(sh.closingCountedUsd) || 0) - expected)
                    : 0;
                return (
                  <tr key={sh.id} className="hover:bg-neutral-800/40">
                    <td className="py-2 px-3 whitespace-nowrap">
                      {sh.businessDate || toLocalDateKey(sh.openedAt)}
                    </td>
                    <td className="py-2 px-3 font-sans text-white print:text-black">
                      <div className="font-bold">{sh.cashierName}</div>
                      {sh.closedBy && (
                        <div className="text-[10px] text-neutral-400">Closed: {sh.closedBy}</div>
                      )}
                    </td>
                    <td className="py-2 px-3 text-right whitespace-nowrap">
                      {formatUsd(sh.openingFloatUsd)}
                    </td>
                    <td className="py-2 px-3 text-right text-emerald-400 print:text-black whitespace-nowrap">
                      {formatUsd(salesDisp)}
                    </td>
                    <td className="py-2 px-3 text-right whitespace-nowrap">
                      {formatUsd(expected)}
                    </td>
                    <td className="py-2 px-3 text-right whitespace-nowrap">
                      {sh.status === 'CLOSED' ? formatUsd(sh.closingCountedUsd) : '-'}
                    </td>
                    <td
                      className={`py-2 px-3 text-right font-bold whitespace-nowrap ${
                        sh.status !== 'CLOSED'
                          ? 'text-neutral-500'
                          : diff < -0.009
                          ? 'text-rose-400'
                          : 'text-emerald-400'
                      }`}
                    >
                      {sh.status === 'CLOSED'
                        ? `${diff >= 0 ? '+' : ''}${formatUsd(diff)}`
                        : '-'}
                    </td>
                    <td className="py-2 px-3 font-sans">
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${
                          sh.status === 'OPEN'
                            ? 'bg-emerald-950/60 text-emerald-300 border border-emerald-700/60'
                            : 'bg-neutral-800 text-neutral-300'
                        }`}
                      >
                        {sh.status}
                      </span>
                      {sh.shortageReason && (
                        <div className="text-[11px] text-rose-300 mt-0.5">{sh.shortageReason}</div>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
