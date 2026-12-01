export type ReportsHubTab =
  | 'RECONCILIATION'
  | 'STOCKWALK'
  | 'PNL'
  | 'EXPENSES'
  | 'VAT'
  | 'BALANCES'
  | 'SUPPLIER_GRV'
  | 'CASH_FLOW'
  | 'CASHIER_SOD_EOD'
  | 'BALANCE'
  | 'EXPENSE_CODES';

export interface ReportCatalogItem {
  id: ReportsHubTab;
  name: string;
  tabLabel: string;
  description: string;
  category: 'Sales' | 'Stock' | 'Financial' | 'Tax' | 'Partners';
}

export const REPORT_CATALOG: ReportCatalogItem[] = [
  {
    id: 'RECONCILIATION',
    name: 'Sales Report',
    tabLabel: 'Sales Report',
    description: 'Daily sales receipts filtered by date, staff user, and department.',
    category: 'Sales',
  },
  {
    id: 'STOCKWALK',
    name: 'Stock Report (Stockwalk)',
    tabLabel: 'Stock Report',
    description: 'Physical stock valuation, variance counts, and movement audit.',
    category: 'Stock',
  },
  {
    id: 'PNL',
    name: 'Profit Report (Profit & Loss)',
    tabLabel: 'Profit Report',
    description: 'Sales revenue, cost of goods sold, gross profit %, and expenses.',
    category: 'Financial',
  },
  {
    id: 'EXPENSES',
    name: 'Expenses Report',
    tabLabel: 'Expenses',
    description: 'Operating expense records, approvals, and category summaries.',
    category: 'Financial',
  },
  {
    id: 'VAT',
    name: 'VAT Report',
    tabLabel: 'VAT Report',
    description: 'Output VAT on sales, input VAT on purchases/GRVs, and net VAT payable.',
    category: 'Tax',
  },
  {
    id: 'BALANCES',
    name: 'Customer Report (Debt & Balances)',
    tabLabel: 'Customer Report',
    description: 'Customer balances, credit invoices, payments, and deposits.',
    category: 'Partners',
  },
  {
    id: 'SUPPLIER_GRV',
    name: 'Supplier Report (GRV & Debt)',
    tabLabel: 'Supplier Report',
    description: 'Supplier purchases, GRVs received, payments, and owed balances.',
    category: 'Partners',
  },
  {
    id: 'CASH_FLOW',
    name: 'Cash Flow Statement',
    tabLabel: 'Cash Flow',
    description: 'Cash in, cash out, drawer counts, and cash reconciliation.',
    category: 'Financial',
  },
  {
    id: 'CASHIER_SOD_EOD',
    name: 'Cashier SOD / EOD Report',
    tabLabel: 'Cashier SOD/EOD',
    description: 'Shift Start-of-Day floats, End-of-Day counts, and over/short variance.',
    category: 'Sales',
  },
  {
    id: 'BALANCE',
    name: 'Balance Sheet',
    tabLabel: 'Balance Sheet',
    description: 'Assets, liabilities, stock valuation, and owner equity snapshot.',
    category: 'Financial',
  },
  {
    id: 'EXPENSE_CODES',
    name: 'Expense Codes Report',
    tabLabel: 'Expense Codes',
    description: 'Manage and review accounting expense codes and categories.',
    category: 'Financial',
  },
];

const VALID_REPORT_IDS = new Set<string>(REPORT_CATALOG.map((r) => r.id));
const REPORTS_VISIBILITY_PREFIX = 'muso_pos_visible_reports_v1';
const LAST_REPORT_TAB_PREFIX = 'muso_pos_last_report_tab_v1';

const REPORT_ID_ALIASES: Record<string, ReportsHubTab> = {
  sales: 'RECONCILIATION',
  sales_report: 'RECONCILIATION',
  reconciliation: 'RECONCILIATION',
  stock: 'STOCKWALK',
  stock_report: 'STOCKWALK',
  stockwalk: 'STOCKWALK',
  profit: 'PNL',
  profit_report: 'PNL',
  pnl: 'PNL',
  expenses: 'EXPENSES',
  expenses_report: 'EXPENSES',
  vat: 'VAT',
  vat_report: 'VAT',
  customer: 'BALANCES',
  customer_report: 'BALANCES',
  balances: 'BALANCES',
  supplier: 'SUPPLIER_GRV',
  supplier_report: 'SUPPLIER_GRV',
  supplier_grv: 'SUPPLIER_GRV',
  cashflow: 'CASH_FLOW',
  cash_flow: 'CASH_FLOW',
  cashier_sod_eod: 'CASHIER_SOD_EOD',
  balancesheet: 'BALANCE',
  balance_sheet: 'BALANCE',
  balance: 'BALANCE',
  expense_codes: 'EXPENSE_CODES',
};

export function normalizeReportId(raw: unknown): ReportsHubTab | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (VALID_REPORT_IDS.has(trimmed)) return trimmed as ReportsHubTab;
  const alias = REPORT_ID_ALIASES[trimmed.toLowerCase()];
  return alias || null;
}

function getStorageKey(shopId?: string): string {
  const cleanId = (shopId || '').trim();
  return cleanId ? `${REPORTS_VISIBILITY_PREFIX}_${cleanId}` : REPORTS_VISIBILITY_PREFIX;
}

function getLastTabStorageKey(shopId?: string): string {
  const cleanId = (shopId || '').trim();
  return cleanId ? `${LAST_REPORT_TAB_PREFIX}_${cleanId}` : LAST_REPORT_TAB_PREFIX;
}

export function loadLastSelectedReportTab(shopId?: string): ReportsHubTab | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw =
      localStorage.getItem(getLastTabStorageKey(shopId)) ??
      localStorage.getItem(getLastTabStorageKey());
    return normalizeReportId(raw);
  } catch {
    return null;
  }
}

export function saveLastSelectedReportTab(tab: ReportsHubTab, shopId?: string): void {
  if (typeof localStorage === 'undefined') return;
  const normalized = normalizeReportId(tab);
  if (!normalized) return;
  try {
    localStorage.setItem(getLastTabStorageKey(shopId), normalized);
    localStorage.setItem(getLastTabStorageKey(), normalized);
  } catch {
    // Ignore storage quota errors
  }
}

export function sanitizeVisibleReportIds(ids?: unknown): ReportsHubTab[] {
  if (!Array.isArray(ids)) return [];
  const seen = new Set<ReportsHubTab>();
  ids.forEach((raw) => {
    const normalized = normalizeReportId(raw);
    if (normalized) {
      seen.add(normalized);
    }
  });
  return Array.from(seen);
}

export function loadVisibleReportsFromStorage(shopId?: string): ReportsHubTab[] | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw =
      localStorage.getItem(getStorageKey(shopId)) ??
      localStorage.getItem(getStorageKey());
    if (raw === null) return null;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    return sanitizeVisibleReportIds(parsed);
  } catch {
    return null;
  }
}

export function saveVisibleReportsToStorage(ids: string[], shopId?: string): void {
  if (typeof localStorage === 'undefined') return;
  const clean = sanitizeVisibleReportIds(ids);
  try {
    const serialized = JSON.stringify(clean);
    localStorage.setItem(getStorageKey(shopId), serialized);
    localStorage.setItem(getStorageKey(), serialized);
  } catch {
    // Ignore storage quota errors
  }
}

export function resolveEnabledReportIds(
  profileVisibleReports?: string[],
  shopId?: string
): ReportsHubTab[] {
  if (Array.isArray(profileVisibleReports)) {
    return sanitizeVisibleReportIds(profileVisibleReports);
  }
  const stored = loadVisibleReportsFromStorage(shopId);
  if (stored !== null) {
    return stored;
  }
  // Default: ALL reports OFF / hidden until user turns them ON in Settings
  return [];
}
