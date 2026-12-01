import React, { useEffect, useMemo, useState } from 'react';
import { FileDown, FileText, MessageCircle, X } from 'lucide-react';
import { useRetail } from '../../context/RetailContext';
import { BalancesEntityType, computeIndividualBalanceReport } from '../../utils/balancesReport';
import {
  buildDocumentEscPos,
  loadPrinterSettings,
  ThermalDocumentLine,
} from '../../utils/bluetoothPrinter';
import { shareExportResult } from '../../utils/exportDelivery';
import { formatUsd } from '../../utils/packUtils';
import {
  buildStatementWhatsAppText,
  downloadBalancesIndividualPdf,
} from '../../utils/pdfExport';
import { getMonthStartLocalDateKey, getTodayLocalDateKey } from '../../utils/stockReport';
import { PrintActionButton } from '../common/PrintActionControl';

interface StatementModalProps {
  isOpen: boolean;
  entityType: BalancesEntityType;
  initialEntityId: string;
  onClose: () => void;
}

export const StatementModal: React.FC<StatementModalProps> = ({
  isOpen,
  entityType,
  initialEntityId,
  onClose,
}) => {
  const {
    customers,
    suppliers,
    sales,
    customerTransactions,
    grns,
    supplierTransactions,
    products,
    shopProfile,
  } = useRetail();

  const [selectedEntityId, setSelectedEntityId] = useState(initialEntityId);
  const [dateFrom, setDateFrom] = useState<string>(() => getMonthStartLocalDateKey());
  const [dateTo, setDateTo] = useState<string>(() => getTodayLocalDateKey());
  const [actionStatus, setActionStatus] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setSelectedEntityId(initialEntityId);
      setActionStatus(null);
    }
  }, [isOpen, initialEntityId, entityType]);

  const entityList = entityType === 'CUSTOMER' ? customers : suppliers;

  const activeEntityId = useMemo(() => {
    if (selectedEntityId && entityList.some((x) => x.id === selectedEntityId)) {
      return selectedEntityId;
    }
    return entityList[0]?.id || '';
  }, [selectedEntityId, entityList]);

  const report = useMemo(() => {
    if (!isOpen || !activeEntityId) return null;
    return computeIndividualBalanceReport({
      entityType,
      entityId: activeEntityId,
      customers,
      suppliers,
      sales,
      customerTransactions,
      grns,
      supplierTransactions,
      products,
      departmentFilter: 'ALL',
      dateFrom,
      dateTo,
    });
  }, [
    isOpen,
    entityType,
    activeEntityId,
    customers,
    suppliers,
    sales,
    customerTransactions,
    grns,
    supplierTransactions,
    products,
    dateFrom,
    dateTo,
  ]);

  const whatsappHref = useMemo(() => {
    if (!report) return '#';
    const text = buildStatementWhatsAppText(report, shopProfile);
    const encoded = encodeURIComponent(text);
    const digits = (report.entityPhone || '').replace(/\D/g, '');
    if (digits.length >= 7) {
      return `https://wa.me/${digits}?text=${encoded}`;
    }
    return `https://api.whatsapp.com/send?text=${encoded}`;
  }, [report, shopProfile]);

  if (!isOpen) return null;

  const buildStatementEscPos = () => {
    const lines: ThermalDocumentLine[] = [];
    if (report) {
      lines.push({ left: 'Opening Bal', right: formatUsd(report.openingBalance) });
      lines.push({
        left: entityType === 'CUSTOMER' ? 'Invoices (+)' : 'GRVs (+)',
        right: formatUsd(report.totalIn),
      });
      lines.push({ left: 'Paid/Credit (-)', right: formatUsd(report.totalOut) });
      lines.push({ separator: true, left: '' });
      for (const line of report.lines) {
        lines.push({
          left: `${new Date(line.date).toLocaleDateString()} ${line.type}`,
          right: line.inAmount > 0 ? `+${formatUsd(line.inAmount)}` : `-${formatUsd(line.outAmount)}`,
        });
        lines.push({
          left: `  ${line.reference || line.description || ''}`,
          right: `Bal ${formatUsd(line.runningBalance)}`,
        });
      }
      lines.push({ separator: true, left: '' });
      lines.push({
        left: 'CLOSING BALANCE',
        right: formatUsd(report.closingBalance),
        bold: true,
      });
    }
    return buildDocumentEscPos(
      {
        title: `${entityType === 'CUSTOMER' ? 'CUSTOMER' : 'SUPPLIER'} STATEMENT`,
        subtitle: `${report?.entityName || ''} (${dateFrom || 'Start'} to ${dateTo || 'Today'})`,
        shopName: shopProfile.shopName || 'Muso Pos',
        shopAddress: shopProfile.address,
        shopPhone: shopProfile.phone,
        lines,
      },
      loadPrinterSettings().paperWidth
    );
  };

  const handleDownloadPdf = async () => {
    if (!report) return;
    setActionStatus(null);
    try {
      const result = downloadBalancesIndividualPdf(report, shopProfile);
      if (result.downloadBlocked) {
        const outcome = await shareExportResult(result);
        setActionStatus(outcome.message || `Prepared ${result.filename}`);
      } else {
        setActionStatus(`Downloaded ${result.filename}`);
      }
    } catch {
      setActionStatus('Could not generate PDF. Try Print instead.');
    }
  };

  const kindLabel = entityType === 'CUSTOMER' ? 'Customer' : 'Supplier';

  return (
    <div
      className="fixed inset-0 z-50 bg-black/85 print:static print:bg-white flex items-center justify-center p-2.5 sm:p-4 print:p-0 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl bg-neutral-900 print:bg-white border border-neutral-800 print:border-0 rounded-2xl p-4 sm:p-5 space-y-3 text-[12px] text-neutral-100 print:text-black max-h-[94vh] overflow-y-auto print:max-h-none"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-2 border-b border-neutral-800 print:border-black pb-2.5">
          <div>
            <div className="text-[11px] font-bold text-emerald-400 print:text-black uppercase tracking-wide">
              {shopProfile.shopName || 'Muso Pos'}
            </div>
            <h2 className="text-[17px] font-extrabold text-white print:text-black flex items-center gap-2">
              <FileText className="w-4 h-4 text-emerald-400 print:hidden shrink-0" />
              <span>
                {kindLabel} Statement{report ? ` — ${report.entityName}` : ''}
              </span>
            </h2>
            <div className="text-[11px] text-neutral-400 print:text-black mt-0.5 font-mono">
              Period: {dateFrom || 'Start'} to {dateTo || 'Today'}
              {report?.entityPhone ? ` · Phone: ${report.entityPhone}` : ''}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="print:hidden p-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-300 hover:text-white cursor-pointer"
            aria-label="Close statement"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Filters */}
        <div className="print:hidden bg-neutral-950 border border-neutral-800 rounded-xl p-3 space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div>
              <label className="text-[11px] text-neutral-400 font-semibold block mb-1">
                Start Date
              </label>
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="w-full min-h-[38px] bg-neutral-900 border border-neutral-700 rounded-xl px-2.5 text-white font-mono"
              />
            </div>
            <div>
              <label className="text-[11px] text-neutral-400 font-semibold block mb-1">
                End Date
              </label>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="w-full min-h-[38px] bg-neutral-900 border border-neutral-700 rounded-xl px-2.5 text-white font-mono"
              />
            </div>
            <div>
              <label className="text-[11px] text-neutral-400 font-semibold block mb-1">
                {kindLabel}
              </label>
              <select
                value={activeEntityId}
                onChange={(e) => setSelectedEntityId(e.target.value)}
                className="w-full min-h-[38px] bg-neutral-900 border border-neutral-700 rounded-xl px-2.5 text-white font-semibold"
              >
                {entityList.length === 0 ? (
                  <option value="">No {kindLabel.toLowerCase()}s found</option>
                ) : (
                  entityList.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                      {item.phone ? ` (${item.phone})` : ''}
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          {/* Action Buttons: Print | Download PDF | Share on WhatsApp */}
          <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-neutral-800">
            <PrintActionButton
              disabled={!report}
              getEscPosPayload={buildStatementEscPos}
              onSavePdf={handleDownloadPdf}
              onStatus={(info) => setActionStatus(info.message)}
            />
            <button
              type="button"
              disabled={!report}
              onClick={handleDownloadPdf}
              className="min-h-[36px] px-3 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-xl font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>Download PDF</span>
            </button>
            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              aria-disabled={!report}
              onClick={(e) => {
                if (!report) e.preventDefault();
              }}
              className={`min-h-[36px] px-3 rounded-xl font-bold flex items-center gap-1.5 ${
                report
                  ? 'bg-green-600 hover:bg-green-500 text-white cursor-pointer'
                  : 'bg-neutral-800 text-neutral-500 pointer-events-none'
              }`}
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>Share on WhatsApp</span>
            </a>
          </div>

          {actionStatus && (
            <div className="bg-emerald-950/60 border border-emerald-700 text-emerald-200 rounded-xl px-3 py-2 text-[11px]">
              {actionStatus}
            </div>
          )}
        </div>

        {/* Statement Body */}
        {!report ? (
          <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-6 text-center text-neutral-400">
            Select a {kindLabel.toLowerCase()} to view their statement.
          </div>
        ) : (
          <div className="space-y-2.5">
            {/* Summary Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div className="bg-neutral-950 print:bg-white border border-neutral-800 print:border-black rounded-xl p-2.5">
                <div className="text-[11px] text-neutral-400 print:text-black">
                  Opening Balance
                </div>
                <div className="font-mono font-extrabold text-[15px] text-white print:text-black">
                  {formatUsd(report.openingBalance)}
                </div>
              </div>
              <div className="bg-neutral-950 print:bg-white border border-neutral-800 print:border-black rounded-xl p-2.5">
                <div className="text-[11px] text-neutral-400 print:text-black">
                  {entityType === 'CUSTOMER' ? 'Invoices / Sales (+)' : 'GRVs / Purchases (+)'}
                </div>
                <div className="font-mono font-extrabold text-[15px] text-amber-400 print:text-black">
                  {formatUsd(report.totalIn)}
                </div>
              </div>
              <div className="bg-neutral-950 print:bg-white border border-neutral-800 print:border-black rounded-xl p-2.5">
                <div className="text-[11px] text-neutral-400 print:text-black">
                  {entityType === 'CUSTOMER'
                    ? 'Payments & Credits (-)'
                    : 'Payments Made & Credits (-)'}
                </div>
                <div className="font-mono font-extrabold text-[15px] text-emerald-400 print:text-black">
                  {formatUsd(report.totalOut)}
                </div>
              </div>
              <div className="bg-neutral-950 print:bg-white border border-neutral-800 print:border-black rounded-xl p-2.5">
                <div className="text-[11px] text-neutral-400 print:text-black">
                  Closing Balance
                </div>
                <div
                  className={`font-mono font-extrabold text-[15px] print:text-black ${
                    report.closingBalance > 0 ? 'text-amber-400' : 'text-emerald-400'
                  }`}
                >
                  {formatUsd(report.closingBalance)}
                </div>
              </div>
            </div>

            {/* Chronological Ledger Table */}
            <div className="bg-neutral-950 print:bg-white border border-neutral-800 print:border-black rounded-xl overflow-x-auto">
              <table className="w-full text-left text-[12px] print:text-black">
                <thead className="bg-neutral-900 print:bg-neutral-100 text-neutral-400 print:text-black border-b border-neutral-800 print:border-black">
                  <tr>
                    <th className="py-2.5 px-3">Date</th>
                    <th className="py-2.5 px-3">Type</th>
                    <th className="py-2.5 px-3">Ref #</th>
                    <th className="py-2.5 px-3">Details</th>
                    <th className="py-2.5 px-3 text-right">
                      {entityType === 'CUSTOMER' ? 'Invoice (+)' : 'GRV (+)'}
                    </th>
                    <th className="py-2.5 px-3 text-right">Paid / Credit (-)</th>
                    <th className="py-2.5 px-3 text-right">Running Bal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-800 print:divide-neutral-300 font-mono">
                  <tr className="bg-neutral-900/60 print:bg-neutral-50 font-bold">
                    <td colSpan={4} className="py-2 px-3 font-sans text-neutral-200 print:text-black">
                      Opening Balance ({dateFrom || 'Start'})
                    </td>
                    <td className="py-2 px-3 text-right">-</td>
                    <td className="py-2 px-3 text-right">-</td>
                    <td className="py-2 px-3 text-right text-white print:text-black">
                      {formatUsd(report.openingBalance)}
                    </td>
                  </tr>

                  {report.lines.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="py-5 px-3 text-center font-sans text-neutral-400 print:text-black"
                      >
                        No invoices, payments, or credit notes in this date range.
                      </td>
                    </tr>
                  ) : (
                    report.lines.map((line) => (
                      <tr key={line.id} className="hover:bg-neutral-900/50">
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
                          <div>{line.description || '-'}</div>
                          {line.note && (
                            <div className="text-[11px] text-amber-300/90 print:text-neutral-800 mt-0.5">
                              Note: {line.note}
                            </div>
                          )}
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

                  <tr className="bg-neutral-900 print:bg-neutral-100 font-extrabold border-t-2 border-neutral-700 print:border-black">
                    <td colSpan={4} className="py-2.5 px-3 font-sans text-white print:text-black">
                      Closing Balance ({dateTo || 'Today'})
                    </td>
                    <td className="py-2.5 px-3 text-right text-amber-400 print:text-black">
                      {formatUsd(report.totalIn)}
                    </td>
                    <td className="py-2.5 px-3 text-right text-emerald-400 print:text-black">
                      {formatUsd(report.totalOut)}
                    </td>
                    <td className="py-2.5 px-3 text-right text-white print:text-black">
                      {formatUsd(report.closingBalance)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
