// Subscription Levels & Entitlements
export type SubscriptionLevel = 1 | 2 | 3 | 4;

export interface SubscriptionPlan {
  level: SubscriptionLevel;
  name: string;
  tagline: string;
  monthlyPrice: number;
  productLimit: number; // 150 for L1, 500 for L2, 1500 for L3, Infinity for L4
  hasPopUpAds: boolean;
  stocktakeEnabled: boolean;
  aiSuggestionsTier: 'BASIC' | 'ENHANCED' | 'PRO' | 'UNLIMITED';
  features: string[];
  badgeColor: string;
}

export const SUBSCRIPTION_PLANS: Record<SubscriptionLevel, SubscriptionPlan> = {
  1: {
    level: 1,
    name: 'Level 1 - Free Tier',
    tagline: 'Essential store operations for micro-retailers',
    monthlyPrice: 0,
    productLimit: 150,
    hasPopUpAds: true,
    stocktakeEnabled: true,
    aiSuggestionsTier: 'BASIC',
    features: [
      'Up to 150 products in catalog',
      'Point of Sale register & receipt printing',
      'Stockwalk & Stocktake Mode with printable variances',
      'Basic supplier & inventory tracking',
      'Ad-supported reports',
    ],
    badgeColor: 'bg-neutral-800 text-neutral-300 border-neutral-700',
  },
  2: {
    level: 2,
    name: 'Level 2 - Starter Pro',
    tagline: 'Growing shops needing audit control and zero ad interruptions',
    monthlyPrice: 5.0,
    productLimit: 500,
    hasPopUpAds: false,
    stocktakeEnabled: true,
    aiSuggestionsTier: 'ENHANCED',
    features: [
      'Up to 500 products in catalog',
      'All pop-up ads completely removed',
      'Full Stocktake audits & barcode count reconciliation',
      'Goods Received Voucher (GRV) with cashflow movement',
      'Standard AI restocking suggestions',
    ],
    badgeColor: 'bg-emerald-950 text-emerald-300 border-emerald-700',
  },
  3: {
    level: 3,
    name: 'Level 3 - Growth Merchant',
    tagline: 'High-volume merchants with multi-category inventories',
    monthlyPrice: 10.0,
    productLimit: 1500,
    hasPopUpAds: false,
    stocktakeEnabled: true,
    aiSuggestionsTier: 'PRO',
    features: [
      'Up to 1,500 products in catalog',
      'No pop-up ads anywhere',
      'Stocktake audit sessions with certificates',
      'Advanced cashflow analytics & supplier expense ledger',
      'AI margin optimization & deadstock alerts',
      'Priority multi-device sync',
    ],
    badgeColor: 'bg-sky-950 text-sky-300 border-sky-700',
  },
  4: {
    level: 4,
    name: 'Level 4 - Enterprise & Multi-Store',
    tagline: 'Unlimited catalog scale, full AI autonomy & zero ads',
    monthlyPrice: 20.0,
    productLimit: 999999, // Unlimited
    hasPopUpAds: false,
    stocktakeEnabled: true,
    aiSuggestionsTier: 'UNLIMITED',
    features: [
      'Unlimited products (no catalog cap)',
      'All pop-up ads removed permanently',
      'Full suite: POS, Audits, GRV, Cashflow, Multi-device',
      'Gemini AI Autonomous Store Advisor & Forecasting',
      'Real-time multi-terminal cloud sync across internet',
      'Custom CSV bulk imports without product throttling',
      '24/7 Priority system capability',
    ],
    badgeColor: 'bg-amber-950 text-amber-300 border-amber-600',
  },
};

// Retail Core Types
export interface Product {
  id: string;
  name: string;
  sku: string;
  barcode: string;
  category: string;
  costPrice: number;
  sellingPrice: number;
  stock: number;
  minThreshold: number;
  supplierId?: string;
  supplierName?: string;
  unit?: string;
  description?: string;
  updatedAt?: string;
}

export interface Supplier {
  id: string;
  name: string;
  contactPerson: string;
  email: string;
  phone: string;
  address: string;
  paymentTerms: string;
}

export type POStatus = 'DRAFT' | 'ISSUED' | 'FULFILLED' | 'CANCELLED';

export interface POItem {
  productId: string;
  productName: string;
  sku: string;
  orderedQty: number;
  receivedQty: number;
  unitCost: number;
  totalCost: number;
}

export interface PurchaseOrder {
  id: string;
  poNumber: string;
  supplierId: string;
  supplierName: string;
  items: POItem[];
  totalAmount: number;
  status: POStatus;
  orderDate: string;
  expectedDate?: string;
  notes?: string;
}

export type GRNStatus = 'PENDING_INSPECTION' | 'APPROVED' | 'REJECTED';
export type GRNPaymentMethod = 'CASH' | 'BANK_TRANSFER' | 'CARD' | 'CREDIT_TERMS';
export type GRNPaymentStatus = 'PAID' | 'UNPAID' | 'PARTIALLY_PAID';

export interface GRNItem {
  productId: string;
  productName: string;
  sku: string;
  receivedQty: number;
  acceptedQty: number;
  rejectedQty: number;
  unitCost: number;
  totalCost: number;
  rejectionReason?: string;
  updateProductPrice?: boolean;
  newSellingPrice?: number;
}

export interface GoodsReceivedNote {
  id: string;
  grnNumber: string;
  poId?: string;
  poNumber?: string;
  supplierId: string;
  supplierName: string;
  supplierInvoiceNumber: string;
  receivedDate: string;
  receivedBy: string;
  items: GRNItem[];
  totalAcceptedValue: number;
  status: GRNStatus;
  notes?: string;
  paymentMethod?: GRNPaymentMethod;
  paymentStatus?: GRNPaymentStatus;
  paymentDate?: string;
  paymentReference?: string;
  affectCashFlow?: boolean;
  cashDisbursed?: number;
  cashExpenseId?: string;
}

export type PaymentMethod =
  | 'CASH'
  | 'CARD'
  | 'MOBILE_PAY'
  | 'BANK_TRANSFER'
  | 'SPLIT'
  | 'STORE_CREDIT'
  | 'CHECK';

export type CurrencyCode = 'USD' | 'ZiG' | 'ZAR' | 'BWP' | 'EUR' | 'GBP';

export interface ExchangeRate {
  code: CurrencyCode;
  name: string;
  symbol: string;
  rate: number; // units per 1 USD (e.g. 1 USD = 27.50 ZiG, 1 USD = 18.25 ZAR)
  isBase?: boolean;
  updatedAt?: string;
}

export interface SplitTender {
  method: 'CASH' | 'CARD' | 'MOBILE_PAY' | 'BANK_TRANSFER' | 'STORE_CREDIT' | 'CHECK';
  amount: number; // amount in base currency (USD)
  currency?: CurrencyCode;
  currencyAmount?: number;
  exchangeRate?: number;
  reference?: string;
}

export interface CartItem {
  product: Product;
  quantity: number;
  unitPrice: number;
  total: number;
  notes?: string;
}

export interface Transaction {
  id: string;
  receiptNumber: string;
  items: {
    productId: string;
    productName: string;
    quantity: number;
    unitPrice: number;
    total: number;
  }[];
  subtotal: number;
  tax: number;
  discount: number;
  total: number;
  paymentMethod: PaymentMethod;
  splitDetails?: SplitTender[];
  paymentReference?: string;
  paymentProvider?: string; // e.g. EcoCash USD, EcoCash ZiG, Apple Pay, Visa, Mastercard
  cashTendered?: number;
  changeDue?: number;
  currency?: CurrencyCode;
  exchangeRate?: number;
  tenderedCurrencyAmount?: number;
  changeDueInCurrency?: number;
  customerId?: string;
  customerName?: string;
  creditUsed?: number;
  timestamp: string;
  cashierName: string;
  deviceId?: string;
  type?: 'SALE' | 'REFUND';
  refundedFromTxId?: string;
  refundReason?: string;
  shiftId?: string;
}

export type StockMovementType =
  | 'SALE'
  | 'GRN_RECEIPT'
  | 'PURCHASE_RECEIPT'
  | 'ADJUSTMENT_ADD'
  | 'ADJUSTMENT_SUB'
  | 'DAMAGE_WRITE_OFF'
  | 'STOCKTAKE_AUDIT'
  | 'CSV_IMPORT';

export interface StockMovement {
  id: string;
  productId: string;
  productName: string;
  sku: string;
  barcode: string;
  type: StockMovementType;
  quantityChange: number;
  previousStock: number;
  newStock: number;
  referenceId?: string;
  referenceType?: 'TRANSACTION' | 'GRN' | 'STOCKTAKE' | 'MANUAL' | 'CSV';
  timestamp: string;
  notes?: string;
  user: string;
}

export type ExpenseCategory =
  | 'RENT_LEASE'
  | 'UTILITIES'
  | 'PAYROLL_WAGES'
  | 'PACKAGING_SUPPLIES'
  | 'SOFTWARE_SUBSCRIPTIONS'
  | 'SOFTWARE_SUBSCRIPTION'
  | 'MAINTENANCE_REPAIRS'
  | 'MARKETING_ADS'
  | 'INSURANCE_FEES'
  | 'LOGISTICS_FREIGHT'
  | 'SHIPPING_FREIGHT'
  | 'STORE_SUPPLIES'
  | 'DAMAGED_GOODS_WRITE_OFF'
  | 'SUPPLIER_INVENTORY_PAYMENT'
  | 'TAXES_LICENSES'
  | 'MISCELLANEOUS';

export type ExpensePaymentMethod = 'CASH' | 'BANK_TRANSFER' | 'CARD' | 'CHECK' | 'DIRECT_DEBIT';

export interface Expense {
  id: string;
  expenseNumber: string;
  title: string;
  category: ExpenseCategory;
  amount: number;
  date: string;
  paymentMethod: ExpensePaymentMethod;
  paidTo: string;
  referenceNumber?: string;
  taxDeductible?: boolean;
  recordedBy?: string;
  notes?: string;
  shiftId?: string;
}

export interface StocktakeItem {
  productId: string;
  productName: string;
  sku: string;
  barcode: string;
  systemStock: number;
  countedStock: number;
  varianceQty: number;
  unitCost: number;
  varianceValue: number;
  notes?: string;
}

export interface StocktakeSession {
  id: string;
  sessionNumber: string;
  title: string;
  startedAt: string;
  completedAt?: string;
  status: 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
  items: StocktakeItem[];
  totalVarianceCount: number;
  totalVarianceValue: number;
  auditorName: string;
  scope: string;
}

export interface ConnectedDevice {
  id: string;
  name: string;
  deviceType: 'POS_REGISTER' | 'INVENTORY_TABLET' | 'BACKOFFICE_PC' | 'MOBILE_SCANNER';
  cashierName?: string;
  userEmail?: string;
  lastSeen: string;
  isOnline: boolean;
}

// AI Suggestions & Insights
export type AISuggestionType =
  | 'RESTOCK_ALERT'
  | 'MARGIN_OPTIMIZATION'
  | 'DEADSTOCK_WARNING'
  | 'SALES_SPIKE_FORECAST'
  | 'PRICING_OPPORTUNITY'
  | 'BUNDLE_PROMO';

export interface AISuggestion {
  id: string;
  type: AISuggestionType;
  title: string;
  description: string;
  reasoning: string;
  productId?: string;
  productName?: string;
  currentStock?: number;
  recommendedStock?: number;
  currentPrice?: number;
  recommendedPrice?: number;
  estimatedImpact: string; // e.g. "+$145/month margin" or "Prevents $420 stockout"
  confidence: number; // 0 - 100
  actionLabel?: string;
  category?: string;
}

// Credit Customers & Cash Advance Deposits
export interface Customer {
  id: string;
  name: string;
  phone: string;
  email?: string;
  address?: string;
  advanceBalance: number; // Positive = Customer has cash paid in advance / store deposit
  creditLimit: number; // Maximum negative credit allowed (0 if prepayment only)
  notes?: string;
  createdAt: string;
  updatedAt?: string;
}

export type DepositPaymentMethod = 'CASH' | 'CARD' | 'BANK_TRANSFER' | 'CHECK' | 'MOBILE_PAY';

export interface CustomerDeposit {
  id: string;
  depositNumber: string; // e.g. ADV-2026-0001
  customerId: string;
  customerName: string;
  customerPhone?: string;
  amount: number;
  paymentMethod: DepositPaymentMethod;
  date: string;
  receivedBy: string;
  referenceNumber?: string; // Voucher #, Check #, Card Auth #
  notes?: string;
  previousBalance: number;
  newBalance: number;
  affectCashFlow: boolean;
}

// User Access Levels & Granular Permissions
export type AccessLevel = 'ADMIN' | 'MANAGER' | 'CASHIER_POS' | 'VIEW_ONLY_REPORTS';

export interface UserPermissions {
  accessPos: boolean;
  accessInventory: boolean;
  accessReports: boolean;
  accessStockwalkExcel: boolean;
  canRefund: boolean;
  canSeeCostProfit: boolean;
  canManageUsers: boolean;
}

export const PERMISSION_LABELS: {
  key: keyof UserPermissions;
  label: string;
  description: string;
}[] = [
  {
    key: 'accessPos',
    label: 'Access POS',
    description: 'Open POS Register, process sales, and manage Start/End of Day shifts',
  },
  {
    key: 'accessInventory',
    label: 'Access Inventory',
    description: 'View & manage catalog, Purchase Orders, GRVs, and Barcode station',
  },
  {
    key: 'accessReports',
    label: 'Access Reports',
    description: 'View Cash Flow, Trading P&L, Balance Sheet, and Expenses Valuation',
  },
  {
    key: 'accessStockwalkExcel',
    label: 'Access Stockwalk Excel Export',
    description: 'Run Stockwalk audits and download/export Stockwalk Excel spreadsheets',
  },
  {
    key: 'canRefund',
    label: 'Can Refund',
    description: 'Issue customer refunds & returns on the POS Register',
  },
  {
    key: 'canSeeCostProfit',
    label: 'Can See Cost Price/Profit',
    description: 'View product cost prices, margins, gross profit, and net profit metrics',
  },
  {
    key: 'canManageUsers',
    label: 'Can Manage Users',
    description: 'Add store users, assign PINs & roles, and toggle granular permissions',
  },
];

export const ROLE_DEFINITIONS: Record<
  AccessLevel,
  {
    name: string;
    badgeLabel: string;
    badgeColor: string;
    description: string;
    permissions: UserPermissions;
  }
> = {
  ADMIN: {
    name: 'Admin',
    badgeLabel: 'Admin',
    badgeColor: 'bg-purple-950 text-purple-300 border-purple-800',
    description: 'Full unrestricted system control over users, permissions, financials, shifts, and inventory.',
    permissions: {
      accessPos: true,
      accessInventory: true,
      accessReports: true,
      accessStockwalkExcel: true,
      canRefund: true,
      canSeeCostProfit: true,
      canManageUsers: true,
    },
  },
  MANAGER: {
    name: 'Manager',
    badgeLabel: 'Manager',
    badgeColor: 'bg-blue-950 text-blue-300 border-blue-800',
    description: 'Operations supervisor with shift Z-Read approval, refunds, inventory, stockwalk, and reporting.',
    permissions: {
      accessPos: true,
      accessInventory: true,
      accessReports: true,
      accessStockwalkExcel: true,
      canRefund: true,
      canSeeCostProfit: true,
      canManageUsers: false,
    },
  },
  CASHIER_POS: {
    name: 'Cashier POS-Only',
    badgeLabel: 'Cashier POS-Only',
    badgeColor: 'bg-emerald-950 text-emerald-300 border-emerald-800',
    description: 'Front-desk POS register operator for checkout, Start of Day, and End of Day Z-Read submission.',
    permissions: {
      accessPos: true,
      accessInventory: false,
      accessReports: false,
      accessStockwalkExcel: false,
      canRefund: false,
      canSeeCostProfit: false,
      canManageUsers: false,
    },
  },
  VIEW_ONLY_REPORTS: {
    name: 'View-Only Reports',
    badgeLabel: 'View-Only Reports',
    badgeColor: 'bg-amber-950 text-amber-300 border-amber-800',
    description: 'Read-only access to financial reports, Stockwalk Excel exports, and profit/cost analytics.',
    permissions: {
      accessPos: false,
      accessInventory: false,
      accessReports: true,
      accessStockwalkExcel: true,
      canRefund: false,
      canSeeCostProfit: true,
      canManageUsers: false,
    },
  },
};

export interface StoreUser {
  id: string;
  email: string;
  displayName: string; // Name
  pin: string; // 4-digit PIN
  role: AccessLevel;
  permissions: UserPermissions;
  phone?: string;
  employeeCode?: string;
  status: 'ACTIVE' | 'SUSPENDED';
  createdAt: string;
  updatedAt?: string;
  createdBy?: string;
  notes?: string;
  lastLogin?: string;
}

// Start of Day & End of Day Z-Read Shift Session
export type ShiftStatus = 'OPEN' | 'PENDING_APPROVAL' | 'APPROVED';

export interface ShiftSession {
  id: string;
  shiftNumber: string; // e.g. ZRD-2026-0001
  tillName: string;
  cashierId: string;
  cashierName: string;
  status: ShiftStatus;
  startedAt: string;
  submittedAt?: string;
  approvedAt?: string;
  approvedBy?: string;
  approvedById?: string;

  // Start of Day Opening Balances
  openingCashFloat: number;
  openingEcoCash: number;
  openingCard: number;
  openingBank: number;

  // Calculated Shift Totals (populated live & locked on submit)
  cashSales: number;
  cashRefunds: number;
  cashExpenses: number;
  expectedCash: number; // openingCashFloat + cashSales - cashRefunds - cashExpenses

  ecoCashSales: number;
  ecoCashRefunds: number;
  expectedEcoCash: number; // openingEcoCash + ecoCashSales - ecoCashRefunds

  cardSales: number;
  cardRefunds: number;
  expectedCard: number; // openingCard + cardSales - cardRefunds

  bankSales: number;
  bankExpenses: number;
  expectedBank: number; // openingBank + bankSales - bankExpenses

  creditSales: number;
  checkSales: number;
  totalGrossSales: number;
  totalRefunds: number;
  transactionCount: number;
  refundCount: number;

  // Counted / Actual Balances entered by Cashier at End of Day
  countedCashAtHand?: number;
  actualEcoCash?: number;
  actualCard?: number;
  actualBank?: number;

  // Variances (Actual - Expected)
  cashVariance?: number;
  ecoCashVariance?: number;
  cardVariance?: number;
  bankVariance?: number;
  totalVariance?: number;

  cashierNotes?: string;
  managerNotes?: string;
}



