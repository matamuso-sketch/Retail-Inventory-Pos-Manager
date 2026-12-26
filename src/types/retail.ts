export const IS_PLAY_STORE_BUILD = true;

export type CurrencyCode = 'USD' | 'ZiG' | 'ZAR' | 'BWP';

export type PaymentMethod = 'Cash' | 'EcoCash' | 'Bank Transfer' | 'Card' | 'Credit';

export type UserRole = 'ADMIN' | 'MANAGER' | 'CASHIER' | 'STOCK_CLERK';

export type LoginMode = 'pos' | 'backoffice';

export type PlanTier = 'TRIAL' | 'STARTER' | 'GROWTH' | 'PRO';

export type BillingCycle = 'MONTHLY' | 'YEARLY';

export type AppTab =
  | 'DASHBOARD'
  | 'POS'
  | 'PRODUCTS'
  | 'ORDERS'
  | 'GRV'
  | 'PARTNERS'
  | 'PROMOTIONS'
  | 'QUOTATIONS'
  | 'PRODUCTION'
  | 'STOCKTAKE'
  | 'STOCKWALK'
  | 'SHIFTS'
  | 'EXPENSES'
  | 'COMMISSION'
  | 'REPORTS'
  | 'SYNC'
  | 'SETTINGS';

export type PresetUomUnit =
  | 'Pcs'
  | 'Kgs'
  | 'Litres'
  | 'Grams'
  | 'Millilitres'
  | 'Metres'
  | 'Packs'
  | 'Boxes'
  | 'Each'
  | 'Bottles'
  | 'Bags'
  | 'Units'
  | 'KG'
  | 'Cartons';

export type UomUnitType = PresetUomUnit | (string & {});

export interface ProductSellingUnit {
  id: string;
  unitName: UomUnitType;
  conversionFactor: number;
  sellingPrice: number;
  barcode?: string;
}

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
  canApprovePromotions: boolean;
  canAddExpenses: boolean;
  canApproveExpenses: boolean;
}

export const ROLE_DEFINITIONS: Record<UserRole, RolePermissions> = {
  ADMIN: {
    label: 'Admin (Full Access)',
    shortLabel: 'Admin',
    description:
      'Full access to POS, stock, orders, GRV, promotions/expenses approval, P&L, Balance Sheet, users, backups, and settings.',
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
    canApprovePromotions: true,
    canAddExpenses: true,
    canApproveExpenses: true,
  },
  MANAGER: {
    label: 'Manager',
    shortLabel: 'Manager',
    description:
      'Sales, Orders, GRV, Products, Approve Promotions/Expenses, Reports, P&L, and Settings (cannot delete users).',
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
    canApprovePromotions: true,
    canAddExpenses: true,
    canApproveExpenses: true,
  },
  CASHIER: {
    label: 'Cashier',
    shortLabel: 'Cashier',
    description: 'POS Sales, Receipts, Quotations, Shifts, and Customer lookup only (cannot approve discounts/expenses).',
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
    canApprovePromotions: false,
    canAddExpenses: true,
    canApproveExpenses: false,
  },
  STOCK_CLERK: {
    label: 'Stock Clerk',
    shortLabel: 'Stock Clerk',
    description:
      'Products, Orders, GRV, Stocktake, Suppliers, and Expense Requests (no Sales, no Settings, cannot approve discounts/expenses).',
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
    canApprovePromotions: false,
    canAddExpenses: true,
    canApproveExpenses: false,
  },
};

export interface TillRegister {
  id: string;
  name: string;
  createdAt: string;
}

export type ShopType =
  | 'Shop'
  | 'Tuckshop'
  | 'Butchery'
  | 'Bakery'
  | 'Hardware'
  | 'Salon'
  | 'Vendor';

export const SHOP_TYPES: ShopType[] = [
  'Shop',
  'Tuckshop',
  'Butchery',
  'Bakery',
  'Hardware',
  'Salon',
  'Vendor',
];

export interface ShopProfile {
  shopId: string;
  shopCode: string;
  shopName: string;
  shopType?: ShopType;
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
  expenseApprovalMode?: 'ALL' | 'ABOVE_LIMIT';
  expenseApprovalLimitUsd?: number;
  openingCapitalUsd?: number;
  openingCashUsd?: number;
  openingBankUsd?: number;
  openingMobileMoneyUsd?: number;
  drawingsUsd?: number;
  openingBalancesLocked?: boolean;
  openingBalancesLockedBy?: string;
  openingBalancesLockedByRole?: UserRole;
  openingBalancesLockedAt?: string;
  openingBalancesUnlockedAt?: string;
  openingBalancesUnlockedBy?: string;
  allowNegativeStock?: boolean;
  visibleReports?: string[];
}

export interface StaffUser {
  id: string;
  displayName: string;
  phoneOrUsername: string;
  pin: string;
  role: UserRole;
  canApprovePromotions?: boolean;
  canAddExpenses?: boolean;
  canApproveExpenses?: boolean;
  status: 'ACTIVE' | 'INACTIVE';
  initials: string;
  nextReceiptSeq: number;
  createdAt: string;
  updatedAt: string;
}

export interface SubDepartment {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
}

export interface Department {
  id: string;
  name: string;
  subDepartments: SubDepartment[];
  createdAt: string;
  updatedAt: string;
}

export interface ProductSupplierLink {
  supplierId: string;
  isPrimary?: boolean;
  costPrice?: number;
  supplierProductCode?: string;
}

export interface Product {
  id: string;
  name: string;
  sku: string;
  barcode: string;
  category: string;
  departmentId?: string;
  subCategory?: string;
  subDepartmentId?: string;
  packSize: number;
  packCost: number;
  unitCost: number;
  sellingPrice: number;
  stockUnits: number;
  reorderLevel: number;
  supplierId: string;
  supplierLinks?: ProductSupplierLink[];
  baseUnit?: UomUnitType;
  sellingUnits?: ProductSellingUnit[];
  photoDataUrl?: string;
  createdAt: string;
  updatedAt: string;
  updatedBy: string;
}

export interface SaleLineItem {
  productId: string;
  productName: string;
  packSize: number;
  qtyUnits: number;
  unitName?: UomUnitType;
  conversionFactor?: number;
  displayQty?: number;
  unitPrice: number;
  originalUnitPrice?: number;
  promoName?: string;
  discountType?: 'AMOUNT' | 'PERCENT';
  discountValue?: number;
  lineDiscountUsd?: number;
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
  cartDiscountType?: 'AMOUNT' | 'PERCENT';
  cartDiscountValue?: number;
  discountUsd: number;
  vatUsd?: number;
  totalUsd: number;
  tenders: SaleTender[];
  paidUsd: number;
  creditChargedUsd: number;
  depositUsedUsd: number;
  changeUsd: number;
  profitUsd: number;
  discountApprovedBy?: string;
  discountApprovedById?: string;
  note?: string;
  noteEditedBy?: string;
  noteEditedAt?: string;
  shopId?: string;
  tillId?: string;
  tillName?: string;
  shiftId: string;
  createdAt: string;
}

export interface PosHeldCart {
  id: string;
  tillId?: string;
  tillName?: string;
  cashierId: string;
  cashierName: string;
  customerId: string;
  customerName: string;
  items: Array<{
    productId: string;
    selectedUnitId: string;
    displayQty: number;
    manualDiscountType: 'AMOUNT' | 'PERCENT';
    manualDiscountInput: string;
  }>;
  cartDiscountType: 'AMOUNT' | 'PERCENT';
  cartDiscountInput: string;
  note: string;
  createdAt: string;
}

export type PromotionType = 'PERCENT_DISCOUNT' | 'FIXED_PRICE' | 'BUY_X_GET_Y';
export type PromotionStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'EXPIRED';

export interface Promotion {
  id: string;
  name: string;
  productIds: string[];
  departmentFilter?: string;
  subDepartmentFilter?: string;
  type: PromotionType;
  discountValue: number;
  buyQty?: number;
  getQty?: number;
  dateFrom: string;
  dateTo: string;
  status: PromotionStatus;
  createdByUserId: string;
  createdByName: string;
  approvedByUserId?: string;
  approvedByName?: string;
  approvedAt?: string;
  rejectionReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface HeldDiscountSale {
  id: string;
  status: 'WAITING_DISCOUNT_APPROVAL' | 'REJECTED';
  cashierId: string;
  cashierName: string;
  customerId: string;
  customerName: string;
  items: SaleLineItem[];
  subtotalUsd: number;
  cartDiscountType?: 'AMOUNT' | 'PERCENT';
  cartDiscountValue?: number;
  cartDiscountUsd: number;
  totalDiscountUsd: number;
  vatUsd?: number;
  totalUsd: number;
  tenders: SaleTender[];
  creditChargedUsd: number;
  depositUsedUsd: number;
  note?: string;
  createdAt: string;
  updatedAt: string;
}

export type QuotationStatus =
  | 'DRAFT'
  | 'SENT'
  | 'ACCEPTED'
  | 'REJECTED'
  | 'EXPIRED'
  | 'CONVERTED';

export interface QuotationLineItem {
  productId: string;
  productName: string;
  unitName: UomUnitType;
  conversionFactor: number;
  qty: number;
  qtyUnits: number;
  unitPrice: number;
  discountUsd: number;
  unitCost: number;
  lineTotal: number;
  grossProfitPct: number;
}

export interface Quotation {
  id: string;
  quotationNumber: string;
  referenceNumber: string;
  customerId: string;
  customerName: string;
  customerPhone?: string;
  date: string;
  validUntil: string;
  status: QuotationStatus;
  items: QuotationLineItem[];
  subtotalUsd: number;
  discountTotalUsd: number;
  totalUsd: number;
  notes: string;
  convertedSaleId?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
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
  type:
    | 'CREDIT_SALE'
    | 'DEBT_PAYMENT'
    | 'DEPOSIT_TOPUP'
    | 'DEPOSIT_USE'
    | 'CREDIT_NOTE'
    | 'RETURN';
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
  type: 'GRV_CREDIT' | 'DEBT_PAYMENT' | 'ADJUSTMENT' | 'CREDIT_NOTE' | 'RETURN';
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
  unitName?: UomUnitType;
  conversionFactor?: number;
  displayQty?: number;
  packCost: number;
  unitCost: number;
  sellingPrice?: number;
  discountType?: 'AMOUNT' | 'PERCENT';
  discountValue?: number;
  lineDiscountUsd?: number;
  netLineTotalUsd?: number;
  receivedUnits: number;
}

export interface PurchaseOrder {
  id: string;
  poNumber: string;
  invoiceNumber?: string;
  referenceNumber?: string;
  supplierId: string;
  supplierName: string;
  status: 'DRAFT' | 'SENT' | 'PENDING' | 'PARTIAL' | 'RECEIVED' | 'ORDERED' | 'CANCELLED';
  items: PurchaseOrderLine[];
  subtotalUsd?: number;
  discountType?: 'AMOUNT' | 'PERCENT';
  discountValue?: number;
  discountUsd?: number;
  vatUsd?: number;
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
  unitName?: UomUnitType;
  conversionFactor?: number;
  displayQty?: number;
  packCost: number;
  unitCost: number;
  markupPct?: number;
  sellingPrice?: number;
  lineTotalUsd: number;
}

export interface GrnRecord {
  id: string;
  grnNumber: string;
  poId: string;
  invoiceNumber?: string;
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
  subCategory?: string;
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
  appliedToInventory?: boolean;
}

export interface StockAdjustment {
  id: string;
  productId: string;
  productName: string;
  category: string;
  subCategory?: string;
  qtyDeltaUnits: number;
  unitCost: number;
  valueUsd: number;
  reason: string;
  source?: 'MANUAL' | 'PRODUCTION' | 'STOCKTAKE';
  batchId?: string;
  recordedBy: string;
  createdAt: string;
}

export interface ProductionIngredient {
  productId: string;
  productName: string;
  baseUnit: UomUnitType;
  qtyPerUnit: number;
  unitCostAtSave: number;
}

export interface ProductionRecipe {
  id: string;
  name: string;
  finishedProductId: string;
  department: string;
  sellPrice: number;
  standardUnitCost: number;
  ingredients: ProductionIngredient[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProductionBatch {
  id: string;
  recipeId: string;
  recipeName: string;
  finishedProductId: string;
  finishedProductName: string;
  department: string;
  qtyMade: number;
  standardUnitCost: number;
  actualUnitCost: number;
  totalStandardCostUsd: number;
  totalActualCostUsd: number;
  varianceCostUsd: number;
  sellPriceAtProduction: number;
  priceScope?: 'THIS_BATCH' | 'ALL_STOCK';
  ingredientsUsed: Array<{
    productId: string;
    productName: string;
    department: string;
    qtyUsed: number;
    unitCost: number;
    totalCostUsd: number;
  }>;
  madeBy: string;
  createdAt: string;
}

export type ProductionVarianceReason =
  | 'Production Variance'
  | 'Wastage'
  | 'Breakage'
  | 'Spillage'
  | 'Theft'
  | 'Extra Used'
  | 'Counting Error';

export interface ProductionVarianceRecord {
  id: string;
  batchId?: string;
  recipeName?: string;
  productId: string;
  productName: string;
  department: string;
  subDepartment?: string;
  qtyVariance: number;
  costVarianceUsd: number;
  reason: ProductionVarianceReason;
  notes?: string;
  recordedBy: string;
  createdAt: string;
}

export interface ShiftSession {
  id: string;
  shopId?: string;
  tillId?: string;
  tillName?: string;
  businessDate?: string;
  cashierId: string;
  cashierName: string;
  openedAt: string;
  closedAt: string;
  closedBy?: string;
  openingCashInDrawerUsd?: number;
  floatChangeUsd?: number;
  openingFloatUsd: number;
  closingCountedUsd: number;
  expectedCashUsd: number;
  expectedClosingCashUsd?: number;
  shortageReason?: string;
  salesCount: number;
  salesTotalUsd: number;
  status: 'OPEN' | 'CLOSED';
}

export type ExpensePaymentMethod = PaymentMethod | 'Bank' | 'Mobile Money';
export type ExpenseApprovalStatus = 'APPROVED' | 'PENDING' | 'REJECTED' | 'VOIDED';

export interface ExpenseCode {
  id: string;
  code: string;
  name: string;
  category: string;
  createdAt: string;
  updatedAt: string;
}

export interface ExpenseRecord {
  id: string;
  expenseCodeId?: string;
  expenseCode?: string;
  expenseName?: string;
  title: string;
  category: string;
  date?: string;
  amountUsd: number;
  paymentMethod: ExpensePaymentMethod;
  isPaid?: boolean;
  supplierOrPayee?: string;
  referenceNumber?: string;
  note: string;
  attachmentDataUrl?: string;
  approvalStatus?: ExpenseApprovalStatus;
  approvedBy?: string;
  approvedById?: string;
  approvedAt?: string;
  rejectedBy?: string;
  rejectedById?: string;
  rejectedAt?: string;
  rejectionReason?: string;
  voidedBy?: string;
  voidedById?: string;
  voidedAt?: string;
  voidReason?: string;
  recordedBy: string;
  recordedById?: string;
  createdAt: string;
  updatedAt?: string;
}

export type AppNotificationType =
  | 'EXPENSE_REQUEST'
  | 'EXPENSE_APPROVED'
  | 'EXPENSE_REJECTED'
  | 'EXPENSE_VOIDED';

export interface AppNotification {
  id: string;
  type: AppNotificationType;
  title: string;
  message: string;
  expenseId?: string;
  targetUserIds?: string[];
  forApprovers?: boolean;
  readByUserIds: string[];
  createdByName?: string;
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
    | 'STOCK_ADJUSTMENT'
    | 'SHIFT'
    | 'EXPENSE'
    | 'EXPENSE_CODE'
    | 'DEPARTMENT'
    | 'PROMOTION'
    | 'QUOTATION'
    | 'HELD_SALE'
    | 'RECIPE'
    | 'PRODUCTION'
    | 'VARIANCE'
    | 'COMMISSION_SELLER'
    | 'COMMISSION_DISPATCH'
    | 'BALANCE_ADJUSTMENT'
    | 'USER'
    | 'SHOP';
  entityId: string;
  action: 'UPSERT' | 'DELETE';
  summary: string;
  updatedAt: string;
}

export type BalanceAccountType =
  | 'CASH'
  | 'BANK'
  | 'MOBILE'
  | 'CAPITAL'
  | 'DRAWINGS'
  | 'LOANS_PAYABLE';

export type BalanceAdjustmentReasonCategory =
  | 'Owner Capital Injection'
  | 'Owner Drawings'
  | 'Cash Deposit to Bank'
  | 'Bank Withdrawal to Cash'
  | 'EcoCash to Cash'
  | 'Cash to EcoCash'
  | 'Loan Received'
  | 'Loan Repayment'
  | 'Correction of Error'
  | 'Other';

export const BALANCE_ADJUSTMENT_REASONS: BalanceAdjustmentReasonCategory[] = [
  'Owner Capital Injection',
  'Owner Drawings',
  'Cash Deposit to Bank',
  'Bank Withdrawal to Cash',
  'EcoCash to Cash',
  'Cash to EcoCash',
  'Loan Received',
  'Loan Repayment',
  'Correction of Error',
  'Other',
];

export type BalanceAuditEventType =
  | 'ADJUSTMENT'
  | 'REVERSAL'
  | 'LOCK_OPENING'
  | 'UNLOCK_OPENING';

export type BalanceApprovalStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface BalanceAccountLeg {
  account: BalanceAccountType;
  direction: 'INCREASE' | 'DECREASE';
  amountUsd: number;
  balanceBeforeUsd: number;
  balanceAfterUsd: number;
}

export interface BalanceAdjustmentRecord {
  id: string;
  adjustmentNumber: string;
  eventType: BalanceAuditEventType;
  effectiveDate: string;
  createdAt: string;
  updatedAt: string;
  account: BalanceAccountType | 'OPENING_LOCK';
  direction: 'INCREASE' | 'DECREASE' | 'LOCK' | 'UNLOCK';
  amountUsd: number;
  balanceBeforeUsd: number;
  balanceAfterUsd: number;
  legs: BalanceAccountLeg[];
  reasonCategory:
    | BalanceAdjustmentReasonCategory
    | 'Opening Balance Lock'
    | 'Opening Balance Unlock';
  note: string;
  referenceNo?: string;
  receiptPhotoDataUrl?: string;
  doneById: string;
  doneByName: string;
  doneByRole: UserRole;
  approvalStatus: BalanceApprovalStatus;
  approvedById?: string;
  approvedByName?: string;
  approvedByRole?: UserRole;
  approvedAt?: string;
  rejectedById?: string;
  rejectedByName?: string;
  rejectedAt?: string;
  rejectionReason?: string;
  isReversed?: boolean;
  reversedById?: string;
  reversedByAdjNumber?: string;
  reversedAt?: string;
  reversedReason?: string;
  reversalOfId?: string;
  reversalOfAdjNumber?: string;
}

export interface CommissionAccountSettlement {
  id: string;
  sellerId: string;
  direction: 'SELLER_PAID_SHOP' | 'SHOP_PAID_SELLER';
  amountUsd: number;
  method: 'Cash' | 'EcoCash';
  note?: string;
  recordedBy: string;
  createdAt: string;
}

export interface CommissionSeller {
  id: string;
  name: string;
  phone: string;
  commissionPct: number;
  balanceOwedUsd: number; // Negative = seller owes shop; Positive = shop owes seller
  stockHoldingValueUsd: number;
  notes?: string;
  settlements?: CommissionAccountSettlement[];
  createdAt: string;
  updatedAt: string;
}

export interface CommissionDispatchLine {
  productId: string;
  productName: string;
  unitName: UomUnitType;
  conversionFactor: number;
  qtyDispatched: number;
  qtyUnitsDispatched: number;
  qtyReturned: number;
  qtyReturnedUnits: number;
  qtySold: number;
  qtySoldUnits: number;
  sellingPriceAtDispatch: number;
  unitCostAtDispatch: number;
  lineTotalUsd: number;
}

export interface CommissionBalanceItemSnapshot {
  productId: string;
  productName: string;
  unitName: UomUnitType;
  dispatchedQty: number;
  returnedQty: number;
  soldQty: number;
  sellingPrice: number;
  soldValueUsd: number;
}

export interface CommissionDispatchBalanceRecord {
  id: string;
  dispatchId: string;
  dispatchNumber: string;
  sellerId: string;
  sellerName: string;
  sellerPhone: string;
  balancedAt: string;
  balancedBy: string;
  balancedById: string;
  isPartial: boolean;
  items: CommissionBalanceItemSnapshot[];
  totalDispatchedValueUsd: number;
  totalReturnedValueUsd: number;
  totalSoldValueUsd: number;
  cashReceivedUsd: number;
  ecocashReceivedUsd: number;
  totalReceivedUsd: number;
  shortageUsd: number;
  overpaymentUsd: number;
  shortageForgiven: boolean;
  forgivenByAdminName?: string;
  commissionPct: number;
  commissionEarnedUsd: number;
  previousBalanceUsd: number;
  netPayUsd: number;
  paidToSellerNowUsd: number;
  balanceAfterUsd: number;
  linkedSaleId?: string;
  note?: string;
}

export type CommissionDispatchStatus = 'OPEN' | 'PARTIALLY_RETURNED' | 'CLOSED';

export interface CommissionDispatch {
  id: string;
  dispatchNumber: string;
  sellerId: string;
  sellerName: string;
  sellerPhone: string;
  commissionPct: number;
  items: CommissionDispatchLine[];
  totalQty: number;
  totalValueUsd: number;
  status: CommissionDispatchStatus;
  balances: CommissionDispatchBalanceRecord[];
  issuedBy: string;
  issuedById: string;
  createdAt: string;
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
  specialCode?: string;
  specialCodeDays?: number;
  specialCodeExpiresAt?: string;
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
