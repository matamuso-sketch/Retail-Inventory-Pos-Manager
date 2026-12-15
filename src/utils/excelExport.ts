import {
  BalanceAdjustmentRecord,
  ExpenseRecord,
  GrnRecord,
  Product,
  ProductionBatch,
  ProductionVarianceRecord,
  PurchaseOrder,
  Quotation,
  Sale,
  ShiftSession,
  StockwalkReport,
} from '../types/retail';
import { formatBalanceAccountLabel } from './balanceLedger';
import { IndividualBalanceReport, SummarisedBalanceReport } from './balancesReport';
import { DailySummaryData } from './dailySummary';
import { formatDiscountTag, getSaleDiscountBreakdown } from './discountUtils';
import {
  buildCsvBlob,
  buildXlsxBlob,
  deliverExportFile,
  ExportResult,
  sanitizeFilename,
  SheetInput,
} from './exportDelivery';
import {
  BalanceSheetData,
  CashFlowStatementData,
  getEffectiveExpenseCode,
  getEffectiveExpenseName,
  getExpenseDateKey,
  isExpenseActiveInReports,
  normalizeExpenseMethodLabel,
  PnlReportData,
} from './financialReports';
import { computeGrossProfitStats, computeMarkupPct, formatUsd, round2 } from './packUtils';
import { ExpenseExportFilterMeta, SalesUserPrefixTotal } from './pdfExport';
import { StockReportRow } from './stockReport';

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const CSV_MIME = 'text/csv;charset=utf-8;';

function deliverXlsx(
  sheets: SheetInput[] | (string | number)[][],
  filename: string,
  summaryText: string,
  defaultSheetName = 'Report'
): ExportResult {
  const safeName = filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`;
  const blob = buildXlsxBlob(sheets, defaultSheetName);
  return deliverExportFile({
    blob,
    filename: safeName,
    mimeType: XLSX_MIME,
    summaryText,
    format: 'XLSX',
  });
}

function deliverCsv(
  rows: (string | number)[][],
  filename: string,
  summaryText: string
): ExportResult {
  const safeName = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  const blob = buildCsvBlob(rows);
  return deliverExportFile({
    blob,
    filename: safeName,
    mimeType: CSV_MIME,
    summaryText,
    format: 'CSV',
  });
}

// ==========================================
// SALES REPORT (Excel .xlsx & CSV)
// ==========================================
function buildSalesReportRows({
  sales,
  totalsByUser,
  filterDate,
  shopName,
}: {
  sales: Sale[];
  totalsByUser: SalesUserPrefixTotal[];
  filterDate?: string;
  shopName: string;
}): {
  summaryRows: (string | number)[][];
  receiptRows: (string | number)[][];
  totalSalesUsd: number;
} {
  const totalSalesUsd = round2(sales.reduce((s, x) => s + (Number(x.totalUsd) || 0), 0));
  const totalProfitUsd = round2(sales.reduce((s, x) => s + (Number(x.profitUsd) || 0), 0));
  const totalDiscountsUsd = round2(
    sales.reduce((s, x) => s + getSaleDiscountBreakdown(x).totalDiscountUsd, 0)
  );
  const totalGrossBeforeDisc = round2(
    sales.reduce((s, x) => s + getSaleDiscountBreakdown(x).grossBeforeDiscountsUsd, 0)
  );
  const overallDiscPct =
    totalGrossBeforeDisc > 0 ? round2((totalDiscountsUsd / totalGrossBeforeDisc) * 100) : 0;

  const receiptRows: (string | number)[][] = [
    [`${shopName || 'Muso Pos'} — Sales Report`],
    ['Filter Date', filterDate || 'All Dates', 'Receipts', sales.length, 'Total Sales (USD)', Number(totalSalesUsd.toFixed(2)), 'Total Discounts (USD)', Number(totalDiscountsUsd.toFixed(2)), 'Profit (USD)', Number(totalProfitUsd.toFixed(2))],
    [],
    [
      'Receipt #',
      'Date',
      'Cashier',
      'Customer',
      'Items Count',
      'Subtotal (USD)',
      'Discount ($)',
      'Discount (%)',
      'Total (USD)',
      'Paid (USD)',
      'Credit Charged (USD)',
      'Payment Methods',
      'Profit (USD)',
      'Note',
    ],
    ...sales.map((s) => {
      const disc = getSaleDiscountBreakdown(s);
      return [
        s.receiptNumber,
        new Date(s.createdAt).toLocaleString(),
        s.cashierName,
        s.customerName || 'Walk-in',
        s.items.length,
        Number((Number(s.subtotalUsd) || 0).toFixed(2)),
        Number(disc.totalDiscountUsd.toFixed(2)),
        `${disc.discountPct.toFixed(1)}%`,
        Number((Number(s.totalUsd) || 0).toFixed(2)),
        Number((Number(s.paidUsd) || 0).toFixed(2)),
        Number((Number(s.creditChargedUsd) || 0).toFixed(2)),
        s.tenders.map((t) => `${t.method}: $${Number(t.amountUsd).toFixed(2)}`).join(' | '),
        Number((Number(s.profitUsd) || 0).toFixed(2)),
        (s.note || '').trim(),
      ];
    }),
    [
      `TOTAL (${sales.length} receipts)`,
      '',
      '',
      '',
      sales.reduce((sum, s) => sum + s.items.length, 0),
      Number(sales.reduce((sum, s) => sum + (Number(s.subtotalUsd) || 0), 0).toFixed(2)),
      Number(totalDiscountsUsd.toFixed(2)),
      `${overallDiscPct.toFixed(1)}%`,
      Number(totalSalesUsd.toFixed(2)),
      Number(sales.reduce((sum, s) => sum + (Number(s.paidUsd) || 0), 0).toFixed(2)),
      Number(sales.reduce((sum, s) => sum + (Number(s.creditChargedUsd) || 0), 0).toFixed(2)),
      '',
      Number(totalProfitUsd.toFixed(2)),
      '',
    ],
  ];

  const summaryRows: (string | number)[][] = [
    [`${shopName || 'Muso Pos'} — Sales Totals by Cashier / Prefix`],
    ['Filter Date', filterDate || 'All Dates'],
    [],
    ['Cashier', 'Receipt Prefix', 'Receipts Count', 'Total Sales (USD)'],
    ...totalsByUser.map((u) => [
      u.cashierName,
      `${u.prefix}-xxxx`,
      u.count,
      Number(u.totalUsd.toFixed(2)),
    ]),
  ];

  return { summaryRows, receiptRows, totalSalesUsd };
}

export function downloadSalesReportToExcel({
  sales,
  totalsByUser,
  filterDate,
  shopName,
}: {
  sales: Sale[];
  totalsByUser: SalesUserPrefixTotal[];
  filterDate?: string;
  shopName: string;
}): ExportResult {
  const { summaryRows, receiptRows, totalSalesUsd } = buildSalesReportRows({
    sales,
    totalsByUser,
    filterDate,
    shopName,
  });
  const datePart = sanitizeFilename(filterDate || new Date().toISOString().slice(0, 10));
  return deliverXlsx(
    [
      { name: 'Sales Receipts', rows: receiptRows },
      { name: 'Cashier Totals', rows: summaryRows },
    ],
    `Sales_Report_${datePart}.xlsx`,
    `${shopName || 'Muso Pos'} — Sales Report (${filterDate || 'All Dates'}): ${sales.length} receipts, ${formatUsd(totalSalesUsd)}`
  );
}

export function downloadSalesReportToCsv({
  sales,
  totalsByUser,
  filterDate,
  shopName,
}: {
  sales: Sale[];
  totalsByUser: SalesUserPrefixTotal[];
  filterDate?: string;
  shopName: string;
}): ExportResult {
  const { receiptRows, totalSalesUsd } = buildSalesReportRows({
    sales,
    totalsByUser,
    filterDate,
    shopName,
  });
  const datePart = sanitizeFilename(filterDate || new Date().toISOString().slice(0, 10));
  return deliverCsv(
    receiptRows.slice(3),
    `Sales_Report_${datePart}.csv`,
    `${shopName || 'Muso Pos'} — Sales Report CSV (${sales.length} receipts): ${formatUsd(totalSalesUsd)}`
  );
}

// ==========================================
// DAILY SUMMARY (Excel .xlsx & CSV)
// ==========================================
function buildDailySummaryRows(
  summary: DailySummaryData,
  shopName: string
): (string | number)[][] {
  return [
    [`${shopName || 'Muso Pos'} — Daily Summary Report`],
    ['Date', summary.date, 'Shifts Count', summary.shiftsCount],
    [],
    ['Category', 'Metric', 'Value (USD / Count)'],
    ['Sales', 'Receipts Count', summary.salesCount],
    ['Sales', 'Units Sold', summary.itemsSoldUnits],
    ['Sales', 'Subtotal (Before Discounts)', Number(summary.subtotalUsd.toFixed(2))],
    ['Sales', 'Discounts Given', Number(summary.discountTotalUsd.toFixed(2))],
    ['Sales', 'Net Sales Revenue', Number(summary.grossSalesUsd.toFixed(2))],
    ['Sales', 'Cost of Goods Sold (COGS)', Number(summary.cogsUsd.toFixed(2))],
    ['Sales', `Gross Profit (${summary.grossProfitPct.toFixed(1)}%)`, Number(summary.grossProfitUsd.toFixed(2))],
    ['Sales', 'Credit Charged to Accounts', Number(summary.creditChargedUsd.toFixed(2))],
    [],
    ['Payment Method', 'Receipts Using Method', 'Amount (USD)'],
    ...(summary.tenderBreakdown.length > 0
      ? summary.tenderBreakdown.map((t) => [t.method, t.count, Number(t.amountUsd.toFixed(2))])
      : [['No payments recorded', 0, 0]]),
    [],
    ['Cash & Expenses', 'Total Expenses Count', summary.expensesCount],
    ['Cash & Expenses', 'Total Expenses (USD)', Number(summary.totalExpensesUsd.toFixed(2))],
    ['Cash & Expenses', 'Cash Paid Expenses (USD)', Number(summary.cashExpensesUsd.toFixed(2))],
    ['Cash & Expenses', 'Opening Cash Float (USD)', Number(summary.openingFloatUsd.toFixed(2))],
    ['Cash & Expenses', 'Expected Cash in Drawer (USD)', Number(summary.expectedCashUsd.toFixed(2))],
    ['Cash & Expenses', 'Counted Closing Cash (USD)', Number(summary.countedCashUsd.toFixed(2))],
    ['Cash & Expenses', 'Shift Cash Variance (USD)', Number(summary.cashVarianceUsd.toFixed(2))],
    ['Cash & Expenses', 'Net Daily Cash Flow (USD)', Number(summary.netCashFlowUsd.toFixed(2))],
  ];
}

export function downloadDailySummaryToExcel(
  summary: DailySummaryData,
  shopName: string
): ExportResult {
  const safeShop = sanitizeFilename(shopName || 'MusoPos');
  const rows = buildDailySummaryRows(summary, shopName);
  return deliverXlsx(
    [{ name: 'Daily Summary', rows }],
    `${safeShop}_Daily_Summary_${summary.date}.xlsx`,
    `${shopName || 'Muso Pos'} — Daily Summary (${summary.date}): Sales ${formatUsd(summary.grossSalesUsd)} | Expenses ${formatUsd(summary.totalExpensesUsd)}`
  );
}

export function downloadDailySummaryToCsv(
  summary: DailySummaryData,
  shopName: string
): ExportResult {
  const safeShop = sanitizeFilename(shopName || 'MusoPos');
  const rows = buildDailySummaryRows(summary, shopName);
  return deliverCsv(
    rows,
    `${safeShop}_Daily_Summary_${summary.date}.csv`,
    `${shopName || 'Muso Pos'} — Daily Summary CSV (${summary.date}): Sales ${formatUsd(summary.grossSalesUsd)}`
  );
}

// ==========================================
// STOCKTAKE REPORTS (Excel .xlsx & CSV)
// ==========================================
function buildStocktakeReportRows(
  report: StockwalkReport,
  shopName: string
): (string | number)[][] {
  return [
    [`${shopName || 'Muso Pos'} — Stocktake Report`],
    ['Report Title', report.title, 'Date', new Date(report.createdAt).toLocaleString()],
    ['Audited By', report.createdBy, 'Total Variance Value (USD)', Number(report.totalVarianceValueUsd.toFixed(2))],
    [],
    [
      'SKU',
      'Product Name',
      'Category',
      'Pack Size',
      'Expected Units',
      'Counted Units',
      'Variance Units',
      'Unit Cost (USD)',
      'Variance Value (USD)',
    ],
    ...report.items.map((item) => [
      item.sku,
      item.productName,
      item.category,
      item.packSize,
      item.expectedUnits,
      item.countedUnits,
      item.varianceUnits,
      Number(item.unitCost.toFixed(4)),
      Number(item.varianceValueUsd.toFixed(2)),
    ]),
    [
      `TOTALS (${report.items.length} products)`,
      '',
      '',
      '',
      report.totalExpectedUnits,
      report.totalCountedUnits,
      report.totalVarianceUnits,
      '',
      Number(report.totalVarianceValueUsd.toFixed(2)),
    ],
  ];
}

export function downloadStockwalkReportToExcel(
  report: StockwalkReport,
  shopName: string
): ExportResult {
  const safeTitle = sanitizeFilename(report.title, 'Stocktake').slice(0, 40);
  const datePart = report.createdAt.slice(0, 10);
  const rows = buildStocktakeReportRows(report, shopName);
  return deliverXlsx(
    [{ name: 'Stocktake', rows }],
    `${safeTitle}_${datePart}.xlsx`,
    `${shopName || 'Muso Pos'} — Stocktake (${report.title}): Variance ${formatUsd(report.totalVarianceValueUsd)}`
  );
}

export function downloadStockwalkReportToCsv(
  report: StockwalkReport,
  shopName: string
): ExportResult {
  const safeTitle = sanitizeFilename(report.title, 'Stocktake').slice(0, 40);
  const datePart = report.createdAt.slice(0, 10);
  const rows = buildStocktakeReportRows(report, shopName);
  return deliverCsv(
    rows.slice(4),
    `${safeTitle}_${datePart}.csv`,
    `${shopName || 'Muso Pos'} — Stocktake CSV (${report.title})`
  );
}

export function downloadAllStockwalkReportsToExcel(
  reports: StockwalkReport[],
  shopName: string
): ExportResult {
  const rows: (string | number)[][] = [
    [`${shopName || 'Muso Pos'} — All Stocktake Reports (${reports.length})`],
    [],
    [
      'Report Title',
      'Date',
      'Audited By',
      'SKU',
      'Product Name',
      'Category',
      'Pack Size',
      'Expected Units',
      'Counted Units',
      'Variance Units',
      'Unit Cost (USD)',
      'Variance Value (USD)',
    ],
    ...reports.flatMap((report) =>
      report.items.map((item) => [
        report.title,
        new Date(report.createdAt).toLocaleDateString(),
        report.createdBy,
        item.sku,
        item.productName,
        item.category,
        item.packSize,
        item.expectedUnits,
        item.countedUnits,
        item.varianceUnits,
        Number(item.unitCost.toFixed(4)),
        Number(item.varianceValueUsd.toFixed(2)),
      ])
    ),
  ];

  return deliverXlsx(
    [{ name: 'All Stocktakes', rows }],
    `MusoPos_All_Stocktake_Reports_${new Date().toISOString().slice(0, 10)}.xlsx`,
    `${shopName || 'Muso Pos'} — All Stocktake Reports (${reports.length})`
  );
}

export function downloadProductsCsv(products: Product[]): ExportResult {
  const rows: (string | number)[][] = [
    [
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
    ],
    ...products.map((p) => [
      p.sku || '',
      p.barcode || '',
      p.name || '',
      p.category || '',
      p.packSize,
      p.packCost.toFixed(2),
      p.unitCost.toFixed(4),
      p.sellingPrice.toFixed(2),
      p.stockUnits,
      p.reorderLevel,
    ]),
  ];

  return deliverCsv(
    rows,
    `MusoPos_Products_${new Date().toISOString().slice(0, 10)}.csv`,
    `Muso Pos — Products Catalog (${products.length} products)`
  );
}

// ==========================================
// STOCK REPORT / STOCKWALK (Excel .xlsx & CSV)
// ==========================================
function buildStockReportSheets(
  rows: StockReportRow[],
  totals: StockReportRow,
  dateFrom: string,
  dateTo: string,
  shopName: string,
  firstColumnLabel = 'Department',
  productsList: Product[] = []
): { movementRows: (string | number)[][]; stockListRows: (string | number)[][] } {
  const movementRows: (string | number)[][] = [
    [`${shopName || 'Muso Pos'} — Stock Report (Stockwalk)`],
    ['Period', `${dateFrom || 'Start'} to ${dateTo || 'Today'}`],
    [],
    [
      firstColumnLabel,
      'Opening Stock (at Cost Price)',
      'Purchases (at Cost Price)',
      'Stock Adjustments (at Cost Price)',
      'Stocktake Variance (at Cost Price)',
      'Sales (at Selling Price)',
      'Dept Profit (USD)',
      'Gross Profit %',
      'Closing Stock (at Cost Price)',
    ],
    ...rows.map((r) => [
      r.department,
      Number(r.openingStockCost.toFixed(2)),
      Number(r.purchasesCost.toFixed(2)),
      Number(r.adjustmentsCost.toFixed(2)),
      Number(r.varianceCost.toFixed(2)),
      Number(r.salesSelling.toFixed(2)),
      Number(r.grossProfitUsd.toFixed(2)),
      `${r.grossProfitPct.toFixed(1)}%`,
      Number(r.closingStockCost.toFixed(2)),
    ]),
    [
      totals.department,
      Number(totals.openingStockCost.toFixed(2)),
      Number(totals.purchasesCost.toFixed(2)),
      Number(totals.adjustmentsCost.toFixed(2)),
      Number(totals.varianceCost.toFixed(2)),
      Number(totals.salesSelling.toFixed(2)),
      Number(totals.grossProfitUsd.toFixed(2)),
      `${totals.grossProfitPct.toFixed(1)}%`,
      Number(totals.closingStockCost.toFixed(2)),
    ],
  ];

  const stockListRows: (string | number)[][] = [
    [`${shopName || 'Muso Pos'} — Current Stock List (${productsList.length} products)`],
    [],
    ['SKU', 'Barcode', 'Product Name', 'Category', 'Stock Units', 'Unit Cost (USD)', 'Selling Price (USD)', 'Stock Value at Cost (USD)'],
    ...productsList.map((p) => [
      p.sku,
      p.barcode || '',
      p.name,
      p.category,
      p.stockUnits,
      Number(p.unitCost.toFixed(4)),
      Number(p.sellingPrice.toFixed(2)),
      Number(round2(p.stockUnits * p.unitCost).toFixed(2)),
    ]),
  ];

  return { movementRows, stockListRows };
}

export function downloadStockReportToExcel(
  rows: StockReportRow[],
  totals: StockReportRow,
  dateFrom: string,
  dateTo: string,
  shopName: string,
  firstColumnLabel = 'Department',
  productsList: Product[] = []
): ExportResult {
  const safeShop = sanitizeFilename(shopName || 'MusoPos');
  const { movementRows, stockListRows } = buildStockReportSheets(
    rows,
    totals,
    dateFrom,
    dateTo,
    shopName,
    firstColumnLabel,
    productsList
  );
  const sheets: SheetInput[] = [{ name: 'Stock Movement', rows: movementRows }];
  if (productsList.length > 0) {
    sheets.push({ name: 'Current Stock List', rows: stockListRows });
  }
  return deliverXlsx(
    sheets,
    `${safeShop}_Stock_Report_${dateFrom || 'start'}_to_${dateTo || 'today'}.xlsx`,
    `${shopName || 'Muso Pos'} — Stock Report (${dateFrom || 'Start'} to ${dateTo || 'Today'}): Closing Stock ${formatUsd(totals.closingStockCost)}`
  );
}

export function downloadStockReportToCsv(
  rows: StockReportRow[],
  totals: StockReportRow,
  dateFrom: string,
  dateTo: string,
  shopName: string,
  firstColumnLabel = 'Department'
): ExportResult {
  const safeShop = sanitizeFilename(shopName || 'MusoPos');
  const { movementRows } = buildStockReportSheets(
    rows,
    totals,
    dateFrom,
    dateTo,
    shopName,
    firstColumnLabel
  );
  return deliverCsv(
    movementRows.slice(3),
    `${safeShop}_Stock_Report_${dateFrom || 'start'}_to_${dateTo || 'today'}.csv`,
    `${shopName || 'Muso Pos'} — Stock Report CSV: Closing Stock ${formatUsd(totals.closingStockCost)}`
  );
}

// ==========================================
// PURCHASE ORDERS & GRV (Excel .xlsx & CSV)
// ==========================================
function buildOrderRows(
  po: PurchaseOrder,
  shopName: string,
  products: Product[]
): (string | number)[][] {
  let linesSubtotal = 0;
  let totalSell = 0;
  const lineRows = po.items.map((line) => {
    const selling =
      line.sellingPrice ?? products.find((p) => p.id === line.productId)?.sellingPrice ?? 0;
    const grossLine = round2(line.qtyPacks * line.packCost);
    const lineDiscUsd = round2(Number(line.lineDiscountUsd) || 0);
    const lineNet = round2(
      line.netLineTotalUsd !== undefined ? line.netLineTotalUsd : Math.max(0, grossLine - lineDiscUsd)
    );
    const discTag = formatDiscountTag(line.discountType, line.discountValue, lineDiscUsd) || '-';
    const { grossProfitPct } = computeGrossProfitStats(line.unitCost, selling);
    linesSubtotal = round2(linesSubtotal + lineNet);
    totalSell = round2(totalSell + line.qtyUnits * selling);
    return [
      line.productName,
      line.qtyPacks,
      line.packSize,
      line.qtyUnits,
      Number(line.packCost.toFixed(2)),
      Number(line.unitCost.toFixed(4)),
      discTag,
      Number(selling.toFixed(2)),
      `${grossProfitPct.toFixed(1)}%`,
      Number(lineNet.toFixed(2)),
    ];
  });
  const subtotal = po.subtotalUsd !== undefined ? round2(po.subtotalUsd) : linesSubtotal;
  const orderDiscUsd = round2(Number(po.discountUsd) || 0);
  const vatUsd = round2(Number(po.vatUsd) || 0);
  const finalCost =
    po.totalCostUsd !== undefined ? round2(po.totalCostUsd) : round2(Math.max(0, subtotal - orderDiscUsd + vatUsd));
  const totalGp = computeGrossProfitStats(finalCost, totalSell).grossProfitPct;

  return [
    [`${shopName || 'Muso Pos'} — Purchase Order ${po.poNumber}`],
    ['Supplier', po.supplierName, 'Status', po.status],
    ['Invoice #', po.invoiceNumber || '-', 'Reference #', po.referenceNumber || '-'],
    ['Date', new Date(po.createdAt).toLocaleString(), 'Created By', po.createdBy],
    [],
    [
      'Product',
      'Packs',
      'Pack Size',
      'Total Units',
      'Pack Cost (USD)',
      'Unit Cost (USD)',
      'Discount',
      'Selling Price (USD)',
      'Gross Profit %',
      'Net Line Cost (USD)',
    ],
    ...lineRows,
    ['Subtotal', '', '', '', '', '', '', '', '', Number(subtotal.toFixed(2))],
    [
      'Order Discount',
      '',
      '',
      '',
      '',
      '',
      formatDiscountTag(po.discountType, po.discountValue, orderDiscUsd) || '-',
      '',
      '',
      Number((-orderDiscUsd).toFixed(2)),
    ],
    ['VAT', '', '', '', '', '', '', '', '', Number(vatUsd.toFixed(2))],
    [
      `TOTALS (${po.items.length} lines)`,
      '',
      '',
      '',
      '',
      '',
      '',
      Number(totalSell.toFixed(2)),
      `${totalGp.toFixed(1)}%`,
      Number(finalCost.toFixed(2)),
    ],
  ];
}

export function downloadOrderToExcel(
  po: PurchaseOrder,
  shopName: string,
  products: Product[]
): ExportResult {
  const rows = buildOrderRows(po, shopName, products);
  return deliverXlsx(
    [{ name: po.poNumber, rows }],
    `${po.poNumber}_${po.createdAt.slice(0, 10)}.xlsx`,
    `${shopName || 'Muso Pos'} — PO ${po.poNumber} (${po.supplierName})`
  );
}

function buildGrnRows(
  grn: GrnRecord,
  shopName: string,
  products: Product[]
): (string | number)[][] {
  let totalCost = 0;
  let totalSell = 0;
  const lineRows = grn.items.map((line) => {
    const selling =
      line.sellingPrice ?? products.find((p) => p.id === line.productId)?.sellingPrice ?? 0;
    const markupPct =
      line.markupPct !== undefined ? line.markupPct : computeMarkupPct(line.unitCost, selling);
    const { grossProfitPct } = computeGrossProfitStats(line.unitCost, selling);
    totalCost = round2(totalCost + line.lineTotalUsd);
    totalSell = round2(totalSell + line.qtyUnits * selling);
    return [
      line.productName,
      line.qtyPacks,
      line.packSize,
      line.qtyUnits,
      Number(line.unitCost.toFixed(4)),
      `${markupPct.toFixed(1)}%`,
      Number(selling.toFixed(2)),
      `${grossProfitPct.toFixed(1)}%`,
      Number(line.lineTotalUsd.toFixed(2)),
    ];
  });
  const totalGp = computeGrossProfitStats(totalCost, totalSell).grossProfitPct;

  return [
    [`${shopName || 'Muso Pos'} — GRV ${grn.grnNumber}`],
    ['Supplier', grn.supplierName, 'Payment', `${grn.paymentType} (Paid: ${grn.paidUsd.toFixed(2)} / Credit: ${grn.creditBalanceUsd.toFixed(2)})`],
    ['Invoice #', grn.invoiceNumber || '-', 'Reference #', grn.paymentReference || '-'],
    ['Date', new Date(grn.createdAt).toLocaleString(), 'Received By', grn.receivedBy],
    [],
    [
      'Product',
      'Packs',
      'Pack Size',
      'Total Units',
      'Cost Price / Unit',
      'Markup %',
      'New Selling Price',
      'Gross Profit %',
      'Line Total Cost (USD)',
    ],
    ...lineRows,
    [
      `TOTALS (${grn.items.length} lines)`,
      '',
      '',
      '',
      '',
      '',
      Number(totalSell.toFixed(2)),
      `${totalGp.toFixed(1)}%`,
      Number(totalCost.toFixed(2)),
    ],
  ];
}

export function downloadGrnToExcel(
  grn: GrnRecord,
  shopName: string,
  products: Product[]
): ExportResult {
  const rows = buildGrnRows(grn, shopName, products);
  return deliverXlsx(
    [{ name: grn.grnNumber, rows }],
    `${grn.grnNumber}_${grn.createdAt.slice(0, 10)}.xlsx`,
    `${shopName || 'Muso Pos'} — GRV ${grn.grnNumber} (${grn.supplierName})`
  );
}

// ==========================================
// BALANCES REPORTS (Excel .xlsx & CSV)
// ==========================================
function buildBalancesIndividualRows(
  report: IndividualBalanceReport,
  shopName: string
): (string | number)[][] {
  const kindLabel = report.entityType === 'CUSTOMER' ? 'Customer' : 'Supplier';
  return [
    [`${shopName || 'Muso Pos'} — ${kindLabel} Statement (${report.entityName})`],
    ['Period', `${report.dateFrom || 'Start'} to ${report.dateTo || 'Today'}`, 'Phone', report.entityPhone || 'N/A'],
    [],
    ['Date', 'Type', 'Reference / Invoice', 'Description', 'Sale / Credit Note', 'Total In (+)', 'Total Out (-)', 'Balance'],
    ['', '', '', 'Opening Balance', '', '', '', Number(report.openingBalance.toFixed(2))],
    ...report.lines.map((line) => [
      new Date(line.date).toLocaleDateString(),
      line.type,
      line.reference || '-',
      line.description,
      line.note || '',
      Number(line.inAmount.toFixed(2)),
      Number(line.outAmount.toFixed(2)),
      Number(line.runningBalance.toFixed(2)),
    ]),
    [
      '',
      '',
      '',
      'CLOSING BALANCE',
      '',
      Number(report.totalIn.toFixed(2)),
      Number(report.totalOut.toFixed(2)),
      Number(report.closingBalance.toFixed(2)),
    ],
  ];
}

export function downloadBalancesIndividualToExcel(
  report: IndividualBalanceReport,
  shopName: string
): ExportResult {
  const kindLabel = report.entityType === 'CUSTOMER' ? 'Customer' : 'Supplier';
  const safeName = sanitizeFilename(report.entityName, kindLabel);
  const rows = buildBalancesIndividualRows(report, shopName);
  return deliverXlsx(
    [{ name: `${kindLabel} Statement`, rows }],
    `${kindLabel}_Statement_${safeName}_${report.dateFrom || 'start'}_to_${report.dateTo || 'today'}.xlsx`,
    `${shopName || 'Muso Pos'} — ${kindLabel} Statement (${report.entityName}): Closing ${formatUsd(report.closingBalance)}`
  );
}

export function downloadBalancesIndividualToCsv(
  report: IndividualBalanceReport,
  shopName: string
): ExportResult {
  const kindLabel = report.entityType === 'CUSTOMER' ? 'Customer' : 'Supplier';
  const safeName = sanitizeFilename(report.entityName, kindLabel);
  const rows = buildBalancesIndividualRows(report, shopName);
  return deliverCsv(
    rows.slice(3),
    `${kindLabel}_Statement_${safeName}_${report.dateFrom || 'start'}_to_${report.dateTo || 'today'}.csv`,
    `${shopName || 'Muso Pos'} — ${kindLabel} Statement CSV (${report.entityName})`
  );
}

function buildBalancesSummarisedRows(
  report: SummarisedBalanceReport,
  shopName: string
): (string | number)[][] {
  const kindLabel = report.entityType === 'CUSTOMER' ? 'Customer' : 'Supplier';
  return [
    [`${shopName || 'Muso Pos'} — ${kindLabel} Balances Summary`],
    ['Period', `${report.dateFrom || 'Start'} to ${report.dateTo || 'Today'}`],
    [],
    [`${kindLabel} Name`, 'Phone', 'Opening Balance', 'Total In', 'Total Out', 'Closing Balance'],
    ...report.rows.map((r) => [
      r.entityName,
      r.phone || '-',
      Number(r.openingBalance.toFixed(2)),
      Number(r.totalIn.toFixed(2)),
      Number(r.totalOut.toFixed(2)),
      Number(r.closingBalance.toFixed(2)),
    ]),
    [
      'TOTAL',
      '',
      Number(report.totals.openingBalance.toFixed(2)),
      Number(report.totals.totalIn.toFixed(2)),
      Number(report.totals.totalOut.toFixed(2)),
      Number(report.totals.closingBalance.toFixed(2)),
    ],
  ];
}

export function downloadBalancesSummarisedToExcel(
  report: SummarisedBalanceReport,
  shopName: string
): ExportResult {
  const kindLabel = report.entityType === 'CUSTOMER' ? 'Customer' : 'Supplier';
  const rows = buildBalancesSummarisedRows(report, shopName);
  return deliverXlsx(
    [{ name: `${kindLabel} Balances`, rows }],
    `${kindLabel}_Balances_Summary_${report.dateFrom || 'start'}_to_${report.dateTo || 'today'}.xlsx`,
    `${shopName || 'Muso Pos'} — ${kindLabel} Balances Summary: Closing ${formatUsd(report.totals.closingBalance)}`
  );
}

export function downloadBalancesSummarisedToCsv(
  report: SummarisedBalanceReport,
  shopName: string
): ExportResult {
  const kindLabel = report.entityType === 'CUSTOMER' ? 'Customer' : 'Supplier';
  const rows = buildBalancesSummarisedRows(report, shopName);
  return deliverCsv(
    rows.slice(3),
    `${kindLabel}_Balances_Summary_${report.dateFrom || 'start'}_to_${report.dateTo || 'today'}.csv`,
    `${shopName || 'Muso Pos'} — ${kindLabel} Balances CSV`
  );
}

// ==========================================
// QUOTATIONS (Excel .xlsx)
// ==========================================
export function downloadQuotationToExcel(
  quotation: Quotation,
  shopName: string
): ExportResult {
  const rows: (string | number)[][] = [
    [`${shopName || 'Muso Pos'} — Quotation ${quotation.quotationNumber}`],
    ['Customer', `${quotation.customerName}${quotation.customerPhone ? ` (${quotation.customerPhone})` : ''}`, 'Status', quotation.status],
    ['Date', quotation.date, 'Valid Until', quotation.validUntil],
    ['Reference #', quotation.referenceNumber || '-', 'Created By', quotation.createdBy],
    [],
    ['Product', 'Qty', 'Unit', 'Base Units', 'Unit Price (USD)', 'Discount (USD)', 'Gross Profit %', 'Line Total (USD)'],
    ...quotation.items.map((line) => [
      line.productName,
      line.qty,
      line.unitName,
      line.qtyUnits,
      Number(line.unitPrice.toFixed(2)),
      Number(line.discountUsd.toFixed(2)),
      `${line.grossProfitPct.toFixed(1)}%`,
      Number(line.lineTotal.toFixed(2)),
    ]),
    [
      `TOTALS (${quotation.items.length} lines)`,
      '',
      '',
      '',
      '',
      Number(quotation.discountTotalUsd.toFixed(2)),
      '',
      Number(quotation.totalUsd.toFixed(2)),
    ],
  ];

  return deliverXlsx(
    [{ name: quotation.quotationNumber, rows }],
    `${quotation.quotationNumber}_${quotation.date}.xlsx`,
    `${shopName || 'Muso Pos'} — Quotation ${quotation.quotationNumber}: ${formatUsd(quotation.totalUsd)}`
  );
}

// ==========================================
// EXPENSES (Excel .xlsx & CSV)
// ==========================================
function buildExpensesRows(
  expenses: ExpenseRecord[],
  filtersMeta: ExpenseExportFilterMeta,
  shopName: string
): { rows: (string | number)[][]; totalAmount: number } {
  const activeExpenses = expenses.filter(isExpenseActiveInReports);
  const totalAmount = round2(activeExpenses.reduce((s, e) => s + (Number(e.amountUsd) || 0), 0));
  const byCategory = new Map<string, number>();

  const detailRows = expenses.map((exp) => {
    const code = getEffectiveExpenseCode(exp);
    const name = getEffectiveExpenseName(exp);
    const dateKey = getExpenseDateKey(exp);
    const category = exp.category || 'Operations';
    const methodLabel = normalizeExpenseMethodLabel(exp.paymentMethod);
    const paidLabel = exp.isPaid === false ? 'Unpaid (Accrual)' : 'Paid';
    const amt = round2(Number(exp.amountUsd) || 0);
    const statusLabel = exp.approvalStatus || 'APPROVED';
    if (isExpenseActiveInReports(exp)) {
      byCategory.set(category, round2((byCategory.get(category) || 0) + amt));
    }
    const actionBy = exp.voidedBy
      ? `Voided by ${exp.voidedBy}`
      : exp.rejectedBy
      ? `Rejected by ${exp.rejectedBy}`
      : exp.approvedBy
      ? `Approved by ${exp.approvedBy}`
      : '-';
    const auditReason = exp.voidReason || exp.rejectionReason || '';
    return [
      code,
      name,
      dateKey,
      category,
      methodLabel,
      paidLabel,
      exp.supplierOrPayee || '-',
      exp.referenceNumber || '-',
      statusLabel,
      exp.recordedBy || '-',
      actionBy,
      auditReason,
      Number(amt.toFixed(2)),
    ];
  });

  const catRows = Array.from(byCategory.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([cat, amt]) => [`Approved Category Total: ${cat}`, '', '', '', '', '', '', '', '', '', '', '', Number(amt.toFixed(2))]);

  const rows: (string | number)[][] = [
    [`${shopName || 'Muso Pos'} — Expenses Report`],
    [
      'Period',
      `${filtersMeta.dateFrom || 'Start'} to ${filtersMeta.dateTo || 'Today'}`,
      'Category',
      filtersMeta.category && filtersMeta.category !== 'ALL' ? filtersMeta.category : 'All',
    ],
    [],
    [
      'Code',
      'Expense Name',
      'Date',
      'Category',
      'Payment Method',
      'Payment Status',
      'Supplier / Payee',
      'Reference #',
      'Approval Status',
      'Requested By',
      'Approved / Rejected / Voided By',
      'Reason',
      'Amount (USD)',
    ],
    ...detailRows,
    [`TOTAL APPROVED EXPENSES (${activeExpenses.length} of ${expenses.length})`, '', '', '', '', '', '', '', '', '', '', '', Number(totalAmount.toFixed(2))],
    ...catRows,
  ];

  return { rows, totalAmount };
}

export function downloadExpensesToExcel(
  expenses: ExpenseRecord[],
  filtersMeta: ExpenseExportFilterMeta,
  shopName: string
): ExportResult {
  const { rows, totalAmount } = buildExpensesRows(expenses, filtersMeta, shopName);
  return deliverXlsx(
    [{ name: 'Expenses', rows }],
    `Expenses_${filtersMeta.dateFrom || 'start'}_to_${filtersMeta.dateTo || 'today'}.xlsx`,
    `${shopName || 'Muso Pos'} — Expenses (${expenses.length} items): ${formatUsd(totalAmount)}`
  );
}

export function downloadExpensesToCsv(
  expenses: ExpenseRecord[],
  filtersMeta: ExpenseExportFilterMeta,
  shopName: string
): ExportResult {
  const { rows, totalAmount } = buildExpensesRows(expenses, filtersMeta, shopName);
  return deliverCsv(
    rows.slice(3),
    `Expenses_${filtersMeta.dateFrom || 'start'}_to_${filtersMeta.dateTo || 'today'}.csv`,
    `${shopName || 'Muso Pos'} — Expenses CSV (${expenses.length} items): ${formatUsd(totalAmount)}`
  );
}

// ==========================================
// PROFIT & LOSS (Excel .xlsx & CSV)
// ==========================================
function buildPnlRows(pnl: PnlReportData, shopName: string): (string | number)[][] {
  return [
    [`${shopName || 'Muso Pos'} — Profit & Loss Statement`],
    ['Period', `${pnl.dateFrom || 'Start'} to ${pnl.dateTo || 'Today'}`, 'Department', pnl.department || 'ALL'],
    [],
    ['Code', 'Line Item', 'Details / Notes', 'Amount (USD)'],
    ['REV', 'Sales (at Selling Price)', 'Gross Sales Revenue', Number(pnl.salesRevenue.toFixed(2))],
    ['COGS', 'Less: Cost of Goods Sold (at Cost Price)', 'Cost of inventory sold', Number((-pnl.cogs).toFixed(2))],
    ...(Math.abs(pnl.varianceAdjustmentUsd) >= 0.01
      ? [['VAR', 'Production & Stocktake Variances', 'Impact on Gross Profit', Number(pnl.varianceAdjustmentUsd.toFixed(2))]]
      : []),
    ['GP', '= Gross Profit', `Gross Profit %: ${pnl.grossProfitPct.toFixed(1)}%`, Number(pnl.grossProfit.toFixed(2))],
    ...(pnl.expenseGroups.length > 0
      ? pnl.expenseGroups.map((g) => [
          g.expenseCode,
          g.expenseName,
          `${g.category} (${g.count}x)`,
          Number(g.totalUsd.toFixed(2)),
        ])
      : [['EXP', 'No approved expenses in period', '', 0]]),
    ['EXP_TOT', 'Total Expenses', `${pnl.expenseGroups.length} expense group(s)`, Number((-pnl.totalExpenses).toFixed(2))],
    ['NET', '= Net Profit Before Tax', `Net Profit %: ${pnl.netProfitPct.toFixed(1)}%`, Number(pnl.netProfitBeforeTax.toFixed(2))],
  ];
}

export function downloadPnlToExcel(pnl: PnlReportData, shopName: string): ExportResult {
  const rows = buildPnlRows(pnl, shopName);
  return deliverXlsx(
    [{ name: 'Profit & Loss', rows }],
    `Profit_And_Loss_${pnl.dateFrom || 'start'}_to_${pnl.dateTo || 'today'}.xlsx`,
    `${shopName || 'Muso Pos'} — Profit & Loss: Sales ${formatUsd(pnl.salesRevenue)}, Net Profit ${formatUsd(pnl.netProfitBeforeTax)}`
  );
}

export function downloadPnlToCsv(pnl: PnlReportData, shopName: string): ExportResult {
  const rows = buildPnlRows(pnl, shopName);
  return deliverCsv(
    rows.slice(3),
    `Profit_And_Loss_${pnl.dateFrom || 'start'}_to_${pnl.dateTo || 'today'}.csv`,
    `${shopName || 'Muso Pos'} — Profit & Loss CSV: Net Profit ${formatUsd(pnl.netProfitBeforeTax)}`
  );
}

// ==========================================
// BALANCE SHEET (Excel .xlsx & CSV)
// ==========================================
function buildBalanceSheetRows(bs: BalanceSheetData, shopName: string): (string | number)[][] {
  return [
    [`${shopName || 'Muso Pos'} — Balance Sheet`],
    ['As At Date', bs.asAtDate, bs.isBalanced ? 'BALANCED' : `NOT BALANCED (Diff: ${bs.difference.toFixed(2)})`],
    [],
    ['Section', 'Account', 'Opening (USD)', 'Increases (USD)', 'Decreases (USD)', 'Closing / Amount (USD)'],
    [
      'ASSETS',
      'Cash on Hand',
      Number(bs.cashBreakdown.opening.toFixed(2)),
      Number(bs.cashBreakdown.increases.toFixed(2)),
      Number(bs.cashBreakdown.decreases.toFixed(2)),
      Number(bs.cashOnHand.toFixed(2)),
    ],
    [
      'ASSETS',
      'Bank',
      Number(bs.bankBreakdown.opening.toFixed(2)),
      Number(bs.bankBreakdown.increases.toFixed(2)),
      Number(bs.bankBreakdown.decreases.toFixed(2)),
      Number(bs.bankBalance.toFixed(2)),
    ],
    [
      'ASSETS',
      'Mobile Money',
      Number(bs.mobileBreakdown.opening.toFixed(2)),
      Number(bs.mobileBreakdown.increases.toFixed(2)),
      Number(bs.mobileBreakdown.decreases.toFixed(2)),
      Number(bs.mobileMoneyBalance.toFixed(2)),
    ],
    ['ASSETS', 'Stock at Cost (Closing Stock)', '', '', '', Number(bs.stockAtCost.toFixed(2))],
    ['ASSETS', 'Customer Balances (What Customers Owe You)', '', '', '', Number(bs.customerBalances.toFixed(2))],
    ['ASSETS', 'Total Assets', '', '', '', Number(bs.totalAssets.toFixed(2))],
    [],
    ['LIABILITIES', 'Supplier Balances (What You Owe Suppliers)', '', '', '', Number(bs.supplierBalances.toFixed(2))],
    ['LIABILITIES', 'Unpaid Expenses / Accruals', '', '', '', Number(bs.unpaidExpensesAccruals.toFixed(2))],
    ['LIABILITIES', 'Loans Payable', '', '', '', Number(bs.loansPayable.toFixed(2))],
    ['LIABILITIES', 'Total Liabilities', '', '', '', Number(bs.totalLiabilities.toFixed(2))],
    [],
    ['EQUITY', 'Opening Capital', '', '', '', Number(bs.openingCapital.toFixed(2))],
    ['EQUITY', 'Add: Capital Injections', '', '', '', Number(bs.capitalInjections.toFixed(2))],
    ['EQUITY', 'Less: Drawings', '', '', '', Number((-bs.drawings).toFixed(2))],
    ['EQUITY', 'Add: Net Profit (from P&L)', '', '', '', Number(bs.netProfitForPeriod.toFixed(2))],
    ['EQUITY', 'Closing Capital (Total Equity)', '', '', '', Number(bs.closingCapital.toFixed(2))],
    [],
    ['CHECK', 'Total Liabilities + Equity', '', '', '', Number(bs.totalLiabilitiesAndEquity.toFixed(2))],
  ];
}

function buildBalanceAuditRows(
  records: BalanceAdjustmentRecord[],
  shopName: string
): (string | number)[][] {
  const rows: (string | number)[][] = [
    [`${shopName || 'Muso Pos'} — Balance Sheet Adjustment Audit Trail`],
    ['Generated', new Date().toLocaleString(), `Records: ${records.length}`],
    [],
    [
      'Adjustment No',
      'Event Type',
      'Status',
      'Effective Date',
      'Recorded At',
      'Accounts / Legs',
      'Direction',
      'Amount (USD)',
      'Balance Before (USD)',
      'Balance After (USD)',
      'Reason Category',
      'Note / Documentation',
      'Reference',
      'Done By',
      'Approved / Action By',
      'Reversed By / Note',
    ],
  ];

  records.forEach((rec) => {
    const legSummary =
      rec.legs && rec.legs.length > 0
        ? rec.legs
            .map(
              (l) =>
                `${formatBalanceAccountLabel(l.account)} (${l.direction === 'INCREASE' ? '+' : '-'}$${l.amountUsd.toFixed(2)}: $${l.balanceBeforeUsd.toFixed(2)} -> $${l.balanceAfterUsd.toFixed(2)})`
            )
            .join(' | ')
        : formatBalanceAccountLabel(rec.account);

    rows.push([
      rec.adjustmentNumber,
      rec.eventType,
      rec.isReversed ? `${rec.approvalStatus} (REVERSED)` : rec.approvalStatus,
      rec.effectiveDate,
      new Date(rec.createdAt).toLocaleString(),
      legSummary,
      rec.direction,
      Number((rec.amountUsd || 0).toFixed(2)),
      Number((rec.balanceBeforeUsd || 0).toFixed(2)),
      Number((rec.balanceAfterUsd || 0).toFixed(2)),
      rec.reasonCategory,
      rec.note,
      rec.referenceNo || '',
      `${rec.doneByName} (${rec.doneByRole})`,
      rec.approvedByName
        ? `${rec.approvedByName} (${rec.approvedByRole || 'ADMIN'})`
        : rec.rejectedByName
        ? `Rejected: ${rec.rejectedByName}`
        : '',
      rec.isReversed
        ? `Reversed by ${rec.reversedByAdjNumber || ''} (${rec.reversedReason || ''})`
        : rec.reversalOfAdjNumber
        ? `Reversal of ${rec.reversalOfAdjNumber}`
        : '',
    ]);
  });

  return rows;
}

export function downloadBalanceSheetToExcel(
  bs: BalanceSheetData,
  shopName: string,
  balanceAdjustments: BalanceAdjustmentRecord[] = []
): ExportResult {
  const sheetRows = buildBalanceSheetRows(bs, shopName);
  const auditRows = buildBalanceAuditRows(balanceAdjustments, shopName);
  return deliverXlsx(
    [
      { name: 'Balance Sheet', rows: sheetRows },
      { name: 'Audit Trail', rows: auditRows },
    ],
    `Balance_Sheet_As_At_${bs.asAtDate}.xlsx`,
    `${shopName || 'Muso Pos'} — Balance Sheet (${bs.asAtDate}): Total Assets ${formatUsd(bs.totalAssets)}`
  );
}

export function downloadBalanceSheetToCsv(bs: BalanceSheetData, shopName: string): ExportResult {
  const rows = buildBalanceSheetRows(bs, shopName);
  return deliverCsv(
    rows.slice(3),
    `Balance_Sheet_As_At_${bs.asAtDate}.csv`,
    `${shopName || 'Muso Pos'} — Balance Sheet CSV (${bs.asAtDate})`
  );
}

export function downloadBalanceAuditToExcel(
  records: BalanceAdjustmentRecord[],
  shopName: string
): ExportResult {
  const rows = buildBalanceAuditRows(records, shopName);
  return deliverXlsx(
    [{ name: 'Audit Trail', rows }],
    `Balance_Audit_Trail_${new Date().toISOString().slice(0, 10)}.xlsx`,
    `${shopName || 'Muso Pos'} — Balance Audit Trail (${records.length} records)`
  );
}

export function downloadBalanceAuditToCsv(
  records: BalanceAdjustmentRecord[],
  shopName: string
): ExportResult {
  const rows = buildBalanceAuditRows(records, shopName);
  return deliverCsv(
    rows.slice(3),
    `Balance_Audit_Trail_${new Date().toISOString().slice(0, 10)}.csv`,
    `${shopName || 'Muso Pos'} — Balance Audit Trail CSV (${records.length} records)`
  );
}

// ==========================================
// CASH FLOW STATEMENT (Excel .xlsx & CSV)
// ==========================================
function buildCashFlowRows(cf: CashFlowStatementData, shopName: string): (string | number)[][] {
  return [
    [`${shopName || 'Muso Pos'} — Cash Flow Statement`],
    ['Period', `${cf.dateFrom || 'Start'} to ${cf.dateTo || 'Today'}`, 'Department', cf.department || 'ALL'],
    [],
    ['Section', 'Line Item', 'Amount (USD)'],
    ['OPENING', 'Opening Cash (from SOD)', Number(cf.openingCashUsd.toFixed(2))],
    ['CASH IN', 'Cash Sales', Number(cf.cashSalesUsd.toFixed(2))],
    ['CASH IN', 'EcoCash Sales', Number(cf.ecoCashSalesUsd.toFixed(2))],
    ['CASH IN', 'Bank / Card Sales', Number(cf.bankSalesUsd.toFixed(2))],
    ['CASH IN', 'Customer Debt Paid', Number(cf.customerDebtPaidUsd.toFixed(2))],
    ['CASH IN', 'Total Cash IN', Number(cf.totalCashInUsd.toFixed(2))],
    ['CASH OUT', 'Supplier Payments (GRV & Debt Paid)', Number((-cf.supplierPaymentsUsd).toFixed(2))],
    ['CASH OUT', 'Expenses Paid', Number((-cf.expensesPaidUsd).toFixed(2))],
    ['CASH OUT', 'Production Wastage / Variance', Number((-cf.productionWastageUsd).toFixed(2))],
    ['CASH OUT', 'Total Cash OUT', Number((-cf.totalCashOutUsd).toFixed(2))],
    ['CLOSING', 'Closing Cash (Should Be)', Number(cf.closingCashShouldBeUsd.toFixed(2))],
    ['CLOSING', 'Cash Counted (from EOD)', Number(cf.cashCountedUsd.toFixed(2))],
    ['CLOSING', `Difference (${cf.differenceUsd >= 0 ? 'Over' : 'Short'})`, Number(cf.differenceUsd.toFixed(2))],
  ];
}

export function downloadCashFlowToExcel(cf: CashFlowStatementData, shopName: string): ExportResult {
  const rows = buildCashFlowRows(cf, shopName);
  return deliverXlsx(
    [{ name: 'Cash Flow', rows }],
    `Cash_Flow_${cf.dateFrom || 'start'}_to_${cf.dateTo || 'today'}.xlsx`,
    `${shopName || 'Muso Pos'} — Cash Flow Statement (${cf.dateFrom || 'Start'} to ${cf.dateTo || 'Today'})`
  );
}

export function downloadCashFlowToCsv(cf: CashFlowStatementData, shopName: string): ExportResult {
  const rows = buildCashFlowRows(cf, shopName);
  return deliverCsv(
    rows.slice(3),
    `Cash_Flow_${cf.dateFrom || 'start'}_to_${cf.dateTo || 'today'}.csv`,
    `${shopName || 'Muso Pos'} — Cash Flow CSV`
  );
}

// ==========================================
// CASHIER / SOD-EOD REPORT (Excel .xlsx & CSV)
// ==========================================
function buildCashierSodEodRows({
  shifts,
  sales,
  dateFrom,
  dateTo,
  shopName,
}: {
  shifts: ShiftSession[];
  sales: Sale[];
  dateFrom: string;
  dateTo: string;
  shopName: string;
}): (string | number)[][] {
  return [
    [`${shopName || 'Muso Pos'} — Cashier / SOD-EOD Report`],
    ['Period', `${dateFrom || 'Start'} to ${dateTo || 'Today'}`],
    [],
    ['Date', 'Cashier', 'Closed By', 'Opening Cash', 'Float/Change', 'Total Sales', 'Should Be', 'Counted', 'Diff', 'Shortage Note', 'Status'],
    ...shifts.map((sh) => {
      const shiftSales = sales
        .filter((s) => s.shiftId === sh.id)
        .reduce((sum, s) => sum + (Number(s.totalUsd) || 0), 0);
      const expected = Number(sh.expectedClosingCashUsd ?? sh.expectedCashUsd) || 0;
      const diff = sh.status === 'CLOSED' ? round2((Number(sh.closingCountedUsd) || 0) - expected) : 0;
      return [
        sh.businessDate || sh.openedAt.slice(0, 10),
        sh.cashierName,
        sh.closedBy || '-',
        Number((sh.openingCashInDrawerUsd ?? sh.openingFloatUsd).toFixed(2)),
        Number((sh.floatChangeUsd ?? 0).toFixed(2)),
        Number((shiftSales || sh.salesTotalUsd).toFixed(2)),
        Number(expected.toFixed(2)),
        sh.status === 'CLOSED' ? Number(sh.closingCountedUsd.toFixed(2)) : 0,
        sh.status === 'CLOSED' ? Number(diff.toFixed(2)) : 0,
        sh.shortageReason || '',
        sh.status,
      ];
    }),
  ];
}

export function downloadCashierSodEodToExcel(params: {
  shifts: ShiftSession[];
  sales: Sale[];
  dateFrom: string;
  dateTo: string;
  shopName: string;
}): ExportResult {
  const rows = buildCashierSodEodRows(params);
  return deliverXlsx(
    [{ name: 'Cashier SOD-EOD', rows }],
    `Cashier_SOD_EOD_${params.dateFrom || 'start'}_to_${params.dateTo || 'today'}.xlsx`,
    `${params.shopName || 'Muso Pos'} — Cashier SOD/EOD (${params.shifts.length} shifts)`
  );
}

export function downloadCashierSodEodToCsv(params: {
  shifts: ShiftSession[];
  sales: Sale[];
  dateFrom: string;
  dateTo: string;
  shopName: string;
}): ExportResult {
  const rows = buildCashierSodEodRows(params);
  return deliverCsv(
    rows.slice(3),
    `Cashier_SOD_EOD_${params.dateFrom || 'start'}_to_${params.dateTo || 'today'}.csv`,
    `${params.shopName || 'Muso Pos'} — Cashier SOD/EOD CSV`
  );
}

// ==========================================
// PRODUCTION REPORT (Excel .xlsx & CSV)
// ==========================================
function buildProductionRows({
  batches,
  variances,
  dateFrom,
  dateTo,
  department,
  shopName,
}: {
  batches: ProductionBatch[];
  variances: ProductionVarianceRecord[];
  dateFrom: string;
  dateTo: string;
  department: string;
  shopName: string;
}): { batchRows: (string | number)[][]; varRows: (string | number)[][] } {
  const batchRows: (string | number)[][] = [
    [`${shopName || 'Muso Pos'} — Production Batches Report`],
    ['Period', `${dateFrom || 'Start'} to ${dateTo || 'Today'}`, 'Department', department || 'ALL'],
    [],
    ['Date', 'Recipe', 'Finished Product', 'Department', 'Qty Made', 'Std Cost', 'Actual Cost', 'Variance', 'Sell Price', 'Made By'],
    ...batches.map((b) => [
      new Date(b.createdAt).toLocaleString(),
      b.recipeName,
      b.finishedProductName,
      b.department,
      b.qtyMade,
      Number(b.totalStandardCostUsd.toFixed(2)),
      Number(b.totalActualCostUsd.toFixed(2)),
      Number(b.varianceCostUsd.toFixed(2)),
      Number(b.sellPriceAtProduction.toFixed(2)),
      b.madeBy,
    ]),
  ];

  const varRows: (string | number)[][] = [
    [`${shopName || 'Muso Pos'} — Production & Manual Variances`],
    [],
    ['Date', 'Product', 'Department', 'Reason', 'Qty Variance', 'Cost Variance (USD)', 'Notes', 'Recorded By'],
    ...variances.map((v) => [
      new Date(v.createdAt).toLocaleString(),
      v.productName,
      v.department,
      v.reason,
      v.qtyVariance,
      Number(v.costVarianceUsd.toFixed(2)),
      v.notes || '',
      v.recordedBy,
    ]),
  ];

  return { batchRows, varRows };
}

export function downloadProductionReportToExcel(params: {
  batches: ProductionBatch[];
  variances: ProductionVarianceRecord[];
  dateFrom: string;
  dateTo: string;
  department: string;
  shopName: string;
}): ExportResult {
  const { batchRows, varRows } = buildProductionRows(params);
  return deliverXlsx(
    [
      { name: 'Production Batches', rows: batchRows },
      { name: 'Variances', rows: varRows },
    ],
    `Production_Report_${params.dateFrom || 'start'}_to_${params.dateTo || 'today'}.xlsx`,
    `${params.shopName || 'Muso Pos'} — Production Report (${params.batches.length} batches)`
  );
}

export function downloadProductionReportToCsv(params: {
  batches: ProductionBatch[];
  variances: ProductionVarianceRecord[];
  dateFrom: string;
  dateTo: string;
  department: string;
  shopName: string;
}): ExportResult {
  const { batchRows } = buildProductionRows(params);
  return deliverCsv(
    batchRows.slice(3),
    `Production_Report_${params.dateFrom || 'start'}_to_${params.dateTo || 'today'}.csv`,
    `${params.shopName || 'Muso Pos'} — Production Report CSV`
  );
}
