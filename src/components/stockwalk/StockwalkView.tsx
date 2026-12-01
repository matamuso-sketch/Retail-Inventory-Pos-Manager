import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Package,
} from 'lucide-react';
import { useRetail } from '../../context/RetailContext';
import { formatUsd, normalizeUomDisplay, round2 } from '../../utils/packUtils';
import { downloadStockReportToCsv, downloadStockReportToExcel } from '../../utils/excelExport';
import { downloadStockReportPdf } from '../../utils/pdfExport';
import {
  computeStockReport,
  getMonthStartLocalDateKey,
  getTodayLocalDateKey,
  StockReportGroupBy,
  toLocalDateKey,
} from '../../utils/stockReport';
import { ReportExportBar } from '../reports/ReportExportBar';

type StockwalkSubTab = 'MOVEMENT' | 'STOCK_LIST' | 'LOW_STOCK';
type AdjustmentSourceFilter = 'ALL' | 'MANUAL' | 'PRODUCTION' | 'STOCKTAKE';

interface StockwalkViewProps {
  embedded?: boolean;
}

export const StockwalkView: React.FC<StockwalkViewProps> = ({ embedded = false }) => {
  const {
    products,
    suppliers,
    departments: configuredDepartments,
    sales,
    grns,
    stockwalks,
    stockAdjustments,
    productionVariances,
    shopProfile,
  } = useRetail();

  const supplierNameById = useMemo(() => {
    const map = new Map<string, string>();
    suppliers.forEach((s) => map.set(s.id, s.name));
    return map;
  }, [suppliers]);

  const [subTab, setSubTab] = useState<StockwalkSubTab>('MOVEMENT');
  const [dateFrom, setDateFrom] = useState(getMonthStartLocalDateKey);
  const [dateTo, setDateTo] = useState(getTodayLocalDateKey);
  const [departmentFilter, setDepartmentFilter] = useState('ALL');
  const [subDepartmentFilter, setSubDepartmentFilter] = useState('ALL');
  const [groupBy, setGroupBy] = useState<StockReportGroupBy>('DEPARTMENT');
  const [adjSourceFilter, setAdjSourceFilter] = useState<AdjustmentSourceFilter>('ALL');

  const normalizedRange = useMemo(() => {
    if (dateFrom && dateTo && dateFrom > dateTo) {
      return { from: dateTo, to: dateFrom };
    }
    return { from: dateFrom, to: dateTo };
  }, [dateFrom, dateTo]);

  const { rows, totals, departments, subDepartments } = useMemo(
    () =>
      computeStockReport({
        products,
        sales,
        grns,
        stockwalks,
        stockAdjustments,
        productionVariances,
        configuredDepartments,
        dateFrom: normalizedRange.from,
        dateTo: normalizedRange.to,
        departmentFilter,
        subDepartmentFilter,
        groupBy,
      }),
    [
      products,
      sales,
      grns,
      stockwalks,
      stockAdjustments,
      productionVariances,
      configuredDepartments,
      normalizedRange,
      departmentFilter,
      subDepartmentFilter,
      groupBy,
    ]
  );

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      if (departmentFilter !== 'ALL' && (p.category || 'Other') !== departmentFilter) {
        return false;
      }
      if (subDepartmentFilter !== 'ALL') {
        const subVal = (p.subCategory || '').trim() || 'General';
        if (subDepartmentFilter === 'GENERAL') {
          if (subVal !== 'General') return false;
        } else if (subVal !== subDepartmentFilter) {
          return false;
        }
      }
      return true;
    });
  }, [products, departmentFilter, subDepartmentFilter]);

  const lowStockProducts = useMemo(
    () => filteredProducts.filter((p) => p.stockUnits <= p.reorderLevel),
    [filteredProducts]
  );

  const summaryStats = useMemo(() => {
    const totalUnits = filteredProducts.reduce((s, p) => s + p.stockUnits, 0);
    const totalCostValue = round2(
      filteredProducts.reduce((s, p) => s + p.stockUnits * p.unitCost, 0)
    );
    const totalSellingValue = round2(
      filteredProducts.reduce((s, p) => s + p.stockUnits * p.sellingPrice, 0)
    );
    return {
      productCount: filteredProducts.length,
      totalUnits,
      totalCostValue,
      totalSellingValue,
      lowStockCount: lowStockProducts.length,
    };
  }, [filteredProducts, lowStockProducts.length]);

  const periodAdjustments = useMemo(() => {
    interface UnifiedPeriodAdj {
      id: string;
      productName: string;
      category: string;
      subCategory?: string;
      reason: string;
      qtyDeltaUnits: number;
      valueUsd: number;
      recordedBy: string;
      createdAt: string;
      source: 'MANUAL' | 'PRODUCTION' | 'STOCKTAKE';
      badgeLabel: string;
    }

    const combined: UnifiedPeriodAdj[] = [];

    stockAdjustments.forEach((a) => {
      const src: 'MANUAL' | 'PRODUCTION' | 'STOCKTAKE' =
        a.source === 'PRODUCTION' || a.reason.startsWith('Production -')
          ? 'PRODUCTION'
          : a.source === 'STOCKTAKE'
          ? 'STOCKTAKE'
          : 'MANUAL';
      combined.push({
        id: a.id,
        productName: a.productName,
        category: a.category || 'Other',
        subCategory: a.subCategory,
        reason: a.reason,
        qtyDeltaUnits: a.qtyDeltaUnits,
        valueUsd: a.valueUsd,
        recordedBy: a.recordedBy,
        createdAt: a.createdAt,
        source: src,
        badgeLabel:
          src === 'PRODUCTION' ? 'Production' : src === 'STOCKTAKE' ? 'Stocktake' : 'Manual',
      });
    });

    productionVariances.forEach((pv) => {
      const src: 'MANUAL' | 'PRODUCTION' = pv.batchId ? 'PRODUCTION' : 'MANUAL';
      combined.push({
        id: `pv-${pv.id}`,
        productName: pv.productName,
        category: pv.department || 'Other',
        subCategory: pv.subDepartment,
        reason: pv.notes ? `${pv.reason} (${pv.notes})` : pv.reason,
        qtyDeltaUnits: pv.qtyVariance,
        valueUsd: pv.costVarianceUsd,
        recordedBy: pv.recordedBy,
        createdAt: pv.createdAt,
        source: src,
        badgeLabel: pv.batchId ? 'Prod Variance' : 'Manual Variance',
      });
    });

    stockwalks.forEach((sw) => {
      sw.items.forEach((it) => {
        if (it.varianceUnits === 0 && Math.abs(it.varianceValueUsd) < 0.01) return;
        combined.push({
          id: `sw-${sw.id}-${it.productId}`,
          productName: it.productName,
          category: it.category || 'Other',
          subCategory: it.subCategory,
          reason: `Stocktake: ${sw.title}`,
          qtyDeltaUnits: it.varianceUnits,
          valueUsd: it.varianceValueUsd,
          recordedBy: sw.createdBy,
          createdAt: sw.createdAt,
          source: 'STOCKTAKE',
          badgeLabel: 'Stocktake',
        });
      });
    });

    return combined
      .filter((item) => {
        const k = toLocalDateKey(item.createdAt);
        if (normalizedRange.from && k < normalizedRange.from) return false;
        if (normalizedRange.to && k > normalizedRange.to) return false;
        if (departmentFilter !== 'ALL' && item.category !== departmentFilter) {
          return false;
        }
        if (subDepartmentFilter !== 'ALL') {
          const subVal = (item.subCategory || '').trim() || 'General';
          if (subDepartmentFilter === 'GENERAL') {
            if (subVal !== 'General') return false;
          } else if (subVal !== subDepartmentFilter) {
            return false;
          }
        }
        if (adjSourceFilter !== 'ALL' && item.source !== adjSourceFilter) {
          return false;
        }
        return true;
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [
    stockAdjustments,
    productionVariances,
    stockwalks,
    normalizedRange,
    departmentFilter,
    subDepartmentFilter,
    adjSourceFilter,
  ]);

  const formatSignedUsd = (val: number): string => {
    if (val > 0) return `+${formatUsd(val)}`;
    return formatUsd(val);
  };

  return (
    <div className="space-y-3">
      {/* Read-Only Screen Header */}
      {!embedded && (
        <div className="print:hidden">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h1 className="text-[18px] font-bold text-white">Stockwalk</h1>
              <p className="text-[12px] text-neutral-400">
                Read-only stock valuation, current stock list, low stock alerts &amp; stock movement
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-lg bg-neutral-900 border border-neutral-700 text-[11px] font-bold text-neutral-300">
              Read-Only
            </span>
          </div>
        </div>
      )}

      {/* Print-Only Header */}
      <div className="hidden print:block border-b border-neutral-400 pb-2 mb-3 text-black">
        <div className="text-[18px] font-extrabold">
          {shopProfile.shopName || 'Muso Pos'} — Stockwalk
        </div>
        <div className="text-[12px] text-neutral-700 mt-0.5">
          Period: {normalizedRange.from || 'Start'} to {normalizedRange.to || 'Today'} · Department:{' '}
          {departmentFilter === 'ALL' ? 'All Departments' : departmentFilter}
          {subDepartmentFilter !== 'ALL'
            ? ` · Sub-Department: ${
                subDepartmentFilter === 'GENERAL' ? 'General / Unassigned' : subDepartmentFilter
              }`
            : ''}{' '}
          · View: {groupBy === 'DEPARTMENT' ? 'By Department' : 'By Sub-Department'} · Printed:{' '}
          {new Date().toLocaleString()}
        </div>
      </div>

      {/* Read-Only Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <div className="bg-neutral-900 print:bg-white border border-neutral-800 print:border-neutral-300 rounded-xl p-2.5">
          <span className="text-[11px] text-neutral-400 print:text-neutral-600 block">
            Current Stock Value
          </span>
          <span className="text-[16px] font-extrabold font-mono text-emerald-400 print:text-black block mt-0.5">
            {formatUsd(summaryStats.totalCostValue)}
          </span>
          <span className="text-[10px] text-neutral-500">
            Retail: {formatUsd(summaryStats.totalSellingValue)}
          </span>
        </div>

        <div className="bg-neutral-900 print:bg-white border border-neutral-800 print:border-neutral-300 rounded-xl p-2.5">
          <span className="text-[11px] text-neutral-400 print:text-neutral-600 block">
            Items / Units on Hand
          </span>
          <span className="text-[16px] font-extrabold font-mono text-white print:text-black block mt-0.5">
            {summaryStats.totalUnits}u
          </span>
          <span className="text-[10px] text-neutral-500">
            {summaryStats.productCount} products
          </span>
        </div>

        <div className="bg-neutral-900 print:bg-white border border-neutral-800 print:border-neutral-300 rounded-xl p-2.5">
          <span className="text-[11px] text-neutral-400 print:text-neutral-600 block">
            Low Stock Alerts
          </span>
          <span
            className={`text-[16px] font-extrabold font-mono block mt-0.5 ${
              summaryStats.lowStockCount > 0 ? 'text-amber-400 print:text-black' : 'text-emerald-400'
            }`}
          >
            {summaryStats.lowStockCount}
          </span>
          <span className="text-[10px] text-neutral-500">At or below reorder</span>
        </div>

        <div className="bg-neutral-900 print:bg-white border border-neutral-800 print:border-neutral-300 rounded-xl p-2.5">
          <span className="text-[11px] text-neutral-400 print:text-neutral-600 block">
            Period Gross Profit %
          </span>
          <span className="text-[16px] font-extrabold font-mono text-white print:text-black block mt-0.5">
            {totals.grossProfitPct.toFixed(1)}%
          </span>
          <span className="text-[10px] text-neutral-500">
            Sales: {formatUsd(totals.salesSelling)}
          </span>
        </div>
      </div>

      {/* Filters & Read-Only Export / Print / Share Bar */}
      <div className="print:hidden bg-neutral-900 border border-neutral-800 rounded-2xl p-3 space-y-2.5 text-[12px]">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
          <div>
            <label className="text-[11px] text-neutral-400 font-semibold block mb-1">
              Date From
            </label>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white font-mono"
            />
          </div>

          <div>
            <label className="text-[11px] text-neutral-400 font-semibold block mb-1">
              Date To
            </label>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white font-mono"
            />
          </div>

          <div>
            <label className="text-[11px] text-neutral-400 font-semibold block mb-1">
              Department
            </label>
            <select
              value={departmentFilter}
              onChange={(e) => {
                setDepartmentFilter(e.target.value);
                setSubDepartmentFilter('ALL');
              }}
              className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white"
            >
              <option value="ALL">All Departments</option>
              {departments.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-[11px] text-neutral-400 font-semibold block mb-1">
              Sub-Department
            </label>
            <select
              value={subDepartmentFilter}
              onChange={(e) => setSubDepartmentFilter(e.target.value)}
              className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white"
            >
              <option value="ALL">All Sub-Departments</option>
              <option value="GENERAL">General / None</option>
              {subDepartments.map((sub) => (
                <option key={sub} value={sub}>
                  {sub}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="space-y-2.5 pt-1.5 border-t border-neutral-800">
          <div className="inline-flex bg-neutral-950 border border-neutral-800 rounded-xl p-0.5">
            <button
              type="button"
              onClick={() => setGroupBy('DEPARTMENT')}
              className={`min-h-[32px] px-2.5 rounded-lg text-[11px] font-bold cursor-pointer ${
                groupBy === 'DEPARTMENT'
                  ? 'bg-emerald-600 text-white'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              By Department
            </button>
            <button
              type="button"
              onClick={() => setGroupBy('SUB_DEPARTMENT')}
              className={`min-h-[32px] px-2.5 rounded-lg text-[11px] font-bold cursor-pointer ${
                groupBy === 'SUB_DEPARTMENT'
                  ? 'bg-emerald-600 text-white'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              By Sub-Department
            </button>
          </div>

          <ReportExportBar
            onExportPdf={() =>
              downloadStockReportPdf({
                rows,
                totals,
                filteredProducts,
                lowStockProducts,
                dateFrom: normalizedRange.from,
                dateTo: normalizedRange.to,
                groupByLabel:
                  groupBy === 'SUB_DEPARTMENT' ? 'Department > Sub-Department' : 'Department',
                departmentFilter,
                shopProfile,
              })
            }
            onExportExcel={() =>
              downloadStockReportToExcel(
                rows,
                totals,
                normalizedRange.from,
                normalizedRange.to,
                shopProfile.shopName,
                groupBy === 'SUB_DEPARTMENT' ? 'Department > Sub-Department' : 'Department',
                filteredProducts
              )
            }
            onExportCsv={() =>
              downloadStockReportToCsv(
                rows,
                totals,
                normalizedRange.from,
                normalizedRange.to,
                shopProfile.shopName,
                groupBy === 'SUB_DEPARTMENT' ? 'Department > Sub-Department' : 'Department'
              )
            }
          />
        </div>
      </div>

      {/* View Switcher: Stock Movement / Current Stock List / Low Stock Alerts */}
      <div className="print:hidden grid grid-cols-3 gap-1 bg-neutral-900 p-1 rounded-xl border border-neutral-800">
        {(
          [
            ['MOVEMENT', 'Stock Movement'],
            ['STOCK_LIST', `Stock List (${filteredProducts.length})`],
            ['LOW_STOCK', `Low Stock (${lowStockProducts.length})`],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setSubTab(key)}
            className={`min-h-[34px] rounded-lg text-[11px] font-bold cursor-pointer ${
              subTab === key
                ? 'bg-emerald-600 text-white'
                : 'text-neutral-400 hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* 9-Column Read-Only Stock Movement & Valuation Table with Frozen Department Column */}
      {subTab === 'MOVEMENT' && (
        <div className="bg-neutral-900 print:bg-white border border-neutral-800 print:border-neutral-300 rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full w-max text-left border-collapse text-[12px] print:text-[10px]">
              <thead>
                <tr className="bg-neutral-950 print:bg-neutral-100 border-b border-neutral-800 print:border-neutral-300 text-neutral-300 print:text-black">
                  <th className="sticky left-0 z-10 bg-neutral-950 print:bg-neutral-100 border-r border-neutral-800 print:border-neutral-300 py-2.5 px-3 font-bold whitespace-nowrap min-w-[140px]">
                    {groupBy === 'SUB_DEPARTMENT' ? 'Department > Sub-Department' : 'Department'}
                  </th>
                  <th className="py-2.5 px-3 font-bold text-right whitespace-nowrap">
                    Opening Stock
                    <div className="text-[10px] font-normal text-neutral-400 print:text-neutral-600">
                      (at Cost Price)
                    </div>
                  </th>
                  <th className="py-2.5 px-3 font-bold text-right whitespace-nowrap">
                    Purchases
                    <div className="text-[10px] font-normal text-neutral-400 print:text-neutral-600">
                      (at Cost Price)
                    </div>
                  </th>
                  <th className="py-2.5 px-3 font-bold text-right whitespace-nowrap">
                    Stock Adjustments
                    <div className="text-[10px] font-normal text-neutral-400 print:text-neutral-600">
                      (at Cost Price)
                    </div>
                  </th>
                  <th className="py-2.5 px-3 font-bold text-right whitespace-nowrap">
                    Stocktake Variance
                    <div className="text-[10px] font-normal text-neutral-400 print:text-neutral-600">
                      (at Cost Price)
                    </div>
                  </th>
                  <th className="py-2.5 px-3 font-bold text-right whitespace-nowrap">
                    Sales
                    <div className="text-[10px] font-normal text-neutral-400 print:text-neutral-600">
                      (at Selling Price)
                    </div>
                  </th>
                  <th className="py-2.5 px-3 font-bold text-right whitespace-nowrap">
                    Dept Profit
                  </th>
                  <th className="py-2.5 px-3 font-bold text-right whitespace-nowrap">
                    Gross Profit %
                  </th>
                  <th className="py-2.5 px-3 font-bold text-right whitespace-nowrap">
                    Closing Stock
                    <div className="text-[10px] font-normal text-neutral-400 print:text-neutral-600">
                      (at Cost Price)
                    </div>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-800/80 print:divide-neutral-300 font-mono">
                {rows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={9}
                      className="py-8 px-3 text-center font-sans text-neutral-400 print:text-black"
                    >
                      No departments or stock movements found for the selected filter.
                    </td>
                  </tr>
                ) : (
                  rows.map((r) => (
                    <tr
                      key={r.department}
                      className="hover:bg-neutral-800/40 print:text-black transition-colors"
                    >
                      <td className="sticky left-0 z-10 bg-neutral-900 print:bg-white border-r border-neutral-800 print:border-neutral-300 py-2.5 px-3 font-sans font-bold text-white print:text-black whitespace-nowrap min-w-[140px]">
                        {r.department}
                      </td>
                      <td className="py-2.5 px-3 text-right text-neutral-200 print:text-black whitespace-nowrap">
                        {formatUsd(r.openingStockCost)}
                      </td>
                      <td className="py-2.5 px-3 text-right text-emerald-300 print:text-black whitespace-nowrap">
                        {formatUsd(r.purchasesCost)}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right whitespace-nowrap ${
                          r.adjustmentsCost > 0
                            ? 'text-emerald-400 print:text-black'
                            : r.adjustmentsCost < 0
                            ? 'text-rose-400 print:text-black'
                            : 'text-neutral-400 print:text-black'
                        }`}
                      >
                        {formatSignedUsd(r.adjustmentsCost)}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right whitespace-nowrap ${
                          r.varianceCost > 0
                            ? 'text-emerald-400 print:text-black'
                            : r.varianceCost < 0
                            ? 'text-rose-400 print:text-black'
                            : 'text-neutral-400 print:text-black'
                        }`}
                      >
                        {formatSignedUsd(r.varianceCost)}
                      </td>
                      <td className="py-2.5 px-3 text-right text-white print:text-black font-semibold whitespace-nowrap">
                        {formatUsd(r.salesSelling)}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right font-semibold whitespace-nowrap ${
                          r.grossProfitUsd > 0
                            ? 'text-emerald-400 print:text-black'
                            : r.grossProfitUsd < 0
                            ? 'text-rose-400 print:text-black'
                            : 'text-neutral-400 print:text-black'
                        }`}
                      >
                        {formatSignedUsd(r.grossProfitUsd)}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right font-bold whitespace-nowrap ${
                          r.grossProfitPct > 0
                            ? 'text-emerald-400 print:text-black'
                            : r.grossProfitPct < 0
                            ? 'text-rose-400 print:text-black'
                            : 'text-neutral-400 print:text-black'
                        }`}
                      >
                        {r.grossProfitPct.toFixed(1)}%
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold text-white print:text-black whitespace-nowrap">
                        {formatUsd(r.closingStockCost)}
                      </td>
                    </tr>
                  ))
                )}

                {/* TOTAL Row */}
                <tr className="bg-neutral-950 print:bg-neutral-200 border-t-2 border-neutral-700 print:border-black font-bold text-[13px] print:text-[11px]">
                  <td className="sticky left-0 z-10 bg-neutral-950 print:bg-neutral-200 border-r border-neutral-800 print:border-black py-3 px-3 font-sans font-extrabold text-white print:text-black whitespace-nowrap min-w-[140px]">
                    TOTAL
                  </td>
                  <td className="py-3 px-3 text-right text-white print:text-black whitespace-nowrap">
                    {formatUsd(totals.openingStockCost)}
                  </td>
                  <td className="py-3 px-3 text-right text-emerald-400 print:text-black whitespace-nowrap">
                    {formatUsd(totals.purchasesCost)}
                  </td>
                  <td
                    className={`py-3 px-3 text-right whitespace-nowrap ${
                      totals.adjustmentsCost > 0
                        ? 'text-emerald-400 print:text-black'
                        : totals.adjustmentsCost < 0
                        ? 'text-rose-400 print:text-black'
                        : 'text-neutral-200 print:text-black'
                    }`}
                  >
                    {formatSignedUsd(totals.adjustmentsCost)}
                  </td>
                  <td
                    className={`py-3 px-3 text-right whitespace-nowrap ${
                      totals.varianceCost > 0
                        ? 'text-emerald-400 print:text-black'
                        : totals.varianceCost < 0
                        ? 'text-rose-400 print:text-black'
                        : 'text-neutral-200 print:text-black'
                    }`}
                  >
                    {formatSignedUsd(totals.varianceCost)}
                  </td>
                  <td className="py-3 px-3 text-right text-white print:text-black whitespace-nowrap">
                    {formatUsd(totals.salesSelling)}
                  </td>
                  <td
                    className={`py-3 px-3 text-right whitespace-nowrap ${
                      totals.grossProfitUsd > 0
                        ? 'text-emerald-400 print:text-black'
                        : totals.grossProfitUsd < 0
                        ? 'text-rose-400 print:text-black'
                        : 'text-neutral-200 print:text-black'
                    }`}
                  >
                    {formatSignedUsd(totals.grossProfitUsd)}
                  </td>
                  <td
                    className={`py-3 px-3 text-right whitespace-nowrap ${
                      totals.grossProfitPct > 0
                        ? 'text-emerald-400 print:text-black'
                        : totals.grossProfitPct < 0
                        ? 'text-rose-400 print:text-black'
                        : 'text-neutral-200 print:text-black'
                    }`}
                  >
                    {totals.grossProfitPct.toFixed(1)}%
                  </td>
                  <td className="py-3 px-3 text-right text-emerald-400 print:text-black font-extrabold whitespace-nowrap">
                    {formatUsd(totals.closingStockCost)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Read-Only Current Stock List */}
      {subTab === 'STOCK_LIST' && (
        <div className="bg-neutral-900 print:bg-white border border-neutral-800 print:border-neutral-300 rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[12px]">
              <thead>
                <tr className="bg-neutral-950 border-b border-neutral-800 text-neutral-300">
                  <th className="py-2.5 px-3 font-bold">Product</th>
                  <th className="py-2.5 px-3 font-bold">Department</th>
                  <th className="py-2.5 px-3 font-bold text-right">Stock Qty</th>
                  <th className="py-2.5 px-3 font-bold text-right">Unit Cost</th>
                  <th className="py-2.5 px-3 font-bold text-right">Selling Price</th>
                  <th className="py-2.5 px-3 font-bold text-right">Stock Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-800/80 font-mono">
                {filteredProducts.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 px-3 text-center font-sans text-neutral-400">
                      <Package className="w-5 h-5 mx-auto mb-1 text-neutral-500" />
                      No products in stock matching current filter.
                    </td>
                  </tr>
                ) : (
                  filteredProducts.map((p) => {
                    const isLow = p.stockUnits <= p.reorderLevel;
                    return (
                      <tr key={p.id} className="hover:bg-neutral-800/40">
                        <td className="py-2 px-3 font-sans">
                          <div className="font-bold text-white">{p.name}</div>
                          <div className="text-[11px] text-neutral-400 font-mono">{p.sku}</div>
                        </td>
                        <td className="py-2 px-3 font-sans text-neutral-300">{p.category}</td>
                        <td
                          className={`py-2 px-3 text-right font-bold ${
                            isLow ? 'text-amber-400' : 'text-white'
                          }`}
                        >
                          {p.stockUnits} {normalizeUomDisplay(p.baseUnit)}
                        </td>
                        <td className="py-2 px-3 text-right text-neutral-300">
                          {formatUsd(p.unitCost)}
                        </td>
                        <td className="py-2 px-3 text-right text-neutral-200">
                          {formatUsd(p.sellingPrice)}
                        </td>
                        <td className="py-2 px-3 text-right font-bold text-emerald-400">
                          {formatUsd(round2(p.stockUnits * p.unitCost))}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Read-Only Low Stock Alerts */}
      {subTab === 'LOW_STOCK' && (
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-3 space-y-2 text-[12px]">
          {lowStockProducts.length === 0 ? (
            <div className="py-6 text-center text-neutral-400">
              All products are above reorder levels.
            </div>
          ) : (
            <div className="space-y-1.5">
              {lowStockProducts.map((p) => {
                const supplierLabel = p.supplierId ? supplierNameById.get(p.supplierId) : '';
                return (
                  <div
                    key={p.id}
                    className="bg-neutral-950 border border-amber-800/60 rounded-xl px-3 py-2 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-white flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                        <span className="truncate">{p.name}</span>
                      </div>
                      <div className="text-[11px] text-neutral-400">
                        {p.category} · Reorder Level: {p.reorderLevel}
                        {supplierLabel ? ` · Supplier: ${supplierLabel}` : ''}
                      </div>
                    </div>
                    <div className="text-right font-mono shrink-0">
                      <div className="font-bold text-amber-400">{p.stockUnits} left</div>
                      <div className="text-[11px] text-neutral-400">
                        Value: {formatUsd(round2(p.stockUnits * p.unitCost))}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Read-Only Period Stock Adjustments Log (Manual + Production + Stocktake) */}
      <div className="print:hidden bg-neutral-900 border border-neutral-800 rounded-2xl p-3 space-y-2.5 text-[12px]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-bold text-white">
            Stock Adjustments in Period ({periodAdjustments.length})
          </span>
          <div className="flex flex-wrap gap-1 bg-neutral-950 border border-neutral-800 rounded-xl p-0.5">
            {(
              [
                ['ALL', 'All'],
                ['MANUAL', 'Manual'],
                ['PRODUCTION', 'Production'],
                ['STOCKTAKE', 'Stocktake'],
              ] as const
            ).map(([chipKey, chipLabel]) => (
              <button
                key={chipKey}
                type="button"
                onClick={() => setAdjSourceFilter(chipKey)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                  adjSourceFilter === chipKey
                    ? 'bg-emerald-600 text-white'
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                {chipLabel}
              </button>
            ))}
          </div>
        </div>

        {periodAdjustments.length === 0 ? (
          <p className="text-neutral-500 text-[12px]">
            No stock adjustments recorded in this period for selected filter.
          </p>
        ) : (
          <div className="space-y-1.5 max-h-60 overflow-y-auto">
            {periodAdjustments.map((adj) => (
              <div
                key={adj.id}
                className="bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-bold text-white truncate">{adj.productName}</span>
                    <span className="text-neutral-400 font-normal">({adj.category})</span>
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${
                        adj.source === 'PRODUCTION'
                          ? 'bg-emerald-950/70 text-emerald-300 border border-emerald-800/60'
                          : adj.source === 'STOCKTAKE'
                          ? 'bg-sky-950/70 text-sky-300 border border-sky-800/60'
                          : 'bg-neutral-800 text-neutral-300'
                      }`}
                    >
                      {adj.badgeLabel}
                    </span>
                  </div>
                  <div className="text-[11px] text-neutral-400">
                    {adj.reason} · {adj.recordedBy} ·{' '}
                    {new Date(adj.createdAt).toLocaleDateString()}
                  </div>
                </div>
                <div className="text-right font-mono shrink-0">
                  <div
                    className={`font-bold ${
                      adj.qtyDeltaUnits > 0
                        ? 'text-emerald-400'
                        : adj.qtyDeltaUnits < 0
                        ? 'text-rose-400'
                        : 'text-neutral-300'
                    }`}
                  >
                    {adj.qtyDeltaUnits > 0 ? `+${adj.qtyDeltaUnits}` : adj.qtyDeltaUnits} units
                  </div>
                  <div
                    className={`text-[11px] ${
                      adj.valueUsd < 0 ? 'text-rose-400' : 'text-neutral-400'
                    }`}
                  >
                    {formatSignedUsd(adj.valueUsd)} cost
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
