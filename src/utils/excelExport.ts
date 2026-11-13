import { StocktakeSession, Product } from '../types';

export interface StockwalkFinancialTotals {
  openingStock: number;
  purchases: number;
  salesAtCost: number;
  stockAdjustments: number;
  stocktakeVariances: number;
  closingStock: number;
  salesAtSellingPrice: number;
  grossProfit: number;
  grossProfitMargin: number;
}

/**
 * Generates and triggers download of a full Excel-compatible CSV spreadsheet
 * with UTF-8 BOM so Microsoft Excel, Google Sheets, and Numbers open it cleanly
 * with proper columns, currency formatting, and variance calculations.
 */
export function exportStockwalkToExcel(
  session: StocktakeSession,
  products?: Product[],
  financials?: StockwalkFinancialTotals,
  options?: { hideCosts?: boolean }
) {
  const hideCosts = Boolean(options?.hideCosts);
  const productCategoryMap = new Map<string, string>();
  if (products) {
    products.forEach((p) => {
      productCategoryMap.set(p.id, p.category || 'General');
    });
  }

  // UTF-8 BOM for Microsoft Excel compatibility
  const BOM = '\uFEFF';

  // Excel Header metadata rows
  const metaRows: string[][] = [
    ['RETAILOS STORE INVENTORY - PHYSICAL STOCKWALK AUDIT SPREADSHEET'],
    ['Audit Session #', session.sessionNumber],
    ['Audit Title', session.title],
    ['Lead Auditor', session.auditorName],
    ['Audit Scope', session.scope || 'ALL_STORE'],
    ['Audit Status', session.status],
    ['Date Started', new Date(session.startedAt).toLocaleString()],
    ['Date Completed', session.completedAt ? new Date(session.completedAt).toLocaleString() : 'In Progress'],
    ['Total Discrepancies Count', String(session.totalVarianceCount)],
    ['Total Valuation Variance ($)', hideCosts ? 'RESTRICTED' : `$${session.totalVarianceValue.toFixed(2)}`],
    [], // empty row separator
  ];

  // Insert Trading & Inventory Valuation Totals if provided and permitted
  if (financials && !hideCosts) {
    metaRows.push(
      ['STORE INVENTORY TRADING & VALUATION RECONCILIATION (TOTALS ONLY)'],
      [
        'Opening Stock ($)',
        'Add: Purchases (GRV) ($)',
        'Less: Sales @ Cost (COGS) ($)',
        'Less: Stock Adjustments ($)',
        'Stocktake Variances ($)',
        'Closing Stock Value ($)',
        'Sales @ Selling Price ($)',
        'Gross Profit ($)',
        'Gross Profit Margin (%)',
      ],
      [
        financials.openingStock.toFixed(2),
        financials.purchases.toFixed(2),
        financials.salesAtCost.toFixed(2),
        financials.stockAdjustments.toFixed(2),
        financials.stocktakeVariances >= 0 ? `+${financials.stocktakeVariances.toFixed(2)}` : financials.stocktakeVariances.toFixed(2),
        financials.closingStock.toFixed(2),
        financials.salesAtSellingPrice.toFixed(2),
        financials.grossProfit.toFixed(2),
        `${financials.grossProfitMargin.toFixed(1)}%`,
      ],
      ['Formula: Closing Stock = Opening Stock + Purchases - Sales @ Cost - Adjustments + Variances | Gross Profit = Sales @ Selling Price - Sales @ Cost'],
      []
    );
  }

  // Column headers (Excel columns A through L)
  const headers = [
    'Row #',
    'Product Name',
    'Category',
    'SKU',
    'Barcode',
    'Unit Cost ($)',
    'System Expected Qty',
    'Physical Counted Qty',
    'Variance Qty',
    'Variance Value ($)',
    'Audit Status',
    'Auditor Notes',
  ];

  // Data rows
  const dataRows = session.items.map((item, idx) => {
    const category = productCategoryMap.get(item.productId) || 'Inventory';
    const status =
      item.varianceQty === 0
        ? 'VERIFIED_MATCH'
        : item.varianceQty > 0
        ? 'SURPLUS (+)'
        : 'DEFICIT / SHRINKAGE (-)';

    return [
      String(idx + 1),
      escapeCsvCell(item.productName),
      escapeCsvCell(category),
      escapeCsvCell(item.sku),
      escapeCsvCell(item.barcode),
      hideCosts ? 'RESTRICTED' : item.unitCost.toFixed(2),
      String(item.systemStock),
      String(item.countedStock),
      String(item.varianceQty),
      hideCosts ? 'RESTRICTED' : item.varianceValue.toFixed(2),
      status,
      escapeCsvCell(item.notes || ''),
    ];
  });

  // Calculate totals for Excel summary row
  const totalSystemQty = session.items.reduce((s, it) => s + it.systemStock, 0);
  const totalCountedQty = session.items.reduce((s, it) => s + it.countedStock, 0);
  const totalVarianceQty = session.items.reduce((s, it) => s + it.varianceQty, 0);
  const totalVarianceVal = session.items.reduce((s, it) => s + it.varianceValue, 0);

  const totalRow = [
    'TOTALS',
    `Total Products: ${session.items.length}`,
    '',
    '',
    '',
    '',
    String(totalSystemQty),
    String(totalCountedQty),
    String(totalVarianceQty),
    hideCosts ? 'RESTRICTED' : totalVarianceVal.toFixed(2),
    session.totalVarianceCount === 0 ? 'PERFECT RECONCILIATION' : `${session.totalVarianceCount} DISCREPANCIES`,
    '',
  ];

  // Assemble full CSV content
  const allRows = [
    ...metaRows.map((r) => r.join(',')),
    headers.join(','),
    ...dataRows.map((r) => r.join(',')),
    [],
    totalRow.join(','),
  ];

  const csvContent = BOM + allRows.join('\r\n');

  // Trigger browser file download
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const safeTitle = session.title.replace(/[^a-z0-9_-]/gi, '_');
  const dateStr = new Date().toISOString().split('T')[0];

  link.setAttribute('href', url);
  link.setAttribute('download', `Stockwalk_${session.sessionNumber}_${safeTitle}_${dateStr}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export interface StockwalkLedgerLineRow {
  rowNumber?: number;
  reference?: string;
  date?: string;
  productName: string;
  category?: string;
  sku: string;
  barcode: string;
  qtyLabel?: string;
  qty: number;
  secondaryQty?: number;
  unitCost?: number;
  unitPrice?: number;
  lineValue: number;
  secondaryValue?: number;
  status?: string;
  notes?: string;
}

export interface StockwalkLedgerExportConfig {
  reportKey: string;
  reportTitle: string;
  subtitle: string;
  formula?: string;
  qtyHeader: string;
  secondaryQtyHeader?: string;
  valueHeader: string;
  secondaryValueHeader?: string;
  totalValue: number;
  totalQty: number;
  rows: StockwalkLedgerLineRow[];
  hideCosts?: boolean;
  isCostSensitive?: boolean;
}

/**
 * Exports any Stockwalk Valuation / Trading Ledger report with full product line details to Excel (.csv).
 */
export function exportStockwalkLedgerReportToExcel(config: StockwalkLedgerExportConfig) {
  const hideCosts = Boolean(config.hideCosts);
  const BOM = '\uFEFF';
  const dateStr = new Date().toISOString().split('T')[0];

  const metaRows: string[][] = [
    ['RETAILOS STORE INVENTORY - STOCKWALK REPORT (PRODUCT LINE DETAILS)'],
    ['Report Name', escapeCsvCell(config.reportTitle)],
    ['Description', escapeCsvCell(config.subtitle)],
    ['Formula', escapeCsvCell(config.formula || 'N/A')],
    ['Generated On', escapeCsvCell(new Date().toLocaleString())],
    ['Total Line Items', String(config.rows.length)],
    ['Total Units', String(config.totalQty)],
    [
      `Total ${config.valueHeader}`,
      hideCosts && config.isCostSensitive ? 'RESTRICTED' : `$${config.totalValue.toFixed(2)}`,
    ],
    [],
  ];

  const headers: string[] = [
    'Row #',
    'Reference / Source',
    'Date',
    'Product Name',
    'Category',
    'SKU',
    'Barcode',
    config.qtyHeader,
    ...(config.secondaryQtyHeader ? [config.secondaryQtyHeader] : []),
    'Unit Cost ($)',
    'Unit Selling Price ($)',
    `${config.valueHeader} ($)`,
    ...(config.secondaryValueHeader ? [`${config.secondaryValueHeader} ($)`] : []),
    'Status / Margin',
    'Notes',
  ];

  const dataRows = config.rows.map((r, idx) => [
    String(idx + 1),
    escapeCsvCell(r.reference || '-'),
    escapeCsvCell(r.date || '-'),
    escapeCsvCell(r.productName),
    escapeCsvCell(r.category || 'General'),
    escapeCsvCell(r.sku),
    escapeCsvCell(r.barcode),
    String(r.qty),
    ...(config.secondaryQtyHeader ? [String(r.secondaryQty ?? 0)] : []),
    hideCosts ? 'RESTRICTED' : r.unitCost !== undefined ? r.unitCost.toFixed(2) : '-',
    r.unitPrice !== undefined ? r.unitPrice.toFixed(2) : '-',
    hideCosts && config.isCostSensitive ? 'RESTRICTED' : r.lineValue.toFixed(2),
    ...(config.secondaryValueHeader
      ? [
          hideCosts && config.isCostSensitive
            ? 'RESTRICTED'
            : (r.secondaryValue ?? 0).toFixed(2),
        ]
      : []),
    escapeCsvCell(r.status || '-'),
    escapeCsvCell(r.notes || ''),
  ]);

  const totalSecondaryQty = config.rows.reduce((s, r) => s + (r.secondaryQty ?? 0), 0);
  const totalSecondaryVal = config.rows.reduce((s, r) => s + (r.secondaryValue ?? 0), 0);

  const totalRow: string[] = [
    'TOTALS',
    `${config.rows.length} Lines`,
    '',
    '',
    '',
    '',
    '',
    String(config.totalQty),
    ...(config.secondaryQtyHeader ? [String(totalSecondaryQty)] : []),
    '',
    '',
    hideCosts && config.isCostSensitive ? 'RESTRICTED' : config.totalValue.toFixed(2),
    ...(config.secondaryValueHeader
      ? [hideCosts && config.isCostSensitive ? 'RESTRICTED' : totalSecondaryVal.toFixed(2)]
      : []),
    '',
    '',
  ];

  const allRows = [
    ...metaRows.map((r) => r.join(',')),
    headers.map(escapeCsvCell).join(','),
    ...dataRows.map((r) => r.join(',')),
    [],
    totalRow.map(escapeCsvCell).join(','),
  ];

  const csvContent = BOM + allRows.join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const safeName = config.reportTitle.replace(/[^a-z0-9_-]/gi, '_');

  link.setAttribute('href', url);
  link.setAttribute('download', `Stockwalk_${safeName}_${dateStr}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Exports ALL Stockwalk audit sessions (Archive Summary + every session's product line details)
 * into a single Excel-ready CSV workbook.
 */
export function exportAllStockwalkReportsToExcel(
  sessions: StocktakeSession[],
  products?: Product[],
  financials?: StockwalkFinancialTotals,
  options?: { hideCosts?: boolean }
) {
  const hideCosts = Boolean(options?.hideCosts);
  const BOM = '\uFEFF';
  const dateStr = new Date().toISOString().split('T')[0];

  const productCategoryMap = new Map<string, string>();
  if (products) {
    products.forEach((p) => {
      productCategoryMap.set(p.id, p.category || 'General');
    });
  }

  const rows: string[][] = [
    ['RETAILOS STORE INVENTORY - CONSOLIDATED STOCKWALK REPORTS WORKBOOK'],
    ['Generated On', new Date().toLocaleString()],
    ['Total Audit Reports Included', String(sessions.length)],
    [],
  ];

  if (financials && !hideCosts) {
    rows.push(
      ['CURRENT STORE INVENTORY VALUATION & TRADING TOTALS'],
      [
        'Opening Stock ($)',
        'Purchases (GRV) ($)',
        'Sales @ Cost ($)',
        'Stock Adjustments ($)',
        'Stocktake Variances ($)',
        'Closing Stock Value ($)',
        'Sales @ Selling ($)',
        'Gross Profit ($)',
        'Gross Margin (%)',
      ],
      [
        financials.openingStock.toFixed(2),
        financials.purchases.toFixed(2),
        financials.salesAtCost.toFixed(2),
        financials.stockAdjustments.toFixed(2),
        financials.stocktakeVariances.toFixed(2),
        financials.closingStock.toFixed(2),
        financials.salesAtSellingPrice.toFixed(2),
        financials.grossProfit.toFixed(2),
        `${financials.grossProfitMargin.toFixed(1)}%`,
      ],
      []
    );
  }

  // Section 1: Summary of All Stockwalk Sessions
  rows.push(
    ['=== STOCKWALK AUDIT REPORTS SUMMARY ==='],
    [
      'Session #',
      'Audit Title',
      'Lead Auditor',
      'Scope',
      'Status',
      'Started',
      'Completed',
      'Product Lines',
      'Discrepancy Lines',
      'Net Variance Value ($)',
    ]
  );

  sessions.forEach((s) => {
    rows.push([
      s.sessionNumber,
      s.title,
      s.auditorName,
      s.scope || 'ALL_STORE',
      s.status,
      new Date(s.startedAt).toLocaleString(),
      s.completedAt ? new Date(s.completedAt).toLocaleString() : 'In Progress',
      String(s.items.length),
      String(s.totalVarianceCount),
      hideCosts ? 'RESTRICTED' : s.totalVarianceValue.toFixed(2),
    ]);
  });

  rows.push([], ['=== PRODUCT LINE DETAILS FOR ALL STOCKWALK REPORTS ===']);
  rows.push([
    'Session #',
    'Audit Title',
    'Row #',
    'Product Name',
    'Category',
    'SKU',
    'Barcode',
    'Unit Cost ($)',
    'System Qty',
    'Counted Qty',
    'Variance Qty',
    'Variance Value ($)',
    'Audit Status',
    'Notes',
  ]);

  sessions.forEach((s) => {
    s.items.forEach((item, idx) => {
      const category = productCategoryMap.get(item.productId) || 'Inventory';
      const status =
        item.varianceQty === 0
          ? 'VERIFIED_MATCH'
          : item.varianceQty > 0
          ? 'SURPLUS (+)'
          : 'DEFICIT / SHRINKAGE (-)';
      rows.push([
        s.sessionNumber,
        s.title,
        String(idx + 1),
        item.productName,
        category,
        item.sku,
        item.barcode,
        hideCosts ? 'RESTRICTED' : item.unitCost.toFixed(2),
        String(item.systemStock),
        String(item.countedStock),
        String(item.varianceQty),
        hideCosts ? 'RESTRICTED' : item.varianceValue.toFixed(2),
        status,
        item.notes || '',
      ]);
    });
  });

  const csvContent = BOM + rows.map((r) => r.map(escapeCsvCell).join(',')).join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');

  link.setAttribute('href', url);
  link.setAttribute('download', `All_Stockwalk_Reports_${dateStr}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function escapeCsvCell(str: string): string {
  if (!str) return '""';
  if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return `"${str}"`;
}

function escapeHtml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Opens a clean black-on-white Stocktake Variance Report in a hidden iframe
 * and triggers browser print / Save as PDF (avoids window.open inside iframes).
 */
export function printStocktakeVariances(
  session: StocktakeSession,
  options?: { hideCosts?: boolean; includeMatches?: boolean }
) {
  const hideCosts = Boolean(options?.hideCosts);
  const includeMatches = Boolean(options?.includeMatches);

  const varianceItems = session.items.filter((it) => it.varianceQty !== 0);
  const rowsToPrint = includeMatches ? session.items : varianceItems;

  const totalSystemQty = rowsToPrint.reduce((s, it) => s + it.systemStock, 0);
  const totalCountedQty = rowsToPrint.reduce((s, it) => s + it.countedStock, 0);
  const netVarianceQty = rowsToPrint.reduce((s, it) => s + it.varianceQty, 0);
  const shortageUnits = varianceItems
    .filter((it) => it.varianceQty < 0)
    .reduce((s, it) => s + Math.abs(it.varianceQty), 0);
  const surplusUnits = varianceItems
    .filter((it) => it.varianceQty > 0)
    .reduce((s, it) => s + it.varianceQty, 0);

  const shortageValue = varianceItems
    .filter((it) => it.varianceValue < 0)
    .reduce((s, it) => s + Math.abs(it.varianceValue), 0);
  const surplusValue = varianceItems
    .filter((it) => it.varianceValue > 0)
    .reduce((s, it) => s + it.varianceValue, 0);
  const netVarianceValue = varianceItems.reduce((s, it) => s + it.varianceValue, 0);

  const tableRowsHtml =
    rowsToPrint.length === 0
      ? `<tr><td colspan="${hideCosts ? 8 : 10}" style="text-align:center;padding:24px;color:#555;">No stock variances recorded. All ${session.items.length} audited products match system quantities (0 discrepancies).</td></tr>`
      : rowsToPrint
          .map((item, idx) => {
            const statusText =
              item.varianceQty === 0
                ? 'MATCH'
                : item.varianceQty < 0
                ? 'SHORTAGE'
                : 'SURPLUS';
            const statusColor =
              item.varianceQty === 0
                ? '#047857'
                : item.varianceQty < 0
                ? '#be123c'
                : '#0369a1';
            const varQtyLabel = item.varianceQty > 0 ? `+${item.varianceQty}` : String(item.varianceQty);
            const varValLabel =
              item.varianceValue >= 0
                ? `+$${item.varianceValue.toFixed(2)}`
                : `-$${Math.abs(item.varianceValue).toFixed(2)}`;

            return `
              <tr>
                <td class="c">${idx + 1}</td>
                <td><strong>${escapeHtml(item.productName)}</strong></td>
                <td class="mono">${escapeHtml(item.sku)}</td>
                <td class="mono">${escapeHtml(item.barcode)}</td>
                <td class="r mono">${item.systemStock}</td>
                <td class="r mono"><strong>${item.countedStock}</strong></td>
                <td class="r mono" style="color:${statusColor};font-weight:700;">${varQtyLabel}</td>
                ${
                  hideCosts
                    ? ''
                    : `<td class="r mono">$${item.unitCost.toFixed(2)}</td>
                       <td class="r mono" style="color:${statusColor};font-weight:700;">${varValLabel}</td>`
                }
                <td class="c" style="color:${statusColor};font-weight:700;font-size:10px;">${statusText}</td>
              </tr>
            `;
          })
          .join('');

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Stocktake Variances - ${escapeHtml(session.sessionNumber)}</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #111; margin: 24px; font-size: 12px; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #111; padding-bottom: 12px; margin-bottom: 16px; }
    .brand { font-size: 20px; font-weight: 800; letter-spacing: -0.02em; }
    .subtitle { font-size: 12px; color: #444; margin-top: 2px; }
    .badge { display: inline-block; padding: 3px 8px; border: 1px solid #111; font-size: 10px; font-weight: 700; text-transform: uppercase; border-radius: 4px; }
    .meta { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 14px; font-size: 11px; background: #f8fafc; border: 1px solid #cbd5e1; padding: 10px; border-radius: 6px; }
    .meta div span { display: block; color: #64748b; font-size: 10px; text-transform: uppercase; }
    .meta div strong { font-size: 12px; color: #0f172a; }
    .summary { display: grid; grid-template-columns: repeat(${hideCosts ? 4 : 6}, 1fr); gap: 8px; margin-bottom: 16px; }
    .card { border: 1px solid #cbd5e1; border-radius: 6px; padding: 8px 10px; }
    .card .lbl { font-size: 10px; text-transform: uppercase; color: #64748b; }
    .card .val { font-size: 15px; font-weight: 800; font-family: monospace; margin-top: 2px; }
    table { width: 100%; border-collapse: collapse; font-size: 11px; margin-bottom: 20px; }
    th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; }
    th { background: #f1f5f9; font-size: 10px; text-transform: uppercase; color: #334155; }
    tfoot td { background: #f8fafc; font-weight: 800; border-top: 2px solid #111; }
    .r { text-align: right; }
    .c { text-align: center; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
    .sigs { display: grid; grid-template-columns: 1fr 1fr; gap: 36px; margin-top: 32px; font-size: 11px; }
    .sig-line { border-top: 1px solid #111; padding-top: 6px; margin-top: 36px; }
    @media print {
      body { margin: 12px; }
      @page { margin: 12mm; }
    }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand">RETAILOS &mdash; ${includeMatches ? 'STOCKTAKE FULL COUNT & VARIANCE SHEET' : 'STOCKTAKE VARIANCES REPORT'}</div>
      <div class="subtitle">${escapeHtml(session.title)} &bull; Session ${escapeHtml(session.sessionNumber)}</div>
    </div>
    <div style="text-align:right;">
      <span class="badge">${session.status === 'IN_PROGRESS' ? 'STOCKTAKE MODE LIVE' : escapeHtml(session.status)}</span>
      <div style="font-size:10px;color:#555;margin-top:4px;">Printed: ${new Date().toLocaleString()}</div>
    </div>
  </div>

  <div class="meta">
    <div><span>Session #</span><strong>${escapeHtml(session.sessionNumber)}</strong></div>
    <div><span>Lead Auditor</span><strong>${escapeHtml(session.auditorName)}</strong></div>
    <div><span>Audit Scope</span><strong>${escapeHtml(session.scope || 'ALL_STORE')}</strong></div>
    <div><span>Started</span><strong>${new Date(session.startedAt).toLocaleString()}</strong></div>
  </div>

  <div class="summary">
    <div class="card">
      <div class="lbl">Discrepancy Lines</div>
      <div class="val">${varianceItems.length} / ${session.items.length}</div>
    </div>
    <div class="card">
      <div class="lbl">Shortage Units</div>
      <div class="val" style="color:#be123c;">-${shortageUnits}</div>
    </div>
    <div class="card">
      <div class="lbl">Surplus Units</div>
      <div class="val" style="color:#0369a1;">+${surplusUnits}</div>
    </div>
    <div class="card">
      <div class="lbl">Net Unit Variance</div>
      <div class="val">${netVarianceQty > 0 ? `+${netVarianceQty}` : netVarianceQty}</div>
    </div>
    ${
      hideCosts
        ? ''
        : `<div class="card">
             <div class="lbl">Shortage / Surplus ($)</div>
             <div class="val" style="font-size:12px;">-$${shortageValue.toFixed(2)} / +$${surplusValue.toFixed(2)}</div>
           </div>
           <div class="card">
             <div class="lbl">Net Variance Value</div>
             <div class="val" style="color:${netVarianceValue >= 0 ? '#047857' : '#be123c'};">${
               netVarianceValue >= 0 ? `+$${netVarianceValue.toFixed(2)}` : `-$${Math.abs(netVarianceValue).toFixed(2)}`
             }</div>
           </div>`
    }
  </div>

  <table>
    <thead>
      <tr>
        <th class="c" style="width:32px;">#</th>
        <th>Product Name</th>
        <th>SKU</th>
        <th>Barcode</th>
        <th class="r">System Qty</th>
        <th class="r">Counted Qty</th>
        <th class="r">Variance Qty</th>
        ${hideCosts ? '' : '<th class="r">Unit Cost</th><th class="r">Variance Value</th>'}
        <th class="c">Status</th>
      </tr>
    </thead>
    <tbody>
      ${tableRowsHtml}
    </tbody>
    <tfoot>
      <tr>
        <td colspan="4">TOTALS (${rowsToPrint.length} Rows)</td>
        <td class="r mono">${totalSystemQty}</td>
        <td class="r mono">${totalCountedQty}</td>
        <td class="r mono">${netVarianceQty > 0 ? `+${netVarianceQty}` : netVarianceQty}</td>
        ${
          hideCosts
            ? ''
            : `<td class="r mono">&mdash;</td>
               <td class="r mono">${
                 netVarianceValue >= 0 ? `+$${netVarianceValue.toFixed(2)}` : `-$${Math.abs(netVarianceValue).toFixed(2)}`
               }</td>`
        }
        <td class="c">${varianceItems.length} Variances</td>
      </tr>
    </tfoot>
  </table>

  <div class="sigs">
    <div class="sig-line">Stocktaker / Auditor Signature: ${escapeHtml(session.auditorName)}</div>
    <div class="sig-line">Manager / Supervisor Verification &amp; Date</div>
  </div>
</body>
</html>`;

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (doc) {
    doc.open();
    doc.write(html);
    doc.close();
    setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
      setTimeout(() => {
        if (document.body.contains(iframe)) {
          document.body.removeChild(iframe);
        }
      }, 1500);
    }, 250);
  }
}
