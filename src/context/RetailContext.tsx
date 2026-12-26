import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  AppNotification,
  BalanceAccountLeg,
  BalanceAccountType,
  BalanceAdjustmentReasonCategory,
  BalanceAdjustmentRecord,
  BillingCycle,
  CommissionAccountSettlement,
  CommissionBalanceItemSnapshot,
  CommissionDispatch,
  CommissionDispatchBalanceRecord,
  CommissionDispatchLine,
  CommissionDispatchStatus,
  CommissionSeller,
  CurrencyCode,
  Customer,
  CustomerTransaction,
  DEFAULT_CATEGORIES,
  Department,
  ExpenseApprovalStatus,
  ExpenseCode,
  ExpensePaymentMethod,
  ExpenseRecord,
  GrnLine,
  GrnRecord,
  HeldDiscountSale,
  LoginMode,
  PaymentMethod,
  PendingSyncItem,
  PlanTier,
  Product,
  ProductSellingUnit,
  ProductSupplierLink,
  ProductionBatch,
  ProductionIngredient,
  ProductionRecipe,
  ProductionVarianceReason,
  ProductionVarianceRecord,
  Promotion,
  PromotionStatus,
  PromotionType,
  PurchaseOrder,
  PurchaseOrderLine,
  Quotation,
  QuotationLineItem,
  QuotationStatus,
  ROLE_DEFINITIONS,
  RolePermissions,
  Sale,
  SaleLineItem,
  SaleTender,
  ShiftSession,
  ShopProfile,
  ShopType,
  StaffUser,
  StockAdjustment,
  StockwalkLine,
  StockwalkReport,
  SubscriptionState,
  Supplier,
  SupplierTransaction,
  SyncLogEntry,
  TillRegister,
  UomUnitType,
  UserRole,
} from '../types/retail';
import {
  computeUnitCost,
  isDecimalUom,
  round2,
  roundQtyForUom,
  roundSignedQtyForUom,
} from '../utils/packUtils';
import {
  cleanProductName,
  fixBusinessText,
  isBannedSupplierName,
  normalizeWorkspaceData,
} from '../utils/dataCleanup';
import {
  addSupplierToLinks,
  getPrimarySupplierId,
  getProductSupplierLinks,
  isProductLinkedToSupplier,
  normalizeSupplierLinks,
  removeSupplierFromLinks,
} from '../utils/productSuppliers';
import {
  computeCommissionBalanceSummary,
  generateNextDispatchNumber,
  getDispatchLineRemainingQty,
  getDispatchOutstandingValueUsd,
} from '../utils/commissionUtils';
import { computeCashFlowStatement } from '../utils/financialReports';
import { getTodayLocalDateKey, toLocalDateKey } from '../utils/stockReport';
import {
  formatReceiptNumber,
  getUserInitials,
  resolveUniqueReceiptNumber,
} from '../utils/receiptNumbering';
import { getStarterProductsForShopType } from '../utils/starterCatalog';
import {
  buildAdjustmentPreview,
  buildReversalLegs,
  CorrectionOppositeAccount,
  getAccountBalanceFromSheet,
  getNextAdjustmentNumber,
  isReversibleAdjustment,
} from '../utils/balanceLedger';
import { computeBalanceSheetReport } from '../utils/financialReports';
import {
  loadVisibleReportsFromStorage,
  sanitizeVisibleReportIds,
  saveVisibleReportsToStorage,
} from '../utils/reportCatalog';
import {
  canManageTargetUser,
  DeviceTillConfig,
  isOwnerAdminRole,
  loadDeviceTillForShop,
  loadStoredSession,
  sanitizeModeForRole,
  saveDeviceTillForShop,
  saveStoredSession,
  validateModeForRole,
} from '../utils/authAccess';
import {
  auth,
  clearShopOperationalDataInCloud,
  clearStoredCloudAuthSession,
  CloudDeletion,
  CloudShopSummary,
  createGoogleAccountPickerProvider,
  deleteShopCompletelyFromCloud,
  fbSignOut,
  findUserCloudShopId,
  findUserCloudShops,
  generateShopCode,
  generateShopId,
  isFirestoreQuotaError,
  joinShopByCodeAndPin,
  mergeWithConflictResolution,
  normalizeShopCode,
  onAuthStateChanged,
  pullShopFromCloud,
  RetailCloudPayload,
  signInWithPopup,
  subscribeToShopRealtime,
  syncShopToCloud,
  testConnection,
  User,
} from '../lib/firebase';
import {
  activateSpecialCodeWithSupabase,
  loadSpecialCodeExpiryFromLocalStorage,
  SpecialCodeActivationResult,
  supabase,
} from '../lib/supabase';

const STORAGE_KEY = 'muso_pos_workspace_v1';
const AUTO_BACKUP_KEY = 'muso_pos_auto_backup_latest';
const INSTALL_DATE_KEY = 'muso_pos_installed_at';
const HAS_RATED_KEY = 'has_rated';
const RATE_LATER_DATE_KEY = 'rate_later_date';
const RATE_NEVER_SHOW_KEY = 'rate_never_show';
const RATE_LATER_SALES_KEY = 'rate_later_sales_count';

interface WorkspacePersistedState {
  isShopInitialized: boolean;
  isAccountDeactivated: boolean;
  shopProfile: ShopProfile;
  subscription: SubscriptionState;
  tills: TillRegister[];
  staffUsers: StaffUser[];
  departments: Department[];
  products: Product[];
  sales: Sale[];
  customers: Customer[];
  customerTransactions: CustomerTransaction[];
  suppliers: Supplier[];
  supplierTransactions: SupplierTransaction[];
  purchaseOrders: PurchaseOrder[];
  grns: GrnRecord[];
  stockwalks: StockwalkReport[];
  stockAdjustments: StockAdjustment[];
  promotions: Promotion[];
  quotations: Quotation[];
  heldSales: HeldDiscountSale[];
  shifts: ShiftSession[];
  expenses: ExpenseRecord[];
  expenseCodes: ExpenseCode[];
  productionRecipes: ProductionRecipe[];
  productionBatches: ProductionBatch[];
  productionVariances: ProductionVarianceRecord[];
  commissionSellers: CommissionSeller[];
  commissionDispatches: CommissionDispatch[];
  balanceAdjustments: BalanceAdjustmentRecord[];
  notifications: AppNotification[];
  pendingSync: PendingSyncItem[];
  syncLogs: SyncLogEntry[];
  lastSyncedAt: string;
}

function slugifyDept(name: string): string {
  return (
    name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'dept'
  );
}

function buildInitialDepartments(products: Product[] = []): Department[] {
  const now = new Date().toISOString();
  const map = new Map<string, Department>();

  const ensureDept = (rawName: string) => {
    const clean = rawName.trim() || 'Other';
    const key = clean.toLowerCase();
    let existing = map.get(key);
    if (!existing) {
      existing = {
        id: `dept-${slugifyDept(clean)}`,
        name: clean,
        subDepartments: [],
        createdAt: now,
        updatedAt: now,
      };
      map.set(key, existing);
    }
    return existing;
  };

  DEFAULT_CATEGORIES.forEach((c) => ensureDept(c));
  products.forEach((p) => {
    const dept = ensureDept(p.category || 'Other');
    const sub = (p.subCategory || '').trim();
    if (
      sub &&
      !dept.subDepartments.some((s) => s.name.toLowerCase() === sub.toLowerCase())
    ) {
      dept.subDepartments.push({
        id: `sub-${slugifyDept(dept.name)}-${slugifyDept(sub)}`,
        name: sub,
        createdAt: now,
        updatedAt: now,
      });
    }
  });

  return Array.from(map.values());
}

function buildInitialExpenseCodes(): ExpenseCode[] {
  const now = new Date().toISOString();
  const seeds = [
    { id: 'expc-rent-001', code: 'RENT-001', name: 'Rent', category: 'Rent & Utilities' },
    { id: 'expc-elec-001', code: 'ELEC-001', name: 'Electricity', category: 'Rent & Utilities' },
    { id: 'expc-sal-001', code: 'SAL-001', name: 'Salaries', category: 'Salaries & Wages' },
    { id: 'expc-trn-001', code: 'TRN-001', name: 'Transport', category: 'Transport & Fuel' },
    { id: 'expc-air-001', code: 'AIR-001', name: 'Airtime', category: 'Airtime & Internet' },
    { id: 'expc-exp-001', code: 'EXP-001', name: 'General Expense', category: 'Operations' },
  ];
  return seeds.map((s) => ({
    ...s,
    createdAt: now,
    updatedAt: now,
  }));
}

function createEmptyWorkspace(): WorkspacePersistedState {
  const now = new Date();
  const trialEnds = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();
  return {
    isShopInitialized: false,
    isAccountDeactivated: false,
    shopProfile: {
      shopId: '',
      shopCode: '',
      shopName: '',
      adminName: '',
      phone: '',
      address: '',
      email: '',
      logoDataUrl: '',
      receiptFooterNote: 'Thank you for shopping with us!',
      securityQuestion: 'What is your favourite food?',
      securityAnswer: '',
      currencyRates: { USD: 1, ZiG: 27.5, ZAR: 18.5, BWP: 13.6 },
      autoBackupDaily: true,
      lastAutoBackupAt: '',
      expenseApprovalMode: 'ALL',
      expenseApprovalLimitUsd: 20,
      openingCapitalUsd: 0,
      openingCashUsd: 0,
      openingBankUsd: 0,
      openingMobileMoneyUsd: 0,
      drawingsUsd: 0,
      openingBalancesLocked: false,
      openingBalancesLockedBy: '',
      openingBalancesLockedAt: '',
      openingBalancesUnlockedAt: '',
      openingBalancesUnlockedBy: '',
      allowNegativeStock: false,
      visibleReports: [],
    },
    subscription: {
      plan: 'TRIAL',
      billingCycle: 'MONTHLY',
      trialStartedAt: now.toISOString(),
      trialEndsAt: trialEnds,
      upgradedAt: '',
      testingUnlocked: false,
      googlePlayProductId: '',
    },
    tills: [
      {
        id: 'till-1',
        name: 'Till 1',
        createdAt: now.toISOString(),
      },
    ],
    staffUsers: [],
    departments: buildInitialDepartments(),
    products: [],
    sales: [],
    customers: [],
    customerTransactions: [],
    suppliers: [],
    supplierTransactions: [],
    purchaseOrders: [],
    grns: [],
    stockwalks: [],
    stockAdjustments: [],
    promotions: [],
    quotations: [],
    heldSales: [],
    shifts: [],
    expenses: [],
    expenseCodes: buildInitialExpenseCodes(),
    productionRecipes: [],
    productionBatches: [],
    productionVariances: [],
    commissionSellers: [],
    commissionDispatches: [],
    balanceAdjustments: [],
    notifications: [],
    pendingSync: [],
    syncLogs: [],
    lastSyncedAt: '',
  };
}

function loadSavedWorkspace(): WorkspacePersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createEmptyWorkspace();
    const parsed = JSON.parse(raw) as Partial<WorkspacePersistedState>;
    const empty = createEmptyWorkspace();
    const mergedProfile: ShopProfile = { ...empty.shopProfile, ...(parsed.shopProfile || {}) };
    if (parsed.isShopInitialized) {
      if (!mergedProfile.shopId) {
        mergedProfile.shopId = generateShopId(mergedProfile.shopName || 'Muso');
      }
      if (!mergedProfile.shopCode) {
        mergedProfile.shopCode = generateShopCode(mergedProfile.shopName || 'Muso');
      }
    }
    mergedProfile.visibleReports = Array.isArray(parsed.shopProfile?.visibleReports)
      ? sanitizeVisibleReportIds(parsed.shopProfile.visibleReports)
      : loadVisibleReportsFromStorage(mergedProfile.shopId) ?? [];
    const savedProducts = Array.isArray(parsed.products) ? parsed.products : [];
    const savedDepts = Array.isArray(parsed.departments)
      ? parsed.departments
      : buildInitialDepartments(savedProducts);
    const rawWorkspace: WorkspacePersistedState = {
      ...empty,
      ...parsed,
      shopProfile: mergedProfile,
      subscription: { ...empty.subscription, ...(parsed.subscription || {}) },
      tills: Array.isArray(parsed.tills) && parsed.tills.length > 0 ? parsed.tills : empty.tills,
      staffUsers: Array.isArray(parsed.staffUsers) ? parsed.staffUsers : [],
      departments: savedDepts,
      products: savedProducts,
      sales: Array.isArray(parsed.sales) ? parsed.sales : [],
      customers: Array.isArray(parsed.customers) ? parsed.customers : [],
      customerTransactions: Array.isArray(parsed.customerTransactions)
        ? parsed.customerTransactions
        : [],
      suppliers: Array.isArray(parsed.suppliers) ? parsed.suppliers : [],
      supplierTransactions: Array.isArray(parsed.supplierTransactions)
        ? parsed.supplierTransactions
        : [],
      purchaseOrders: Array.isArray(parsed.purchaseOrders) ? parsed.purchaseOrders : [],
      grns: Array.isArray(parsed.grns) ? parsed.grns : [],
      stockwalks: Array.isArray(parsed.stockwalks) ? parsed.stockwalks : [],
      stockAdjustments: Array.isArray(parsed.stockAdjustments) ? parsed.stockAdjustments : [],
      promotions: Array.isArray(parsed.promotions) ? parsed.promotions : [],
      quotations: Array.isArray(parsed.quotations) ? parsed.quotations : [],
      heldSales: Array.isArray(parsed.heldSales) ? parsed.heldSales : [],
      shifts: Array.isArray(parsed.shifts) ? parsed.shifts : [],
      expenses: Array.isArray(parsed.expenses) ? parsed.expenses : [],
      expenseCodes:
        Array.isArray(parsed.expenseCodes) && parsed.expenseCodes.length > 0
          ? parsed.expenseCodes
          : empty.expenseCodes,
      productionRecipes: Array.isArray(parsed.productionRecipes) ? parsed.productionRecipes : [],
      productionBatches: Array.isArray(parsed.productionBatches) ? parsed.productionBatches : [],
      productionVariances: Array.isArray(parsed.productionVariances)
        ? parsed.productionVariances
        : [],
      commissionSellers: Array.isArray(parsed.commissionSellers) ? parsed.commissionSellers : [],
      commissionDispatches: Array.isArray(parsed.commissionDispatches)
        ? parsed.commissionDispatches
        : [],
      balanceAdjustments: Array.isArray(parsed.balanceAdjustments)
        ? parsed.balanceAdjustments
        : [],
      notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
      pendingSync: Array.isArray(parsed.pendingSync) ? parsed.pendingSync : [],
      syncLogs: Array.isArray(parsed.syncLogs) ? parsed.syncLogs : [],
    };
    return normalizeWorkspaceData(rawWorkspace);
  } catch {
    return createEmptyWorkspace();
  }
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

interface NewProductInput {
  name: string;
  sku?: string;
  barcode?: string;
  category: string;
  departmentId?: string;
  subCategory?: string;
  subDepartmentId?: string;
  packSize: number;
  packCost: number;
  sellingPrice: number;
  stockUnits: number;
  reorderLevel?: number;
  supplierId?: string;
  supplierLinks?: ProductSupplierLink[];
  baseUnit?: UomUnitType;
  sellingUnits?: ProductSellingUnit[];
}

interface RetailContextValue {
  isShopInitialized: boolean;
  isAccountDeactivated: boolean;
  authNotice: { ok: boolean; text: string } | null;
  clearAuthNotice: () => void;
  statusToast: string | null;
  clearStatusToast: () => void;
  shopProfile: ShopProfile;
  subscription: SubscriptionState;
  tills: TillRegister[];
  isTrialExpired: boolean;
  isPaywallOpen: boolean;
  staffUsers: StaffUser[];
  activeUser: StaffUser | null;
  loginMode: LoginMode | null;
  deviceTill: DeviceTillConfig | null;
  activePermissions: RolePermissions;
  departments: Department[];
  products: Product[];
  sales: Sale[];
  customers: Customer[];
  customerTransactions: CustomerTransaction[];
  suppliers: Supplier[];
  supplierTransactions: SupplierTransaction[];
  purchaseOrders: PurchaseOrder[];
  grns: GrnRecord[];
  stockwalks: StockwalkReport[];
  stockAdjustments: StockAdjustment[];
  promotions: Promotion[];
  quotations: Quotation[];
  heldSales: HeldDiscountSale[];
  shifts: ShiftSession[];
  activeShift: ShiftSession | null;
  expenses: ExpenseRecord[];
  expenseCodes: ExpenseCode[];
  productionRecipes: ProductionRecipe[];
  productionBatches: ProductionBatch[];
  productionVariances: ProductionVarianceRecord[];
  commissionSellers: CommissionSeller[];
  commissionDispatches: CommissionDispatch[];
  balanceAdjustments: BalanceAdjustmentRecord[];
  notifications: AppNotification[];
  pendingSync: PendingSyncItem[];
  syncLogs: SyncLogEntry[];
  isOnline: boolean;
  isSyncing: boolean;
  lastSyncedAt: string;
  cloudUser: User | null;
  cloudTabRedirectRequested: boolean;
  clearCloudTabRedirect: () => void;
  hasDailyAutoBackup: boolean;
  isInMiddleOfSale: boolean;
  shouldShowAutoRatePopup: boolean;
  isRateModalOpen: boolean;
  isFeedbackModalOpen: boolean;

  // Auth & Shop creation
  createNewShop: (params: {
    shopName: string;
    shopType?: ShopType;
    adminName: string;
    phone: string;
    pin: string;
    securityAnswer: string;
  }) => void;
  joinExistingShop: (shopCode: string, adminPin: string) => Promise<{ ok: boolean; error?: string }>;
  loginWithPhoneAndPin: (
    phoneOrUsername: string,
    pin: string,
    options?: { shopCode?: string; mode?: LoginMode }
  ) => { ok: boolean; error?: string };
  loginWithPinOnly: (
    userId: string,
    pin: string,
    mode?: LoginMode
  ) => { ok: boolean; error?: string };
  switchLoginMode: (nextMode: LoginMode) => { ok: boolean; error?: string };
  saveDeviceTillName: (
    tillName: string
  ) => { ok: boolean; till?: DeviceTillConfig; error?: string };
  logoutUser: () => void;
  verifyShopForPinReset: (params: {
    phone: string;
    shopName: string;
    adminName: string;
  }) => { ok: boolean; question?: string; error?: string };
  verifySecurityAnswerForPinReset: (params: {
    phone: string;
    shopName: string;
    adminName: string;
    answer: string;
  }) => { ok: boolean; error?: string };
  resetPinWithRecovery: (params: {
    phone: string;
    shopName: string;
    adminName: string;
    answer: string;
    newPin: string;
    confirmPin: string;
  }) => { ok: boolean; error?: string };
  changeAccountPin: (params: {
    oldPin: string;
    newPin: string;
    confirmPin: string;
  }) => { ok: boolean; error?: string };

  // Shop Profile, Paywall, Tills & Settings
  updateShopProfile: (patch: Partial<ShopProfile>) => void;
  upgradePlanDemo: (
    plan: Exclude<PlanTier, 'TRIAL'>,
    billingCycle?: BillingCycle,
    productId?: string
  ) => void;
  activateSpecialCode: (code: string) => Promise<SpecialCodeActivationResult>;
  restorePurchase: () => Promise<{ ok: boolean; message: string }>;
  unlockForTesting: (code: string) => { ok: boolean; error?: string };
  openPaywall: () => void;
  closePaywall: () => void;
  addTill: (name: string) => { ok: boolean; error?: string; upgradeMessage?: string };
  removeTill: (id: string) => void;
  checkProductLimit: () => { allowed: boolean; upgradeMessage?: string };
  checkUserLimit: () => { allowed: boolean; upgradeMessage?: string };
  setIsInMiddleOfSale: (inSale: boolean) => void;

  // Rating & Feedback
  openRateModal: () => void;
  closeRateModal: () => void;
  openFeedbackModal: () => void;
  closeFeedbackModal: () => void;
  markRatedNow: () => void;
  snoozeRateLater: () => void;
  dismissRateForever: () => void;

  // Staff Users
  addStaffUser: (params: {
    displayName: string;
    phoneOrUsername: string;
    pin: string;
    role: UserRole;
    canApprovePromotions?: boolean;
    canAddExpenses?: boolean;
    canApproveExpenses?: boolean;
  }) => { ok: boolean; error?: string; upgradeMessage?: string };
  updateStaffUser: (userId: string, patch: Partial<StaffUser>) => void;
  deleteStaffUser: (userId: string) => void;

  // Products
  addProduct: (input: NewProductInput) => Product;
  updateProduct: (id: string, patch: Partial<Product>) => void;
  bulkRenameProducts: (updates: Array<{ id: string; name: string }>) => number;
  deleteProduct: (id: string) => void;
  importProductsBatch: (rows: NewProductInput[]) => number;
  linkProductToSupplier: (
    productId: string,
    supplierId: string
  ) => { ok: boolean; reason?: 'DUPLICATE' | 'MAX_REACHED' };
  unlinkProductFromSupplier: (productId: string, supplierId: string) => void;
  setProductSupplierLinks: (productId: string, links: ProductSupplierLink[]) => void;

  // Sales / POS & Discount Approval
  recordSale: (params: {
    items: SaleLineItem[];
    cartDiscountType?: 'AMOUNT' | 'PERCENT';
    cartDiscountValue?: number;
    discountUsd: number;
    vatUsd?: number;
    tenders: SaleTender[];
    customerId?: string;
    creditChargedUsd?: number;
    depositUsedUsd?: number;
    discountApprovedBy?: string;
    discountApprovedById?: string;
    note?: string;
  }) => Sale;
  updateSaleNote: (saleId: string, newNote: string) => { ok: boolean; error?: string };
  verifyApproverPin: (pin: string) => { ok: boolean; approver?: StaffUser; error?: string };
  holdSaleForDiscountApproval: (params: {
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
  }) => HeldDiscountSale;
  approveHeldSaleWithPin: (params: {
    heldSaleId: string;
    approverPin: string;
  }) => { ok: boolean; sale?: Sale; error?: string };
  rejectHeldSale: (heldSaleId: string) => void;

  // Promotions
  createPromotion: (params: {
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
  }) => Promotion;
  approvePromotion: (promoId: string) => { ok: boolean; error?: string };
  rejectPromotion: (promoId: string, reason?: string) => { ok: boolean; error?: string };
  deletePromotion: (promoId: string) => void;

  // Quotations
  createQuotation: (params: {
    customerId: string;
    customerName: string;
    customerPhone?: string;
    date: string;
    validUntil: string;
    referenceNumber?: string;
    items: QuotationLineItem[];
    notes?: string;
  }) => Quotation;
  updateQuotationStatus: (quotationId: string, status: QuotationStatus) => void;
  convertQuotationToSale: (params: {
    quotationId: string;
    method: PaymentMethod;
    currency: CurrencyCode;
    reference?: string;
  }) => { ok: boolean; sale?: Sale; error?: string };

  // Customers & Suppliers
  addCustomer: (input: {
    name: string;
    phone: string;
    email?: string;
    address?: string;
    creditLimitUsd?: number;
    notes?: string;
  }) => Customer;
  updateCustomer: (id: string, patch: Partial<Customer>) => void;
  recordCustomerPayment: (params: {
    customerId: string;
    type: 'DEBT_PAYMENT' | 'DEPOSIT_TOPUP';
    amountUsd: number;
    method: string;
    reference?: string;
    note?: string;
  }) => void;
  addSupplier: (input: {
    name: string;
    phone: string;
    email?: string;
    address?: string;
    notes?: string;
  }) => Supplier;
  updateSupplier: (id: string, patch: Partial<Supplier>) => void;
  deleteSupplier: (supplierId: string) => { ok: boolean; unlinkedCount: number };
  recordSupplierPayment: (params: {
    supplierId: string;
    amountUsd: number;
    method: string;
    reference?: string;
    note?: string;
    type?: 'DEBT_PAYMENT' | 'ADJUSTMENT';
  }) => void;

  // Departments & Sub-Departments
  addDepartment: (name: string) => { ok: boolean; department?: Department; error?: string };
  updateDepartment: (departmentId: string, newName: string) => { ok: boolean; error?: string };
  deleteDepartment: (departmentId: string) => { ok: boolean; error?: string };
  addSubDepartment: (departmentId: string, name: string) => { ok: boolean; error?: string };
  updateSubDepartment: (
    departmentId: string,
    subDepartmentId: string,
    newName: string
  ) => { ok: boolean; error?: string };
  deleteSubDepartment: (
    departmentId: string,
    subDepartmentId: string
  ) => { ok: boolean; error?: string };

  // Purchase Orders & GRV
  createPurchaseOrder: (params: {
    invoiceNumber?: string;
    referenceNumber?: string;
    status?: 'DRAFT' | 'SENT' | 'PENDING' | 'CANCELLED';
    supplierId: string;
    supplierName: string;
    items: PurchaseOrderLine[];
    subtotalUsd?: number;
    discountType?: 'AMOUNT' | 'PERCENT';
    discountValue?: number;
    discountUsd?: number;
    vatUsd?: number;
    totalCostUsd?: number;
    notes?: string;
  }) => PurchaseOrder;
  updatePurchaseOrderStatus: (
    poId: string,
    status: 'DRAFT' | 'SENT' | 'PENDING' | 'CANCELLED'
  ) => void;
  createGrn: (params: {
    poId?: string;
    invoiceNumber?: string;
    supplierId?: string;
    supplierName: string;
    paymentType: 'CASH' | 'CREDIT' | 'PARTIAL';
    paymentReference?: string;
    paidUsd: number;
    items: GrnLine[];
  }) => GrnRecord;

  // Stockwalk & Stock Adjustments
  saveStockwalkReport: (params: {
    title: string;
    lines: StockwalkLine[];
    applyToInventory: boolean;
  }) => StockwalkReport;
  addStockAdjustment: (params: {
    productId: string;
    qtyDeltaUnits: number;
    reason: string;
  }) => StockAdjustment | null;

  // Production, Recipes & Variances
  verifyAdminPin: (pin: string) => boolean;
  createProductionRecipe: (params: {
    name: string;
    department: string;
    sellPrice: number;
    ingredients: Array<{ productId: string; qtyPerUnit: number }>;
    sku?: string;
    barcode?: string;
  }) => { ok: boolean; recipe?: ProductionRecipe; error?: string };
  updateProductionRecipe: (
    recipeId: string,
    patch: {
      name?: string;
      department?: string;
      sellPrice?: number;
      ingredients?: Array<{ productId: string; qtyPerUnit: number }>;
    }
  ) => { ok: boolean; error?: string };
  deleteProductionRecipe: (recipeId: string) => void;
  produceRecipeBatch: (params: {
    recipeId: string;
    qtyToMake: number;
    actualUnitCostOverride?: number;
  }) => { ok: boolean; batch?: ProductionBatch; error?: string };
  applyBatchPriceCostEdit: (params: {
    batchId: string;
    newActualUnitCost: number;
    newSellPrice: number;
    scope: 'THIS_BATCH' | 'ALL_STOCK';
  }) => { ok: boolean; error?: string };
  addManualVariance: (params: {
    productId: string;
    qtyVariance: number;
    costVarianceUsd: number;
    reason: ProductionVarianceReason;
    notes?: string;
  }) => { ok: boolean; variance?: ProductionVarianceRecord; error?: string };
  deleteProductionVariance: (
    varianceId: string,
    adminPin: string
  ) => { ok: boolean; error?: string };

  // Shifts, Expenses & Expense Codes
  openShift: (
    arg:
      | number
      | {
          openingCashInDrawerUsd: number;
          floatChangeUsd: number;
          businessDate?: string;
        }
  ) => ShiftSession;
  closeShift: (shiftId: string, closingCountedUsd: number, shortageReason?: string) => void;
  addExpenseCode: (params: {
    code: string;
    name: string;
    category?: string;
  }) => { ok: boolean; expenseCode?: ExpenseCode; error?: string };
  updateExpenseCode: (
    id: string,
    params: { code: string; name: string; category?: string }
  ) => { ok: boolean; error?: string };
  deleteExpenseCode: (id: string) => { ok: boolean; error?: string };
  addExpense: (params: {
    expenseCodeId?: string;
    expenseCode?: string;
    expenseName?: string;
    title?: string;
    category: string;
    date?: string;
    amountUsd: number;
    paymentMethod: ExpensePaymentMethod;
    isPaid?: boolean;
    supplierOrPayee?: string;
    referenceNumber?: string;
    note?: string;
    attachmentDataUrl?: string;
  }) => { ok: boolean; expense?: ExpenseRecord; error?: string };
  approveExpense: (
    expenseId: string,
    approverPin?: string
  ) => { ok: boolean; error?: string };
  rejectExpense: (
    expenseId: string,
    reason?: string,
    approverPin?: string
  ) => { ok: boolean; error?: string };
  voidExpense: (
    expenseId: string,
    reason: string
  ) => { ok: boolean; error?: string };
  markExpensePaid: (
    expenseId: string,
    paymentMethod: ExpensePaymentMethod
  ) => void;
  markNotificationRead: (notificationId: string) => void;
  markAllNotificationsRead: () => void;

  // Commission Selling
  addCommissionSeller: (params: {
    name: string;
    phone: string;
    commissionPct?: number;
    notes?: string;
  }) => { ok: boolean; seller?: CommissionSeller; error?: string };
  updateCommissionSeller: (
    sellerId: string,
    patch: Partial<Pick<CommissionSeller, 'name' | 'phone' | 'commissionPct' | 'notes'>>
  ) => { ok: boolean; error?: string };
  deleteCommissionSeller: (sellerId: string) => { ok: boolean; error?: string };
  createCommissionDispatch: (params: {
    sellerId: string;
    items: Array<{
      productId: string;
      unitName: UomUnitType;
      conversionFactor: number;
      qtyDispatched: number;
      sellingPriceAtDispatch: number;
    }>;
  }) => { ok: boolean; dispatch?: CommissionDispatch; error?: string };
  verifyOwnerAdminPin: (pin: string) => { ok: boolean; admin?: StaffUser; error?: string };
  saveCommissionReturnBalance: (params: {
    dispatchId: string;
    lineUpdates: Array<{
      index: number;
      returnedNowQty: number;
      soldNowQty: number;
    }>;
    cashReceivedUsd: number;
    ecocashReceivedUsd: number;
    commissionPct: number;
    shortageForgiven?: boolean;
    forgivenByAdminName?: string;
    payToSellerNow?: boolean;
    note?: string;
  }) => {
    ok: boolean;
    balanceRecord?: CommissionDispatchBalanceRecord;
    dispatch?: CommissionDispatch;
    sale?: Sale;
    error?: string;
  };
  recordCommissionSellerSettlement: (params: {
    sellerId: string;
    direction: 'SELLER_PAID_SHOP' | 'SHOP_PAID_SELLER';
    amountUsd: number;
    method: 'Cash' | 'EcoCash';
    note?: string;
  }) => { ok: boolean; error?: string };

  // Balance Sheet Opening Lock, Adjustment Ledger & Permanent Audit Trail
  lockOpeningBalances: (params: {
    openingCashUsd: number;
    openingBankUsd: number;
    openingMobileMoneyUsd: number;
    openingCapitalUsd: number;
    drawingsUsd: number;
  }) => { ok: boolean; record?: BalanceAdjustmentRecord; error?: string };
  unlockOpeningBalances: (params: {
    ownerPin: string;
    reason: string;
  }) => { ok: boolean; record?: BalanceAdjustmentRecord; error?: string };
  createBalanceAdjustment: (params: {
    effectiveDate: string;
    reasonCategory: BalanceAdjustmentReasonCategory;
    primaryAccount: BalanceAccountType;
    direction: 'INCREASE' | 'DECREASE';
    amountUsd: number;
    oppositeAccount?: CorrectionOppositeAccount;
    note: string;
    referenceNo?: string;
    receiptPhotoDataUrl?: string;
    ownerPin?: string;
  }) => { ok: boolean; record?: BalanceAdjustmentRecord; error?: string };
  approveBalanceAdjustment: (
    adjustmentId: string,
    ownerPin: string
  ) => { ok: boolean; record?: BalanceAdjustmentRecord; error?: string };
  rejectBalanceAdjustment: (
    adjustmentId: string,
    ownerPin: string,
    rejectionReason: string
  ) => { ok: boolean; error?: string };
  reverseBalanceAdjustment: (
    adjustmentId: string,
    ownerPin: string,
    reversalReason: string
  ) => { ok: boolean; record?: BalanceAdjustmentRecord; error?: string };

  // Offline Sync & Backups
  syncNow: () => Promise<{ ok: boolean; message: string }>;
  signInWithGoogleCloud: () => Promise<void>;
  signOutCloud: () => Promise<void>;
  pullCloudWorkspace: (requestedShopCode?: string) => Promise<{
    ok: boolean;
    message: string;
    needsShopCode?: boolean;
    availableShops?: CloudShopSummary[];
  }>;
  exportBackupJson: (useAutoBackup?: boolean) => void;
  createBackupNow: () => void;
  restoreFromBackupJson: (jsonText: string) => { ok: boolean; message: string };
  wipeShopData: () => void;
  clearAllShopData: (pin: string) => Promise<{ ok: boolean; error?: string }>;
  deactivateAccount: (pin: string) => { ok: boolean; error?: string };
  deleteAccountPermanently: (
    pin: string,
    confirmText: string
  ) => Promise<{ ok: boolean; error?: string }>;
}

const RetailContext = createContext<RetailContextValue | null>(null);

export const RetailProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<WorkspacePersistedState>(() => loadSavedWorkspace());
  // Cold load stays logged out; active browser tab refresh preserves sessionStorage tab-bound session.
  const [activeUserId, setActiveUserId] = useState<string>(() => {
    const saved = loadStoredSession();
    if (!saved) return '';
    const ws = loadSavedWorkspace();
    const matched = ws.staffUsers.find(
      (u) => u.id === saved.userId && u.status === 'ACTIVE'
    );
    return matched ? matched.id : '';
  });
  const [loginMode, setLoginMode] = useState<LoginMode | null>(() => {
    const saved = loadStoredSession();
    if (!saved) return null;
    const ws = loadSavedWorkspace();
    const matched = ws.staffUsers.find(
      (u) => u.id === saved.userId && u.status === 'ACTIVE'
    );
    return matched ? sanitizeModeForRole(matched.role, saved.loginMode) : null;
  });
  const [deviceTill, setDeviceTill] = useState<DeviceTillConfig | null>(() => {
    const ws = loadSavedWorkspace();
    return loadDeviceTillForShop(ws.shopProfile.shopId);
  });
  const [authNotice, setAuthNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [statusToast, setStatusToast] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [isSyncing, setIsSyncing] = useState(false);
  const [cloudUser, setCloudUser] = useState<User | null>(null);
  const [cloudTabRedirectRequested, setCloudTabRedirectRequested] = useState(false);
  const clearCloudTabRedirect = useCallback(() => setCloudTabRedirectRequested(false), []);
  const [hasDailyAutoBackup, setHasDailyAutoBackup] = useState<boolean>(() => {
    try {
      return Boolean(localStorage.getItem(AUTO_BACKUP_KEY));
    } catch {
      return false;
    }
  });
  const [isPaywallOpen, setIsPaywallOpen] = useState(false);
  const [isInMiddleOfSale, setIsInMiddleOfSale] = useState(false);
  const [isRateModalOpen, setIsRateModalOpen] = useState(false);
  const [isFeedbackModalOpen, setIsFeedbackModalOpen] = useState(false);
  const [ratePrefVersion, setRatePrefVersion] = useState(0);
  const syncingRef = useRef(false);
  const lastAutoSyncFailedSigRef = useRef<string | null>(null);
  const suppressRealtimeUntilRef = useRef<number>(0);
  const quotaCooldownUntilRef = useRef<number>(0);
  const stateRef = useRef(state);
  stateRef.current = state;

  // Record install timestamp once if missing (used for >= 3 days Rate My App check)
  useEffect(() => {
    try {
      if (!localStorage.getItem(INSTALL_DATE_KEY)) {
        localStorage.setItem(INSTALL_DATE_KEY, new Date().toISOString());
      }
    } catch {
      // ignore
    }
  }, []);

  // Persist workspace to localStorage whenever state changes
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore storage quota errors gracefully
    }
  }, [state]);

  // Reload per-device till config whenever active shopId changes
  useEffect(() => {
    setDeviceTill(loadDeviceTillForShop(state.shopProfile.shopId));
  }, [state.shopProfile.shopId]);

  // Monitor browser online/offline + periodic Firebase connection check
  useEffect(() => {
    const checkOnline = async () => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setIsOnline(false);
        return;
      }
      if (typeof document !== 'undefined' && document.hidden) {
        return;
      }
      const reachable = await testConnection();
      setIsOnline(reachable);
    };
    const handleOnline = () => {
      lastAutoSyncFailedSigRef.current = null;
      setIsOnline(true);
      checkOnline();
    };
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    checkOnline();
    const timer = setInterval(checkOnline, 300000);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      clearInterval(timer);
    };
  }, []);

  // Listen to Firebase Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setCloudUser(u);
    });
    return () => unsub();
  }, []);

  // Auto Backup Daily check
  useEffect(() => {
    if (!state.isShopInitialized || !state.shopProfile.autoBackupDaily) return;
    const today = new Date().toISOString().slice(0, 10);
    const lastDay = (state.shopProfile.lastAutoBackupAt || '').slice(0, 10);
    if (lastDay === today) return;

    const snapshot = {
      exportedAt: new Date().toISOString(),
      app: 'Muso Pos',
      version: '1.0.0',
      data: {
        shopProfile: state.shopProfile,
        subscription: state.subscription,
        staffUsers: state.staffUsers,
        departments: state.departments,
        products: state.products,
        sales: state.sales,
        customers: state.customers,
        customerTransactions: state.customerTransactions,
        suppliers: state.suppliers,
        supplierTransactions: state.supplierTransactions,
        purchaseOrders: state.purchaseOrders,
        grns: state.grns,
        stockwalks: state.stockwalks,
        stockAdjustments: state.stockAdjustments,
        promotions: state.promotions,
        quotations: state.quotations,
        heldSales: state.heldSales,
        shifts: state.shifts,
        expenses: state.expenses,
        expenseCodes: state.expenseCodes,
        productionRecipes: state.productionRecipes,
        productionBatches: state.productionBatches,
        productionVariances: state.productionVariances,
      },
    };
    try {
      localStorage.setItem(AUTO_BACKUP_KEY, JSON.stringify(snapshot));
      setHasDailyAutoBackup(true);
      setState((prev) => ({
        ...prev,
        shopProfile: {
          ...prev.shopProfile,
          lastAutoBackupAt: new Date().toISOString(),
        },
        syncLogs: [
          {
            id: makeId('log'),
            timestamp: new Date().toISOString(),
            status: 'SYNCED' as const,
            entityType: 'BACKUP',
            summary: 'Daily Auto-Backup Saved',
            detail: `${prev.products.length} products, ${prev.sales.length} sales saved locally.`,
          },
          ...prev.syncLogs,
        ].slice(0, 120),
      }));
    } catch {
      // ignore
    }
  }, [
    state.isShopInitialized,
    state.shopProfile.autoBackupDaily,
    state.shopProfile.lastAutoBackupAt,
    state.products.length,
    state.sales.length,
  ]);

  const activeUser = useMemo(
    () =>
      state.staffUsers.find((u) => u.id === activeUserId && u.status === 'ACTIVE') || null,
    [state.staffUsers, activeUserId]
  );

  const activePermissions = useMemo<RolePermissions>(() => {
    if (!activeUser) return ROLE_DEFINITIONS.CASHIER;
    const base = ROLE_DEFINITIONS[activeUser.role] || ROLE_DEFINITIONS.CASHIER;
    return {
      ...base,
      canApprovePromotions:
        activeUser.canApprovePromotions !== undefined
          ? activeUser.canApprovePromotions
          : base.canApprovePromotions,
      canAddExpenses:
        activeUser.canAddExpenses !== undefined
          ? activeUser.canAddExpenses
          : base.canAddExpenses,
      canApproveExpenses:
        activeUser.canApproveExpenses !== undefined
          ? activeUser.canApproveExpenses
          : base.canApproveExpenses,
    };
  }, [activeUser]);

  const activeShift = useMemo(
    () =>
      state.shifts.find(
        (s) => s.status === 'OPEN' && (!activeUser || s.cashierId === activeUser.id)
      ) ||
      state.shifts.find((s) => s.status === 'OPEN') ||
      null,
    [state.shifts, activeUser]
  );

  const enqueueSync = (
    prev: WorkspacePersistedState,
    entityType: PendingSyncItem['entityType'],
    entityId: string,
    summary: string,
    action: 'UPSERT' | 'DELETE' = 'UPSERT'
  ): PendingSyncItem[] => {
    const filtered = prev.pendingSync.filter(
      (item) => !(item.entityType === entityType && item.entityId === entityId)
    );
    return [
      {
        id: makeId('sync'),
        entityType,
        entityId,
        action,
        summary,
        updatedAt: new Date().toISOString(),
      },
      ...filtered,
    ].slice(0, 300);
  };

  // Auth & Shop Setup
  const createNewShop = useCallback(
    ({
      shopName,
      shopType = 'Shop',
      adminName,
      phone,
      pin,
      securityAnswer,
    }: {
      shopName: string;
      shopType?: ShopType;
      adminName: string;
      phone: string;
      pin: string;
      securityAnswer: string;
    }) => {
      const now = new Date();
      const nowIso = now.toISOString();
      const trialEnds = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();
      const adminId = makeId('usr');
      const cleanShopName = shopName.trim();
      const resolvedShopType: ShopType = shopType || 'Shop';
      const cleanAdminName = adminName.trim();
      const cleanPhone = phone.trim();
      const cleanAnswer = securityAnswer.trim();
      const shopId = generateShopId(cleanShopName);
      const shopCode = generateShopCode(cleanShopName);
      const adminUser: StaffUser = {
        id: adminId,
        displayName: cleanAdminName,
        phoneOrUsername: cleanPhone,
        pin: pin.trim(),
        role: 'ADMIN',
        status: 'ACTIVE',
        initials: getUserInitials(cleanAdminName),
        nextReceiptSeq: 1,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      const starterProducts = getStarterProductsForShopType(
        resolvedShopType,
        nowIso,
        cleanAdminName || 'Admin'
      );
      const starterDepartments = buildInitialDepartments(starterProducts);
      const empty = createEmptyWorkspace();
      const nextState: WorkspacePersistedState = {
        ...empty,
        isShopInitialized: true,
        shopProfile: {
          ...empty.shopProfile,
          shopId,
          shopCode,
          shopName: cleanShopName,
          shopType: resolvedShopType,
          adminName: cleanAdminName,
          phone: cleanPhone,
          securityQuestion: 'What is your favourite food?',
          securityAnswer: cleanAnswer,
        },
        subscription: {
          plan: 'TRIAL',
          billingCycle: 'MONTHLY',
          trialStartedAt: nowIso,
          trialEndsAt: trialEnds,
          upgradedAt: '',
          testingUnlocked: false,
          googlePlayProductId: '',
        },
        tills: [
          {
            id: 'till-1',
            name: 'Till 1',
            createdAt: nowIso,
          },
        ],
        staffUsers: [adminUser],
        departments: starterDepartments,
        products: starterProducts,
        pendingSync: [
          {
            id: makeId('sync'),
            entityType: 'SHOP',
            entityId: 'root',
            action: 'UPSERT',
            summary: `Created ${resolvedShopType} ${cleanShopName} (${shopCode}) with ${starterProducts.length} starter items`,
            updatedAt: nowIso,
          },
        ],
        syncLogs: [
          {
            id: makeId('log'),
            timestamp: nowIso,
            status: 'SYNCED',
            entityType: 'SHOP',
            summary: `Shop Created · Code ${shopCode}`,
            detail: `${cleanShopName} (${resolvedShopType}) initialized with ${starterProducts.length} starter items (30-Day Free Trial).`,
          },
        ],
      };
      lastAutoSyncFailedSigRef.current = null;
      setState(nextState);
      setActiveUserId(adminId);
      setLoginMode('backoffice');
      saveStoredSession({ userId: adminId, loginMode: 'backoffice' });
    },
    []
  );

  const joinExistingShop = useCallback(
    async (shopCode: string, adminPin: string): Promise<{ ok: boolean; error?: string }> => {
      if (!isOnline) {
        return { ok: false, error: 'Internet connection required to join a synced shop.' };
      }
      setIsSyncing(true);
      try {
        const res = await joinShopByCodeAndPin(shopCode, adminPin);
        if (!res.ok || !res.payload) {
          return { ok: false, error: res.error || 'Could not join shop.' };
        }
        const nowIso = new Date().toISOString();
        const empty = createEmptyWorkspace();
        const cleanedPayload = normalizeWorkspaceData(res.payload);
        setState({
          ...empty,
          ...cleanedPayload,
          isShopInitialized: true,
          pendingSync: [],
          lastSyncedAt: nowIso,
          syncLogs: [
            {
              id: makeId('log'),
              timestamp: nowIso,
              status: 'SYNCED',
              entityType: 'CLOUD',
              summary: `Joined Shop ${cleanedPayload.shopProfile.shopCode}`,
              detail: `Synced ${cleanedPayload.products.length} products, ${cleanedPayload.staffUsers.length} users.`,
            },
          ],
        });
        lastAutoSyncFailedSigRef.current = null;
        setActiveUserId('');
        setLoginMode(null);
        saveStoredSession(null);
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Failed to join existing shop.',
        };
      } finally {
        setIsSyncing(false);
      }
    },
    [isOnline]
  );

  const loginWithPhoneAndPin = useCallback(
    (
      phoneOrUsername: string,
      pin: string,
      options?: { shopCode?: string; mode?: LoginMode }
    ): { ok: boolean; error?: string } => {
      if (!state.isShopInitialized || state.staffUsers.length === 0) {
        return {
          ok: false,
          error: 'No shop found on this device. Use New Shop, Join Shop, or Restore below.',
        };
      }

      const localShopCode = normalizeShopCode(state.shopProfile.shopCode || '');
      const enteredShopCode = normalizeShopCode(options?.shopCode || '');
      if (options?.shopCode !== undefined) {
        if (!enteredShopCode) {
          return { ok: false, error: 'Enter your Shop Code.' };
        }
        if (localShopCode && enteredShopCode !== localShopCode) {
          return {
            ok: false,
            error: `Shop Code "${enteredShopCode}" does not match this shop. Check Shop Code or tap Join Shop.`,
          };
        }
      }

      const normInput = phoneOrUsername.trim().toLowerCase();
      const normPin = pin.trim();
      const matched = state.staffUsers.find(
        (u) =>
          u.status === 'ACTIVE' &&
          (u.phoneOrUsername.trim().toLowerCase() === normInput ||
            u.displayName.trim().toLowerCase() === normInput) &&
          u.pin === normPin
      );
      if (!matched) {
        const userExists = state.staffUsers.find(
          (u) =>
            u.phoneOrUsername.trim().toLowerCase() === normInput ||
            u.displayName.trim().toLowerCase() === normInput
        );
        if (userExists && userExists.status !== 'ACTIVE') {
          return { ok: false, error: 'This account is inactive. Contact your Admin.' };
        }
        return { ok: false, error: 'Invalid shop code, phone/username, or PIN.' };
      }

      const requestedMode: LoginMode = options?.mode || 'pos';
      const modeCheck = validateModeForRole(matched.role, requestedMode);
      if (!modeCheck.ok) {
        return { ok: false, error: modeCheck.error };
      }

      const wasDeactivated = state.isAccountDeactivated;
      if (wasDeactivated) {
        setState((prev) => ({
          ...prev,
          isAccountDeactivated: false,
        }));
        setStatusToast('Account Reactivated. Welcome back!');
      }
      setAuthNotice(null);
      setActiveUserId(matched.id);
      setLoginMode(requestedMode);
      saveStoredSession({ userId: matched.id, loginMode: requestedMode });
      return { ok: true };
    },
    [state.isShopInitialized, state.shopProfile.shopCode, state.staffUsers, state.isAccountDeactivated]
  );

  const loginWithPinOnly = useCallback(
    (userId: string, pin: string, mode: LoginMode = 'pos'): { ok: boolean; error?: string } => {
      const matched = state.staffUsers.find(
        (u) => u.id === userId && u.status === 'ACTIVE' && u.pin === pin.trim()
      );
      if (!matched) {
        return { ok: false, error: 'Incorrect PIN.' };
      }
      const modeCheck = validateModeForRole(matched.role, mode);
      if (!modeCheck.ok) {
        return { ok: false, error: modeCheck.error };
      }
      if (state.isAccountDeactivated) {
        setState((prev) => ({
          ...prev,
          isAccountDeactivated: false,
        }));
        setStatusToast('Account Reactivated. Welcome back!');
      }
      setAuthNotice(null);
      setActiveUserId(matched.id);
      setLoginMode(mode);
      saveStoredSession({ userId: matched.id, loginMode: mode });
      return { ok: true };
    },
    [state.staffUsers, state.isAccountDeactivated]
  );

  const switchLoginMode = useCallback(
    (nextMode: LoginMode): { ok: boolean; error?: string } => {
      if (!activeUser) {
        return { ok: false, error: 'Please log in first.' };
      }
      const modeCheck = validateModeForRole(activeUser.role, nextMode);
      if (!modeCheck.ok) {
        return { ok: false, error: modeCheck.error };
      }
      setLoginMode(nextMode);
      saveStoredSession({ userId: activeUser.id, loginMode: nextMode });
      return { ok: true };
    },
    [activeUser]
  );

  const saveDeviceTillName = useCallback(
    (tillName: string): { ok: boolean; till?: DeviceTillConfig; error?: string } => {
      const cleanName = tillName.trim();
      if (!cleanName) {
        return { ok: false, error: 'Enter a Till Name (e.g. Till 1).' };
      }
      const cur = stateRef.current;
      const existing = cur.tills.find(
        (t) => t.name.trim().toLowerCase() === cleanName.toLowerCase()
      );
      const nextConfig: DeviceTillConfig = existing
        ? { tillId: existing.id, tillName: existing.name }
        : { tillId: makeId('till'), tillName: cleanName };
      saveDeviceTillForShop(cur.shopProfile.shopId, nextConfig);
      setDeviceTill(nextConfig);

      if (!existing) {
        setState((prev) => {
          const already = prev.tills.some(
            (t) => t.name.trim().toLowerCase() === cleanName.toLowerCase()
          );
          if (already) return prev;
          const newTill: TillRegister = {
            id: nextConfig.tillId,
            name: cleanName,
            createdAt: new Date().toISOString(),
          };
          return {
            ...prev,
            tills: [...prev.tills, newTill],
            pendingSync: enqueueSync(prev, 'SHOP', 'root', `Registered device ${cleanName}`),
          };
        });
      }
      return { ok: true, till: nextConfig };
    },
    []
  );

  const logoutUser = useCallback(() => {
    setActiveUserId('');
    setLoginMode(null);
    saveStoredSession(null);
  }, []);

  const clearAuthNotice = useCallback(() => setAuthNotice(null), []);
  const clearStatusToast = useCallback(() => setStatusToast(null), []);

  const verifyShopForPinReset = useCallback(
    ({
      phone,
      shopName,
      adminName,
    }: {
      phone: string;
      shopName: string;
      adminName: string;
    }): { ok: boolean; question?: string; error?: string } => {
      if (!state.isShopInitialized || state.staffUsers.length === 0) {
        return { ok: false, error: 'Shop not found. Check details.' };
      }
      const cleanPhone = phone.trim();
      const cleanShop = shopName.trim().toLowerCase();
      const cleanAdmin = adminName.trim().toLowerCase();
      if (!cleanPhone || !cleanShop || !cleanAdmin) {
        return { ok: false, error: 'Shop not found. Check details.' };
      }

      const savedShopName = (state.shopProfile.shopName || '').trim().toLowerCase();
      if (cleanShop !== savedShopName) {
        return { ok: false, error: 'Shop not found. Check details.' };
      }

      const adminUser =
        state.staffUsers.find((u) => u.role === 'ADMIN') || state.staffUsers[0];
      if (!adminUser) {
        return { ok: false, error: 'Shop not found. Check details.' };
      }

      const savedAdminName = (
        state.shopProfile.adminName ||
        adminUser.displayName ||
        ''
      )
        .trim()
        .toLowerCase();
      const adminDisplay = adminUser.displayName.trim().toLowerCase();
      const adminMatches = cleanAdmin === savedAdminName || cleanAdmin === adminDisplay;
      if (!adminMatches) {
        return { ok: false, error: 'Shop not found. Check details.' };
      }

      const normalizeDigits = (val: string) => val.replace(/\s+/g, '').toLowerCase();
      const inputPhoneNorm = normalizeDigits(cleanPhone);
      const savedShopPhone = normalizeDigits(state.shopProfile.phone || '');
      const savedAdminPhone = normalizeDigits(adminUser.phoneOrUsername || '');
      const phoneMatches =
        inputPhoneNorm.length > 0 &&
        (inputPhoneNorm === savedShopPhone || inputPhoneNorm === savedAdminPhone);

      if (!phoneMatches) {
        return { ok: false, error: 'Shop not found. Check details.' };
      }

      return {
        ok: true,
        question: state.shopProfile.securityQuestion || 'What is your favourite food?',
      };
    },
    [state.isShopInitialized, state.shopProfile, state.staffUsers]
  );

  const verifySecurityAnswerForPinReset = useCallback(
    ({
      phone,
      shopName,
      adminName,
      answer,
    }: {
      phone: string;
      shopName: string;
      adminName: string;
      answer: string;
    }): { ok: boolean; error?: string } => {
      const shopCheck = verifyShopForPinReset({ phone, shopName, adminName });
      if (!shopCheck.ok) {
        return { ok: false, error: 'Shop not found. Check details.' };
      }
      const savedAnswer = (state.shopProfile.securityAnswer || '').trim().toLowerCase();
      const cleanAnswer = answer.trim().toLowerCase();
      if (!savedAnswer || !cleanAnswer || cleanAnswer !== savedAnswer) {
        return { ok: false, error: 'Wrong answer. Try again.' };
      }
      return { ok: true };
    },
    [verifyShopForPinReset, state.shopProfile.securityAnswer]
  );

  const resetPinWithRecovery = useCallback(
    ({
      phone,
      shopName,
      adminName,
      answer,
      newPin,
      confirmPin,
    }: {
      phone: string;
      shopName: string;
      adminName: string;
      answer: string;
      newPin: string;
      confirmPin: string;
    }): { ok: boolean; error?: string } => {
      const secCheck = verifySecurityAnswerForPinReset({
        phone,
        shopName,
        adminName,
        answer,
      });
      if (!secCheck.ok) {
        return { ok: false, error: secCheck.error || 'Verification failed.' };
      }

      const cleanNew = newPin.trim();
      const cleanConfirm = confirmPin.trim();
      if (!/^\d{4}$/.test(cleanNew)) {
        return { ok: false, error: 'PIN must be 4 digits only.' };
      }
      if (cleanNew !== cleanConfirm) {
        return { ok: false, error: 'New PIN and Confirm New PIN do not match.' };
      }

      const adminUser =
        state.staffUsers.find((u) => u.role === 'ADMIN') || state.staffUsers[0];
      if (!adminUser) {
        return { ok: false, error: 'Shop not found. Check details.' };
      }

      const nowIso = new Date().toISOString();
      setState((prev) => {
        const afterUser = enqueueSync(
          prev,
          'USER',
          adminUser.id,
          `Reset PIN for ${adminUser.displayName}`
        );
        return {
          ...prev,
          staffUsers: prev.staffUsers.map((u) =>
            u.id === adminUser.id ? { ...u, pin: cleanNew, updatedAt: nowIso } : u
          ),
          pendingSync: enqueueSync(
            { ...prev, pendingSync: afterUser },
            'SHOP',
            'root',
            'Updated Admin PIN via recovery'
          ),
        };
      });
      return { ok: true };
    },
    [verifySecurityAnswerForPinReset, state.staffUsers]
  );

  const changeAccountPin = useCallback(
    ({
      oldPin,
      newPin,
      confirmPin,
    }: {
      oldPin: string;
      newPin: string;
      confirmPin: string;
    }): { ok: boolean; error?: string } => {
      if (!activeUser) {
        return { ok: false, error: 'Please log in first.' };
      }
      if (oldPin.trim() !== activeUser.pin) {
        return { ok: false, error: 'Old PIN is incorrect.' };
      }
      const cleanNew = newPin.trim();
      if (!/^\d{4}$/.test(cleanNew)) {
        return { ok: false, error: 'PIN must be 4 digits only.' };
      }
      if (cleanNew !== confirmPin.trim()) {
        return { ok: false, error: 'New PIN and Confirm New PIN do not match.' };
      }
      const nowIso = new Date().toISOString();
      setState((prev) => {
        const afterUser = enqueueSync(
          prev,
          'USER',
          activeUser.id,
          `Changed PIN for ${activeUser.displayName}`
        );
        const nextPending =
          activeUser.role === 'ADMIN'
            ? enqueueSync(
                { ...prev, pendingSync: afterUser },
                'SHOP',
                'root',
                'Updated Admin PIN'
              )
            : afterUser;
        return {
          ...prev,
          staffUsers: prev.staffUsers.map((u) =>
            u.id === activeUser.id ? { ...u, pin: cleanNew, updatedAt: nowIso } : u
          ),
          pendingSync: nextPending,
        };
      });
      return { ok: true };
    },
    [activeUser]
  );

  const updateShopProfile = useCallback((patch: Partial<ShopProfile>) => {
    setState((prev) => {
      const {
        openingCapitalUsd: _oc,
        openingCashUsd: _ocash,
        openingBankUsd: _ob,
        openingMobileMoneyUsd: _om,
        drawingsUsd: _od,
        openingBalancesLocked: _obl,
        openingBalancesLockedBy: _oblb,
        openingBalancesLockedByRole: _oblr,
        openingBalancesLockedAt: _obla,
        openingBalancesUnlockedAt: _obua,
        openingBalancesUnlockedBy: _obub,
        ...safePatch
      } = patch;
      const nextVisibleReports =
        safePatch.visibleReports !== undefined
          ? sanitizeVisibleReportIds(safePatch.visibleReports)
          : prev.shopProfile.visibleReports;
      if (safePatch.visibleReports !== undefined) {
        saveVisibleReportsToStorage(nextVisibleReports || [], prev.shopProfile.shopId);
      }
      return {
        ...prev,
        shopProfile: {
          ...prev.shopProfile,
          ...safePatch,
          ...(nextVisibleReports !== undefined ? { visibleReports: nextVisibleReports } : {}),
        },
        pendingSync: enqueueSync(prev, 'SHOP', 'root', 'Updated shop profile'),
      };
    });
  }, []);

  const isTrialExpired = useMemo(() => {
    if (!state.isShopInitialized) return false;
    if (state.subscription.testingUnlocked) return false;
    if (state.subscription.plan === 'TRIAL') {
      const end = new Date(state.subscription.trialEndsAt).getTime();
      if (Number.isNaN(end)) return false;
      return Date.now() >= end;
    }
    if (
      state.subscription.specialCodeExpiresAt &&
      !state.subscription.googlePlayProductId
    ) {
      const localExp = loadSpecialCodeExpiryFromLocalStorage();
      const targetIso = localExp || state.subscription.specialCodeExpiresAt;
      const exp = new Date(targetIso).getTime();
      if (!Number.isNaN(exp)) {
        return Date.now() >= exp;
      }
    }
    return false;
  }, [state.isShopInitialized, state.subscription]);

  const upgradePlanDemo = useCallback(
    (
      plan: Exclude<PlanTier, 'TRIAL'>,
      billingCycle: BillingCycle = 'MONTHLY',
      productId?: string
    ) => {
      setState((prev) => ({
        ...prev,
        subscription: {
          ...prev.subscription,
          plan,
          billingCycle,
          googlePlayProductId: productId || '',
          specialCodeExpiresAt: undefined,
          upgradedAt: new Date().toISOString(),
        },
        pendingSync: enqueueSync(prev, 'SHOP', 'root', `Upgraded plan to ${plan}`),
      }));
      setIsPaywallOpen(false);
    },
    []
  );

  const activateSpecialCode = useCallback(
    async (rawCode: string): Promise<SpecialCodeActivationResult> => {
      const cur = stateRef.current;
      const usedByLabel =
        [cur.shopProfile.phone, cur.shopProfile.shopName].filter(Boolean).join(' - ') ||
        cur.shopProfile.adminName ||
        activeUser?.displayName ||
        'Muso POS User';

      const res = await activateSpecialCodeWithSupabase({
        rawCode,
        usedByLabel,
      });

      if (res.valid && res.plan) {
        const nowIso = new Date().toISOString();
        setState((prev) => ({
          ...prev,
          subscription: {
            ...prev.subscription,
            plan: res.plan!,
            upgradedAt: nowIso,
            googlePlayProductId: '',
            testingUnlocked: false,
            specialCode: res.code,
            specialCodeDays: res.days,
            specialCodeExpiresAt: res.expiresAt,
          },
          pendingSync: enqueueSync(
            prev,
            'SHOP',
            'root',
            `Activated ${res.plan} via Special Code (${res.days} days)`
          ),
        }));
        setStatusToast(res.message);
      }

      return res;
    },
    [activeUser]
  );

  const restorePurchase = useCallback(async (): Promise<{ ok: boolean; message: string }> => {
    if (state.subscription.plan !== 'TRIAL') {
      setIsPaywallOpen(false);
      return {
        ok: true,
        message: `Restored active ${state.subscription.plan} subscription.`,
      };
    }
    if (cloudUser && isOnline && state.shopProfile.shopId && state.shopProfile.shopCode) {
      try {
        const targetShopCode = normalizeShopCode(state.shopProfile.shopCode);
        const targetShopId =
          state.shopProfile.shopId || (await findUserCloudShopId(cloudUser.uid, targetShopCode));
        if (targetShopId && targetShopCode) {
          const remote = await pullShopFromCloud(targetShopId, targetShopCode);
          if (remote && remote.subscription.plan !== 'TRIAL') {
            setState((prev) => ({
              ...prev,
              subscription: remote.subscription,
            }));
            setIsPaywallOpen(false);
            return {
              ok: true,
              message: `Restored ${remote.subscription.plan} purchase from cloud account.`,
            };
          }
        }
      } catch (err) {
        if (isFirestoreQuotaError(err)) {
          quotaCooldownUntilRef.current = Date.now() + 5 * 60 * 1000;
          return {
            ok: false,
            message: 'Cloud quota limit reached temporarily. Please try again in a few minutes.',
          };
        }
      }
    }
    return {
      ok: false,
      message: 'No existing Google Play subscription found for this account.',
    };
  }, [state.subscription.plan, state.shopProfile.shopId, state.shopProfile.shopCode, cloudUser, isOnline]);

  const unlockForTesting = useCallback((code: string): { ok: boolean; error?: string } => {
    if (code.trim() !== '123456') {
      return { ok: false, error: 'Invalid test code. Enter 123456.' };
    }
    setState((prev) => ({
      ...prev,
      subscription: {
        ...prev.subscription,
        testingUnlocked: true,
      },
    }));
    setIsPaywallOpen(false);
    return { ok: true };
  }, []);

  const openPaywall = useCallback(() => setIsPaywallOpen(true), []);
  const closePaywall = useCallback(() => setIsPaywallOpen(false), []);

  const checkProductLimit = useCallback((): { allowed: boolean; upgradeMessage?: string } => {
    if (state.subscription.testingUnlocked || state.subscription.plan === 'TRIAL') {
      return { allowed: true };
    }
    if (state.subscription.plan === 'STARTER' && state.products.length >= 500) {
      return {
        allowed: false,
        upgradeMessage: 'Starter allows up to 500 products. Upgrade to Growth.',
      };
    }
    if (state.subscription.plan === 'GROWTH' && state.products.length >= 2000) {
      return {
        allowed: false,
        upgradeMessage: 'Growth allows up to 2000 products. Upgrade to Pro.',
      };
    }
    return { allowed: true };
  }, [state.subscription, state.products.length]);

  const checkUserLimit = useCallback((): { allowed: boolean; upgradeMessage?: string } => {
    if (state.subscription.testingUnlocked || state.subscription.plan === 'TRIAL') {
      return { allowed: true };
    }
    if (state.subscription.plan === 'STARTER' && state.staffUsers.length >= 3) {
      return {
        allowed: false,
        upgradeMessage: 'Starter allows 3 Users. Upgrade to Growth.',
      };
    }
    if (state.subscription.plan === 'GROWTH' && state.staffUsers.length >= 6) {
      return {
        allowed: false,
        upgradeMessage: 'Growth allows 6 Users. Upgrade to Pro.',
      };
    }
    if (state.subscription.plan === 'PRO' && state.staffUsers.length >= 15) {
      return {
        allowed: false,
        upgradeMessage: 'Pro plan supports up to 15 Users.',
      };
    }
    return { allowed: true };
  }, [state.subscription, state.staffUsers.length]);

  const addTill = useCallback(
    (name: string): { ok: boolean; error?: string; upgradeMessage?: string } => {
      const count = state.tills.length;
      if (!state.subscription.testingUnlocked) {
        if (state.subscription.plan === 'STARTER' && count >= 2) {
          return {
            ok: false,
            error: 'Starter includes 2 Tills.',
            upgradeMessage: 'Upgrade to Growth',
          };
        }
        if (state.subscription.plan === 'GROWTH' && count >= 4) {
          return {
            ok: false,
            error: 'Growth limit reached before 5th Till.',
            upgradeMessage: 'Upgrade to Pro',
          };
        }
        if (state.subscription.plan === 'PRO' && count >= 10) {
          return {
            ok: false,
            error: 'Pro plan supports up to 10 Tills.',
          };
        }
      }
      const newTill: TillRegister = {
        id: makeId('till'),
        name: name.trim() || `Till ${count + 1}`,
        createdAt: new Date().toISOString(),
      };
      setState((prev) => ({
        ...prev,
        tills: [...prev.tills, newTill],
        pendingSync: enqueueSync(prev, 'SHOP', 'root', `Added ${newTill.name}`),
      }));
      return { ok: true };
    },
    [state.tills.length, state.subscription]
  );

  const removeTill = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      tills: prev.tills.length > 1 ? prev.tills.filter((t) => t.id !== id) : prev.tills,
      pendingSync: enqueueSync(prev, 'SHOP', 'root', 'Removed POS till'),
    }));
  }, []);

  // Rating & Feedback actions
  const markRatedNow = useCallback(() => {
    try {
      localStorage.setItem(HAS_RATED_KEY, 'true');
    } catch {
      // ignore
    }
    setRatePrefVersion((v) => v + 1);
    setIsRateModalOpen(false);
  }, []);

  const snoozeRateLater = useCallback(() => {
    try {
      localStorage.setItem(RATE_LATER_DATE_KEY, new Date().toISOString());
      localStorage.setItem(RATE_LATER_SALES_KEY, String(state.sales.length));
    } catch {
      // ignore
    }
    setRatePrefVersion((v) => v + 1);
  }, [state.sales.length]);

  const dismissRateForever = useCallback(() => {
    try {
      localStorage.setItem(RATE_NEVER_SHOW_KEY, 'true');
    } catch {
      // ignore
    }
    setRatePrefVersion((v) => v + 1);
    setIsRateModalOpen(false);
  }, []);

  const openRateModal = useCallback(() => setIsRateModalOpen(true), []);
  const closeRateModal = useCallback(() => setIsRateModalOpen(false), []);
  const openFeedbackModal = useCallback(() => setIsFeedbackModalOpen(true), []);
  const closeFeedbackModal = useCallback(() => setIsFeedbackModalOpen(false), []);

  const shouldShowAutoRatePopup = useMemo(() => {
    void ratePrefVersion;
    if (!state.isShopInitialized || !activeUser) return false;
    if (isTrialExpired || isPaywallOpen) return false;
    if (isInMiddleOfSale) return false;
    if (state.sales.length < 5) return false;

    try {
      if (localStorage.getItem(HAS_RATED_KEY) === 'true') return false;
      if (localStorage.getItem(RATE_NEVER_SHOW_KEY) === 'true') return false;

      const installedRaw = localStorage.getItem(INSTALL_DATE_KEY);
      if (!installedRaw) return false;
      const installedMs = new Date(installedRaw).getTime();
      const threeDaysMs = 3 * 24 * 60 * 60 * 1000;
      if (Date.now() - installedMs < threeDaysMs) return false;

      const laterDateRaw = localStorage.getItem(RATE_LATER_DATE_KEY);
      if (laterDateRaw) {
        const laterMs = new Date(laterDateRaw).getTime();
        const laterSales = Number(localStorage.getItem(RATE_LATER_SALES_KEY) || '0');
        const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;
        const passed30Days = Date.now() - laterMs >= thirtyDaysMs;
        const completed20MoreSales = state.sales.length - laterSales >= 20;
        if (!passed30Days && !completed20MoreSales) {
          return false;
        }
      }
      return true;
    } catch {
      return false;
    }
  }, [
    ratePrefVersion,
    state.isShopInitialized,
    state.sales.length,
    activeUser,
    isTrialExpired,
    isPaywallOpen,
    isInMiddleOfSale,
  ]);

  const addStaffUser = useCallback(
    ({
      displayName,
      phoneOrUsername,
      pin,
      role,
      canApprovePromotions,
      canAddExpenses,
      canApproveExpenses,
    }: {
      displayName: string;
      phoneOrUsername: string;
      pin: string;
      role: UserRole;
      canApprovePromotions?: boolean;
      canAddExpenses?: boolean;
      canApproveExpenses?: boolean;
    }): { ok: boolean; error?: string; upgradeMessage?: string } => {
      if (!activeUser || !activePermissions.canManageUsers) {
        return { ok: false, error: 'No permission to add staff users.' };
      }
      if (activeUser.role !== 'ADMIN' && role === 'ADMIN') {
        return { ok: false, error: 'Only the Shop Owner (Admin) can create an Admin account.' };
      }
      const limitCheck = checkUserLimit();
      if (!limitCheck.allowed) {
        return {
          ok: false,
          error: limitCheck.upgradeMessage,
          upgradeMessage: limitCheck.upgradeMessage,
        };
      }
      const now = new Date().toISOString();
      const newUser: StaffUser = {
        id: makeId('usr'),
        displayName: displayName.trim(),
        phoneOrUsername: phoneOrUsername.trim(),
        pin: pin.trim(),
        role,
        canApprovePromotions:
          canApprovePromotions !== undefined
            ? canApprovePromotions
            : ROLE_DEFINITIONS[role].canApprovePromotions,
        canAddExpenses:
          canAddExpenses !== undefined
            ? canAddExpenses
            : ROLE_DEFINITIONS[role].canAddExpenses,
        canApproveExpenses:
          canApproveExpenses !== undefined
            ? canApproveExpenses
            : ROLE_DEFINITIONS[role].canApproveExpenses,
        status: 'ACTIVE',
        initials: getUserInitials(displayName),
        nextReceiptSeq: 1,
        createdAt: now,
        updatedAt: now,
      };
      setState((prev) => ({
        ...prev,
        staffUsers: [...prev.staffUsers, newUser],
        pendingSync: enqueueSync(prev, 'USER', newUser.id, `Added user ${newUser.displayName}`),
      }));
      return { ok: true };
    },
    [activeUser, activePermissions.canManageUsers, checkUserLimit]
  );

  const updateStaffUser = useCallback(
    (userId: string, patch: Partial<StaffUser>) => {
      if (!activeUser || !activePermissions.canManageUsers) return;
      const target = stateRef.current.staffUsers.find((u) => u.id === userId);
      if (!target) return;
      if (!canManageTargetUser(activeUser.role, target.role, patch.role)) {
        return;
      }
      setState((prev) => ({
        ...prev,
        staffUsers: prev.staffUsers.map((u) => {
          if (u.id !== userId) return u;
          const nextName = patch.displayName ?? u.displayName;
          return {
            ...u,
            ...patch,
            initials: getUserInitials(nextName),
            updatedAt: new Date().toISOString(),
          };
        }),
        pendingSync: enqueueSync(prev, 'USER', userId, 'Updated staff user'),
      }));
    },
    [activeUser, activePermissions.canManageUsers]
  );

  const deleteStaffUser = useCallback(
    (userId: string) => {
      if (!activeUser || !isOwnerAdminRole(activeUser.role) || !activePermissions.canDeleteUsers) {
        return;
      }
      if (userId === activeUser.id) return;
      setState((prev) => ({
        ...prev,
        staffUsers: prev.staffUsers.filter((u) => u.id !== userId),
        pendingSync: enqueueSync(prev, 'USER', userId, 'Deleted staff user', 'DELETE'),
      }));
    },
    [activeUser, activePermissions.canDeleteUsers]
  );

  // Products
  const addProduct = useCallback(
    (input: NewProductInput): Product => {
      const now = new Date().toISOString();
      const baseUnit: UomUnitType = input.baseUnit || 'Units';
      const packSize = Math.max(1, Math.floor(Number(input.packSize) || 1));
      const packCost = Math.max(0, Number(input.packCost) || 0);
      const unitCost = computeUnitCost(packCost, packSize);
      const supplierLinks = normalizeSupplierLinks(input.supplierLinks, input.supplierId);
      const primarySupplierId = getPrimarySupplierId(supplierLinks);
      const prod: Product = {
        id: makeId('prd'),
        name: cleanProductName(input.name),
        sku:
          input.sku?.trim() ||
          `SKU-${Math.floor(1000 + Math.random() * 9000)}`,
        barcode: input.barcode?.trim() || '',
        category: input.category.trim() || 'Other',
        departmentId: input.departmentId || '',
        subCategory: input.subCategory?.trim() || '',
        subDepartmentId: input.subDepartmentId || '',
        packSize,
        packCost: round2(packCost),
        unitCost,
        sellingPrice: round2(Math.max(0, Number(input.sellingPrice) || 0)),
        stockUnits: roundQtyForUom(Number(input.stockUnits) || 0, baseUnit),
        reorderLevel: Math.max(0, Number(input.reorderLevel ?? 5) || 0),
        supplierId: primarySupplierId,
        supplierLinks,
        baseUnit,
        sellingUnits: Array.isArray(input.sellingUnits) ? input.sellingUnits : [],
        createdAt: now,
        updatedAt: now,
        updatedBy: activeUser?.displayName || 'Admin',
      };
      setState((prev) => ({
        ...prev,
        products: [prod, ...prev.products],
        pendingSync: enqueueSync(prev, 'PRODUCT', prod.id, `Added product ${prod.name}`),
      }));
      return prod;
    },
    [activeUser]
  );

  const updateProduct = useCallback(
    (id: string, patch: Partial<Product>) => {
      setState((prev) => {
        const now = new Date().toISOString();
        const existing = prev.products.find((p) => p.id === id);
        if (!existing) return prev;

        const baseUnit: UomUnitType = patch.baseUnit ?? existing.baseUnit ?? 'Units';
        const packSize = Math.max(1, Math.floor(Number(patch.packSize ?? existing.packSize) || 1));
        const packCost = Math.max(0, Number(patch.packCost ?? existing.packCost) || 0);
        const unitCost = computeUnitCost(packCost, packSize);
        const cleanedName =
          patch.name !== undefined ? cleanProductName(patch.name) : existing.name;
        const nextStockUnits =
          patch.stockUnits !== undefined
            ? prev.shopProfile.allowNegativeStock
              ? roundSignedQtyForUom(Number(patch.stockUnits) || 0, baseUnit)
              : roundQtyForUom(Number(patch.stockUnits) || 0, baseUnit)
            : existing.stockUnits;

        let nextAdjustments = prev.stockAdjustments;
        let nextSync = enqueueSync(prev, 'PRODUCT', id, 'Updated product');

        if (patch.stockUnits !== undefined && nextStockUnits !== existing.stockUnits) {
          const signedDelta =
            Math.round((nextStockUnits - existing.stockUnits + Number.EPSILON) * 1000) / 1000;
          const adj: StockAdjustment = {
            id: makeId('adj'),
            productId: existing.id,
            productName: cleanedName,
            category: String(patch.category ?? existing.category) || 'Other',
            subCategory: String(patch.subCategory ?? existing.subCategory ?? ''),
            qtyDeltaUnits: signedDelta,
            unitCost,
            valueUsd: round2(signedDelta * unitCost),
            reason: 'Manual stock edit',
            source: 'MANUAL',
            recordedBy: activeUser?.displayName || 'Admin',
            createdAt: now,
          };
          nextAdjustments = [adj, ...prev.stockAdjustments];
          nextSync = enqueueSync(
            { ...prev, pendingSync: nextSync },
            'STOCK_ADJUSTMENT',
            adj.id,
            `Stock adjustment (${signedDelta > 0 ? `+${signedDelta}` : signedDelta}) on ${adj.productName}`
          );
        }

        return {
          ...prev,
          products: prev.products.map((p) => {
            if (p.id !== id) return p;
            const nextSupplierLinks =
              patch.supplierLinks !== undefined
                ? normalizeSupplierLinks(patch.supplierLinks, patch.supplierId)
                : patch.supplierId !== undefined
                  ? normalizeSupplierLinks(
                      patch.supplierId
                        ? (() => {
                            const existingLinks = getProductSupplierLinks(p);
                            if (existingLinks.some((l) => l.supplierId === patch.supplierId)) {
                              return existingLinks.map((l) => ({
                                ...l,
                                isPrimary: l.supplierId === patch.supplierId,
                              }));
                            }
                            return [{ supplierId: patch.supplierId, isPrimary: true }, ...existingLinks];
                          })()
                        : [],
                      patch.supplierId
                    )
                  : getProductSupplierLinks(p);
            return {
              ...p,
              ...patch,
              supplierLinks: nextSupplierLinks,
              supplierId: getPrimarySupplierId(nextSupplierLinks),
              name: cleanedName,
              baseUnit,
              packSize,
              packCost: round2(packCost),
              unitCost,
              sellingPrice: round2(Number(patch.sellingPrice ?? p.sellingPrice) || 0),
              stockUnits: nextStockUnits,
              updatedAt: now,
              updatedBy: activeUser?.displayName || 'Admin',
            };
          }),
          stockAdjustments: nextAdjustments,
          pendingSync: nextSync,
        };
      });
    },
    [activeUser]
  );

  const bulkRenameProducts = useCallback(
    (updates: Array<{ id: string; name: string }>): number => {
      const cleanedMap = new Map<string, string>();
      updates.forEach((u) => {
        const cleaned = cleanProductName(u.name);
        if (cleaned) cleanedMap.set(u.id, cleaned);
      });
      if (cleanedMap.size === 0) return 0;

      const now = new Date().toISOString();
      let changedCount = 0;
      setState((prev) => {
        let nextSync = prev.pendingSync;
        const nextProducts = prev.products.map((p) => {
          const nextName = cleanedMap.get(p.id);
          if (!nextName || nextName === p.name) return p;
          changedCount += 1;
          nextSync = enqueueSync(
            { ...prev, pendingSync: nextSync },
            'PRODUCT',
            p.id,
            `Renamed product to ${nextName}`
          );
          return {
            ...p,
            name: nextName,
            updatedAt: now,
            updatedBy: activeUser?.displayName || 'Admin',
          };
        });
        return {
          ...prev,
          products: nextProducts,
          pendingSync: nextSync,
        };
      });
      return changedCount || cleanedMap.size;
    },
    [activeUser]
  );

  const deleteProduct = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      products: prev.products.filter((p) => p.id !== id),
      pendingSync: enqueueSync(prev, 'PRODUCT', id, 'Deleted product', 'DELETE'),
    }));
  }, []);

  const importProductsBatch = useCallback(
    (rows: NewProductInput[]): number => {
      const now = new Date().toISOString();
      const created: Product[] = rows
        .map((r) => ({ ...r, cleanName: cleanProductName(r.name) }))
        .filter((r) => r.cleanName.length > 0)
        .map((r, idx) => {
          const baseUnit: UomUnitType = r.baseUnit || 'Units';
          const packSize = Math.max(1, Math.floor(Number(r.packSize) || 1));
          const packCost = Math.max(0, Number(r.packCost) || 0);
          const supplierLinks = normalizeSupplierLinks(r.supplierLinks, r.supplierId);
          return {
            id: `${makeId('prd')}-${idx}`,
            name: r.cleanName,
            sku: r.sku?.trim() || `SKU-${Math.floor(1000 + Math.random() * 9000)}`,
            barcode: r.barcode?.trim() || '',
            category: r.category?.trim() || 'Other',
            departmentId: r.departmentId || '',
            subCategory: r.subCategory?.trim() || '',
            subDepartmentId: r.subDepartmentId || '',
            packSize,
            packCost: round2(packCost),
            unitCost: computeUnitCost(packCost, packSize),
            sellingPrice: round2(Math.max(0, Number(r.sellingPrice) || 0)),
            stockUnits: roundQtyForUom(Number(r.stockUnits) || 0, baseUnit),
            reorderLevel: Math.max(0, Number(r.reorderLevel ?? 5) || 0),
            supplierId: getPrimarySupplierId(supplierLinks),
            supplierLinks,
            baseUnit,
            sellingUnits: Array.isArray(r.sellingUnits) ? r.sellingUnits : [],
            createdAt: now,
            updatedAt: now,
            updatedBy: activeUser?.displayName || 'Admin',
          };
        });
      if (created.length === 0) return 0;
      setState((prev) => ({
        ...prev,
        products: [...created, ...prev.products],
        pendingSync: enqueueSync(
          prev,
          'PRODUCT',
          'batch',
          `Imported ${created.length} products`
        ),
      }));
      return created.length;
    },
    [activeUser]
  );

  const linkProductToSupplier = useCallback(
    (
      productId: string,
      supplierId: string
    ): { ok: boolean; reason?: 'DUPLICATE' | 'MAX_REACHED' } => {
      const target = stateRef.current.products.find((p) => p.id === productId);
      if (!target) return { ok: false };
      const currentLinks = getProductSupplierLinks(target);
      const res = addSupplierToLinks(currentLinks, { supplierId });
      if (!res.ok) return { ok: false, reason: res.reason };
      const now = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        products: prev.products.map((p) =>
          p.id === productId
            ? {
                ...p,
                supplierLinks: res.links,
                supplierId: getPrimarySupplierId(res.links),
                updatedAt: now,
                updatedBy: activeUser?.displayName || 'Admin',
              }
            : p
        ),
        pendingSync: enqueueSync(prev, 'PRODUCT', productId, `Linked supplier to ${target.name}`),
      }));
      return { ok: true };
    },
    [activeUser]
  );

  const unlinkProductFromSupplier = useCallback(
    (productId: string, supplierId: string) => {
      const now = new Date().toISOString();
      setState((prev) => {
        const target = prev.products.find((p) => p.id === productId);
        if (!target) return prev;
        const nextLinks = removeSupplierFromLinks(getProductSupplierLinks(target), supplierId);
        return {
          ...prev,
          products: prev.products.map((p) =>
            p.id === productId
              ? {
                  ...p,
                  supplierLinks: nextLinks,
                  supplierId: getPrimarySupplierId(nextLinks),
                  updatedAt: now,
                  updatedBy: activeUser?.displayName || 'Admin',
                }
              : p
          ),
          pendingSync: enqueueSync(
            prev,
            'PRODUCT',
            productId,
            `Unlinked supplier from ${target.name}`
          ),
        };
      });
    },
    [activeUser]
  );

  const setProductSupplierLinks = useCallback(
    (productId: string, links: ProductSupplierLink[]) => {
      const now = new Date().toISOString();
      const normalized = normalizeSupplierLinks(links);
      setState((prev) => {
        const target = prev.products.find((p) => p.id === productId);
        if (!target) return prev;
        return {
          ...prev,
          products: prev.products.map((p) =>
            p.id === productId
              ? {
                  ...p,
                  supplierLinks: normalized,
                  supplierId: getPrimarySupplierId(normalized),
                  updatedAt: now,
                  updatedBy: activeUser?.displayName || 'Admin',
                }
              : p
          ),
          pendingSync: enqueueSync(
            prev,
            'PRODUCT',
            productId,
            `Updated suppliers for ${target.name}`
          ),
        };
      });
    },
    [activeUser]
  );

  // Sales / POS & Discount Approval
  const recordSale = useCallback(
    ({
      items,
      cartDiscountType,
      cartDiscountValue,
      discountUsd,
      vatUsd = 0,
      tenders,
      customerId = '',
      creditChargedUsd = 0,
      depositUsedUsd = 0,
      discountApprovedBy,
      discountApprovedById,
      note = '',
    }: {
      items: SaleLineItem[];
      cartDiscountType?: 'AMOUNT' | 'PERCENT';
      cartDiscountValue?: number;
      discountUsd: number;
      vatUsd?: number;
      tenders: SaleTender[];
      customerId?: string;
      creditChargedUsd?: number;
      depositUsedUsd?: number;
      discountApprovedBy?: string;
      discountApprovedById?: string;
      note?: string;
    }): Sale => {
      const cur = stateRef.current;
      const allowNeg = Boolean(cur.shopProfile.allowNegativeStock);
      const qtyCheckMap = new Map<string, number>();
      items.forEach((it) => {
        qtyCheckMap.set(it.productId, (qtyCheckMap.get(it.productId) || 0) + it.qtyUnits);
      });
      if (!allowNeg) {
        for (const [prodId, needed] of qtyCheckMap.entries()) {
          const prod = cur.products.find((p) => p.id === prodId);
          if (prod && needed > prod.stockUnits + 1e-6) {
            throw new Error(
              `Not enough stock - Have ${Math.max(0, prod.stockUnits)}, Need ${needed}`
            );
          }
        }
      }

      const now = new Date().toISOString();
      const user = activeUser || state.staffUsers[0];
      const initials = user ? user.initials || getUserInitials(user.displayName) : 'MP';
      const seqNum = user ? Math.max(1, user.nextReceiptSeq || 1) : state.sales.length + 1;
      const candidateReceipt = formatReceiptNumber(initials, seqNum);
      const existingReceipts = new Set(state.sales.map((s) => s.receiptNumber));
      const { receiptNumber } = resolveUniqueReceiptNumber(candidateReceipt, existingReceipts);

      const subtotalUsd = round2(items.reduce((s, it) => s + it.lineTotal, 0));
      const cleanDiscount = round2(Math.max(0, Number(discountUsd) || 0));
      const cleanVat = round2(Math.max(0, Number(vatUsd) || 0));
      const totalUsd = round2(Math.max(0, subtotalUsd - cleanDiscount + cleanVat));
      const paidUsd = round2(tenders.reduce((s, t) => s + t.amountUsd, 0));
      const changeUsd = round2(
        Math.max(0, paidUsd + depositUsedUsd + creditChargedUsd - totalUsd)
      );
      const profitUsd = round2(
        items.reduce((s, it) => s + it.lineProfit, 0) - cleanDiscount
      );

      const customer = customerId
        ? state.customers.find((c) => c.id === customerId)
        : undefined;
      const cleanNote = (note || '').trim();

      const resolvedTillId =
        deviceTill?.tillId || cur.tills[0]?.id || 'till-1';
      const resolvedTillName =
        deviceTill?.tillName || cur.tills[0]?.name || 'Till 1';

      const sale: Sale = {
        id: makeId('sale'),
        receiptNumber,
        receiptPrefix: initials,
        seqNumber: seqNum,
        cashierId: user?.id || 'admin',
        cashierName: user?.displayName || 'Staff',
        customerId: customer?.id || '',
        customerName: customer?.name || '',
        items,
        subtotalUsd,
        ...(cleanDiscount > 0 && cartDiscountType ? { cartDiscountType } : {}),
        ...(cleanDiscount > 0 && cartDiscountValue !== undefined
          ? { cartDiscountValue: Number(cartDiscountValue) || 0 }
          : {}),
        discountUsd: cleanDiscount,
        ...(cleanVat > 0 ? { vatUsd: cleanVat } : {}),
        totalUsd,
        tenders,
        paidUsd,
        creditChargedUsd: round2(creditChargedUsd),
        depositUsedUsd: round2(depositUsedUsd),
        changeUsd,
        profitUsd,
        discountApprovedBy: discountApprovedBy || undefined,
        discountApprovedById: discountApprovedById || undefined,
        ...(cleanNote ? { note: cleanNote } : {}),
        shopId: cur.shopProfile.shopId || undefined,
        tillId: resolvedTillId,
        tillName: resolvedTillName,
        shiftId: activeShift?.id || '',
        createdAt: now,
      };

      setState((prev) => {
        // Deduct product stock in base units (preserving decimal precision when base unit is KG/Litres/Metres)
        const qtyByProd = new Map<string, number>();
        items.forEach((it) => {
          qtyByProd.set(it.productId, (qtyByProd.get(it.productId) || 0) + it.qtyUnits);
        });
        const nextProducts = prev.products.map((p) => {
          const soldQty = qtyByProd.get(p.id);
          if (!soldQty) return p;
          const nextUnits = prev.shopProfile.allowNegativeStock
            ? roundSignedQtyForUom(p.stockUnits - soldQty, p.baseUnit)
            : roundQtyForUom(Math.max(0, p.stockUnits - soldQty), p.baseUnit);
          return {
            ...p,
            stockUnits: nextUnits,
            updatedAt: now,
            updatedBy: user?.displayName || 'POS',
          };
        });

        // Update cashier nextReceiptSeq
        const nextStaff = prev.staffUsers.map((u) =>
          u.id === user?.id ? { ...u, nextReceiptSeq: (u.nextReceiptSeq || 1) + 1 } : u
        );

        // Update customer balance / deposit if applicable
        const newCustTxs: CustomerTransaction[] = [];
        const nextCustomers = prev.customers.map((c) => {
          if (c.id !== customerId) return c;
          if (creditChargedUsd > 0) {
            newCustTxs.push({
              id: makeId('ctx'),
              customerId: c.id,
              type: 'CREDIT_SALE',
              amountUsd: round2(creditChargedUsd),
              method: 'Credit',
              reference: receiptNumber,
              note: `POS credit sale ${receiptNumber}`,
              recordedBy: user?.displayName || 'POS',
              createdAt: now,
            });
          }
          if (depositUsedUsd > 0) {
            newCustTxs.push({
              id: makeId('ctx'),
              customerId: c.id,
              type: 'DEPOSIT_USE',
              amountUsd: round2(depositUsedUsd),
              method: 'Deposit',
              reference: receiptNumber,
              note: `Advance deposit applied on ${receiptNumber}`,
              recordedBy: user?.displayName || 'POS',
              createdAt: now,
            });
          }
          return {
            ...c,
            balanceOwedUsd: round2(c.balanceOwedUsd + creditChargedUsd),
            advanceDepositUsd: round2(Math.max(0, c.advanceDepositUsd - depositUsedUsd)),
            updatedAt: now,
          };
        });

        // Update active shift stats
        const nextShifts = prev.shifts.map((sh) => {
          if (sh.id !== activeShift?.id) return sh;
          const cashAdded = tenders
            .filter((t) => t.method === 'Cash')
            .reduce((s, t) => s + t.amountUsd, 0);
          return {
            ...sh,
            salesCount: sh.salesCount + 1,
            salesTotalUsd: round2(sh.salesTotalUsd + totalUsd),
            expectedCashUsd: round2(sh.expectedCashUsd + Math.max(0, cashAdded - changeUsd)),
          };
        });

        return {
          ...prev,
          products: nextProducts,
          staffUsers: nextStaff,
          customers: nextCustomers,
          customerTransactions: [...newCustTxs, ...prev.customerTransactions],
          shifts: nextShifts,
          sales: [sale, ...prev.sales],
          pendingSync: enqueueSync(prev, 'SALE', sale.id, `Sale ${receiptNumber} (${totalUsd.toFixed(2)})`),
        };
      });

      return sale;
    },
    [activeUser, state.staffUsers, state.sales, state.customers, activeShift, deviceTill]
  );

  const updateSaleNote = useCallback(
    (saleId: string, newNote: string): { ok: boolean; error?: string } => {
      if (!activeUser || activeUser.role !== 'ADMIN') {
        return { ok: false, error: 'Only Admin can edit a sale note after checkout.' };
      }
      const cleanNote = newNote.trim();
      const now = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        sales: prev.sales.map((s) =>
          s.id === saleId
            ? {
                ...s,
                note: cleanNote,
                noteEditedBy: activeUser.displayName,
                noteEditedAt: now,
              }
            : s
        ),
        pendingSync: enqueueSync(
          prev,
          'SALE',
          saleId,
          `Edited sale note by ${activeUser.displayName}`
        ),
      }));
      return { ok: true };
    },
    [activeUser]
  );

  const verifyApproverPin = useCallback(
    (pin: string): { ok: boolean; approver?: StaffUser; error?: string } => {
      const cleanPin = pin.trim();
      if (!/^\d{4}$/.test(cleanPin)) {
        return { ok: false, error: 'Enter a valid 4-digit Approver PIN.' };
      }
      const matches = stateRef.current.staffUsers.filter(
        (u) => u.status === 'ACTIVE' && u.pin === cleanPin
      );
      if (matches.length === 0) {
        return { ok: false, error: 'Invalid PIN. Check Approver PIN.' };
      }
      const authorized = matches.find((u) => {
        const canApprove =
          u.canApprovePromotions !== undefined
            ? u.canApprovePromotions
            : ROLE_DEFINITIONS[u.role]?.canApprovePromotions;
        return Boolean(canApprove);
      });
      if (!authorized) {
        return {
          ok: false,
          error: 'User lacks "Approve Promotions / Discounts" permission.',
        };
      }
      return { ok: true, approver: authorized };
    },
    []
  );

  const holdSaleForDiscountApproval = useCallback(
    ({
      customerId,
      customerName,
      items,
      subtotalUsd,
      cartDiscountType,
      cartDiscountValue,
      cartDiscountUsd,
      totalDiscountUsd,
      vatUsd = 0,
      totalUsd,
      tenders,
      creditChargedUsd,
      depositUsedUsd,
      note = '',
    }: {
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
    }): HeldDiscountSale => {
      const now = new Date().toISOString();
      const held: HeldDiscountSale = {
        id: makeId('hold'),
        status: 'WAITING_DISCOUNT_APPROVAL',
        cashierId: activeUser?.id || 'cashier',
        cashierName: activeUser?.displayName || 'Cashier',
        customerId,
        customerName,
        items,
        subtotalUsd: round2(subtotalUsd),
        ...(cartDiscountType ? { cartDiscountType } : {}),
        ...(cartDiscountValue !== undefined ? { cartDiscountValue } : {}),
        cartDiscountUsd: round2(cartDiscountUsd),
        totalDiscountUsd: round2(totalDiscountUsd),
        ...(vatUsd > 0 ? { vatUsd: round2(vatUsd) } : {}),
        totalUsd: round2(totalUsd),
        tenders,
        creditChargedUsd: round2(creditChargedUsd),
        depositUsedUsd: round2(depositUsedUsd),
        ...(note.trim() ? { note: note.trim() } : {}),
        createdAt: now,
        updatedAt: now,
      };
      setState((prev) => ({
        ...prev,
        heldSales: [held, ...prev.heldSales],
        pendingSync: enqueueSync(
          prev,
          'HELD_SALE',
          held.id,
          `Sale on hold for discount approval ($${held.totalDiscountUsd.toFixed(2)})`
        ),
      }));
      return held;
    },
    [activeUser]
  );

  const approveHeldSaleWithPin = useCallback(
    ({
      heldSaleId,
      approverPin,
    }: {
      heldSaleId: string;
      approverPin: string;
    }): { ok: boolean; sale?: Sale; error?: string } => {
      const held = stateRef.current.heldSales.find((h) => h.id === heldSaleId);
      if (!held) {
        return { ok: false, error: 'Held sale no longer exists.' };
      }
      const authRes = verifyApproverPin(approverPin);
      if (!authRes.ok || !authRes.approver) {
        return { ok: false, error: authRes.error || 'Approver verification failed.' };
      }

      let sale: Sale;
      try {
        sale = recordSale({
          items: held.items,
          cartDiscountType: held.cartDiscountType,
          cartDiscountValue: held.cartDiscountValue,
          discountUsd: held.cartDiscountUsd,
          vatUsd: held.vatUsd,
          tenders: held.tenders,
          customerId: held.customerId,
          creditChargedUsd: held.creditChargedUsd,
          depositUsedUsd: held.depositUsedUsd,
          discountApprovedBy: authRes.approver.displayName,
          discountApprovedById: authRes.approver.id,
          note: held.note,
        });
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Insufficient stock for held sale.',
        };
      }

      setState((prev) => ({
        ...prev,
        heldSales: prev.heldSales.filter((h) => h.id !== heldSaleId),
        pendingSync: enqueueSync(
          prev,
          'HELD_SALE',
          heldSaleId,
          `Discount approved by ${authRes.approver!.displayName}`,
          'DELETE'
        ),
      }));
      return { ok: true, sale };
    },
    [verifyApproverPin, recordSale]
  );

  const rejectHeldSale = useCallback((heldSaleId: string) => {
    setState((prev) => ({
      ...prev,
      heldSales: prev.heldSales.filter((h) => h.id !== heldSaleId),
      pendingSync: enqueueSync(
        prev,
        'HELD_SALE',
        heldSaleId,
        'Rejected held discount sale',
        'DELETE'
      ),
    }));
  }, []);

  // Promotions
  const createPromotion = useCallback(
    ({
      name,
      productIds,
      departmentFilter,
      subDepartmentFilter,
      type,
      discountValue,
      buyQty,
      getQty,
      dateFrom,
      dateTo,
    }: {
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
    }): Promotion => {
      const now = new Date().toISOString();
      const promo: Promotion = {
        id: makeId('promo'),
        name: name.trim(),
        productIds,
        departmentFilter: departmentFilter || 'ALL',
        subDepartmentFilter: subDepartmentFilter || 'ALL',
        type,
        discountValue: round2(Math.max(0, Number(discountValue) || 0)),
        buyQty: type === 'BUY_X_GET_Y' ? Math.max(1, Math.floor(Number(buyQty) || 1)) : undefined,
        getQty: type === 'BUY_X_GET_Y' ? Math.max(1, Math.floor(Number(getQty) || 1)) : undefined,
        dateFrom,
        dateTo,
        status: 'PENDING',
        createdByUserId: activeUser?.id || 'staff',
        createdByName: activeUser?.displayName || 'Staff',
        createdAt: now,
        updatedAt: now,
      };
      setState((prev) => ({
        ...prev,
        promotions: [promo, ...prev.promotions],
        pendingSync: enqueueSync(prev, 'PROMOTION', promo.id, `Created promo ${promo.name}`),
      }));
      return promo;
    },
    [activeUser]
  );

  const approvePromotion = useCallback(
    (promoId: string): { ok: boolean; error?: string } => {
      if (!activeUser) return { ok: false, error: 'Login required.' };
      if (!activePermissions.canApprovePromotions) {
        return {
          ok: false,
          error: 'Permission denied. Only users with "Approve Promotions / Discounts" can approve.',
        };
      }
      const promo = stateRef.current.promotions.find((p) => p.id === promoId);
      if (!promo) return { ok: false, error: 'Promotion not found.' };
      if (promo.createdByUserId === activeUser.id && activeUser.role !== 'ADMIN') {
        return {
          ok: false,
          error: 'Staff cannot approve their own promotion. Another Manager or Admin must approve.',
        };
      }
      const now = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        promotions: prev.promotions.map((p) =>
          p.id === promoId
            ? {
                ...p,
                status: 'APPROVED' as PromotionStatus,
                approvedByUserId: activeUser.id,
                approvedByName: activeUser.displayName,
                approvedAt: now,
                updatedAt: now,
              }
            : p
        ),
        pendingSync: enqueueSync(
          prev,
          'PROMOTION',
          promoId,
          `Approved promo by ${activeUser.displayName}`
        ),
      }));
      return { ok: true };
    },
    [activeUser, activePermissions.canApprovePromotions]
  );

  const rejectPromotion = useCallback(
    (promoId: string, reason = ''): { ok: boolean; error?: string } => {
      if (!activeUser) return { ok: false, error: 'Login required.' };
      if (!activePermissions.canApprovePromotions) {
        return {
          ok: false,
          error: 'Permission denied. Only users with "Approve Promotions / Discounts" can reject.',
        };
      }
      const now = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        promotions: prev.promotions.map((p) =>
          p.id === promoId
            ? {
                ...p,
                status: 'REJECTED' as PromotionStatus,
                approvedByUserId: activeUser.id,
                approvedByName: activeUser.displayName,
                rejectionReason: reason.trim(),
                approvedAt: now,
                updatedAt: now,
              }
            : p
        ),
        pendingSync: enqueueSync(
          prev,
          'PROMOTION',
          promoId,
          `Rejected promo by ${activeUser.displayName}`
        ),
      }));
      return { ok: true };
    },
    [activeUser, activePermissions.canApprovePromotions]
  );

  const deletePromotion = useCallback((promoId: string) => {
    setState((prev) => ({
      ...prev,
      promotions: prev.promotions.filter((p) => p.id !== promoId),
      pendingSync: enqueueSync(prev, 'PROMOTION', promoId, 'Deleted promotion', 'DELETE'),
    }));
  }, []);

  // Quotations (NEVER touch stock or customer balances until Converted to Sale)
  const createQuotation = useCallback(
    ({
      customerId,
      customerName,
      customerPhone = '',
      date,
      validUntil,
      referenceNumber = '',
      items,
      notes = '',
    }: {
      customerId: string;
      customerName: string;
      customerPhone?: string;
      date: string;
      validUntil: string;
      referenceNumber?: string;
      items: QuotationLineItem[];
      notes?: string;
    }): Quotation => {
      const now = new Date().toISOString();
      const seq = stateRef.current.quotations.length + 1;
      const quotationNumber = `QTN-${String(seq).padStart(4, '0')}`;
      const subtotalUsd = round2(
        items.reduce((s, it) => s + it.qty * it.unitPrice, 0)
      );
      const discountTotalUsd = round2(
        items.reduce((s, it) => s + (Number(it.discountUsd) || 0), 0)
      );
      const totalUsd = round2(items.reduce((s, it) => s + it.lineTotal, 0));

      const quotation: Quotation = {
        id: makeId('qtn'),
        quotationNumber,
        referenceNumber: referenceNumber.trim() || `REF-${quotationNumber}`,
        customerId,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        date,
        validUntil,
        status: 'DRAFT',
        items,
        subtotalUsd,
        discountTotalUsd,
        totalUsd,
        notes: notes.trim(),
        createdBy: activeUser?.displayName || 'Staff',
        createdAt: now,
        updatedAt: now,
      };
      setState((prev) => ({
        ...prev,
        quotations: [quotation, ...prev.quotations],
        pendingSync: enqueueSync(prev, 'QUOTATION', quotation.id, `Created ${quotationNumber}`),
      }));
      return quotation;
    },
    [activeUser]
  );

  const updateQuotationStatus = useCallback(
    (quotationId: string, status: QuotationStatus) => {
      const now = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        quotations: prev.quotations.map((q) => {
          if (q.id !== quotationId || q.status === 'CONVERTED') return q;
          return { ...q, status, updatedAt: now };
        }),
        pendingSync: enqueueSync(prev, 'QUOTATION', quotationId, `Quotation -> ${status}`),
      }));
    },
    []
  );

  const convertQuotationToSale = useCallback(
    ({
      quotationId,
      method,
      currency,
      reference = '',
    }: {
      quotationId: string;
      method: PaymentMethod;
      currency: CurrencyCode;
      reference?: string;
    }): { ok: boolean; sale?: Sale; error?: string } => {
      const quotation = stateRef.current.quotations.find((q) => q.id === quotationId);
      if (!quotation) return { ok: false, error: 'Quotation not found.' };
      if (quotation.status === 'CONVERTED') {
        return { ok: false, error: 'Quotation is already converted to a sale.' };
      }
      if (quotation.status === 'REJECTED') {
        return { ok: false, error: 'Rejected quotations cannot be converted.' };
      }
      if (quotation.items.length === 0) {
        return { ok: false, error: 'Quotation has no product lines.' };
      }

      const prodMap = new Map(stateRef.current.products.map((p) => [p.id, p]));
      const saleItems: SaleLineItem[] = quotation.items.map((it) => {
        const prod = prodMap.get(it.productId);
        const lineTotal = round2(it.lineTotal);
        const lineCost = round2(it.qtyUnits * it.unitCost);
        const effectivePerBaseUnit =
          it.qtyUnits > 0 ? round2(lineTotal / it.qtyUnits) : round2(it.unitPrice);
        return {
          productId: it.productId,
          productName: it.productName,
          packSize: prod?.packSize || 1,
          qtyUnits: it.qtyUnits,
          unitName: it.unitName,
          conversionFactor: it.conversionFactor,
          displayQty: it.qty,
          unitPrice: effectivePerBaseUnit,
          unitCost: it.unitCost,
          lineDiscountUsd: round2(it.discountUsd || 0),
          lineTotal,
          lineProfit: round2(lineTotal - lineCost),
        };
      });

      const totalUsd = round2(saleItems.reduce((s, it) => s + it.lineTotal, 0));
      const rates = stateRef.current.shopProfile.currencyRates;
      const rate = Math.max(0.0001, Number(rates[currency]) || 1);
      const isCredit = method === 'Credit';
      const tenders: SaleTender[] = isCredit
        ? []
        : [
            {
              method,
              currency,
              amount: round2(totalUsd * rate),
              amountUsd: totalUsd,
              reference: reference || quotation.quotationNumber,
            },
          ];

      let sale: Sale;
      try {
        sale = recordSale({
          items: saleItems,
          discountUsd: 0,
          tenders,
          customerId: quotation.customerId,
          creditChargedUsd: isCredit ? totalUsd : 0,
          depositUsedUsd: 0,
        });
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Insufficient stock to convert quotation.',
        };
      }

      const now = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        quotations: prev.quotations.map((q) =>
          q.id === quotationId
            ? { ...q, status: 'CONVERTED', convertedSaleId: sale.id, updatedAt: now }
            : q
        ),
        pendingSync: enqueueSync(
          prev,
          'QUOTATION',
          quotationId,
          `Converted ${quotation.quotationNumber} to Sale ${sale.receiptNumber}`
        ),
      }));

      return { ok: true, sale };
    },
    [recordSale]
  );

  // Customers & Suppliers
  const addCustomer = useCallback(
    (input: {
      name: string;
      phone: string;
      email?: string;
      address?: string;
      creditLimitUsd?: number;
      notes?: string;
    }): Customer => {
      const now = new Date().toISOString();
      const cust: Customer = {
        id: makeId('cust'),
        name: input.name.trim(),
        phone: input.phone.trim(),
        email: input.email?.trim() || '',
        address: input.address?.trim() || '',
        creditLimitUsd: round2(Number(input.creditLimitUsd) || 0),
        balanceOwedUsd: 0,
        advanceDepositUsd: 0,
        notes: input.notes?.trim() || '',
        createdAt: now,
        updatedAt: now,
      };
      setState((prev) => ({
        ...prev,
        customers: [cust, ...prev.customers],
        pendingSync: enqueueSync(prev, 'CUSTOMER', cust.id, `Added customer ${cust.name}`),
      }));
      return cust;
    },
    []
  );

  const updateCustomer = useCallback((id: string, patch: Partial<Customer>) => {
    setState((prev) => ({
      ...prev,
      customers: prev.customers.map((c) =>
        c.id === id ? { ...c, ...patch, updatedAt: new Date().toISOString() } : c
      ),
      pendingSync: enqueueSync(prev, 'CUSTOMER', id, 'Updated customer'),
    }));
  }, []);

  const recordCustomerPayment = useCallback(
    ({
      customerId,
      type,
      amountUsd,
      method,
      reference = '',
      note = '',
    }: {
      customerId: string;
      type: 'DEBT_PAYMENT' | 'DEPOSIT_TOPUP';
      amountUsd: number;
      method: string;
      reference?: string;
      note?: string;
    }) => {
      const now = new Date().toISOString();
      const tx: CustomerTransaction = {
        id: makeId('ctx'),
        customerId,
        type,
        amountUsd: round2(amountUsd),
        method,
        reference: reference.trim(),
        note: note.trim(),
        recordedBy: activeUser?.displayName || 'Staff',
        createdAt: now,
      };
      setState((prev) => ({
        ...prev,
        customers: prev.customers.map((c) => {
          if (c.id !== customerId) return c;
          if (type === 'DEBT_PAYMENT') {
            return {
              ...c,
              balanceOwedUsd: round2(Math.max(0, c.balanceOwedUsd - amountUsd)),
              updatedAt: now,
            };
          }
          return {
            ...c,
            advanceDepositUsd: round2(c.advanceDepositUsd + amountUsd),
            updatedAt: now,
          };
        }),
        customerTransactions: [tx, ...prev.customerTransactions],
        pendingSync: enqueueSync(prev, 'CUSTOMER_TX', tx.id, `Customer ${type}`),
      }));
    },
    [activeUser]
  );

  const addSupplier = useCallback(
    (input: {
      name: string;
      phone: string;
      email?: string;
      address?: string;
      notes?: string;
    }): Supplier => {
      const cleanedName = fixBusinessText(input.name);
      if (isBannedSupplierName(cleanedName)) {
        throw new Error('Bakers Inn Bread is a product, not a supplier.');
      }
      const now = new Date().toISOString();
      const supplier: Supplier = {
        id: makeId('sup'),
        name: cleanedName,
        phone: input.phone.trim(),
        email: input.email?.trim() || '',
        address: input.address?.trim() || '',
        notes: input.notes?.trim() || '',
        createdAt: now,
        updatedAt: now,
      };
      setState((prev) => ({
        ...prev,
        suppliers: [supplier, ...prev.suppliers],
        pendingSync: enqueueSync(prev, 'SUPPLIER', supplier.id, `Added supplier ${supplier.name}`),
      }));
      return supplier;
    },
    []
  );

  const updateSupplier = useCallback((id: string, patch: Partial<Supplier>) => {
    const cleanedName = patch.name !== undefined ? fixBusinessText(patch.name) : undefined;
    if (cleanedName && isBannedSupplierName(cleanedName)) {
      throw new Error('Bakers Inn Bread is a product, not a supplier.');
    }
    setState((prev) => ({
      ...prev,
      suppliers: prev.suppliers.map((s) =>
        s.id === id
          ? {
              ...s,
              ...patch,
              ...(cleanedName !== undefined ? { name: cleanedName } : {}),
              updatedAt: new Date().toISOString(),
            }
          : s
      ),
      pendingSync: enqueueSync(prev, 'SUPPLIER', id, 'Updated supplier'),
    }));
  }, []);

  const deleteSupplier = useCallback(
    (supplierId: string): { ok: boolean; unlinkedCount: number } => {
      const now = new Date().toISOString();
      const cur = stateRef.current;
      const target = cur.suppliers.find((s) => s.id === supplierId);
      if (!target) return { ok: false, unlinkedCount: 0 };

      const linkedProducts = cur.products.filter((p) =>
        isProductLinkedToSupplier(p, supplierId)
      );
      const unlinkedCount = linkedProducts.length;

      setState((prev) => {
        let nextSync = enqueueSync(
          prev,
          'SUPPLIER',
          supplierId,
          `Deleted supplier ${target.name}`,
          'DELETE'
        );
        const nextProducts = prev.products.map((p) => {
          if (!isProductLinkedToSupplier(p, supplierId)) return p;
          const nextLinks = removeSupplierFromLinks(getProductSupplierLinks(p), supplierId);
          const nextPrimaryId = getPrimarySupplierId(nextLinks);
          nextSync = enqueueSync(
            { ...prev, pendingSync: nextSync },
            'PRODUCT',
            p.id,
            nextPrimaryId
              ? `Removed deleted supplier from ${p.name}`
              : `Set ${p.name} supplier to No Supplier`
          );
          return {
            ...p,
            supplierLinks: nextLinks,
            supplierId: nextPrimaryId,
            updatedAt: now,
            updatedBy: activeUser?.displayName || 'Admin',
          };
        });
        return {
          ...prev,
          suppliers: prev.suppliers.filter((s) => s.id !== supplierId),
          products: nextProducts,
          pendingSync: nextSync,
        };
      });

      if (unlinkedCount > 0) {
        setStatusToast(
          `Supplier "${target.name}" deleted. ${unlinkedCount} product(s) kept and set to "No Supplier".`
        );
      } else {
        setStatusToast(`Supplier "${target.name}" deleted.`);
      }
      return { ok: true, unlinkedCount };
    },
    [activeUser]
  );

  const addDepartment = useCallback(
    (name: string): { ok: boolean; department?: Department; error?: string } => {
      const clean = name.trim();
      if (!clean) return { ok: false, error: 'Enter a Department name.' };
      const cur = stateRef.current;
      if (cur.departments.some((d) => d.name.trim().toLowerCase() === clean.toLowerCase())) {
        return { ok: false, error: `Department "${clean}" already exists.` };
      }
      const now = new Date().toISOString();
      const dept: Department = {
        id: makeId('dept'),
        name: clean,
        subDepartments: [],
        createdAt: now,
        updatedAt: now,
      };
      setState((prev) => ({
        ...prev,
        departments: [...prev.departments, dept],
        pendingSync: enqueueSync(prev, 'DEPARTMENT', dept.id, `Added department ${clean}`),
      }));
      return { ok: true, department: dept };
    },
    []
  );

  const updateDepartment = useCallback(
    (departmentId: string, newName: string): { ok: boolean; error?: string } => {
      const clean = newName.trim();
      if (!clean) return { ok: false, error: 'Department name cannot be empty.' };
      const cur = stateRef.current;
      const target = cur.departments.find((d) => d.id === departmentId);
      if (!target) return { ok: false, error: 'Department not found.' };
      if (
        cur.departments.some(
          (d) =>
            d.id !== departmentId && d.name.trim().toLowerCase() === clean.toLowerCase()
        )
      ) {
        return { ok: false, error: `Another department named "${clean}" already exists.` };
      }
      const oldNameLower = target.name.trim().toLowerCase();
      const now = new Date().toISOString();

      setState((prev) => {
        let nextSync = enqueueSync(
          prev,
          'DEPARTMENT',
          departmentId,
          `Renamed department ${target.name} -> ${clean}`
        );
        const nextProducts = prev.products.map((p) => {
          const matches =
            p.departmentId === departmentId ||
            (p.category || '').trim().toLowerCase() === oldNameLower;
          if (!matches) return p;
          nextSync = enqueueSync(
            { ...prev, pendingSync: nextSync },
            'PRODUCT',
            p.id,
            `Updated department on ${p.name}`
          );
          return {
            ...p,
            departmentId,
            category: clean,
            updatedAt: now,
          };
        });
        const nextAdjustments = prev.stockAdjustments.map((adj) =>
          (adj.category || '').trim().toLowerCase() === oldNameLower
            ? { ...adj, category: clean }
            : adj
        );
        const nextStockwalks = prev.stockwalks.map((sw) => ({
          ...sw,
          items: sw.items.map((it) =>
            (it.category || '').trim().toLowerCase() === oldNameLower
              ? { ...it, category: clean }
              : it
          ),
        }));
        return {
          ...prev,
          departments: prev.departments.map((d) =>
            d.id === departmentId ? { ...d, name: clean, updatedAt: now } : d
          ),
          products: nextProducts,
          stockAdjustments: nextAdjustments,
          stockwalks: nextStockwalks,
          pendingSync: nextSync,
        };
      });
      return { ok: true };
    },
    []
  );

  const deleteDepartment = useCallback(
    (departmentId: string): { ok: boolean; error?: string } => {
      const cur = stateRef.current;
      const target = cur.departments.find((d) => d.id === departmentId);
      if (!target) return { ok: false, error: 'Department not found.' };
      const targetLower = target.name.trim().toLowerCase();
      const usedCount = cur.products.filter(
        (p) =>
          p.departmentId === departmentId ||
          (p.category || '').trim().toLowerCase() === targetLower
      ).length;
      if (usedCount > 0) {
        return {
          ok: false,
          error: `Cannot delete "${target.name}" because ${usedCount} product(s) are assigned to it. Move or delete those products first.`,
        };
      }
      setState((prev) => ({
        ...prev,
        departments: prev.departments.filter((d) => d.id !== departmentId),
        pendingSync: enqueueSync(
          prev,
          'DEPARTMENT',
          departmentId,
          `Deleted department ${target.name}`,
          'DELETE'
        ),
      }));
      return { ok: true };
    },
    []
  );

  const addSubDepartment = useCallback(
    (departmentId: string, name: string): { ok: boolean; error?: string } => {
      const clean = name.trim();
      if (!clean) return { ok: false, error: 'Enter a Sub-Department name.' };
      const cur = stateRef.current;
      const dept = cur.departments.find((d) => d.id === departmentId);
      if (!dept) return { ok: false, error: 'Department not found.' };
      if (
        dept.subDepartments.some(
          (s) => s.name.trim().toLowerCase() === clean.toLowerCase()
        )
      ) {
        return {
          ok: false,
          error: `Sub-Department "${clean}" already exists in ${dept.name}.`,
        };
      }
      const now = new Date().toISOString();
      const sub = {
        id: makeId('sub'),
        name: clean,
        createdAt: now,
        updatedAt: now,
      };
      setState((prev) => ({
        ...prev,
        departments: prev.departments.map((d) =>
          d.id === departmentId
            ? { ...d, subDepartments: [...d.subDepartments, sub], updatedAt: now }
            : d
        ),
        pendingSync: enqueueSync(
          prev,
          'DEPARTMENT',
          departmentId,
          `Added sub-department ${clean} to ${dept.name}`
        ),
      }));
      return { ok: true };
    },
    []
  );

  const updateSubDepartment = useCallback(
    (
      departmentId: string,
      subDepartmentId: string,
      newName: string
    ): { ok: boolean; error?: string } => {
      const clean = newName.trim();
      if (!clean) return { ok: false, error: 'Sub-Department name cannot be empty.' };
      const cur = stateRef.current;
      const dept = cur.departments.find((d) => d.id === departmentId);
      if (!dept) return { ok: false, error: 'Department not found.' };
      const sub = dept.subDepartments.find((s) => s.id === subDepartmentId);
      if (!sub) return { ok: false, error: 'Sub-Department not found.' };
      if (
        dept.subDepartments.some(
          (s) =>
            s.id !== subDepartmentId && s.name.trim().toLowerCase() === clean.toLowerCase()
        )
      ) {
        return { ok: false, error: `"${clean}" already exists in ${dept.name}.` };
      }

      const deptLower = dept.name.trim().toLowerCase();
      const oldSubLower = sub.name.trim().toLowerCase();
      const now = new Date().toISOString();

      setState((prev) => {
        let nextSync = enqueueSync(
          prev,
          'DEPARTMENT',
          departmentId,
          `Renamed sub-department ${sub.name} -> ${clean}`
        );
        const nextProducts = prev.products.map((p) => {
          const inDept =
            p.departmentId === departmentId ||
            (p.category || '').trim().toLowerCase() === deptLower;
          const matchesSub =
            p.subDepartmentId === subDepartmentId ||
            (p.subCategory || '').trim().toLowerCase() === oldSubLower;
          if (!inDept || !matchesSub) return p;
          nextSync = enqueueSync(
            { ...prev, pendingSync: nextSync },
            'PRODUCT',
            p.id,
            `Updated sub-department on ${p.name}`
          );
          return {
            ...p,
            departmentId,
            subDepartmentId,
            subCategory: clean,
            updatedAt: now,
          };
        });
        const nextAdjustments = prev.stockAdjustments.map((adj) =>
          (adj.category || '').trim().toLowerCase() === deptLower &&
          (adj.subCategory || '').trim().toLowerCase() === oldSubLower
            ? { ...adj, subCategory: clean }
            : adj
        );
        const nextStockwalks = prev.stockwalks.map((sw) => ({
          ...sw,
          items: sw.items.map((it) =>
            (it.category || '').trim().toLowerCase() === deptLower &&
            (it.subCategory || '').trim().toLowerCase() === oldSubLower
              ? { ...it, subCategory: clean }
              : it
          ),
        }));
        return {
          ...prev,
          departments: prev.departments.map((d) =>
            d.id === departmentId
              ? {
                  ...d,
                  updatedAt: now,
                  subDepartments: d.subDepartments.map((s) =>
                    s.id === subDepartmentId ? { ...s, name: clean, updatedAt: now } : s
                  ),
                }
              : d
          ),
          products: nextProducts,
          stockAdjustments: nextAdjustments,
          stockwalks: nextStockwalks,
          pendingSync: nextSync,
        };
      });
      return { ok: true };
    },
    []
  );

  const deleteSubDepartment = useCallback(
    (departmentId: string, subDepartmentId: string): { ok: boolean; error?: string } => {
      const cur = stateRef.current;
      const dept = cur.departments.find((d) => d.id === departmentId);
      if (!dept) return { ok: false, error: 'Department not found.' };
      const sub = dept.subDepartments.find((s) => s.id === subDepartmentId);
      if (!sub) return { ok: false, error: 'Sub-Department not found.' };
      const deptLower = dept.name.trim().toLowerCase();
      const subLower = sub.name.trim().toLowerCase();
      const usedCount = cur.products.filter((p) => {
        const inDept =
          p.departmentId === departmentId ||
          (p.category || '').trim().toLowerCase() === deptLower;
        const matchesSub =
          p.subDepartmentId === subDepartmentId ||
          (p.subCategory || '').trim().toLowerCase() === subLower;
        return inDept && matchesSub;
      }).length;

      if (usedCount > 0) {
        return {
          ok: false,
          error: `Cannot delete "${sub.name}" because ${usedCount} product(s) are assigned to it. Move or delete those products first.`,
        };
      }

      const now = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        departments: prev.departments.map((d) =>
          d.id === departmentId
            ? {
                ...d,
                updatedAt: now,
                subDepartments: d.subDepartments.filter((s) => s.id !== subDepartmentId),
              }
            : d
        ),
        pendingSync: enqueueSync(
          prev,
          'DEPARTMENT',
          departmentId,
          `Removed sub-department ${sub.name} from ${dept.name}`
        ),
      }));
      return { ok: true };
    },
    []
  );

  const recordSupplierPayment = useCallback(
    ({
      supplierId,
      amountUsd,
      method,
      reference = '',
      note = '',
      type = 'DEBT_PAYMENT',
    }: {
      supplierId: string;
      amountUsd: number;
      method: string;
      reference?: string;
      note?: string;
      type?: 'DEBT_PAYMENT' | 'ADJUSTMENT';
    }) => {
      const now = new Date().toISOString();
      const tx: SupplierTransaction = {
        id: makeId('stx'),
        supplierId,
        type,
        amountUsd: round2(amountUsd),
        method,
        reference: reference.trim(),
        grnId: '',
        note: note.trim(),
        recordedBy: activeUser?.displayName || 'Staff',
        createdAt: now,
      };
      setState((prev) => ({
        ...prev,
        supplierTransactions: [tx, ...prev.supplierTransactions],
        pendingSync: enqueueSync(prev, 'SUPPLIER_TX', tx.id, `Supplier ${type}`),
      }));
    },
    [activeUser]
  );

  // Purchase Orders & GRV
  const createPurchaseOrder = useCallback(
    ({
      invoiceNumber = '',
      referenceNumber = '',
      status = 'DRAFT',
      supplierId,
      supplierName,
      items,
      subtotalUsd,
      discountType,
      discountValue,
      discountUsd = 0,
      vatUsd = 0,
      totalCostUsd: explicitTotalCostUsd,
      notes = '',
    }: {
      invoiceNumber?: string;
      referenceNumber?: string;
      status?: 'DRAFT' | 'SENT' | 'PENDING' | 'CANCELLED';
      supplierId: string;
      supplierName: string;
      items: PurchaseOrderLine[];
      subtotalUsd?: number;
      discountType?: 'AMOUNT' | 'PERCENT';
      discountValue?: number;
      discountUsd?: number;
      vatUsd?: number;
      totalCostUsd?: number;
      notes?: string;
    }): PurchaseOrder => {
      const cleanInv = invoiceNumber.trim();
      const cleanRef = referenceNumber.trim() || cleanInv;

      const now = new Date().toISOString();
      const computedSubtotal = round2(
        subtotalUsd !== undefined
          ? subtotalUsd
          : items.reduce(
              (s, it) =>
                s +
                (it.netLineTotalUsd !== undefined
                  ? it.netLineTotalUsd
                  : Math.max(0, it.qtyPacks * it.packCost - (it.lineDiscountUsd || 0))),
              0
            )
      );
      const cleanDiscountUsd = round2(Math.max(0, Number(discountUsd) || 0));
      const cleanVatUsd = round2(Math.max(0, Number(vatUsd) || 0));
      const totalCostUsd = round2(
        explicitTotalCostUsd !== undefined
          ? explicitTotalCostUsd
          : Math.max(0, computedSubtotal - cleanDiscountUsd + cleanVatUsd)
      );
      const safeStatus: 'DRAFT' | 'SENT' | 'PENDING' | 'CANCELLED' =
        status === 'DRAFT' || status === 'SENT' || status === 'CANCELLED' ? status : 'PENDING';

      const po: PurchaseOrder = {
        id: makeId('po'),
        poNumber: `PO-${String(state.purchaseOrders.length + 1).padStart(4, '0')}`,
        invoiceNumber: cleanInv,
        referenceNumber: cleanRef,
        supplierId,
        supplierName: fixBusinessText(supplierName),
        status: safeStatus,
        items: items.map((it) => ({ ...it, productName: cleanProductName(it.productName) })),
        subtotalUsd: computedSubtotal,
        ...(cleanDiscountUsd > 0 && discountType ? { discountType } : {}),
        ...(cleanDiscountUsd > 0 && discountValue !== undefined ? { discountValue } : {}),
        ...(cleanDiscountUsd > 0 ? { discountUsd: cleanDiscountUsd } : {}),
        ...(cleanVatUsd > 0 ? { vatUsd: cleanVatUsd } : {}),
        totalCostUsd,
        notes: notes.trim(),
        createdBy: activeUser?.displayName || 'Staff',
        createdAt: now,
        updatedAt: now,
      };
      setState((prev) => ({
        ...prev,
        purchaseOrders: [po, ...prev.purchaseOrders],
        pendingSync: enqueueSync(prev, 'PO', po.id, `Created ${po.poNumber}`),
      }));
      return po;
    },
    [activeUser, state.purchaseOrders.length]
  );

  const updatePurchaseOrderStatus = useCallback(
    (poId: string, status: 'DRAFT' | 'SENT' | 'PENDING' | 'CANCELLED') => {
      if (
        status !== 'DRAFT' &&
        status !== 'SENT' &&
        status !== 'PENDING' &&
        status !== 'CANCELLED'
      ) {
        return;
      }
      setState((prev) => ({
        ...prev,
        purchaseOrders: prev.purchaseOrders.map((po) => {
          if (po.id !== poId) return po;
          // Only GRV can change an already-receiving/closed PO
          if (po.status === 'RECEIVED' || po.status === 'PARTIAL') return po;
          return { ...po, status, updatedAt: new Date().toISOString() };
        }),
        pendingSync: enqueueSync(prev, 'PO', poId, `PO status -> ${status}`),
      }));
    },
    []
  );

  const createGrn = useCallback(
    ({
      poId = '',
      invoiceNumber = '',
      supplierId = '',
      supplierName,
      paymentType,
      paymentReference = '',
      paidUsd,
      items,
    }: {
      poId?: string;
      invoiceNumber?: string;
      supplierId?: string;
      supplierName: string;
      paymentType: 'CASH' | 'CREDIT' | 'PARTIAL';
      paymentReference?: string;
      paidUsd: number;
      items: GrnLine[];
    }): GrnRecord => {
      const cleanInvoiceNumber = (invoiceNumber || '').trim();
      if (!cleanInvoiceNumber) {
        throw new Error('Invoice Number required to post GRV');
      }

      // Refuse GRV if any line has Negative Gross Profit (Selling Price < Cost Price)
      for (const line of items) {
        const lineSelling = round2(Number(line.sellingPrice) || 0);
        if (lineSelling < line.unitCost || (line.unitCost > 0 && lineSelling <= 0)) {
          throw new Error('Gross Profit is Negative');
        }
      }

      const now = new Date().toISOString();
      const totalCostUsd = round2(items.reduce((s, it) => s + it.lineTotalUsd, 0));
      const safePaid =
        paymentType === 'CASH'
          ? totalCostUsd
          : paymentType === 'CREDIT'
          ? 0
          : round2(Math.min(totalCostUsd, Math.max(0, paidUsd)));
      const creditBalanceUsd = round2(Math.max(0, totalCostUsd - safePaid));

      const grn: GrnRecord = {
        id: makeId('grn'),
        grnNumber: `GRV-${String(state.grns.length + 1).padStart(4, '0')}`,
        poId: poId || '',
        invoiceNumber: cleanInvoiceNumber,
        supplierId: supplierId || '',
        supplierName: fixBusinessText(supplierName) || 'Direct Supplier',
        paymentType,
        paymentReference: (paymentReference || '').trim(),
        paidUsd: safePaid,
        creditBalanceUsd,
        items,
        totalCostUsd,
        receivedBy: activeUser?.displayName || 'Staff',
        createdAt: now,
      };

      setState((prev) => {
        // Increase stock in UNITS, refresh packCost/unitCost, and update Product's Selling Price to New Selling Price
        const addedByProduct = new Map<
          string,
          { units: number; packCost: number; packSize: number; sellingPrice?: number }
        >();
        items.forEach((it) => {
          const prevAdd = addedByProduct.get(it.productId);
          addedByProduct.set(it.productId, {
            units: (prevAdd?.units || 0) + it.qtyUnits,
            packCost: it.packCost,
            packSize: it.packSize,
            sellingPrice: it.sellingPrice,
          });
        });

        let nextSync = enqueueSync(prev, 'GRN', grn.id, `Received ${grn.grnNumber}`);

        const nextProducts = prev.products.map((p) => {
          const add = addedByProduct.get(p.id);
          if (!add) return p;
          const packSize = add.packSize || p.packSize;
          const packCost = add.packCost > 0 ? add.packCost : p.packCost;
          const nextSellingPrice =
            add.sellingPrice !== undefined && add.sellingPrice >= 0
              ? round2(add.sellingPrice)
              : p.sellingPrice;
          nextSync = enqueueSync(
            { ...prev, pendingSync: nextSync },
            'PRODUCT',
            p.id,
            `GRV updated stock & selling price for ${p.name}`
          );
          return {
            ...p,
            packSize,
            packCost: round2(packCost),
            unitCost: computeUnitCost(packCost, packSize),
            sellingPrice: nextSellingPrice,
            stockUnits: roundQtyForUom(p.stockUnits + add.units, p.baseUnit),
            updatedAt: now,
            updatedBy: activeUser?.displayName || 'GRV',
          };
        });

        // Update PO receivedUnits and close ONLY when fully received; otherwise keep PARTIAL
        const nextPos = poId
          ? prev.purchaseOrders.map((po) => {
              if (po.id !== poId) return po;
              const remainingPool = new Map<string, number>();
              addedByProduct.forEach((val, prodId) => remainingPool.set(prodId, val.units));

              const updatedItems = po.items.map((line) => {
                const already = line.receivedUnits || 0;
                const avail = remainingPool.get(line.productId) || 0;
                const need = Math.max(0, line.qtyUnits - already);
                const apply = avail > need && need > 0 ? need : avail;
                remainingPool.set(line.productId, Math.max(0, avail - apply));
                return {
                  ...line,
                  receivedUnits: already + apply,
                };
              });

              const fullyReceived =
                updatedItems.length > 0 &&
                updatedItems.every((it) => (it.receivedUnits || 0) >= it.qtyUnits);

              const nextStatus: PurchaseOrder['status'] = fullyReceived ? 'RECEIVED' : 'PARTIAL';
              nextSync = enqueueSync(
                { ...prev, pendingSync: nextSync },
                'PO',
                po.id,
                `PO ${po.poNumber} -> ${nextStatus}`
              );
              return {
                ...po,
                items: updatedItems,
                status: nextStatus,
                updatedAt: now,
              };
            })
          : prev.purchaseOrders;

        const newSuppTxs: SupplierTransaction[] = [];
        if (supplierId && creditBalanceUsd > 0) {
          newSuppTxs.push({
            id: makeId('stx'),
            supplierId,
            type: 'GRV_CREDIT',
            amountUsd: creditBalanceUsd,
            method: 'Credit',
            reference: grn.grnNumber,
            grnId: grn.id,
            note: `GRV ${grn.grnNumber} credit balance`,
            recordedBy: activeUser?.displayName || 'GRV',
            createdAt: now,
          });
        }

        return {
          ...prev,
          products: nextProducts,
          purchaseOrders: nextPos,
          grns: [grn, ...prev.grns],
          supplierTransactions: [...newSuppTxs, ...prev.supplierTransactions],
          pendingSync: nextSync,
        };
      });

      return grn;
    },
    [activeUser, state.grns.length]
  );

  // Stockwalk
  const saveStockwalkReport = useCallback(
    ({
      title,
      lines,
      applyToInventory,
    }: {
      title: string;
      lines: StockwalkLine[];
      applyToInventory: boolean;
    }): StockwalkReport => {
      const now = new Date().toISOString();
      const report: StockwalkReport = {
        id: makeId('sw'),
        title: title.trim() || `Stocktake ${new Date().toLocaleDateString()}`,
        createdBy: activeUser?.displayName || 'Staff',
        createdAt: now,
        items: lines,
        totalExpectedUnits: lines.reduce((s, l) => s + l.expectedUnits, 0),
        totalCountedUnits: lines.reduce((s, l) => s + l.countedUnits, 0),
        totalVarianceUnits: lines.reduce((s, l) => s + l.varianceUnits, 0),
        totalVarianceValueUsd: round2(lines.reduce((s, l) => s + l.varianceValueUsd, 0)),
        appliedToInventory: applyToInventory,
      };

      setState((prev) => {
        const countByProd = new Map(lines.map((l) => [l.productId, l.countedUnits]));
        const nextProducts = applyToInventory
          ? prev.products.map((p) =>
              countByProd.has(p.id)
                ? {
                    ...p,
                    stockUnits: countByProd.get(p.id)!,
                    updatedAt: now,
                    updatedBy: activeUser?.displayName || 'Stocktake',
                  }
                : p
            )
          : prev.products;

        return {
          ...prev,
          products: nextProducts,
          stockwalks: [report, ...prev.stockwalks],
          pendingSync: enqueueSync(prev, 'STOCKWALK', report.id, `Saved ${report.title}`),
        };
      });

      return report;
    },
    [activeUser]
  );

  const addStockAdjustment = useCallback(
    ({
      productId,
      qtyDeltaUnits,
      reason,
    }: {
      productId: string;
      qtyDeltaUnits: number;
      reason: string;
    }): StockAdjustment | null => {
      const target = stateRef.current.products.find((p) => p.id === productId);
      const rawNum = Number(qtyDeltaUnits) || 0;
      const rawDelta =
        target && isDecimalUom(target.baseUnit)
          ? Math.round(rawNum * 1000) / 1000
          : Math.trunc(rawNum);
      if (!target || rawDelta === 0) return null;

      const nextStock = isDecimalUom(target.baseUnit)
        ? roundQtyForUom(Math.max(0, target.stockUnits + rawDelta), target.baseUnit)
        : Math.max(0, target.stockUnits + rawDelta);
      const actualDelta = isDecimalUom(target.baseUnit)
        ? Math.round((nextStock - target.stockUnits) * 1000) / 1000
        : nextStock - target.stockUnits;
      if (actualDelta === 0) return null;

      const now = new Date().toISOString();
      const adj: StockAdjustment = {
        id: makeId('adj'),
        productId: target.id,
        productName: target.name,
        category: target.category || 'Other',
        subCategory: target.subCategory || '',
        qtyDeltaUnits: actualDelta,
        unitCost: target.unitCost,
        valueUsd: round2(actualDelta * target.unitCost),
        reason: reason.trim() || (actualDelta > 0 ? 'Stock In Adjustment' : 'Shrinkage / Damage'),
        source: 'MANUAL',
        recordedBy: activeUser?.displayName || 'Staff',
        createdAt: now,
      };

      setState((prev) => {
        const nextProducts = prev.products.map((p) =>
          p.id === target.id
            ? {
                ...p,
                stockUnits: Math.max(0, p.stockUnits + actualDelta),
                updatedAt: now,
                updatedBy: activeUser?.displayName || 'Staff',
              }
            : p
        );
        const q1 = enqueueSync(
          prev,
          'STOCK_ADJUSTMENT',
          adj.id,
          `${actualDelta > 0 ? '+' : ''}${actualDelta}u ${adj.productName}`
        );
        const q2 = enqueueSync(
          { ...prev, pendingSync: q1 },
          'PRODUCT',
          target.id,
          `Adjusted stock for ${target.name}`
        );
        return {
          ...prev,
          products: nextProducts,
          stockAdjustments: [adj, ...prev.stockAdjustments],
          pendingSync: q2,
        };
      });

      return adj;
    },
    [activeUser]
  );

  // Shifts, Production & Expenses
  const verifyAdminPin = useCallback((pin: string): boolean => {
    const cleanPin = pin.trim();
    if (!cleanPin) return false;
    return stateRef.current.staffUsers.some(
      (u) => u.role === 'ADMIN' && u.status === 'ACTIVE' && u.pin === cleanPin
    );
  }, []);

  const createProductionRecipe = useCallback(
    ({
      name,
      department,
      sellPrice,
      ingredients,
      sku,
      barcode,
    }: {
      name: string;
      department: string;
      sellPrice: number;
      ingredients: Array<{ productId: string; qtyPerUnit: number }>;
      sku?: string;
      barcode?: string;
    }): { ok: boolean; recipe?: ProductionRecipe; error?: string } => {
      const cleanName = cleanProductName(name);
      if (!cleanName) {
        return { ok: false, error: 'Enter a Recipe Name.' };
      }
      if (!ingredients || ingredients.length === 0) {
        return { ok: false, error: 'Add at least 1 ingredient from stock.' };
      }
      const cur = stateRef.current;
      const prodMap = new Map(cur.products.map((p) => [p.id, p]));
      const builtIngredients: ProductionIngredient[] = [];
      for (const ing of ingredients) {
        const prod = prodMap.get(ing.productId);
        const qty = Math.max(0, Number(ing.qtyPerUnit) || 0);
        if (!prod) {
          return { ok: false, error: 'One or more selected ingredients could not be found.' };
        }
        if (qty <= 0) {
          return { ok: false, error: `Quantity for ${prod.name} must be greater than 0.` };
        }
        builtIngredients.push({
          productId: prod.id,
          productName: prod.name,
          baseUnit: prod.baseUnit || 'Units',
          qtyPerUnit: Math.round(qty * 1000) / 1000,
          unitCostAtSave: Number(prod.unitCost) || 0,
        });
      }

      const standardUnitCost = round2(
        builtIngredients.reduce((sum, ing) => {
          const live = prodMap.get(ing.productId);
          return sum + ing.qtyPerUnit * (Number(live?.unitCost ?? ing.unitCostAtSave) || 0);
        }, 0)
      );
      const cleanDept = (department || 'Other').trim() || 'Other';
      const cleanSell = round2(Math.max(0, Number(sellPrice) || 0));
      const now = new Date().toISOString();

      // Create or reuse finished Product so it appears in POS & Stock like any normal product
      const existingFinished = cur.products.find(
        (p) => cleanProductName(p.name).toLowerCase() === cleanName.toLowerCase()
      );
      let finishedProduct: Product;
      let createdNewProduct = false;
      if (existingFinished) {
        finishedProduct = {
          ...existingFinished,
          category: cleanDept,
          packSize: 1,
          packCost: standardUnitCost,
          unitCost: standardUnitCost,
          sellingPrice: cleanSell > 0 ? cleanSell : existingFinished.sellingPrice,
          updatedAt: now,
          updatedBy: activeUser?.displayName || 'Production',
        };
      } else {
        createdNewProduct = true;
        finishedProduct = {
          id: makeId('prd'),
          name: cleanName,
          sku: sku?.trim() || `PROD-${Math.floor(1000 + Math.random() * 9000)}`,
          barcode: barcode?.trim() || '',
          category: cleanDept,
          departmentId: '',
          subCategory: '',
          subDepartmentId: '',
          packSize: 1,
          packCost: standardUnitCost,
          unitCost: standardUnitCost,
          sellingPrice: cleanSell,
          stockUnits: 0,
          reorderLevel: 5,
          supplierId: '',
          baseUnit: 'Units',
          sellingUnits: [],
          createdAt: now,
          updatedAt: now,
          updatedBy: activeUser?.displayName || 'Production',
        };
      }

      const recipe: ProductionRecipe = {
        id: makeId('rcp'),
        name: cleanName,
        finishedProductId: finishedProduct.id,
        department: cleanDept,
        sellPrice: cleanSell,
        standardUnitCost,
        ingredients: builtIngredients,
        createdBy: activeUser?.displayName || 'Admin',
        createdAt: now,
        updatedAt: now,
      };

      setState((prev) => {
        const nextProducts = createdNewProduct
          ? [finishedProduct, ...prev.products]
          : prev.products.map((p) => (p.id === finishedProduct.id ? finishedProduct : p));
        const q1 = enqueueSync(
          prev,
          'PRODUCT',
          finishedProduct.id,
          `${createdNewProduct ? 'Added' : 'Updated'} produced item ${finishedProduct.name}`
        );
        const q2 = enqueueSync(
          { ...prev, pendingSync: q1 },
          'RECIPE',
          recipe.id,
          `Created recipe ${recipe.name}`
        );
        return {
          ...prev,
          products: nextProducts,
          productionRecipes: [recipe, ...prev.productionRecipes],
          pendingSync: q2,
        };
      });

      return { ok: true, recipe };
    },
    [activeUser]
  );

  const updateProductionRecipe = useCallback(
    (
      recipeId: string,
      patch: {
        name?: string;
        department?: string;
        sellPrice?: number;
        ingredients?: Array<{ productId: string; qtyPerUnit: number }>;
      }
    ): { ok: boolean; error?: string } => {
      const cur = stateRef.current;
      const target = cur.productionRecipes.find((r) => r.id === recipeId);
      if (!target) return { ok: false, error: 'Recipe not found.' };
      const prodMap = new Map(cur.products.map((p) => [p.id, p]));

      let nextIngredients = target.ingredients;
      if (patch.ingredients) {
        if (patch.ingredients.length === 0) {
          return { ok: false, error: 'Recipe needs at least 1 ingredient.' };
        }
        const rebuilt: ProductionIngredient[] = [];
        for (const ing of patch.ingredients) {
          const prod = prodMap.get(ing.productId);
          const qty = Math.max(0, Number(ing.qtyPerUnit) || 0);
          if (!prod || qty <= 0) {
            return { ok: false, error: 'All ingredients need a valid product and qty > 0.' };
          }
          rebuilt.push({
            productId: prod.id,
            productName: prod.name,
            baseUnit: prod.baseUnit || 'Units',
            qtyPerUnit: Math.round(qty * 1000) / 1000,
            unitCostAtSave: Number(prod.unitCost) || 0,
          });
        }
        nextIngredients = rebuilt;
      }

      const nextStdCost = round2(
        nextIngredients.reduce((s, ing) => {
          const live = prodMap.get(ing.productId);
          return s + ing.qtyPerUnit * (Number(live?.unitCost ?? ing.unitCostAtSave) || 0);
        }, 0)
      );
      const nextName = patch.name !== undefined ? cleanProductName(patch.name) : target.name;
      const nextDept =
        patch.department !== undefined ? patch.department.trim() || 'Other' : target.department;
      const nextSell =
        patch.sellPrice !== undefined ? round2(Math.max(0, Number(patch.sellPrice) || 0)) : target.sellPrice;
      const now = new Date().toISOString();

      setState((prev) => ({
        ...prev,
        productionRecipes: prev.productionRecipes.map((r) =>
          r.id === recipeId
            ? {
                ...r,
                name: nextName,
                department: nextDept,
                sellPrice: nextSell,
                standardUnitCost: nextStdCost,
                ingredients: nextIngredients,
                updatedAt: now,
              }
            : r
        ),
        products: prev.products.map((p) =>
          p.id === target.finishedProductId
            ? {
                ...p,
                name: nextName,
                category: nextDept,
                sellingPrice: nextSell,
                packCost: nextStdCost,
                unitCost: nextStdCost,
                updatedAt: now,
              }
            : p
        ),
        pendingSync: enqueueSync(prev, 'RECIPE', recipeId, `Updated recipe ${nextName}`),
      }));

      return { ok: true };
    },
    []
  );

  const deleteProductionRecipe = useCallback((recipeId: string) => {
    setState((prev) => ({
      ...prev,
      productionRecipes: prev.productionRecipes.filter((r) => r.id !== recipeId),
      pendingSync: enqueueSync(prev, 'RECIPE', recipeId, 'Deleted recipe', 'DELETE'),
    }));
  }, []);

  const produceRecipeBatch = useCallback(
    ({
      recipeId,
      qtyToMake,
      actualUnitCostOverride,
    }: {
      recipeId: string;
      qtyToMake: number;
      actualUnitCostOverride?: number;
    }): { ok: boolean; batch?: ProductionBatch; error?: string } => {
      const cur = stateRef.current;
      const recipe = cur.productionRecipes.find((r) => r.id === recipeId);
      if (!recipe) {
        return { ok: false, error: 'Recipe not found.' };
      }
      const cleanQty = Math.round((Number(qtyToMake) || 0) * 1000) / 1000;
      if (cleanQty <= 0) {
        return { ok: false, error: 'Quantity to make must be greater than 0.' };
      }

      const prodMap = new Map(cur.products.map((p) => [p.id, p]));
      const finishedProd = prodMap.get(recipe.finishedProductId);

      // Strictly block insufficient ingredient stock (NEVER allow negative stock via production)
      const neededByIng = new Map<string, number>();
      recipe.ingredients.forEach((ing) => {
        const req = Math.round(ing.qtyPerUnit * cleanQty * 1000) / 1000;
        neededByIng.set(ing.productId, (neededByIng.get(ing.productId) || 0) + req);
      });

      for (const [ingId, totalNeeded] of neededByIng.entries()) {
        const ingProd = prodMap.get(ingId);
        const have = Number(ingProd?.stockUnits) || 0;
        if (!ingProd || have < totalNeeded - 1e-6) {
          const name = ingProd?.name || 'Ingredient';
          return {
            ok: false,
            error: `Not enough ${name} - Have ${have}, Need ${totalNeeded}`,
          };
        }
      }

      const now = new Date().toISOString();
      const batchId = makeId('pbt');
      const liveStdCost = round2(
        recipe.ingredients.reduce((sum, ing) => {
          const ingProd = prodMap.get(ing.productId);
          return sum + ing.qtyPerUnit * (Number(ingProd?.unitCost ?? ing.unitCostAtSave) || 0);
        }, 0)
      );
      const actualUnitCost =
        actualUnitCostOverride !== undefined && actualUnitCostOverride >= 0
          ? round2(actualUnitCostOverride)
          : liveStdCost;

      const totalStandardCostUsd = round2(liveStdCost * cleanQty);
      const totalActualCostUsd = round2(actualUnitCost * cleanQty);
      // Variance = Standard Cost - Actual Cost (negative when Actual > Standard => drops Dept & Shop Profit!)
      const varianceCostUsd = round2(totalStandardCostUsd - totalActualCostUsd);

      const ingredientsUsed = recipe.ingredients.map((ing) => {
        const ingProd = prodMap.get(ing.productId)!;
        const usedQty = Math.round(ing.qtyPerUnit * cleanQty * 1000) / 1000;
        const unitCost = Number(ingProd.unitCost) || 0;
        return {
          productId: ingProd.id,
          productName: ingProd.name,
          department: ingProd.category || 'Other',
          qtyUsed: usedQty,
          unitCost,
          totalCostUsd: round2(usedQty * unitCost),
        };
      });

      const finishedName = finishedProd?.name || recipe.name;
      const finishedDept = recipe.department || finishedProd?.category || 'Other';

      const batch: ProductionBatch = {
        id: batchId,
        recipeId: recipe.id,
        recipeName: recipe.name,
        finishedProductId: finishedProd?.id || recipe.finishedProductId,
        finishedProductName: finishedName,
        department: finishedDept,
        qtyMade: cleanQty,
        standardUnitCost: liveStdCost,
        actualUnitCost,
        totalStandardCostUsd,
        totalActualCostUsd,
        varianceCostUsd,
        sellPriceAtProduction: finishedProd?.sellingPrice ?? recipe.sellPrice,
        priceScope: 'ALL_STOCK',
        ingredientsUsed,
        madeBy: activeUser?.displayName || 'Staff',
        createdAt: now,
      };

      // Stock Adjustments:
      // 1. Negative deductions for ingredients in ingredient's Department
      const ingredientAdjustments: StockAdjustment[] = [];
      neededByIng.forEach((totalNeeded, ingId) => {
        const ingProd = prodMap.get(ingId)!;
        const uCost = Number(ingProd.unitCost) || 0;
        ingredientAdjustments.push({
          id: makeId('adj'),
          productId: ingProd.id,
          productName: ingProd.name,
          category: ingProd.category || 'Other',
          subCategory: ingProd.subCategory || '',
          qtyDeltaUnits: -totalNeeded,
          unitCost: uCost,
          valueUsd: round2(-totalNeeded * uCost),
          reason: `Production - ${recipe.name} x${cleanQty}`,
          source: 'PRODUCTION',
          batchId,
          recordedBy: activeUser?.displayName || 'Staff',
          createdAt: now,
        });
      });

      // 2. Positive addition for finished product in finished product's Department
      const madeAdjustment: StockAdjustment = {
        id: makeId('adj'),
        productId: batch.finishedProductId,
        productName: finishedName,
        category: finishedDept,
        subCategory: finishedProd?.subCategory || '',
        qtyDeltaUnits: cleanQty,
        unitCost: actualUnitCost,
        valueUsd: round2(cleanQty * actualUnitCost),
        reason: `Production - Made ${finishedName} x${cleanQty}`,
        source: 'PRODUCTION',
        batchId,
        recordedBy: activeUser?.displayName || 'Staff',
        createdAt: now,
      };

      const varianceRecord: ProductionVarianceRecord | null =
        Math.abs(varianceCostUsd) >= 0.01
          ? {
              id: makeId('pvar'),
              batchId,
              recipeName: recipe.name,
              productId: batch.finishedProductId,
              productName: finishedName,
              department: finishedDept,
              subDepartment: finishedProd?.subCategory || '',
              qtyVariance: 0,
              costVarianceUsd: varianceCostUsd,
              reason: 'Production Variance',
              notes: `Standard $${liveStdCost.toFixed(2)} vs Actual $${actualUnitCost.toFixed(2)} (x${cleanQty})`,
              recordedBy: activeUser?.displayName || 'Staff',
              createdAt: now,
            }
          : null;

      setState((prev) => {
        let nextSync = enqueueSync(
          prev,
          'PRODUCTION',
          batch.id,
          `Made ${cleanQty}x ${finishedName}`
        );

        let nextProducts = prev.products.map((p) => {
          const used = neededByIng.get(p.id);
          if (used) {
            nextSync = enqueueSync(
              { ...prev, pendingSync: nextSync },
              'PRODUCT',
              p.id,
              `Production used ${used} ${p.name}`
            );
            return {
              ...p,
              stockUnits: roundQtyForUom(Math.max(0, p.stockUnits - used), p.baseUnit),
              updatedAt: now,
              updatedBy: activeUser?.displayName || 'Production',
            };
          }
          if (p.id === batch.finishedProductId) {
            nextSync = enqueueSync(
              { ...prev, pendingSync: nextSync },
              'PRODUCT',
              p.id,
              `Production added ${cleanQty} ${p.name}`
            );
            return {
              ...p,
              packCost: actualUnitCost,
              unitCost: actualUnitCost,
              stockUnits: roundQtyForUom(Math.max(0, p.stockUnits + cleanQty), p.baseUnit),
              updatedAt: now,
              updatedBy: activeUser?.displayName || 'Production',
            };
          }
          return p;
        });

        // Edge case: if linked finished product had been deleted, recreate it so it appears in POS
        if (!nextProducts.some((p) => p.id === batch.finishedProductId)) {
          const restoredProd: Product = {
            id: batch.finishedProductId,
            name: finishedName,
            sku: `PROD-${Math.floor(1000 + Math.random() * 9000)}`,
            barcode: '',
            category: finishedDept,
            packSize: 1,
            packCost: actualUnitCost,
            unitCost: actualUnitCost,
            sellingPrice: recipe.sellPrice,
            stockUnits: roundQtyForUom(cleanQty, 'Units'),
            reorderLevel: 5,
            supplierId: '',
            baseUnit: 'Units',
            sellingUnits: [],
            createdAt: now,
            updatedAt: now,
            updatedBy: activeUser?.displayName || 'Production',
          };
          nextProducts = [restoredProd, ...nextProducts];
          nextSync = enqueueSync(
            { ...prev, pendingSync: nextSync },
            'PRODUCT',
            restoredProd.id,
            `Restored produced product ${restoredProd.name}`
          );
        }

        const allAdjs = [madeAdjustment, ...ingredientAdjustments];
        allAdjs.forEach((adj) => {
          nextSync = enqueueSync(
            { ...prev, pendingSync: nextSync },
            'STOCK_ADJUSTMENT',
            adj.id,
            adj.reason
          );
        });

        if (varianceRecord) {
          nextSync = enqueueSync(
            { ...prev, pendingSync: nextSync },
            'VARIANCE',
            varianceRecord.id,
            `Production variance on ${finishedName}`
          );
        }

        return {
          ...prev,
          products: nextProducts,
          productionBatches: [batch, ...prev.productionBatches],
          stockAdjustments: [...allAdjs, ...prev.stockAdjustments],
          productionVariances: varianceRecord
            ? [varianceRecord, ...prev.productionVariances]
            : prev.productionVariances,
          pendingSync: nextSync,
        };
      });

      return { ok: true, batch };
    },
    [activeUser]
  );

  const applyBatchPriceCostEdit = useCallback(
    ({
      batchId,
      newActualUnitCost,
      newSellPrice,
      scope,
    }: {
      batchId: string;
      newActualUnitCost: number;
      newSellPrice: number;
      scope: 'THIS_BATCH' | 'ALL_STOCK';
    }): { ok: boolean; error?: string } => {
      const cur = stateRef.current;
      const batch = cur.productionBatches.find((b) => b.id === batchId);
      if (!batch) return { ok: false, error: 'Production batch not found.' };

      const cleanCost = round2(Math.max(0, Number(newActualUnitCost) || 0));
      const cleanSell = round2(Math.max(0, Number(newSellPrice) || 0));
      const now = new Date().toISOString();

      const totalActualCostUsd = round2(cleanCost * batch.qtyMade);
      const varianceCostUsd = round2(batch.totalStandardCostUsd - totalActualCostUsd);

      setState((prev) => {
        const targetProd = prev.products.find((p) => p.id === batch.finishedProductId);
        let nextProducts = prev.products;
        let nextSync = enqueueSync(
          prev,
          'PRODUCTION',
          batchId,
          `Updated cost/sell price for ${batch.finishedProductName}`
        );

        if (targetProd) {
          let nextUnitCost = cleanCost;
          let nextSell = cleanSell;
          if (scope === 'THIS_BATCH') {
            const priorQty = Math.max(0, targetProd.stockUnits - batch.qtyMade);
            const totalQty = priorQty + batch.qtyMade;
            nextUnitCost =
              totalQty > 0
                ? round2(
                    (priorQty * (Number(targetProd.unitCost) || 0) +
                      batch.qtyMade * cleanCost) /
                      totalQty
                  )
                : cleanCost;
            nextSell = priorQty > 0 ? targetProd.sellingPrice : cleanSell;
          }
          nextProducts = prev.products.map((p) =>
            p.id === targetProd.id
              ? {
                  ...p,
                  unitCost: nextUnitCost,
                  packCost: round2(nextUnitCost * Math.max(1, p.packSize)),
                  sellingPrice: nextSell,
                  updatedAt: now,
                  updatedBy: activeUser?.displayName || 'Production',
                }
              : p
          );
          nextSync = enqueueSync(
            { ...prev, pendingSync: nextSync },
            'PRODUCT',
            targetProd.id,
            `Updated pricing for ${targetProd.name} (${scope})`
          );
        }

        const nextBatches = prev.productionBatches.map((b) =>
          b.id === batchId
            ? {
                ...b,
                actualUnitCost: cleanCost,
                totalActualCostUsd,
                varianceCostUsd,
                sellPriceAtProduction: cleanSell,
                priceScope: scope,
              }
            : b
        );

        // Update positive "Production - Made" adjustment cost so Stockwalk aligns
        const nextAdjustments = prev.stockAdjustments.map((adj) =>
          adj.batchId === batchId && adj.productId === batch.finishedProductId && adj.qtyDeltaUnits > 0
            ? {
                ...adj,
                unitCost: cleanCost,
                valueUsd: round2(adj.qtyDeltaUnits * cleanCost),
              }
            : adj
        );

        // Upsert linked automatic Production Variance record
        const existingVar = prev.productionVariances.find(
          (v) => v.batchId === batchId && v.reason === 'Production Variance'
        );
        let nextVariances = prev.productionVariances;
        if (Math.abs(varianceCostUsd) >= 0.01) {
          if (existingVar) {
            nextVariances = prev.productionVariances.map((v) =>
              v.id === existingVar.id
                ? {
                    ...v,
                    costVarianceUsd: varianceCostUsd,
                    notes: `Standard $${batch.standardUnitCost.toFixed(2)} vs Actual $${cleanCost.toFixed(2)} (x${batch.qtyMade}) [${scope === 'THIS_BATCH' ? 'Batch Only' : 'All Stock'}]`,
                  }
                : v
            );
          } else {
            const newVar: ProductionVarianceRecord = {
              id: makeId('pvar'),
              batchId,
              recipeName: batch.recipeName,
              productId: batch.finishedProductId,
              productName: batch.finishedProductName,
              department: batch.department,
              subDepartment: targetProd?.subCategory || '',
              qtyVariance: 0,
              costVarianceUsd: varianceCostUsd,
              reason: 'Production Variance',
              notes: `Standard $${batch.standardUnitCost.toFixed(2)} vs Actual $${cleanCost.toFixed(2)} (x${batch.qtyMade}) [${scope === 'THIS_BATCH' ? 'Batch Only' : 'All Stock'}]`,
              recordedBy: activeUser?.displayName || 'Staff',
              createdAt: batch.createdAt,
            };
            nextVariances = [newVar, ...prev.productionVariances];
          }
        } else if (existingVar) {
          nextVariances = prev.productionVariances.filter((v) => v.id !== existingVar.id);
        }

        return {
          ...prev,
          products: nextProducts,
          productionBatches: nextBatches,
          stockAdjustments: nextAdjustments,
          productionVariances: nextVariances,
          pendingSync: nextSync,
        };
      });

      return { ok: true };
    },
    [activeUser]
  );

  const addManualVariance = useCallback(
    ({
      productId,
      qtyVariance,
      costVarianceUsd,
      reason,
      notes = '',
    }: {
      productId: string;
      qtyVariance: number;
      costVarianceUsd: number;
      reason: ProductionVarianceReason;
      notes?: string;
    }): { ok: boolean; variance?: ProductionVarianceRecord; error?: string } => {
      const cur = stateRef.current;
      const prod = cur.products.find((p) => p.id === productId);
      if (!prod) return { ok: false, error: 'Select a product.' };
      const cleanQty = Math.round((Number(qtyVariance) || 0) * 1000) / 1000;
      const cleanCostVar = round2(Number(costVarianceUsd) || 0);
      if (cleanQty === 0 && cleanCostVar === 0) {
        return { ok: false, error: 'Enter a Qty Variance or Cost Variance.' };
      }
      if (cleanQty < 0 && prod.stockUnits + cleanQty < -1e-6) {
        return {
          ok: false,
          error: `Stock cannot go below 0 (${prod.name} has ${prod.stockUnits}).`,
        };
      }

      const now = new Date().toISOString();
      const computedCostVar =
        cleanCostVar !== 0 ? cleanCostVar : round2(cleanQty * (Number(prod.unitCost) || 0));

      const variance: ProductionVarianceRecord = {
        id: makeId('pvar'),
        productId: prod.id,
        productName: prod.name,
        department: prod.category || 'Other',
        subDepartment: prod.subCategory || '',
        qtyVariance: cleanQty,
        costVarianceUsd: computedCostVar,
        reason,
        notes: notes.trim(),
        recordedBy: activeUser?.displayName || 'Staff',
        createdAt: now,
      };

      setState((prev) => {
        const nextProducts =
          cleanQty !== 0
            ? prev.products.map((p) =>
                p.id === prod.id
                  ? {
                      ...p,
                      stockUnits: roundQtyForUom(Math.max(0, p.stockUnits + cleanQty), p.baseUnit),
                      updatedAt: now,
                      updatedBy: activeUser?.displayName || 'Variance',
                    }
                  : p
              )
            : prev.products;

        return {
          ...prev,
          products: nextProducts,
          productionVariances: [variance, ...prev.productionVariances],
          pendingSync: enqueueSync(
            prev,
            'VARIANCE',
            variance.id,
            `Logged ${reason} variance for ${prod.name}`
          ),
        };
      });

      return { ok: true, variance };
    },
    [activeUser]
  );

  const deleteProductionVariance = useCallback(
    (varianceId: string, adminPin: string): { ok: boolean; error?: string } => {
      if (!verifyAdminPin(adminPin)) {
        return { ok: false, error: 'Incorrect Admin PIN. Only Admin can delete variances.' };
      }
      const target = stateRef.current.productionVariances.find((v) => v.id === varianceId);
      if (!target) {
        return { ok: false, error: 'Variance record not found.' };
      }
      setState((prev) => ({
        ...prev,
        productionVariances: prev.productionVariances.filter((v) => v.id !== varianceId),
        pendingSync: enqueueSync(
          prev,
          'VARIANCE',
          varianceId,
          `Deleted variance (${target.reason})`,
          'DELETE'
        ),
      }));
      return { ok: true };
    },
    [verifyAdminPin]
  );

  const openShift = useCallback(
    (
      arg:
        | number
        | {
            openingCashInDrawerUsd: number;
            floatChangeUsd: number;
            businessDate?: string;
          }
    ): ShiftSession => {
      const now = new Date().toISOString();
      const drawer =
        typeof arg === 'number'
          ? round2(Math.max(0, arg))
          : round2(Math.max(0, Number(arg.openingCashInDrawerUsd) || 0));
      const floatChange =
        typeof arg === 'number'
          ? 0
          : round2(Math.max(0, Number(arg.floatChangeUsd) || 0));
      const totalOpening = round2(drawer + floatChange);
      const businessDate =
        typeof arg === 'object' && arg.businessDate
          ? arg.businessDate
          : getTodayLocalDateKey();

      const cur = stateRef.current;
      const shift: ShiftSession = {
        id: makeId('shf'),
        shopId: cur.shopProfile.shopId || undefined,
        tillId: deviceTill?.tillId || cur.tills[0]?.id || 'till-1',
        tillName: deviceTill?.tillName || cur.tills[0]?.name || 'Till 1',
        businessDate,
        cashierId: activeUser?.id || 'staff',
        cashierName: activeUser?.displayName || 'Staff',
        openedAt: now,
        closedAt: '',
        openingCashInDrawerUsd: drawer,
        floatChangeUsd: floatChange,
        openingFloatUsd: totalOpening,
        closingCountedUsd: 0,
        expectedCashUsd: totalOpening,
        salesCount: 0,
        salesTotalUsd: 0,
        status: 'OPEN',
      };
      setState((prev) => ({
        ...prev,
        shifts: [shift, ...prev.shifts],
        pendingSync: enqueueSync(
          prev,
          'SHIFT',
          shift.id,
          `SOD ${businessDate} (${shift.cashierName})`
        ),
      }));
      return shift;
    },
    [activeUser, deviceTill]
  );

  const closeShift = useCallback(
    (shiftId: string, closingCountedUsd: number, shortageReason = '') => {
      const now = new Date().toISOString();
      const cur = stateRef.current;
      const targetShift = cur.shifts.find((s) => s.id === shiftId);
      const bDate = targetShift
        ? targetShift.businessDate || toLocalDateKey(targetShift.openedAt)
        : getTodayLocalDateKey();

      const cf = computeCashFlowStatement({
        dateFrom: bDate,
        dateTo: bDate,
        shifts: cur.shifts,
        sales: cur.sales,
        customerTransactions: cur.customerTransactions,
        grns: cur.grns,
        supplierTransactions: cur.supplierTransactions,
        expenses: cur.expenses,
        productionVariances: cur.productionVariances,
        products: cur.products,
      });

      setState((prev) => ({
        ...prev,
        shifts: prev.shifts.map((s) =>
          s.id === shiftId
            ? {
                ...s,
                closedAt: now,
                closedBy: activeUser?.displayName || s.cashierName,
                closingCountedUsd: round2(closingCountedUsd),
                expectedClosingCashUsd: cf.closingCashShouldBeUsd,
                shortageReason: shortageReason.trim() || undefined,
                status: 'CLOSED',
              }
            : s
        ),
        pendingSync: enqueueSync(prev, 'SHIFT', shiftId, `Closed EOD (${bDate})`),
      }));
    },
    [activeUser]
  );

  const addExpenseCode = useCallback(
    ({
      code,
      name,
      category = 'Operations',
    }: {
      code: string;
      name: string;
      category?: string;
    }): { ok: boolean; expenseCode?: ExpenseCode; error?: string } => {
      const cleanCode = code.trim().toUpperCase();
      const cleanName = name.trim();
      if (!cleanCode || !cleanName) {
        return { ok: false, error: 'Expense Code and Expense Name are required.' };
      }
      const existing = stateRef.current.expenseCodes;
      if (existing.some((c) => c.code.trim().toUpperCase() === cleanCode)) {
        return { ok: false, error: `Expense Code "${cleanCode}" already exists.` };
      }
      if (existing.some((c) => c.name.trim().toLowerCase() === cleanName.toLowerCase())) {
        return { ok: false, error: `Expense Name "${cleanName}" already exists.` };
      }
      const now = new Date().toISOString();
      const item: ExpenseCode = {
        id: makeId('expc'),
        code: cleanCode,
        name: cleanName,
        category: category.trim() || 'Operations',
        createdAt: now,
        updatedAt: now,
      };
      setState((prev) => ({
        ...prev,
        expenseCodes: [...prev.expenseCodes, item],
        pendingSync: enqueueSync(
          prev,
          'EXPENSE_CODE',
          item.id,
          `Added Expense Code ${item.code}`
        ),
      }));
      return { ok: true, expenseCode: item };
    },
    []
  );

  const updateExpenseCode = useCallback(
    (
      id: string,
      { code, name, category = 'Operations' }: { code: string; name: string; category?: string }
    ): { ok: boolean; error?: string } => {
      const cleanCode = code.trim().toUpperCase();
      const cleanName = name.trim();
      if (!cleanCode || !cleanName) {
        return { ok: false, error: 'Expense Code and Expense Name are required.' };
      }
      const existing = stateRef.current.expenseCodes;
      const target = existing.find((c) => c.id === id);
      if (!target) return { ok: false, error: 'Expense Code not found.' };
      if (existing.some((c) => c.id !== id && c.code.trim().toUpperCase() === cleanCode)) {
        return { ok: false, error: `Expense Code "${cleanCode}" already exists.` };
      }
      if (
        existing.some(
          (c) => c.id !== id && c.name.trim().toLowerCase() === cleanName.toLowerCase()
        )
      ) {
        return { ok: false, error: `Expense Name "${cleanName}" already exists.` };
      }
      const now = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        expenseCodes: prev.expenseCodes.map((c) =>
          c.id === id
            ? {
                ...c,
                code: cleanCode,
                name: cleanName,
                category: category.trim() || c.category,
                updatedAt: now,
              }
            : c
        ),
        expenses: prev.expenses.map((ex) =>
          ex.expenseCodeId === id ||
          (ex.expenseCode || '').trim().toUpperCase() === target.code.trim().toUpperCase()
            ? {
                ...ex,
                expenseCodeId: id,
                expenseCode: cleanCode,
                expenseName: cleanName,
                title: cleanName,
                updatedAt: now,
              }
            : ex
        ),
        pendingSync: enqueueSync(prev, 'EXPENSE_CODE', id, `Updated Expense Code ${cleanCode}`),
      }));
      return { ok: true };
    },
    []
  );

  const deleteExpenseCode = useCallback((id: string): { ok: boolean; error?: string } => {
    const target = stateRef.current.expenseCodes.find((c) => c.id === id);
    if (!target) return { ok: false, error: 'Expense Code not found.' };
    const usedCount = stateRef.current.expenses.filter(
      (ex) =>
        ex.expenseCodeId === id ||
        (ex.expenseCode || '').trim().toUpperCase() === target.code.trim().toUpperCase()
    ).length;
    if (usedCount > 0) {
      return {
        ok: false,
        error: `Cannot delete "${target.code} — ${target.name}" because it has ${usedCount} recorded expense(s).`,
      };
    }
    setState((prev) => ({
      ...prev,
      expenseCodes: prev.expenseCodes.filter((c) => c.id !== id),
      pendingSync: enqueueSync(
        prev,
        'EXPENSE_CODE',
        id,
        `Deleted Expense Code ${target.code}`,
        'DELETE'
      ),
    }));
    return { ok: true };
  }, []);

  const addExpense = useCallback(
    ({
      expenseCodeId,
      expenseCode,
      expenseName,
      title,
      category,
      date,
      amountUsd,
      paymentMethod,
      isPaid = true,
      supplierOrPayee = '',
      referenceNumber = '',
      note = '',
      attachmentDataUrl = '',
    }: {
      expenseCodeId?: string;
      expenseCode?: string;
      expenseName?: string;
      title?: string;
      category: string;
      date?: string;
      amountUsd: number;
      paymentMethod: ExpensePaymentMethod;
      isPaid?: boolean;
      supplierOrPayee?: string;
      referenceNumber?: string;
      note?: string;
      attachmentDataUrl?: string;
    }): { ok: boolean; expense?: ExpenseRecord; error?: string } => {
      if (!activePermissions.canAddExpenses) {
        return {
          ok: false,
          error: 'Permission denied. Only users with "Add Expenses" permission can add expenses.',
        };
      }
      const cleanAmt = round2(Number(amountUsd) || 0);
      if (cleanAmt <= 0) {
        return { ok: false, error: 'Amount must be greater than $0.00.' };
      }

      const resolvedName = (expenseName || title || '').trim();
      const resolvedCode = (expenseCode || 'EXP-MISC').trim().toUpperCase();
      if (!resolvedName || !resolvedCode) {
        return { ok: false, error: 'Expense Code and Expense Name are required.' };
      }

      const now = new Date().toISOString();
      const approvalMode = stateRef.current.shopProfile.expenseApprovalMode || 'ALL';
      const limit = Math.max(0, Number(stateRef.current.shopProfile.expenseApprovalLimitUsd ?? 20));
      const requiresApproval = approvalMode !== 'ABOVE_LIMIT' || cleanAmt > limit;
      const approvalStatus: ExpenseApprovalStatus = requiresApproval ? 'PENDING' : 'APPROVED';
      const requesterName = activeUser?.displayName || 'Staff';

      // Ensure matched or new code exists in master expenseCodes if custom entered
      let linkedCodeId = expenseCodeId;
      let newMasterCode: ExpenseCode | null = null;
      const existingByCode = stateRef.current.expenseCodes.find(
        (c) => c.code.trim().toUpperCase() === resolvedCode
      );
      if (existingByCode) {
        linkedCodeId = existingByCode.id;
      } else if (expenseCode) {
        newMasterCode = {
          id: makeId('expc'),
          code: resolvedCode,
          name: resolvedName,
          category: category.trim() || 'Operations',
          createdAt: now,
          updatedAt: now,
        };
        linkedCodeId = newMasterCode.id;
      }

      const exp: ExpenseRecord = {
        id: makeId('exp'),
        expenseCodeId: linkedCodeId,
        expenseCode: resolvedCode,
        expenseName: resolvedName,
        title: resolvedName,
        category: category.trim() || 'Operations',
        date: date || now.slice(0, 10),
        amountUsd: cleanAmt,
        paymentMethod,
        isPaid,
        supplierOrPayee: supplierOrPayee.trim(),
        referenceNumber: referenceNumber.trim(),
        note: note.trim(),
        attachmentDataUrl: attachmentDataUrl || '',
        approvalStatus,
        approvedBy: !requiresApproval ? 'Auto-approved (Below Limit)' : undefined,
        approvedAt: !requiresApproval ? now : undefined,
        recordedBy: requesterName,
        recordedById: activeUser?.id,
        createdAt: now,
        updatedAt: now,
      };

      const approverIds = stateRef.current.staffUsers
        .filter((u) => {
          if (u.status !== 'ACTIVE') return false;
          if (u.role === 'ADMIN') return true;
          const canApprove =
            u.canApproveExpenses !== undefined
              ? u.canApproveExpenses
              : ROLE_DEFINITIONS[u.role]?.canApproveExpenses;
          return Boolean(canApprove);
        })
        .map((u) => u.id);

      const newNotification: AppNotification | null = requiresApproval
        ? {
            id: makeId('notif'),
            type: 'EXPENSE_REQUEST',
            title: 'New Expense Request',
            message: `New Expense Request - $${cleanAmt.toFixed(2)} ${resolvedName} by ${requesterName} - Tap to Approve`,
            expenseId: exp.id,
            forApprovers: true,
            targetUserIds: approverIds,
            readByUserIds: [],
            createdByName: requesterName,
            createdAt: now,
          }
        : null;

      setState((prev) => {
        let nextSync: PendingSyncItem[] = enqueueSync(
          prev,
          'EXPENSE',
          exp.id,
          `Expense ${resolvedCode}: ${exp.title}`
        );
        if (newMasterCode) {
          const codeSyncItem: PendingSyncItem = {
            id: makeId('sync'),
            entityType: 'EXPENSE_CODE',
            entityId: newMasterCode.id,
            action: 'UPSERT',
            summary: `Added Expense Code ${newMasterCode.code}`,
            updatedAt: now,
          };
          nextSync = [codeSyncItem, ...nextSync].slice(0, 300);
        }
        return {
          ...prev,
          expenseCodes: newMasterCode
            ? [...prev.expenseCodes, newMasterCode]
            : prev.expenseCodes,
          expenses: [exp, ...prev.expenses],
          notifications: newNotification
            ? [newNotification, ...prev.notifications].slice(0, 200)
            : prev.notifications,
          pendingSync: nextSync,
        };
      });

      return { ok: true, expense: exp };
    },
    [activeUser, activePermissions.canAddExpenses]
  );

  const verifyExpenseApprover = useCallback(
    (approverPin?: string): { ok: boolean; approver?: StaffUser; error?: string } => {
      if (approverPin && approverPin.trim()) {
        const matched = stateRef.current.staffUsers.find((u) => {
          if (u.status !== 'ACTIVE' || u.pin !== approverPin.trim()) return false;
          if (u.role === 'ADMIN') return true;
          const canApprove =
            u.canApproveExpenses !== undefined
              ? u.canApproveExpenses
              : ROLE_DEFINITIONS[u.role]?.canApproveExpenses;
          return Boolean(canApprove);
        });
        if (!matched) {
          return {
            ok: false,
            error: 'Invalid PIN or user lacks "Approve Expenses" permission.',
          };
        }
        return { ok: true, approver: matched };
      }
      if (!activeUser || (!activePermissions.canApproveExpenses && activeUser.role !== 'ADMIN')) {
        return {
          ok: false,
          error: 'Only an Expense Approver or Admin can approve expenses.',
        };
      }
      return { ok: true, approver: activeUser };
    },
    [activeUser, activePermissions.canApproveExpenses]
  );

  const approveExpense = useCallback(
    (expenseId: string, approverPin?: string): { ok: boolean; error?: string } => {
      const check = verifyExpenseApprover(approverPin);
      if (!check.ok || !check.approver) {
        return { ok: false, error: check.error || 'Approval denied.' };
      }
      const target = stateRef.current.expenses.find((e) => e.id === expenseId);
      if (!target) return { ok: false, error: 'Expense not found.' };
      if (target.approvalStatus === 'VOIDED') {
        return { ok: false, error: 'Voided expenses cannot be approved.' };
      }

      const approver = check.approver;
      const now = new Date().toISOString();
      const targetName = target.expenseName || target.title || 'Expense';
      const requesterNotif: AppNotification | null = target.recordedById
        ? {
            id: makeId('notif'),
            type: 'EXPENSE_APPROVED',
            title: 'Expense Approved',
            message: `Your $${Number(target.amountUsd || 0).toFixed(2)} ${targetName} expense was approved by ${approver.displayName}`,
            expenseId: target.id,
            forApprovers: false,
            targetUserIds: [target.recordedById],
            readByUserIds: [],
            createdByName: approver.displayName,
            createdAt: now,
          }
        : null;

      setState((prev) => ({
        ...prev,
        expenses: prev.expenses.map((ex) =>
          ex.id === expenseId
            ? {
                ...ex,
                approvalStatus: 'APPROVED',
                approvedBy: approver.displayName,
                approvedById: approver.id,
                approvedAt: now,
                updatedAt: now,
              }
            : ex
        ),
        notifications: [
          ...(requesterNotif ? [requesterNotif] : []),
          ...prev.notifications.map((n) =>
            n.expenseId === expenseId && n.type === 'EXPENSE_REQUEST'
              ? {
                  ...n,
                  readByUserIds: Array.from(new Set([...(n.readByUserIds || []), approver.id])),
                }
              : n
          ),
        ].slice(0, 200),
        pendingSync: enqueueSync(
          prev,
          'EXPENSE',
          expenseId,
          `Approved expense by ${approver.displayName}`
        ),
      }));
      return { ok: true };
    },
    [verifyExpenseApprover]
  );

  const rejectExpense = useCallback(
    (expenseId: string, reason = '', approverPin?: string): { ok: boolean; error?: string } => {
      const check = verifyExpenseApprover(approverPin);
      if (!check.ok || !check.approver) {
        return { ok: false, error: check.error || 'Rejection denied.' };
      }
      const cleanReason = reason.trim();
      if (!cleanReason) {
        return { ok: false, error: 'Rejection reason is required.' };
      }
      const target = stateRef.current.expenses.find((e) => e.id === expenseId);
      if (!target) return { ok: false, error: 'Expense not found.' };

      const approver = check.approver;
      const now = new Date().toISOString();
      const targetName = target.expenseName || target.title || 'Expense';
      const requesterNotif: AppNotification | null = target.recordedById
        ? {
            id: makeId('notif'),
            type: 'EXPENSE_REJECTED',
            title: 'Expense Rejected',
            message: `Your $${Number(target.amountUsd || 0).toFixed(2)} ${targetName} expense was rejected by ${approver.displayName} - Reason: ${cleanReason}`,
            expenseId: target.id,
            forApprovers: false,
            targetUserIds: [target.recordedById],
            readByUserIds: [],
            createdByName: approver.displayName,
            createdAt: now,
          }
        : null;

      setState((prev) => ({
        ...prev,
        expenses: prev.expenses.map((ex) =>
          ex.id === expenseId
            ? {
                ...ex,
                approvalStatus: 'REJECTED',
                rejectedBy: approver.displayName,
                rejectedById: approver.id,
                rejectedAt: now,
                rejectionReason: cleanReason,
                updatedAt: now,
              }
            : ex
        ),
        notifications: [
          ...(requesterNotif ? [requesterNotif] : []),
          ...prev.notifications.map((n) =>
            n.expenseId === expenseId && n.type === 'EXPENSE_REQUEST'
              ? {
                  ...n,
                  readByUserIds: Array.from(new Set([...(n.readByUserIds || []), approver.id])),
                }
              : n
          ),
        ].slice(0, 200),
        pendingSync: enqueueSync(
          prev,
          'EXPENSE',
          expenseId,
          `Rejected expense by ${approver.displayName}`
        ),
      }));
      return { ok: true };
    },
    [verifyExpenseApprover]
  );

  const voidExpense = useCallback(
    (expenseId: string, reason: string): { ok: boolean; error?: string } => {
      if (!activeUser || activeUser.role !== 'ADMIN') {
        return { ok: false, error: 'Only Admin can void an approved expense.' };
      }
      const cleanReason = (reason || '').trim();
      if (!cleanReason) {
        return { ok: false, error: 'Void reason is required.' };
      }
      const target = stateRef.current.expenses.find((e) => e.id === expenseId);
      if (!target) return { ok: false, error: 'Expense not found.' };
      if (target.approvalStatus === 'VOIDED') {
        return { ok: false, error: 'Expense is already voided.' };
      }

      const now = new Date().toISOString();
      const targetName = target.expenseName || target.title || 'Expense';
      const requesterNotif: AppNotification | null =
        target.recordedById && target.recordedById !== activeUser.id
          ? {
              id: makeId('notif'),
              type: 'EXPENSE_VOIDED',
              title: 'Expense Voided',
              message: `Your $${Number(target.amountUsd || 0).toFixed(2)} ${targetName} expense was voided by ${activeUser.displayName} - Reason: ${cleanReason}`,
              expenseId: target.id,
              forApprovers: false,
              targetUserIds: [target.recordedById],
              readByUserIds: [],
              createdByName: activeUser.displayName,
              createdAt: now,
            }
          : null;

      setState((prev) => ({
        ...prev,
        expenses: prev.expenses.map((ex) =>
          ex.id === expenseId
            ? {
                ...ex,
                approvalStatus: 'VOIDED',
                voidedBy: activeUser.displayName,
                voidedById: activeUser.id,
                voidedAt: now,
                voidReason: cleanReason,
                updatedAt: now,
              }
            : ex
        ),
        notifications: requesterNotif
          ? [requesterNotif, ...prev.notifications].slice(0, 200)
          : prev.notifications,
        pendingSync: enqueueSync(
          prev,
          'EXPENSE',
          expenseId,
          `Voided expense by ${activeUser.displayName}`
        ),
      }));
      return { ok: true };
    },
    [activeUser]
  );

  const markExpensePaid = useCallback(
    (expenseId: string, paymentMethod: ExpensePaymentMethod) => {
      const now = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        expenses: prev.expenses.map((ex) =>
          ex.id === expenseId
            ? { ...ex, isPaid: true, paymentMethod, updatedAt: now }
            : ex
        ),
        pendingSync: enqueueSync(prev, 'EXPENSE', expenseId, 'Marked expense as Paid'),
      }));
    },
    []
  );

  const markNotificationRead = useCallback(
    (notificationId: string) => {
      if (!activeUser) return;
      setState((prev) => ({
        ...prev,
        notifications: prev.notifications.map((n) =>
          n.id === notificationId && !n.readByUserIds.includes(activeUser.id)
            ? { ...n, readByUserIds: [...n.readByUserIds, activeUser.id] }
            : n
        ),
      }));
    },
    [activeUser]
  );

  const markAllNotificationsRead = useCallback(() => {
    if (!activeUser) return;
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) =>
        n.readByUserIds.includes(activeUser.id)
          ? n
          : { ...n, readByUserIds: [...n.readByUserIds, activeUser.id] }
      ),
    }));
  }, [activeUser]);

  // Commission Selling
  const addCommissionSeller = useCallback(
    ({
      name,
      phone,
      commissionPct = 10,
      notes = '',
    }: {
      name: string;
      phone: string;
      commissionPct?: number;
      notes?: string;
    }): { ok: boolean; seller?: CommissionSeller; error?: string } => {
      const cleanName = name.trim();
      const cleanPhone = phone.trim();
      if (!cleanName) return { ok: false, error: 'Seller name is required.' };
      if (!cleanPhone) return { ok: false, error: 'Seller phone number is required.' };
      const pct = Math.max(0, Math.min(100, Number(commissionPct) || 0));
      const now = new Date().toISOString();
      const seller: CommissionSeller = {
        id: makeId('csel'),
        name: cleanName,
        phone: cleanPhone,
        commissionPct: pct,
        balanceOwedUsd: 0,
        stockHoldingValueUsd: 0,
        notes: notes.trim(),
        settlements: [],
        createdAt: now,
        updatedAt: now,
      };
      setState((prev) => ({
        ...prev,
        commissionSellers: [seller, ...prev.commissionSellers],
        pendingSync: enqueueSync(
          prev,
          'COMMISSION_SELLER',
          seller.id,
          `Added commission seller ${seller.name}`
        ),
      }));
      return { ok: true, seller };
    },
    []
  );

  const updateCommissionSeller = useCallback(
    (
      sellerId: string,
      patch: Partial<Pick<CommissionSeller, 'name' | 'phone' | 'commissionPct' | 'notes'>>
    ): { ok: boolean; error?: string } => {
      if (patch.name !== undefined && !patch.name.trim()) {
        return { ok: false, error: 'Seller name cannot be empty.' };
      }
      if (patch.phone !== undefined && !patch.phone.trim()) {
        return { ok: false, error: 'Seller phone number is required.' };
      }
      const now = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        commissionSellers: prev.commissionSellers.map((s) =>
          s.id === sellerId
            ? {
                ...s,
                ...(patch.name !== undefined ? { name: patch.name.trim() } : {}),
                ...(patch.phone !== undefined ? { phone: patch.phone.trim() } : {}),
                ...(patch.commissionPct !== undefined
                  ? { commissionPct: Math.max(0, Math.min(100, Number(patch.commissionPct) || 0)) }
                  : {}),
                ...(patch.notes !== undefined ? { notes: patch.notes.trim() } : {}),
                updatedAt: now,
              }
            : s
        ),
        pendingSync: enqueueSync(
          prev,
          'COMMISSION_SELLER',
          sellerId,
          'Updated commission seller'
        ),
      }));
      return { ok: true };
    },
    []
  );

  const deleteCommissionSeller = useCallback(
    (sellerId: string): { ok: boolean; error?: string } => {
      const cur = stateRef.current;
      const hasOpen = cur.commissionDispatches.some(
        (d) => d.sellerId === sellerId && d.status !== 'CLOSED'
      );
      if (hasOpen) {
        return {
          ok: false,
          error: 'Close or return all open dispatches for this seller before deleting.',
        };
      }
      setState((prev) => ({
        ...prev,
        commissionSellers: prev.commissionSellers.filter((s) => s.id !== sellerId),
        pendingSync: enqueueSync(
          prev,
          'COMMISSION_SELLER',
          sellerId,
          'Deleted commission seller',
          'DELETE'
        ),
      }));
      return { ok: true };
    },
    []
  );

  const createCommissionDispatch = useCallback(
    ({
      sellerId,
      items,
    }: {
      sellerId: string;
      items: Array<{
        productId: string;
        unitName: UomUnitType;
        conversionFactor: number;
        qtyDispatched: number;
        sellingPriceAtDispatch: number;
      }>;
    }): { ok: boolean; dispatch?: CommissionDispatch; error?: string } => {
      const cur = stateRef.current;
      const seller = cur.commissionSellers.find((s) => s.id === sellerId);
      if (!seller) {
        return { ok: false, error: 'Select a commission seller first.' };
      }
      const validLines = items.filter((it) => Number(it.qtyDispatched) > 0);
      if (validLines.length === 0) {
        return { ok: false, error: 'Add at least 1 product to issue out.' };
      }

      const prodMap = new Map<string, Product>();
      cur.products.forEach((p) => prodMap.set(p.id, p));

      const neededUnitsByProd = new Map<string, number>();
      const builtLines: CommissionDispatchLine[] = [];

      for (const it of validLines) {
        const prod = prodMap.get(it.productId);
        if (!prod) {
          return { ok: false, error: 'One of the selected products no longer exists.' };
        }
        const conv = Math.max(0.001, Number(it.conversionFactor) || 1);
        const qtyDispatched = Math.max(0, Number(it.qtyDispatched) || 0);
        const qtyUnitsDispatched = roundQtyForUom(qtyDispatched * conv, prod.baseUnit);
        neededUnitsByProd.set(
          prod.id,
          (neededUnitsByProd.get(prod.id) || 0) + qtyUnitsDispatched
        );
        const sellPrice = round2(Math.max(0, Number(it.sellingPriceAtDispatch) || 0));
        builtLines.push({
          productId: prod.id,
          productName: prod.name,
          unitName: it.unitName || prod.baseUnit || 'Pcs',
          conversionFactor: conv,
          qtyDispatched,
          qtyUnitsDispatched,
          qtyReturned: 0,
          qtyReturnedUnits: 0,
          qtySold: 0,
          qtySoldUnits: 0,
          sellingPriceAtDispatch: sellPrice,
          unitCostAtDispatch: prod.unitCost,
          lineTotalUsd: round2(qtyDispatched * sellPrice),
        });
      }

      for (const [prodId, needed] of neededUnitsByProd.entries()) {
        const prod = prodMap.get(prodId);
        if (prod && needed > prod.stockUnits + 1e-6) {
          return {
            ok: false,
            error: `Not enough stock for ${prod.name}: Have ${Math.max(0, prod.stockUnits)}, Need ${needed}`,
          };
        }
      }

      const now = new Date().toISOString();
      const dispatchNumber = generateNextDispatchNumber(cur.commissionDispatches);
      const totalQty = Math.round(
        builtLines.reduce((sum, l) => sum + l.qtyDispatched, 0) * 1000
      ) / 1000;
      const totalValueUsd = round2(builtLines.reduce((sum, l) => sum + l.lineTotalUsd, 0));

      const dispatch: CommissionDispatch = {
        id: makeId('dsp'),
        dispatchNumber,
        sellerId: seller.id,
        sellerName: seller.name,
        sellerPhone: seller.phone,
        commissionPct: seller.commissionPct,
        items: builtLines,
        totalQty,
        totalValueUsd,
        status: 'OPEN',
        balances: [],
        issuedBy: activeUser?.displayName || 'Staff',
        issuedById: activeUser?.id || 'admin',
        createdAt: now,
        updatedAt: now,
      };

      setState((prev) => {
        const nextDispatches = [dispatch, ...prev.commissionDispatches];
        const nextProducts = prev.products.map((p) => {
          const deducted = neededUnitsByProd.get(p.id);
          if (!deducted) return p;
          return {
            ...p,
            stockUnits: roundQtyForUom(Math.max(0, p.stockUnits - deducted), p.baseUnit),
            updatedAt: now,
            updatedBy: activeUser?.displayName || 'Commission',
          };
        });

        const sellerHolding = round2(
          nextDispatches
            .filter((d) => d.sellerId === seller.id && d.status !== 'CLOSED')
            .reduce((sum, d) => sum + getDispatchOutstandingValueUsd(d), 0)
        );

        const nextSellers = prev.commissionSellers.map((s) =>
          s.id === seller.id
            ? {
                ...s,
                stockHoldingValueUsd: sellerHolding,
                updatedAt: now,
              }
            : s
        );

        let nextSync = enqueueSync(
          prev,
          'COMMISSION_DISPATCH',
          dispatch.id,
          `Issued ${dispatch.dispatchNumber} to ${seller.name} (${totalValueUsd.toFixed(2)})`
        );
        nextSync = enqueueSync(
          { ...prev, pendingSync: nextSync },
          'COMMISSION_SELLER',
          seller.id,
          `Updated stock holding for ${seller.name}`
        );
        neededUnitsByProd.forEach((_val, prodId) => {
          nextSync = enqueueSync(
            { ...prev, pendingSync: nextSync },
            'PRODUCT',
            prodId,
            `Deducted stock for ${dispatch.dispatchNumber}`
          );
        });

        return {
          ...prev,
          products: nextProducts,
          commissionDispatches: nextDispatches,
          commissionSellers: nextSellers,
          pendingSync: nextSync,
        };
      });

      return { ok: true, dispatch };
    },
    [activeUser]
  );

  const verifyOwnerAdminPin = useCallback(
    (pin: string): { ok: boolean; admin?: StaffUser; error?: string } => {
      const cleanPin = pin.trim();
      if (!/^\d{4}$/.test(cleanPin)) {
        return { ok: false, error: 'Enter a valid 4-digit Owner / Admin PIN.' };
      }
      const admin = stateRef.current.staffUsers.find(
        (u) => u.status === 'ACTIVE' && u.role === 'ADMIN' && u.pin === cleanPin
      );
      if (!admin) {
        return {
          ok: false,
          error: 'Invalid Owner / Admin PIN. Cashiers cannot perform this action.',
        };
      }
      return { ok: true, admin };
    },
    []
  );

  const saveCommissionReturnBalance = useCallback(
    ({
      dispatchId,
      lineUpdates,
      cashReceivedUsd,
      ecocashReceivedUsd,
      commissionPct,
      shortageForgiven = false,
      forgivenByAdminName,
      payToSellerNow = false,
      note = '',
    }: {
      dispatchId: string;
      lineUpdates: Array<{
        index: number;
        returnedNowQty: number;
        soldNowQty: number;
      }>;
      cashReceivedUsd: number;
      ecocashReceivedUsd: number;
      commissionPct: number;
      shortageForgiven?: boolean;
      forgivenByAdminName?: string;
      payToSellerNow?: boolean;
      note?: string;
    }): {
      ok: boolean;
      balanceRecord?: CommissionDispatchBalanceRecord;
      dispatch?: CommissionDispatch;
      sale?: Sale;
      error?: string;
    } => {
      const cur = stateRef.current;
      const target = cur.commissionDispatches.find((d) => d.id === dispatchId);
      if (!target) {
        return { ok: false, error: 'Dispatch record not found.' };
      }
      if (target.status === 'CLOSED') {
        return { ok: false, error: 'This dispatch is already closed.' };
      }
      const seller = cur.commissionSellers.find((s) => s.id === target.sellerId);
      if (!seller) {
        return { ok: false, error: 'Commission seller record not found.' };
      }

      const updateMap = new Map<number, { returnedNowQty: number; soldNowQty: number }>();
      lineUpdates.forEach((u) => {
        updateMap.set(u.index, {
          returnedNowQty: Math.max(0, Number(u.returnedNowQty) || 0),
          soldNowQty: Math.max(0, Number(u.soldNowQty) || 0),
        });
      });

      const computeLines: Array<{
        remainingQty: number;
        returnedQty: number;
        soldQty: number;
        sellingPrice: number;
      }> = [];
      const snapshots: CommissionBalanceItemSnapshot[] = [];
      const returnedUnitsByProd = new Map<string, number>();
      const saleItems: SaleLineItem[] = [];
      const updatedDispatchItems: CommissionDispatchLine[] = [];
      let totalMovedNow = 0;

      const prodMap = new Map<string, Product>();
      cur.products.forEach((p) => prodMap.set(p.id, p));

      for (let i = 0; i < target.items.length; i += 1) {
        const line = target.items[i];
        const remaining = getDispatchLineRemainingQty(line);
        const upd = updateMap.get(i) || { returnedNowQty: 0, soldNowQty: 0 };
        const retNow = upd.returnedNowQty;
        const soldNow = upd.soldNowQty;

        if (retNow < -1e-6 || soldNow < -1e-6 || retNow + soldNow > remaining + 1e-6) {
          return {
            ok: false,
            error: `Returned + Sold exceeds remaining open quantity for ${line.productName}.`,
          };
        }

        totalMovedNow += retNow + soldNow;

        const prod = prodMap.get(line.productId);
        const conv = Math.max(0.001, Number(line.conversionFactor) || 1);
        const retUnits = roundQtyForUom(retNow * conv, prod?.baseUnit);
        const soldUnits = roundQtyForUom(soldNow * conv, prod?.baseUnit);

        if (retUnits > 0) {
          returnedUnitsByProd.set(
            line.productId,
            (returnedUnitsByProd.get(line.productId) || 0) + retUnits
          );
        }

        const soldVal = round2(soldNow * line.sellingPriceAtDispatch);
        if (soldNow > 0) {
          const lineCost = round2(soldUnits * (prod?.unitCost ?? line.unitCostAtDispatch));
          saleItems.push({
            productId: line.productId,
            productName: line.productName,
            packSize: prod?.packSize || 1,
            qtyUnits: soldUnits,
            unitName: line.unitName,
            conversionFactor: conv,
            displayQty: soldNow,
            unitPrice: line.sellingPriceAtDispatch,
            unitCost: prod?.unitCost ?? line.unitCostAtDispatch,
            lineTotal: soldVal,
            lineProfit: round2(soldVal - lineCost),
          });
        }

        computeLines.push({
          remainingQty: remaining,
          returnedQty: retNow,
          soldQty: soldNow,
          sellingPrice: line.sellingPriceAtDispatch,
        });

        snapshots.push({
          productId: line.productId,
          productName: line.productName,
          unitName: line.unitName,
          dispatchedQty: remaining,
          returnedQty: retNow,
          soldQty: soldNow,
          sellingPrice: line.sellingPriceAtDispatch,
          soldValueUsd: soldVal,
        });

        updatedDispatchItems.push({
          ...line,
          qtyReturned: Math.round(((line.qtyReturned || 0) + retNow) * 1000) / 1000,
          qtyReturnedUnits: roundQtyForUom((line.qtyReturnedUnits || 0) + retUnits, prod?.baseUnit),
          qtySold: Math.round(((line.qtySold || 0) + soldNow) * 1000) / 1000,
          qtySoldUnits: roundQtyForUom((line.qtySoldUnits || 0) + soldUnits, prod?.baseUnit),
        });
      }

      if (totalMovedNow <= 0 && cashReceivedUsd <= 0 && ecocashReceivedUsd <= 0) {
        return {
          ok: false,
          error: 'Enter returned quantities, sold quantities, or payment received to save.',
        };
      }

      const summary = computeCommissionBalanceSummary({
        lines: computeLines,
        cashReceivedUsd,
        ecocashReceivedUsd,
        commissionPct,
        shortageForgiven,
        previousBalanceUsd: seller.balanceOwedUsd,
        payToSellerNow,
      });

      const hasRemainingOut = updatedDispatchItems.some(
        (it) => getDispatchLineRemainingQty(it) > 0.0001
      );
      const nextStatus: CommissionDispatchStatus = hasRemainingOut
        ? 'PARTIALLY_RETURNED'
        : 'CLOSED';

      const now = new Date().toISOString();
      const user = activeUser || cur.staffUsers[0];

      // Create a real Sale for Today Sales, Profit & Tenders if any stock sold
      let createdSale: Sale | undefined;
      if (saleItems.length > 0 || summary.totalReceivedUsd > 0) {
        const initials = user ? user.initials || getUserInitials(user.displayName) : 'MP';
        const seqNum = user ? Math.max(1, user.nextReceiptSeq || 1) : cur.sales.length + 1;
        const candidateReceipt = formatReceiptNumber(initials, seqNum);
        const existingReceipts = new Set(cur.sales.map((s) => s.receiptNumber));
        const { receiptNumber } = resolveUniqueReceiptNumber(candidateReceipt, existingReceipts);

        const tenders: SaleTender[] = [];
        if (summary.cashReceivedUsd > 0) {
          tenders.push({
            method: 'Cash',
            currency: 'USD',
            amount: summary.cashReceivedUsd,
            amountUsd: summary.cashReceivedUsd,
            reference: target.dispatchNumber,
          });
        }
        if (summary.ecocashReceivedUsd > 0) {
          tenders.push({
            method: 'EcoCash',
            currency: 'USD',
            amount: summary.ecocashReceivedUsd,
            amountUsd: summary.ecocashReceivedUsd,
            reference: target.dispatchNumber,
          });
        }

        const totalSoldUsd = summary.totalSoldValueUsd;
        const totalProfitUsd = round2(saleItems.reduce((sum, it) => sum + it.lineProfit, 0));

        createdSale = {
          id: makeId('sale'),
          receiptNumber,
          receiptPrefix: initials,
          seqNumber: seqNum,
          cashierId: user?.id || 'admin',
          cashierName: user?.displayName || 'Staff',
          customerId: '',
          customerName: `Commission: ${seller.name} (${target.dispatchNumber})`,
          items: saleItems,
          subtotalUsd: totalSoldUsd,
          discountUsd: 0,
          totalUsd: totalSoldUsd,
          tenders,
          paidUsd: summary.totalReceivedUsd,
          creditChargedUsd: 0,
          depositUsedUsd: 0,
          changeUsd: 0,
          profitUsd: totalProfitUsd,
          note: `Commission Balance ${target.dispatchNumber} · Seller: ${seller.name} · Comm ${summary.commissionPct}% ($${summary.commissionEarnedUsd.toFixed(2)})${summary.rawShortageUsd > 0 ? ` · Shortage $${summary.rawShortageUsd.toFixed(2)}${shortageForgiven ? ' (Forgiven)' : ''}` : ''}`,
          shiftId: activeShift?.id || '',
          createdAt: now,
        };
      }

      const balanceRecord: CommissionDispatchBalanceRecord = {
        id: makeId('cbal'),
        dispatchId: target.id,
        dispatchNumber: target.dispatchNumber,
        sellerId: seller.id,
        sellerName: seller.name,
        sellerPhone: seller.phone,
        balancedAt: now,
        balancedBy: user?.displayName || 'Staff',
        balancedById: user?.id || 'admin',
        isPartial: hasRemainingOut,
        items: snapshots,
        totalDispatchedValueUsd: summary.totalDispatchedValueUsd,
        totalReturnedValueUsd: summary.totalReturnedValueUsd,
        totalSoldValueUsd: summary.totalSoldValueUsd,
        cashReceivedUsd: summary.cashReceivedUsd,
        ecocashReceivedUsd: summary.ecocashReceivedUsd,
        totalReceivedUsd: summary.totalReceivedUsd,
        shortageUsd: summary.rawShortageUsd,
        overpaymentUsd: summary.overpaymentUsd,
        shortageForgiven: Boolean(shortageForgiven),
        ...(shortageForgiven && forgivenByAdminName ? { forgivenByAdminName } : {}),
        commissionPct: summary.commissionPct,
        commissionEarnedUsd: summary.commissionEarnedUsd,
        previousBalanceUsd: summary.previousBalanceUsd,
        netPayUsd: summary.netPayUsd,
        paidToSellerNowUsd: summary.paidToSellerNowUsd,
        balanceAfterUsd: summary.balanceAfterUsd,
        ...(createdSale ? { linkedSaleId: createdSale.id } : {}),
        ...(note.trim() ? { note: note.trim() } : {}),
      };

      const updatedDispatch: CommissionDispatch = {
        ...target,
        commissionPct: summary.commissionPct,
        items: updatedDispatchItems,
        status: nextStatus,
        balances: [balanceRecord, ...(target.balances || [])],
        updatedAt: now,
      };

      setState((prev) => {
        const nextProducts = prev.products.map((p) => {
          const addedBack = returnedUnitsByProd.get(p.id);
          if (!addedBack) return p;
          return {
            ...p,
            stockUnits: roundQtyForUom(p.stockUnits + addedBack, p.baseUnit),
            updatedAt: now,
            updatedBy: user?.displayName || 'Commission',
          };
        });

        const nextDispatches = prev.commissionDispatches.map((d) =>
          d.id === updatedDispatch.id ? updatedDispatch : d
        );

        const sellerHolding = round2(
          nextDispatches
            .filter((d) => d.sellerId === seller.id && d.status !== 'CLOSED')
            .reduce((sum, d) => sum + getDispatchOutstandingValueUsd(d), 0)
        );

        const nextSellers = prev.commissionSellers.map((s) =>
          s.id === seller.id
            ? {
                ...s,
                stockHoldingValueUsd: sellerHolding,
                balanceOwedUsd: summary.balanceAfterUsd,
                updatedAt: now,
              }
            : s
        );

        const nextStaff =
          createdSale && user
            ? prev.staffUsers.map((u) =>
                u.id === user.id ? { ...u, nextReceiptSeq: (u.nextReceiptSeq || 1) + 1 } : u
              )
            : prev.staffUsers;

        const nextShifts =
          createdSale && activeShift
            ? prev.shifts.map((sh) => {
                if (sh.id !== activeShift.id) return sh;
                return {
                  ...sh,
                  salesCount: sh.salesCount + 1,
                  salesTotalUsd: round2(sh.salesTotalUsd + createdSale.totalUsd),
                  expectedCashUsd: round2(sh.expectedCashUsd + summary.cashReceivedUsd),
                };
              })
            : prev.shifts;

        let nextSync = enqueueSync(
          prev,
          'COMMISSION_DISPATCH',
          updatedDispatch.id,
          `Balanced ${updatedDispatch.dispatchNumber} (${summary.totalSoldValueUsd.toFixed(2)} sold)`
        );
        nextSync = enqueueSync(
          { ...prev, pendingSync: nextSync },
          'COMMISSION_SELLER',
          seller.id,
          `Updated balance for ${seller.name}`
        );
        if (createdSale) {
          nextSync = enqueueSync(
            { ...prev, pendingSync: nextSync },
            'SALE',
            createdSale.id,
            `Commission Sale ${createdSale.receiptNumber}`
          );
        }
        returnedUnitsByProd.forEach((_v, prodId) => {
          nextSync = enqueueSync(
            { ...prev, pendingSync: nextSync },
            'PRODUCT',
            prodId,
            `Returned unsold stock from ${updatedDispatch.dispatchNumber}`
          );
        });

        return {
          ...prev,
          products: nextProducts,
          sales: createdSale ? [createdSale, ...prev.sales] : prev.sales,
          staffUsers: nextStaff,
          shifts: nextShifts,
          commissionDispatches: nextDispatches,
          commissionSellers: nextSellers,
          pendingSync: nextSync,
        };
      });

      return {
        ok: true,
        balanceRecord,
        dispatch: updatedDispatch,
        sale: createdSale,
      };
    },
    [activeUser, activeShift]
  );

  const recordCommissionSellerSettlement = useCallback(
    ({
      sellerId,
      direction,
      amountUsd,
      method,
      note = '',
    }: {
      sellerId: string;
      direction: 'SELLER_PAID_SHOP' | 'SHOP_PAID_SELLER';
      amountUsd: number;
      method: 'Cash' | 'EcoCash';
      note?: string;
    }): { ok: boolean; error?: string } => {
      const cleanAmt = round2(Math.max(0, Number(amountUsd) || 0));
      if (cleanAmt <= 0) {
        return { ok: false, error: 'Enter an amount greater than $0.00.' };
      }
      const cur = stateRef.current;
      const seller = cur.commissionSellers.find((s) => s.id === sellerId);
      if (!seller) {
        return { ok: false, error: 'Seller not found.' };
      }
      const now = new Date().toISOString();
      const settlement: CommissionAccountSettlement = {
        id: makeId('cset'),
        sellerId,
        direction,
        amountUsd: cleanAmt,
        method,
        note: note.trim(),
        recordedBy: activeUser?.displayName || 'Staff',
        createdAt: now,
      };

      const nextBalance =
        direction === 'SELLER_PAID_SHOP'
          ? round2(seller.balanceOwedUsd + cleanAmt)
          : round2(seller.balanceOwedUsd - cleanAmt);

      setState((prev) => ({
        ...prev,
        commissionSellers: prev.commissionSellers.map((s) =>
          s.id === sellerId
            ? {
                ...s,
                balanceOwedUsd: nextBalance,
                settlements: [settlement, ...(s.settlements || [])],
                updatedAt: now,
              }
            : s
        ),
        pendingSync: enqueueSync(
          prev,
          'COMMISSION_SELLER',
          sellerId,
          `Commission settlement ${cleanAmt.toFixed(2)} for ${seller.name}`
        ),
      }));

      return { ok: true };
    },
    [activeUser]
  );

  const lockOpeningBalances = useCallback(
    ({
      openingCashUsd,
      openingBankUsd,
      openingMobileMoneyUsd,
      openingCapitalUsd,
      drawingsUsd,
    }: {
      openingCashUsd: number;
      openingBankUsd: number;
      openingMobileMoneyUsd: number;
      openingCapitalUsd: number;
      drawingsUsd: number;
    }): { ok: boolean; record?: BalanceAdjustmentRecord; error?: string } => {
      if (!activeUser || activeUser.role !== 'ADMIN') {
        return {
          ok: false,
          error: 'Only Shop Owner / Admin can save and lock opening balances.',
        };
      }
      const cur = stateRef.current;
      if (cur.shopProfile.openingBalancesLocked) {
        return {
          ok: false,
          error: 'Opening balances are already locked. Unlock with Owner PIN first.',
        };
      }

      const cleanCash = round2(Number(openingCashUsd) || 0);
      const cleanBank = round2(Number(openingBankUsd) || 0);
      const cleanMobile = round2(Number(openingMobileMoneyUsd) || 0);
      const cleanCap = round2(Number(openingCapitalUsd) || 0);
      const cleanDraw = round2(Math.max(0, Number(drawingsUsd) || 0));

      const openingAssets = round2(cleanCash + cleanBank + cleanMobile);
      const openingEquity = round2(cleanCap - cleanDraw);
      const diff = round2(openingAssets - openingEquity);
      if (Math.abs(diff) >= 0.01) {
        return {
          ok: false,
          error: `NOT BALANCED: Opening Assets ($${openingAssets.toFixed(2)}) must equal Opening Capital${cleanDraw > 0 ? ' less Drawings' : ''} ($${openingEquity.toFixed(2)}). Diff: $${Math.abs(diff).toFixed(2)}.`,
        };
      }

      const nowIso = new Date().toISOString();
      const adjNo = getNextAdjustmentNumber(cur.balanceAdjustments);
      const record: BalanceAdjustmentRecord = {
        id: makeId('badj'),
        adjustmentNumber: adjNo,
        eventType: 'LOCK_OPENING',
        effectiveDate: getTodayLocalDateKey(),
        createdAt: nowIso,
        updatedAt: nowIso,
        account: 'OPENING_LOCK',
        direction: 'LOCK',
        amountUsd: openingAssets,
        balanceBeforeUsd: round2(Number(cur.shopProfile.openingCapitalUsd ?? 0)),
        balanceAfterUsd: cleanCap,
        legs: [
          {
            account: 'CASH',
            direction: 'INCREASE',
            amountUsd: cleanCash,
            balanceBeforeUsd: round2(Number(cur.shopProfile.openingCashUsd ?? 0)),
            balanceAfterUsd: cleanCash,
          },
          {
            account: 'BANK',
            direction: 'INCREASE',
            amountUsd: cleanBank,
            balanceBeforeUsd: round2(Number(cur.shopProfile.openingBankUsd ?? 0)),
            balanceAfterUsd: cleanBank,
          },
          {
            account: 'MOBILE',
            direction: 'INCREASE',
            amountUsd: cleanMobile,
            balanceBeforeUsd: round2(Number(cur.shopProfile.openingMobileMoneyUsd ?? 0)),
            balanceAfterUsd: cleanMobile,
          },
          {
            account: 'CAPITAL',
            direction: 'INCREASE',
            amountUsd: cleanCap,
            balanceBeforeUsd: round2(Number(cur.shopProfile.openingCapitalUsd ?? 0)),
            balanceAfterUsd: cleanCap,
          },
          {
            account: 'DRAWINGS',
            direction: 'INCREASE',
            amountUsd: cleanDraw,
            balanceBeforeUsd: round2(Number(cur.shopProfile.drawingsUsd ?? 0)),
            balanceAfterUsd: cleanDraw,
          },
        ],
        reasonCategory: 'Opening Balance Lock',
        note: `Locked Opening Balances: Cash $${cleanCash.toFixed(2)}, Bank $${cleanBank.toFixed(2)}, Mobile $${cleanMobile.toFixed(2)}, Capital $${cleanCap.toFixed(2)}, Drawings $${cleanDraw.toFixed(2)}.`,
        doneById: activeUser.id,
        doneByName: activeUser.displayName,
        doneByRole: activeUser.role,
        approvalStatus: 'APPROVED',
        approvedById: activeUser.id,
        approvedByName: activeUser.displayName,
        approvedByRole: activeUser.role,
        approvedAt: nowIso,
      };

      setState((prev) => {
        let nextSync = enqueueSync(prev, 'SHOP', 'root', 'Locked opening balances');
        nextSync = enqueueSync(
          { ...prev, pendingSync: nextSync },
          'BALANCE_ADJUSTMENT',
          record.id,
          `${record.adjustmentNumber} Lock Opening Balances`
        );
        return {
          ...prev,
          shopProfile: {
            ...prev.shopProfile,
            openingCashUsd: cleanCash,
            openingBankUsd: cleanBank,
            openingMobileMoneyUsd: cleanMobile,
            openingCapitalUsd: cleanCap,
            drawingsUsd: cleanDraw,
            openingBalancesLocked: true,
            openingBalancesLockedBy: activeUser.displayName,
            openingBalancesLockedByRole: activeUser.role,
            openingBalancesLockedAt: nowIso,
          },
          balanceAdjustments: [record, ...prev.balanceAdjustments],
          pendingSync: nextSync,
        };
      });

      return { ok: true, record };
    },
    [activeUser]
  );

  const unlockOpeningBalances = useCallback(
    ({
      ownerPin,
      reason,
    }: {
      ownerPin: string;
      reason: string;
    }): { ok: boolean; record?: BalanceAdjustmentRecord; error?: string } => {
      if (!activeUser || activeUser.role !== 'ADMIN') {
        return {
          ok: false,
          error: 'Staff/Cashier can never unlock or edit opening balances.',
        };
      }
      const cleanReason = reason.trim();
      if (!cleanReason) {
        return {
          ok: false,
          error: 'Written reason is required to unlock opening balances.',
        };
      }
      const pinCheck = verifyOwnerAdminPin(ownerPin);
      if (!pinCheck.ok || !pinCheck.admin) {
        return { ok: false, error: pinCheck.error || 'Invalid Owner PIN.' };
      }

      const cur = stateRef.current;
      const nowIso = new Date().toISOString();
      const adjNo = getNextAdjustmentNumber(cur.balanceAdjustments);
      const openAssets = round2(
        Number(cur.shopProfile.openingCashUsd ?? 0) +
          Number(cur.shopProfile.openingBankUsd ?? 0) +
          Number(cur.shopProfile.openingMobileMoneyUsd ?? 0)
      );
      const record: BalanceAdjustmentRecord = {
        id: makeId('badj'),
        adjustmentNumber: adjNo,
        eventType: 'UNLOCK_OPENING',
        effectiveDate: getTodayLocalDateKey(),
        createdAt: nowIso,
        updatedAt: nowIso,
        account: 'OPENING_LOCK',
        direction: 'UNLOCK',
        amountUsd: openAssets,
        balanceBeforeUsd: round2(Number(cur.shopProfile.openingCapitalUsd ?? 0)),
        balanceAfterUsd: round2(Number(cur.shopProfile.openingCapitalUsd ?? 0)),
        legs: [],
        reasonCategory: 'Opening Balance Unlock',
        note: cleanReason,
        doneById: activeUser.id,
        doneByName: activeUser.displayName,
        doneByRole: activeUser.role,
        approvalStatus: 'APPROVED',
        approvedById: pinCheck.admin.id,
        approvedByName: pinCheck.admin.displayName,
        approvedByRole: pinCheck.admin.role,
        approvedAt: nowIso,
      };

      setState((prev) => {
        let nextSync = enqueueSync(prev, 'SHOP', 'root', 'Unlocked opening balances');
        nextSync = enqueueSync(
          { ...prev, pendingSync: nextSync },
          'BALANCE_ADJUSTMENT',
          record.id,
          `${record.adjustmentNumber} Unlock Opening Balances`
        );
        return {
          ...prev,
          shopProfile: {
            ...prev.shopProfile,
            openingBalancesLocked: false,
            openingBalancesUnlockedAt: nowIso,
            openingBalancesUnlockedBy: pinCheck.admin!.displayName,
          },
          balanceAdjustments: [record, ...prev.balanceAdjustments],
          pendingSync: nextSync,
        };
      });

      return { ok: true, record };
    },
    [activeUser, verifyOwnerAdminPin]
  );

  const createBalanceAdjustment = useCallback(
    (params: {
      effectiveDate: string;
      reasonCategory: BalanceAdjustmentReasonCategory;
      primaryAccount: BalanceAccountType;
      direction: 'INCREASE' | 'DECREASE';
      amountUsd: number;
      oppositeAccount?: CorrectionOppositeAccount;
      note: string;
      referenceNo?: string;
      receiptPhotoDataUrl?: string;
      ownerPin?: string;
    }): { ok: boolean; record?: BalanceAdjustmentRecord; error?: string } => {
      if (!activeUser) {
        return { ok: false, error: 'You must be logged in.' };
      }
      const cleanNote = (params.note || '').trim();
      if (!cleanNote) {
        return { ok: false, error: 'Note / Documentation is required.' };
      }
      const cleanAmt = round2(Number(params.amountUsd) || 0);
      if (cleanAmt <= 0) {
        return { ok: false, error: 'Amount must be greater than $0.00.' };
      }

      const cur = stateRef.current;
      const effectiveDate = params.effectiveDate || getTodayLocalDateKey();
      const bs = computeBalanceSheetReport({
        asAtDate: effectiveDate,
        products: cur.products,
        sales: cur.sales,
        customers: cur.customers,
        customerTransactions: cur.customerTransactions,
        suppliers: cur.suppliers,
        grns: cur.grns,
        supplierTransactions: cur.supplierTransactions,
        stockwalks: cur.stockwalks,
        stockAdjustments: cur.stockAdjustments,
        departments: cur.departments,
        expenses: cur.expenses,
        shopProfile: cur.shopProfile,
        balanceAdjustments: cur.balanceAdjustments,
      });

      const preview = buildAdjustmentPreview(bs, {
        reasonCategory: params.reasonCategory,
        primaryAccount: params.primaryAccount,
        direction: params.direction,
        amountUsd: cleanAmt,
        oppositeAccount: params.oppositeAccount,
      });
      if (!preview.primaryLeg || preview.legs.length === 0) {
        return { ok: false, error: 'Select valid adjustment account and amount.' };
      }

      const isAdminActor = activeUser.role === 'ADMIN';
      let approvedBy: StaffUser | undefined;

      if (isAdminActor) {
        const pinRes = verifyOwnerAdminPin(params.ownerPin || '');
        if (!pinRes.ok || !pinRes.admin) {
          return {
            ok: false,
            error: pinRes.error || 'Owner PIN is required to confirm your adjustment.',
          };
        }
        approvedBy = pinRes.admin;
      } else if (preview.goesNegativeAccounts.length > 0) {
        const pinRes = verifyOwnerAdminPin(params.ownerPin || '');
        if (!pinRes.ok || !pinRes.admin) {
          return {
            ok: false,
            error: `Balance would go negative (${preview.goesNegativeAccounts.map((g) => g.account).join(', ')}). Owner PIN is required.`,
          };
        }
        approvedBy = pinRes.admin;
      }

      const nowIso = new Date().toISOString();
      const adjNo = getNextAdjustmentNumber(cur.balanceAdjustments);
      const isApproved = isAdminActor;

      const record: BalanceAdjustmentRecord = {
        id: makeId('badj'),
        adjustmentNumber: adjNo,
        eventType: 'ADJUSTMENT',
        effectiveDate,
        createdAt: nowIso,
        updatedAt: nowIso,
        account: preview.primaryLeg.account,
        direction: preview.primaryLeg.direction,
        amountUsd: cleanAmt,
        balanceBeforeUsd: preview.primaryLeg.balanceBeforeUsd,
        balanceAfterUsd: preview.primaryLeg.balanceAfterUsd,
        legs: preview.legs,
        reasonCategory: params.reasonCategory,
        note: cleanNote,
        ...(params.referenceNo?.trim() ? { referenceNo: params.referenceNo.trim() } : {}),
        ...(params.receiptPhotoDataUrl ? { receiptPhotoDataUrl: params.receiptPhotoDataUrl } : {}),
        doneById: activeUser.id,
        doneByName: activeUser.displayName,
        doneByRole: activeUser.role,
        approvalStatus: isApproved ? 'APPROVED' : 'PENDING',
        ...(isApproved && approvedBy
          ? {
              approvedById: approvedBy.id,
              approvedByName: approvedBy.displayName,
              approvedByRole: approvedBy.role,
              approvedAt: nowIso,
            }
          : {}),
      };

      setState((prev) => ({
        ...prev,
        balanceAdjustments: [record, ...prev.balanceAdjustments],
        pendingSync: enqueueSync(
          prev,
          'BALANCE_ADJUSTMENT',
          record.id,
          `${record.adjustmentNumber} ${record.reasonCategory} $${cleanAmt.toFixed(2)}`
        ),
      }));

      return { ok: true, record };
    },
    [activeUser, verifyOwnerAdminPin]
  );

  const approveBalanceAdjustment = useCallback(
    (
      adjustmentId: string,
      ownerPin: string
    ): { ok: boolean; record?: BalanceAdjustmentRecord; error?: string } => {
      if (!activeUser || activeUser.role !== 'ADMIN') {
        return { ok: false, error: 'Only Owner/Admin can approve balance adjustments.' };
      }
      const pinRes = verifyOwnerAdminPin(ownerPin);
      if (!pinRes.ok || !pinRes.admin) {
        return { ok: false, error: pinRes.error || 'Invalid Owner PIN.' };
      }

      const cur = stateRef.current;
      const existing = cur.balanceAdjustments.find((r) => r.id === adjustmentId);
      if (!existing) {
        return { ok: false, error: 'Adjustment record not found.' };
      }
      if (existing.approvalStatus !== 'PENDING') {
        return { ok: false, error: 'Only pending adjustments can be approved.' };
      }

      const bs = computeBalanceSheetReport({
        asAtDate: existing.effectiveDate || getTodayLocalDateKey(),
        products: cur.products,
        sales: cur.sales,
        customers: cur.customers,
        customerTransactions: cur.customerTransactions,
        suppliers: cur.suppliers,
        grns: cur.grns,
        supplierTransactions: cur.supplierTransactions,
        stockwalks: cur.stockwalks,
        stockAdjustments: cur.stockAdjustments,
        departments: cur.departments,
        expenses: cur.expenses,
        shopProfile: cur.shopProfile,
        balanceAdjustments: cur.balanceAdjustments,
      });

      const updatedLegs: BalanceAccountLeg[] = (existing.legs || []).map((leg) => {
        const before = getAccountBalanceFromSheet(bs, leg.account);
        const after = round2(
          leg.direction === 'INCREASE' ? before + leg.amountUsd : before - leg.amountUsd
        );
        return {
          ...leg,
          balanceBeforeUsd: before,
          balanceAfterUsd: after,
        };
      });

      const nowIso = new Date().toISOString();
      const updatedRecord: BalanceAdjustmentRecord = {
        ...existing,
        legs: updatedLegs,
        balanceBeforeUsd: updatedLegs[0]?.balanceBeforeUsd ?? existing.balanceBeforeUsd,
        balanceAfterUsd: updatedLegs[0]?.balanceAfterUsd ?? existing.balanceAfterUsd,
        approvalStatus: 'APPROVED',
        approvedById: pinRes.admin.id,
        approvedByName: pinRes.admin.displayName,
        approvedByRole: pinRes.admin.role,
        approvedAt: nowIso,
        updatedAt: nowIso,
      };

      setState((prev) => ({
        ...prev,
        balanceAdjustments: prev.balanceAdjustments.map((r) =>
          r.id === adjustmentId ? updatedRecord : r
        ),
        pendingSync: enqueueSync(
          prev,
          'BALANCE_ADJUSTMENT',
          adjustmentId,
          `Approved ${existing.adjustmentNumber}`
        ),
      }));

      return { ok: true, record: updatedRecord };
    },
    [activeUser, verifyOwnerAdminPin]
  );

  const rejectBalanceAdjustment = useCallback(
    (
      adjustmentId: string,
      ownerPin: string,
      rejectionReason: string
    ): { ok: boolean; error?: string } => {
      if (!activeUser || activeUser.role !== 'ADMIN') {
        return { ok: false, error: 'Only Owner/Admin can reject balance adjustments.' };
      }
      const pinRes = verifyOwnerAdminPin(ownerPin);
      if (!pinRes.ok || !pinRes.admin) {
        return { ok: false, error: pinRes.error || 'Invalid Owner PIN.' };
      }

      const cur = stateRef.current;
      const existing = cur.balanceAdjustments.find((r) => r.id === adjustmentId);
      if (!existing || existing.approvalStatus !== 'PENDING') {
        return { ok: false, error: 'Pending adjustment not found.' };
      }

      const nowIso = new Date().toISOString();
      const cleanReason = (rejectionReason || '').trim() || 'Rejected by Owner';
      setState((prev) => ({
        ...prev,
        balanceAdjustments: prev.balanceAdjustments.map((r) =>
          r.id === adjustmentId
            ? {
                ...r,
                approvalStatus: 'REJECTED',
                rejectedById: pinRes.admin!.id,
                rejectedByName: pinRes.admin!.displayName,
                rejectedAt: nowIso,
                rejectionReason: cleanReason,
                updatedAt: nowIso,
              }
            : r
        ),
        pendingSync: enqueueSync(
          prev,
          'BALANCE_ADJUSTMENT',
          adjustmentId,
          `Rejected ${existing.adjustmentNumber}`
        ),
      }));

      return { ok: true };
    },
    [activeUser, verifyOwnerAdminPin]
  );

  const reverseBalanceAdjustment = useCallback(
    (
      adjustmentId: string,
      ownerPin: string,
      reversalReason: string
    ): { ok: boolean; record?: BalanceAdjustmentRecord; error?: string } => {
      if (!activeUser || activeUser.role !== 'ADMIN') {
        return { ok: false, error: 'Only Owner/Admin can reverse a balance adjustment.' };
      }
      const cleanReason = (reversalReason || '').trim();
      if (!cleanReason) {
        return { ok: false, error: 'Reversal reason is required.' };
      }
      const pinRes = verifyOwnerAdminPin(ownerPin);
      if (!pinRes.ok || !pinRes.admin) {
        return { ok: false, error: pinRes.error || 'Invalid Owner PIN.' };
      }

      const cur = stateRef.current;
      const original = cur.balanceAdjustments.find((r) => r.id === adjustmentId);
      if (!original) {
        return { ok: false, error: 'Original adjustment not found.' };
      }
      if (!isReversibleAdjustment(original)) {
        return {
          ok: false,
          error: 'Only non-reversed approved adjustments can be reversed.',
        };
      }

      const nowIso = new Date().toISOString();
      const todayKey = getTodayLocalDateKey();
      const bs = computeBalanceSheetReport({
        asAtDate: todayKey,
        products: cur.products,
        sales: cur.sales,
        customers: cur.customers,
        customerTransactions: cur.customerTransactions,
        suppliers: cur.suppliers,
        grns: cur.grns,
        supplierTransactions: cur.supplierTransactions,
        stockwalks: cur.stockwalks,
        stockAdjustments: cur.stockAdjustments,
        departments: cur.departments,
        expenses: cur.expenses,
        shopProfile: cur.shopProfile,
        balanceAdjustments: cur.balanceAdjustments,
      });

      const revLegs = buildReversalLegs(bs, original);
      const revAdjNo = getNextAdjustmentNumber(cur.balanceAdjustments);
      const revId = makeId('badj');
      const reversalRecord: BalanceAdjustmentRecord = {
        id: revId,
        adjustmentNumber: revAdjNo,
        eventType: 'REVERSAL',
        effectiveDate: todayKey,
        createdAt: nowIso,
        updatedAt: nowIso,
        account: revLegs[0].account,
        direction: revLegs[0].direction,
        amountUsd: original.amountUsd,
        balanceBeforeUsd: revLegs[0].balanceBeforeUsd,
        balanceAfterUsd: revLegs[0].balanceAfterUsd,
        legs: revLegs,
        reasonCategory: original.reasonCategory,
        note: `Reversal of ${original.adjustmentNumber}: ${cleanReason}`,
        referenceNo: original.adjustmentNumber,
        doneById: activeUser.id,
        doneByName: activeUser.displayName,
        doneByRole: activeUser.role,
        approvalStatus: 'APPROVED',
        approvedById: pinRes.admin.id,
        approvedByName: pinRes.admin.displayName,
        approvedByRole: pinRes.admin.role,
        approvedAt: nowIso,
        reversalOfId: original.id,
        reversalOfAdjNumber: original.adjustmentNumber,
      };

      setState((prev) => {
        let nextSync = enqueueSync(
          prev,
          'BALANCE_ADJUSTMENT',
          reversalRecord.id,
          `${reversalRecord.adjustmentNumber} Reversal of ${original.adjustmentNumber}`
        );
        nextSync = enqueueSync(
          { ...prev, pendingSync: nextSync },
          'BALANCE_ADJUSTMENT',
          original.id,
          `Marked ${original.adjustmentNumber} Reversed`
        );
        return {
          ...prev,
          balanceAdjustments: [
            reversalRecord,
            ...prev.balanceAdjustments.map((r) =>
              r.id === original.id
                ? {
                    ...r,
                    isReversed: true,
                    reversedById: reversalRecord.id,
                    reversedByAdjNumber: reversalRecord.adjustmentNumber,
                    reversedAt: nowIso,
                    reversedReason: cleanReason,
                    updatedAt: nowIso,
                  }
                : r
            ),
          ],
          pendingSync: nextSync,
        };
      });

      return { ok: true, record: reversalRecord };
    },
    [activeUser, verifyOwnerAdminPin]
  );

  const pendingSyncSignature = useMemo(
    () => state.pendingSync.map((i) => `${i.id}:${i.updatedAt}`).join('|'),
    [state.pendingSync]
  );

  const extractPendingDeletions = (pendingSync: PendingSyncItem[]): CloudDeletion[] =>
    pendingSync
      .filter(
        (item) =>
          item.action === 'DELETE' &&
          (item.entityType === 'PRODUCT' ||
            item.entityType === 'USER' ||
            item.entityType === 'SUPPLIER' ||
            item.entityType === 'DEPARTMENT' ||
            item.entityType === 'PROMOTION' ||
            item.entityType === 'QUOTATION' ||
            item.entityType === 'HELD_SALE' ||
            item.entityType === 'EXPENSE_CODE' ||
            item.entityType === 'COMMISSION_SELLER' ||
            item.entityType === 'COMMISSION_DISPATCH')
      )
      .map((item) => ({
        col:
          item.entityType === 'PRODUCT'
            ? 'products'
            : item.entityType === 'USER'
            ? 'staff'
            : item.entityType === 'SUPPLIER'
            ? 'suppliers'
            : item.entityType === 'DEPARTMENT'
            ? 'departments'
            : item.entityType === 'PROMOTION'
            ? 'promotions'
            : item.entityType === 'QUOTATION'
            ? 'quotations'
            : item.entityType === 'EXPENSE_CODE'
            ? 'expenseCodes'
            : item.entityType === 'COMMISSION_SELLER'
            ? 'commissionSellers'
            : item.entityType === 'COMMISSION_DISPATCH'
            ? 'commissionDispatches'
            : 'heldSales',
        id: item.entityId,
      }));

  // Sync & Cloud
  const syncNow = useCallback(async (): Promise<{ ok: boolean; message: string }> => {
    if (!isOnline) {
      return { ok: false, message: 'Device is offline. Changes stay queued safely locally.' };
    }
    if (!cloudUser) {
      return { ok: false, message: 'Sign in with Google Cloud in Settings > Sync to back up online.' };
    }
    if (!state.isShopInitialized) {
      return { ok: false, message: 'Create or join a shop before syncing.' };
    }
    if (syncingRef.current) {
      return { ok: false, message: 'Sync is already in progress.' };
    }
    if (Date.now() < quotaCooldownUntilRef.current) {
      return {
        ok: false,
        message: 'Cloud quota limit reached temporarily. Offline POS continues saving locally.',
      };
    }
    syncingRef.current = true;
    setIsSyncing(true);
    const attemptSig = pendingSyncSignature;
    try {
      const shopId =
        state.shopProfile.shopId || generateShopId(state.shopProfile.shopName || 'Muso');
      const shopCode =
        normalizeShopCode(state.shopProfile.shopCode || '') ||
        generateShopCode(state.shopProfile.shopName || 'Muso');
      const localPayload: RetailCloudPayload = {
        shopProfile: {
          ...state.shopProfile,
          shopId,
          shopCode,
        },
        subscription: state.subscription,
        tills: state.tills,
        staffUsers: state.staffUsers,
        departments: state.departments,
        products: state.products,
        sales: state.sales,
        customers: state.customers,
        customerTransactions: state.customerTransactions,
        suppliers: state.suppliers,
        supplierTransactions: state.supplierTransactions,
        purchaseOrders: state.purchaseOrders,
        grns: state.grns,
        stockwalks: state.stockwalks,
        stockAdjustments: state.stockAdjustments,
        promotions: state.promotions,
        quotations: state.quotations,
        heldSales: state.heldSales,
        shifts: state.shifts,
        expenses: state.expenses,
        expenseCodes: state.expenseCodes,
        productionRecipes: state.productionRecipes,
        productionBatches: state.productionBatches,
        productionVariances: state.productionVariances,
        commissionSellers: state.commissionSellers,
        commissionDispatches: state.commissionDispatches,
        balanceAdjustments: state.balanceAdjustments,
        notifications: state.notifications,
      };

      const deletions = extractPendingDeletions(state.pendingSync);

      const remotePayload = await pullShopFromCloud(shopId, shopCode);
      const { merged: rawMerged, warnings } = remotePayload
        ? mergeWithConflictResolution(localPayload, remotePayload, deletions)
        : { merged: localPayload, warnings: [] };
      const merged = normalizeWorkspaceData(rawMerged);

      merged.shopProfile = {
        ...merged.shopProfile,
        shopId,
        shopCode: normalizeShopCode(merged.shopProfile.shopCode || '') || shopCode,
      };

      suppressRealtimeUntilRef.current = Date.now() + 3500;
      const { resolvedShopCode } = await syncShopToCloud(shopId, cloudUser.uid, merged, deletions);
      merged.shopProfile = {
        ...merged.shopProfile,
        shopCode: resolvedShopCode,
      };

      lastAutoSyncFailedSigRef.current = null;
      const now = new Date().toISOString();
      const warningLogs: SyncLogEntry[] = warnings.map((w) => ({
        id: makeId('log'),
        timestamp: now,
        status: 'WARNING',
        entityType: 'CONFLICT',
        summary: 'Sync Reconciliation Notice',
        detail: w,
      }));

      setState((prev) => ({
        ...prev,
        ...merged,
        pendingSync: [],
        lastSyncedAt: now,
        syncLogs: [
          ...warningLogs,
          {
            id: makeId('log'),
            timestamp: now,
            status: 'SYNCED' as const,
            entityType: 'CLOUD',
            summary: `Synced ${prev.pendingSync.length} queued items (${resolvedShopCode})`,
            detail: `${merged.products.length} products, ${merged.sales.length} sales synchronized.`,
          },
          ...prev.syncLogs,
        ].slice(0, 120),
      }));

      return { ok: true, message: 'Cloud sync completed successfully.' };
    } catch (err) {
      lastAutoSyncFailedSigRef.current = attemptSig;
      if (isFirestoreQuotaError(err)) {
        quotaCooldownUntilRef.current = Date.now() + 5 * 60 * 1000;
      }
      const msg = err instanceof Error ? err.message : 'Sync failed.';
      setState((prev) => ({
        ...prev,
        syncLogs: [
          {
            id: makeId('log'),
            timestamp: new Date().toISOString(),
            status: 'FAILED' as const,
            entityType: 'CLOUD',
            summary: 'Cloud Sync Failed',
            detail: msg,
          },
          ...prev.syncLogs,
        ].slice(0, 120),
      }));
      return { ok: false, message: msg };
    } finally {
      syncingRef.current = false;
      setIsSyncing(false);
    }
  }, [isOnline, cloudUser, state, pendingSyncSignature]);

  // Auto-sync when online + signed in + pending queue exists (without looping endlessly on failure)
  useEffect(() => {
    if (
      !isOnline ||
      !cloudUser ||
      !state.isShopInitialized ||
      state.pendingSync.length === 0 ||
      isSyncing ||
      Date.now() < quotaCooldownUntilRef.current ||
      lastAutoSyncFailedSigRef.current === pendingSyncSignature
    ) {
      return;
    }
    const timer = setTimeout(() => {
      syncNow().catch(() => {});
    }, 1200);
    return () => clearTimeout(timer);
  }, [
    isOnline,
    cloudUser,
    state.isShopInitialized,
    state.pendingSync.length,
    isSyncing,
    pendingSyncSignature,
    syncNow,
  ]);

  // Real-time Firestore listener so changes from another phone in the SAME Shop Code appear automatically
  useEffect(() => {
    const shopId = state.shopProfile.shopId;
    const shopCode = normalizeShopCode(state.shopProfile.shopCode || '');
    if (
      !isOnline ||
      !cloudUser ||
      !state.isShopInitialized ||
      !shopId ||
      !shopCode ||
      !state.lastSyncedAt
    ) {
      return;
    }
    const unsub = subscribeToShopRealtime(
      shopId,
      shopCode,
      async () => {
        if (
          Date.now() < suppressRealtimeUntilRef.current ||
          Date.now() < quotaCooldownUntilRef.current ||
          syncingRef.current
        ) {
          return;
        }
        syncingRef.current = true;
        setIsSyncing(true);
        try {
          const cur = stateRef.current;
          const activeCode = normalizeShopCode(cur.shopProfile.shopCode || '');
          if (!activeCode || cur.shopProfile.shopId !== shopId) return;
          const remote = await pullShopFromCloud(shopId, activeCode);
          if (!remote) return;
          if (normalizeShopCode(remote.shopProfile.shopCode || '') !== activeCode) return;
          const localPayload: RetailCloudPayload = {
            shopProfile: cur.shopProfile,
            subscription: cur.subscription,
            tills: cur.tills,
            staffUsers: cur.staffUsers,
            departments: cur.departments,
            products: cur.products,
            sales: cur.sales,
            customers: cur.customers,
            customerTransactions: cur.customerTransactions,
            suppliers: cur.suppliers,
            supplierTransactions: cur.supplierTransactions,
            purchaseOrders: cur.purchaseOrders,
            grns: cur.grns,
            stockwalks: cur.stockwalks,
            stockAdjustments: cur.stockAdjustments,
            promotions: cur.promotions,
            quotations: cur.quotations,
            heldSales: cur.heldSales,
            shifts: cur.shifts,
            expenses: cur.expenses,
            expenseCodes: cur.expenseCodes,
            productionRecipes: cur.productionRecipes,
            productionBatches: cur.productionBatches,
            productionVariances: cur.productionVariances,
            commissionSellers: cur.commissionSellers,
            commissionDispatches: cur.commissionDispatches,
            balanceAdjustments: cur.balanceAdjustments,
            notifications: cur.notifications,
          };
          const localDeletions = extractPendingDeletions(cur.pendingSync);
          const { merged: rawMerged } = mergeWithConflictResolution(
            localPayload,
            remote,
            localDeletions
          );
          const merged = normalizeWorkspaceData(rawMerged);
          const nowIso = new Date().toISOString();
          setState((prev) => {
            if (normalizeShopCode(prev.shopProfile.shopCode || '') !== activeCode) {
              return prev;
            }
            return {
              ...prev,
              ...merged,
              lastSyncedAt: nowIso,
            };
          });
        } catch (err) {
          if (isFirestoreQuotaError(err)) {
            quotaCooldownUntilRef.current = Date.now() + 5 * 60 * 1000;
          }
        } finally {
          syncingRef.current = false;
          setIsSyncing(false);
        }
      },
      (err) => {
        if (isFirestoreQuotaError(err)) {
          quotaCooldownUntilRef.current = Date.now() + 5 * 60 * 1000;
        }
      }
    );
    return () => unsub();
  }, [
    isOnline,
    cloudUser,
    state.isShopInitialized,
    state.shopProfile.shopId,
    state.shopProfile.shopCode,
    state.lastSyncedAt,
  ]);

  const signInWithGoogleCloud = useCallback(async () => {
    const provider = createGoogleAccountPickerProvider();
    await signInWithPopup(auth, provider);
  }, []);

  const signOutCloud = useCallback(async () => {
    const previousEmail = auth.currentUser?.email || cloudUser?.email || '';
    try {
      await fbSignOut(auth);
    } catch {
      // Continue clearing local cloud session even if offline
    }
    try {
      await supabase.auth.signOut({ scope: 'local' });
    } catch {
      // Ignore if Supabase Auth is not active
    }
    clearStoredCloudAuthSession();
    setCloudUser(null);

    // Clear saved shopId only if no local shop is initialized so local shop data stays intact
    if (!stateRef.current.isShopInitialized && stateRef.current.shopProfile.shopId) {
      setState((prev) => ({
        ...prev,
        shopProfile: {
          ...prev.shopProfile,
          shopId: '',
        },
      }));
    }

    // Return user to Login screen -> Cloud tab showing "Not connected"
    setActiveUserId('');
    setLoginMode(null);
    saveStoredSession(null);
    setAuthNotice({
      ok: true,
      text: previousEmail
        ? `Signed out of ${previousEmail}. Your local shop data was not deleted.`
        : 'Signed out of cloud account. Your local shop data was not deleted.',
    });
    setCloudTabRedirectRequested(true);
  }, [cloudUser?.email]);

  const pullCloudWorkspace = useCallback(
    async (
      requestedShopCode?: string
    ): Promise<{
      ok: boolean;
      message: string;
      needsShopCode?: boolean;
      availableShops?: CloudShopSummary[];
    }> => {
      const user = auth.currentUser;
      if (!user) return { ok: false, message: 'Sign in with Google first.' };
      if (Date.now() < quotaCooldownUntilRef.current) {
        return {
          ok: false,
          message: 'Cloud quota limit reached temporarily. Offline POS continues working locally.',
        };
      }
      setIsSyncing(true);
      try {
        const cur = stateRef.current;
        const cleanRequested = normalizeShopCode(requestedShopCode || '');
        const localCode = normalizeShopCode(cur.shopProfile.shopCode || '');

        let targetShopId: string | null = null;
        let expectedCode = '';

        if (cur.isShopInitialized && localCode) {
          if (cleanRequested && cleanRequested !== localCode) {
            return {
              ok: false,
              message: `This device belongs to Shop Code ${localCode}. Wipe local shop data first to restore ${cleanRequested}.`,
            };
          }
          expectedCode = localCode;
          targetShopId =
            cur.shopProfile.shopId || (await findUserCloudShopId(user.uid, expectedCode));
        } else if (cleanRequested) {
          expectedCode = cleanRequested;
          targetShopId = await findUserCloudShopId(user.uid, cleanRequested);
          if (!targetShopId) {
            return {
              ok: false,
              message: `No cloud backup found for Shop Code "${cleanRequested}".`,
            };
          }
        } else {
          const ownedShops = await findUserCloudShops(user.uid);
          if (ownedShops.length === 0) {
            return { ok: false, message: 'No cloud backup found for this Google account.' };
          }
          if (ownedShops.length > 1) {
            return {
              ok: false,
              needsShopCode: true,
              availableShops: ownedShops,
              message: 'Multiple shops found on this Google account. Select or enter your Shop Code.',
            };
          }
          targetShopId = ownedShops[0].shopId;
          expectedCode = ownedShops[0].shopCode;
        }

        if (!targetShopId || !expectedCode) {
          return { ok: false, message: 'No matching shop backup found in Google Cloud.' };
        }

        const rawRemote = await pullShopFromCloud(targetShopId, expectedCode);
        if (!rawRemote) {
          return {
            ok: false,
            message: `No cloud backup found matching Shop Code ${expectedCode}.`,
          };
        }
        const remote = normalizeWorkspaceData(rawRemote);
        lastAutoSyncFailedSigRef.current = null;
        setState((prev) => ({
          ...prev,
          ...remote,
          promotions: Array.isArray(remote.promotions) ? remote.promotions : [],
          quotations: Array.isArray(remote.quotations) ? remote.quotations : [],
          heldSales: Array.isArray(remote.heldSales) ? remote.heldSales : [],
          expenseCodes:
            Array.isArray(remote.expenseCodes) && remote.expenseCodes.length > 0
              ? remote.expenseCodes
              : buildInitialExpenseCodes(),
          departments:
            Array.isArray(remote.departments) && remote.departments.length > 0
              ? remote.departments
              : buildInitialDepartments(remote.products || []),
          commissionSellers: Array.isArray(remote.commissionSellers)
            ? remote.commissionSellers
            : [],
          commissionDispatches: Array.isArray(remote.commissionDispatches)
            ? remote.commissionDispatches
            : [],
          balanceAdjustments: Array.isArray(remote.balanceAdjustments)
            ? remote.balanceAdjustments
            : [],
          notifications: Array.isArray(remote.notifications) ? remote.notifications : [],
          isShopInitialized: true,
          pendingSync: [],
          lastSyncedAt: new Date().toISOString(),
          syncLogs: [
            {
              id: makeId('log'),
              timestamp: new Date().toISOString(),
              status: 'SYNCED' as const,
              entityType: 'RESTORE',
              summary: `Restored from Google Cloud (${expectedCode})`,
              detail: `Loaded ${remote.products.length} products and ${remote.sales.length} sales.`,
            },
            ...prev.syncLogs,
          ].slice(0, 120),
        }));
        return {
          ok: true,
          message: `Shop ${expectedCode} restored from Google Cloud. Please login with PIN.`,
        };
      } catch (err) {
        if (isFirestoreQuotaError(err)) {
          quotaCooldownUntilRef.current = Date.now() + 5 * 60 * 1000;
          return {
            ok: false,
            message: 'Cloud quota limit reached temporarily. Offline POS continues working locally.',
          };
        }
        return { ok: false, message: err instanceof Error ? err.message : 'Cloud restore failed.' };
      } finally {
        setIsSyncing(false);
      }
    },
    []
  );

  const buildSnapshotString = useCallback((): string => {
    return JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        app: 'Muso Pos',
        version: '1.0.0',
        data: {
          shopProfile: state.shopProfile,
          subscription: state.subscription,
          tills: state.tills,
          staffUsers: state.staffUsers,
          departments: state.departments,
          products: state.products,
          sales: state.sales,
          customers: state.customers,
          customerTransactions: state.customerTransactions,
          suppliers: state.suppliers,
          supplierTransactions: state.supplierTransactions,
          purchaseOrders: state.purchaseOrders,
          grns: state.grns,
          stockwalks: state.stockwalks,
          stockAdjustments: state.stockAdjustments,
          promotions: state.promotions,
          quotations: state.quotations,
          heldSales: state.heldSales,
          shifts: state.shifts,
          expenses: state.expenses,
          expenseCodes: state.expenseCodes,
          productionRecipes: state.productionRecipes,
          productionBatches: state.productionBatches,
          productionVariances: state.productionVariances,
          commissionSellers: state.commissionSellers,
          commissionDispatches: state.commissionDispatches,
          notifications: state.notifications,
        },
      },
      null,
      2
    );
  }, [state]);

  const createBackupNow = useCallback(() => {
    const snapshot = buildSnapshotString();
    try {
      localStorage.setItem(AUTO_BACKUP_KEY, snapshot);
      setHasDailyAutoBackup(true);
      setState((prev) => ({
        ...prev,
        shopProfile: {
          ...prev.shopProfile,
          lastAutoBackupAt: new Date().toISOString(),
        },
        syncLogs: [
          {
            id: makeId('log'),
            timestamp: new Date().toISOString(),
            status: 'SYNCED' as const,
            entityType: 'BACKUP',
            summary: 'Manual Device Backup Created',
            detail: `${prev.products.length} products, ${prev.sales.length} sales, Shop Logo included.`,
          },
          ...prev.syncLogs,
        ].slice(0, 120),
      }));
    } catch {
      // ignore
    }
  }, [buildSnapshotString]);

  const exportBackupJson = useCallback(
    (useAutoBackup = false) => {
      let json = '';
      if (useAutoBackup) {
        json = localStorage.getItem(AUTO_BACKUP_KEY) || buildSnapshotString();
      } else {
        json = buildSnapshotString();
      }
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const safeName =
        (state.shopProfile.shopName || 'MusoPos').replace(/[^a-zA-Z0-9_\-]/g, '_') || 'MusoPos';
      a.href = url;
      a.download = `${safeName}_backup_${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
    [buildSnapshotString, state.shopProfile.shopName]
  );

  const restoreFromBackupJson = useCallback(
    (jsonText: string): { ok: boolean; message: string } => {
      try {
        const parsed = JSON.parse(jsonText);
        const payload = parsed?.data || parsed;
        if (!payload?.shopProfile || !Array.isArray(payload?.staffUsers)) {
          return { ok: false, message: 'Invalid Muso Pos backup file.' };
        }
        const empty = createEmptyWorkspace();
        const restoredProfile: ShopProfile = { ...empty.shopProfile, ...payload.shopProfile };
        if (!restoredProfile.shopId) {
          restoredProfile.shopId = generateShopId(restoredProfile.shopName || 'Muso');
        }
        if (!restoredProfile.shopCode) {
          restoredProfile.shopCode = generateShopCode(restoredProfile.shopName || 'Muso');
        }
        restoredProfile.visibleReports = Array.isArray(payload.shopProfile.visibleReports)
          ? sanitizeVisibleReportIds(payload.shopProfile.visibleReports)
          : loadVisibleReportsFromStorage(restoredProfile.shopId) ?? [];
        const nextRestored = normalizeWorkspaceData<WorkspacePersistedState>({
          ...empty,
          isShopInitialized: true,
          shopProfile: restoredProfile,
          subscription: { ...empty.subscription, ...(payload.subscription || {}) },
          tills:
            Array.isArray(payload.tills) && payload.tills.length > 0
              ? payload.tills
              : empty.tills,
          staffUsers: payload.staffUsers || [],
          departments: Array.isArray(payload.departments)
            ? payload.departments
            : buildInitialDepartments(payload.products || []),
          products: payload.products || [],
          sales: payload.sales || [],
          customers: payload.customers || [],
          customerTransactions: payload.customerTransactions || [],
          suppliers: payload.suppliers || [],
          supplierTransactions: payload.supplierTransactions || [],
          purchaseOrders: payload.purchaseOrders || [],
          grns: payload.grns || [],
          stockwalks: payload.stockwalks || [],
          stockAdjustments: payload.stockAdjustments || [],
          promotions: payload.promotions || [],
          quotations: payload.quotations || [],
          heldSales: payload.heldSales || [],
          shifts: payload.shifts || [],
          expenses: payload.expenses || [],
          expenseCodes:
            Array.isArray(payload.expenseCodes) && payload.expenseCodes.length > 0
              ? payload.expenseCodes
              : empty.expenseCodes,
          productionRecipes: Array.isArray(payload.productionRecipes)
            ? payload.productionRecipes
            : [],
          productionBatches: Array.isArray(payload.productionBatches)
            ? payload.productionBatches
            : [],
          productionVariances: Array.isArray(payload.productionVariances)
            ? payload.productionVariances
            : [],
          commissionSellers: Array.isArray(payload.commissionSellers)
            ? payload.commissionSellers
            : [],
          commissionDispatches: Array.isArray(payload.commissionDispatches)
            ? payload.commissionDispatches
            : [],
          balanceAdjustments: Array.isArray(payload.balanceAdjustments)
            ? payload.balanceAdjustments
            : [],
          notifications: Array.isArray(payload.notifications)
            ? payload.notifications
            : [],
          pendingSync: [],
          syncLogs: [
            {
              id: makeId('log'),
              timestamp: new Date().toISOString(),
              status: 'SYNCED',
              entityType: 'RESTORE',
              summary: 'Restored Backup File',
              detail: `Restored ${(payload.products || []).length} products & ${(payload.sales || []).length} sales.`,
            },
          ],
          lastSyncedAt: '',
        });
        setState(nextRestored);
        setActiveUserId('');
        return { ok: true, message: 'Backup restored! Please log in with your PIN.' };
      } catch {
        return { ok: false, message: 'Could not read backup JSON file.' };
      }
    },
    []
  );

  const verifyActionPin = useCallback(
    (pin: string): boolean => {
      const cleanPin = pin.trim();
      if (!cleanPin) return false;
      if (activeUser && activeUser.pin === cleanPin) return true;
      return state.staffUsers.some(
        (u) => u.role === 'ADMIN' && u.status === 'ACTIVE' && u.pin === cleanPin
      );
    },
    [activeUser, state.staffUsers]
  );

  const wipeShopData = useCallback(() => {
    if (!isOwnerAdminRole(activeUser?.role)) return;
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(AUTO_BACKUP_KEY);
    lastAutoSyncFailedSigRef.current = null;
    setHasDailyAutoBackup(false);
    setState(createEmptyWorkspace());
    setActiveUserId('');
    setLoginMode(null);
    saveStoredSession(null);
  }, [activeUser?.role]);

  const clearAllShopData = useCallback(
    async (pin: string): Promise<{ ok: boolean; error?: string }> => {
      if (!isOwnerAdminRole(activeUser?.role)) {
        return { ok: false, error: 'Only the Shop Owner (Admin) can clear shop data.' };
      }
      if (!verifyActionPin(pin)) {
        return { ok: false, error: 'Incorrect PIN. Please try again.' };
      }
      const nowIso = new Date().toISOString();
      const targetShopId = state.shopProfile.shopId;
      const resetStaff = state.staffUsers.map((u) => ({
        ...u,
        nextReceiptSeq: 1,
        updatedAt: nowIso,
      }));

      try {
        localStorage.removeItem(AUTO_BACKUP_KEY);
      } catch {
        // ignore
      }
      setHasDailyAutoBackup(false);

      suppressRealtimeUntilRef.current = Date.now() + 4000;
      setState((prev) => ({
        ...prev,
        staffUsers: resetStaff,
        products: [],
        sales: [],
        customers: [],
        customerTransactions: [],
        suppliers: [],
        supplierTransactions: [],
        purchaseOrders: [],
        grns: [],
        stockwalks: [],
        stockAdjustments: [],
        promotions: [],
        quotations: [],
        heldSales: [],
        shifts: [],
        expenses: [],
        productionBatches: [],
        productionVariances: [],
        commissionSellers: [],
        commissionDispatches: [],
        notifications: [],
        pendingSync: [],
        syncLogs: [
          {
            id: makeId('log'),
            timestamp: nowIso,
            status: 'SYNCED' as const,
            entityType: 'SHOP',
            summary: 'Cleared All Shop Data',
            detail: 'Deleted all sales, stock, customers, suppliers, and shifts; account kept.',
          },
          ...prev.syncLogs,
        ].slice(0, 120),
      }));

      if (cloudUser && isOnline && targetShopId) {
        try {
          await clearShopOperationalDataInCloud(
            targetShopId,
            state.shopProfile.shopCode,
            resetStaff
          );
        } catch {
          // Local clear already succeeded; cloud error logged via handleFirestoreError
        }
      }

      setStatusToast('Data Cleared');
      return { ok: true };
    },
    [
      activeUser?.role,
      verifyActionPin,
      state.shopProfile.shopId,
      state.shopProfile.shopCode,
      state.staffUsers,
      cloudUser,
      isOnline,
    ]
  );

  const deactivateAccount = useCallback(
    (pin: string): { ok: boolean; error?: string } => {
      if (!isOwnerAdminRole(activeUser?.role)) {
        return { ok: false, error: 'Only the Shop Owner (Admin) can deactivate the shop.' };
      }
      if (!verifyActionPin(pin)) {
        return { ok: false, error: 'Incorrect PIN. Please try again.' };
      }
      const nowIso = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        isAccountDeactivated: true,
        syncLogs: [
          {
            id: makeId('log'),
            timestamp: nowIso,
            status: 'WARNING' as const,
            entityType: 'SHOP',
            summary: 'Account Deactivated',
            detail: 'Shop temporarily closed; data saved safely on device.',
          },
          ...prev.syncLogs,
        ].slice(0, 120),
      }));
      setStatusToast(null);
      setAuthNotice({ ok: false, text: 'Account Deactivated. Login to reactivate.' });
      setActiveUserId('');
      setLoginMode(null);
      saveStoredSession(null);
      return { ok: true };
    },
    [activeUser?.role, verifyActionPin]
  );

  const deleteAccountPermanently = useCallback(
    async (pin: string, confirmText: string): Promise<{ ok: boolean; error?: string }> => {
      if (!isOwnerAdminRole(activeUser?.role)) {
        return { ok: false, error: 'Only the Shop Owner (Admin) can delete the shop.' };
      }
      if (confirmText.trim() !== 'DELETE') {
        return { ok: false, error: 'Type DELETE in capital letters to confirm.' };
      }
      if (!verifyActionPin(pin)) {
        return { ok: false, error: 'Incorrect PIN. Please try again.' };
      }

      const targetShopId = state.shopProfile.shopId;
      const targetShopCode = state.shopProfile.shopCode;

      if (cloudUser && isOnline && targetShopId) {
        try {
          await deleteShopCompletelyFromCloud(targetShopId, targetShopCode);
        } catch {
          // Proceed with complete local deletion cleanly
        }
      }

      try {
        localStorage.removeItem(STORAGE_KEY);
        localStorage.removeItem(AUTO_BACKUP_KEY);
      } catch {
        // ignore
      }
      setHasDailyAutoBackup(false);
      setState(createEmptyWorkspace());
      setStatusToast(null);
      setAuthNotice({ ok: false, text: 'Account Deleted' });
      setActiveUserId('');
      setLoginMode(null);
      saveStoredSession(null);
      return { ok: true };
    },
    [
      activeUser?.role,
      verifyActionPin,
      state.shopProfile.shopId,
      state.shopProfile.shopCode,
      cloudUser,
      isOnline,
    ]
  );

  const value: RetailContextValue = {
    isShopInitialized: state.isShopInitialized,
    isAccountDeactivated: state.isAccountDeactivated,
    authNotice,
    clearAuthNotice,
    statusToast,
    clearStatusToast,
    shopProfile: state.shopProfile,
    subscription: state.subscription,
    tills: state.tills,
    isTrialExpired,
    isPaywallOpen,
    staffUsers: state.staffUsers,
    activeUser,
    loginMode,
    deviceTill,
    activePermissions,
    departments: state.departments,
    products: state.products,
    sales: state.sales,
    customers: state.customers,
    customerTransactions: state.customerTransactions,
    suppliers: state.suppliers,
    supplierTransactions: state.supplierTransactions,
    purchaseOrders: state.purchaseOrders,
    grns: state.grns,
    stockwalks: state.stockwalks,
    stockAdjustments: state.stockAdjustments,
    promotions: state.promotions,
    quotations: state.quotations,
    heldSales: state.heldSales,
    shifts: state.shifts,
    activeShift,
    expenses: state.expenses,
    expenseCodes: state.expenseCodes,
    productionRecipes: state.productionRecipes,
    productionBatches: state.productionBatches,
    productionVariances: state.productionVariances,
    commissionSellers: state.commissionSellers,
    commissionDispatches: state.commissionDispatches,
    balanceAdjustments: state.balanceAdjustments,
    notifications: state.notifications,
    pendingSync: state.pendingSync,
    syncLogs: state.syncLogs,
    isOnline,
    isSyncing,
    lastSyncedAt: state.lastSyncedAt,
    cloudUser,
    cloudTabRedirectRequested,
    clearCloudTabRedirect,
    hasDailyAutoBackup,
    isInMiddleOfSale,
    shouldShowAutoRatePopup,
    isRateModalOpen,
    isFeedbackModalOpen,
    createNewShop,
    joinExistingShop,
    loginWithPhoneAndPin,
    loginWithPinOnly,
    switchLoginMode,
    saveDeviceTillName,
    logoutUser,
    verifyShopForPinReset,
    verifySecurityAnswerForPinReset,
    resetPinWithRecovery,
    changeAccountPin,
    updateShopProfile,
    upgradePlanDemo,
    activateSpecialCode,
    restorePurchase,
    unlockForTesting,
    openPaywall,
    closePaywall,
    addTill,
    removeTill,
    checkProductLimit,
    checkUserLimit,
    setIsInMiddleOfSale,
    openRateModal,
    closeRateModal,
    openFeedbackModal,
    closeFeedbackModal,
    markRatedNow,
    snoozeRateLater,
    dismissRateForever,
    addStaffUser,
    updateStaffUser,
    deleteStaffUser,
    addProduct,
    updateProduct,
    bulkRenameProducts,
    deleteProduct,
    importProductsBatch,
    linkProductToSupplier,
    unlinkProductFromSupplier,
    setProductSupplierLinks,
    recordSale,
    updateSaleNote,
    verifyApproverPin,
    holdSaleForDiscountApproval,
    approveHeldSaleWithPin,
    rejectHeldSale,
    createPromotion,
    approvePromotion,
    rejectPromotion,
    deletePromotion,
    createQuotation,
    updateQuotationStatus,
    convertQuotationToSale,
    addCustomer,
    updateCustomer,
    recordCustomerPayment,
    addSupplier,
    updateSupplier,
    deleteSupplier,
    recordSupplierPayment,
    addDepartment,
    updateDepartment,
    deleteDepartment,
    addSubDepartment,
    updateSubDepartment,
    deleteSubDepartment,
    createPurchaseOrder,
    updatePurchaseOrderStatus,
    createGrn,
    saveStockwalkReport,
    addStockAdjustment,
    verifyAdminPin,
    createProductionRecipe,
    updateProductionRecipe,
    deleteProductionRecipe,
    produceRecipeBatch,
    applyBatchPriceCostEdit,
    addManualVariance,
    deleteProductionVariance,
    openShift,
    closeShift,
    addExpenseCode,
    updateExpenseCode,
    deleteExpenseCode,
    addExpense,
    approveExpense,
    rejectExpense,
    voidExpense,
    markExpensePaid,
    markNotificationRead,
    markAllNotificationsRead,
    addCommissionSeller,
    updateCommissionSeller,
    deleteCommissionSeller,
    createCommissionDispatch,
    verifyOwnerAdminPin,
    saveCommissionReturnBalance,
    recordCommissionSellerSettlement,
    lockOpeningBalances,
    unlockOpeningBalances,
    createBalanceAdjustment,
    approveBalanceAdjustment,
    rejectBalanceAdjustment,
    reverseBalanceAdjustment,
    syncNow,
    signInWithGoogleCloud,
    signOutCloud,
    pullCloudWorkspace,
    exportBackupJson,
    createBackupNow,
    restoreFromBackupJson,
    wipeShopData,
    clearAllShopData,
    deactivateAccount,
    deleteAccountPermanently,
  };

  return <RetailContext.Provider value={value}>{children}</RetailContext.Provider>;
};

export function useRetail(): RetailContextValue {
  const ctx = useContext(RetailContext);
  if (!ctx) throw new Error('useRetail must be used within RetailProvider');
  return ctx;
}
