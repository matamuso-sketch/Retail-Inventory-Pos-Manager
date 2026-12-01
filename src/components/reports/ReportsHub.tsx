import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Receipt, SlidersHorizontal } from 'lucide-react';
import { useRetail } from '../../context/RetailContext';
import { DEFAULT_CATEGORIES, Sale } from '../../types/retail';
import { getSaleDiscountBreakdown } from '../../utils/discountUtils';
import { downloadSalesReportToCsv, downloadSalesReportToExcel } from '../../utils/excelExport';
import { formatUsd, round2 } from '../../utils/packUtils';
import { downloadSalesReportPdf } from '../../utils/pdfExport';
import {
  loadLastSelectedReportTab,
  REPORT_CATALOG,
  ReportsHubTab,
  resolveEnabledReportIds,
  saveLastSelectedReportTab,
} from '../../utils/reportCatalog';
import { toLocalDateKey } from '../../utils/stockReport';
import { ExpenseCodesView } from '../expenses/ExpenseCodesView';
import { ExpensesView } from '../expenses/ExpensesView';
import { ReceiptModal } from '../pos/ReceiptModal';
import { StockwalkView } from '../stockwalk/StockwalkView';
import { BalanceSheetView } from './BalanceSheetView';
import { BalancesReportView } from './BalancesReportView';
import { CashFlowReportView } from './CashFlowReportView';
import { CashierSodEodReportView } from './CashierSodEodReportView';
import { PnlReportView } from './PnlReportView';
import { ReportExportBar } from './ReportExportBar';
import { SupplierGrvReportView } from './SupplierGrvReportView';
import { VatReportView } from './VatReportView';

export type { ReportsHubTab };

interface ReportsHubProps {
  initialTab?: ReportsHubTab;
  onOpenReportSettings?: () => void;
}

export const ReportsHub: React.FC<ReportsHubProps> = ({
  initialTab,
  onOpenReportSettings,
}) => {
  const { sales, staffUsers, products, departments, shopProfile } = useRetail();

  const enabledReportIds = useMemo(
    () => resolveEnabledReportIds(shopProfile.visibleReports, shopProfile.shopId),
    [shopProfile.visibleReports, shopProfile.shopId]
  );
  const enabledSet = useMemo(() => new Set<ReportsHubTab>(enabledReportIds), [enabledReportIds]);

  const [tab, setTab] = useState<ReportsHubTab>(() => {
    if (initialTab && enabledSet.has(initialTab)) return initialTab;
    const saved = loadLastSelectedReportTab(shopProfile.shopId);
    if (saved && enabledSet.has(saved)) return saved;
    if (enabledSet.has('RECONCILIATION')) return 'RECONCILIATION';
    return enabledReportIds[0] || initialTab || 'RECONCILIATION';
  });
  const [filterUserId, setFilterUserId] = useState('ALL');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [selectedSale, setSelectedSale] = useState<Sale | null>(null);
  const prevInitialTabRef = useRef<ReportsHubTab | undefined>(initialTab);

  // Only honor an explicit initialTab change from parent navigation (e.g. Stockwalk or Expense Codes link)
  useEffect(() => {
    if (initialTab && initialTab !== prevInitialTabRef.current) {
      prevInitialTabRef.current = initialTab;
      if (enabledSet.has(initialTab)) {
        setTab(initialTab);
        saveLastSelectedReportTab(initialTab, shopProfile.shopId);
      }
    } else {
      prevInitialTabRef.current = initialTab;
    }
  }, [initialTab, enabledSet, shopProfile.shopId]);

  // When Reports Visibility filter changes, ONLY switch if the currently selected report is now OFF
  useEffect(() => {
    if (enabledReportIds.length === 0) return;
    if (!enabledSet.has(tab)) {
      const nextFallback = enabledSet.has('RECONCILIATION')
        ? 'RECONCILIATION'
        : enabledReportIds[0];
      setTab(nextFallback);
      saveLastSelectedReportTab(nextFallback, shopProfile.shopId);
    }
  }, [enabledSet, enabledReportIds, tab, shopProfile.shopId]);

  const handleSelectReportTab = (nextTab: ReportsHubTab) => {
    setTab(nextTab);
    saveLastSelectedReportTab(nextTab, shopProfile.shopId);
  };

  const [visitedTabs, setVisitedTabs] = useState<Set<ReportsHubTab>>(() => new Set([tab]));
  useEffect(() => {
    setVisitedTabs((prev) => {
      if (prev.has(tab)) return prev;
      const next = new Set(prev);
      next.add(tab);
      return next;
    });
  }, [tab]);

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

  const filteredSales = useMemo(() => {
    const deptClean = deptFilter.trim().toLowerCase();
    return sales
      .map((s) => {
        if (filterUserId !== 'ALL' && s.cashierId !== filterUserId) return null;
        const dk = toLocalDateKey(s.createdAt);
        if (dateFrom && dk < dateFrom) return null;
        if (dateTo && dk > dateTo) return null;
        if (deptClean !== 'all') {
          const matchingItems = s.items.filter(
            (it) => (productDeptMap.get(it.productId) || 'other') === deptClean
          );
          if (matchingItems.length === 0) return null;
          const fullItemsVal = s.items.reduce((sum, it) => sum + (Number(it.lineTotal) || 0), 0);
          const deptItemsVal = matchingItems.reduce(
            (sum, it) => sum + (Number(it.lineTotal) || 0),
            0
          );
          const ratio = fullItemsVal > 0 ? deptItemsVal / fullItemsVal : 0;
          return {
            ...s,
            items: matchingItems,
            subtotalUsd: round2(deptItemsVal),
            totalUsd: round2((Number(s.totalUsd) || 0) * ratio),
            paidUsd: round2((Number(s.paidUsd) || 0) * ratio),
            profitUsd: round2((Number(s.profitUsd) || 0) * ratio),
          };
        }
        return s;
      })
      .filter((s): s is Sale => Boolean(s));
  }, [sales, filterUserId, dateFrom, dateTo, deptFilter, productDeptMap]);

  const totalsByUser = useMemo(() => {
    const map = new Map<
      string,
      { cashierName: string; prefix: string; count: number; totalUsd: number }
    >();
    filteredSales.forEach((s) => {
      const key = `${s.cashierId}:${s.receiptPrefix}`;
      const existing = map.get(key);
      if (existing) {
        existing.count += 1;
        existing.totalUsd = round2(existing.totalUsd + s.totalUsd);
      } else {
        map.set(key, {
          cashierName: s.cashierName,
          prefix: s.receiptPrefix,
          count: 1,
          totalUsd: s.totalUsd,
        });
      }
    });
    return Array.from(map.values());
  }, [filteredSales]);

  const filterUserLabel = useMemo(() => {
    if (filterUserId === 'ALL') return 'All Staff';
    return staffUsers.find((u) => u.id === filterUserId)?.displayName || 'Staff';
  }, [filterUserId, staffUsers]);

  const salesSummaryTotal = useMemo(
    () => round2(filteredSales.reduce((sum, s) => sum + (Number(s.totalUsd) || 0), 0)),
    [filteredSales]
  );

  const salesSummaryDiscount = useMemo(
    () =>
      round2(
        filteredSales.reduce((sum, s) => sum + getSaleDiscountBreakdown(s).totalDiscountUsd, 0)
      ),
    [filteredSales]
  );

  const liveSelectedSale = useMemo(
    () => (selectedSale ? sales.find((x) => x.id === selectedSale.id) || selectedSale : null),
    [selectedSale, sales]
  );

  const dateRangeLabel =
    dateFrom || dateTo ? `${dateFrom || 'Start'} to ${dateTo || 'Today'}` : '';

  const visibleReportTabs = useMemo(
    () => REPORT_CATALOG.filter((item) => enabledSet.has(item.id)),
    [enabledSet]
  );

  const activeTab: ReportsHubTab | null = enabledSet.has(tab)
    ? tab
    : visibleReportTabs[0]?.id || null;

  return (
    <div className="space-y-3">
      <div className="print:hidden flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-[18px] font-bold text-white">Reports Hub</h1>
          <p className="text-[12px] text-neutral-400">
            {visibleReportTabs.length === 0
              ? 'All reports are hidden by default — choose reports to show in Settings.'
              : `${visibleReportTabs.length} of ${REPORT_CATALOG.length} reports enabled`}
          </p>
        </div>
        {onOpenReportSettings && (
          <button
            type="button"
            onClick={onOpenReportSettings}
            className="min-h-[36px] px-3 bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-neutral-200 rounded-xl text-[12px] font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-emerald-400" />
            <span>Choose Reports</span>
          </button>
        )}
      </div>

      {visibleReportTabs.length === 0 || !activeTab ? (
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6 text-center space-y-3">
          <SlidersHorizontal className="w-9 h-9 text-emerald-400 mx-auto" />
          <div className="space-y-1">
            <h2 className="text-[16px] font-bold text-white">No Reports Selected</h2>
            <p className="text-[12px] text-neutral-400 max-w-md mx-auto">
              All reports are OFF by default so your workspace stays clean. Turn on the specific
              reports you need under Settings &gt; Choose Reports.
            </p>
          </div>
          {onOpenReportSettings && (
            <button
              type="button"
              onClick={onOpenReportSettings}
              className="min-h-[40px] px-4 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-[13px] font-bold inline-flex items-center gap-2 cursor-pointer"
            >
              <SlidersHorizontal className="w-4 h-4" />
              <span>Choose Reports in Settings</span>
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="print:hidden flex flex-wrap gap-1 bg-neutral-900 p-1 rounded-xl border border-neutral-800">
            {visibleReportTabs.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectReportTab(item.id)}
                  className={`flex-1 min-w-[96px] min-h-[34px] px-2.5 rounded-lg text-[11px] font-bold whitespace-nowrap cursor-pointer ${
                    isActive ? 'bg-emerald-600 text-white' : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  {item.tabLabel}
                </button>
              );
            })}
          </div>

          {enabledSet.has('PNL') && visitedTabs.has('PNL') && (
            <div className={activeTab === 'PNL' ? 'block' : 'hidden print:hidden'}>
              <PnlReportView embedded />
            </div>
          )}
          {enabledSet.has('STOCKWALK') && visitedTabs.has('STOCKWALK') && (
            <div className={activeTab === 'STOCKWALK' ? 'block' : 'hidden print:hidden'}>
              <StockwalkView embedded />
            </div>
          )}
          {enabledSet.has('CASH_FLOW') && visitedTabs.has('CASH_FLOW') && (
            <div className={activeTab === 'CASH_FLOW' ? 'block' : 'hidden print:hidden'}>
              <CashFlowReportView />
            </div>
          )}
          {enabledSet.has('CASHIER_SOD_EOD') && visitedTabs.has('CASHIER_SOD_EOD') && (
            <div className={activeTab === 'CASHIER_SOD_EOD' ? 'block' : 'hidden print:hidden'}>
              <CashierSodEodReportView />
            </div>
          )}
          {enabledSet.has('BALANCES') && visitedTabs.has('BALANCES') && (
            <div className={activeTab === 'BALANCES' ? 'block' : 'hidden print:hidden'}>
              <BalancesReportView embedded fixedEntityType="CUSTOMER" />
            </div>
          )}
          {enabledSet.has('SUPPLIER_GRV') && visitedTabs.has('SUPPLIER_GRV') && (
            <div className={activeTab === 'SUPPLIER_GRV' ? 'block' : 'hidden print:hidden'}>
              <SupplierGrvReportView />
            </div>
          )}
          {enabledSet.has('BALANCE') && visitedTabs.has('BALANCE') && (
            <div className={activeTab === 'BALANCE' ? 'block' : 'hidden print:hidden'}>
              <BalanceSheetView embedded />
            </div>
          )}
          {enabledSet.has('VAT') && visitedTabs.has('VAT') && (
            <div className={activeTab === 'VAT' ? 'block' : 'hidden print:hidden'}>
              <VatReportView embedded />
            </div>
          )}
          {enabledSet.has('EXPENSES') && visitedTabs.has('EXPENSES') && (
            <div className={activeTab === 'EXPENSES' ? 'block' : 'hidden print:hidden'}>
              <ExpensesView
                embedded
                onOpenCodesPage={
                  enabledSet.has('EXPENSE_CODES')
                    ? () => handleSelectReportTab('EXPENSE_CODES')
                    : undefined
                }
              />
            </div>
          )}
          {enabledSet.has('EXPENSE_CODES') && visitedTabs.has('EXPENSE_CODES') && (
            <div className={activeTab === 'EXPENSE_CODES' ? 'block' : 'hidden print:hidden'}>
              <ExpenseCodesView
                embedded
                onBackToExpenses={
                  enabledSet.has('EXPENSES')
                    ? () => handleSelectReportTab('EXPENSES')
                    : undefined
                }
              />
            </div>
          )}

          {/* SALES REPORT (Date Range + Department + Staff) */}
          {activeTab === 'RECONCILIATION' && (
        <div className="space-y-3">
          {/* Print-only Header */}
          <div className="hidden print:block border-b border-black pb-2 mb-2 text-black">
            <div className="text-[18px] font-extrabold">
              {shopProfile.shopName || 'Muso Pos'} — Sales Report
            </div>
            <div className="text-[12px]">
              Staff: {filterUserLabel} · Dept: {deptFilter} · Period:{' '}
              {dateRangeLabel || 'All Dates'} · Receipts: {filteredSales.length} · Total:{' '}
              {formatUsd(salesSummaryTotal)}
            </div>
          </div>

          <div className="print:hidden bg-neutral-900 border border-neutral-800 rounded-2xl p-3 space-y-2.5 text-[12px]">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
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
                  value={deptFilter}
                  onChange={(e) => setDeptFilter(e.target.value)}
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
                <label className="text-[11px] text-neutral-400 block mb-1">Staff User</label>
                <select
                  value={filterUserId}
                  onChange={(e) => setFilterUserId(e.target.value)}
                  className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white"
                >
                  <option value="ALL">All Staff Users</option>
                  {staffUsers.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.displayName} ({u.initials})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-neutral-800">
              <div className="text-[12px] text-neutral-300">
                <span className="font-bold text-white">{filteredSales.length}</span> receipts · Total:{' '}
                <span className="font-mono font-extrabold text-emerald-400">
                  {formatUsd(salesSummaryTotal)}
                </span>
                {salesSummaryDiscount > 0 && (
                  <span className="ml-2 text-amber-300 font-mono">
                    · Discounts: {formatUsd(salesSummaryDiscount)}
                  </span>
                )}
              </div>
              <ReportExportBar
                compact
                onExportPdf={() =>
                  downloadSalesReportPdf({
                    sales: filteredSales,
                    totalsByUser,
                    filterDate: dateRangeLabel,
                    filterUserLabel,
                    filterDepartmentLabel: deptFilter,
                    shopProfile,
                  })
                }
                onExportExcel={() =>
                  downloadSalesReportToExcel({
                    sales: filteredSales,
                    totalsByUser,
                    filterDate: dateRangeLabel,
                    shopName: shopProfile.shopName,
                  })
                }
                onExportCsv={() =>
                  downloadSalesReportToCsv({
                    sales: filteredSales,
                    totalsByUser,
                    filterDate: dateRangeLabel,
                    shopName: shopProfile.shopName,
                  })
                }
              />
            </div>
          </div>

          {totalsByUser.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {totalsByUser.map((u) => (
                <div
                  key={`${u.cashierName}-${u.prefix}`}
                  className="bg-neutral-900 print:bg-white border border-neutral-800 print:border-black rounded-xl p-3 flex items-center justify-between text-[12px]"
                >
                  <div>
                    <div className="font-bold text-white print:text-black">{u.cashierName}</div>
                    <div className="text-neutral-400 print:text-black font-mono">
                      Prefix: {u.prefix}-xxxx · {u.count} receipts
                    </div>
                  </div>
                  <div className="font-mono font-extrabold text-emerald-400 print:text-black text-[15px]">
                    {formatUsd(u.totalUsd)}
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="space-y-1.5">
            {filteredSales.length === 0 ? (
              <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 text-center text-[12px] text-neutral-400">
                <Receipt className="w-6 h-6 mx-auto mb-1 text-neutral-500" />
                No receipts match your filter.
              </div>
            ) : (
              filteredSales.map((s) => {
                const disc = getSaleDiscountBreakdown(s);
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setSelectedSale(s)}
                    className="w-full text-left bg-neutral-900 print:bg-white hover:bg-neutral-800 border border-neutral-800 print:border-neutral-300 rounded-xl p-3 flex items-start justify-between gap-2 text-[12px] cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="font-mono font-bold text-white print:text-black">
                        {s.receiptNumber}{' '}
                        <span className="font-sans font-normal text-neutral-400 print:text-neutral-700">
                          · {s.cashierName}
                          {s.customerName ? ` · ${s.customerName}` : ''}
                        </span>
                      </div>
                      <div className="text-neutral-500 print:text-neutral-700">
                        {new Date(s.createdAt).toLocaleString()} · {s.items.length} items
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] font-mono">
                        <span className="text-neutral-300 print:text-black">
                          Discount ($):{' '}
                          <span className={disc.totalDiscountUsd > 0 ? 'text-amber-300 print:text-black font-bold' : 'text-neutral-500'}>
                            {formatUsd(disc.totalDiscountUsd)}
                          </span>
                        </span>
                        <span className="text-neutral-600">·</span>
                        <span className="text-neutral-300 print:text-black">
                          Discount (%):{' '}
                          <span className={disc.discountPct > 0 ? 'text-amber-300 print:text-black font-bold' : 'text-neutral-500'}>
                            {disc.discountPct.toFixed(1)}%
                          </span>
                        </span>
                      </div>
                      {s.note?.trim() && (
                        <div className="mt-1 text-[11px] text-amber-300/95 print:text-neutral-900 break-words">
                          <span className="font-bold">Note:</span> {s.note.trim()}
                          {s.noteEditedBy && s.noteEditedAt && (
                            <span className="text-neutral-400 print:text-neutral-600 ml-1.5">
                              (Edited by {s.noteEditedBy} on{' '}
                              {new Date(s.noteEditedAt).toLocaleDateString('en-GB', {
                                day: '2-digit',
                                month: 'short',
                                year: 'numeric',
                              })}
                              )
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                    <span className="font-mono font-bold text-emerald-400 print:text-black text-[14px] shrink-0">
                      {formatUsd(s.totalUsd)}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
        </>
      )}

      <ReceiptModal
        sale={liveSelectedSale}
        shopProfile={shopProfile}
        onClose={() => setSelectedSale(null)}
      />
    </div>
  );
};
