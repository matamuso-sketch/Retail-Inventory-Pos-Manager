import { jsPDF } from 'jspdf';
import { Sale, ShopProfile } from '../types/retail';
import { formatDiscountNumber, formatDiscountTag } from './discountUtils';
import { deliverExportFile, ExportResult } from './exportDelivery';
import { getSalePaymentMeta } from './cashTender';
import { formatUsd } from './packUtils';

function drawDefaultMusoLogoOnPdf(doc: jsPDF, x: number, y: number, size: number): void {
  doc.setFillColor(16, 185, 129);
  doc.roundedRect(x, y, size, size, size * 0.22, size * 0.22, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(size * 0.56);
  doc.text('M', x + size / 2, y + size * 0.54, { align: 'center' });
  const bx = x + size * 0.3;
  const by = y + size * 0.65;
  const bw = size * 0.4;
  const bh = size * 0.2;
  doc.setFillColor(236, 253, 245);
  doc.rect(bx, by, bw, bh, 'F');
}

export function buildSaleReceiptPdf(sale: Sale, shopProfile: ShopProfile): jsPDF {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: [80, 210],
  });

  let y = 8;
  const centerX = 40;

  if (shopProfile.logoDataUrl) {
    try {
      const format = shopProfile.logoDataUrl.includes('image/png') ? 'PNG' : 'JPEG';
      doc.addImage(shopProfile.logoDataUrl, format, 31, y, 18, 18);
      y += 20;
    } catch {
      drawDefaultMusoLogoOnPdf(doc, 33, y, 14);
      y += 16;
    }
  } else {
    drawDefaultMusoLogoOnPdf(doc, 33, y, 14);
    y += 16;
  }

  doc.setTextColor(17, 24, 39);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text((shopProfile.shopName || 'Muso Pos').toUpperCase(), centerX, y, { align: 'center' });
  y += 4.5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(75, 85, 99);
  if (shopProfile.address) {
    const addrLines = doc.splitTextToSize(shopProfile.address, 68);
    doc.text(addrLines, centerX, y, { align: 'center' });
    y += addrLines.length * 3.2;
  }
  const contactParts = [
    shopProfile.phone ? `Tel: ${shopProfile.phone}` : '',
    shopProfile.email || '',
  ].filter(Boolean);
  if (contactParts.length > 0) {
    const cLines = doc.splitTextToSize(contactParts.join(' · '), 68);
    doc.text(cLines, centerX, y, { align: 'center' });
    y += cLines.length * 3.2;
  }

  y += 1;
  doc.setDrawColor(209, 213, 219);
  doc.line(5, y, 75, y);
  y += 4;

  doc.setTextColor(17, 24, 39);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text(`RECEIPT #${sale.receiptNumber}`, 5, y);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.text(new Date(sale.createdAt).toLocaleString(), 75, y, { align: 'right' });
  y += 4;

  if (sale.customerName) {
    doc.text(`Customer: ${sale.customerName}`, 5, y);
    y += 4;
  }

  doc.line(5, y, 75, y);
  y += 4;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.text('ITEM', 5, y);
  doc.text('QTY', 47, y, { align: 'right' });
  doc.text('TOTAL', 75, y, { align: 'right' });
  y += 3.5;

  doc.setFont('helvetica', 'normal');
  sale.items.forEach((item) => {
    const discTag = formatDiscountTag(
      item.discountType,
      item.discountValue,
      item.lineDiscountUsd
    );
    const label = `${item.productName}${item.promoName ? ' (PROMO)' : ''}${discTag ? ` [${discTag}]` : ''}`;
    const nameLines = doc.splitTextToSize(label, 38);
    doc.text(nameLines, 5, y);
    const qtyLabel = `${item.displayQty ?? item.qtyUnits}${item.unitName ? ` ${item.unitName}` : 'x'} ${formatUsd(item.unitPrice)}`;
    doc.text(qtyLabel, 54, y, { align: 'right' });
    doc.text(formatUsd(item.lineTotal), 75, y, { align: 'right' });
    y += Math.max(4, nameLines.length * 3.4);
  });

  y += 1;
  doc.line(5, y, 75, y);
  y += 4;

  if (sale.discountUsd > 0 || Number(sale.vatUsd || 0) > 0) {
    doc.text('Subtotal:', 5, y);
    doc.text(formatUsd(sale.subtotalUsd), 75, y, { align: 'right' });
    y += 3.8;
  }
  if (sale.discountUsd > 0) {
    const discLabel =
      sale.cartDiscountType === 'PERCENT' && Number(sale.cartDiscountValue) > 0
        ? `Discount (${formatDiscountNumber(Number(sale.cartDiscountValue))}%):`
        : 'Discount:';
    doc.text(discLabel, 5, y);
    doc.text(`-${formatUsd(sale.discountUsd)}`, 75, y, { align: 'right' });
    y += 3.8;
  }
  if (Number(sale.vatUsd || 0) > 0) {
    doc.text('VAT:', 5, y);
    doc.text(formatUsd(Number(sale.vatUsd || 0)), 75, y, { align: 'right' });
    y += 3.8;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('TOTAL USD:', 5, y);
  doc.text(formatUsd(sale.totalUsd), 75, y, { align: 'right' });
  y += 5;

  const paymentMeta = getSalePaymentMeta(sale);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  if (paymentMeta.isSingleCashSale) {
    doc.text('Payment:', 5, y);
    doc.text(`Cash (${paymentMeta.currencyLabel})`, 75, y, { align: 'right' });
    y += 3.6;
  } else {
    doc.text('Payment Method:', 5, y);
    doc.text(paymentMeta.methodsLabel, 75, y, { align: 'right' });
    y += 3.6;
    doc.text('Currency:', 5, y);
    doc.text(paymentMeta.currencyLabel, 75, y, { align: 'right' });
    y += 3.6;

    sale.tenders.forEach((t) => {
      doc.text(
        `${t.method} (${t.currency}${t.currency !== 'USD' ? ` ${t.amount.toFixed(2)}` : ''})`,
        5,
        y
      );
      doc.text(formatUsd(t.amountUsd), 75, y, { align: 'right' });
      y += 3.6;
    });
  }

  if (sale.tenders.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.text('Tendered:', 5, y);
    doc.text(paymentMeta.tenderedDisplay, 75, y, { align: 'right' });
    doc.setFont('helvetica', 'normal');
    y += 3.6;
  }

  if (sale.changeUsd > 0 || paymentMeta.hasCashTender) {
    doc.setFont('helvetica', 'bold');
    doc.text('Change Given:', 5, y);
    doc.text(paymentMeta.changeDisplay, 75, y, { align: 'right' });
    doc.setFont('helvetica', 'normal');
    y += 4;
  }
  if (sale.creditChargedUsd > 0) {
    doc.text('On Account (Credit):', 5, y);
    doc.text(formatUsd(sale.creditChargedUsd), 75, y, { align: 'right' });
    y += 4;
  }

  if (sale.note) {
    y += 1.5;
    doc.line(5, y, 75, y);
    y += 3.5;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.text('NOTE:', 5, y);
    y += 3.4;
    doc.setFont('helvetica', 'normal');
    const noteLines = doc.splitTextToSize(sale.note, 68);
    doc.text(noteLines, 5, y);
    y += noteLines.length * 3.4;
    if (sale.noteEditedBy && sale.noteEditedAt) {
      doc.setFontSize(6.8);
      doc.text(
        `Edited by ${sale.noteEditedBy} on ${new Date(sale.noteEditedAt).toLocaleDateString()}`,
        5,
        y
      );
      y += 3.4;
    }
  }

  y += 2;
  doc.line(5, y, 75, y);
  y += 4.5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(55, 65, 81);
  const footerLines = doc.splitTextToSize(
    shopProfile.receiptFooterNote || 'Thank you for shopping with us!',
    68
  );
  doc.text(footerLines, centerX, y, { align: 'center' });
  y += footerLines.length * 3.5 + 1;

  doc.setFont('helvetica', 'bold');
  doc.text(`Served by: ${sale.cashierName}`, centerX, y, { align: 'center' });
  y += 4;

  if (sale.discountApprovedBy) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.text(`Discount Approved By: ${sale.discountApprovedBy}`, centerX, y, { align: 'center' });
    y += 4;
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(107, 114, 128);
  doc.text('Muso Pos', centerX, y, { align: 'center' });

  return doc;
}

export function downloadSaleReceiptPdf(sale: Sale, shopProfile: ShopProfile): ExportResult {
  const doc = buildSaleReceiptPdf(sale, shopProfile);
  const blob = doc.output('blob');
  return deliverExportFile({
    blob,
    filename: `Receipt_${sale.receiptNumber}.pdf`,
    mimeType: 'application/pdf',
    summaryText: `${shopProfile.shopName || 'Muso Pos'} — Receipt #${sale.receiptNumber}: ${formatUsd(sale.totalUsd)} (${new Date(sale.createdAt).toLocaleString()})`,
    format: 'PDF',
  });
}
