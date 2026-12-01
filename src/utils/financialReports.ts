import {
  Customer,
  CustomerTransaction,
  Department,
  ExpenseRecord,
  GrnRecord,
  Product,
  ProductionVarianceRecord,
  Sale,
  ShiftSession,
  ShopProfile,
  StockAdjustment,
  StockwalkReport,
  Supplier,
  SupplierTransaction,
} from '../types/retail';
import { computeSummarisedBalanceReport } from './balancesReport';
import { round2 } from './packUtils';
import { computeStockReport, getTodayLocalDateKey, toLocalDateKey } from './stockReport';

export function getExpenseDateKey(exp: ExpenseRecord): string {
  return exp.date || toLocalDateKey(exp.createdAt);
}

export function getEffectiveExpenseCode(exp: ExpenseRecord): string {
  return (exp.expenseCode || 'EXP-MISC').trim().toUpperCase();
}

export function getEffectiveExpenseName(exp: ExpenseRecord): string {
  return (exp.expenseName || exp.title || 'General Expense').trim();
}

export function normalizeExpenseMethodLabel(method: string): 'Cash' | 'Bank' | 'Mobile Money' {
  if (method === 'Bank' || method === 'Bank Transfer' || method === 'Card') return 'Bank';
  if (method === 'Mobile Money' || method === 'EcoCash') return 'Mobile Money';
  return 'Cash';
}

export function isExpenseActiveInReports(exp: ExpenseRecord): boolean {
  const st = exp.approvalStatus || 'APPROVED';
  return st === 'APPROVED';
}

export interface PnlExpenseGroup {
  expenseCode: string;
  expenseName: string;
  category: string;
  count: number;
  totalUsd: number;
}

export interface PnlReportData {
  dateFrom: string;
  dateTo: string;
  department: string;
  salesRevenue: number;
  cogs: number;
  varianceAdjustmentUsd: number;
  grossProfit: number;
  grossProfitPct: number;
  expenseGroups: PnlExpenseGroup[];
  totalExpenses: number;
  netProfitBeforeTax: number;
  netProfitPct: number;
}

export function computePnlReport({
  sales,
  expenses,
  products,
  stockwalks = [],
  productionVariances = [],
  dateFrom,
  dateTo,
  departmentFilter = 'ALL',
}: {
  sales: Sale[];
  expenses: ExpenseRecord[];
  products: Product[];
  stockwalks?: StockwalkReport[];
  productionVariances?: ProductionVarianceRecord[];
  dateFrom: string;
  dateTo: string;
  departmentFilter?: string;
}): PnlReportData {
  const fromKey = dateFrom || '0000-01-01';
  const toKey = dateTo || '9999-12-31';

  const productMap = new Map<string, Product>();
  products.forEach((p) => productMap.set(p.id, p));

  let salesRevenue = 0;
  let cogs = 0;

  sales.forEach((sale) => {
    const dateKey = toLocalDateKey(sale.createdAt);
    if (dateKey < fromKey || dateKey > toKey) return;

    const discountFactor =
      sale.discountUsd > 0 && sale.subtotalUsd > 0
        ? Math.max(0, sale.totalUsd / sale.subtotalUsd)
        : 1;

    sale.items.forEach((item) => {
      const dept = (productMap.get(item.productId)?.category || 'Other').trim() || 'Other';
      if (
        departmentFilter &&
        departmentFilter !== 'ALL' &&
        dept.toLowerCase() !== departmentFilter.trim().toLowerCase()
      ) {
        return;
      }
      salesRevenue += (Number(item.lineTotal) || 0) * discountFactor;
      cogs += (Number(item.qtyUnits) || 0) * (Number(item.unitCost) || 0);
    });
  });

  // Include Stocktake & Production/Manual Variance (negative variance drops Gross Profit & Shop Profit)
  let varianceAdjustmentUsd = 0;
  stockwalks.forEach((sw) => {
    const dateKey = toLocalDateKey(sw.createdAt);
    if (dateKey < fromKey || dateKey > toKey) return;
    sw.items.forEach((it) => {
      const dept = (it.category || productMap.get(it.productId)?.category || 'Other').trim() || 'Other';
      if (
        departmentFilter &&
        departmentFilter !== 'ALL' &&
        dept.toLowerCase() !== departmentFilter.trim().toLowerCase()
      ) {
        return;
      }
      varianceAdjustmentUsd += Number(it.varianceValueUsd) || 0;
    });
  });

  productionVariances.forEach((pv) => {
    const dateKey = toLocalDateKey(pv.createdAt);
    if (dateKey < fromKey || dateKey > toKey) return;
    const dept = (pv.department || productMap.get(pv.productId)?.category || 'Other').trim() || 'Other';
    if (
      departmentFilter &&
      departmentFilter !== 'ALL' &&
      dept.toLowerCase() !== departmentFilter.trim().toLowerCase()
    ) {
      return;
    }
    varianceAdjustmentUsd += Number(pv.costVarianceUsd) || 0;
  });

  salesRevenue = round2(salesRevenue);
  cogs = round2(cogs);
  varianceAdjustmentUsd = round2(varianceAdjustmentUsd);
  const grossProfit = round2(salesRevenue - cogs + varianceAdjustmentUsd);
  const grossProfitPct =
    salesRevenue > 0 ? round2((grossProfit / salesRevenue) * 100) : 0;

  const groupMap = new Map<string, PnlExpenseGroup>();
  expenses.forEach((exp) => {
    if (!isExpenseActiveInReports(exp)) return;
    const dateKey = getExpenseDateKey(exp);
    if (dateKey < fromKey || dateKey > toKey) return;

    if (
      departmentFilter &&
      departmentFilter !== 'ALL' &&
      (exp.category || '').trim().toLowerCase() !== departmentFilter.trim().toLowerCase()
    ) {
      return;
    }

    const code = getEffectiveExpenseCode(exp);
    const name = getEffectiveExpenseName(exp);
    const mapKey = `${code}::${name.toLowerCase()}`;
    const existing = groupMap.get(mapKey);
    if (existing) {
      existing.count += 1;
      existing.totalUsd = round2(existing.totalUsd + (Number(exp.amountUsd) || 0));
    } else {
      groupMap.set(mapKey, {
        expenseCode: code,
        expenseName: name,
        category: exp.category || 'Operations',
        count: 1,
        totalUsd: round2(Number(exp.amountUsd) || 0),
      });
    }
  });

  const expenseGroups = Array.from(groupMap.values()).sort((a, b) =>
    a.expenseCode.localeCompare(b.expenseCode)
  );
  const totalExpenses = round2(expenseGroups.reduce((s, g) => s + g.totalUsd, 0));
  const netProfitBeforeTax = round2(grossProfit - totalExpenses);
  const netProfitPct =
    salesRevenue > 0 ? round2((netProfitBeforeTax / salesRevenue) * 100) : 0;

  return {
    dateFrom,
    dateTo,
    department: departmentFilter || 'ALL',
    salesRevenue,
    cogs,
    varianceAdjustmentUsd,
    grossProfit,
    grossProfitPct,
    expenseGroups,
    totalExpenses,
    netProfitBeforeTax,
    netProfitPct,
  };
}

export interface BalanceSheetData {
  asAtDate: string;
  // Assets
  cashOnHand: number;
  bankBalance: number;
  mobileMoneyBalance: number;
  stockAtCost: number;
  customerBalances: number;
  totalAssets: number;
  // Liabilities
  supplierBalances: number;
  unpaidExpensesAccruals: number;
  totalLiabilities: number;
  // Equity
  openingCapital: number;
  netProfitForPeriod: number;
  drawings: number;
  totalEquity: number;
  // Check
  totalLiabilitiesAndEquity: number;
  difference: number;
  isBalanced: boolean;
}

function classifyChannel(method?: string, hintText?: string): 'CASH' | 'BANK' | 'MOBILE' {
  const m = (method || '').toLowerCase();
  const h = (hintText || '').toLowerCase();
  if (m === 'bank' || m === 'bank transfer' || m === 'card' || h.includes('bank') || h.includes('transfer')) {
    return 'BANK';
  }
  if (m === 'mobile money' || m === 'ecocash' || h.includes('ecocash') || h.includes('mobile') || h.includes('innbucks')) {
    return 'MOBILE';
  }
  return 'CASH';
}

export function computeBalanceSheetReport({
  asAtDate,
  products,
  sales,
  customers,
  customerTransactions,
  suppliers,
  grns,
  supplierTransactions,
  stockwalks,
  stockAdjustments,
  departments,
  expenses,
  shopProfile,
}: {
  asAtDate: string;
  products: Product[];
  sales: Sale[];
  customers: Customer[];
  customerTransactions: CustomerTransaction[];
  suppliers: Supplier[];
  grns: GrnRecord[];
  supplierTransactions: SupplierTransaction[];
  stockwalks: StockwalkReport[];
  stockAdjustments: StockAdjustment[];
  departments: Department[];
  expenses: ExpenseRecord[];
  shopProfile: ShopProfile;
}): BalanceSheetData {
  const toKey = asAtDate || getTodayLocalDateKey();

  let cash = Number(shopProfile.openingCashUsd ?? 0);
  let bank = Number(shopProfile.openingBankUsd ?? 0);
  let mobile = Number(shopProfile.openingMobileMoneyUsd ?? 0);

  const addToChannel = (ch: 'CASH' | 'BANK' | 'MOBILE', delta: number) => {
    if (ch === 'BANK') bank += delta;
    else if (ch === 'MOBILE') mobile += delta;
    else cash += delta;
  };

  // 1. Sales tender cashflows up to asAtDate
  sales.forEach((sale) => {
    if (toLocalDateKey(sale.createdAt) > toKey) return;
    sale.tenders.forEach((t) => {
      if (t.method === 'Credit') return;
      addToChannel(classifyChannel(t.method), Number(t.amountUsd) || 0);
    });
    if ((sale.changeUsd || 0) > 0) {
      cash -= Number(sale.changeUsd) || 0;
    }
  });

  // 2. Customer debt payments & advance deposits
  customerTransactions.forEach((tx) => {
    if (toLocalDateKey(tx.createdAt) > toKey) return;
    if (tx.type === 'DEBT_PAYMENT' || tx.type === 'DEPOSIT_TOPUP') {
      addToChannel(classifyChannel(tx.method), Number(tx.amountUsd) || 0);
    }
  });

  // 3. Supplier GRV payments at receipt
  grns.forEach((g) => {
    if (toLocalDateKey(g.createdAt) > toKey) return;
    if ((g.paidUsd || 0) > 0) {
      addToChannel(classifyChannel('Cash', g.paymentReference), -(Number(g.paidUsd) || 0));
    }
  });

  // 4. Supplier debt payments
  supplierTransactions.forEach((tx) => {
    if (toLocalDateKey(tx.createdAt) > toKey) return;
    if (tx.type === 'DEBT_PAYMENT') {
      addToChannel(classifyChannel(tx.method), -(Number(tx.amountUsd) || 0));
    }
  });

  // 5. Paid approved expenses & Unpaid accruals up to asAtDate
  let unpaidExpensesAccruals = 0;
  expenses.forEach((exp) => {
    if (!isExpenseActiveInReports(exp)) return;
    if (getExpenseDateKey(exp) > toKey) return;
    const amt = Number(exp.amountUsd) || 0;
    if (exp.isPaid === false) {
      unpaidExpensesAccruals += amt;
    } else {
      addToChannel(classifyChannel(exp.paymentMethod), -amt);
    }
  });

  const cashOnHand = round2(cash);
  const bankBalance = round2(bank);
  const mobileMoneyBalance = round2(mobile);
  unpaidExpensesAccruals = round2(unpaidExpensesAccruals);

  // 6. Closing Stock at Cost as at toKey
  const stockReport = computeStockReport({
    products,
    sales,
    grns,
    stockwalks,
    stockAdjustments,
    configuredDepartments: departments,
    dateFrom: '0000-01-01',
    dateTo: toKey,
  });
  const stockAtCost = round2(stockReport.totals.closingStockCost);

  // 7. Customer Balances (what customers owe you as at toKey)
  const customerBalances = round2(
    customers.reduce((sum, c) => {
      let owed = Number(c.balanceOwedUsd) || 0;
      sales.forEach((s) => {
        if (s.customerId === c.id && toLocalDateKey(s.createdAt) > toKey) {
          owed -= Number(s.creditChargedUsd) || 0;
        }
      });
      customerTransactions.forEach((tx) => {
        if (tx.customerId === c.id && toLocalDateKey(tx.createdAt) > toKey) {
          if (tx.type === 'DEBT_PAYMENT') owed += Number(tx.amountUsd) || 0;
        }
      });
      return sum + Math.max(0, owed);
    }, 0)
  );

  // 8. Supplier Balances (what you owe suppliers as at toKey)
  const suppSummary = computeSummarisedBalanceReport({
    entityType: 'SUPPLIER',
    customers,
    suppliers,
    sales,
    customerTransactions,
    grns,
    supplierTransactions,
    dateFrom: '0000-01-01',
    dateTo: toKey,
  });
  const supplierBalances = round2(
    suppSummary.rows.reduce((sum, r) => sum + Math.max(0, r.closingBalance), 0)
  );

  // 9. Equity: Opening Capital + Net Profit (from P&L up to toKey) - Drawings
  const pnlUpToDate = computePnlReport({
    sales,
    expenses,
    products,
    dateFrom: '0000-01-01',
    dateTo: toKey,
    departmentFilter: 'ALL',
  });
  const openingCapital = round2(Number(shopProfile.openingCapitalUsd ?? 0));
  const netProfitForPeriod = pnlUpToDate.netProfitBeforeTax;
  const drawings = round2(Number(shopProfile.drawingsUsd ?? 0));

  const totalAssets = round2(
    cashOnHand + bankBalance + mobileMoneyBalance + stockAtCost + customerBalances
  );
  const totalLiabilities = round2(supplierBalances + unpaidExpensesAccruals);
  const totalEquity = round2(openingCapital + netProfitForPeriod - drawings);
  const totalLiabilitiesAndEquity = round2(totalLiabilities + totalEquity);
  const difference = round2(totalAssets - totalLiabilitiesAndEquity);
  const isBalanced = Math.abs(difference) < 0.01;

  return {
    asAtDate: toKey,
    cashOnHand,
    bankBalance,
    mobileMoneyBalance,
    stockAtCost,
    customerBalances,
    totalAssets,
    supplierBalances,
    unpaidExpensesAccruals,
    totalLiabilities,
    openingCapital,
    netProfitForPeriod,
    drawings,
    totalEquity,
    totalLiabilitiesAndEquity,
    difference,
    isBalanced,
  };
}

export interface CashFlowStatementData {
  dateFrom: string;
  dateTo: string;
  department: string;
  openingCashUsd: number;
  openingCashInDrawerUsd: number;
  openingFloatChangeUsd: number;
  cashSalesUsd: number;
  ecoCashSalesUsd: number;
  bankSalesUsd: number;
  creditSalesUsd: number;
  totalSalesUsd: number;
  customerDebtPaidUsd: number;
  totalCashInUsd: number;
  supplierPaymentsUsd: number;
  expensesPaidUsd: number;
  productionWastageUsd: number;
  totalCashOutUsd: number;
  closingCashShouldBeUsd: number;
  cashCountedUsd: number;
  hasClosedEod: boolean;
  differenceUsd: number;
}

/**
 * Single source of truth for BOTH the EOD screen AND the Cash Flow Statement.
 * Ensures `differenceUsd` (Cash Counted - Closing Cash Should Be) is identical across EOD and Cash Flow Statement.
 */
export function computeCashFlowStatement({
  dateFrom,
  dateTo,
  departmentFilter = 'ALL',
  shifts,
  sales,
  customerTransactions,
  grns,
  supplierTransactions,
  expenses,
  productionVariances = [],
  products = [],
}: {
  dateFrom: string;
  dateTo: string;
  departmentFilter?: string;
  shifts: ShiftSession[];
  sales: Sale[];
  customerTransactions: CustomerTransaction[];
  grns: GrnRecord[];
  supplierTransactions: SupplierTransaction[];
  expenses: ExpenseRecord[];
  productionVariances?: ProductionVarianceRecord[];
  products?: Product[];
}): CashFlowStatementData {
  const fromKey = dateFrom || '0000-01-01';
  const toKey = dateTo || '9999-12-31';
  const deptClean = (departmentFilter || 'ALL').trim().toLowerCase();
  const filterByDept = deptClean !== 'all' && deptClean !== '';

  const productDeptMap = new Map<string, string>();
  products.forEach((p) => {
    productDeptMap.set(p.id, (p.category || 'Other').trim().toLowerCase());
  });

  // Shifts in date range (matched by businessDate or local openedAt date)
  const rangeShifts = shifts.filter((sh) => {
    const dk = sh.businessDate || toLocalDateKey(sh.openedAt);
    return dk >= fromKey && dk <= toKey;
  });

  const openingCashInDrawerUsd = round2(
    rangeShifts.reduce(
      (s, sh) => s + (Number(sh.openingCashInDrawerUsd ?? sh.openingFloatUsd) || 0),
      0
    )
  );
  const openingFloatChangeUsd = round2(
    rangeShifts.reduce((s, sh) => s + (Number(sh.floatChangeUsd) || 0), 0)
  );
  const openingCashUsd = round2(
    rangeShifts.reduce((s, sh) => s + (Number(sh.openingFloatUsd) || 0), 0)
  );

  // Sales breakdown
  let cashSalesUsd = 0;
  let ecoCashSalesUsd = 0;
  let bankSalesUsd = 0;
  let creditSalesUsd = 0;
  let totalSalesUsd = 0;

  sales.forEach((sale) => {
    const dk = toLocalDateKey(sale.createdAt);
    if (dk < fromKey || dk > toKey) return;

    let ratio = 1;
    if (filterByDept) {
      const totalItemsVal = sale.items.reduce((s, it) => s + (Number(it.lineTotal) || 0), 0);
      const deptItemsVal = sale.items.reduce((s, it) => {
        const d = productDeptMap.get(it.productId) || 'other';
        return d === deptClean ? s + (Number(it.lineTotal) || 0) : s;
      }, 0);
      if (deptItemsVal <= 0) return;
      ratio = totalItemsVal > 0 ? deptItemsVal / totalItemsVal : 0;
    }

    totalSalesUsd += (Number(sale.totalUsd) || 0) * ratio;
    creditSalesUsd += (Number(sale.creditChargedUsd) || 0) * ratio;

    const changeToDeduct = (Number(sale.changeUsd) || 0) * ratio;
    let changeDeducted = false;
    sale.tenders.forEach((t) => {
      if (t.method === 'Credit') return;
      let amt = (Number(t.amountUsd) || 0) * ratio;
      if (t.method === 'Cash' && !changeDeducted && changeToDeduct > 0) {
        amt = Math.max(0, amt - changeToDeduct);
        changeDeducted = true;
      }
      const ch = classifyChannel(t.method);
      if (ch === 'MOBILE') ecoCashSalesUsd += amt;
      else if (ch === 'BANK') bankSalesUsd += amt;
      else cashSalesUsd += amt;
    });
  });

  // Customer Debt Paid & Deposit Topups in range
  let customerDebtPaidUsd = 0;
  if (!filterByDept) {
    customerTransactions.forEach((tx) => {
      const dk = toLocalDateKey(tx.createdAt);
      if (dk < fromKey || dk > toKey) return;
      if (tx.type === 'DEBT_PAYMENT' || tx.type === 'DEPOSIT_TOPUP') {
        customerDebtPaidUsd += Number(tx.amountUsd) || 0;
      }
    });
  }

  cashSalesUsd = round2(cashSalesUsd);
  ecoCashSalesUsd = round2(ecoCashSalesUsd);
  bankSalesUsd = round2(bankSalesUsd);
  creditSalesUsd = round2(creditSalesUsd);
  totalSalesUsd = round2(totalSalesUsd);
  customerDebtPaidUsd = round2(customerDebtPaidUsd);

  const totalCashInUsd = round2(
    cashSalesUsd + ecoCashSalesUsd + bankSalesUsd + customerDebtPaidUsd
  );

  // Cash OUT: Supplier Payments (GRV paidUsd + Supplier DEBT_PAYMENT)
  let supplierPaymentsUsd = 0;
  grns.forEach((g) => {
    const dk = toLocalDateKey(g.createdAt);
    if (dk < fromKey || dk > toKey) return;
    if ((Number(g.paidUsd) || 0) <= 0) return;
    if (filterByDept) {
      const totalCost = g.items.reduce((s, it) => s + (Number(it.lineTotalUsd) || 0), 0);
      const deptCost = g.items.reduce((s, it) => {
        const d = productDeptMap.get(it.productId) || 'other';
        return d === deptClean ? s + (Number(it.lineTotalUsd) || 0) : s;
      }, 0);
      if (deptCost <= 0) return;
      const ratio = totalCost > 0 ? deptCost / totalCost : 0;
      supplierPaymentsUsd += (Number(g.paidUsd) || 0) * ratio;
    } else {
      supplierPaymentsUsd += Number(g.paidUsd) || 0;
    }
  });

  if (!filterByDept) {
    supplierTransactions.forEach((tx) => {
      const dk = toLocalDateKey(tx.createdAt);
      if (dk < fromKey || dk > toKey) return;
      if (tx.type === 'DEBT_PAYMENT') {
        supplierPaymentsUsd += Number(tx.amountUsd) || 0;
      }
    });
  }

  // Cash OUT: Approved Paid Expenses
  let expensesPaidUsd = 0;
  expenses.forEach((exp) => {
    if (!isExpenseActiveInReports(exp)) return;
    if (exp.isPaid === false) return;
    const dk = getExpenseDateKey(exp);
    if (dk < fromKey || dk > toKey) return;
    if (filterByDept && (exp.category || '').trim().toLowerCase() !== deptClean) return;
    expensesPaidUsd += Number(exp.amountUsd) || 0;
  });

  // Cash OUT: Production Wastage / Negative Cost Variances
  let netProdVarUsd = 0;
  productionVariances.forEach((pv) => {
    const dk = toLocalDateKey(pv.createdAt);
    if (dk < fromKey || dk > toKey) return;
    const d = (pv.department || productDeptMap.get(pv.productId) || 'other').trim().toLowerCase();
    if (filterByDept && d !== deptClean) return;
    netProdVarUsd += Number(pv.costVarianceUsd) || 0;
  });
  const productionWastageUsd = round2(Math.max(0, -netProdVarUsd));

  supplierPaymentsUsd = round2(supplierPaymentsUsd);
  expensesPaidUsd = round2(expensesPaidUsd);
  const totalCashOutUsd = round2(
    supplierPaymentsUsd + expensesPaidUsd + productionWastageUsd
  );

  const closingCashShouldBeUsd = round2(
    openingCashUsd + totalCashInUsd - totalCashOutUsd
  );

  const closedShifts = rangeShifts.filter((sh) => sh.status === 'CLOSED');
  const hasClosedEod = closedShifts.length > 0;
  const cashCountedUsd = hasClosedEod
    ? round2(closedShifts.reduce((s, sh) => s + (Number(sh.closingCountedUsd) || 0), 0))
    : 0;
  const differenceUsd = hasClosedEod
    ? round2(cashCountedUsd - closingCashShouldBeUsd)
    : 0;

  return {
    dateFrom: fromKey === '0000-01-01' ? '' : fromKey,
    dateTo: toKey === '9999-12-31' ? '' : toKey,
    department: departmentFilter || 'ALL',
    openingCashUsd,
    openingCashInDrawerUsd,
    openingFloatChangeUsd,
    cashSalesUsd,
    ecoCashSalesUsd,
    bankSalesUsd,
    creditSalesUsd,
    totalSalesUsd,
    customerDebtPaidUsd,
    totalCashInUsd,
    supplierPaymentsUsd,
    expensesPaidUsd,
    productionWastageUsd,
    totalCashOutUsd,
    closingCashShouldBeUsd,
    cashCountedUsd,
    hasClosedEod,
    differenceUsd,
  };
}
