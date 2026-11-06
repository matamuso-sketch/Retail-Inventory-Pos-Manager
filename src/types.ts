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
    stocktakeEnabled: false,
    aiSuggestionsTier: 'BASIC',
    features: [
      'Up to 150 products in catalog',
      'Point of Sale register & receipt printing',
      'CSV product import (up to 150 items)',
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

export type PaymentMethod = 'CASH' | 'CARD' | 'SPLIT' | 'MOBILE_PAY';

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
  cashTendered?: number;
  changeDue?: number;
  timestamp: string;
  cashierName: string;
  deviceId?: string;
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
