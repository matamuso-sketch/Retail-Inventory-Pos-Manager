import {
  ExpenseRecord,
  GrnRecord,
  Product,
  PurchaseOrder,
  Quotation,
  StockwalkReport,
} from '../types/retail';
import { IndividualBalanceReport, SummarisedBalanceReport } from './balancesReport';
import {
  BalanceSheetData,
  getEffectiveExpenseCode,
  getEffectiveExpenseName,
  getExpenseDateKey,
  normalizeExpenseMethodLabel,
  PnlReportData,
} from './financialReports';
import { computeGrossProfitStats, computeMarkupPct, round2 } from './packUtils';
import { ExpenseExportFilterMeta } from './pdfExport';
import { StockReportRow } from './stockReport';

function escapeHtml(val: unknown): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadStockwalkReportToExcel(
  report: StockwalkReport,
  shopName: string
): void {
  const rows = report.items
    .map(
      (item) => `
      <tr>
        <td>${escapeHtml(item.sku)}</td>
        <td>${escapeHtml(item.productName)}</td>
        <td>${escapeHtml(item.category)}</td>
        <td>${item.packSize}</td>
        <td>${item.expectedUnits}</td>
        <td>${item.countedUnits}</td>
        <td>${item.varianceUnits}</td>
        <td>${item.unitCost.toFixed(4)}</td>
        <td>${item.varianceValueUsd.toFixed(2)}</td>
      </tr>`
    )
    .join('');

  const html = `
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="utf-8" /></head>
<body>
  <table border="1">
    <tr><th colspan="9" style="font-size:15px;font-weight:bold;background:#047857;color:#ffffff;">${escapeHtml(shopName || 'Muso Pos')} — Stocktake Report</th></tr>
    <tr>
      <td><b>Report Title</b></td><td colspan="3">${escapeHtml(report.title)}</td>
      <td><b>Date</b></td><td colspan="4">${escapeHtml(new Date(report.createdAt).toLocaleString())}</td>
    </tr>
    <tr>
      <td><b>Audited By</b></td><td colspan="3">${escapeHtml(report.createdBy)}</td>
      <td><b>Total Variance Value (USD)</b></td><td colspan="4">${report.totalVarianceValueUsd.toFixed(2)}</td>
    </tr>
    <tr><td colspan="9"></td></tr>
    <tr style="font-weight:bold;background:#ecfdf5;">
      <th>SKU</th>
      <th>Product Name</th>
      <th>Category</th>
      <th>Pack Size</th>
      <th>Expected Units</th>
      <th>Counted Units</th>
      <th>Variance Units</th>
      <th>Unit Cost (USD)</th>
      <th>Variance Value (USD)</th>
    </tr>
    ${rows}
    <tr style="font-weight:bold;background:#f3f4f6;">
      <td colspan="4">TOTALS (${report.items.length} products)</td>
      <td>${report.totalExpectedUnits}</td>
      <td>${report.totalCountedUnits}</td>
      <td>${report.totalVarianceUnits}</td>
      <td></td>
      <td>${report.totalVarianceValueUsd.toFixed(2)}</td>
    </tr>
  </table>
</body>
</html>`.trim();

  const safeTitle = report.title.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 40) || 'Stocktake';
  const datePart = report.createdAt.slice(0, 10);
  const blob = new Blob(['\ufeff', html], {
    type: 'application/vnd.ms-excel;charset=utf-8;',
  });
  triggerDownload(blob, `${safeTitle}_${datePart}.xls`);
}

export function downloadAllStockwalkReportsToExcel(
  reports: StockwalkReport[],
  shopName: string
): void {
  const sections = reports
    .map((report) => {
      const rows = report.items
        .map(
          (item) => `
        <tr>
          <td>${escapeHtml(report.title)}</td>
          <td>${escapeHtml(new Date(report.createdAt).toLocaleDateString())}</td>
          <td>${escapeHtml(report.createdBy)}</td>
          <td>${escapeHtml(item.sku)}</td>
          <td>${escapeHtml(item.productName)}</td>
          <td>${escapeHtml(item.category)}</td>
          <td>${item.packSize}</td>
          <td>${item.expectedUnits}</td>
          <td>${item.countedUnits}</td>
          <td>${item.varianceUnits}</td>
          <td>${item.unitCost.toFixed(4)}</td>
          <td>${item.varianceValueUsd.toFixed(2)}</td>
        </tr>`
        )
        .join('');
      return rows;
    })
    .join('');

  const html = `
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="utf-8" /></head>
<body>
  <table border="1">
    <tr><th colspan="12" style="font-size:15px;font-weight:bold;background:#047857;color:#ffffff;">${escapeHtml(shopName || 'Muso Pos')} — All Stocktake Reports (${reports.length})</th></tr>
    <tr style="font-weight:bold;background:#ecfdf5;">
      <th>Report Title</th>
      <th>Date</th>
      <th>Audited By</th>
      <th>SKU</th>
      <th>Product Name</th>
      <th>Category</th>
      <th>Pack Size</th>
      <th>Expected Units</th>
      <th>Counted Units</th>
      <th>Variance Units</th>
      <th>Unit Cost (USD)</th>
      <th>Variance Value (USD)</th>
    </tr>
    ${sections}
  </table>
</body>
</html>`.trim();

  const blob = new Blob(['\ufeff', html], {
    type: 'application/vnd.ms-excel;charset=utf-8;',
  });
  triggerDownload(blob, `MusoPos_All_Stocktake_Reports_${new Date().toISOString().slice(0, 10)}.xls`);
}

export function downloadProductsCsv(products: Product[]): void {
  const header = [
    'SKU',
    'Barcode',
    'Name',
    'Category',
    'PackSize',
    'PackCostUSD',
    'UnitCostUSD',
    'SellingPriceUSD',
    'StockUnits',
    'ReorderLevel',
  ].join(',');
  const lines = products.map((p) =>
    [
      `"${(p.sku || '').replace(/"/g, '""')}"`,
      `"${(p.barcode || '').replace(/"/g, '""')}"`,
      `"${(p.name || '').replace(/"/g, '""')}"`,
      `"${(p.category || '').replace(/"/g, '""')}"`,
      p.packSize,
      p.packCost.toFixed(2),
      p.unitCost.toFixed(4),
      p.sellingPrice.toFixed(2),
      p.stockUnits,
      p.reorderLevel,
    ].join(',')
  );
  const blob = new Blob([[header, ...lines].join('\n')], { type: 'text/csv;charset=utf-8;' });
  triggerDownload(blob, `MusoPos_Products_${new Date().toISOString().slice(0, 10)}.csv`);
}

function csvCell(val: unknown): string {
  const s = String(val ?? '');
  return `"${s.replace(/"/g, '""')}"`;
}

export function downloadStockReportToExcel(
  rows: StockReportRow[],
  totals: StockReportRow,
  dateFrom: string,
  dateTo: string,
  shopName: string,
  firstColumnLabel = 'Department'
): void {
  const headers = [
    firstColumnLabel,
    'Opening Stock (at Cost Price)',
    'Purchases (at Cost Price)',
    'Stock Adjustments (at Cost Price)',
    'Stocktake Variance (at Cost Price)',
    'Sales (at Selling Price)',
    'Gross Profit %',
    'Closing Stock (at Cost Price)',
  ];

  const formatRow = (r: StockReportRow): string =>
    [
      csvCell(r.department),
      r.openingStockCost.toFixed(2),
      r.purchasesCost.toFixed(2),
      r.adjustmentsCost.toFixed(2),
      r.varianceCost.toFixed(2),
      r.salesSelling.toFixed(2),
      `${r.grossProfitPct.toFixed(1)}%`,
      r.closingStockCost.toFixed(2),
    ].join(',');

  const safeShop = (shopName || 'MusoPos').replace(/[^a-zA-Z0-9_\-]/g, '_') || 'MusoPos';
  const csvLines = [
    headers.map(csvCell).join(','),
    ...rows.map(formatRow),
    formatRow(totals),
  ];

  const blob = new Blob(['\ufeff', csvLines.join('\r\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  triggerDownload(
    blob,
    `${safeShop}_Stockwalk_${dateFrom || 'start'}_to_${dateTo || 'today'}.csv`
  );
}

export function downloadOrderToExcel(
  po: PurchaseOrder,
  shopName: string,
  products: Product[]
): void {
  let totalCost = 0;
  let totalSell = 0;

  const lineRows = po.items
    .map((line) => {
      const selling =
        line.sellingPrice ?? products.find((p) => p.id === line.productId)?.sellingPrice ?? 0;
      const lineTotal = round2(line.qtyPacks * line.packCost);
      const { grossProfitPct } = computeGrossProfitStats(line.unitCost, selling);
      totalCost = round2(totalCost + lineTotal);
      totalSell = round2(totalSell + line.qtyUnits * selling);
      return `
      <tr>
        <td>${escapeHtml(line.productName)}</td>
        <td>${line.qtyPacks}</td>
        <td>${line.packSize}</td>
        <td>${line.qtyUnits}</td>
        <td>${line.packCost.toFixed(2)}</td>
        <td>${line.unitCost.toFixed(4)}</td>
        <td>${selling.toFixed(2)}</td>
        <td>${grossProfitPct.toFixed(1)}%</td>
        <td>${lineTotal.toFixed(2)}</td>
      </tr>`;
    })
    .join('');

  const totalGp = computeGrossProfitStats(totalCost, totalSell).grossProfitPct;

  const html = `
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="utf-8" /></head>
<body>
  <table border="1">
    <tr><th colspan="9" style="font-size:15px;font-weight:bold;background:#047857;color:#ffffff;">${escapeHtml(shopName || 'Muso Pos')} — Purchase Order ${escapeHtml(po.poNumber)}</th></tr>
    <tr>
      <td><b>Supplier</b></td><td colspan="3">${escapeHtml(po.supplierName)}</td>
      <td><b>Status</b></td><td colspan="4">${escapeHtml(po.status)}</td>
    </tr>
    <tr>
      <td><b>Invoice #</b></td><td colspan="3">${escapeHtml(po.invoiceNumber || '-')}</td>
      <td><b>Reference #</b></td><td colspan="4">${escapeHtml(po.referenceNumber || '-')}</td>
    </tr>
    <tr>
      <td><b>Date</b></td><td colspan="3">${escapeHtml(new Date(po.createdAt).toLocaleString())}</td>
      <td><b>Created By</b></td><td colspan="4">${escapeHtml(po.createdBy)}</td>
    </tr>
    <tr><td colspan="9"></td></tr>
    <tr style="font-weight:bold;background:#ecfdf5;">
      <th>Product</th>
      <th>Packs</th>
      <th>Pack Size</th>
      <th>Total Units</th>
      <th>Pack Cost (USD)</th>
      <th>Unit Cost (USD)</th>
      <th>Selling Price (USD)</th>
      <th>Gross Profit %</th>
      <th>Line Total Cost (USD)</th>
    </tr>
    ${lineRows}
    <tr style="font-weight:bold;background:#f3f4f6;">
      <td colspan="6">TOTALS (${po.items.length} lines)</td>
      <td>${totalSell.toFixed(2)}</td>
      <td>${totalGp.toFixed(1)}%</td>
      <td>${totalCost.toFixed(2)}</td>
    </tr>
  </table>
</body>
</html>`.trim();

  const blob = new Blob(['\ufeff', html], {
    type: 'application/vnd.ms-excel;charset=utf-8;',
  });
  triggerDownload(blob, `${po.poNumber}_${po.createdAt.slice(0, 10)}.xls`);
}

export function downloadGrnToExcel(
  grn: GrnRecord,
  shopName: string,
  products: Product[]
): void {
  let totalCost = 0;
  let totalSell = 0;

  const lineRows = grn.items
    .map((line) => {
      const selling =
        line.sellingPrice ?? products.find((p) => p.id === line.productId)?.sellingPrice ?? 0;
      const markupPct =
        line.markupPct !== undefined ? line.markupPct : computeMarkupPct(line.unitCost, selling);
      const { grossProfitPct } = computeGrossProfitStats(line.unitCost, selling);
      totalCost = round2(totalCost + line.lineTotalUsd);
      totalSell = round2(totalSell + line.qtyUnits * selling);
      return `
      <tr>
        <td>${escapeHtml(line.productName)}</td>
        <td>${line.qtyPacks}</td>
        <td>${line.packSize}</td>
        <td>${line.qtyUnits}</td>
        <td>${line.unitCost.toFixed(4)}</td>
        <td>${markupPct.toFixed(1)}%</td>
        <td>${selling.toFixed(2)}</td>
        <td>${grossProfitPct.toFixed(1)}%</td>
        <td>${line.lineTotalUsd.toFixed(2)}</td>
      </tr>`;
    })
    .join('');

  const totalGp = computeGrossProfitStats(totalCost, totalSell).grossProfitPct;

  const html = `
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="utf-8" /></head>
<body>
  <table border="1">
    <tr><th colspan="9" style="font-size:15px;font-weight:bold;background:#047857;color:#ffffff;">${escapeHtml(shopName || 'Muso Pos')} — GRV ${escapeHtml(grn.grnNumber)}</th></tr>
    <tr>
      <td><b>Supplier</b></td><td colspan="3">${escapeHtml(grn.supplierName)}</td>
      <td><b>Payment</b></td><td colspan="4">${escapeHtml(grn.paymentType)} (Paid: ${grn.paidUsd.toFixed(2)} / Credit: ${grn.creditBalanceUsd.toFixed(2)})</td>
    </tr>
    <tr>
      <td><b>Invoice #</b></td><td colspan="3">${escapeHtml(grn.invoiceNumber || '-')}</td>
      <td><b>Reference #</b></td><td colspan="4">${escapeHtml(grn.paymentReference || '-')}</td>
    </tr>
    <tr>
      <td><b>Date</b></td><td colspan="3">${escapeHtml(new Date(grn.createdAt).toLocaleString())}</td>
      <td><b>Received By</b></td><td colspan="4">${escapeHtml(grn.receivedBy)}</td>
    </tr>
    <tr><td colspan="9"></td></tr>
    <tr style="font-weight:bold;background:#ecfdf5;">
      <th>Product</th>
      <th>Packs</th>
      <th>Pack Size</th>
      <th>Total Units</th>
      <th>Cost Price / Unit</th>
      <th>Markup %</th>
      <th>New Selling Price</th>
      <th>Gross Profit %</th>
      <th>Line Total Cost (USD)</th>
    </tr>
    ${lineRows}
    <tr style="font-weight:bold;background:#f3f4f6;">
      <td colspan="6">TOTALS (${grn.items.length} lines)</td>
      <td>${totalSell.toFixed(2)}</td>
      <td>${totalGp.toFixed(1)}%</td>
      <td>${totalCost.toFixed(2)}</td>
    </tr>
  </table>
</body>
</html>`.trim();

  const blob = new Blob(['\ufeff', html], {
    type: 'application/vnd.ms-excel;charset=utf-8;',
  });
  triggerDownload(blob, `${grn.grnNumber}_${grn.createdAt.slice(0, 10)}.xls`);
}

export function downloadBalancesIndividualToExcel(
  report: IndividualBalanceReport,
  shopName: string
): void {
  const kindLabel = report.entityType === 'CUSTOMER' ? 'Customer' : 'Supplier';
  const rowsHtml = report.lines
    .map(
      (line) => `
      <tr>
        <td>${escapeHtml(new Date(line.date).toLocaleDateString())}</td>
        <td>${escapeHtml(line.type)}</td>
        <td>${escapeHtml(line.reference || '-')}</td>
        <td>${escapeHtml(line.description)}</td>
        <td>${line.inAmount.toFixed(2)}</td>
        <td>${line.outAmount.toFixed(2)}</td>
        <td>${line.runningBalance.toFixed(2)}</td>
      </tr>`
    )
    .join('');

  const html = `
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="utf-8" /></head>
<body>
  <table border="1">
    <tr><th colspan="7" style="font-size:15px;font-weight:bold;background:#047857;color:#ffffff;">${escapeHtml(shopName || 'Muso Pos')} — ${kindLabel} Statement (${escapeHtml(report.entityName)})</th></tr>
    <tr>
      <td><b>Period</b></td><td colspan="3">${escapeHtml(report.dateFrom || 'Start')} to ${escapeHtml(report.dateTo || 'Today')}</td>
      <td><b>Phone</b></td><td colspan="2">${escapeHtml(report.entityPhone || 'N/A')}</td>
    </tr>
    <tr><td colspan="7"></td></tr>
    <tr style="font-weight:bold;background:#ecfdf5;">
      <th>Date</th>
      <th>Type</th>
      <th>Reference / Invoice</th>
      <th>Description</th>
      <th>Total In (+)</th>
      <th>Total Out (-)</th>
      <th>Balance</th>
    </tr>
    <tr style="font-weight:bold;background:#f9fafb;">
      <td colspan="4">Opening Balance</td>
      <td></td>
      <td></td>
      <td>${report.openingBalance.toFixed(2)}</td>
    </tr>
    ${rowsHtml}
    <tr style="font-weight:bold;background:#f3f4f6;">
      <td colspan="4">CLOSING BALANCE</td>
      <td>${report.totalIn.toFixed(2)}</td>
      <td>${report.totalOut.toFixed(2)}</td>
      <td>${report.closingBalance.toFixed(2)}</td>
    </tr>
  </table>
</body>
</html>`.trim();

  const safeName = report.entityName.replace(/[^a-zA-Z0-9_\-]/g, '_') || kindLabel;
  const blob = new Blob(['\ufeff', html], {
    type: 'application/vnd.ms-excel;charset=utf-8;',
  });
  triggerDownload(
    blob,
    `${kindLabel}_Statement_${safeName}_${report.dateFrom || 'start'}_to_${report.dateTo || 'today'}.xls`
  );
}

export function downloadBalancesSummarisedToExcel(
  report: SummarisedBalanceReport,
  shopName: string
): void {
  const kindLabel = report.entityType === 'CUSTOMER' ? 'Customer' : 'Supplier';
  const rowsHtml = report.rows
    .map(
      (r) => `
      <tr>
        <td>${escapeHtml(r.entityName)}</td>
        <td>${escapeHtml(r.phone || '-')}</td>
        <td>${r.openingBalance.toFixed(2)}</td>
        <td>${r.totalIn.toFixed(2)}</td>
        <td>${r.totalOut.toFixed(2)}</td>
        <td>${r.closingBalance.toFixed(2)}</td>
      </tr>`
    )
    .join('');

  const html = `
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="utf-8" /></head>
<body>
  <table border="1">
    <tr><th colspan="6" style="font-size:15px;font-weight:bold;background:#047857;color:#ffffff;">${escapeHtml(shopName || 'Muso Pos')} — ${kindLabel} Balances Summary</th></tr>
    <tr>
      <td><b>Period</b></td><td colspan="5">${escapeHtml(report.dateFrom || 'Start')} to ${escapeHtml(report.dateTo || 'Today')}</td>
    </tr>
    <tr><td colspan="6"></td></tr>
    <tr style="font-weight:bold;background:#ecfdf5;">
      <th>${kindLabel} Name</th>
      <th>Phone</th>
      <th>Opening Balance</th>
      <th>Total In</th>
      <th>Total Out</th>
      <th>Closing Balance</th>
    </tr>
    ${rowsHtml}
    <tr style="font-weight:bold;background:#f3f4f6;">
      <td colspan="2">TOTAL</td>
      <td>${report.totals.openingBalance.toFixed(2)}</td>
      <td>${report.totals.totalIn.toFixed(2)}</td>
      <td>${report.totals.totalOut.toFixed(2)}</td>
      <td>${report.totals.closingBalance.toFixed(2)}</td>
    </tr>
  </table>
</body>
</html>`.trim();

  const blob = new Blob(['\ufeff', html], {
    type: 'application/vnd.ms-excel;charset=utf-8;',
  });
  triggerDownload(
    blob,
    `${kindLabel}_Balances_Summary_${report.dateFrom || 'start'}_to_${report.dateTo || 'today'}.xls`
  );
}

export function downloadQuotationToExcel(
  quotation: Quotation,
  shopName: string
): void {
  const lineRows = quotation.items
    .map(
      (line) => `
      <tr>
        <td>${escapeHtml(line.productName)}</td>
        <td>${line.qty}</td>
        <td>${escapeHtml(line.unitName)}</td>
        <td>${line.qtyUnits}</td>
        <td>${line.unitPrice.toFixed(2)}</td>
        <td>${line.discountUsd.toFixed(2)}</td>
        <td>${line.grossProfitPct.toFixed(1)}%</td>
        <td>${line.lineTotal.toFixed(2)}</td>
      </tr>`
    )
    .join('');

  const html = `
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="utf-8" /></head>
<body>
  <table border="1">
    <tr><th colspan="8" style="font-size:15px;font-weight:bold;background:#047857;color:#ffffff;">${escapeHtml(shopName || 'Muso Pos')} — Quotation ${escapeHtml(quotation.quotationNumber)}</th></tr>
    <tr>
      <td><b>Customer</b></td><td colspan="3">${escapeHtml(quotation.customerName)}${quotation.customerPhone ? ` (${escapeHtml(quotation.customerPhone)})` : ''}</td>
      <td><b>Status</b></td><td colspan="3">${escapeHtml(quotation.status)}</td>
    </tr>
    <tr>
      <td><b>Date</b></td><td colspan="3">${escapeHtml(quotation.date)}</td>
      <td><b>Valid Until</b></td><td colspan="3">${escapeHtml(quotation.validUntil)}</td>
    </tr>
    <tr>
      <td><b>Reference #</b></td><td colspan="3">${escapeHtml(quotation.referenceNumber || '-')}</td>
      <td><b>Created By</b></td><td colspan="3">${escapeHtml(quotation.createdBy)}</td>
    </tr>
    <tr><td colspan="8"></td></tr>
    <tr style="font-weight:bold;background:#ecfdf5;">
      <th>Product</th>
      <th>Qty</th>
      <th>Unit</th>
      <th>Base Units</th>
      <th>Unit Price (USD)</th>
      <th>Discount (USD)</th>
      <th>Gross Profit %</th>
      <th>Line Total (USD)</th>
    </tr>
    ${lineRows}
    <tr style="font-weight:bold;background:#f3f4f6;">
      <td colspan="5">TOTALS (${quotation.items.length} lines)</td>
      <td>${quotation.discountTotalUsd.toFixed(2)}</td>
      <td></td>
      <td>${quotation.totalUsd.toFixed(2)}</td>
    </tr>
  </table>
</body>
</html>`.trim();

  const blob = new Blob(['\ufeff', html], {
    type: 'application/vnd.ms-excel;charset=utf-8;',
  });
  triggerDownload(blob, `${quotation.quotationNumber}_${quotation.date}.xls`);
}

export function downloadExpensesToExcel(
  expenses: ExpenseRecord[],
  filtersMeta: ExpenseExportFilterMeta,
  shopName: string
): void {
  const totalAmount = round2(expenses.reduce((s, e) => s + (Number(e.amountUsd) || 0), 0));
  const byCategory = new Map<string, number>();

  const rowsHtml = expenses
    .map((exp) => {
      const code = getEffectiveExpenseCode(exp);
      const name = getEffectiveExpenseName(exp);
      const dateKey = getExpenseDateKey(exp);
      const category = exp.category || 'Operations';
      const methodLabel = normalizeExpenseMethodLabel(exp.paymentMethod);
      const paidLabel = exp.isPaid === false ? 'Unpaid (Accrual)' : 'Paid';
      const amt = round2(Number(exp.amountUsd) || 0);
      byCategory.set(category, round2((byCategory.get(category) || 0) + amt));
      return `
      <tr>
        <td>${escapeHtml(code)}</td>
        <td>${escapeHtml(name)}</td>
        <td>${escapeHtml(dateKey)}</td>
        <td>${escapeHtml(category)}</td>
        <td>${escapeHtml(methodLabel)}</td>
        <td>${escapeHtml(paidLabel)}</td>
        <td>${escapeHtml(exp.supplierOrPayee || '-')}</td>
        <td>${escapeHtml(exp.referenceNumber || '-')}</td>
        <td>${escapeHtml(exp.approvalStatus || 'APPROVED')}</td>
        <td>${amt.toFixed(2)}</td>
      </tr>`;
    })
    .join('');

  const catRows = Array.from(byCategory.entries())
    .sort((a, b) => b[1] - a[1])
    .map(
      ([cat, amt]) => `
      <tr>
        <td colspan="9">Category Total: ${escapeHtml(cat)}</td>
        <td><b>${amt.toFixed(2)}</b></td>
      </tr>`
    )
    .join('');

  const html = `
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="utf-8" /></head>
<body>
  <table border="1">
    <tr><th colspan="10" style="font-size:15px;font-weight:bold;background:#047857;color:#ffffff;">${escapeHtml(shopName || 'Muso Pos')} — Expenses Report</th></tr>
    <tr>
      <td><b>Period</b></td><td colspan="4">${escapeHtml(filtersMeta.dateFrom || 'Start')} to ${escapeHtml(filtersMeta.dateTo || 'Today')}</td>
      <td><b>Category</b></td><td colspan="4">${escapeHtml(filtersMeta.category && filtersMeta.category !== 'ALL' ? filtersMeta.category : 'All')}</td>
    </tr>
    <tr><td colspan="10"></td></tr>
    <tr style="font-weight:bold;background:#ecfdf5;">
      <th>Code</th>
      <th>Expense Name</th>
      <th>Date</th>
      <th>Category</th>
      <th>Payment Method</th>
      <th>Payment Status</th>
      <th>Supplier / Payee</th>
      <th>Reference #</th>
      <th>Approval Status</th>
      <th>Amount (USD)</th>
    </tr>
    ${rowsHtml}
    <tr style="font-weight:bold;background:#f3f4f6;">
      <td colspan="9">TOTAL EXPENSES (Count: ${expenses.length})</td>
      <td>${totalAmount.toFixed(2)}</td>
    </tr>
    ${catRows}
  </table>
</body>
</html>`.trim();

  const blob = new Blob(['\ufeff', html], {
    type: 'application/vnd.ms-excel;charset=utf-8;',
  });
  triggerDownload(
    blob,
    `Expenses_${filtersMeta.dateFrom || 'start'}_to_${filtersMeta.dateTo || 'today'}.xls`
  );
}

export function downloadPnlToExcel(pnl: PnlReportData, shopName: string): void {
  const expenseRows = pnl.expenseGroups
    .map(
      (g) => `
      <tr>
        <td>${escapeHtml(g.expenseCode)}</td>
        <td>${escapeHtml(g.expenseName)}</td>
        <td>${escapeHtml(g.category)} (${g.count}x)</td>
        <td>${g.totalUsd.toFixed(2)}</td>
      </tr>`
    )
    .join('');

  const html = `
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="utf-8" /></head>
<body>
  <table border="1">
    <tr><th colspan="4" style="font-size:15px;font-weight:bold;background:#047857;color:#ffffff;">${escapeHtml(shopName || 'Muso Pos')} — Profit &amp; Loss Statement</th></tr>
    <tr>
      <td><b>Period</b></td><td>${escapeHtml(pnl.dateFrom || 'Start')} to ${escapeHtml(pnl.dateTo || 'Today')}</td>
      <td><b>Department</b></td><td>${escapeHtml(pnl.department || 'ALL')}</td>
    </tr>
    <tr><td colspan="4"></td></tr>
    <tr style="font-weight:bold;background:#ecfdf5;">
      <th>Code</th>
      <th>Line Item</th>
      <th>Details / Notes</th>
      <th>Amount (USD)</th>
    </tr>
    <tr>
      <td>REV</td>
      <td><b>Sales (at Selling Price)</b></td>
      <td>Gross Sales Revenue</td>
      <td><b>${pnl.salesRevenue.toFixed(2)}</b></td>
    </tr>
    <tr>
      <td>COGS</td>
      <td>Less: Cost of Goods Sold (at Cost Price)</td>
      <td>Cost of inventory sold</td>
      <td>-${pnl.cogs.toFixed(2)}</td>
    </tr>
    <tr style="font-weight:bold;background:#ecfdf5;">
      <td>GP</td>
      <td>= Gross Profit</td>
      <td>Gross Profit %: ${pnl.grossProfitPct.toFixed(1)}%</td>
      <td>${pnl.grossProfit.toFixed(2)}</td>
    </tr>
    <tr><th colspan="4" style="text-align:left;background:#f3f4f6;">Less: Operating Expenses (from Approved Expenses)</th></tr>
    ${expenseRows || '<tr><td colspan="3">No approved expenses in period</td><td>0.00</td></tr>'}
    <tr style="font-weight:bold;background:#fef2f2;">
      <td>EXP</td>
      <td>Total Expenses</td>
      <td>${pnl.expenseGroups.length} expense group(s)</td>
      <td>-${pnl.totalExpenses.toFixed(2)}</td>
    </tr>
    <tr style="font-weight:bold;background:#ecfdf5;">
      <td>NET</td>
      <td>= Net Profit Before Tax</td>
      <td>Net Profit %: ${pnl.netProfitPct.toFixed(1)}%</td>
      <td>${pnl.netProfitBeforeTax.toFixed(2)}</td>
    </tr>
  </table>
</body>
</html>`.trim();

  const blob = new Blob(['\ufeff', html], {
    type: 'application/vnd.ms-excel;charset=utf-8;',
  });
  triggerDownload(
    blob,
    `Profit_And_Loss_${pnl.dateFrom || 'start'}_to_${pnl.dateTo || 'today'}.xls`
  );
}

export function downloadBalanceSheetToExcel(bs: BalanceSheetData, shopName: string): void {
  const html = `
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="utf-8" /></head>
<body>
  <table border="1">
    <tr><th colspan="3" style="font-size:15px;font-weight:bold;background:#047857;color:#ffffff;">${escapeHtml(shopName || 'Muso Pos')} — Balance Sheet</th></tr>
    <tr>
      <td><b>As At Date</b></td>
      <td>${escapeHtml(bs.asAtDate)}</td>
      <td><b>${bs.isBalanced ? 'BALANCED' : `OUT OF BALANCE (Diff: ${bs.difference.toFixed(2)})`}</b></td>
    </tr>
    <tr><td colspan="3"></td></tr>
    <tr style="font-weight:bold;background:#ecfdf5;"><th colspan="2">ASSETS</th><th>Amount (USD)</th></tr>
    <tr><td colspan="2">Cash on Hand</td><td>${bs.cashOnHand.toFixed(2)}</td></tr>
    <tr><td colspan="2">Bank</td><td>${bs.bankBalance.toFixed(2)}</td></tr>
    <tr><td colspan="2">Mobile Money</td><td>${bs.mobileMoneyBalance.toFixed(2)}</td></tr>
    <tr><td colspan="2">Stock at Cost (Closing Stock)</td><td>${bs.stockAtCost.toFixed(2)}</td></tr>
    <tr><td colspan="2">Customer Balances (What Customers Owe You)</td><td>${bs.customerBalances.toFixed(2)}</td></tr>
    <tr style="font-weight:bold;background:#f3f4f6;"><td colspan="2">Total Assets</td><td>${bs.totalAssets.toFixed(2)}</td></tr>

    <tr><td colspan="3"></td></tr>
    <tr style="font-weight:bold;background:#ecfdf5;"><th colspan="2">LIABILITIES</th><th>Amount (USD)</th></tr>
    <tr><td colspan="2">Supplier Balances (What You Owe Suppliers)</td><td>${bs.supplierBalances.toFixed(2)}</td></tr>
    <tr><td colspan="2">Unpaid Expenses / Accruals</td><td>${bs.unpaidExpensesAccruals.toFixed(2)}</td></tr>
    <tr style="font-weight:bold;background:#f3f4f6;"><td colspan="2">Total Liabilities</td><td>${bs.totalLiabilities.toFixed(2)}</td></tr>

    <tr><td colspan="3"></td></tr>
    <tr style="font-weight:bold;background:#ecfdf5;"><th colspan="2">EQUITY</th><th>Amount (USD)</th></tr>
    <tr><td colspan="2">Opening Capital</td><td>${bs.openingCapital.toFixed(2)}</td></tr>
    <tr><td colspan="2">Net Profit (from P&amp;L)</td><td>${bs.netProfitForPeriod.toFixed(2)}</td></tr>
    <tr><td colspan="2">Less: Drawings</td><td>-${bs.drawings.toFixed(2)}</td></tr>
    <tr style="font-weight:bold;background:#f3f4f6;"><td colspan="2">Total Equity</td><td>${bs.totalEquity.toFixed(2)}</td></tr>

    <tr><td colspan="3"></td></tr>
    <tr style="font-weight:bold;background:${bs.isBalanced ? '#ecfdf5' : '#fef2f2'};">
      <td>Check: Assets = Liabilities + Equity</td>
      <td>${bs.isBalanced ? 'BALANCED' : `OUT OF BALANCE (Diff: ${bs.difference.toFixed(2)})`}</td>
      <td>${bs.totalLiabilitiesAndEquity.toFixed(2)}</td>
    </tr>
  </table>
</body>
</html>`.trim();

  const blob = new Blob(['\ufeff', html], {
    type: 'application/vnd.ms-excel;charset=utf-8;',
  });
  triggerDownload(blob, `Balance_Sheet_As_At_${bs.asAtDate}.xls`);
}



