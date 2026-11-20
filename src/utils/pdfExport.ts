import { jsPDF } from 'jspdf';
import {
  ExpenseRecord,
  GrnRecord,
  Product,
  PurchaseOrder,
  Quotation,
  ShopProfile,
} from '../types/retail';
import {
  BalanceSheetData,
  getEffectiveExpenseCode,
  getEffectiveExpenseName,
  getExpenseDateKey,
  normalizeExpenseMethodLabel,
  PnlReportData,
} from './financialReports';
import { computeGrossProfitStats, computeMarkupPct, formatUsd, round2 } from './packUtils';
import { IndividualBalanceReport, SummarisedBalanceReport } from './balancesReport';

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
    default:
      return status;
  }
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

export function downloadOrderPdf(
  po: PurchaseOrder,
  shopProfile: ShopProfile,
  products: Product[]
): void {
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

  // Table Header
  doc.setFillColor(236, 253, 245);
  doc.rect(14, y, 182, 7, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(6, 95, 70);
  doc.text('Product', 16, y + 4.8);
  doc.text('Qty', 92, y + 4.8, { align: 'right' });
  doc.text('Unit Cost', 118, y + 4.8, { align: 'right' });
  doc.text('Selling', 142, y + 4.8, { align: 'right' });
  doc.text('GP %', 164, y + 4.8, { align: 'right' });
  doc.text('Line Total', 194, y + 4.8, { align: 'right' });
  y += 9;

  let totalCost = 0;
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
    const lineTotal = round2(line.qtyPacks * line.packCost);
    totalCost = round2(totalCost + lineTotal);
    totalSell = round2(totalSell + line.qtyUnits * selling);

    doc.setFontSize(8.5);
    doc.text(String(line.productName).slice(0, 36), 16, y);
    doc.text(`${line.qtyPacks}p (${line.qtyUnits}u)`, 92, y, { align: 'right' });
    doc.text(formatUsd(line.unitCost), 118, y, { align: 'right' });
    doc.text(formatUsd(selling), 142, y, { align: 'right' });
    doc.text(`${grossProfitPct.toFixed(1)}%`, 164, y, { align: 'right' });
    doc.text(formatUsd(lineTotal), 194, y, { align: 'right' });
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
  doc.text(`Order Total (Cost): ${formatUsd(totalCost)}`, 14, y);
  doc.text(`Est. Selling Total: ${formatUsd(totalSell)}`, 100, y);
  doc.text(`Gross Profit %: ${totalGp.toFixed(1)}%`, 194, y, { align: 'right' });

  if (po.notes) {
    y += 7;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(80, 80, 80);
    doc.text(`Notes: ${po.notes}`, 14, y);
  }

  doc.save(`${po.poNumber}_${po.createdAt.slice(0, 10)}.pdf`);
}

export function downloadGrnPdf(
  grn: GrnRecord,
  shopProfile: ShopProfile,
  products: Product[]
): void {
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

  doc.save(`${grn.grnNumber}_${grn.createdAt.slice(0, 10)}.pdf`);
}

export function downloadBalancesIndividualPdf(
  report: IndividualBalanceReport,
  shopProfile: ShopProfile
): void {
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
  doc.text('Payment (-)', 169, y + 4.8, { align: 'right' });
  doc.text('Balance', 194, y + 4.8, { align: 'right' });
  y += 9;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(55, 65, 81);
  doc.text('Opening Balance', 40, y);
  doc.text(formatUsd(report.openingBalance), 194, y, { align: 'right' });
  y += 6;

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(20, 20, 20);
  report.lines.forEach((line) => {
    if (y > 270) {
      doc.addPage();
      y = 16;
    }
    doc.text(new Date(line.date).toLocaleDateString(), 16, y);
    doc.text(`${line.type} - ${line.description}`.slice(0, 34), 40, y);
    doc.text(String(line.reference || '-').slice(0, 14), 105, y);
    doc.text(line.inAmount > 0 ? formatUsd(line.inAmount) : '-', 142, y, { align: 'right' });
    doc.text(line.outAmount > 0 ? formatUsd(line.outAmount) : '-', 169, y, { align: 'right' });
    doc.text(formatUsd(line.runningBalance), 194, y, { align: 'right' });
    y += 5.8;
  });

  y += 2;
  doc.setDrawColor(160, 160, 160);
  doc.line(14, y, 196, y);
  y += 6;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(`Total In: ${formatUsd(report.totalIn)}`, 14, y);
  doc.text(`Total Out: ${formatUsd(report.totalOut)}`, 85, y);
  doc.text(`Closing Balance: ${formatUsd(report.closingBalance)}`, 194, y, { align: 'right' });

  const safeName = report.entityName.replace(/[^a-zA-Z0-9_\-]/g, '_') || kindLabel;
  doc.save(`${kindLabel}_Statement_${safeName}_${report.dateFrom || 'start'}_to_${report.dateTo || 'today'}.pdf`);
}

export function downloadBalancesSummarisedPdf(
  report: SummarisedBalanceReport,
  shopProfile: ShopProfile
): void {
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

  doc.save(`${kindLabel}_Balances_Summary_${report.dateFrom || 'start'}_to_${report.dateTo || 'today'}.pdf`);
}

export function downloadQuotationPdf(
  quotation: Quotation,
  shopProfile: ShopProfile
): void {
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

  doc.save(`${quotation.quotationNumber}_${quotation.date}.pdf`);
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
): void {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const totalAmount = round2(expenses.reduce((s, e) => s + (Number(e.amountUsd) || 0), 0));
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
    `Count: ${expenses.length} expenses    |    Total Expenses: ${formatUsd(totalAmount)}`,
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
    if (y > 268) {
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
    byCategory.set(category, round2((byCategory.get(category) || 0) + amt));

    doc.setFontSize(8);
    doc.text(code.slice(0, 11), 16, y);
    doc.text(name.slice(0, 25), 38, y);
    doc.text(dateKey, 86, y);
    doc.text(category.slice(0, 18), 110, y);
    doc.text(methodLabel.slice(0, 12), 145, y);
    doc.text(statusLabel.slice(0, 9), 168, y);
    doc.text(formatUsd(amt), 194, y, { align: 'right' });
    y += 5.8;
  });

  y += 2;
  doc.setDrawColor(160, 160, 160);
  doc.line(14, y, 196, y);
  y += 6;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(`Count: ${expenses.length}`, 14, y);
  doc.text(`TOTAL EXPENSES: ${formatUsd(totalAmount)}`, 194, y, { align: 'right' });
  y += 7;

  if (byCategory.size > 0) {
    if (y > 250) {
      doc.addPage();
      y = 16;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(6, 95, 70);
    doc.text('Totals by Category', 14, y);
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

  doc.save(
    `Expenses_${filtersMeta.dateFrom || 'start'}_to_${filtersMeta.dateTo || 'today'}.pdf`
  );
}

export function downloadPnlPdf(
  pnl: PnlReportData,
  shopProfile: ShopProfile
): void {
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

  doc.save(`Profit_And_Loss_${pnl.dateFrom || 'start'}_to_${pnl.dateTo || 'today'}.pdf`);
}

export function downloadBalanceSheetPdf(
  bs: BalanceSheetData,
  shopProfile: ShopProfile
): void {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  let y = drawHeader(doc, shopProfile, 'Balance Sheet (Statement of Financial Position)', [
    `As At Date: ${bs.asAtDate}    |    Status: ${bs.isBalanced ? 'BALANCED' : `OUT OF BALANCE (Diff: ${formatUsd(bs.difference)})`}`,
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

  const lineRow = (label: string, amount: number, bold = false) => {
    if (y > 272) {
      doc.addPage();
      y = 16;
    }
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(bold ? 9.5 : 8.5);
    doc.setTextColor(15, 23, 42);
    doc.text(label, 18, y);
    doc.text(formatUsd(amount), 194, y, { align: 'right' });
    y += 5.8;
  };

  sectionHeader('ASSETS');
  lineRow('Cash on Hand', bs.cashOnHand);
  lineRow('Bank', bs.bankBalance);
  lineRow('Mobile Money', bs.mobileMoneyBalance);
  lineRow('Stock at Cost (Closing Stock)', bs.stockAtCost);
  lineRow('Customer Balances (What Customers Owe You)', bs.customerBalances);
  lineRow('Total Assets', bs.totalAssets, true);
  y += 3;

  sectionHeader('LIABILITIES');
  lineRow('Supplier Balances (What You Owe Suppliers)', bs.supplierBalances);
  lineRow('Unpaid Expenses / Accruals', bs.unpaidExpensesAccruals);
  lineRow('Total Liabilities', bs.totalLiabilities, true);
  y += 3;

  sectionHeader('EQUITY');
  lineRow('Opening Capital', bs.openingCapital);
  lineRow('Net Profit (from P&L)', bs.netProfitForPeriod);
  lineRow('Less: Drawings', -bs.drawings);
  lineRow('Total Equity', bs.totalEquity, true);
  y += 4;

  doc.setDrawColor(160, 160, 160);
  doc.line(14, y, 196, y);
  y += 6;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(bs.isBalanced ? 4 : 185, bs.isBalanced ? 120 : 28, bs.isBalanced ? 87 : 28);
  doc.text(`Total Liabilities + Equity: ${formatUsd(bs.totalLiabilitiesAndEquity)}`, 14, y);
  doc.text(
    bs.isBalanced ? 'BALANCED' : `OUT OF BALANCE (${formatUsd(bs.difference)})`,
    194,
    y,
    { align: 'right' }
  );

  doc.save(`Balance_Sheet_As_At_${bs.asAtDate}.pdf`);
}

