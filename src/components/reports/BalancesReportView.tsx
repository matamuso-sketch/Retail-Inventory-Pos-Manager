import React, { useMemo, useState } from 'react';
import { FileDown, FileSpreadsheet, Printer, Scale } from 'lucide-react';
import { useRetail } from '../../context/RetailContext';
import {
  BalancesEntityType,
  BalancesViewMode,
  computeIndividualBalanceReport,
  computeSummarisedBalanceReport,
} from '../../utils/balancesReport';
import {
  downloadBalancesIndividualToExcel,
  downloadBalancesSummarisedToExcel,
} from '../../utils/excelExport';
import { formatUsd } from '../../utils/packUtils';
import {
  downloadBalancesIndividualPdf,
  downloadBalancesSummarisedPdf,
} from '../../utils/pdfExport';
import { getMonthStartLocalDateKey, getTodayLocalDateKey } from '../../utils/stockReport';

interface BalancesReportViewProps {
  embedded?: boolean;
}

export const BalancesReportView: React.FC<BalancesReportViewProps> = ({ embedded = false }) => {
  const {
    customers,
    suppliers,
    sales,
    customerTransactions,
    grns,
    supplierTransactions,
    shopProfile,
  } = useRetail();

  const [entityType, setEntityType] = useState<BalancesEntityType>('CUSTOMER');
  const [viewMode, setViewMode] = useState<BalancesViewMode>('SUMMARISED');
  const [dateFrom, setDateFrom] = useState<string>(() => getMonthStartLocalDateKey());
  const [dateTo, setDateTo] = useState<string>(() => getTodayLocalDateKey());
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [selectedSupplierId, setSelectedSupplierId] = useState<string>('');

  const activeList = entityType === 'CUSTOMER' ? customers : suppliers;
  const effectiveEntityId = useMemo(() => {
    const chosen = entityType === 'CUSTOMER' ? selectedCustomerId : selectedSupplierId;
    if (chosen && activeList.some((x) => x.id === chosen)) return chosen;
    return activeList[0]?.id || '';
  }, [entityType, selectedCustomerId, selectedSupplierId, activeList]);

  const summarisedReport = useMemo(
    () =>
      computeSummarisedBalanceReport({
        entityType,
        customers,
        suppliers,
        sales,
        customerTransactions,
        grns,
        supplierTransactions,
        dateFrom,
        dateTo,
      }),
    [
      entityType,
      customers,
      suppliers,
      sales,
      customerTransactions,
      grns,
      supplierTransactions,
      dateFrom,
      dateTo,
    ]
  );

  const individualReport = useMemo(() => {
    if (!effectiveEntityId) return null;
    return computeIndividualBalanceReport({
      entityType,
      entityId: effectiveEntityId,
      customers,
      suppliers,
      sales,
      customerTransactions,
      grns,
      supplierTransactions,
      dateFrom,
      dateTo,
    });
  }, [
    entityType,
    effectiveEntityId,
    customers,
    suppliers,
    sales,
    customerTransactions,
    grns,
    supplierTransactions,
    dateFrom,
    dateTo,
  ]);

  const handlePrint = () => {
    window.print();
  };

  const handlePdf = () => {
    if (viewMode === 'INDIVIDUAL' && individualReport) {
      downloadBalancesIndividualPdf(individualReport, shopProfile);
    } else if (viewMode === 'SUMMARISED') {
      downloadBalancesSummarisedPdf(summarisedReport, shopProfile);
    }
  };

  const handleExcel = () => {
    if (viewMode === 'INDIVIDUAL' && individualReport) {
      downloadBalancesIndividualToExcel(individualReport, shopProfile.shopName || 'Muso Pos');
    } else if (viewMode === 'SUMMARISED') {
      downloadBalancesSummarisedToExcel(summarisedReport, shopProfile.shopName || 'Muso Pos');
    }
  };

  const canExport =
    viewMode === 'SUMMARISED' ? summarisedReport.rows.length > 0 : Boolean(individualReport);

  return (
    <div className="space-y-3">
      {!embedded && (
        <div className="print:hidden flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-[18px] font-bold text-white flex items-center gap-2">
              <Scale className="w-5 h-5 text-emerald-400" />
              <span>Customer &amp; Supplier Balances</span>
            </h1>
            <p className="text-[12px] text-neutral-400">
              Period opening balances, transactions, and closing statements
            </p>
          </div>
        </div>
      )}

      {/* Print-only Header */}
      <div className="hidden print:block border-b border-black pb-2 mb-3 text-black">
        <div className="text-lg font-extrabold">{shopProfile.shopName || 'Muso Pos'}</div>
        <div className="text-xs">
          {entityType === 'CUSTOMER' ? 'Customer' : 'Supplier'}{' '}
          {viewMode === 'INDIVIDUAL' && individualReport
            ? `Balance Statement — ${individualReport.entityName}`
            : 'Balances Summary'}{' '}
          · Period: {dateFrom || 'Start'} to {dateTo || 'Today'}
        </div>
      </div>

      {/* Filters */}
      <div className="print:hidden bg-neutral-900 border border-neutral-800 rounded-2xl p-3 space-y-2.5 text-[12px]">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <div>
            <label className="text-[11px] text-neutral-400 font-semibold block mb-1">Type</label>
            <select
              value={entityType}
              onChange={(e) => setEntityType(e.target.value as BalancesEntityType)}
              className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white font-semibold"
            >
              <option value="CUSTOMER">Customer</option>
              <option value="SUPPLIER">Supplier</option>
            </select>
          </div>

          <div>
            <label className="text-[11px] text-neutral-400 font-semibold block mb-1">
              View Mode
            </label>
            <select
              value={viewMode}
              onChange={(e) => setViewMode(e.target.value as BalancesViewMode)}
              className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white font-semibold"
            >
              <option value="SUMMARISED">Summarised</option>
              <option value="INDIVIDUAL">Individual</option>
            </select>
          </div>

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
        </div>

        {viewMode === 'INDIVIDUAL' && (
          <div>
            <label className="text-[11px] text-neutral-400 font-semibold block mb-1">
              Select {entityType === 'CUSTOMER' ? 'Customer' : 'Supplier'}
            </label>
            <select
              value={effectiveEntityId}
              onChange={(e) =>
                entityType === 'CUSTOMER'
                  ? setSelectedCustomerId(e.target.value)
                  : setSelectedSupplierId(e.target.value)
              }
              className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white"
            >
              {activeList.length === 0 ? (
                <option value="">
                  No {entityType === 'CUSTOMER' ? 'customers' : 'suppliers'} found
                </option>
              ) : (
                activeList.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} {item.phone ? `(${item.phone})` : ''}
                  </option>
                ))
              )}
            </select>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          <button
            type="button"
            disabled={!canExport}
            onClick={handlePrint}
            className="min-h-[36px] px-3 bg-neutral-800 hover:bg-neutral-700 disabled:opacity-40 text-white rounded-xl font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print</span>
          </button>
          <button
            type="button"
            disabled={!canExport}
            onClick={handlePdf}
            className="min-h-[36px] px-3 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white rounded-xl font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <FileDown className="w-3.5 h-3.5" />
            <span>Save as PDF</span>
          </button>
          <button
            type="button"
            disabled={!canExport}
            onClick={handleExcel}
            className="min-h-[36px] px-3 bg-neutral-800 hover:bg-neutral-700 border border-emerald-700/60 disabled:opacity-40 text-emerald-300 rounded-xl font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Save as Excel</span>
          </button>
        </div>
      </div>

      {/* INDIVIDUAL VIEW */}
      {viewMode === 'INDIVIDUAL' && (
        <div className="space-y-2.5">
          {!individualReport ? (
            <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6 text-center text-[13px] text-neutral-400">
              No {entityType === 'CUSTOMER' ? 'customer' : 'supplier'} selected or available.
            </div>
          ) : (
            <>
              {/* Opening / In / Out / Closing Summary Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[12px]">
                <div className="bg-neutral-900 print:bg-white border border-neutral-800 print:border-black rounded-xl p-2.5">
                  <div className="text-neutral-400 print:text-black text-[11px]">
                    Opening Balance
                  </div>
                  <div className="font-mono font-extrabold text-[15px] text-white print:text-black">
                    {formatUsd(individualReport.openingBalance)}
                  </div>
                </div>
                <div className="bg-neutral-900 print:bg-white border border-neutral-800 print:border-black rounded-xl p-2.5">
                  <div className="text-neutral-400 print:text-black text-[11px]">
                    {entityType === 'CUSTOMER' ? 'Total Invoices / Sales' : 'Total GRVs Billed'}
                  </div>
                  <div className="font-mono font-extrabold text-[15px] text-amber-400 print:text-black">
                    {formatUsd(individualReport.totalIn)}
                  </div>
                </div>
                <div className="bg-neutral-900 print:bg-white border border-neutral-800 print:border-black rounded-xl p-2.5">
                  <div className="text-neutral-400 print:text-black text-[11px]">
                    {entityType === 'CUSTOMER' ? 'Total Payments / Deposits' : 'Total Paid'}
                  </div>
                  <div className="font-mono font-extrabold text-[15px] text-emerald-400 print:text-black">
                    {formatUsd(individualReport.totalOut)}
                  </div>
                </div>
                <div className="bg-neutral-900 print:bg-white border border-neutral-800 print:border-black rounded-xl p-2.5">
                  <div className="text-neutral-400 print:text-black text-[11px]">
                    Closing Balance
                  </div>
                  <div className="font-mono font-extrabold text-[15px] text-white print:text-black">
                    {formatUsd(individualReport.closingBalance)}
                  </div>
                </div>
              </div>

              <div className="bg-neutral-900 print:bg-white border border-neutral-800 print:border-black rounded-2xl overflow-x-auto">
                <table className="w-full text-left text-[12px] print:text-black">
                  <thead className="bg-neutral-950 print:bg-neutral-100 text-neutral-400 print:text-black border-b border-neutral-800 print:border-black">
                    <tr>
                      <th className="py-2.5 px-3">Date</th>
                      <th className="py-2.5 px-3">Type</th>
                      <th className="py-2.5 px-3">Ref / Invoice</th>
                      <th className="py-2.5 px-3">Details</th>
                      <th className="py-2.5 px-3 text-right">
                        {entityType === 'CUSTOMER' ? 'Invoiced (+)' : 'GRV (+)'}
                      </th>
                      <th className="py-2.5 px-3 text-right">Paid (-)</th>
                      <th className="py-2.5 px-3 text-right">Balance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-800 print:divide-neutral-300 font-mono">
                    <tr className="bg-neutral-950/60 print:bg-neutral-50 font-bold">
                      <td colSpan={4} className="py-2 px-3 font-sans text-neutral-200 print:text-black">
                        Opening Balance ({dateFrom || 'Start'})
                      </td>
                      <td className="py-2 px-3 text-right">-</td>
                      <td className="py-2 px-3 text-right">-</td>
                      <td className="py-2 px-3 text-right text-white print:text-black">
                        {formatUsd(individualReport.openingBalance)}
                      </td>
                    </tr>
                    {individualReport.lines.length === 0 ? (
                      <tr>
                        <td
                          colSpan={7}
                          className="py-5 px-3 text-center font-sans text-neutral-400 print:text-black"
                        >
                          No transactions recorded in this period.
                        </td>
                      </tr>
                    ) : (
                      individualReport.lines.map((line) => (
                        <tr key={line.id} className="hover:bg-neutral-800/40">
                          <td className="py-2 px-3 whitespace-nowrap">
                            {new Date(line.date).toLocaleDateString()}
                          </td>
                          <td className="py-2 px-3 font-sans text-white print:text-black">
                            {line.type}
                          </td>
                          <td className="py-2 px-3 text-neutral-300 print:text-black">
                            {line.reference || '-'}
                          </td>
                          <td className="py-2 px-3 font-sans text-neutral-400 print:text-black">
                            {line.description}
                          </td>
                          <td className="py-2 px-3 text-right text-amber-400 print:text-black">
                            {line.inAmount > 0 ? formatUsd(line.inAmount) : '-'}
                          </td>
                          <td className="py-2 px-3 text-right text-emerald-400 print:text-black">
                            {line.outAmount > 0 ? formatUsd(line.outAmount) : '-'}
                          </td>
                          <td className="py-2 px-3 text-right font-bold text-white print:text-black">
                            {formatUsd(line.runningBalance)}
                          </td>
                        </tr>
                      ))
                    )}
                    <tr className="bg-neutral-950 print:bg-neutral-100 font-extrabold border-t-2 border-neutral-700 print:border-black">
                      <td colSpan={4} className="py-2.5 px-3 font-sans text-white print:text-black">
                        CLOSING BALANCE ({dateTo || 'Today'})
                      </td>
                      <td className="py-2.5 px-3 text-right text-amber-400 print:text-black">
                        {formatUsd(individualReport.totalIn)}
                      </td>
                      <td className="py-2.5 px-3 text-right text-emerald-400 print:text-black">
                        {formatUsd(individualReport.totalOut)}
                      </td>
                      <td className="py-2.5 px-3 text-right text-white print:text-black">
                        {formatUsd(individualReport.closingBalance)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {/* SUMMARISED VIEW */}
      {viewMode === 'SUMMARISED' && (
        <div className="bg-neutral-900 print:bg-white border border-neutral-800 print:border-black rounded-2xl overflow-x-auto">
          <table className="w-full text-left text-[12px] print:text-black">
            <thead className="bg-neutral-950 print:bg-neutral-100 text-neutral-400 print:text-black border-b border-neutral-800 print:border-black">
              <tr>
                <th className="py-2.5 px-3">
                  {entityType === 'CUSTOMER' ? 'Customer' : 'Supplier'}
                </th>
                <th className="py-2.5 px-3 text-right">Opening</th>
                <th className="py-2.5 px-3 text-right">Total In</th>
                <th className="py-2.5 px-3 text-right">Total Out</th>
                <th className="py-2.5 px-3 text-right">Closing Balance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-800 print:divide-neutral-300 font-mono">
              {summarisedReport.rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="py-6 px-3 text-center font-sans text-neutral-400 print:text-black"
                  >
                    No {entityType === 'CUSTOMER' ? 'customers' : 'suppliers'} found.
                  </td>
                </tr>
              ) : (
                summarisedReport.rows.map((row) => (
                  <tr key={row.entityId} className="hover:bg-neutral-800/40">
                    <td className="py-2 px-3 font-sans">
                      <div className="font-bold text-white print:text-black">{row.entityName}</div>
                      {row.phone && (
                        <div className="text-[11px] text-neutral-400 print:text-black font-mono">
                          {row.phone}
                        </div>
                      )}
                    </td>
                    <td className="py-2 px-3 text-right text-neutral-200 print:text-black">
                      {formatUsd(row.openingBalance)}
                    </td>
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
              {summarisedReport.rows.length > 0 && (
                <tr className="bg-neutral-950 print:bg-neutral-100 font-extrabold border-t-2 border-neutral-700 print:border-black">
                  <td className="py-2.5 px-3 font-sans text-white print:text-black">TOTAL</td>
                  <td className="py-2.5 px-3 text-right text-white print:text-black">
                    {formatUsd(summarisedReport.totals.openingBalance)}
                  </td>
                  <td className="py-2.5 px-3 text-right text-amber-400 print:text-black">
                    {formatUsd(summarisedReport.totals.totalIn)}
                  </td>
                  <td className="py-2.5 px-3 text-right text-emerald-400 print:text-black">
                    {formatUsd(summarisedReport.totals.totalOut)}
                  </td>
                  <td className="py-2.5 px-3 text-right text-emerald-400 print:text-black">
                    {formatUsd(summarisedReport.totals.closingBalance)}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
