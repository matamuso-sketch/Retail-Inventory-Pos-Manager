// Financial Reporting Excel / CSV Exporter with UTF-8 BOM

function escapeCsvCell(str: string | number | undefined | null): string {
  if (str === undefined || str === null) return '""';
  const val = String(str);
  if (val.includes(',') || val.includes('"') || val.includes('\n') || val.includes('\r')) {
    return `"${val.replace(/"/g, '""')}"`;
  }
  return `"${val}"`;
}

function triggerDownload(csvContent: string, filename: string) {
  const BOM = '\uFEFF';
  const blob = new Blob([BOM + csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export interface TradingProfitLossData {
  salesRevenue: number;
  openingStock: number;
  purchases: number;
  closingStock: number;
  cogs: number;
  grossProfit: number;
  grossProfitMargin: number;
  operatingExpenses: {
    category: string;
    amount: number;
    count: number;
  }[];
  totalOperatingExpenses: number;
  netProfit: number;
  netProfitMargin: number;
  periodLabel: string;
}

export function exportTradingProfitLossToExcel(data: TradingProfitLossData) {
  const dateStr = new Date().toISOString().split('T')[0];
  const rows: string[][] = [
    ['RETAILOS STORE MANAGEMENT SYSTEM - FINANCIAL REPORTING'],
    ['TRADING, PROFIT AND LOSS ACCOUNT (STATEMENT OF PROFIT OR LOSS)'],
    ['Reporting Period', data.periodLabel],
    ['Generated On', new Date().toLocaleString()],
    [],
    ['=== PART 1: TRADING ACCOUNT (GROSS PROFIT CALCULATION) ==='],
    ['Account Component', 'Amount ($)', 'Percentage of Revenue (%)'],
    ['Gross Sales Turnover / Revenue', data.salesRevenue.toFixed(2), '100.0%'],
    [],
    ['Cost of Goods Sold (COGS):'],
    ['  Opening Stock (at Cost)', data.openingStock.toFixed(2), ''],
    ['  Add: Purchases / GRV Deliveries', data.purchases.toFixed(2), ''],
    ['  Goods Available for Sale', (data.openingStock + data.purchases).toFixed(2), ''],
    ['  Less: Closing Stock (at Cost)', `-${data.closingStock.toFixed(2)}`, ''],
    ['Cost of Goods Sold (COGS) Total', data.cogs.toFixed(2), `${((data.cogs / (data.salesRevenue || 1)) * 100).toFixed(1)}%`],
    [],
    ['GROSS PROFIT / (LOSS)', data.grossProfit.toFixed(2), `${data.grossProfitMargin.toFixed(1)}%`],
    [],
    ['=== PART 2: PROFIT & LOSS ACCOUNT (OPERATING EXPENSES & NET PROFIT) ==='],
    ['Gross Profit Brought Forward', data.grossProfit.toFixed(2), `${data.grossProfitMargin.toFixed(1)}%`],
    [],
    ['Operating Overheads & Expenses: Group', 'Amount ($)', 'Percentage of Revenue (%)'],
  ];

  data.operatingExpenses.forEach((exp) => {
    rows.push([
      `  ${exp.category} (${exp.count} vouchers)`,
      exp.amount.toFixed(2),
      `${((exp.amount / (data.salesRevenue || 1)) * 100).toFixed(1)}%`,
    ]);
  });

  rows.push(
    ['Total Operating Expenses', data.totalOperatingExpenses.toFixed(2), `${((data.totalOperatingExpenses / (data.salesRevenue || 1)) * 100).toFixed(1)}%`],
    [],
    ['NET PROFIT / (LOSS) BEFORE TAX', data.netProfit.toFixed(2), `${data.netProfitMargin.toFixed(1)}%`]
  );

  const csv = rows.map((r) => r.map(escapeCsvCell).join(',')).join('\r\n');
  triggerDownload(csv, `Trading_Profit_Loss_${dateStr}.csv`);
}

export interface BalanceSheetData {
  asOfDate: string;
  cashLiquidFunds: number;
  accountsReceivable: number;
  inventoryValuation: number;
  totalCurrentAssets: number;
  fixedAssets: number;
  totalAssets: number;
  accountsPayable: number;
  customerAdvancesHeld: number;
  totalCurrentLiabilities: number;
  workingCapital: number;
  retainedEarnings: number;
  ownersCapital: number;
  totalEquity: number;
  totalLiabilitiesAndEquity: number;
  isBalanced: boolean;
}

export function exportBalanceSheetToExcel(data: BalanceSheetData) {
  const dateStr = new Date().toISOString().split('T')[0];
  const rows: string[][] = [
    ['RETAILOS STORE MANAGEMENT SYSTEM - FINANCIAL REPORTING'],
    ['BALANCE SHEET (STATEMENT OF FINANCIAL POSITION)'],
    ['As of Date', data.asOfDate],
    ['Generated On', new Date().toLocaleString()],
    ['Accounting Integrity Status', data.isBalanced ? 'BALANCED (Assets = Liabilities + Equity)' : 'CHECKING'],
    [],
    ['=== ASSETS ==='],
    ['Current Assets', 'Amount ($)'],
    ['  Cash in Hand, Register Drawers & Bank Funds', data.cashLiquidFunds.toFixed(2)],
    ['  Accounts Receivable (Trade Debtors / Customer Credit)', data.accountsReceivable.toFixed(2)],
    ['  Merchandise Inventory (Valuation at Cost)', data.inventoryValuation.toFixed(2)],
    ['TOTAL CURRENT ASSETS', data.totalCurrentAssets.toFixed(2)],
    [],
    ['Non-Current / Fixed Assets', 'Amount ($)'],
    ['  Store Fixtures, POS Terminals & Equipment', data.fixedAssets.toFixed(2)],
    ['TOTAL NON-CURRENT ASSETS', data.fixedAssets.toFixed(2)],
    [],
    ['TOTAL ASSETS', data.totalAssets.toFixed(2)],
    [],
    ['=== LIABILITIES ==='],
    ['Current Liabilities', 'Amount ($)'],
    ['  Accounts Payable (Supplier GRVs Pending Payment)', data.accountsPayable.toFixed(2)],
    ['  Customer Advance Deposits Held (Unearned Revenue)', data.customerAdvancesHeld.toFixed(2)],
    ['TOTAL CURRENT LIABILITIES', data.totalCurrentLiabilities.toFixed(2)],
    [],
    ['TOTAL LIABILITIES', data.totalCurrentLiabilities.toFixed(2)],
    [],
    ['=== EQUITY & NET WORTH ==='],
    ['Equity Category', 'Amount ($)'],
    ['  Net Working Capital (Current Assets - Current Liabilities)', data.workingCapital.toFixed(2)],
    ['  Initial Capital & Store Reserve', data.ownersCapital.toFixed(2)],
    ['  Retained Trading Earnings / Accumulated Net Profit', data.retainedEarnings.toFixed(2)],
    ['TOTAL OWNER EQUITY', data.totalEquity.toFixed(2)],
    [],
    ['TOTAL LIABILITIES & EQUITY', data.totalLiabilitiesAndEquity.toFixed(2)],
    [],
    ['Accounting Verification', data.isBalanced ? 'PASSED: Total Assets = Total Liabilities + Equity' : 'DISCREPANCY']
  ];

  const csv = rows.map((r) => r.map(escapeCsvCell).join(',')).join('\r\n');
  triggerDownload(csv, `Balance_Sheet_${dateStr}.csv`);
}

export interface ExpenseGroupSummary {
  category: string;
  categoryLabel: string;
  typeNature: string;
  totalAmount: number;
  percentOfTotal: number;
  count: number;
  averageAmount: number;
}

export function exportExpensesValuationToExcel(
  summaries: ExpenseGroupSummary[],
  totalValuation: number,
  expensesList: {
    id: string;
    expenseNumber: string;
    date: string;
    title: string;
    categoryLabel: string;
    paymentMethod: string;
    paidTo: string;
    amount: number;
  }[]
) {
  const dateStr = new Date().toISOString().split('T')[0];
  const rows: string[][] = [
    ['RETAILOS STORE MANAGEMENT SYSTEM - EXPENSES VALUATION REPORT'],
    ['EXPENSES VALUATION BY EXPENSE GROUP / TYPE'],
    ['Generated On', new Date().toLocaleString()],
    ['Total Expenses Valuation ($)', `$${totalValuation.toFixed(2)}`],
    ['Total Expense Records', String(expensesList.length)],
    [],
    ['=== PART 1: CATEGORY / GROUP VALUATION SUMMARY ==='],
    ['Expense Group / Type', 'Accounting Classification', 'Total Valuation ($)', '% of Total Expenses', 'Entry Count', 'Avg per Entry ($)'],
  ];

  summaries.forEach((s) => {
    rows.push([
      s.categoryLabel,
      s.typeNature,
      s.totalAmount.toFixed(2),
      `${s.percentOfTotal.toFixed(1)}%`,
      String(s.count),
      s.averageAmount.toFixed(2),
    ]);
  });

  rows.push(
    ['TOTAL EXPENDITURE', 'ALL GROUPS', totalValuation.toFixed(2), '100.0%', String(expensesList.length), (totalValuation / (expensesList.length || 1)).toFixed(2)],
    [],
    ['=== PART 2: ITEMISED EXPENSE VOUCHER LEDGER ==='],
    ['Expense #', 'Date', 'Expense Group', 'Title & Notes', 'Paid To / Vendor', 'Payment Method', 'Amount ($)']
  );

  expensesList.forEach((exp) => {
    rows.push([
      exp.expenseNumber,
      new Date(exp.date).toLocaleDateString(),
      exp.categoryLabel,
      exp.title,
      exp.paidTo,
      exp.paymentMethod,
      exp.amount.toFixed(2),
    ]);
  });

  const csv = rows.map((r) => r.map(escapeCsvCell).join(',')).join('\r\n');
  triggerDownload(csv, `Expenses_Valuation_By_Group_${dateStr}.csv`);
}
