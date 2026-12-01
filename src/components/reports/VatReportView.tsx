import React, { useMemo, useState } from 'react';
import { Percent } from 'lucide-react';
import { useRetail } from '../../context/RetailContext';
import { DEFAULT_CATEGORIES } from '../../types/retail';
import {
  buildCsvBlob,
  buildXlsxBlob,
  deliverExportFile,
  sanitizeFilename,
} from '../../utils/exportDelivery';
import { formatUsd, round2 } from '../../utils/packUtils';
import { getMonthStartLocalDateKey, getTodayLocalDateKey, toLocalDateKey } from '../../utils/stockReport';
import { ReportExportBar } from './ReportExportBar';
import jsPDF from 'jspdf';

interface VatReportViewProps {
  embedded?: boolean;
}

export const VatReportView: React.FC<VatReportViewProps> = ({ embedded = true }) => {
  const { sales, grns, products, departments, shopProfile } = useRetail();
  const [dateFrom, setDateFrom] = useState(getMonthStartLocalDateKey);
  const [dateTo, setDateTo] = useState(getTodayLocalDateKey);
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [vatRateInput, setVatRateInput] = useState('15');
  const [taxMode, setTaxMode] = useState<'INCLUSIVE' | 'EXCLUSIVE'>('INCLUSIVE');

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

  const vatRatePct = Math.min(50, Math.max(0, Number(vatRateInput) || 0));

  const calcVatFromAmount = (grossAmount: number) => {
    if (vatRatePct <= 0 || grossAmount <= 0) {
      return { net: round2(grossAmount), vat: 0, total: round2(grossAmount) };
    }
    if (taxMode === 'INCLUSIVE') {
      const vat = round2((grossAmount * vatRatePct) / (100 + vatRatePct));
      const net = round2(grossAmount - vat);
      return { net, vat, total: round2(grossAmount) };
    }
    const vat = round2((grossAmount * vatRatePct) / 100);
    return { net: round2(grossAmount), vat, total: round2(grossAmount + vat) };
  };

  const vatData = useMemo(() => {
    const deptClean = deptFilter.trim().toLowerCase();

    const saleRows = sales
      .map((s) => {
        const dk = toLocalDateKey(s.createdAt);
        if (dateFrom && dk < dateFrom) return null;
        if (dateTo && dk > dateTo) return null;
        let gross = Number(s.totalUsd) || 0;
        if (deptClean !== 'all') {
          const matching = s.items.filter(
            (it) => (productDeptMap.get(it.productId) || 'other') === deptClean
          );
          if (matching.length === 0) return null;
          const fullVal = s.items.reduce((acc, it) => acc + (Number(it.lineTotal) || 0), 0);
          const deptVal = matching.reduce((acc, it) => acc + (Number(it.lineTotal) || 0), 0);
          gross = fullVal > 0 ? round2((gross * deptVal) / fullVal) : 0;
        }
        const split = calcVatFromAmount(gross);
        return {
          id: s.id,
          date: dk,
          ref: s.receiptNumber,
          party: s.customerName || 'Walk-in Customer',
          kind: 'Output (Sale)',
          netUsd: split.net,
          vatUsd: split.vat,
          grossUsd: split.total,
        };
      })
      .filter((r): r is NonNullable<typeof r> => Boolean(r));

    const grnRows = grns
      .map((g) => {
        const dk = toLocalDateKey(g.createdAt);
        if (dateFrom && dk < dateFrom) return null;
        if (dateTo && dk > dateTo) return null;
        let gross = Number(g.totalCostUsd) || 0;
        if (deptClean !== 'all') {
          const matching = g.items.filter(
            (it) => (productDeptMap.get(it.productId) || 'other') === deptClean
          );
          if (matching.length === 0) return null;
          const fullCost = g.items.reduce((acc, it) => acc + (Number(it.lineTotalUsd) || 0), 0);
          const deptCost = matching.reduce((acc, it) => acc + (Number(it.lineTotalUsd) || 0), 0);
          gross = fullCost > 0 ? round2((gross * deptCost) / fullCost) : 0;
        }
        const split = calcVatFromAmount(gross);
        return {
          id: g.id,
          date: dk,
          ref: g.grnNumber,
          party: g.supplierName || 'Supplier',
          kind: 'Input (GRV)',
          netUsd: split.net,
          vatUsd: split.vat,
          grossUsd: split.total,
        };
      })
      .filter((r): r is NonNullable<typeof r> => Boolean(r));

    const totalTaxableSalesNet = round2(saleRows.reduce((s, r) => s + r.netUsd, 0));
    const outputVatUsd = round2(saleRows.reduce((s, r) => s + r.vatUsd, 0));
    const totalSalesGross = round2(saleRows.reduce((s, r) => s + r.grossUsd, 0));

    const totalPurchasesNet = round2(grnRows.reduce((s, r) => s + r.netUsd, 0));
    const inputVatUsd = round2(grnRows.reduce((s, r) => s + r.vatUsd, 0));
    const totalPurchasesGross = round2(grnRows.reduce((s, r) => s + r.grossUsd, 0));

    const netVatPayableUsd = round2(outputVatUsd - inputVatUsd);

    return {
      saleRows,
      grnRows,
      allRows: [...saleRows, ...grnRows].sort((a, b) => b.date.localeCompare(a.date)),
      totalTaxableSalesNet,
      outputVatUsd,
      totalSalesGross,
      totalPurchasesNet,
      inputVatUsd,
      totalPurchasesGross,
      netVatPayableUsd,
    };
  }, [sales, grns, dateFrom, dateTo, deptFilter, productDeptMap, vatRatePct, taxMode]);

  const buildTabularRows = (): (string | number)[][] => [
    [`${shopProfile.shopName || 'Muso Pos'} - VAT Report`],
    [
      `Period: ${dateFrom || 'Start'} to ${dateTo || 'Today'}`,
      `Dept: ${deptFilter}`,
      `VAT Rate: ${vatRatePct}% (${taxMode})`,
    ],
    [],
    ['Summary', 'Net Excl VAT ($)', 'VAT ($)', 'Total Incl VAT ($)'],
    ['Output VAT (Sales)', vatData.totalTaxableSalesNet, vatData.outputVatUsd, vatData.totalSalesGross],
    ['Input VAT (Purchases / GRVs)', vatData.totalPurchasesNet, vatData.inputVatUsd, vatData.totalPurchasesGross],
    ['Net VAT Payable / (Claimable)', '', vatData.netVatPayableUsd, ''],
    [],
    ['Date', 'Category', 'Ref #', 'Customer / Supplier', 'Net ($)', 'VAT ($)', 'Gross ($)'],
    ...vatData.allRows.map((r) => [r.date, r.kind, r.ref, r.party, r.netUsd, r.vatUsd, r.grossUsd]),
  ];

  const handleExportPdf = () => {
    const doc = new jsPDF({ unit: 'mm', format: 'a4' });
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.text(`${shopProfile.shopName || 'Muso Pos'} — VAT Report`, 14, 16);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text(
      `Period: ${dateFrom || 'Start'} to ${dateTo || 'Today'}  |  Dept: ${deptFilter}  |  VAT ${vatRatePct}% (${taxMode})`,
      14,
      23
    );

    let y = 32;
    doc.setFont('helvetica', 'bold');
    doc.text(`Output VAT (Sales): ${formatUsd(vatData.outputVatUsd)}`, 14, y);
    doc.text(`Input VAT (Purchases): ${formatUsd(vatData.inputVatUsd)}`, 82, y);
    doc.text(`Net VAT Payable: ${formatUsd(vatData.netVatPayableUsd)}`, 194, y, { align: 'right' });
    y += 8;

    doc.setFillColor(236, 253, 245);
    doc.rect(14, y, 182, 7, 'F');
    doc.setFontSize(8);
    doc.text('Date', 16, y + 4.8);
    doc.text('Type', 38, y + 4.8);
    doc.text('Ref #', 72, y + 4.8);
    doc.text('Party', 102, y + 4.8);
    doc.text('Net', 152, y + 4.8, { align: 'right' });
    doc.text('VAT', 173, y + 4.8, { align: 'right' });
    doc.text('Total', 194, y + 4.8, { align: 'right' });
    y += 9;

    doc.setFont('helvetica', 'normal');
    vatData.allRows.slice(0, 120).forEach((r) => {
      if (y > 274) {
        doc.addPage();
        y = 16;
      }
      doc.text(r.date, 16, y);
      doc.text(r.kind, 38, y);
      doc.text(String(r.ref).slice(0, 14), 72, y);
      doc.text(String(r.party).slice(0, 22), 102, y);
      doc.text(formatUsd(r.netUsd), 152, y, { align: 'right' });
      doc.text(formatUsd(r.vatUsd), 173, y, { align: 'right' });
      doc.text(formatUsd(r.grossUsd), 194, y, { align: 'right' });
      y += 5.5;
    });

    const blob = doc.output('blob');
    const filename = `${sanitizeFilename(shopProfile.shopName || 'Muso_Pos')}_VAT_Report_${dateFrom || 'all'}.pdf`;
    return deliverExportFile({
      blob,
      filename,
      mimeType: 'application/pdf',
      summaryText: `${shopProfile.shopName || 'Muso Pos'} VAT Report (${vatRatePct}%): Net VAT ${formatUsd(vatData.netVatPayableUsd)}`,
      format: 'PDF',
    });
  };

  const handleExportExcel = () => {
    const blob = buildXlsxBlob(buildTabularRows(), 'VAT Report');
    const filename = `${sanitizeFilename(shopProfile.shopName || 'Muso_Pos')}_VAT_Report.xlsx`;
    return deliverExportFile({
      blob,
      filename,
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      summaryText: `VAT Report: Net VAT ${formatUsd(vatData.netVatPayableUsd)}`,
      format: 'XLSX',
    });
  };

  const handleExportCsv = () => {
    const blob = buildCsvBlob(buildTabularRows());
    const filename = `${sanitizeFilename(shopProfile.shopName || 'Muso_Pos')}_VAT_Report.csv`;
    return deliverExportFile({
      blob,
      filename,
      mimeType: 'text/csv;charset=utf-8;',
      summaryText: `VAT Report: Net VAT ${formatUsd(vatData.netVatPayableUsd)}`,
      format: 'CSV',
    });
  };

  return (
    <div className="space-y-3">
      <div className="print:hidden flex flex-wrap items-center justify-between gap-2">
        {!embedded ? (
          <div>
            <h1 className="text-[18px] font-bold text-white">VAT Report</h1>
            <p className="text-[12px] text-neutral-400">
              Output VAT from Sales, Input VAT from GRVs, and Net VAT Payable
            </p>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <Percent className="w-4 h-4 text-emerald-400" />
            <h2 className="text-[15px] font-bold text-white">VAT Report</h2>
          </div>
        )}
        <ReportExportBar
          compact
          onExportPdf={handleExportPdf}
          onExportExcel={handleExportExcel}
          onExportCsv={handleExportCsv}
        />
      </div>

      {/* Print Header */}
      <div className="hidden print:block border-b border-black pb-2 text-black">
        <div className="text-[17px] font-extrabold">
          {shopProfile.shopName || 'Muso Pos'} — VAT Report ({vatRatePct}% {taxMode})
        </div>
        <div className="text-[12px]">
          Period: {dateFrom || 'Start'} to {dateTo || 'Today'} · Dept: {deptFilter}
        </div>
      </div>

      {/* Filters */}
      <div className="print:hidden bg-neutral-900 border border-neutral-800 rounded-2xl p-3 grid grid-cols-2 sm:grid-cols-5 gap-2 text-[12px]">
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
          <label className="text-[11px] text-neutral-400 block mb-1">VAT Rate (%)</label>
          <input
            type="number"
            step="0.5"
            min="0"
            max="50"
            value={vatRateInput}
            onChange={(e) => setVatRateInput(e.target.value)}
            className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white font-mono"
          />
        </div>
        <div>
          <label className="text-[11px] text-neutral-400 block mb-1">Calculation</label>
          <select
            value={taxMode}
            onChange={(e) => setTaxMode(e.target.value as 'INCLUSIVE' | 'EXCLUSIVE')}
            className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white"
          >
            <option value="INCLUSIVE">Prices Include VAT</option>
            <option value="EXCLUSIVE">Add VAT on Top</option>
          </select>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[12px]">
        <div className="bg-neutral-900 print:bg-white border border-neutral-800 print:border-black rounded-xl p-3">
          <div className="text-neutral-400 print:text-black text-[11px]">
            Output VAT (Sales · {vatData.saleRows.length} receipts)
          </div>
          <div className="font-mono font-extrabold text-[17px] text-amber-400 print:text-black">
            {formatUsd(vatData.outputVatUsd)}
          </div>
          <div className="text-[11px] text-neutral-500 font-mono">
            Net: {formatUsd(vatData.totalTaxableSalesNet)} · Gross: {formatUsd(vatData.totalSalesGross)}
          </div>
        </div>

        <div className="bg-neutral-900 print:bg-white border border-neutral-800 print:border-black rounded-xl p-3">
          <div className="text-neutral-400 print:text-black text-[11px]">
            Input VAT (GRVs · {vatData.grnRows.length} vouchers)
          </div>
          <div className="font-mono font-extrabold text-[17px] text-sky-400 print:text-black">
            {formatUsd(vatData.inputVatUsd)}
          </div>
          <div className="text-[11px] text-neutral-500 font-mono">
            Net: {formatUsd(vatData.totalPurchasesNet)} · Gross: {formatUsd(vatData.totalPurchasesGross)}
          </div>
        </div>

        <div className="bg-neutral-900 print:bg-white border border-emerald-700/70 print:border-black rounded-xl p-3">
          <div className="text-neutral-400 print:text-black text-[11px]">
            {vatData.netVatPayableUsd >= 0 ? 'Net VAT Payable' : 'Net VAT Claimable'}
          </div>
          <div
            className={`font-mono font-extrabold text-[17px] print:text-black ${
              vatData.netVatPayableUsd >= 0 ? 'text-emerald-400' : 'text-sky-400'
            }`}
          >
            {formatUsd(vatData.netVatPayableUsd)}
          </div>
          <div className="text-[11px] text-neutral-500">
            Rate: {vatRatePct}% ({taxMode === 'INCLUSIVE' ? 'VAT Inclusive' : 'VAT Exclusive'})
          </div>
        </div>
      </div>

      {/* Transaction VAT Table */}
      <div className="bg-neutral-900 print:bg-white border border-neutral-800 print:border-black rounded-2xl overflow-x-auto">
        <table className="w-full text-left text-[12px] print:text-black">
          <thead className="bg-neutral-950 print:bg-neutral-100 text-neutral-400 print:text-black border-b border-neutral-800 print:border-black">
            <tr>
              <th className="py-2.5 px-3">Date</th>
              <th className="py-2.5 px-3">Type</th>
              <th className="py-2.5 px-3">Ref #</th>
              <th className="py-2.5 px-3">Customer / Supplier</th>
              <th className="py-2.5 px-3 text-right">Net ($)</th>
              <th className="py-2.5 px-3 text-right">VAT ($)</th>
              <th className="py-2.5 px-3 text-right">Gross ($)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-800 print:divide-neutral-300 font-mono">
            {vatData.allRows.length === 0 ? (
              <tr>
                <td
                  colSpan={7}
                  className="py-5 px-3 text-center font-sans text-neutral-400 print:text-black"
                >
                  No sales or GRV purchases recorded in this period.
                </td>
              </tr>
            ) : (
              vatData.allRows.map((row) => (
                <tr key={row.id} className="hover:bg-neutral-800/40">
                  <td className="py-2 px-3 whitespace-nowrap">{row.date}</td>
                  <td className="py-2 px-3 font-sans">
                    <span
                      className={`text-[11px] font-semibold px-1.5 py-0.5 rounded ${
                        row.kind.startsWith('Output')
                          ? 'bg-amber-950/60 text-amber-300 print:text-black'
                          : 'bg-sky-950/60 text-sky-300 print:text-black'
                      }`}
                    >
                      {row.kind}
                    </span>
                  </td>
                  <td className="py-2 px-3 text-white print:text-black">{row.ref}</td>
                  <td className="py-2 px-3 font-sans text-neutral-300 print:text-black">{row.party}</td>
                  <td className="py-2 px-3 text-right text-neutral-300 print:text-black">
                    {formatUsd(row.netUsd)}
                  </td>
                  <td className="py-2 px-3 text-right text-emerald-400 print:text-black font-bold">
                    {formatUsd(row.vatUsd)}
                  </td>
                  <td className="py-2 px-3 text-right text-white print:text-black">
                    {formatUsd(row.grossUsd)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
