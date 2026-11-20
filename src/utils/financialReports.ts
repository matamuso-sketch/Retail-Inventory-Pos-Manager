import {
  Customer,
  CustomerTransaction,
  Department,
  ExpenseRecord,
  GrnRecord,
  Product,
  Sale,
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
  dateFrom,
  dateTo,
  departmentFilter = 'ALL',
}: {
  sales: Sale[];
  expenses: ExpenseRecord[];
  products: Product[];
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

  salesRevenue = round2(salesRevenue);
  cogs = round2(cogs);
  const grossProfit = round2(salesRevenue - cogs);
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
