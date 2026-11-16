export type CurrencyCode = 'USD' | 'ZiG' | 'ZAR' | 'BWP';

export type PaymentMethod = 'Cash' | 'EcoCash' | 'Bank Transfer' | 'Card' | 'Credit';

export type UserRole = 'ADMIN' | 'MANAGER' | 'CASHIER' | 'STOCK_CLERK';

export type PlanTier = 'TRIAL' | 'STARTER' | 'GROWTH' | 'PRO';

export type BillingCycle = 'MONTHLY' | 'YEARLY';

export type AppTab =
  | 'DASHBOARD'
  | 'POS'
  | 'PRODUCTS'
  | 'ORDERS'
  | 'GRV'
  | 'PARTNERS'
  | 'STOCKWALK'
  | 'SHIFTS'
  | 'REPORTS'
  | 'SYNC'
  | 'SETTINGS';

export interface RolePermissions {
  label: string;
  shortLabel: string;
  description: string;
  canSellPos: boolean;
  canManageProducts: boolean;
  canManageOrders: boolean;
  canManageGrv: boolean;
  canManageCustomers: boolean;
  canManageSuppliers: boolean;
  canDoStockwalk: boolean;
  canViewReports: boolean;
  canManageShifts: boolean;
  canManageSettings: boolean;
  canManageUsers: boolean;
  canDeleteUsers: boolean;
}

export const ROLE_DEFINITIONS: Record<UserRole, RolePermissions> = {
  ADMIN: {
    label: 'Admin (Full Access)',
    shortLabel: 'Admin',
    description: 'Full access to POS, stock, orders, GRV, reports, users, backups, and settings.',
    canSellPos: true,
    canManageProducts: true,
    canManageOrders: true,
    canManageGrv: true,
    canManageCustomers: true,
    canManageSuppliers: true,
    canDoStockwalk: true,
    canViewReports: true,
    canManageShifts: true,
    canManageSettings: true,
    canManageUsers: true,
    canDeleteUsers: true,
  },
  MANAGER: {
    label: 'Manager',
    shortLabel: 'Manager',
    description: 'Sales, Orders, GRV, Products, Reports, and Settings (cannot delete users).',
    canSellPos: true,
    canManageProducts: true,
    canManageOrders: true,
    canManageGrv: true,
    canManageCustomers: true,
    canManageSuppliers: true,
    canDoStockwalk: true,
    canViewReports: true,
    canManageShifts: true,
    canManageSettings: true,
    canManageUsers: true,
    canDeleteUsers: false,
  },
  CASHIER: {
    label: 'Cashier',
    shortLabel: 'Cashier',
    description: 'POS Sales, Receipts, Shifts, and Customer lookup only.',
    canSellPos: true,
    canManageProducts: false,
    canManageOrders: false,
    canManageGrv: false,
    canManageCustomers: true,
    canManageSuppliers: false,
    canDoStockwalk: false,
    canViewReports: false,
    canManageShifts: true,
    canManageSettings: false,
    canManageUsers: false,
    canDeleteUsers: false,
  },
  STOCK_CLERK: {
    label: 'Stock Clerk',
    shortLabel: 'Stock Clerk',
    description: 'Products, Orders, GRV, Stockwalk, and Suppliers only (no Sales, no Settings).',
    canSellPos: false,
    canManageProducts: true,
    canManageOrders: true,
    canManageGrv: true,
    canManageCustomers: false,
    canManageSuppliers: true,
    canDoStockwalk: true,
    canViewReports: false,
    canManageShifts: false,
    canManageSettings: false,
    canManageUsers: false,
    canDeleteUsers: false,
  },
};

export interface TillRegister {
  id: string;
  name: string;
  createdAt: string;
}

export interface ShopProfile {
  shopId: string;
  shopCode: string;
  shopName: string;
  adminName?: string;
  phone: string;
  address: string;
  email: string;
  logoDataUrl: string;
  receiptFooterNote: string;
  securityQuestion?: string;
  securityAnswer?: string;
  currencyRates: Record<CurrencyCode, number>;
  autoBackupDaily: boolean;
  lastAutoBackupAt: string;
}

export interface StaffUser {
  id: string;
  displayName: string;
  phoneOrUsername: string;
  pin: string;
  role: UserRole;
  status: 'ACTIVE' | 'INACTIVE';
  initials: string;
  nextReceiptSeq: number;
  createdAt: string;
  updatedAt: string;
}

export interface Product {
  id: string;
  name: string;
  sku: string;
  barcode: string;
  category: string;
  packSize: number;
  packCost: number;
  unitCost: number;
  sellingPrice: number;
  stockUnits: number;
  reorderLevel: number;
  supplierId: string;
  createdAt: string;
  updatedAt: string;
  updatedBy: string;
}

export interface SaleLineItem {
  productId: string;
  productName: string;
  packSize: number;
  qtyUnits: number;
  unitPrice: number;
  unitCost: number;
  lineTotal: number;
  lineProfit: number;
}

export interface SaleTender {
  method: PaymentMethod;
  currency: CurrencyCode;
  amount: number;
  amountUsd: number;
  reference: string;
}

export interface Sale {
  id: string;
  receiptNumber: string;
  receiptPrefix: string;
  seqNumber: number;
  cashierId: string;
  cashierName: string;
  customerId: string;
  customerName: string;
  items: SaleLineItem[];
  subtotalUsd: number;
  discountUsd: number;
  totalUsd: number;
  tenders: SaleTender[];
  paidUsd: number;
  creditChargedUsd: number;
  depositUsedUsd: number;
  changeUsd: number;
  profitUsd: number;
  shiftId: string;
  createdAt: string;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  email: string;
  address: string;
  creditLimitUsd: number;
  balanceOwedUsd: number;
  advanceDepositUsd: number;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerTransaction {
  id: string;
  customerId: string;
  type: 'CREDIT_SALE' | 'DEBT_PAYMENT' | 'DEPOSIT_TOPUP' | 'DEPOSIT_USE';
  amountUsd: number;
  method: string;
  reference: string;
  note: string;
  recordedBy: string;
  createdAt: string;
}

export interface Supplier {
  id: string;
  name: string;
  phone: string;
  email: string;
  address: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface SupplierTransaction {
  id: string;
  supplierId: string;
  type: 'GRV_CREDIT' | 'DEBT_PAYMENT' | 'ADJUSTMENT';
  amountUsd: number;
  method: string;
  reference: string;
  grnId: string;
  note: string;
  recordedBy: string;
  createdAt: string;
}

export interface PurchaseOrderLine {
  productId: string;
  productName: string;
  packSize: number;
  qtyPacks: number;
  qtyUnits: number;
  packCost: number;
  unitCost: number;
  receivedUnits: number;
}

export interface PurchaseOrder {
  id: string;
  poNumber: string;
  supplierId: string;
  supplierName: string;
  status: 'DRAFT' | 'ORDERED' | 'PARTIAL' | 'RECEIVED';
  items: PurchaseOrderLine[];
  totalCostUsd: number;
  notes: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface GrnLine {
  productId: string;
  productName: string;
  packSize: number;
  qtyPacks: number;
  qtyUnits: number;
  packCost: number;
  unitCost: number;
  lineTotalUsd: number;
}

export interface GrnRecord {
  id: string;
  grnNumber: string;
  poId: string;
  supplierId: string;
  supplierName: string;
  paymentType: 'CASH' | 'CREDIT' | 'PARTIAL';
  paymentReference: string;
  paidUsd: number;
  creditBalanceUsd: number;
  items: GrnLine[];
  totalCostUsd: number;
  receivedBy: string;
  createdAt: string;
}

export interface StockwalkLine {
  productId: string;
  productName: string;
  sku: string;
  category: string;
  packSize: number;
  expectedUnits: number;
  countedUnits: number;
  varianceUnits: number;
  unitCost: number;
  varianceValueUsd: number;
}

export interface StockwalkReport {
  id: string;
  title: string;
  createdBy: string;
  createdAt: string;
  items: StockwalkLine[];
  totalExpectedUnits: number;
  totalCountedUnits: number;
  totalVarianceUnits: number;
  totalVarianceValueUsd: number;
}

export interface ShiftSession {
  id: string;
  cashierId: string;
  cashierName: string;
  openedAt: string;
  closedAt: string;
  openingFloatUsd: number;
  closingCountedUsd: number;
  expectedCashUsd: number;
  salesCount: number;
  salesTotalUsd: number;
  status: 'OPEN' | 'CLOSED';
}

export interface ExpenseRecord {
  id: string;
  title: string;
  category: string;
  amountUsd: number;
  paymentMethod: PaymentMethod;
  note: string;
  recordedBy: string;
  createdAt: string;
}

export interface PendingSyncItem {
  id: string;
  entityType:
    | 'PRODUCT'
    | 'SALE'
    | 'PO'
    | 'GRN'
    | 'CUSTOMER'
    | 'CUSTOMER_TX'
    | 'SUPPLIER'
    | 'SUPPLIER_TX'
    | 'STOCKWALK'
    | 'SHIFT'
    | 'EXPENSE'
    | 'USER'
    | 'SHOP';
  entityId: string;
  action: 'UPSERT' | 'DELETE';
  summary: string;
  updatedAt: string;
}

export interface SyncLogEntry {
  id: string;
  timestamp: string;
  status: 'SYNCED' | 'WARNING' | 'FAILED';
  entityType: string;
  summary: string;
  detail: string;
}

export interface SubscriptionState {
  plan: PlanTier;
  billingCycle?: BillingCycle;
  trialStartedAt: string;
  trialEndsAt: string;
  upgradedAt: string;
  testingUnlocked?: boolean;
  googlePlayProductId?: string;
}

export interface PlanDefinition {
  tier: Exclude<PlanTier, 'TRIAL'>;
  name: string;
  tagline: string;
  priceMonthlyUsd: number;
  priceYearlyUsd: number;
  monthlyProductId: string;
  yearlyProductId: string;
  badge?: string;
  maxTills: number;
  maxUsers: number;
  maxProducts: number | null;
  features: string[];
}

export const PLAN_CATALOG: PlanDefinition[] = [
  {
    tier: 'STARTER',
    name: 'STARTER',
    tagline: 'Perfect for 2 till tuckshop',
    priceMonthlyUsd: 5,
    priceYearlyUsd: 50,
    monthlyProductId: 'muso_pos_starter_monthly',
    yearlyProductId: 'muso_pos_starter_yearly',
    maxTills: 2,
    maxUsers: 3,
    maxProducts: 500,
    features: [
      '2 Till',
      '3 Users',
      '500 Products',
      'Sales + Receipts with your Shop Logo',
      'Works Offline',
    ],
  },
  {
    tier: 'GROWTH',
    name: 'GROWTH',
    tagline: 'Built for growing retail shops',
    priceMonthlyUsd: 10,
    priceYearlyUsd: 100,
    monthlyProductId: 'muso_pos_growth_monthly',
    yearlyProductId: 'muso_pos_growth_yearly',
    badge: 'MOST POPULAR',
    maxTills: 4,
    maxUsers: 6,
    maxProducts: 2000,
    features: [
      '4 Tills',
      '6 Users',
      '2000 Products',
      'Orders + GRV + Backup',
      'Reconciliation per Cashier',
    ],
  },
  {
    tier: 'PRO',
    name: 'PRO',
    tagline: 'For supermarkets & multi-shop',
    priceMonthlyUsd: 20,
    priceYearlyUsd: 200,
    monthlyProductId: 'muso_pos_pro_monthly',
    yearlyProductId: 'muso_pos_pro_yearly',
    maxTills: 10,
    maxUsers: 15,
    maxProducts: null,
    features: [
      '10 Tills & 15 Users',
      'Multi-Shop',
      'All Reports + Stock Valuation',
      'Priority WhatsApp Support: +263719109755',
    ],
  },
];

export const DEFAULT_CATEGORIES = [
  'Groceries',
  'Beverages',
  'Snacks',
  'Personal Care',
  'Household',
  'Hardware',
  'Stationery',
  'Electronics',
  'Other',
];
