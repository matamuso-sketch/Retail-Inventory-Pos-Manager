import { ShiftSession } from '../types';

function escapeCsvCell(str: string | number | undefined | null): string {
  if (str === undefined || str === null) return '""';
  const val = String(str);
  if (val.includes(',') || val.includes('"') || val.includes('\n') || val.includes('\r')) {
    return `"${val.replace(/"/g, '""')}"`;
  }
  return `"${val}"`;
}

/**
 * Exports a complete Z-Read End of Day Shift Reconciliation Report to Excel (.csv with UTF-8 BOM)
 */
export function exportZReadToExcel(shift: ShiftSession) {
  const BOM = '\uFEFF';
  const dateStr = new Date(shift.startedAt).toISOString().split('T')[0];

  const cashVar = shift.cashVariance ?? 0;
  const ecoVar = shift.ecoCashVariance ?? 0;
  const cardVar = shift.cardVariance ?? 0;
  const bankVar = shift.bankVariance ?? 0;
  const totalVar = shift.totalVariance ?? +(cashVar + ecoVar + cardVar + bankVar).toFixed(2);

  const rows: string[][] = [
    ['RETAILOS POINT OF SALE - END OF DAY Z-READ SHIFT REPORT'],
    ['Z-Read Number', shift.shiftNumber],
    ['Till / Register', shift.tillName],
    ['Cashier Name', shift.cashierName],
    ['Shift Status', shift.status],
    ['Shift Opened (Start of Day)', new Date(shift.startedAt).toLocaleString()],
    ['Shift Submitted (End of Day)', shift.submittedAt ? new Date(shift.submittedAt).toLocaleString() : 'Active'],
    ['Manager Approved At', shift.approvedAt ? new Date(shift.approvedAt).toLocaleString() : 'Pending'],
    ['Approved By (Manager/Admin)', shift.approvedBy || 'Pending Approval'],
    [],
    ['=== 1. SHIFT ACTIVITY SUMMARY ==='],
    ['Metric', 'Count / Value'],
    ['Total Sales Transactions', String(shift.transactionCount)],
    ['Total Gross Sales ($)', `$${shift.totalGrossSales.toFixed(2)}`],
    ['Total Refund Transactions', String(shift.refundCount)],
    ['Total Refunds Value ($)', `$${shift.totalRefunds.toFixed(2)}`],
    ['Store Credit Sales ($)', `$${shift.creditSales.toFixed(2)}`],
    ['Check / Voucher Sales ($)', `$${shift.checkSales.toFixed(2)}`],
    [],
    ['=== 2. CASH DRAWER RECONCILIATION FORMULA ==='],
    ['Line Item', 'Formula Sign', 'Amount ($)'],
    ['Opening Cash Float (Start of Day)', '(+)', shift.openingCashFloat.toFixed(2)],
    ['Cash Sales (Direct + Split Tenders)', '(+)', shift.cashSales.toFixed(2)],
    ['Less: Cash Refunds Issued', '(-)', `-${shift.cashRefunds.toFixed(2)}`],
    ['Less: Cash Drawer Expenses', '(-)', `-${shift.cashExpenses.toFixed(2)}`],
    ['EXPECTED CASH IN DRAWER', '(=)', shift.expectedCash.toFixed(2)],
    ['COUNTED CASH AT HAND (ACTUAL)', '', (shift.countedCashAtHand ?? 0).toFixed(2)],
    ['CASH VARIANCE (Actual - Expected)', '', cashVar.toFixed(2)],
    [],
    ['=== 3. ALL TENDERS & BANK RECONCILIATION (INCLUDING SPLIT PAYMENTS) ==='],
    [
      'Tender Channel',
      'Opening Balance ($)',
      'Sales Inflow ($)',
      'Refunds / Expenses ($)',
      'Expected Balance ($)',
      'Actual / Counted ($)',
      'Variance ($)',
    ],
    [
      'Cash Drawer',
      shift.openingCashFloat.toFixed(2),
      shift.cashSales.toFixed(2),
      (shift.cashRefunds + shift.cashExpenses).toFixed(2),
      shift.expectedCash.toFixed(2),
      (shift.countedCashAtHand ?? 0).toFixed(2),
      cashVar.toFixed(2),
    ],
    [
      'EcoCash / Mobile Money',
      shift.openingEcoCash.toFixed(2),
      shift.ecoCashSales.toFixed(2),
      shift.ecoCashRefunds.toFixed(2),
      shift.expectedEcoCash.toFixed(2),
      (shift.actualEcoCash ?? 0).toFixed(2),
      ecoVar.toFixed(2),
    ],
    [
      'Card Terminal',
      shift.openingCard.toFixed(2),
      shift.cardSales.toFixed(2),
      shift.cardRefunds.toFixed(2),
      shift.expectedCard.toFixed(2),
      (shift.actualCard ?? 0).toFixed(2),
      cardVar.toFixed(2),
    ],
    [
      'Bank Transfer / EFT',
      shift.openingBank.toFixed(2),
      shift.bankSales.toFixed(2),
      shift.bankExpenses.toFixed(2),
      shift.expectedBank.toFixed(2),
      (shift.actualBank ?? 0).toFixed(2),
      bankVar.toFixed(2),
    ],
    [
      'TOTAL RECONCILED BALANCES',
      (shift.openingCashFloat + shift.openingEcoCash + shift.openingCard + shift.openingBank).toFixed(2),
      (shift.cashSales + shift.ecoCashSales + shift.cardSales + shift.bankSales).toFixed(2),
      (shift.cashRefunds + shift.cashExpenses + shift.ecoCashRefunds + shift.cardRefunds + shift.bankExpenses).toFixed(2),
      (shift.expectedCash + shift.expectedEcoCash + shift.expectedCard + shift.expectedBank).toFixed(2),
      (
        (shift.countedCashAtHand ?? 0) +
        (shift.actualEcoCash ?? 0) +
        (shift.actualCard ?? 0) +
        (shift.actualBank ?? 0)
      ).toFixed(2),
      totalVar.toFixed(2),
    ],
    [],
    ['Cashier Notes', shift.cashierNotes || 'None'],
    ['Manager Approval Notes', shift.managerNotes || 'None'],
  ];

  const csvContent = BOM + rows.map((r) => r.map(escapeCsvCell).join(',')).join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', `ZRead_${shift.shiftNumber}_${shift.tillName.replace(/[^a-z0-9]/gi, '_')}_${dateStr}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Triggers clean browser Print / Save-as-PDF for a Z-Read Shift Report using a printable iframe/document
 */
export function printZReadPdf(shift: ShiftSession) {
  const cashVar = shift.cashVariance ?? 0;
  const ecoVar = shift.ecoCashVariance ?? 0;
  const cardVar = shift.cardVariance ?? 0;
  const bankVar = shift.bankVariance ?? 0;
  const totalVar = shift.totalVariance ?? +(cashVar + ecoVar + cardVar + bankVar).toFixed(2);

  const fmtVar = (v: number) => {
    const sign = v > 0 ? '+' : '';
    return `${sign}$${v.toFixed(2)}`;
  };

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Z-Read Report ${shift.shiftNumber}</title>
  <style>
    body { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; color: #111; margin: 24px; max-width: 720px; }
    h1 { font-size: 18px; margin: 0 0 4px; text-transform: uppercase; letter-spacing: 0.5px; }
    .sub { font-size: 12px; color: #555; margin-bottom: 16px; }
    .box { border: 1px solid #ccc; border-radius: 6px; padding: 12px; margin-bottom: 14px; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 16px; font-size: 12px; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; margin-top: 8px; }
    th, td { border-bottom: 1px solid #ddd; padding: 6px 4px; text-align: left; }
    th.num, td.num { text-align: right; }
    .bold { font-weight: bold; }
    .total-row td { border-top: 2px solid #111; border-bottom: 2px solid #111; font-weight: bold; background: #f7f7f7; }
    .badge { display: inline-block; padding: 2px 8px; border-radius: 4px; font-size: 11px; font-weight: bold; border: 1px solid #111; }
    .sig { margin-top: 28px; display: flex; justify-content: space-between; font-size: 12px; }
    .sig-line { width: 45%; border-top: 1px solid #333; padding-top: 4px; }
    @media print { body { margin: 12px; } }
  </style>
</head>
<body>
  <h1>RetailOS &mdash; End of Day Z-Read Report</h1>
  <div class="sub">Shift #${shift.shiftNumber} &bull; ${shift.tillName} &bull; Status: <span class="badge">${shift.status}</span></div>

  <div class="box grid">
    <div><strong>Cashier:</strong> ${shift.cashierName}</div>
    <div><strong>Till / Register:</strong> ${shift.tillName}</div>
    <div><strong>Shift Opened:</strong> ${new Date(shift.startedAt).toLocaleString()}</div>
    <div><strong>Submitted:</strong> ${shift.submittedAt ? new Date(shift.submittedAt).toLocaleString() : 'Active'}</div>
    <div><strong>Approved By:</strong> ${shift.approvedBy || 'Pending Manager Approval'}</div>
    <div><strong>Approved At:</strong> ${shift.approvedAt ? new Date(shift.approvedAt).toLocaleString() : 'Pending'}</div>
  </div>

  <div class="box">
    <div class="bold" style="font-size:13px; margin-bottom:6px;">1. CASH DRAWER RECONCILIATION</div>
    <table>
      <tbody>
        <tr><td>Opening Cash Float</td><td class="num">+$${shift.openingCashFloat.toFixed(2)}</td></tr>
        <tr><td>Add: Cash Sales (incl. Split Cash)</td><td class="num">+$${shift.cashSales.toFixed(2)}</td></tr>
        <tr><td>Less: Cash Refunds Issued</td><td class="num">-$${shift.cashRefunds.toFixed(2)}</td></tr>
        <tr><td>Less: Cash Drawer Expenses</td><td class="num">-$${shift.cashExpenses.toFixed(2)}</td></tr>
        <tr class="total-row"><td>EXPECTED CASH IN DRAWER</td><td class="num">$${shift.expectedCash.toFixed(2)}</td></tr>
        <tr><td class="bold">Counted Cash At Hand</td><td class="num bold">$${(shift.countedCashAtHand ?? 0).toFixed(2)}</td></tr>
        <tr><td class="bold">Cash Variance (Actual - Expected)</td><td class="num bold">${fmtVar(cashVar)}</td></tr>
      </tbody>
    </table>
  </div>

  <div class="box">
    <div class="bold" style="font-size:13px; margin-bottom:6px;">2. ALL TENDERS &amp; BANK BALANCES (INCL. SPLIT PAYMENTS)</div>
    <table>
      <thead>
        <tr>
          <th>Tender</th>
          <th class="num">Opening</th>
          <th class="num">Sales</th>
          <th class="num">Ref/Exp</th>
          <th class="num">Expected</th>
          <th class="num">Actual</th>
          <th class="num">Variance</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>Cash</td>
          <td class="num">$${shift.openingCashFloat.toFixed(2)}</td>
          <td class="num">$${shift.cashSales.toFixed(2)}</td>
          <td class="num">$${(shift.cashRefunds + shift.cashExpenses).toFixed(2)}</td>
          <td class="num">$${shift.expectedCash.toFixed(2)}</td>
          <td class="num">$${(shift.countedCashAtHand ?? 0).toFixed(2)}</td>
          <td class="num bold">${fmtVar(cashVar)}</td>
        </tr>
        <tr>
          <td>EcoCash</td>
          <td class="num">$${shift.openingEcoCash.toFixed(2)}</td>
          <td class="num">$${shift.ecoCashSales.toFixed(2)}</td>
          <td class="num">$${shift.ecoCashRefunds.toFixed(2)}</td>
          <td class="num">$${shift.expectedEcoCash.toFixed(2)}</td>
          <td class="num">$${(shift.actualEcoCash ?? 0).toFixed(2)}</td>
          <td class="num bold">${fmtVar(ecoVar)}</td>
        </tr>
        <tr>
          <td>Card</td>
          <td class="num">$${shift.openingCard.toFixed(2)}</td>
          <td class="num">$${shift.cardSales.toFixed(2)}</td>
          <td class="num">$${shift.cardRefunds.toFixed(2)}</td>
          <td class="num">$${shift.expectedCard.toFixed(2)}</td>
          <td class="num">$${(shift.actualCard ?? 0).toFixed(2)}</td>
          <td class="num bold">${fmtVar(cardVar)}</td>
        </tr>
        <tr>
          <td>Bank</td>
          <td class="num">$${shift.openingBank.toFixed(2)}</td>
          <td class="num">$${shift.bankSales.toFixed(2)}</td>
          <td class="num">$${shift.bankExpenses.toFixed(2)}</td>
          <td class="num">$${shift.expectedBank.toFixed(2)}</td>
          <td class="num">$${(shift.actualBank ?? 0).toFixed(2)}</td>
          <td class="num bold">${fmtVar(bankVar)}</td>
        </tr>
        <tr class="total-row">
          <td>NET TOTAL</td>
          <td class="num">$${(shift.openingCashFloat + shift.openingEcoCash + shift.openingCard + shift.openingBank).toFixed(2)}</td>
          <td class="num">$${(shift.cashSales + shift.ecoCashSales + shift.cardSales + shift.bankSales).toFixed(2)}</td>
          <td class="num">$${(shift.cashRefunds + shift.cashExpenses + shift.ecoCashRefunds + shift.cardRefunds + shift.bankExpenses).toFixed(2)}</td>
          <td class="num">$${(shift.expectedCash + shift.expectedEcoCash + shift.expectedCard + shift.expectedBank).toFixed(2)}</td>
          <td class="num">$${((shift.countedCashAtHand ?? 0) + (shift.actualEcoCash ?? 0) + (shift.actualCard ?? 0) + (shift.actualBank ?? 0)).toFixed(2)}</td>
          <td class="num">${fmtVar(totalVar)}</td>
        </tr>
      </tbody>
    </table>
    <div style="font-size:11px; margin-top:8px;">
      Gross Sales: <strong>$${shift.totalGrossSales.toFixed(2)}</strong> (${shift.transactionCount} sales) &bull;
      Credit Sales: <strong>$${shift.creditSales.toFixed(2)}</strong> &bull;
      Check Sales: <strong>$${shift.checkSales.toFixed(2)}</strong> &bull;
      Total Refunds: <strong>$${shift.totalRefunds.toFixed(2)}</strong> (${shift.refundCount} refunds)
    </div>
  </div>

  ${shift.cashierNotes || shift.managerNotes ? `
  <div class="box" style="font-size:12px;">
    ${shift.cashierNotes ? `<div><strong>Cashier Notes:</strong> ${shift.cashierNotes}</div>` : ''}
    ${shift.managerNotes ? `<div><strong>Manager Notes:</strong> ${shift.managerNotes}</div>` : ''}
  </div>` : ''}

  <div class="sig">
    <div class="sig-line">Cashier Signature: ${shift.cashierName}</div>
    <div class="sig-line">Manager Approval: ${shift.approvedBy || '___________________'}</div>
  </div>
</body>
</html>`;

  // Use a hidden iframe so window.open is avoided (per iframe environment guidelines)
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
