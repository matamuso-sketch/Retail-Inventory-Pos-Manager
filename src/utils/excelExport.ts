import { Product, StockwalkReport } from '../types/retail';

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
    <tr><th colspan="9" style="font-size:15px;font-weight:bold;background:#047857;color:#ffffff;">${escapeHtml(shopName || 'Muso Pos')} — Stockwalk Audit Report</th></tr>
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

  const safeTitle = report.title.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 40) || 'Stockwalk';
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
    <tr><th colspan="12" style="font-size:15px;font-weight:bold;background:#047857;color:#ffffff;">${escapeHtml(shopName || 'Muso Pos')} — All Stockwalk Reports (${reports.length})</th></tr>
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
  triggerDownload(blob, `MusoPos_All_Stockwalk_Reports_${new Date().toISOString().slice(0, 10)}.xls`);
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
