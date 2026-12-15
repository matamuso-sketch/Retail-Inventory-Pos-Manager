import { jsPDF } from 'jspdf';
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
  ShopProfile,
  StockwalkReport,
} from '../types/retail';
import { formatBalanceAccountLabel } from './balanceLedger';
import { IndividualBalanceReport, SummarisedBalanceReport } from './balancesReport';
import { DailySummaryData } from './dailySummary';
import { formatDiscountTag, getSaleDiscountBreakdown } from './discountUtils';
import { deliverExportFile, ExportResult, sanitizeFilename } from './exportDelivery';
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
import { StockReportRow } from './stockReport';

export function getPoStatusLabel(status: PurchaseOrder['status']): string {
  switch (status) {
    case 'DRAFT':
      return 'Draft';
    case 'SENT':
      return 'Sent';
    case 'PENDING':
    case 'ORDERED':
      return 'Pending';
    case 'PARTIAL':
      return 'Partially Received';
    case 'RECEIVED':
      return 'Received / Closed';
    case 'CANCELLED':
      return 'Cancelled';
    default:
      return status;
  }
}

function deliverJsPdf(doc: jsPDF, filename: string, summaryText: string): ExportResult {
  const safeName = filename.endsWith('.pdf') ? filename : `${filename}.pdf`;
  const blob = doc.output('blob');
  return deliverExportFile({
    blob,
    filename: safeName,
    mimeType: 'application/pdf',
    summaryText,
    format: 'PDF',
  });
}

function drawHeader(
  doc: jsPDF,
  shopProfile: ShopProfile,
  title: string,
  subtitleLines: string[]
): number {
  let y = 16;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(4, 120, 87);
  doc.text(shopProfile.shopName || 'Muso Pos', 14, y);
  y += 6;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(80, 80, 80);
  const contactParts = [shopProfile.phone, shopProfile.address, shopProfile.email].filter(Boolean);
  if (contactParts.length > 0) {
    doc.text(contactParts.join('  |  '), 14, y);
    y += 5;
  }

  doc.setDrawColor(200, 200, 200);
  doc.line(14, y, 196, y);
  y += 7;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(15, 23, 42);
  doc.text(title, 14, y);
  y += 6;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(55, 65, 81);
  subtitleLines.forEach((line) => {
    doc.text(line, 14, y);
    y += 5;
  });

  return y + 2;
}

export interface SalesUserPrefixTotal {
  cashierName: string;
  prefix: string;
  count: number;
  totalUsd: number;
}

export function downloadSalesReportPdf({
  sales,
  totalsByUser,
  filterDate,
  filterUserLabel,
  filterDepartmentLabel,
  shopProfile,
}: {
  sales: Sale[];
  totalsByUser: SalesUserPrefixTotal[];
  filterDate?: string;
  filterUserLabel?: string;
  filterDepartmentLabel?: string;
  shopProfile: ShopProfile;
}): ExportResult {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const totalSalesUsd = round2(sales.reduce((s, x) => s + (Number(x.totalUsd) || 0), 0));
  const totalProfitUsd = round2(sales.reduce((s, x) => s + (Number(x.profitUsd) || 0), 0));
  const totalDiscountsUsd = round2(
    sales.reduce((s, x) => s + getSaleDiscountBreakdown(x).totalDiscountUsd, 0)
  );
  const dateLabel = filterDate || 'All Dates';
  const staffLabel = filterUserLabel || 'All Staff';
  const deptLabel = filterDepartmentLabel && filterDepartmentLabel !== 'ALL' ? filterDepartmentLabel : 'All Departments';

  let y = drawHeader(doc, shopProfile, 'Sales & Receipts Report', [
    `Period: ${dateLabel}    |    Dept: ${deptLabel}    |    Staff: ${staffLabel}    |    Receipts: ${sales.length}`,
    `Total Sales: ${formatUsd(totalSalesUsd)}    |    Total Discounts: ${formatUsd(totalDiscountsUsd)}    |    Gross Profit: ${formatUsd(totalProfitUsd)}`,
  ]);

  if (totalsByUser.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(6, 95, 70);
    doc.text('Totals by Cashier / Prefix', 14, y);
    y += 5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(30, 41, 59);
    totalsByUser.forEach((u) => {
      if (y > 270) {
        doc.addPage();
        y = 16;
      }
      doc.text(`${u.cashierName} (${u.prefix}-xxxx · ${u.count} receipts)`, 16, y);
      doc.text(formatUsd(u.totalUsd), 194, y, { align: 'right' });
      y += 5;
    });
    y += 3;
  }

  doc.setFillColor(236, 253, 245);
  doc.rect(14, y, 182, 7, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(6, 95, 70);
  doc.text('Receipt #', 16, y + 4.8);
  doc.text('Date / Time', 46, y + 4.8);
  doc.text('Cashier', 82, y + 4.8);
  doc.text('Customer', 110, y + 4.8);
  doc.text('Disc $', 152, y + 4.8, { align: 'right' });
  doc.text('Disc %', 171, y + 4.8, { align: 'right' });
  doc.text('Total', 194, y + 4.8, { align: 'right' });
  y += 9;

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(20, 20, 20);
  if (sales.length === 0) {
    doc.setFontSize(8.5);
    doc.text('No sales receipts match the selected filter.', 16, y);
    y += 6;
  } else {
    sales.forEach((s) => {
      if (y > 268) {
        doc.addPage();
        y = 16;
      }
      const disc = getSaleDiscountBreakdown(s);
      doc.setFontSize(8);
      doc.setTextColor(20, 20, 20);
      doc.text(String(s.receiptNumber).slice(0, 15), 16, y);
      doc.text(new Date(s.createdAt).toLocaleString().slice(0, 19), 46, y);
      doc.text(String(s.cashierName || '-').slice(0, 14), 82, y);
      doc.text(String(s.customerName || 'Walk-in').slice(0, 16), 110, y);
      doc.text(formatUsd(disc.totalDiscountUsd), 152, y, { align: 'right' });
      doc.text(`${disc.discountPct.toFixed(1)}%`, 171, y, { align: 'right' });
      doc.text(formatUsd(s.totalUsd), 194, y, { align: 'right' });
      y += 5;

      const cleanNote = (s.note || '').trim();
      if (cleanNote) {
        const editNote =
          s.noteEditedBy && s.noteEditedAt
            ? ` (Edited by ${s.noteEditedBy} on ${new Date(s.noteEditedAt).toLocaleDateString('en-GB', {
                day: '2-digit',
                month: 'short',
                year: 'numeric',
              })})`
            : '';
        const noteLines = doc.splitTextToSize(`Note: ${cleanNote}${editNote}`, 174) as string[];
        doc.setFontSize(7.5);
        doc.setTextColor(120, 53, 15);
        noteLines.forEach((nl) => {
          if (y > 274) {
            doc.addPage();
            y = 16;
          }
          doc.text(nl, 18, y);
          y += 4;
        });
        doc.setTextColor(20, 20, 20);
      }
      y += 1;
    });
  }

  y += 2;
  doc.setDrawColor(160, 160, 160);
  doc.line(14, y, 196, y);
  y += 6;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(`Receipts: ${sales.length}  |  Discounts: ${formatUsd(totalDiscountsUsd)}`, 14, y);
  doc.text(`TOTAL SALES: ${formatUsd(totalSalesUsd)}`, 194, y, { align: 'right' });

  const safeDate = sanitizeFilename(filterDate || new Date().toISOString().slice(0, 10));
  const summaryText = `${shopProfile.shopName || 'Muso Pos'} — Sales Report (${dateLabel})\nReceipts: ${sales.length} | Total Sales: ${formatUsd(totalSalesUsd)} | Discounts: ${formatUsd(totalDiscountsUsd)} | Profit: ${formatUsd(totalProfitUsd)}`;
  return deliverJsPdf(doc, `Sales_Report_${safeDate}.pdf`, summaryText);
}

export function downloadStockReportPdf({
  rows,
  totals,
  filteredProducts,
  lowStockProducts,
  dateFrom,
  dateTo,
  groupByLabel,
  departmentFilter,
  shopProfile,
}: {
  rows: StockReportRow[];
  totals: StockReportRow;
  filteredProducts: Product[];
  lowStockProducts: Product[];
  dateFrom: string;
  dateTo: string;
  groupByLabel: string;
  departmentFilter: string;
  shopProfile: ShopProfile;
}): ExportResult {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const totalCostVal = round2(
    filteredProducts.reduce((s, p) => s + p.stockUnits * p.unitCost, 0)
  );
  const totalSellVal = round2(
    filteredProducts.reduce((s, p) => s + p.stockUnits * p.sellingPrice, 0)
  );

  let y = drawHeader(doc, shopProfile, 'Stock Report & Valuation (Stockwalk)', [
    `Period: ${dateFrom || 'Start'} to ${dateTo || 'Today'}    |    Department: ${departmentFilter || 'ALL'}    |    Group: ${groupByLabel}`,
    `Current Stock Cost: ${formatUsd(totalCostVal)}    |    Retail Value: ${formatUsd(totalSellVal)}    |    Low Stock Alerts: ${lowStockProducts.length}`,
  ]);

  doc.setFillColor(236, 253, 245);
  doc.rect(14, y, 182, 7, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(6, 95, 70);
  doc.text(groupByLabel.slice(0, 18), 16, y + 4.8);
  doc.text('Opening', 64, y + 4.8, { align: 'right' });
  doc.text('Purch', 84, y + 4.8, { align: 'right' });
  doc.text('Adjust', 102, y + 4.8, { align: 'right' });
  doc.text('Variance', 120, y + 4.8, { align: 'right' });
  doc.text('Sales', 140, y + 4.8, { align: 'right' });
  doc.text('Profit', 158, y + 4.8, { align: 'right' });
  doc.text('GP%', 173, y + 4.8, { align: 'right' });
  doc.text('Closing', 194, y + 4.8, { align: 'right' });
  y += 9;

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(20, 20, 20);
  rows.forEach((r) => {
    if (y > 270) {
      doc.addPage();
      y = 16;
    }
    doc.setFontSize(7.2);
    doc.text(r.department.slice(0, 22), 16, y);
    doc.text(formatUsd(r.openingStockCost), 64, y, { align: 'right' });
    doc.text(formatUsd(r.purchasesCost), 84, y, { align: 'right' });
    doc.text(formatUsd(r.adjustmentsCost), 102, y, { align: 'right' });
    doc.text(formatUsd(r.varianceCost), 120, y, { align: 'right' });
    doc.text(formatUsd(r.salesSelling), 140, y, { align: 'right' });
    doc.text(formatUsd(r.grossProfitUsd), 158, y, { align: 'right' });
    doc.text(`${r.grossProfitPct.toFixed(1)}%`, 173, y, { align: 'right' });
    doc.text(formatUsd(r.closingStockCost), 194, y, { align: 'right' });
    y += 5.5;
  });

  y += 1.5;
  doc.setDrawColor(140, 140, 140);
  doc.line(14, y, 196, y);
  y += 5.5;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(15, 23, 42);
  doc.text('TOTAL', 16, y);
  doc.text(formatUsd(totals.openingStockCost), 64, y, { align: 'right' });
  doc.text(formatUsd(totals.purchasesCost), 84, y, { align: 'right' });
  doc.text(formatUsd(totals.adjustmentsCost), 102, y, { align: 'right' });
  doc.text(formatUsd(totals.varianceCost), 120, y, { align: 'right' });
  doc.text(formatUsd(totals.salesSelling), 140, y, { align: 'right' });
  doc.text(formatUsd(totals.grossProfitUsd), 158, y, { align: 'right' });
  doc.text(`${totals.grossProfitPct.toFixed(1)}%`, 173, y, { align: 'right' });
  doc.text(formatUsd(totals.closingStockCost), 194, y, { align: 'right' });
  y += 8;

  if (filteredProducts.length > 0) {
    if (y > 245) {
      doc.addPage();
      y = 16;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(6, 95, 70);
    doc.text(`Current Stock List (${filteredProducts.length} items)`, 14, y);
    y += 5;

    doc.setFillColor(243, 244, 246);
    doc.rect(14, y, 182, 6, 'F');
    doc.setFontSize(7.5);
    doc.setTextColor(55, 65, 81);
    doc.text('Product / SKU', 16, y + 4.2);
    doc.text('Category', 96, y + 4.2);
    doc.text('Stock', 136, y + 4.2, { align: 'right' });
    doc.text('Cost/u', 156, y + 4.2, { align: 'right' });
    doc.text('Sell', 174, y + 4.2, { align: 'right' });
    doc.text('Value', 194, y + 4.2, { align: 'right' });
    y += 8;

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(20, 20, 20);
    filteredProducts.forEach((p) => {
      if (y > 274) {
        doc.addPage();
        y = 16;
      }
      doc.setFontSize(7.5);
      doc.text(`${p.name} (${p.sku})`.slice(0, 42), 16, y);
      doc.text(String(p.category || 'Other').slice(0, 18), 96, y);
      doc.text(String(p.stockUnits), 136, y, { align: 'right' });
      doc.text(formatUsd(p.unitCost), 156, y, { align: 'right' });
      doc.text(formatUsd(p.sellingPrice), 174, y, { align: 'right' });
      doc.text(formatUsd(round2(p.stockUnits * p.unitCost)), 194, y, { align: 'right' });
      y += 5;
    });
  }

  const safeShop = sanitizeFilename(shopProfile.shopName || 'MusoPos');
  const summaryText = `${shopProfile.shopName || 'Muso Pos'} — Stock Report (${dateFrom || 'Start'} to ${dateTo || 'Today'})\nStock Value: ${formatUsd(totalCostVal)} | Sales: ${formatUsd(totals.salesSelling)} | GP%: ${totals.grossProfitPct.toFixed(1)}% | Low Stock: ${lowStockProducts.length}`;
  return deliverJsPdf(
    doc,
    `${safeShop}_Stock_Report_${dateFrom || 'start'}_to_${dateTo || 'today'}.pdf`,
    summaryText
  );
}

export function downloadStockwalkReportPdf(
  report: StockwalkReport,
  shopProfile: ShopProfile
): ExportResult {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  let y = drawHeader(doc, shopProfile, `Stocktake Audit: ${report.title}`, [
    `Date: ${new Date(report.createdAt).toLocaleString()}    |    Audited By: ${report.createdBy}`,
    `Expected: ${report.totalExpectedUnits}u    |    Counted: ${report.totalCountedUnits}u    |    Variance Value: ${formatUsd(report.totalVarianceValueUsd)}`,
  ]);

  doc.setFillColor(236, 253, 245);
  doc.rect(14, y, 182, 7, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(6, 95, 70);
  doc.text('SKU', 16, y + 4.8);
  doc.text('Product', 44, y + 4.8);
  doc.text('System', 124, y + 4.8, { align: 'right' });
  doc.text('Counted', 146, y + 4.8, { align: 'right' });
  doc.text('Var', 166, y + 4.8, { align: 'right' });
  doc.text('Var Value', 194, y + 4.8, { align: 'right' });
  y += 9;

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(20, 20, 20);
  report.items.forEach((it) => {
    if (y > 272) {
      doc.addPage();
      y = 16;
    }
    doc.setFontSize(8);
    doc.text(String(it.sku || '-').slice(0, 14), 16, y);
    doc.text(String(it.productName).slice(0, 38), 44, y);
    doc.text(String(it.expectedUnits), 124, y, { align: 'right' });
    doc.text(String(it.countedUnits), 146, y, { align: 'right' });
    doc.text(String(it.varianceUnits), 166, y, { align: 'right' });
    doc.text(formatUsd(it.varianceValueUsd), 194, y, { align: 'right' });
    y += 5.5;
  });

  const safeTitle = sanitizeFilename(report.title, 'Stocktake').slice(0, 40);
  const summaryText = `${shopProfile.shopName || 'Muso Pos'} — Stocktake: ${report.title}\nCounted: ${report.totalCountedUnits}u | Variance: ${report.totalVarianceUnits}u (${formatUsd(report.totalVarianceValueUsd)})`;
  return deliverJsPdf(doc, `${safeTitle}_${report.createdAt.slice(0, 10)}.pdf`, summaryText);
}

export function downloadDailySummaryPdf(
  summary: DailySummaryData,
  shopProfile: ShopProfile
): ExportResult {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  let y = drawHeader(doc, shopProfile, `Daily Summary Report (${summary.date})`, [
    `Sales Count: ${summary.salesCount} (${summary.itemsSoldUnits} units)    |    Shifts Active/Closed: ${summary.shiftsCount}`,
    `Generated: ${new Date().toLocaleString()}`,
  ]);

  const drawSection = (title: string, rows: [string, string][]) => {
    if (y > 255) {
      doc.addPage();
      y = 16;
    }
    doc.setFillColor(236, 253, 245);
    doc.rect(14, y - 4, 182, 6.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(6, 95, 70);
    doc.text(title, 16, y);
    y += 6.5;

    rows.forEach(([label, val]) => {
      if (y > 272) {
        doc.addPage();
        y = 16;
      }
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(20, 20, 20);
      doc.text(label, 18, y);
      doc.setFont('helvetica', 'bold');
      doc.text(val, 194, y, { align: 'right' });
      y += 5.8;
    });
    y += 3;
  };

  drawSection('SALES & PROFITABILITY', [
    ['Receipts / Transactions', String(summary.salesCount)],
    ['Total Units Sold', String(summary.itemsSoldUnits)],
    ['Gross Sales (Subtotal before Discounts)', formatUsd(summary.subtotalUsd)],
    ['Discounts Given', formatUsd(summary.discountTotalUsd)],
    ['Net Sales Revenue', formatUsd(summary.grossSalesUsd)],
    ['Cost of Goods Sold (COGS)', formatUsd(summary.cogsUsd)],
    [`Gross Profit (${summary.grossProfitPct.toFixed(1)}%)`, formatUsd(summary.grossProfitUsd)],
    ['Credit Sales (On Customer Account)', formatUsd(summary.creditChargedUsd)],
  ]);

  const tenderRows: [string, string][] =
    summary.tenderBreakdown.length > 0
      ? summary.tenderBreakdown.map((t) => [
          `${t.method} (${t.count} receipts)`,
          formatUsd(t.amountUsd),
        ])
      : [['No payments recorded on this date', formatUsd(0)]];
  drawSection('PAYMENT METHOD BREAKDOWN', tenderRows);

  drawSection('CASH DRAWER & EXPENSES', [
    ['Opening Cash Float', formatUsd(summary.openingFloatUsd)],
    ['Total Approved/Pending Expenses', formatUsd(summary.totalExpensesUsd)],
    ['Cash Paid Expenses', formatUsd(summary.cashExpensesUsd)],
    ['Expected Cash in Drawer', formatUsd(summary.expectedCashUsd)],
    ['Counted Closing Cash', formatUsd(summary.countedCashUsd)],
    ['Shift Cash Variance', formatUsd(summary.cashVarianceUsd)],
    ['Net Daily Cash Flow (Cash Sales - Cash Expenses)', formatUsd(summary.netCashFlowUsd)],
  ]);

  const safeShop = sanitizeFilename(shopProfile.shopName || 'MusoPos');
  const summaryText = `${shopProfile.shopName || 'Muso Pos'} — Daily Summary (${summary.date})\nSales: ${summary.salesCount} (${formatUsd(summary.grossSalesUsd)}) | GP: ${formatUsd(summary.grossProfitUsd)} | Expenses: ${formatUsd(summary.totalExpensesUsd)} | Expected Cash: ${formatUsd(summary.expectedCashUsd)}`;
  return deliverJsPdf(doc, `${safeShop}_Daily_Summary_${summary.date}.pdf`, summaryText);
}

export function downloadOrderPdf(
  po: PurchaseOrder,
  shopProfile: ShopProfile,
  products: Product[]
): ExportResult {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const invRef =
    [po.invoiceNumber ? `Inv: ${po.invoiceNumber}` : '', po.referenceNumber ? `Ref: ${po.referenceNumber}` : '']
      .filter(Boolean)
      .join('  |  ') || 'N/A';

  let y = drawHeader(doc, shopProfile, `Purchase Order: ${po.poNumber}`, [
    `Supplier: ${po.supplierName}    |    Status: ${getPoStatusLabel(po.status)}`,
    `Invoice / Reference: ${invRef}`,
    `Date: ${new Date(po.createdAt).toLocaleString()}    |    Created By: ${po.createdBy}`,
  ]);

  doc.setFillColor(236, 253, 245);
  doc.rect(14, y, 182, 7, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(6, 95, 70);
  doc.text('Product', 16, y + 4.8);
  doc.text('Qty', 80, y + 4.8, { align: 'right' });
  doc.text('Unit Cost', 105, y + 4.8, { align: 'right' });
  doc.text('Disc', 128, y + 4.8, { align: 'right' });
  doc.text('Selling', 150, y + 4.8, { align: 'right' });
  doc.text('GP %', 168, y + 4.8, { align: 'right' });
  doc.text('Net Line', 194, y + 4.8, { align: 'right' });
  y += 9;

  let linesSubtotal = 0;
  let totalSell = 0;

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(20, 20, 20);
  po.items.forEach((line) => {
    if (y > 270) {
      doc.addPage();
      y = 16;
    }
    const selling =
      line.sellingPrice ?? products.find((p) => p.id === line.productId)?.sellingPrice ?? 0;
    const { grossProfitPct } = computeGrossProfitStats(line.unitCost, selling);
    const grossLine = round2(line.qtyPacks * line.packCost);
    const lineDiscUsd = round2(Number(line.lineDiscountUsd) || 0);
    const lineNet = round2(
      line.netLineTotalUsd !== undefined ? line.netLineTotalUsd : Math.max(0, grossLine - lineDiscUsd)
    );
    const discTag = formatDiscountTag(line.discountType, line.discountValue, lineDiscUsd) || '-';
    linesSubtotal = round2(linesSubtotal + lineNet);
    totalSell = round2(totalSell + line.qtyUnits * selling);

    doc.setFontSize(8);
    doc.text(String(line.productName).slice(0, 32), 16, y);
    doc.text(`${line.qtyPacks}p (${line.qtyUnits}u)`, 80, y, { align: 'right' });
    doc.text(formatUsd(line.unitCost), 105, y, { align: 'right' });
    doc.text(discTag, 128, y, { align: 'right' });
    doc.text(formatUsd(selling), 150, y, { align: 'right' });
    doc.text(`${grossProfitPct.toFixed(1)}%`, 168, y, { align: 'right' });
    doc.text(formatUsd(lineNet), 194, y, { align: 'right' });
    y += 6;
  });

  const subtotal = po.subtotalUsd !== undefined ? round2(po.subtotalUsd) : linesSubtotal;
  const orderDiscUsd = round2(Number(po.discountUsd) || 0);
  const vatUsd = round2(Number(po.vatUsd) || 0);
  const finalCost =
    po.totalCostUsd !== undefined ? round2(po.totalCostUsd) : round2(Math.max(0, subtotal - orderDiscUsd + vatUsd));
  const totalGp = computeGrossProfitStats(finalCost, totalSell).grossProfitPct;

  y += 2;
  doc.setDrawColor(160, 160, 160);
  doc.line(14, y, 196, y);
  y += 6;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(55, 65, 81);
  doc.text(`Subtotal: ${formatUsd(subtotal)}`, 14, y);
  if (orderDiscUsd > 0) {
    const orderDiscTag = formatDiscountTag(po.discountType, po.discountValue, orderDiscUsd);
    doc.text(`Order Discount (${orderDiscTag}): -${formatUsd(orderDiscUsd)}`, 72, y);
  }
  if (vatUsd > 0) {
    doc.text(`VAT: ${formatUsd(vatUsd)}`, 194, y, { align: 'right' });
  }
  y += 5.5;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text(`Order Total (Cost): ${formatUsd(finalCost)}`, 14, y);
  doc.text(`Est. Selling Total: ${formatUsd(totalSell)}`, 100, y);
  doc.text(`Gross Profit %: ${totalGp.toFixed(1)}%`, 194, y, { align: 'right' });

  if (po.notes) {
    y += 7;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(80, 80, 80);
    doc.text(`Notes: ${po.notes}`, 14, y);
  }

  return deliverJsPdf(
    doc,
    `${po.poNumber}_${po.createdAt.slice(0, 10)}.pdf`,
    `${shopProfile.shopName || 'Muso Pos'} — Purchase Order ${po.poNumber} (${po.supplierName}): ${formatUsd(finalCost)}`
  );
}

export function downloadGrnPdf(
  grn: GrnRecord,
  shopProfile: ShopProfile,
  products: Product[]
): ExportResult {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const invRef =
    [
      grn.invoiceNumber ? `Inv: ${grn.invoiceNumber}` : '',
      grn.paymentReference ? `Ref: ${grn.paymentReference}` : '',
    ]
      .filter(Boolean)
      .join('  |  ') || 'N/A';

  let y = drawHeader(doc, shopProfile, `Goods Received Voucher: ${grn.grnNumber}`, [
    `Supplier: ${grn.supplierName}    |    Payment: ${grn.paymentType} (Paid: ${formatUsd(grn.paidUsd)})`,
    `Invoice / Reference: ${invRef}`,
    `Date: ${new Date(grn.createdAt).toLocaleString()}    |    Received By: ${grn.receivedBy}`,
  ]);

  doc.setFillColor(236, 253, 245);
  doc.rect(14, y, 182, 7, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(6, 95, 70);
  doc.text('Product', 16, y + 4.8);
  doc.text('Qty', 82, y + 4.8, { align: 'right' });
  doc.text('Cost/u', 105, y + 4.8, { align: 'right' });
  doc.text('Markup%', 125, y + 4.8, { align: 'right' });
  doc.text('New Sell', 149, y + 4.8, { align: 'right' });
  doc.text('GP %', 169, y + 4.8, { align: 'right' });
  doc.text('Line Total', 194, y + 4.8, { align: 'right' });
  y += 9;

  let totalCost = 0;
  let totalSell = 0;

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(20, 20, 20);
  grn.items.forEach((line) => {
    if (y > 270) {
      doc.addPage();
      y = 16;
    }
    const selling =
      line.sellingPrice ?? products.find((p) => p.id === line.productId)?.sellingPrice ?? 0;
    const markupPct =
      line.markupPct !== undefined ? line.markupPct : computeMarkupPct(line.unitCost, selling);
    const { grossProfitPct } = computeGrossProfitStats(line.unitCost, selling);
    totalCost = round2(totalCost + line.lineTotalUsd);
    totalSell = round2(totalSell + line.qtyUnits * selling);

    doc.setFontSize(8);
    doc.text(String(line.productName).slice(0, 32), 16, y);
    doc.text(`${line.qtyPacks}p (${line.qtyUnits}u)`, 82, y, { align: 'right' });
    doc.text(formatUsd(line.unitCost), 105, y, { align: 'right' });
    doc.text(`${markupPct.toFixed(1)}%`, 125, y, { align: 'right' });
    doc.text(formatUsd(selling), 149, y, { align: 'right' });
    doc.text(`${grossProfitPct.toFixed(1)}%`, 169, y, { align: 'right' });
    doc.text(formatUsd(line.lineTotalUsd), 194, y, { align: 'right' });
    y += 6;
  });

  const totalGp = computeGrossProfitStats(totalCost, totalSell).grossProfitPct;

  y += 2;
  doc.setDrawColor(160, 160, 160);
  doc.line(14, y, 196, y);
  y += 6;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text(`GRV Total (Cost): ${formatUsd(totalCost)}`, 14, y);
  doc.text(`Credit Owed: ${formatUsd(grn.creditBalanceUsd)}`, 100, y);
  doc.text(`Gross Profit %: ${totalGp.toFixed(1)}%`, 194, y, { align: 'right' });

  return deliverJsPdf(
    doc,
    `${grn.grnNumber}_${grn.createdAt.slice(0, 10)}.pdf`,
    `${shopProfile.shopName || 'Muso Pos'} — GRV ${grn.grnNumber} (${grn.supplierName}): ${formatUsd(totalCost)}`
  );
}

export function downloadBalancesIndividualPdf(
  report: IndividualBalanceReport,
  shopProfile: ShopProfile
): ExportResult {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const kindLabel = report.entityType === 'CUSTOMER' ? 'Customer' : 'Supplier';

  let y = drawHeader(
    doc,
    shopProfile,
    `${kindLabel} Balance Statement: ${report.entityName}`,
    [
      `Period: ${report.dateFrom || 'Start'} to ${report.dateTo || 'Today'}    |    Phone: ${report.entityPhone || 'N/A'}`,
      `Opening Balance: ${formatUsd(report.openingBalance)}    |    Closing Balance: ${formatUsd(report.closingBalance)}`,
    ]
  );

  doc.setFillColor(236, 253, 245);
  doc.rect(14, y, 182, 7, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(6, 95, 70);
  doc.text('Date', 16, y + 4.8);
  doc.text('Type / Details', 40, y + 4.8);
  doc.text('Ref #', 105, y + 4.8);
  doc.text(report.entityType === 'CUSTOMER' ? 'Invoice (+)' : 'GRV (+)', 142, y + 4.8, {
    align: 'right',
  });
  doc.text('Paid / Credit (-)', 169, y + 4.8, { align: 'right' });
  doc.text('Balance', 194, y + 4.8, { align: 'right' });
  y += 9;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(55, 65, 81);
  doc.text(
    `Opening Balance (${report.dateFrom || 'Start'})`,
    40,
    y
  );
  doc.text(formatUsd(report.openingBalance), 194, y, { align: 'right' });
  y += 6;

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(20, 20, 20);
  report.lines.forEach((line) => {
    if (y > 268) {
      doc.addPage();
      y = 16;
    }
    doc.setFontSize(8);
    doc.setTextColor(20, 20, 20);
    doc.text(new Date(line.date).toLocaleDateString(), 16, y);
    doc.text(`${line.type}${line.description ? ` - ${line.description}` : ''}`.slice(0, 34), 40, y);
    doc.text(String(line.reference || '-').slice(0, 14), 105, y);
    doc.text(line.inAmount > 0 ? formatUsd(line.inAmount) : '-', 142, y, { align: 'right' });
    doc.text(line.outAmount > 0 ? formatUsd(line.outAmount) : '-', 169, y, { align: 'right' });
    doc.text(formatUsd(line.runningBalance), 194, y, { align: 'right' });
    y += 5;

    if (line.note && line.note.trim()) {
      const noteLines = doc.splitTextToSize(`Note: ${line.note.trim()}`, 145) as string[];
      doc.setFontSize(7.5);
      doc.setTextColor(120, 53, 15);
      noteLines.forEach((nl) => {
        if (y > 274) {
          doc.addPage();
          y = 16;
        }
        doc.text(nl, 40, y);
        y += 4;
      });
      doc.setTextColor(20, 20, 20);
    }
    y += 1;
  });

  y += 2;
  doc.setDrawColor(160, 160, 160);
  doc.line(14, y, 196, y);
  y += 6;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(
    `${report.entityType === 'CUSTOMER' ? 'Total Invoiced' : 'Total GRVs'}: ${formatUsd(report.totalIn)}`,
    14,
    y
  );
  doc.text(`Paid / Credits: ${formatUsd(report.totalOut)}`, 85, y);
  doc.text(`Closing Balance: ${formatUsd(report.closingBalance)}`, 194, y, { align: 'right' });

  const safeName = sanitizeFilename(report.entityName, kindLabel);
  return deliverJsPdf(
    doc,
    `${kindLabel}_Statement_${safeName}_${report.dateFrom || 'start'}_to_${report.dateTo || 'today'}.pdf`,
    `${shopProfile.shopName || 'Muso Pos'} — ${kindLabel} Statement (${report.entityName}): Closing ${formatUsd(report.closingBalance)}`
  );
}

export function buildStatementWhatsAppText(
  report: IndividualBalanceReport,
  shopProfile: ShopProfile
): string {
  const kindLabel = report.entityType === 'CUSTOMER' ? 'Customer' : 'Supplier';
  const shopName = shopProfile.shopName || 'Muso Pos';
  const header = [
    `*${shopName}* — ${kindLabel} Statement`,
    `${kindLabel}: *${report.entityName}*`,
    `Period: ${report.dateFrom || 'Start'} to ${report.dateTo || 'Today'}`,
    `Opening Balance: ${formatUsd(report.openingBalance)}`,
  ];

  const recentLines = report.lines.slice(-15).map((line) => {
    const dt = new Date(line.date).toLocaleDateString();
    const amt =
      line.inAmount > 0
        ? `+${formatUsd(line.inAmount)}`
        : line.outAmount > 0
        ? `-${formatUsd(line.outAmount)}`
        : formatUsd(0);
    const noteSuffix = line.note && line.note.trim() ? ` [Note: ${line.note.trim()}]` : '';
    return `• ${dt} | ${line.type}${line.reference ? ` (${line.reference})` : ''}: ${amt} -> Bal ${formatUsd(line.runningBalance)}${noteSuffix}`;
  });

  if (report.lines.length > 15) {
    recentLines.unshift(`(...${report.lines.length - 15} earlier entries omitted)`);
  }
  if (report.lines.length === 0) {
    recentLines.push('• No transactions in this period.');
  }

  const footer = [
    `${report.entityType === 'CUSTOMER' ? 'Total Invoices / Sales' : 'Total GRVs / Purchases'}: ${formatUsd(report.totalIn)}`,
    `${report.entityType === 'CUSTOMER' ? 'Payments Received / Credits' : 'Payments Made / Credits'}: ${formatUsd(report.totalOut)}`,
    `*Closing Balance: ${formatUsd(report.closingBalance)}*`,
  ];

  return [...header, '', ...recentLines, '', ...footer].join('\n');
}

export function downloadBalancesSummarisedPdf(
  report: SummarisedBalanceReport,
  shopProfile: ShopProfile
): ExportResult {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const kindLabel = report.entityType === 'CUSTOMER' ? 'Customer' : 'Supplier';

  let y = drawHeader(
    doc,
    shopProfile,
    `${kindLabel} Balances Summary`,
    [
      `Period: ${report.dateFrom || 'Start'} to ${report.dateTo || 'Today'}    |    Accounts: ${report.rows.length}`,
    ]
  );

  doc.setFillColor(236, 253, 245);
  doc.rect(14, y, 182, 7, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(6, 95, 70);
  doc.text(kindLabel, 16, y + 4.8);
  doc.text('Opening', 105, y + 4.8, { align: 'right' });
  doc.text('Total In', 135, y + 4.8, { align: 'right' });
  doc.text('Total Out', 165, y + 4.8, { align: 'right' });
  doc.text('Closing', 194, y + 4.8, { align: 'right' });
  y += 9;

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(20, 20, 20);
  report.rows.forEach((row) => {
    if (y > 270) {
      doc.addPage();
      y = 16;
    }
    doc.setFontSize(8.5);
    doc.text(`${row.entityName}${row.phone ? ` (${row.phone})` : ''}`.slice(0, 40), 16, y);
    doc.text(formatUsd(row.openingBalance), 105, y, { align: 'right' });
    doc.text(formatUsd(row.totalIn), 135, y, { align: 'right' });
    doc.text(formatUsd(row.totalOut), 165, y, { align: 'right' });
    doc.text(formatUsd(row.closingBalance), 194, y, { align: 'right' });
    y += 6;
  });

  y += 2;
  doc.setDrawColor(160, 160, 160);
  doc.line(14, y, 196, y);
  y += 6;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text('TOTAL', 16, y);
  doc.text(formatUsd(report.totals.openingBalance), 105, y, { align: 'right' });
  doc.text(formatUsd(report.totals.totalIn), 135, y, { align: 'right' });
  doc.text(formatUsd(report.totals.totalOut), 165, y, { align: 'right' });
  doc.text(formatUsd(report.totals.closingBalance), 194, y, { align: 'right' });

  return deliverJsPdf(
    doc,
    `${kindLabel}_Balances_Summary_${report.dateFrom || 'start'}_to_${report.dateTo || 'today'}.pdf`,
    `${shopProfile.shopName || 'Muso Pos'} — ${kindLabel} Balances (${report.rows.length} accounts): Closing ${formatUsd(report.totals.closingBalance)}`
  );
}

export function downloadQuotationPdf(
  quotation: Quotation,
  shopProfile: ShopProfile
): ExportResult {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  let y = drawHeader(doc, shopProfile, `Customer Quotation: ${quotation.quotationNumber}`, [
    `Customer: ${quotation.customerName}${quotation.customerPhone ? ` (${quotation.customerPhone})` : ''}    |    Status: ${quotation.status}`,
    `Date: ${quotation.date}    |    Valid Until: ${quotation.validUntil}    |    Ref #: ${quotation.referenceNumber || '-'}`,
  ]);

  doc.setFillColor(236, 253, 245);
  doc.rect(14, y, 182, 7, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(6, 95, 70);
  doc.text('Product', 16, y + 4.8);
  doc.text('Qty / Unit', 100, y + 4.8, { align: 'right' });
  doc.text('Price', 124, y + 4.8, { align: 'right' });
  doc.text('Discount', 148, y + 4.8, { align: 'right' });
  doc.text('GP %', 169, y + 4.8, { align: 'right' });
  doc.text('Line Total', 194, y + 4.8, { align: 'right' });
  y += 9;

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(20, 20, 20);
  quotation.items.forEach((line) => {
    if (y > 270) {
      doc.addPage();
      y = 16;
    }
    doc.setFontSize(8.5);
    doc.text(String(line.productName).slice(0, 36), 16, y);
    doc.text(`${line.qty} ${line.unitName}`, 100, y, { align: 'right' });
    doc.text(formatUsd(line.unitPrice), 124, y, { align: 'right' });
    doc.text(line.discountUsd > 0 ? `-${formatUsd(line.discountUsd)}` : '-', 148, y, {
      align: 'right',
    });
    doc.text(`${line.grossProfitPct.toFixed(1)}%`, 169, y, { align: 'right' });
    doc.text(formatUsd(line.lineTotal), 194, y, { align: 'right' });
    y += 6;
  });

  y += 2;
  doc.setDrawColor(160, 160, 160);
  doc.line(14, y, 196, y);
  y += 6;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text(`Subtotal: ${formatUsd(quotation.subtotalUsd)}`, 14, y);
  doc.text(`Discount: ${formatUsd(quotation.discountTotalUsd)}`, 85, y);
  doc.text(`TOTAL QUOTE: ${formatUsd(quotation.totalUsd)}`, 194, y, { align: 'right' });

  if (quotation.notes) {
    y += 7;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(80, 80, 80);
    doc.text(`Notes: ${quotation.notes}`, 14, y);
  }

  return deliverJsPdf(
    doc,
    `${quotation.quotationNumber}_${quotation.date}.pdf`,
    `${shopProfile.shopName || 'Muso Pos'} — Quotation ${quotation.quotationNumber} for ${quotation.customerName}: ${formatUsd(quotation.totalUsd)}`
  );
}

export interface ExpenseExportFilterMeta {
  query?: string;
  category?: string;
  dateFrom?: string;
  dateTo?: string;
  paymentMethod?: string;
}

export function downloadExpensesPdf(
  expenses: ExpenseRecord[],
  filtersMeta: ExpenseExportFilterMeta,
  shopProfile: ShopProfile
): ExportResult {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const activeExpenses = expenses.filter(isExpenseActiveInReports);
  const totalAmount = round2(activeExpenses.reduce((s, e) => s + (Number(e.amountUsd) || 0), 0));
  const filterSummary = [
    `Period: ${filtersMeta.dateFrom || 'Start'} to ${filtersMeta.dateTo || 'Today'}`,
    `Category: ${filtersMeta.category && filtersMeta.category !== 'ALL' ? filtersMeta.category : 'All'}`,
    `Method: ${filtersMeta.paymentMethod && filtersMeta.paymentMethod !== 'ALL' ? filtersMeta.paymentMethod : 'All'}`,
    filtersMeta.query ? `Search: "${filtersMeta.query}"` : '',
  ]
    .filter(Boolean)
    .join('  |  ');

  let y = drawHeader(doc, shopProfile, 'Expenses Report', [
    filterSummary,
    `Listed: ${expenses.length} (${activeExpenses.length} approved)    |    Approved Total: ${formatUsd(totalAmount)}`,
  ]);

  doc.setFillColor(236, 253, 245);
  doc.rect(14, y, 182, 7, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(6, 95, 70);
  doc.text('Code', 16, y + 4.8);
  doc.text('Name', 38, y + 4.8);
  doc.text('Date', 86, y + 4.8);
  doc.text('Category', 110, y + 4.8);
  doc.text('Method', 145, y + 4.8);
  doc.text('Status', 168, y + 4.8);
  doc.text('Amount', 194, y + 4.8, { align: 'right' });
  y += 9;

  const byCategory = new Map<string, number>();

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(20, 20, 20);
  expenses.forEach((exp) => {
    if (y > 266) {
      doc.addPage();
      y = 16;
    }
    const code = getEffectiveExpenseCode(exp);
    const name = getEffectiveExpenseName(exp);
    const dateKey = getExpenseDateKey(exp);
    const category = exp.category || 'Operations';
    const methodLabel =
      exp.isPaid === false ? 'Unpaid' : normalizeExpenseMethodLabel(exp.paymentMethod);
    const statusLabel = exp.approvalStatus || 'APPROVED';
    const amt = round2(Number(exp.amountUsd) || 0);
    if (isExpenseActiveInReports(exp)) {
      byCategory.set(category, round2((byCategory.get(category) || 0) + amt));
    }

    doc.setFontSize(8);
    doc.setTextColor(20, 20, 20);
    doc.text(code.slice(0, 11), 16, y);
    doc.text(name.slice(0, 25), 38, y);
    doc.text(dateKey, 86, y);
    doc.text(category.slice(0, 18), 110, y);
    doc.text(methodLabel.slice(0, 12), 145, y);
    doc.text(statusLabel.slice(0, 9), 168, y);
    doc.text(formatUsd(amt), 194, y, { align: 'right' });
    y += 4.5;

    const auditParts = [`Req: ${exp.recordedBy || '-'}`];
    if (exp.approvedBy) auditParts.push(`Appr: ${exp.approvedBy}`);
    if (exp.rejectedBy) auditParts.push(`Rej: ${exp.rejectedBy}${exp.rejectionReason ? ` (${exp.rejectionReason})` : ''}`);
    if (exp.voidedBy) auditParts.push(`Void: ${exp.voidedBy}${exp.voidReason ? ` (${exp.voidReason})` : ''}`);
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(auditParts.join(' · ').slice(0, 95), 38, y);
    doc.setTextColor(20, 20, 20);
    y += 4.5;
  });

  y += 2;
  doc.setDrawColor(160, 160, 160);
  doc.line(14, y, 196, y);
  y += 6;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(`Approved Count: ${activeExpenses.length} of ${expenses.length}`, 14, y);
  doc.text(`TOTAL APPROVED: ${formatUsd(totalAmount)}`, 194, y, { align: 'right' });
  y += 7;

  if (byCategory.size > 0) {
    if (y > 250) {
      doc.addPage();
      y = 16;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(6, 95, 70);
    doc.text('Approved Totals by Category', 14, y);
    y += 5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(30, 41, 59);
    Array.from(byCategory.entries())
      .sort((a, b) => b[1] - a[1])
      .forEach(([cat, total]) => {
        if (y > 274) {
          doc.addPage();
          y = 16;
        }
        doc.text(cat, 16, y);
        doc.text(formatUsd(total), 110, y, { align: 'right' });
        y += 5;
      });
  }

  return deliverJsPdf(
    doc,
    `Expenses_${filtersMeta.dateFrom || 'start'}_to_${filtersMeta.dateTo || 'today'}.pdf`,
    `${shopProfile.shopName || 'Muso Pos'} — Expenses Report (${activeExpenses.length} approved): ${formatUsd(totalAmount)}`
  );
}

export function downloadPnlPdf(
  pnl: PnlReportData,
  shopProfile: ShopProfile
): ExportResult {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  let y = drawHeader(doc, shopProfile, 'Profit & Loss Statement (Income Statement)', [
    `Period: ${pnl.dateFrom || 'Start'} to ${pnl.dateTo || 'Today'}    |    Department: ${pnl.department || 'ALL'}`,
    `Generated: ${new Date().toLocaleString()}`,
  ]);

  const drawRow = (label: string, valueText: string, bold = false, shaded = false, negative = false) => {
    if (y > 272) {
      doc.addPage();
      y = 16;
    }
    if (shaded) {
      doc.setFillColor(236, 253, 245);
      doc.rect(14, y - 4.2, 182, 6.5, 'F');
    }
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(bold ? 9.5 : 8.5);
    if (negative) {
      doc.setTextColor(185, 28, 28);
    } else if (shaded) {
      doc.setTextColor(6, 95, 70);
    } else {
      doc.setTextColor(15, 23, 42);
    }
    doc.text(label, 16, y);
    doc.text(valueText, 194, y, { align: 'right' });
    y += 6.2;
  };

  drawRow('Sales (at Selling Price)', formatUsd(pnl.salesRevenue), true, false);
  drawRow('Less: Cost of Goods Sold (at Cost Price)', `(${formatUsd(pnl.cogs)})`, false, false, true);
  if (Math.abs(pnl.varianceAdjustmentUsd) >= 0.01) {
    drawRow(
      'Production & Stocktake Variances',
      formatUsd(pnl.varianceAdjustmentUsd),
      false,
      false,
      pnl.varianceAdjustmentUsd < 0
    );
  }
  drawRow(
    `= Gross Profit  (GP%: ${pnl.grossProfitPct.toFixed(1)}%)`,
    formatUsd(pnl.grossProfit),
    true,
    true,
    pnl.grossProfit < 0
  );

  y += 2;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(55, 65, 81);
  doc.text('Less: Expenses (by Expense Code + Name)', 16, y);
  y += 5.5;

  if (pnl.expenseGroups.length === 0) {
    drawRow('No approved expenses in selected period / department', formatUsd(0), false, false);
  } else {
    pnl.expenseGroups.forEach((grp) => {
      drawRow(
        `${grp.expenseCode} — ${grp.expenseName} (${grp.category}, ${grp.count}x)`,
        formatUsd(grp.totalUsd),
        false,
        false
      );
    });
  }

  drawRow('Total Expenses', `(${formatUsd(pnl.totalExpenses)})`, true, false, true);
  y += 1.5;
  drawRow(
    `= Net Profit Before Tax  (Net%: ${pnl.netProfitPct.toFixed(1)}%)`,
    formatUsd(pnl.netProfitBeforeTax),
    true,
    true,
    pnl.netProfitBeforeTax < 0
  );

  return deliverJsPdf(
    doc,
    `Profit_And_Loss_${pnl.dateFrom || 'start'}_to_${pnl.dateTo || 'today'}.pdf`,
    `${shopProfile.shopName || 'Muso Pos'} — P&L (${pnl.dateFrom || 'Start'} to ${pnl.dateTo || 'Today'}): Sales ${formatUsd(pnl.salesRevenue)}, Net Profit ${formatUsd(pnl.netProfitBeforeTax)}`
  );
}

function appendBalanceAuditPages(
  doc: jsPDF,
  shopProfile: ShopProfile,
  records: BalanceAdjustmentRecord[],
  startOnNewPage: boolean,
  filterSummary?: string
) {
  let y = startOnNewPage
    ? (() => {
        doc.addPage();
        return drawHeader(doc, shopProfile, 'Balance Sheet Adjustment Audit Trail', [
          filterSummary || `Total Audit Records: ${records.length}`,
          `Generated: ${new Date().toLocaleString()}`,
        ]);
      })()
    : drawHeader(doc, shopProfile, 'Balance Sheet Adjustment Audit Trail', [
        filterSummary || `Total Audit Records: ${records.length}`,
        `Generated: ${new Date().toLocaleString()}`,
      ]);

  if (records.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(100, 100, 100);
    doc.text('No balance sheet lock, unlock, or adjustment records recorded yet.', 14, y + 4);
    return;
  }

  records.forEach((rec) => {
    if (y > 252) {
      doc.addPage();
      y = 16;
    }
    doc.setDrawColor(215, 220, 226);
    doc.setFillColor(248, 250, 252);
    doc.roundedRect(14, y - 3.5, 182, 23, 1.5, 1.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.8);
    doc.setTextColor(15, 23, 42);
    const statusText = rec.isReversed ? `${rec.approvalStatus} · REVERSED` : rec.approvalStatus;
    doc.text(
      `${rec.adjustmentNumber}  |  ${rec.reasonCategory}  (${statusText})`,
      17,
      y + 0.5
    );
    doc.setTextColor(4, 120, 87);
    doc.text(formatUsd(rec.amountUsd || 0), 193, y + 0.5, { align: 'right' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(71, 85, 105);
    const metaLine = `${rec.effectiveDate} (${new Date(rec.createdAt).toLocaleString()}) · Done by: ${rec.doneByName} (${rec.doneByRole})${rec.approvedByName ? ` · Approved by: ${rec.approvedByName}` : ''}`;
    doc.text(metaLine.slice(0, 118), 17, y + 5.5);

    const legsLine =
      rec.legs && rec.legs.length > 0
        ? rec.legs
            .map(
              (l) =>
                `${formatBalanceAccountLabel(l.account)} ${l.direction === 'INCREASE' ? '+' : '-'}${formatUsd(l.amountUsd)} (${formatUsd(l.balanceBeforeUsd)} -> ${formatUsd(l.balanceAfterUsd)})`
            )
            .join(' | ')
        : `${formatBalanceAccountLabel(rec.account)} (${rec.direction})`;
    doc.setTextColor(15, 23, 42);
    doc.text(legsLine.slice(0, 118), 17, y + 10.5);

    const noteLine = `Note: ${rec.note}${rec.referenceNo ? ` · Ref: ${rec.referenceNo}` : ''}${rec.reversedByAdjNumber ? ` · Reversed by ${rec.reversedByAdjNumber}` : ''}${rec.reversalOfAdjNumber ? ` · Reversal of ${rec.reversalOfAdjNumber}` : ''}`;
    doc.setTextColor(51, 65, 85);
    doc.text(noteLine.slice(0, 118), 17, y + 15.5);

    y += 26;
  });
}

export function downloadBalanceSheetPdf(
  bs: BalanceSheetData,
  shopProfile: ShopProfile,
  balanceAdjustments: BalanceAdjustmentRecord[] = []
): ExportResult {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  let y = drawHeader(doc, shopProfile, 'Balance Sheet (Statement of Financial Position)', [
    `As At Date: ${bs.asAtDate}    |    Status: ${bs.isBalanced ? 'BALANCED' : `NOT BALANCED (Diff: ${formatUsd(bs.difference)})`}`,
    `Generated: ${new Date().toLocaleString()}`,
  ]);

  const sectionHeader = (title: string) => {
    if (y > 266) {
      doc.addPage();
      y = 16;
    }
    doc.setFillColor(236, 253, 245);
    doc.rect(14, y - 4.2, 182, 6.8, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(6, 95, 70);
    doc.text(title, 16, y);
    y += 6.8;
  };

  const lineRow = (label: string, amount: number, bold = false, subDetail?: string) => {
    if (y > 270) {
      doc.addPage();
      y = 16;
    }
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(bold ? 9.5 : 8.5);
    doc.setTextColor(15, 23, 42);
    doc.text(label, 18, y);
    doc.text(formatUsd(amount), 194, y, { align: 'right' });
    y += subDetail ? 4.4 : 5.8;
    if (subDetail) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.4);
      doc.setTextColor(100, 116, 139);
      doc.text(subDetail, 20, y);
      y += 4.6;
    }
  };

  sectionHeader('ASSETS');
  lineRow(
    'Cash on Hand',
    bs.cashOnHand,
    false,
    `Open ${formatUsd(bs.cashBreakdown.opening)}  |  +In ${formatUsd(bs.cashBreakdown.increases)}  |  -Out ${formatUsd(bs.cashBreakdown.decreases)}`
  );
  lineRow(
    'Bank',
    bs.bankBalance,
    false,
    `Open ${formatUsd(bs.bankBreakdown.opening)}  |  +In ${formatUsd(bs.bankBreakdown.increases)}  |  -Out ${formatUsd(bs.bankBreakdown.decreases)}`
  );
  lineRow(
    'Mobile Money',
    bs.mobileMoneyBalance,
    false,
    `Open ${formatUsd(bs.mobileBreakdown.opening)}  |  +In ${formatUsd(bs.mobileBreakdown.increases)}  |  -Out ${formatUsd(bs.mobileBreakdown.decreases)}`
  );
  lineRow('Stock at Cost (Closing Stock)', bs.stockAtCost);
  lineRow('Customer Balances (What Customers Owe You)', bs.customerBalances);
  lineRow('Total Assets', bs.totalAssets, true);
  y += 3;

  sectionHeader('LIABILITIES');
  lineRow('Supplier Balances (What You Owe Suppliers)', bs.supplierBalances);
  lineRow('Unpaid Expenses / Accruals', bs.unpaidExpensesAccruals);
  lineRow('Loans Payable', bs.loansPayable);
  lineRow('Total Liabilities', bs.totalLiabilities, true);
  y += 3;

  sectionHeader('EQUITY');
  lineRow('Opening Capital', bs.openingCapital);
  lineRow('Add: Capital Injections', bs.capitalInjections);
  lineRow('Less: Drawings', -bs.drawings);
  lineRow('Add: Net Profit (from P&L)', bs.netProfitForPeriod);
  lineRow('Closing Capital (Total Equity)', bs.closingCapital, true);
  y += 4;

  doc.setDrawColor(160, 160, 160);
  doc.line(14, y, 196, y);
  y += 6;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(bs.isBalanced ? 4 : 185, bs.isBalanced ? 120 : 28, bs.isBalanced ? 87 : 28);
  doc.text(`Total Liabilities + Equity: ${formatUsd(bs.totalLiabilitiesAndEquity)}`, 14, y);
  doc.text(
    bs.isBalanced ? 'BALANCED' : `NOT BALANCED (${formatUsd(bs.difference)})`,
    194,
    y,
    { align: 'right' }
  );

  appendBalanceAuditPages(
    doc,
    shopProfile,
    balanceAdjustments,
    true,
    `Balance Sheet As At ${bs.asAtDate}  |  Audit Entries: ${balanceAdjustments.length}`
  );

  return deliverJsPdf(
    doc,
    `Balance_Sheet_As_At_${bs.asAtDate}.pdf`,
    `${shopProfile.shopName || 'Muso Pos'} — Balance Sheet as at ${bs.asAtDate}: Assets ${formatUsd(bs.totalAssets)}, Equity ${formatUsd(bs.totalEquity)}`
  );
}

export function downloadBalanceAuditPdf(
  records: BalanceAdjustmentRecord[],
  shopProfile: ShopProfile,
  filterSummary?: string
): ExportResult {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  appendBalanceAuditPages(doc, shopProfile, records, false, filterSummary);
  return deliverJsPdf(
    doc,
    `Balance_Audit_Trail_${new Date().toISOString().slice(0, 10)}.pdf`,
    `${shopProfile.shopName || 'Muso Pos'} — Balance Sheet Audit Trail (${records.length} records)`
  );
}

export function downloadCashFlowPdf(
  cf: CashFlowStatementData,
  shopProfile: ShopProfile
): ExportResult {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  let y = drawHeader(doc, shopProfile, 'Cash Flow Statement', [
    `Period: ${cf.dateFrom || 'Start'} to ${cf.dateTo || 'Today'}    |    Department: ${cf.department || 'ALL'}`,
    `Generated: ${new Date().toLocaleString()}`,
  ]);

  const drawRow = (label: string, val: string, bold = false, highlight = false, neg = false) => {
    if (y > 272) {
      doc.addPage();
      y = 16;
    }
    if (highlight) {
      doc.setFillColor(236, 253, 245);
      doc.rect(14, y - 4.2, 182, 6.5, 'F');
    }
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(bold ? 9.5 : 8.5);
    doc.setTextColor(neg ? 185 : highlight ? 6 : 15, neg ? 28 : highlight ? 95 : 23, neg ? 28 : highlight ? 70 : 42);
    doc.text(label, 16, y);
    doc.text(val, 194, y, { align: 'right' });
    y += 6.2;
  };

  drawRow('Opening Cash (from SOD)', formatUsd(cf.openingCashUsd), true, true);
  y += 2;
  drawRow('Cash Sales', formatUsd(cf.cashSalesUsd));
  drawRow('EcoCash Sales', formatUsd(cf.ecoCashSalesUsd));
  drawRow('Bank / Card Sales', formatUsd(cf.bankSalesUsd));
  drawRow('Customer Debt Paid', formatUsd(cf.customerDebtPaidUsd));
  drawRow('Total Cash IN', formatUsd(cf.totalCashInUsd), true, false);
  y += 2;
  drawRow('Supplier Payments (GRV & Debt Paid)', `(${formatUsd(cf.supplierPaymentsUsd)})`, false, false, true);
  drawRow('Expenses Paid', `(${formatUsd(cf.expensesPaidUsd)})`, false, false, true);
  drawRow('Production Wastage / Variance', `(${formatUsd(cf.productionWastageUsd)})`, false, false, true);
  drawRow('Total Cash OUT', `(${formatUsd(cf.totalCashOutUsd)})`, true, false, true);
  y += 2;
  drawRow('Closing Cash (Should Be)', formatUsd(cf.closingCashShouldBeUsd), true, true);
  drawRow(
    cf.hasClosedEod ? 'Cash Counted (from EOD)' : 'Cash Counted (EOD Pending)',
    formatUsd(cf.cashCountedUsd),
    true
  );
  drawRow(
    `Difference (${cf.differenceUsd >= 0 ? 'Over' : 'Short'})`,
    `${cf.differenceUsd >= 0 ? '+' : ''}${formatUsd(cf.differenceUsd)}`,
    true,
    false,
    cf.differenceUsd < 0
  );

  return deliverJsPdf(
    doc,
    `Cash_Flow_${cf.dateFrom || 'start'}_to_${cf.dateTo || 'today'}.pdf`,
    `${shopProfile.shopName || 'Muso Pos'} — Cash Flow (${cf.dateFrom || 'Start'} to ${cf.dateTo || 'Today'}): Closing Should Be ${formatUsd(cf.closingCashShouldBeUsd)}, Diff ${formatUsd(cf.differenceUsd)}`
  );
}

export function downloadCashierSodEodPdf({
  shifts,
  sales,
  dateFrom,
  dateTo,
  shopProfile,
}: {
  shifts: ShiftSession[];
  sales: Sale[];
  dateFrom: string;
  dateTo: string;
  shopProfile: ShopProfile;
}): ExportResult {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  let y = drawHeader(doc, shopProfile, 'Cashier / SOD-EOD Report', [
    `Period: ${dateFrom || 'Start'} to ${dateTo || 'Today'}    |    Shifts: ${shifts.length}`,
  ]);

  doc.setFillColor(236, 253, 245);
  doc.rect(14, y, 182, 7, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(6, 95, 70);
  doc.text('Date', 16, y + 4.8);
  doc.text('Cashier', 38, y + 4.8);
  doc.text('Open Cash', 86, y + 4.8, { align: 'right' });
  doc.text('Sales', 110, y + 4.8, { align: 'right' });
  doc.text('Should Be', 136, y + 4.8, { align: 'right' });
  doc.text('Counted', 160, y + 4.8, { align: 'right' });
  doc.text('Diff', 180, y + 4.8, { align: 'right' });
  doc.text('Status', 194, y + 4.8, { align: 'right' });
  y += 9;

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(20, 20, 20);
  shifts.forEach((sh) => {
    if (y > 270) {
      doc.addPage();
      y = 16;
    }
    const shiftSales = sales
      .filter((s) => s.shiftId === sh.id)
      .reduce((sum, s) => sum + (Number(s.totalUsd) || 0), 0);
    const expected = Number(sh.expectedClosingCashUsd ?? sh.expectedCashUsd) || 0;
    const diff = sh.status === 'CLOSED' ? round2((Number(sh.closingCountedUsd) || 0) - expected) : 0;

    doc.setFontSize(7.5);
    doc.text(sh.businessDate || sh.openedAt.slice(0, 10), 16, y);
    doc.text((sh.cashierName || '-').slice(0, 18), 38, y);
    doc.text(formatUsd(sh.openingFloatUsd), 86, y, { align: 'right' });
    doc.text(formatUsd(shiftSales || sh.salesTotalUsd), 110, y, { align: 'right' });
    doc.text(formatUsd(expected), 136, y, { align: 'right' });
    doc.text(sh.status === 'CLOSED' ? formatUsd(sh.closingCountedUsd) : '-', 160, y, { align: 'right' });
    doc.text(sh.status === 'CLOSED' ? formatUsd(diff) : '-', 180, y, { align: 'right' });
    doc.text(sh.status, 194, y, { align: 'right' });
    y += 5.5;
  });

  return deliverJsPdf(
    doc,
    `Cashier_SOD_EOD_${dateFrom || 'start'}_to_${dateTo || 'today'}.pdf`,
    `${shopProfile.shopName || 'Muso Pos'} — Cashier SOD/EOD Report (${shifts.length} shifts)`
  );
}

export function downloadProductionReportPdf({
  batches,
  variances,
  dateFrom,
  dateTo,
  department,
  shopProfile,
}: {
  batches: ProductionBatch[];
  variances: ProductionVarianceRecord[];
  dateFrom: string;
  dateTo: string;
  department: string;
  shopProfile: ShopProfile;
}): ExportResult {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const totalCost = round2(batches.reduce((s, b) => s + b.totalActualCostUsd, 0));
  const totalVar = round2(variances.reduce((s, v) => s + v.costVarianceUsd, 0));

  let y = drawHeader(doc, shopProfile, 'Production & Variance Report', [
    `Period: ${dateFrom || 'Start'} to ${dateTo || 'Today'}    |    Department: ${department || 'ALL'}`,
    `Batches: ${batches.length}    |    Actual Cost: ${formatUsd(totalCost)}    |    Net Variance: ${formatUsd(totalVar)}`,
  ]);

  doc.setFillColor(236, 253, 245);
  doc.rect(14, y, 182, 7, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(6, 95, 70);
  doc.text('Date', 16, y + 4.8);
  doc.text('Recipe / Product', 42, y + 4.8);
  doc.text('Qty', 112, y + 4.8, { align: 'right' });
  doc.text('Std Cost', 136, y + 4.8, { align: 'right' });
  doc.text('Act Cost', 160, y + 4.8, { align: 'right' });
  doc.text('Variance', 194, y + 4.8, { align: 'right' });
  y += 9;

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(20, 20, 20);
  batches.forEach((b) => {
    if (y > 270) {
      doc.addPage();
      y = 16;
    }
    doc.setFontSize(7.8);
    doc.text(new Date(b.createdAt).toLocaleDateString(), 16, y);
    doc.text(`${b.recipeName}`.slice(0, 32), 42, y);
    doc.text(String(b.qtyMade), 112, y, { align: 'right' });
    doc.text(formatUsd(b.totalStandardCostUsd), 136, y, { align: 'right' });
    doc.text(formatUsd(b.totalActualCostUsd), 160, y, { align: 'right' });
    doc.text(formatUsd(b.varianceCostUsd), 194, y, { align: 'right' });
    y += 5.5;
  });

  return deliverJsPdf(
    doc,
    `Production_Report_${dateFrom || 'start'}_to_${dateTo || 'today'}.pdf`,
    `${shopProfile.shopName || 'Muso Pos'} — Production Report (${batches.length} batches)`
  );
}
