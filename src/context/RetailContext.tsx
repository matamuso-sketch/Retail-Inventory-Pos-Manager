import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  BillingCycle,
  CurrencyCode,
  Customer,
  CustomerTransaction,
  ExpenseRecord,
  GrnLine,
  GrnRecord,
  PaymentMethod,
  PendingSyncItem,
  PlanTier,
  Product,
  PurchaseOrder,
  PurchaseOrderLine,
  ROLE_DEFINITIONS,
  RolePermissions,
  Sale,
  SaleLineItem,
  SaleTender,
  ShiftSession,
  ShopProfile,
  StaffUser,
  StockwalkLine,
  StockwalkReport,
  SubscriptionState,
  Supplier,
  SupplierTransaction,
  SyncLogEntry,
  TillRegister,
  UserRole,
} from '../types/retail';
import { computeUnitCost, round2 } from '../utils/packUtils';
import {
  formatReceiptNumber,
  getUserInitials,
  resolveUniqueReceiptNumber,
} from '../utils/receiptNumbering';
import {
  auth,
  clearShopOperationalDataInCloud,
  CloudDeletion,
  deleteShopCompletelyFromCloud,
  fbSignOut,
  findUserCloudShopId,
  generateShopCode,
  generateShopId,
  googleProvider,
  joinShopByCodeAndPin,
  mergeWithConflictResolution,
  onAuthStateChanged,
  pullShopFromCloud,
  RetailCloudPayload,
  signInWithPopup,
  subscribeToShopRealtime,
  syncShopToCloud,
  testConnection,
  User,
} from '../lib/firebase';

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
  products: Product[];
  sales: Sale[];
  customers: Customer[];
  customerTransactions: CustomerTransaction[];
  suppliers: Supplier[];
  supplierTransactions: SupplierTransaction[];
  purchaseOrders: PurchaseOrder[];
  grns: GrnRecord[];
  stockwalks: StockwalkReport[];
  shifts: ShiftSession[];
  expenses: ExpenseRecord[];
  pendingSync: PendingSyncItem[];
  syncLogs: SyncLogEntry[];
  lastSyncedAt: string;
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
    products: [],
    sales: [],
    customers: [],
    customerTransactions: [],
    suppliers: [],
    supplierTransactions: [],
    purchaseOrders: [],
    grns: [],
    stockwalks: [],
    shifts: [],
    expenses: [],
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
    return {
      ...empty,
      ...parsed,
      shopProfile: mergedProfile,
      subscription: { ...empty.subscription, ...(parsed.subscription || {}) },
      tills: Array.isArray(parsed.tills) && parsed.tills.length > 0 ? parsed.tills : empty.tills,
      staffUsers: Array.isArray(parsed.staffUsers) ? parsed.staffUsers : [],
      products: Array.isArray(parsed.products) ? parsed.products : [],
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
      shifts: Array.isArray(parsed.shifts) ? parsed.shifts : [],
      expenses: Array.isArray(parsed.expenses) ? parsed.expenses : [],
      pendingSync: Array.isArray(parsed.pendingSync) ? parsed.pendingSync : [],
      syncLogs: Array.isArray(parsed.syncLogs) ? parsed.syncLogs : [],
    };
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
  packSize: number;
  packCost: number;
  sellingPrice: number;
  stockUnits: number;
  reorderLevel?: number;
  supplierId?: string;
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
  activePermissions: RolePermissions;
  products: Product[];
  sales: Sale[];
  customers: Customer[];
  customerTransactions: CustomerTransaction[];
  suppliers: Supplier[];
  supplierTransactions: SupplierTransaction[];
  purchaseOrders: PurchaseOrder[];
  grns: GrnRecord[];
  stockwalks: StockwalkReport[];
  shifts: ShiftSession[];
  activeShift: ShiftSession | null;
  expenses: ExpenseRecord[];
  pendingSync: PendingSyncItem[];
  syncLogs: SyncLogEntry[];
  isOnline: boolean;
  isSyncing: boolean;
  lastSyncedAt: string;
  cloudUser: User | null;
  hasDailyAutoBackup: boolean;
  isInMiddleOfSale: boolean;
  shouldShowAutoRatePopup: boolean;
  isRateModalOpen: boolean;
  isFeedbackModalOpen: boolean;

  // Auth & Shop creation
  createNewShop: (params: {
    shopName: string;
    adminName: string;
    phone: string;
    pin: string;
    securityAnswer: string;
  }) => void;
  joinExistingShop: (shopCode: string, adminPin: string) => Promise<{ ok: boolean; error?: string }>;
  loginWithPhoneAndPin: (phoneOrUsername: string, pin: string) => { ok: boolean; error?: string };
  loginWithPinOnly: (userId: string, pin: string) => { ok: boolean; error?: string };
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
  }) => { ok: boolean; error?: string; upgradeMessage?: string };
  updateStaffUser: (userId: string, patch: Partial<StaffUser>) => void;
  deleteStaffUser: (userId: string) => void;

  // Products
  addProduct: (input: NewProductInput) => Product;
  updateProduct: (id: string, patch: Partial<Product>) => void;
  deleteProduct: (id: string) => void;
  importProductsBatch: (rows: NewProductInput[]) => number;

  // Sales / POS
  recordSale: (params: {
    items: SaleLineItem[];
    discountUsd: number;
    tenders: SaleTender[];
    customerId?: string;
    creditChargedUsd?: number;
    depositUsedUsd?: number;
  }) => Sale;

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
  recordSupplierPayment: (params: {
    supplierId: string;
    amountUsd: number;
    method: string;
    reference?: string;
    note?: string;
    type?: 'DEBT_PAYMENT' | 'ADJUSTMENT';
  }) => void;

  // Purchase Orders & GRV
  createPurchaseOrder: (params: {
    supplierId: string;
    supplierName: string;
    items: PurchaseOrderLine[];
    notes?: string;
  }) => PurchaseOrder;
  updatePurchaseOrderStatus: (poId: string, status: PurchaseOrder['status']) => void;
  createGrn: (params: {
    poId?: string;
    supplierId?: string;
    supplierName: string;
    paymentType: 'CASH' | 'CREDIT' | 'PARTIAL';
    paymentReference?: string;
    paidUsd: number;
    items: GrnLine[];
  }) => GrnRecord;

  // Stockwalk
  saveStockwalkReport: (params: {
    title: string;
    lines: StockwalkLine[];
    applyToInventory: boolean;
  }) => StockwalkReport;

  // Shifts & Expenses
  openShift: (openingFloatUsd: number) => ShiftSession;
  closeShift: (shiftId: string, closingCountedUsd: number) => void;
  addExpense: (params: {
    title: string;
    category: string;
    amountUsd: number;
    paymentMethod: PaymentMethod;
    note?: string;
  }) => ExpenseRecord;

  // Offline Sync & Backups
  syncNow: () => Promise<{ ok: boolean; message: string }>;
  signInWithGoogleCloud: () => Promise<void>;
  signOutCloud: () => Promise<void>;
  pullCloudWorkspace: () => Promise<{ ok: boolean; message: string }>;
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
  // CRITICAL: Always start with empty activeUserId on cold load — NEVER auto-login!
  const [activeUserId, setActiveUserId] = useState<string>('');
  const [authNotice, setAuthNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [statusToast, setStatusToast] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [isSyncing, setIsSyncing] = useState(false);
  const [cloudUser, setCloudUser] = useState<User | null>(null);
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
        products: state.products,
        sales: state.sales,
        customers: state.customers,
        customerTransactions: state.customerTransactions,
        suppliers: state.suppliers,
        supplierTransactions: state.supplierTransactions,
        purchaseOrders: state.purchaseOrders,
        grns: state.grns,
        stockwalks: state.stockwalks,
        shifts: state.shifts,
        expenses: state.expenses,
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
    return ROLE_DEFINITIONS[activeUser.role] || ROLE_DEFINITIONS.CASHIER;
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
      adminName,
      phone,
      pin,
      securityAnswer,
    }: {
      shopName: string;
      adminName: string;
      phone: string;
      pin: string;
      securityAnswer: string;
    }) => {
      const now = new Date();
      const trialEnds = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();
      const adminId = makeId('usr');
      const cleanShopName = shopName.trim();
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
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
      };
      const empty = createEmptyWorkspace();
      const nextState: WorkspacePersistedState = {
        ...empty,
        isShopInitialized: true,
        shopProfile: {
          ...empty.shopProfile,
          shopId,
          shopCode,
          shopName: cleanShopName,
          adminName: cleanAdminName,
          phone: cleanPhone,
          securityQuestion: 'What is your favourite food?',
          securityAnswer: cleanAnswer,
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
        staffUsers: [adminUser],
        pendingSync: [
          {
            id: makeId('sync'),
            entityType: 'SHOP',
            entityId: 'root',
            action: 'UPSERT',
            summary: `Created shop ${cleanShopName} (${shopCode})`,
            updatedAt: now.toISOString(),
          },
        ],
        syncLogs: [
          {
            id: makeId('log'),
            timestamp: now.toISOString(),
            status: 'SYNCED',
            entityType: 'SHOP',
            summary: `Shop Created · Code ${shopCode}`,
            detail: `${cleanShopName} initialized (30-Day Free Trial).`,
          },
        ],
      };
      setState(nextState);
      setActiveUserId(adminId);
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
        setState({
          ...empty,
          ...res.payload,
          isShopInitialized: true,
          pendingSync: [],
          lastSyncedAt: nowIso,
          syncLogs: [
            {
              id: makeId('log'),
              timestamp: nowIso,
              status: 'SYNCED',
              entityType: 'CLOUD',
              summary: `Joined Shop ${res.payload.shopProfile.shopCode}`,
              detail: `Synced ${res.payload.products.length} products, ${res.payload.staffUsers.length} users.`,
            },
          ],
        });
        setActiveUserId('');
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
    (phoneOrUsername: string, pin: string): { ok: boolean; error?: string } => {
      if (!state.isShopInitialized || state.staffUsers.length === 0) {
        return { ok: false, error: 'No shop found on this device. Create a New Shop or Restore.' };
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
        return { ok: false, error: 'Invalid phone/username or PIN.' };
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
      return { ok: true };
    },
    [state.isShopInitialized, state.staffUsers, state.isAccountDeactivated]
  );

  const loginWithPinOnly = useCallback(
    (userId: string, pin: string): { ok: boolean; error?: string } => {
      const matched = state.staffUsers.find(
        (u) => u.id === userId && u.status === 'ACTIVE' && u.pin === pin.trim()
      );
      if (!matched) {
        return { ok: false, error: 'Incorrect PIN.' };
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
      return { ok: true };
    },
    [state.staffUsers, state.isAccountDeactivated]
  );

  const logoutUser = useCallback(() => {
    setActiveUserId('');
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
    setState((prev) => ({
      ...prev,
      shopProfile: { ...prev.shopProfile, ...patch },
      pendingSync: enqueueSync(prev, 'SHOP', 'root', 'Updated shop profile'),
    }));
  }, []);

  const isTrialExpired = useMemo(() => {
    if (!state.isShopInitialized) return false;
    if (state.subscription.plan !== 'TRIAL') return false;
    if (state.subscription.testingUnlocked) return false;
    const end = new Date(state.subscription.trialEndsAt).getTime();
    if (Number.isNaN(end)) return false;
    return Date.now() >= end;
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
          upgradedAt: new Date().toISOString(),
        },
        pendingSync: enqueueSync(prev, 'SHOP', 'root', `Upgraded plan to ${plan}`),
      }));
      setIsPaywallOpen(false);
    },
    []
  );

  const restorePurchase = useCallback(async (): Promise<{ ok: boolean; message: string }> => {
    if (state.subscription.plan !== 'TRIAL') {
      setIsPaywallOpen(false);
      return {
        ok: true,
        message: `Restored active ${state.subscription.plan} subscription.`,
      };
    }
    if (cloudUser && isOnline) {
      const targetShopId =
        state.shopProfile.shopId || (await findUserCloudShopId(cloudUser.uid)) || cloudUser.uid;
      const remote = await pullShopFromCloud(targetShopId);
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
    return {
      ok: false,
      message: 'No existing Google Play subscription found for this account.',
    };
  }, [state.subscription.plan, state.shopProfile.shopId, cloudUser, isOnline]);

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
    }: {
      displayName: string;
      phoneOrUsername: string;
      pin: string;
      role: UserRole;
    }): { ok: boolean; error?: string; upgradeMessage?: string } => {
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
    [checkUserLimit]
  );

  const updateStaffUser = useCallback((userId: string, patch: Partial<StaffUser>) => {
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
  }, []);

  const deleteStaffUser = useCallback((userId: string) => {
    setState((prev) => ({
      ...prev,
      staffUsers: prev.staffUsers.filter((u) => u.id !== userId),
      pendingSync: enqueueSync(prev, 'USER', userId, 'Deleted staff user', 'DELETE'),
    }));
  }, []);

  // Products
  const addProduct = useCallback(
    (input: NewProductInput): Product => {
      const now = new Date().toISOString();
      const packSize = Math.max(1, Math.floor(Number(input.packSize) || 1));
      const packCost = Math.max(0, Number(input.packCost) || 0);
      const unitCost = computeUnitCost(packCost, packSize);
      const prod: Product = {
        id: makeId('prd'),
        name: input.name.trim(),
        sku:
          input.sku?.trim() ||
          `SKU-${Math.floor(1000 + Math.random() * 9000)}`,
        barcode: input.barcode?.trim() || '',
        category: input.category.trim() || 'Other',
        packSize,
        packCost: round2(packCost),
        unitCost,
        sellingPrice: round2(Math.max(0, Number(input.sellingPrice) || 0)),
        stockUnits: Math.max(0, Math.floor(Number(input.stockUnits) || 0)),
        reorderLevel: Math.max(0, Math.floor(Number(input.reorderLevel ?? 5) || 0)),
        supplierId: input.supplierId || '',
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
      setState((prev) => ({
        ...prev,
        products: prev.products.map((p) => {
          if (p.id !== id) return p;
          const packSize = Math.max(1, Math.floor(Number(patch.packSize ?? p.packSize) || 1));
          const packCost = Math.max(0, Number(patch.packCost ?? p.packCost) || 0);
          return {
            ...p,
            ...patch,
            packSize,
            packCost: round2(packCost),
            unitCost: computeUnitCost(packCost, packSize),
            sellingPrice: round2(Number(patch.sellingPrice ?? p.sellingPrice) || 0),
            updatedAt: new Date().toISOString(),
            updatedBy: activeUser?.displayName || 'Admin',
          };
        }),
        pendingSync: enqueueSync(prev, 'PRODUCT', id, 'Updated product'),
      }));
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
        .filter((r) => r.name.trim().length > 0)
        .map((r, idx) => {
          const packSize = Math.max(1, Math.floor(Number(r.packSize) || 1));
          const packCost = Math.max(0, Number(r.packCost) || 0);
          return {
            id: `${makeId('prd')}-${idx}`,
            name: r.name.trim(),
            sku: r.sku?.trim() || `SKU-${Math.floor(1000 + Math.random() * 9000)}`,
            barcode: r.barcode?.trim() || '',
            category: r.category?.trim() || 'Other',
            packSize,
            packCost: round2(packCost),
            unitCost: computeUnitCost(packCost, packSize),
            sellingPrice: round2(Math.max(0, Number(r.sellingPrice) || 0)),
            stockUnits: Math.max(0, Math.floor(Number(r.stockUnits) || 0)),
            reorderLevel: Math.max(0, Math.floor(Number(r.reorderLevel ?? 5) || 0)),
            supplierId: r.supplierId || '',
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

  // Sales / POS
  const recordSale = useCallback(
    ({
      items,
      discountUsd,
      tenders,
      customerId = '',
      creditChargedUsd = 0,
      depositUsedUsd = 0,
    }: {
      items: SaleLineItem[];
      discountUsd: number;
      tenders: SaleTender[];
      customerId?: string;
      creditChargedUsd?: number;
      depositUsedUsd?: number;
    }): Sale => {
      const now = new Date().toISOString();
      const user = activeUser || state.staffUsers[0];
      const initials = user ? user.initials || getUserInitials(user.displayName) : 'MP';
      const seqNum = user ? Math.max(1, user.nextReceiptSeq || 1) : state.sales.length + 1;
      const candidateReceipt = formatReceiptNumber(initials, seqNum);
      const existingReceipts = new Set(state.sales.map((s) => s.receiptNumber));
      const { receiptNumber } = resolveUniqueReceiptNumber(candidateReceipt, existingReceipts);

      const subtotalUsd = round2(items.reduce((s, it) => s + it.lineTotal, 0));
      const totalUsd = round2(Math.max(0, subtotalUsd - (Number(discountUsd) || 0)));
      const paidUsd = round2(tenders.reduce((s, t) => s + t.amountUsd, 0));
      const changeUsd = round2(
        Math.max(0, paidUsd + depositUsedUsd + creditChargedUsd - totalUsd)
      );
      const profitUsd = round2(
        items.reduce((s, it) => s + it.lineProfit, 0) - (Number(discountUsd) || 0)
      );

      const customer = customerId
        ? state.customers.find((c) => c.id === customerId)
        : undefined;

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
        discountUsd: round2(discountUsd),
        totalUsd,
        tenders,
        paidUsd,
        creditChargedUsd: round2(creditChargedUsd),
        depositUsedUsd: round2(depositUsedUsd),
        changeUsd,
        profitUsd,
        shiftId: activeShift?.id || '',
        createdAt: now,
      };

      setState((prev) => {
        // Deduct product stock in units
        const qtyByProd = new Map<string, number>();
        items.forEach((it) => {
          qtyByProd.set(it.productId, (qtyByProd.get(it.productId) || 0) + it.qtyUnits);
        });
        const nextProducts = prev.products.map((p) => {
          const soldQty = qtyByProd.get(p.id);
          if (!soldQty) return p;
          return {
            ...p,
            stockUnits: Math.max(0, p.stockUnits - soldQty),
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
            .filter((t) => t.method === 'Cash' && t.currency === 'USD')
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
    [activeUser, state.staffUsers, state.sales, state.customers, activeShift]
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
      const now = new Date().toISOString();
      const supplier: Supplier = {
        id: makeId('sup'),
        name: input.name.trim(),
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
    setState((prev) => ({
      ...prev,
      suppliers: prev.suppliers.map((s) =>
        s.id === id ? { ...s, ...patch, updatedAt: new Date().toISOString() } : s
      ),
      pendingSync: enqueueSync(prev, 'SUPPLIER', id, 'Updated supplier'),
    }));
  }, []);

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
      supplierId,
      supplierName,
      items,
      notes = '',
    }: {
      supplierId: string;
      supplierName: string;
      items: PurchaseOrderLine[];
      notes?: string;
    }): PurchaseOrder => {
      const now = new Date().toISOString();
      const totalCostUsd = round2(
        items.reduce((s, it) => s + it.qtyPacks * it.packCost, 0)
      );
      const po: PurchaseOrder = {
        id: makeId('po'),
        poNumber: `PO-${String(state.purchaseOrders.length + 1).padStart(4, '0')}`,
        supplierId,
        supplierName,
        status: 'ORDERED',
        items,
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
    (poId: string, status: PurchaseOrder['status']) => {
      setState((prev) => ({
        ...prev,
        purchaseOrders: prev.purchaseOrders.map((po) =>
          po.id === poId ? { ...po, status, updatedAt: new Date().toISOString() } : po
        ),
        pendingSync: enqueueSync(prev, 'PO', poId, `PO status -> ${status}`),
      }));
    },
    []
  );

  const createGrn = useCallback(
    ({
      poId = '',
      supplierId = '',
      supplierName,
      paymentType,
      paymentReference = '',
      paidUsd,
      items,
    }: {
      poId?: string;
      supplierId?: string;
      supplierName: string;
      paymentType: 'CASH' | 'CREDIT' | 'PARTIAL';
      paymentReference?: string;
      paidUsd: number;
      items: GrnLine[];
    }): GrnRecord => {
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
        supplierId: supplierId || '',
        supplierName: supplierName.trim() || 'Direct Supplier',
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
        // Increase stock in UNITS and refresh packCost / unitCost
        const addedByProduct = new Map<string, { units: number; packCost: number; packSize: number }>();
        items.forEach((it) => {
          const prevAdd = addedByProduct.get(it.productId);
          addedByProduct.set(it.productId, {
            units: (prevAdd?.units || 0) + it.qtyUnits,
            packCost: it.packCost,
            packSize: it.packSize,
          });
        });

        const nextProducts = prev.products.map((p) => {
          const add = addedByProduct.get(p.id);
          if (!add) return p;
          const packSize = add.packSize || p.packSize;
          const packCost = add.packCost > 0 ? add.packCost : p.packCost;
          return {
            ...p,
            packSize,
            packCost: round2(packCost),
            unitCost: computeUnitCost(packCost, packSize),
            stockUnits: p.stockUnits + add.units,
            updatedAt: now,
            updatedBy: activeUser?.displayName || 'GRV',
          };
        });

        const nextPos = poId
          ? prev.purchaseOrders.map((po) =>
              po.id === poId ? { ...po, status: 'RECEIVED' as const, updatedAt: now } : po
            )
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
          pendingSync: enqueueSync(prev, 'GRN', grn.id, `Received ${grn.grnNumber}`),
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
        title: title.trim() || `Stockwalk ${new Date().toLocaleDateString()}`,
        createdBy: activeUser?.displayName || 'Staff',
        createdAt: now,
        items: lines,
        totalExpectedUnits: lines.reduce((s, l) => s + l.expectedUnits, 0),
        totalCountedUnits: lines.reduce((s, l) => s + l.countedUnits, 0),
        totalVarianceUnits: lines.reduce((s, l) => s + l.varianceUnits, 0),
        totalVarianceValueUsd: round2(lines.reduce((s, l) => s + l.varianceValueUsd, 0)),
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
                    updatedBy: activeUser?.displayName || 'Stockwalk',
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

  // Shifts & Expenses
  const openShift = useCallback(
    (openingFloatUsd: number): ShiftSession => {
      const now = new Date().toISOString();
      const shift: ShiftSession = {
        id: makeId('shf'),
        cashierId: activeUser?.id || 'staff',
        cashierName: activeUser?.displayName || 'Staff',
        openedAt: now,
        closedAt: '',
        openingFloatUsd: round2(openingFloatUsd),
        closingCountedUsd: 0,
        expectedCashUsd: round2(openingFloatUsd),
        salesCount: 0,
        salesTotalUsd: 0,
        status: 'OPEN',
      };
      setState((prev) => ({
        ...prev,
        shifts: [shift, ...prev.shifts],
        pendingSync: enqueueSync(prev, 'SHIFT', shift.id, `Opened shift (${shift.cashierName})`),
      }));
      return shift;
    },
    [activeUser]
  );

  const closeShift = useCallback((shiftId: string, closingCountedUsd: number) => {
    const now = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      shifts: prev.shifts.map((s) =>
        s.id === shiftId
          ? {
              ...s,
              closedAt: now,
              closingCountedUsd: round2(closingCountedUsd),
              status: 'CLOSED',
            }
          : s
      ),
      pendingSync: enqueueSync(prev, 'SHIFT', shiftId, 'Closed shift (Z-Read)'),
    }));
  }, []);

  const addExpense = useCallback(
    ({
      title,
      category,
      amountUsd,
      paymentMethod,
      note = '',
    }: {
      title: string;
      category: string;
      amountUsd: number;
      paymentMethod: PaymentMethod;
      note?: string;
    }): ExpenseRecord => {
      const exp: ExpenseRecord = {
        id: makeId('exp'),
        title: title.trim(),
        category: category.trim() || 'Operations',
        amountUsd: round2(amountUsd),
        paymentMethod,
        note: note.trim(),
        recordedBy: activeUser?.displayName || 'Staff',
        createdAt: new Date().toISOString(),
      };
      setState((prev) => ({
        ...prev,
        expenses: [exp, ...prev.expenses],
        pendingSync: enqueueSync(prev, 'EXPENSE', exp.id, `Expense: ${exp.title}`),
      }));
      return exp;
    },
    [activeUser]
  );

  const pendingSyncSignature = useMemo(
    () => state.pendingSync.map((i) => `${i.id}:${i.updatedAt}`).join('|'),
    [state.pendingSync]
  );

  // Sync & Cloud
  const syncNow = useCallback(async (): Promise<{ ok: boolean; message: string }> => {
    if (!isOnline) {
      return { ok: false, message: 'Device is offline. Changes stay queued safely locally.' };
    }
    if (!cloudUser) {
      return { ok: false, message: 'Sign in with Google Cloud in Settings > Sync to back up online.' };
    }
    if (syncingRef.current) {
      return { ok: false, message: 'Sync is already in progress.' };
    }
    syncingRef.current = true;
    setIsSyncing(true);
    const attemptSig = pendingSyncSignature;
    try {
      const shopId = state.shopProfile.shopId || cloudUser.uid;
      const shopCode =
        state.shopProfile.shopCode || generateShopCode(state.shopProfile.shopName || 'Muso');
      const localPayload: RetailCloudPayload = {
        shopProfile: {
          ...state.shopProfile,
          shopId,
          shopCode,
        },
        subscription: state.subscription,
        tills: state.tills,
        staffUsers: state.staffUsers,
        products: state.products,
        sales: state.sales,
        customers: state.customers,
        customerTransactions: state.customerTransactions,
        suppliers: state.suppliers,
        supplierTransactions: state.supplierTransactions,
        purchaseOrders: state.purchaseOrders,
        grns: state.grns,
        stockwalks: state.stockwalks,
        shifts: state.shifts,
        expenses: state.expenses,
      };

      const deletions: CloudDeletion[] = state.pendingSync
        .filter(
          (item) =>
            item.action === 'DELETE' &&
            (item.entityType === 'PRODUCT' || item.entityType === 'USER')
        )
        .map((item) => ({
          col: item.entityType === 'PRODUCT' ? 'products' : 'staff',
          id: item.entityId,
        }));

      const remotePayload = await pullShopFromCloud(shopId);
      const { merged, warnings } = remotePayload
        ? mergeWithConflictResolution(localPayload, remotePayload, deletions)
        : { merged: localPayload, warnings: [] };

      merged.shopProfile = {
        ...merged.shopProfile,
        shopId,
        shopCode: merged.shopProfile.shopCode || shopCode,
      };

      suppressRealtimeUntilRef.current = Date.now() + 3500;
      await syncShopToCloud(shopId, cloudUser.uid, merged, deletions);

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
            summary: `Synced ${prev.pendingSync.length} queued items`,
            detail: `${merged.products.length} products, ${merged.sales.length} sales synchronized.`,
          },
          ...prev.syncLogs,
        ].slice(0, 120),
      }));

      return { ok: true, message: 'Cloud sync completed successfully.' };
    } catch (err) {
      lastAutoSyncFailedSigRef.current = attemptSig;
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

  // Real-time Firestore listener so changes from another phone appear automatically
  useEffect(() => {
    const shopId = state.shopProfile.shopId;
    if (!isOnline || !cloudUser || !state.isShopInitialized || !shopId) {
      return;
    }
    const unsub = subscribeToShopRealtime(
      shopId,
      async () => {
        if (Date.now() < suppressRealtimeUntilRef.current || syncingRef.current) {
          return;
        }
        syncingRef.current = true;
        setIsSyncing(true);
        try {
          const remote = await pullShopFromCloud(shopId);
          if (!remote) return;
          const cur = stateRef.current;
          const localPayload: RetailCloudPayload = {
            shopProfile: cur.shopProfile,
            subscription: cur.subscription,
            tills: cur.tills,
            staffUsers: cur.staffUsers,
            products: cur.products,
            sales: cur.sales,
            customers: cur.customers,
            customerTransactions: cur.customerTransactions,
            suppliers: cur.suppliers,
            supplierTransactions: cur.supplierTransactions,
            purchaseOrders: cur.purchaseOrders,
            grns: cur.grns,
            stockwalks: cur.stockwalks,
            shifts: cur.shifts,
            expenses: cur.expenses,
          };
          const { merged } = mergeWithConflictResolution(localPayload, remote, []);
          const nowIso = new Date().toISOString();
          setState((prev) => ({
            ...prev,
            ...merged,
            lastSyncedAt: nowIso,
          }));
        } catch {
          // ignore transient background listener error
        } finally {
          syncingRef.current = false;
          setIsSyncing(false);
        }
      },
      () => {
        // listener fallback handled gracefully when permissions/connectivity settle
      }
    );
    return () => unsub();
  }, [isOnline, cloudUser, state.isShopInitialized, state.shopProfile.shopId]);

  const signInWithGoogleCloud = useCallback(async () => {
    await signInWithPopup(auth, googleProvider);
  }, []);

  const signOutCloud = useCallback(async () => {
    await fbSignOut(auth);
  }, []);

  const pullCloudWorkspace = useCallback(async (): Promise<{ ok: boolean; message: string }> => {
    const user = auth.currentUser;
    if (!user) return { ok: false, message: 'Sign in with Google first.' };
    setIsSyncing(true);
    try {
      const targetShopId =
        stateRef.current.shopProfile.shopId || (await findUserCloudShopId(user.uid)) || user.uid;
      const remote = await pullShopFromCloud(targetShopId);
      if (!remote) {
        return { ok: false, message: 'No cloud backup found for this Google account.' };
      }
      setState((prev) => ({
        ...prev,
        ...remote,
        isShopInitialized: true,
        pendingSync: [],
        lastSyncedAt: new Date().toISOString(),
        syncLogs: [
          {
            id: makeId('log'),
            timestamp: new Date().toISOString(),
            status: 'SYNCED' as const,
            entityType: 'RESTORE',
            summary: 'Restored from Google Cloud',
            detail: `Loaded ${remote.products.length} products and ${remote.sales.length} sales.`,
          },
          ...prev.syncLogs,
        ].slice(0, 120),
      }));
      return { ok: true, message: 'Shop data restored from Google Cloud. Please login with PIN.' };
    } catch (err) {
      return { ok: false, message: err instanceof Error ? err.message : 'Cloud restore failed.' };
    } finally {
      setIsSyncing(false);
    }
  }, []);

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
          products: state.products,
          sales: state.sales,
          customers: state.customers,
          customerTransactions: state.customerTransactions,
          suppliers: state.suppliers,
          supplierTransactions: state.supplierTransactions,
          purchaseOrders: state.purchaseOrders,
          grns: state.grns,
          stockwalks: state.stockwalks,
          shifts: state.shifts,
          expenses: state.expenses,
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
        setState({
          ...empty,
          isShopInitialized: true,
          shopProfile: restoredProfile,
          subscription: { ...empty.subscription, ...(payload.subscription || {}) },
          tills:
            Array.isArray(payload.tills) && payload.tills.length > 0
              ? payload.tills
              : empty.tills,
          staffUsers: payload.staffUsers || [],
          products: payload.products || [],
          sales: payload.sales || [],
          customers: payload.customers || [],
          customerTransactions: payload.customerTransactions || [],
          suppliers: payload.suppliers || [],
          supplierTransactions: payload.supplierTransactions || [],
          purchaseOrders: payload.purchaseOrders || [],
          grns: payload.grns || [],
          stockwalks: payload.stockwalks || [],
          shifts: payload.shifts || [],
          expenses: payload.expenses || [],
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
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(AUTO_BACKUP_KEY);
    setHasDailyAutoBackup(false);
    setState(createEmptyWorkspace());
    setActiveUserId('');
  }, []);

  const clearAllShopData = useCallback(
    async (pin: string): Promise<{ ok: boolean; error?: string }> => {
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
        shifts: [],
        expenses: [],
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
          await clearShopOperationalDataInCloud(targetShopId, resetStaff);
        } catch {
          // Local clear already succeeded; cloud error logged via handleFirestoreError
        }
      }

      setStatusToast('Data Cleared');
      return { ok: true };
    },
    [verifyActionPin, state.shopProfile.shopId, state.staffUsers, cloudUser, isOnline]
  );

  const deactivateAccount = useCallback(
    (pin: string): { ok: boolean; error?: string } => {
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
      return { ok: true };
    },
    [verifyActionPin]
  );

  const deleteAccountPermanently = useCallback(
    async (pin: string, confirmText: string): Promise<{ ok: boolean; error?: string }> => {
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
      return { ok: true };
    },
    [verifyActionPin, state.shopProfile.shopId, state.shopProfile.shopCode, cloudUser, isOnline]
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
    activePermissions,
    products: state.products,
    sales: state.sales,
    customers: state.customers,
    customerTransactions: state.customerTransactions,
    suppliers: state.suppliers,
    supplierTransactions: state.supplierTransactions,
    purchaseOrders: state.purchaseOrders,
    grns: state.grns,
    stockwalks: state.stockwalks,
    shifts: state.shifts,
    activeShift,
    expenses: state.expenses,
    pendingSync: state.pendingSync,
    syncLogs: state.syncLogs,
    isOnline,
    isSyncing,
    lastSyncedAt: state.lastSyncedAt,
    cloudUser,
    hasDailyAutoBackup,
    isInMiddleOfSale,
    shouldShowAutoRatePopup,
    isRateModalOpen,
    isFeedbackModalOpen,
    createNewShop,
    joinExistingShop,
    loginWithPhoneAndPin,
    loginWithPinOnly,
    logoutUser,
    verifyShopForPinReset,
    verifySecurityAnswerForPinReset,
    resetPinWithRecovery,
    changeAccountPin,
    updateShopProfile,
    upgradePlanDemo,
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
    deleteProduct,
    importProductsBatch,
    recordSale,
    addCustomer,
    updateCustomer,
    recordCustomerPayment,
    addSupplier,
    updateSupplier,
    recordSupplierPayment,
    createPurchaseOrder,
    updatePurchaseOrderStatus,
    createGrn,
    saveStockwalkReport,
    openShift,
    closeShift,
    addExpense,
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
