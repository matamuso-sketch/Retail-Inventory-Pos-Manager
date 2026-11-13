import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import {
  Product,
  Supplier,
  PurchaseOrder,
  GoodsReceivedNote,
  Transaction,
  CartItem,
  StockMovement,
  Expense,
  StocktakeSession,
  StocktakeItem,
  PaymentMethod,
  ConnectedDevice,
  GRNPaymentMethod,
  GRNPaymentStatus,
  ExpensePaymentMethod,
  SubscriptionLevel,
  SUBSCRIPTION_PLANS,
  Customer,
  CustomerDeposit,
  DepositPaymentMethod,
  SplitTender,
  CurrencyCode,
  ExchangeRate,
  StoreUser,
  AccessLevel,
  UserPermissions,
  ROLE_DEFINITIONS,
  ShiftSession,
} from '../types';

export const DEFAULT_EXCHANGE_RATES: ExchangeRate[] = [
  { code: 'USD', name: 'US Dollar', symbol: '$', rate: 1.0, isBase: true },
  { code: 'ZiG', name: 'Zimbabwe Gold (ZiG / EcoCash)', symbol: 'ZiG', rate: 27.50 },
  { code: 'ZAR', name: 'South African Rand', symbol: 'R', rate: 18.25 },
  { code: 'BWP', name: 'Botswana Pula', symbol: 'P', rate: 13.60 },
  { code: 'EUR', name: 'Euro', symbol: '€', rate: 0.92 },
  { code: 'GBP', name: 'British Pound', symbol: '£', rate: 0.79 },
];
import {
  INITIAL_PRODUCTS,
  INITIAL_SUPPLIERS,
  INITIAL_PURCHASE_ORDERS,
  INITIAL_GRNS,
  INITIAL_EXPENSES,
  INITIAL_TRANSACTIONS,
  INITIAL_CUSTOMERS,
  INITIAL_CUSTOMER_DEPOSITS,
  INITIAL_STORE_USERS,
} from '../data/initialData';
import {
  collection,
  doc,
  deleteDoc,
  onSnapshot,
} from 'firebase/firestore';
import {
  db,
  auth,
  signInWithPopup,
  googleProvider,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  fbSignOut,
  onAuthStateChanged,
  updateProfile,
  User,
  handleFirestoreError,
  OperationType,
  safeSetDoc,
} from '../firebase';
import { playSuccessChime, playDrawerSound } from '../utils/audio';

interface RetailContextType {
  // Catalog & Inventory
  products: Product[];
  addProduct: (product: Omit<Product, 'id'> & { id?: string }) => boolean;
  updateProduct: (id: string, updates: Partial<Product>) => void;
  deleteProduct: (id: string) => void;

  // Subscription Tier Entitlements
  subscriptionLevel: SubscriptionLevel;
  setSubscriptionLevel: (level: SubscriptionLevel) => void;
  isProductLimitReached: boolean;

  // POS & Cart
  cart: CartItem[];
  addToCart: (product: Product, quantity?: number) => void;
  updateCartQuantity: (productId: string, quantity: number) => void;
  removeFromCart: (productId: string) => void;
  clearCart: () => void;
  processTransaction: (
    paymentMethod: PaymentMethod,
    cashTendered?: number,
    discountPercent?: number,
    cashierName?: string,
    customerId?: string,
    options?: {
      splitDetails?: SplitTender[];
      paymentReference?: string;
      paymentProvider?: string;
      currency?: CurrencyCode;
      exchangeRate?: number;
      tenderedCurrencyAmount?: number;
      changeDueInCurrency?: number;
    }
  ) => Transaction;

  // Purchase Orders & Suppliers
  suppliers: Supplier[];
  addSupplier: (supplier: Omit<Supplier, 'id'>) => Supplier;
  purchaseOrders: PurchaseOrder[];
  createPurchaseOrder: (po: Omit<PurchaseOrder, 'id' | 'poNumber'>) => PurchaseOrder;
  updatePurchaseOrder: (poId: string, updates: Partial<PurchaseOrder>) => void;

  // Goods Received Vouchers (GRV / GRN) & Cash Movement
  grns: GoodsReceivedNote[];
  createGRN: (grn: Omit<GoodsReceivedNote, 'id' | 'grnNumber'>) => GoodsReceivedNote;
  approveGRN: (grnId: string) => void;
  updateGrnPayment: (
    grnId: string,
    details: {
      paymentMethod: GRNPaymentMethod;
      paymentStatus: GRNPaymentStatus;
      affectCashFlow: boolean;
      cashDisbursed?: number;
      paymentReference?: string;
    }
  ) => void;

  // Operating Expenses & Financial Flow
  expenses: Expense[];
  addExpense: (expense: Omit<Expense, 'id' | 'expenseNumber'>) => Expense;
  updateExpense: (id: string, updates: Partial<Expense>) => void;
  deleteExpense: (id: string) => void;

  // Credit Customers & Cash Advance Management
  customers: Customer[];
  addCustomer: (customer: Omit<Customer, 'id' | 'createdAt' | 'advanceBalance'> & { advanceBalance?: number }) => Customer;
  updateCustomer: (id: string, updates: Partial<Customer>) => void;
  deleteCustomer: (id: string) => void;
  customerDeposits: CustomerDeposit[];
  receiveAdvanceCash: (data: {
    customerId: string;
    amount: number;
    paymentMethod: DepositPaymentMethod;
    referenceNumber?: string;
    notes?: string;
    receivedBy?: string;
  }) => CustomerDeposit;

  // Transactions & Stock Ledger
  transactions: Transaction[];
  stockMovements: StockMovement[];

  // Physical Stocktake Audits
  stocktakeSessions: StocktakeSession[];
  activeStocktake: StocktakeSession | null;
  startStocktake: (title: string, auditorName: string, scope?: string) => StocktakeSession;
  recordStocktakeCount: (productId: string, count: number) => void;
  finaliseStocktake: (sessionId: string) => StocktakeSession;
  cancelStocktake: (sessionId: string) => void;

  // Auth & Multi-Device Sync
  user: User | null;
  authLoading: boolean;
  loginWithGoogle: () => Promise<void>;
  loginWithEmail: (email: string, pass: string) => Promise<void>;
  registerWithEmail: (email: string, pass: string, name?: string) => Promise<void>;
  logout: () => Promise<void>;
  connectedDevices: ConnectedDevice[];
  currentDeviceId: string;
  currentDeviceName: string;
  updateCurrentDeviceName: (name: string) => void;
  isCloudSynced: boolean;

  // Multi-Currency & Exchange Rates
  exchangeRates: ExchangeRate[];
  selectedCurrency: CurrencyCode;
  setSelectedCurrency: (curr: CurrencyCode) => void;
  updateExchangeRate: (code: CurrencyCode, rate: number) => void;
  convertAmount: (amountInUSD: number, targetCurrency: CurrencyCode) => number;
  formatCurrency: (amount: number, currency?: CurrencyCode) => string;

  // Store Users, PINs & Granular Permissions (RBAC)
  storeUsers: StoreUser[];
  activeStoreUser: StoreUser;
  switchStoreUser: (userId: string) => void;
  switchStoreUserByPin: (pin: string) => StoreUser | null;
  addStoreUser: (data: {
    displayName: string;
    pin: string;
    role: AccessLevel;
    permissions?: UserPermissions;
    email?: string;
    phone?: string;
    employeeCode?: string;
    notes?: string;
  }) => StoreUser;
  updateStoreUser: (id: string, updates: Partial<StoreUser>) => void;
  deleteStoreUser: (id: string) => void;
  hasPermission: (perm: keyof UserPermissions) => boolean;

  // Start of Day & End of Day Z-Read Shifts
  shifts: ShiftSession[];
  activeShift: ShiftSession | null;
  pendingZReadShift: ShiftSession | null;
  startShift: (data: {
    tillName: string;
    openingCashFloat: number;
    openingEcoCash: number;
    openingCard: number;
    openingBank: number;
  }) => ShiftSession;
  computeShiftMetrics: (shift: ShiftSession) => ShiftSession;
  submitEndOfDayZRead: (data: {
    shiftId: string;
    countedCashAtHand: number;
    actualEcoCash: number;
    actualCard: number;
    actualBank: number;
    cashierNotes?: string;
  }) => ShiftSession;
  approveZRead: (data: {
    shiftId: string;
    managerPin?: string;
    managerNotes?: string;
  }) => ShiftSession;

  // Refunds
  processRefund: (data: {
    originalTxId?: string;
    amount: number;
    paymentMethod: PaymentMethod;
    reason: string;
    items?: { productId: string; productName: string; quantity: number; unitPrice: number; total: number }[];
  }) => Transaction;

  // Demo state
  resetToSampleData: () => void;
}

const RetailContext = createContext<RetailContextType | undefined>(undefined);

let idSequence = 0;
const createUniqueId = (prefix: string): string => {
  idSequence += 1;
  return `${prefix}-${Date.now()}-${idSequence}-${Math.random().toString(36).substring(2, 6)}`;
};

const dedupeById = <T extends { id: string }>(items: T[]): T[] => {
  const seen = new Set<string>();
  const result: T[] = [];
  for (const item of items) {
    if (!item || !item.id) continue;
    if (!seen.has(item.id)) {
      seen.add(item.id);
      result.push(item);
    }
  }
  return result;
};

const ensureUniqueProducts = (items: Product[]): Product[] => {
  const seenIds = new Map<string, Product>();
  const result: Product[] = [];
  for (const item of items) {
    if (!item) continue;
    const baseId = item.id && String(item.id).trim() ? String(item.id).trim() : createUniqueId('prod');
    const existing = seenIds.get(baseId);
    if (!existing) {
      const normalized = { ...item, id: baseId };
      seenIds.set(baseId, normalized);
      result.push(normalized);
    } else if (
      existing.name === item.name &&
      existing.sku === item.sku &&
      existing.barcode === item.barcode
    ) {
      // Exact duplicate entry for the same product — skip it cleanly
      continue;
    } else {
      // Distinct product that collided on an older timestamp ID — re-key safely
      const reassignedId = createUniqueId('prod');
      const rekeyed = { ...item, id: reassignedId };
      seenIds.set(reassignedId, rekeyed);
      result.push(rekeyed);
    }
  }
  return result;
};

const normalizeStocktakeSession = (raw: any): StocktakeSession => {
  const rawItems = Array.isArray(raw?.items) ? raw.items : [];
  const seenProdIds = new Set<string>();
  const uniqueItems: StocktakeItem[] = [];
  for (const it of rawItems) {
    if (!it || !it.productId) continue;
    if (!seenProdIds.has(it.productId)) {
      seenProdIds.add(it.productId);
      uniqueItems.push({
        ...it,
        systemStock: Number(it.systemStock) || 0,
        countedStock: Number(it.countedStock) || 0,
        varianceQty: Number(it.varianceQty) || 0,
        unitCost: Number(it.unitCost) || 0,
        varianceValue: Number(it.varianceValue) || 0,
      });
    }
  }
  return {
    ...raw,
    id: raw?.id || createUniqueId('stk'),
    items: uniqueItems,
    totalVarianceCount: Number(raw?.totalVarianceCount) || 0,
    totalVarianceValue: Number(raw?.totalVarianceValue) || 0,
  } as StocktakeSession;
};

const normalizeProduct = (raw: any): Product => {
  const sellingPrice = Number(raw?.sellingPrice ?? raw?.price ?? 0);
  const costPrice = Number(raw?.costPrice ?? raw?.cost ?? 0);
  const stock = Number(raw?.stock ?? 0);
  const minThreshold = Number(raw?.minThreshold ?? 0);
  const rawId = typeof raw?.id === 'string' && raw.id.trim() ? raw.id.trim() : createUniqueId('prod');
  return {
    ...raw,
    id: rawId,
    name: raw?.name || 'Unnamed Product',
    sku: raw?.sku || '',
    barcode: raw?.barcode || '',
    category: raw?.category || 'General',
    sellingPrice: Number.isFinite(sellingPrice) ? sellingPrice : 0,
    costPrice: Number.isFinite(costPrice) ? costPrice : 0,
    stock: Number.isFinite(stock) ? stock : 0,
    minThreshold: Number.isFinite(minThreshold) ? minThreshold : 0,
  } as Product;
};

const normalizeCustomer = (raw: any): Customer => {
  const advanceBalance = Number(raw?.advanceBalance ?? 0);
  const creditLimit = Number(raw?.creditLimit ?? 0);
  const rawId = typeof raw?.id === 'string' && raw.id.trim() ? raw.id.trim() : createUniqueId('cust');
  return {
    ...raw,
    id: rawId,
    name: raw?.name || 'Customer',
    advanceBalance: Number.isFinite(advanceBalance) ? advanceBalance : 0,
    creditLimit: Number.isFinite(creditLimit) ? creditLimit : 0,
  } as Customer;
};

const normalizeTransaction = (raw: any): Transaction => {
  const total = Number(raw?.total ?? 0);
  const subtotal = Number(raw?.subtotal ?? total);
  const discount = Number(raw?.discount ?? 0);
  const tax = Number(raw?.tax ?? 0);
  const rawId = typeof raw?.id === 'string' && raw.id.trim() ? raw.id.trim() : createUniqueId('tx');
  const items = Array.isArray(raw?.items)
    ? raw.items.map((it: any) => {
        const qty = Number(it?.quantity ?? 0) || 0;
        const unitPrice = Number(it?.unitPrice ?? 0) || 0;
        const lineTotal = Number(it?.total ?? qty * unitPrice) || 0;
        return {
          ...it,
          quantity: qty,
          unitPrice,
          total: lineTotal,
        };
      })
    : [];
  return {
    ...raw,
    id: rawId,
    total: Number.isFinite(total) ? total : 0,
    subtotal: Number.isFinite(subtotal) ? subtotal : 0,
    discount: Number.isFinite(discount) ? discount : 0,
    tax: Number.isFinite(tax) ? tax : 0,
    items,
  } as Transaction;
};

export const RetailProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  // Subscription Level state
  const [subscriptionLevel, setSubscriptionLevelState] = useState<SubscriptionLevel>(() => {
    const saved = localStorage.getItem('retailos_sub_level');
    return saved ? (parseInt(saved, 10) as SubscriptionLevel) : 1;
  });

  const setSubscriptionLevel = (level: SubscriptionLevel) => {
    setSubscriptionLevelState(level);
    localStorage.setItem('retailos_sub_level', String(level));
    if (user) {
      safeSetDoc(doc(db, 'settings', 'subscription'), { level, updatedAt: new Date().toISOString() }, { merge: true }, OperationType.UPDATE, 'settings/subscription');
    }
  };

  // User & Auth
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [isCloudSynced, setIsCloudSynced] = useState(false);

  // Device Info
  const [currentDeviceId] = useState(() => {
    let id = localStorage.getItem('retailos_device_id');
    if (!id) {
      id = `dev-${Math.random().toString(36).substring(2, 9)}`;
      localStorage.setItem('retailos_device_id', id);
    }
    return id;
  });

  const [currentDeviceName, setCurrentDeviceName] = useState(() => {
    return localStorage.getItem('retailos_device_name') || 'Counter Terminal 1 (Main POS)';
  });

  const [connectedDevices, setConnectedDevices] = useState<ConnectedDevice[]>([]);

  // Core Data States
  const [products, setProducts] = useState<Product[]>(() => {
    try {
      const saved = localStorage.getItem('retailos_products');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return ensureUniqueProducts(parsed.map(normalizeProduct));
      }
    } catch {
      // fallback
    }
    return ensureUniqueProducts(INITIAL_PRODUCTS.map(normalizeProduct));
  });

  const [suppliers, setSuppliers] = useState<Supplier[]>(() => {
    const saved = localStorage.getItem('retailos_suppliers');
    return saved ? dedupeById(JSON.parse(saved)) : INITIAL_SUPPLIERS;
  });

  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>(() => {
    const saved = localStorage.getItem('retailos_pos');
    return saved ? dedupeById(JSON.parse(saved)) : INITIAL_PURCHASE_ORDERS;
  });

  const [grns, setGrns] = useState<GoodsReceivedNote[]>(() => {
    const saved = localStorage.getItem('retailos_grns');
    return saved ? dedupeById(JSON.parse(saved)) : INITIAL_GRNS;
  });

  const [expenses, setExpenses] = useState<Expense[]>(() => {
    const saved = localStorage.getItem('retailos_expenses');
    return saved ? dedupeById(JSON.parse(saved)) : INITIAL_EXPENSES;
  });

  const [transactions, setTransactions] = useState<Transaction[]>(() => {
    try {
      const saved = localStorage.getItem('retailos_transactions');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return dedupeById(parsed.map(normalizeTransaction));
      }
    } catch {
      // fallback
    }
    return dedupeById(INITIAL_TRANSACTIONS.map(normalizeTransaction));
  });

  const [stockMovements, setStockMovements] = useState<StockMovement[]>(() => {
    const saved = localStorage.getItem('retailos_movements');
    return saved ? dedupeById(JSON.parse(saved)) : [];
  });

  const [stocktakeSessions, setStocktakeSessions] = useState<StocktakeSession[]>(() => {
    try {
      const saved = localStorage.getItem('retailos_stocktakes');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return dedupeById(parsed.map(normalizeStocktakeSession));
      }
    } catch {
      // fallback
    }
    return [];
  });

  const [customers, setCustomers] = useState<Customer[]>(() => {
    try {
      const saved = localStorage.getItem('retailos_customers');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return dedupeById(parsed.map(normalizeCustomer));
      }
    } catch {
      // fallback
    }
    return dedupeById(INITIAL_CUSTOMERS.map(normalizeCustomer));
  });

  const [customerDeposits, setCustomerDeposits] = useState<CustomerDeposit[]>(() => {
    const saved = localStorage.getItem('retailos_customer_deposits');
    return saved ? JSON.parse(saved) : INITIAL_CUSTOMER_DEPOSITS;
  });

  // Multi-Currency & Exchange Rates State
  const [exchangeRates, setExchangeRates] = useState<ExchangeRate[]>(() => {
    try {
      const saved = localStorage.getItem('retailos_exchange_rates');
      if (saved) return JSON.parse(saved);
    } catch {
      // fallback
    }
    return DEFAULT_EXCHANGE_RATES;
  });

  const [selectedCurrency, setSelectedCurrency] = useState<CurrencyCode>(() => {
    return (localStorage.getItem('retailos_selected_currency') as CurrencyCode) || 'USD';
  });

  // Store Users, PINs & Granular Permissions (RBAC)
  const [storeUsers, setStoreUsers] = useState<StoreUser[]>(() => {
    try {
      const saved = localStorage.getItem('retailos_store_users');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          // Normalize legacy shapes if present
          return parsed.map((u: any) => {
            const normalizedRole: AccessLevel =
              u.role === 'CASHIER'
                ? 'CASHIER_POS'
                : u.role === 'STOCK_CLERK'
                ? 'VIEW_ONLY_REPORTS'
                : ROLE_DEFINITIONS[u.role as AccessLevel]
                ? u.role
                : 'CASHIER_POS';
            return {
              ...u,
              role: normalizedRole,
              pin: u.pin || u.passcode || '1234',
              permissions: u.permissions || { ...ROLE_DEFINITIONS[normalizedRole].permissions },
              status: u.status || 'ACTIVE',
            } as StoreUser;
          });
        }
      }
    } catch {
      // fallback
    }
    return INITIAL_STORE_USERS;
  });

  const [activeStoreUserId, setActiveStoreUserId] = useState<string>(() => {
    return localStorage.getItem('retailos_active_store_user_id') || 'user-admin-01';
  });

  const activeStoreUser: StoreUser =
    storeUsers.find((u) => u.id === activeStoreUserId && u.status === 'ACTIVE') ||
    storeUsers.find((u) => u.status === 'ACTIVE') ||
    INITIAL_STORE_USERS[0];

  // Start of Day & End of Day Z-Read Shift Sessions
  const [shifts, setShifts] = useState<ShiftSession[]>(() => {
    try {
      const saved = localStorage.getItem('retailos_shifts');
      if (saved) return JSON.parse(saved);
    } catch {
      // fallback
    }
    return [];
  });

  const activeShift = shifts.find((s) => s.status === 'OPEN') || null;
  const pendingZReadShift = shifts.find((s) => s.status === 'PENDING_APPROVAL') || null;

  const [cart, setCart] = useState<CartItem[]>([]);

  // Local storage caching effects
  useEffect(() => {
    localStorage.setItem('retailos_products', JSON.stringify(products));
  }, [products]);
  useEffect(() => {
    localStorage.setItem('retailos_suppliers', JSON.stringify(suppliers));
  }, [suppliers]);
  useEffect(() => {
    localStorage.setItem('retailos_pos', JSON.stringify(purchaseOrders));
  }, [purchaseOrders]);
  useEffect(() => {
    localStorage.setItem('retailos_grns', JSON.stringify(grns));
  }, [grns]);
  useEffect(() => {
    localStorage.setItem('retailos_expenses', JSON.stringify(expenses));
  }, [expenses]);
  useEffect(() => {
    localStorage.setItem('retailos_transactions', JSON.stringify(transactions));
  }, [transactions]);
  useEffect(() => {
    localStorage.setItem('retailos_movements', JSON.stringify(stockMovements));
  }, [stockMovements]);
  useEffect(() => {
    localStorage.setItem('retailos_stocktakes', JSON.stringify(stocktakeSessions));
  }, [stocktakeSessions]);
  useEffect(() => {
    localStorage.setItem('retailos_customers', JSON.stringify(customers));
  }, [customers]);
  useEffect(() => {
    localStorage.setItem('retailos_customer_deposits', JSON.stringify(customerDeposits));
  }, [customerDeposits]);
  useEffect(() => {
    localStorage.setItem('retailos_exchange_rates', JSON.stringify(exchangeRates));
  }, [exchangeRates]);
  useEffect(() => {
    localStorage.setItem('retailos_selected_currency', selectedCurrency);
  }, [selectedCurrency]);
  useEffect(() => {
    localStorage.setItem('retailos_store_users', JSON.stringify(storeUsers));
  }, [storeUsers]);
  useEffect(() => {
    localStorage.setItem('retailos_active_store_user_id', activeStoreUserId);
  }, [activeStoreUserId]);
  useEffect(() => {
    localStorage.setItem('retailos_shifts', JSON.stringify(shifts));
  }, [shifts]);

  // Auth Listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthLoading(false);
    });
    return () => unsubscribe();
  }, []);

  // Firestore Realtime Synchronization
  useEffect(() => {
    if (!user) {
      setIsCloudSynced(false);
      return;
    }

    setIsCloudSynced(true);

    const unsubProducts = onSnapshot(
      collection(db, 'products'),
      (snapshot) => {
        if (!snapshot.empty) {
          const loaded: Product[] = [];
          snapshot.forEach((docSnap) => {
            const data = docSnap.data();
            loaded.push(normalizeProduct({ ...data, id: data?.id || docSnap.id }));
          });
          setProducts(ensureUniqueProducts(loaded));
        }
      },
      (error) => {
        if (error.code === 'permission-denied') {
          handleFirestoreError(error, OperationType.LIST, 'products');
        } else {
          console.warn('Firestore products sync warning:', error.message);
        }
      }
    );

    const unsubSuppliers = onSnapshot(
      collection(db, 'suppliers'),
      (snapshot) => {
        if (!snapshot.empty) {
          const loaded: Supplier[] = [];
          snapshot.forEach((docSnap) => {
            const data = docSnap.data();
            loaded.push({ ...data, id: data?.id || docSnap.id } as Supplier);
          });
          setSuppliers(dedupeById(loaded));
        }
      },
      (error) => {
        if (error.code === 'permission-denied') {
          handleFirestoreError(error, OperationType.LIST, 'suppliers');
        } else {
          console.warn('Firestore suppliers sync warning:', error.message);
        }
      }
    );

    const unsubPOs = onSnapshot(
      collection(db, 'purchaseOrders'),
      (snapshot) => {
        if (!snapshot.empty) {
          const loaded: PurchaseOrder[] = [];
          snapshot.forEach((docSnap) => {
            const data = docSnap.data();
            loaded.push({ ...data, id: data?.id || docSnap.id } as PurchaseOrder);
          });
          setPurchaseOrders(dedupeById(loaded));
        }
      },
      (error) => {
        if (error.code === 'permission-denied') {
          handleFirestoreError(error, OperationType.LIST, 'purchaseOrders');
        } else {
          console.warn('Firestore purchaseOrders sync warning:', error.message);
        }
      }
    );

    const unsubGRNs = onSnapshot(
      collection(db, 'grns'),
      (snapshot) => {
        if (!snapshot.empty) {
          const loaded: GoodsReceivedNote[] = [];
          snapshot.forEach((docSnap) => {
            const data = docSnap.data();
            loaded.push({ ...data, id: data?.id || docSnap.id } as GoodsReceivedNote);
          });
          setGrns(dedupeById(loaded));
        }
      },
      (error) => {
        if (error.code === 'permission-denied') {
          handleFirestoreError(error, OperationType.LIST, 'grns');
        } else {
          console.warn('Firestore grns sync warning:', error.message);
        }
      }
    );

    const unsubExpenses = onSnapshot(
      collection(db, 'expenses'),
      (snapshot) => {
        if (!snapshot.empty) {
          const loaded: Expense[] = [];
          snapshot.forEach((docSnap) => {
            const data = docSnap.data();
            loaded.push({ ...data, id: data?.id || docSnap.id } as Expense);
          });
          setExpenses(dedupeById(loaded));
        }
      },
      (error) => {
        if (error.code === 'permission-denied') {
          handleFirestoreError(error, OperationType.LIST, 'expenses');
        } else {
          console.warn('Firestore expenses sync warning:', error.message);
        }
      }
    );

    const unsubTransactions = onSnapshot(
      collection(db, 'transactions'),
      (snapshot) => {
        if (!snapshot.empty) {
          const loaded: Transaction[] = [];
          snapshot.forEach((docSnap) => {
            const data = docSnap.data();
            loaded.push(normalizeTransaction({ ...data, id: data?.id || docSnap.id }));
          });
          setTransactions(dedupeById(loaded));
        }
      },
      (error) => {
        if (error.code === 'permission-denied') {
          handleFirestoreError(error, OperationType.LIST, 'transactions');
        } else {
          console.warn('Firestore transactions sync warning:', error.message);
        }
      }
    );

    const unsubCustomers = onSnapshot(
      collection(db, 'customers'),
      (snapshot) => {
        if (!snapshot.empty) {
          const loaded: Customer[] = [];
          snapshot.forEach((docSnap) => {
            const data = docSnap.data();
            loaded.push(normalizeCustomer({ ...data, id: data?.id || docSnap.id }));
          });
          setCustomers(dedupeById(loaded));
        }
      },
      (error) => {
        if (error.code === 'permission-denied') {
          handleFirestoreError(error, OperationType.LIST, 'customers');
        } else {
          console.warn('Firestore customers sync warning:', error.message);
        }
      }
    );

    const unsubCustomerDeposits = onSnapshot(
      collection(db, 'customerDeposits'),
      (snapshot) => {
        if (!snapshot.empty) {
          const loaded: CustomerDeposit[] = [];
          snapshot.forEach((docSnap) => {
            const data = docSnap.data();
            loaded.push({ ...data, id: data?.id || docSnap.id } as CustomerDeposit);
          });
          setCustomerDeposits(dedupeById(loaded));
        }
      },
      (error) => {
        if (error.code === 'permission-denied') {
          handleFirestoreError(error, OperationType.LIST, 'customerDeposits');
        } else {
          console.warn('Firestore customerDeposits sync warning:', error.message);
        }
      }
    );

    const unsubDevices = onSnapshot(
      collection(db, 'devices'),
      (snapshot) => {
        const loaded: ConnectedDevice[] = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data();
          loaded.push({ ...data, id: data?.id || docSnap.id } as ConnectedDevice);
        });
        setConnectedDevices(dedupeById(loaded));
      },
      (error) => {
        if (error.code === 'permission-denied') {
          handleFirestoreError(error, OperationType.LIST, 'devices');
        } else {
          console.warn('Firestore devices sync warning:', error.message);
        }
      }
    );

    const unsubRates = onSnapshot(
      doc(db, 'settings', 'exchangeRates'),
      (snapshot) => {
        if (snapshot.exists()) {
          const data = snapshot.data();
          if (data && Array.isArray(data.rates)) {
            setExchangeRates(data.rates);
          }
        }
      },
      (error) => {
        if (error.code === 'permission-denied') {
          handleFirestoreError(error, OperationType.GET, 'settings/exchangeRates');
        } else {
          console.warn('Firestore exchangeRates sync warning:', error.message);
        }
      }
    );

    const unsubStoreUsers = onSnapshot(
      collection(db, 'storeUsers'),
      (snapshot) => {
        if (!snapshot.empty) {
          const loaded: StoreUser[] = [];
          snapshot.forEach((docSnap) => {
            const data = docSnap.data();
            loaded.push({ ...data, id: data?.id || docSnap.id } as StoreUser);
          });
          setStoreUsers(dedupeById(loaded));
        }
      },
      (error) => {
        if (error.code === 'permission-denied') {
          handleFirestoreError(error, OperationType.LIST, 'storeUsers');
        } else {
          console.warn('Firestore storeUsers sync warning:', error.message);
        }
      }
    );

    const unsubShifts = onSnapshot(
      collection(db, 'shifts'),
      (snapshot) => {
        const loaded: ShiftSession[] = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data();
          loaded.push({ ...data, id: data?.id || docSnap.id } as ShiftSession);
        });
        if (loaded.length > 0) {
          const uniqueLoaded = dedupeById(loaded);
          uniqueLoaded.sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime());
          setShifts(uniqueLoaded);
        }
      },
      (error) => {
        if (error.code === 'permission-denied') {
          handleFirestoreError(error, OperationType.LIST, 'shifts');
        } else {
          console.warn('Firestore shifts sync warning:', error.message);
        }
      }
    );

    return () => {
      unsubProducts();
      unsubSuppliers();
      unsubPOs();
      unsubGRNs();
      unsubExpenses();
      unsubTransactions();
      unsubCustomers();
      unsubCustomerDeposits();
      unsubDevices();
      unsubRates();
      unsubStoreUsers();
      unsubShifts();
    };
  }, [user]);

  // Terminal heartbeat to Firestore
  useEffect(() => {
    if (!user) return;

    const deviceRecord: ConnectedDevice = {
      id: currentDeviceId,
      name: currentDeviceName,
      deviceType: 'POS_REGISTER',
      cashierName: user.displayName || user.email?.split('@')[0] || 'Store Cashier',
      userEmail: user.email || undefined,
      lastSeen: new Date().toISOString(),
      isOnline: true,
    };

    safeSetDoc(doc(db, 'devices', currentDeviceId), deviceRecord as unknown as Record<string, unknown>, undefined, OperationType.WRITE, `devices/${currentDeviceId}`);

    const interval = setInterval(() => {
      safeSetDoc(
        doc(db, 'devices', currentDeviceId),
        {
          ...deviceRecord,
          lastSeen: new Date().toISOString(),
        } as unknown as Record<string, unknown>,
        { merge: true },
        OperationType.UPDATE,
        `devices/${currentDeviceId}`
      );
    }, 45000);

    return () => clearInterval(interval);
  }, [user, currentDeviceId, currentDeviceName]);

  const updateCurrentDeviceName = (name: string) => {
    setCurrentDeviceName(name);
    localStorage.setItem('retailos_device_name', name);
    if (user) {
      safeSetDoc(doc(db, 'devices', currentDeviceId), { name }, { merge: true }, OperationType.UPDATE, `devices/${currentDeviceId}`);
    }
  };

  // Multi-Currency & Exchange Rates Handlers
  const updateExchangeRate = (code: CurrencyCode, rate: number) => {
    if (rate <= 0) return;
    setExchangeRates((prev) => {
      const next = prev.map((r) =>
        r.code === code ? { ...r, rate, updatedAt: new Date().toISOString() } : r
      );
      localStorage.setItem('retailos_exchange_rates', JSON.stringify(next));
      if (user) {
        safeSetDoc(doc(db, 'settings', 'exchangeRates'), { rates: next }, { merge: true }, OperationType.UPDATE, 'settings/exchangeRates');
      }
      return next;
    });
  };

  const convertAmount = useCallback(
    (amountInUSD: number, targetCurrency: CurrencyCode): number => {
      const found = exchangeRates.find((r) => r.code === targetCurrency);
      const rate = found ? found.rate : 1;
      return +(amountInUSD * rate).toFixed(2);
    },
    [exchangeRates]
  );

  const formatCurrency = useCallback(
    (amountInTarget: number, currency: CurrencyCode = 'USD'): string => {
      const found = exchangeRates.find((r) => r.code === currency);
      const symbol = found?.symbol || '$';
      if (currency === 'ZiG') {
        return `ZiG ${amountInTarget.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
      }
      if (currency === 'ZAR') {
        return `R ${amountInTarget.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
      }
      if (currency === 'BWP') {
        return `P ${amountInTarget.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
      }
      return `${symbol}${amountInTarget.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    },
    [exchangeRates]
  );

  // Subscription Product Limit Check
  const currentPlan = SUBSCRIPTION_PLANS[subscriptionLevel];
  const isProductLimitReached = products.length >= currentPlan.productLimit;

  // Product Operations
  const addProduct = (prodData: Omit<Product, 'id'> & { id?: string }): boolean => {
    if (products.length >= currentPlan.productLimit) {
      return false;
    }

    const rawCandidateId = prodData.id && String(prodData.id).trim() ? String(prodData.id).trim() : '';
    const hasCollision = rawCandidateId ? products.some((p) => p.id === rawCandidateId) : false;
    const id = rawCandidateId && !hasCollision ? rawCandidateId : createUniqueId('prod');

    const newProduct: Product = normalizeProduct({
      ...prodData,
      id,
      updatedAt: new Date().toISOString(),
    });

    setProducts((prev) => ensureUniqueProducts([newProduct, ...prev]));

    if (user) {
      safeSetDoc(doc(db, 'products', id), newProduct as unknown as Record<string, unknown>, undefined, OperationType.CREATE, `products/${id}`);
    }
    return true;
  };

  const updateProduct = (id: string, updates: Partial<Product>) => {
    setProducts((prev) =>
      prev.map((p) => (p.id === id ? { ...p, ...updates, updatedAt: new Date().toISOString() } : p))
    );

    if (user) {
      safeSetDoc(doc(db, 'products', id), { ...updates, updatedAt: new Date().toISOString() }, { merge: true }, OperationType.UPDATE, `products/${id}`);
    }
  };

  const deleteProduct = (id: string) => {
    setProducts((prev) => prev.filter((p) => p.id !== id));
    if (user) {
      deleteDoc(doc(db, 'products', id)).catch((err) =>
        handleFirestoreError(err, OperationType.DELETE, `products/${id}`)
      );
    }
  };

  // Cart Operations
  const addToCart = (product: Product, quantity = 1) => {
    const safePrice = Number(product.sellingPrice) || 0;
    setCart((prev) => {
      const existing = prev.find((item) => item.product.id === product.id);
      if (existing) {
        const unitPrice = Number(existing.unitPrice ?? safePrice) || 0;
        return prev.map((item) =>
          item.product.id === product.id
            ? {
                ...item,
                quantity: item.quantity + quantity,
                unitPrice,
                total: +((item.quantity + quantity) * unitPrice).toFixed(2),
              }
            : item
        );
      }
      return [
        ...prev,
        {
          product,
          quantity,
          unitPrice: safePrice,
          total: +(quantity * safePrice).toFixed(2),
        },
      ];
    });
  };

  const updateCartQuantity = (productId: string, quantity: number) => {
    if (quantity <= 0) {
      removeFromCart(productId);
      return;
    }
    setCart((prev) =>
      prev.map((item) =>
        item.product.id === productId
          ? {
              ...item,
              quantity,
              total: +(quantity * item.unitPrice).toFixed(2),
            }
          : item
      )
    );
  };

  const removeFromCart = (productId: string) => {
    setCart((prev) => prev.filter((item) => item.product.id !== productId));
  };

  const clearCart = () => setCart([]);

  // Process POS Transaction
  const processTransaction = (
    paymentMethod: PaymentMethod,
    cashTendered?: number,
    discountPercent = 0,
    cashierName = 'Alex Rivera',
    customerId?: string,
    options?: {
      splitDetails?: SplitTender[];
      paymentReference?: string;
      paymentProvider?: string;
      currency?: CurrencyCode;
      exchangeRate?: number;
      tenderedCurrencyAmount?: number;
      changeDueInCurrency?: number;
    }
  ): Transaction => {
    const subtotal = cart.reduce((sum, item) => sum + item.total, 0);
    const discount = +(subtotal * (discountPercent / 100)).toFixed(2);
    const taxableAmount = subtotal - discount;
    const tax = +(taxableAmount * 0.08).toFixed(2); // 8% sales tax
    const total = +(taxableAmount + tax).toFixed(2);
    const changeDue = cashTendered && cashTendered > total ? +(cashTendered - total).toFixed(2) : 0;

    const receiptNumber = `RCP-${new Date().getFullYear()}-${String(transactions.length + 1051).padStart(4, '0')}`;
    const id = createUniqueId('tx');

    const matchedCustomer = customerId ? customers.find((c) => c.id === customerId) : undefined;

    // Calculate credit used if full store credit or split with store credit
    let creditUsedAmount = 0;
    if (paymentMethod === 'STORE_CREDIT') {
      creditUsedAmount = total;
    } else if (paymentMethod === 'SPLIT' && options?.splitDetails) {
      const creditSplit = options.splitDetails.find((s) => s.method === 'STORE_CREDIT');
      if (creditSplit) creditUsedAmount = creditSplit.amount;
    }

    const txCurrency = options?.currency || selectedCurrency;
    const txRate = options?.exchangeRate || (exchangeRates.find((r) => r.code === txCurrency)?.rate || 1);

    const newTx: Transaction = {
      id,
      receiptNumber,
      items: cart.map((it) => ({
        productId: it.product.id,
        productName: it.product.name,
        quantity: it.quantity,
        unitPrice: it.unitPrice,
        total: it.total,
      })),
      subtotal,
      tax,
      discount,
      total,
      paymentMethod,
      splitDetails: options?.splitDetails,
      paymentReference: options?.paymentReference,
      paymentProvider: options?.paymentProvider,
      cashTendered,
      changeDue,
      currency: txCurrency,
      exchangeRate: txRate,
      tenderedCurrencyAmount: options?.tenderedCurrencyAmount,
      changeDueInCurrency: options?.changeDueInCurrency,
      customerId: matchedCustomer?.id,
      customerName: matchedCustomer?.name,
      creditUsed: creditUsedAmount > 0 ? creditUsedAmount : undefined,
      timestamp: new Date().toISOString(),
      cashierName,
      deviceId: currentDeviceId,
      type: 'SALE',
      shiftId: activeShift?.id,
    };

    // If paid using store credit or split with store credit, deduct balance from customer's account
    if (creditUsedAmount > 0 && matchedCustomer) {
      const remainingAdvance = +(matchedCustomer.advanceBalance - creditUsedAmount).toFixed(2);
      updateCustomer(matchedCustomer.id, { advanceBalance: remainingAdvance });
    }

    // Update product stock and log movements
    const movements: StockMovement[] = [];
    setProducts((prev) =>
      prev.map((prod) => {
        const cartItem = cart.find((it) => it.product.id === prod.id);
        if (!cartItem) return prod;

        const newStock = Math.max(0, prod.stock - cartItem.quantity);
        movements.push({
          id: createUniqueId(`mov-${prod.id}`),
          productId: prod.id,
          productName: prod.name,
          sku: prod.sku,
          barcode: prod.barcode,
          type: 'SALE',
          quantityChange: -cartItem.quantity,
          previousStock: prod.stock,
          newStock,
          referenceId: receiptNumber,
          referenceType: 'TRANSACTION',
          timestamp: new Date().toISOString(),
          user: cashierName,
        });

        if (user) {
          safeSetDoc(doc(db, 'products', prod.id), { stock: newStock }, { merge: true }, OperationType.UPDATE, `products/${prod.id}`);
        }

        return { ...prod, stock: newStock };
      })
    );

    setTransactions((prev) => [newTx, ...prev]);
    if (movements.length > 0) {
      setStockMovements((prev) => [...movements, ...prev]);
    }

    if (user) {
      safeSetDoc(doc(db, 'transactions', id), newTx as unknown as Record<string, unknown>, undefined, OperationType.CREATE, `transactions/${id}`);
    }

    clearCart();
    playDrawerSound();
    return newTx;
  };

  // Credit Customers & Cash Advance Management
  const addCustomer = (customerData: Omit<Customer, 'id' | 'createdAt' | 'advanceBalance'> & { advanceBalance?: number }): Customer => {
    const id = createUniqueId('cust');
    const newCustomer: Customer = {
      ...customerData,
      id,
      advanceBalance: customerData.advanceBalance || 0,
      createdAt: new Date().toISOString(),
    };
    setCustomers((prev) => [newCustomer, ...prev]);
    if (user) {
      safeSetDoc(doc(db, 'customers', id), newCustomer as unknown as Record<string, unknown>, undefined, OperationType.CREATE, `customers/${id}`);
    }
    return newCustomer;
  };

  const updateCustomer = (id: string, updates: Partial<Customer>) => {
    setCustomers((prev) =>
      prev.map((c) => (c.id === id ? { ...c, ...updates, updatedAt: new Date().toISOString() } : c))
    );
    if (user) {
      safeSetDoc(doc(db, 'customers', id), { ...updates, updatedAt: new Date().toISOString() }, { merge: true }, OperationType.UPDATE, `customers/${id}`);
    }
  };

  const deleteCustomer = (id: string) => {
    setCustomers((prev) => prev.filter((c) => c.id !== id));
    if (user) {
      deleteDoc(doc(db, 'customers', id)).catch(() => {});
    }
  };

  const receiveAdvanceCash = (data: {
    customerId: string;
    amount: number;
    paymentMethod: DepositPaymentMethod;
    referenceNumber?: string;
    notes?: string;
    receivedBy?: string;
  }): CustomerDeposit => {
    const cust = customers.find((c) => c.id === data.customerId);
    if (!cust) throw new Error('Customer account not found');

    const depositNumber = `ADV-${new Date().getFullYear()}-${String(customerDeposits.length + 1).padStart(4, '0')}`;
    const depositId = createUniqueId('dep');
    const prevBalance = cust.advanceBalance;
    const newBalance = +(prevBalance + data.amount).toFixed(2);

    const newDeposit: CustomerDeposit = {
      id: depositId,
      depositNumber,
      customerId: cust.id,
      customerName: cust.name,
      customerPhone: cust.phone,
      amount: data.amount,
      paymentMethod: data.paymentMethod,
      date: new Date().toISOString(),
      receivedBy: data.receivedBy || user?.displayName || user?.email?.split('@')[0] || 'Alex Rivera',
      referenceNumber: data.referenceNumber,
      notes: data.notes,
      previousBalance: prevBalance,
      newBalance,
      affectCashFlow: true,
    };

    // Update customer's advance balance
    updateCustomer(cust.id, { advanceBalance: newBalance });

    // Store the advance deposit voucher
    setCustomerDeposits((prev) => [newDeposit, ...prev]);
    if (user) {
      safeSetDoc(doc(db, 'customerDeposits', depositId), newDeposit as unknown as Record<string, unknown>, undefined, OperationType.CREATE, `customerDeposits/${depositId}`);
    }

    playDrawerSound();
    playSuccessChime();
    return newDeposit;
  };

  // Suppliers & Purchase Orders
  const addSupplier = (supplierData: Omit<Supplier, 'id'>): Supplier => {
    const id = createUniqueId('sup');
    const newSup: Supplier = { ...supplierData, id };
    setSuppliers((prev) => [...prev, newSup]);
    if (user) {
      safeSetDoc(doc(db, 'suppliers', id), newSup as unknown as Record<string, unknown>, undefined, OperationType.CREATE, `suppliers/${id}`);
    }
    return newSup;
  };

  const createPurchaseOrder = (poData: Omit<PurchaseOrder, 'id' | 'poNumber'>): PurchaseOrder => {
    const poNumber = `PO-${new Date().getFullYear()}-${String(purchaseOrders.length + 44).padStart(4, '0')}`;
    const id = createUniqueId('po');
    const newPo: PurchaseOrder = { ...poData, id, poNumber };
    setPurchaseOrders((prev) => [newPo, ...prev]);
    if (user) {
      safeSetDoc(doc(db, 'purchaseOrders', id), newPo as unknown as Record<string, unknown>, undefined, OperationType.CREATE, `purchaseOrders/${id}`);
    }
    return newPo;
  };

  const updatePurchaseOrder = (poId: string, updates: Partial<PurchaseOrder>) => {
    setPurchaseOrders((prev) =>
      prev.map((po) => (po.id === poId ? { ...po, ...updates } : po))
    );
    if (user) {
      safeSetDoc(doc(db, 'purchaseOrders', poId), updates as Record<string, unknown>, { merge: true }, OperationType.UPDATE, `purchaseOrders/${poId}`);
    }
  };

  // GRV / GRN with Cash Movement Affecting Cashflow Balance
  const createGRN = (grnData: Omit<GoodsReceivedNote, 'id' | 'grnNumber'>): GoodsReceivedNote => {
    const grnNumber = `GRN-${new Date().getFullYear()}-${String(grns.length + 39).padStart(4, '0')}`;
    const grnId = createUniqueId('grn');

    const isCashSettled = grnData.affectCashFlow ?? (grnData.paymentMethod !== 'CREDIT_TERMS' && grnData.paymentStatus === 'PAID');
    const paymentAmount = grnData.cashDisbursed !== undefined ? grnData.cashDisbursed : grnData.totalAcceptedValue;

    let createdExpenseId: string | undefined = undefined;

    // Record cashflow outflow if settled via cash/card/bank
    if (isCashSettled && paymentAmount > 0) {
      const expId = createUniqueId('exp-grn');
      createdExpenseId = expId;
      const expensePaymentMethod: ExpensePaymentMethod =
        grnData.paymentMethod === 'CASH'
          ? 'CASH'
          : grnData.paymentMethod === 'CARD'
          ? 'CARD'
          : 'BANK_TRANSFER';

      const newExpense: Expense = {
        id: expId,
        expenseNumber: `PAY-${grnNumber}`,
        title: `Supplier Goods Received Voucher (GRV ${grnNumber}) - ${grnData.supplierName}`,
        category: 'SUPPLIER_INVENTORY_PAYMENT',
        amount: paymentAmount,
        date: grnData.paymentDate || new Date().toISOString(),
        paymentMethod: expensePaymentMethod,
        paidTo: grnData.supplierName,
        referenceNumber: grnData.paymentReference || grnData.supplierInvoiceNumber || grnNumber,
        taxDeductible: true,
        recordedBy: grnData.receivedBy,
        notes: `Cashflow outflow movement processed for GRV delivery intake. Affects cash balance.`,
      };

      setExpenses((prev) => [newExpense, ...prev]);
      if (user) {
        safeSetDoc(doc(db, 'expenses', expId), newExpense as unknown as Record<string, unknown>, undefined, OperationType.CREATE, `expenses/${expId}`);
      }
    }

    const newGRN: GoodsReceivedNote = {
      ...grnData,
      id: grnId,
      grnNumber,
      paymentMethod: grnData.paymentMethod || 'CASH',
      paymentStatus: grnData.paymentStatus || 'PAID',
      affectCashFlow: isCashSettled,
      cashDisbursed: paymentAmount,
      cashExpenseId: createdExpenseId,
    };

    setGrns((prev) => [newGRN, ...prev]);

    // Update product stock & cost
    setProducts((prev) =>
      prev.map((prod) => {
        const item = newGRN.items.find((gi) => gi.productId === prod.id);
        if (!item || item.acceptedQty <= 0) return prod;

        const newStock = prod.stock + item.acceptedQty;
        const updatedPrice = item.updateProductPrice && item.newSellingPrice ? item.newSellingPrice : prod.sellingPrice;

        if (user) {
          safeSetDoc(doc(db, 'products', prod.id), { stock: newStock, costPrice: item.unitCost, sellingPrice: updatedPrice }, { merge: true }, OperationType.UPDATE, `products/${prod.id}`);
        }

        return { ...prod, stock: newStock, costPrice: item.unitCost, sellingPrice: updatedPrice };
      })
    );

    if (newGRN.poId) {
      updatePurchaseOrder(newGRN.poId, { status: 'FULFILLED' });
    }

    if (user) {
      safeSetDoc(doc(db, 'grns', grnId), newGRN as unknown as Record<string, unknown>, undefined, OperationType.CREATE, `grns/${grnId}`);
    }

    playSuccessChime();
    return newGRN;
  };

  const approveGRN = (grnId: string) => {
    const grn = grns.find((g) => g.id === grnId);
    if (!grn) return;

    let createdExpenseId = grn.cashExpenseId;
    const isCashSettled = grn.affectCashFlow ?? (grn.paymentMethod !== 'CREDIT_TERMS' && grn.paymentStatus === 'PAID');
    const paymentAmount = grn.cashDisbursed !== undefined ? grn.cashDisbursed : grn.totalAcceptedValue;

    if (isCashSettled && paymentAmount > 0 && !createdExpenseId) {
      const expId = createUniqueId('exp-grn');
      createdExpenseId = expId;
      const expensePaymentMethod: ExpensePaymentMethod =
        grn.paymentMethod === 'CASH'
          ? 'CASH'
          : grn.paymentMethod === 'CARD'
          ? 'CARD'
          : 'BANK_TRANSFER';

      const newExpense: Expense = {
        id: expId,
        expenseNumber: `PAY-${grn.grnNumber}`,
        title: `Supplier Goods Received Voucher (GRV ${grn.grnNumber}) - ${grn.supplierName}`,
        category: 'SUPPLIER_INVENTORY_PAYMENT',
        amount: paymentAmount,
        date: new Date().toISOString(),
        paymentMethod: expensePaymentMethod,
        paidTo: grn.supplierName,
        referenceNumber: grn.paymentReference || grn.supplierInvoiceNumber || grn.grnNumber,
        taxDeductible: true,
        recordedBy: grn.receivedBy,
        notes: `Cashflow outflow movement processed upon GRV approval. Affects cash balance.`,
      };

      setExpenses((prev) => [newExpense, ...prev]);
      if (user) {
        safeSetDoc(doc(db, 'expenses', expId), newExpense as unknown as Record<string, unknown>, undefined, OperationType.CREATE, `expenses/${expId}`);
      }
    }

    const updated = {
      ...grn,
      status: 'APPROVED' as const,
      cashExpenseId: createdExpenseId,
    };

    setGrns((prev) => prev.map((g) => (g.id === grnId ? updated : g)));
    if (user) {
      safeSetDoc(doc(db, 'grns', grnId), updated as unknown as Record<string, unknown>, { merge: true }, OperationType.UPDATE, `grns/${grnId}`);
    }
    playSuccessChime();
  };

  const updateGrnPayment = (
    grnId: string,
    details: {
      paymentMethod: GRNPaymentMethod;
      paymentStatus: GRNPaymentStatus;
      affectCashFlow: boolean;
      cashDisbursed?: number;
      paymentReference?: string;
    }
  ) => {
    const grn = grns.find((g) => g.id === grnId);
    if (!grn) return;

    const amount = details.cashDisbursed !== undefined ? details.cashDisbursed : grn.totalAcceptedValue;
    let existingExpenseId = grn.cashExpenseId;

    if (details.affectCashFlow && amount > 0) {
      const expensePaymentMethod: ExpensePaymentMethod =
        details.paymentMethod === 'CASH'
          ? 'CASH'
          : details.paymentMethod === 'CARD'
          ? 'CARD'
          : 'BANK_TRANSFER';

      if (existingExpenseId && expenses.some((e) => e.id === existingExpenseId)) {
        updateExpense(existingExpenseId, {
          amount,
          paymentMethod: expensePaymentMethod,
          referenceNumber: details.paymentReference || grn.supplierInvoiceNumber || grn.grnNumber,
        });
      } else {
        const expId = createUniqueId('exp-grn');
        existingExpenseId = expId;
        const newExpense: Expense = {
          id: expId,
          expenseNumber: `PAY-${grn.grnNumber}`,
          title: `Supplier Goods Received Voucher (GRV ${grn.grnNumber}) - ${grn.supplierName}`,
          category: 'SUPPLIER_INVENTORY_PAYMENT',
          amount,
          date: new Date().toISOString(),
          paymentMethod: expensePaymentMethod,
          paidTo: grn.supplierName,
          referenceNumber: details.paymentReference || grn.supplierInvoiceNumber || grn.grnNumber,
          taxDeductible: true,
          recordedBy: grn.receivedBy,
          notes: `Cashflow outflow movement processed for GRV #${grn.grnNumber}`,
        };
        setExpenses((prev) => [newExpense, ...prev]);
        if (user) {
          safeSetDoc(doc(db, 'expenses', expId), newExpense as unknown as Record<string, unknown>, undefined, OperationType.CREATE, `expenses/${expId}`);
        }
      }
    } else if (!details.affectCashFlow && existingExpenseId) {
      deleteExpense(existingExpenseId);
      existingExpenseId = undefined;
    }

    const updatedGrn: GoodsReceivedNote = {
      ...grn,
      paymentMethod: details.paymentMethod,
      paymentStatus: details.paymentStatus,
      affectCashFlow: details.affectCashFlow,
      cashDisbursed: amount,
      paymentReference: details.paymentReference,
      cashExpenseId: existingExpenseId,
    };

    setGrns((prev) => prev.map((g) => (g.id === grnId ? updatedGrn : g)));
    if (user) {
      safeSetDoc(doc(db, 'grns', grnId), updatedGrn as unknown as Record<string, unknown>, { merge: true }, OperationType.UPDATE, `grns/${grnId}`);
    }
  };

  // Expenses & Cashflow
  const addExpense = (expenseData: Omit<Expense, 'id' | 'expenseNumber'>): Expense => {
    const expenseNumber = `EXP-${new Date().getFullYear()}-${String(expenses.length + 83).padStart(4, '0')}`;
    const id = createUniqueId('exp');
    const newExp: Expense = {
      ...expenseData,
      id,
      expenseNumber,
      shiftId: expenseData.shiftId || activeShift?.id,
    };
    setExpenses((prev) => [newExp, ...prev]);
    if (user) {
      safeSetDoc(doc(db, 'expenses', id), newExp as unknown as Record<string, unknown>, undefined, OperationType.CREATE, `expenses/${id}`);
    }
    return newExp;
  };

  const updateExpense = (id: string, updates: Partial<Expense>) => {
    setExpenses((prev) => prev.map((e) => (e.id === id ? { ...e, ...updates } : e)));
    if (user) {
      safeSetDoc(doc(db, 'expenses', id), updates as Record<string, unknown>, { merge: true }, OperationType.UPDATE, `expenses/${id}`);
    }
  };

  const deleteExpense = (id: string) => {
    setExpenses((prev) => prev.filter((e) => e.id !== id));
    if (user) {
      deleteDoc(doc(db, 'expenses', id)).catch(() => {});
    }
  };

  // Stocktake Audits
  const activeStocktake = stocktakeSessions.find((s) => s.status === 'IN_PROGRESS') || null;

  const startStocktake = (title: string, auditorName: string, scope = 'ALL_STORE'): StocktakeSession => {
    const sessionNumber = `STK-${new Date().getFullYear()}-${String(stocktakeSessions.length + 1).padStart(3, '0')}`;
    const id = createUniqueId('stk');

    const items: StocktakeItem[] = ensureUniqueProducts(products).map((p) => ({
      productId: p.id,
      productName: p.name,
      sku: p.sku,
      barcode: p.barcode,
      systemStock: p.stock,
      countedStock: p.stock, // defaults to system until counted
      varianceQty: 0,
      unitCost: p.costPrice,
      varianceValue: 0,
    }));

    const newSession: StocktakeSession = {
      id,
      sessionNumber,
      title,
      startedAt: new Date().toISOString(),
      status: 'IN_PROGRESS',
      items,
      totalVarianceCount: 0,
      totalVarianceValue: 0,
      auditorName,
      scope,
    };

    setStocktakeSessions((prev) => [newSession, ...prev]);
    if (user) {
      safeSetDoc(doc(db, 'stocktakeSessions', id), newSession as unknown as Record<string, unknown>, undefined, OperationType.CREATE, `stocktakeSessions/${id}`);
    }
    return newSession;
  };

  const recordStocktakeCount = (productId: string, count: number) => {
    if (!activeStocktake) return;

    const updatedItems = activeStocktake.items.map((item) => {
      if (item.productId === productId) {
        const varianceQty = count - item.systemStock;
        const varianceValue = +(varianceQty * item.unitCost).toFixed(2);
        return {
          ...item,
          countedStock: count,
          varianceQty,
          varianceValue,
        };
      }
      return item;
    });

    const totalVarianceCount = updatedItems.reduce((sum, it) => sum + Math.abs(it.varianceQty), 0);
    const totalVarianceValue = +updatedItems.reduce((sum, it) => sum + it.varianceValue, 0).toFixed(2);

    const updatedSession: StocktakeSession = {
      ...activeStocktake,
      items: updatedItems,
      totalVarianceCount,
      totalVarianceValue,
    };

    setStocktakeSessions((prev) =>
      prev.map((s) => (s.id === activeStocktake.id ? updatedSession : s))
    );
    if (user) {
      safeSetDoc(doc(db, 'stocktakeSessions', activeStocktake.id), updatedSession as unknown as Record<string, unknown>, { merge: true }, OperationType.UPDATE, `stocktakeSessions/${activeStocktake.id}`);
    }
  };

  const finaliseStocktake = (sessionId: string): StocktakeSession => {
    const session = stocktakeSessions.find((s) => s.id === sessionId);
    if (!session) throw new Error('Stocktake session not found');

    const now = new Date().toISOString();
    const newMovements: StockMovement[] = [];

    // Reconcile products stock to match counted stock & log variance movements
    setProducts((prev) =>
      prev.map((prod) => {
        const item = session.items.find((si) => si.productId === prod.id);
        if (!item) return prod;
        if (item.varianceQty !== 0) {
          newMovements.push({
            id: createUniqueId(`mov-stk-${prod.id}`),
            productId: prod.id,
            productName: prod.name,
            sku: prod.sku,
            barcode: prod.barcode,
            type: 'STOCKTAKE_AUDIT',
            quantityChange: item.varianceQty,
            previousStock: prod.stock,
            newStock: item.countedStock,
            referenceId: session.sessionNumber,
            referenceType: 'STOCKTAKE',
            timestamp: now,
            notes: `Stocktake reconciliation (${session.sessionNumber})`,
            user: session.auditorName || activeStoreUser.displayName,
          });
        }
        if (user) {
          safeSetDoc(doc(db, 'products', prod.id), { stock: item.countedStock, updatedAt: now }, { merge: true }, OperationType.UPDATE, `products/${prod.id}`);
        }
        return { ...prod, stock: item.countedStock, updatedAt: now };
      })
    );

    if (newMovements.length > 0) {
      setStockMovements((prev) => [...newMovements, ...prev]);
    }

    const completed: StocktakeSession = {
      ...session,
      status: 'COMPLETED',
      completedAt: now,
    };

    setStocktakeSessions((prev) => prev.map((s) => (s.id === sessionId ? completed : s)));
    if (user) {
      safeSetDoc(doc(db, 'stocktakeSessions', sessionId), completed as unknown as Record<string, unknown>, { merge: true }, OperationType.UPDATE, `stocktakeSessions/${sessionId}`);
    }
    playSuccessChime();
    return completed;
  };

  const cancelStocktake = (sessionId: string) => {
    setStocktakeSessions((prev) =>
      prev.map((s) => (s.id === sessionId ? { ...s, status: 'CANCELLED' } : s))
    );
    if (user) {
      safeSetDoc(doc(db, 'stocktakeSessions', sessionId), { status: 'CANCELLED' }, { merge: true }, OperationType.UPDATE, `stocktakeSessions/${sessionId}`);
    }
  };

  // Auth Operations
  const loginWithGoogle = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      console.error('Google Sign In failed:', err);
      throw err;
    }
  };

  const loginWithEmail = async (email: string, pass: string) => {
    try {
      await signInWithEmailAndPassword(auth, email, pass);
    } catch (err) {
      console.error('Email Sign In failed:', err);
      throw err;
    }
  };

  const registerWithEmail = async (email: string, pass: string, name?: string) => {
    try {
      const res = await createUserWithEmailAndPassword(auth, email, pass);
      if (name && res.user) {
        await updateProfile(res.user, { displayName: name });
      }
    } catch (err) {
      console.error('Email Registration failed:', err);
      throw err;
    }
  };

  const logout = async () => {
    try {
      await fbSignOut(auth);
    } catch (err) {
      console.error('Sign Out failed:', err);
    }
  };

  // Store Users & RBAC Permission Management
  const hasPermission = (perm: keyof UserPermissions): boolean => {
    if (!activeStoreUser) return false;
    return !!activeStoreUser.permissions?.[perm];
  };

  const switchStoreUser = (userId: string) => {
    const found = storeUsers.find((u) => u.id === userId && u.status === 'ACTIVE');
    if (found) {
      setActiveStoreUserId(found.id);
      const updated = { ...found, lastLogin: new Date().toISOString() };
      setStoreUsers((prev) => prev.map((u) => (u.id === found.id ? updated : u)));
      if (user) {
        safeSetDoc(doc(db, 'storeUsers', found.id), { lastLogin: updated.lastLogin }, { merge: true }, OperationType.UPDATE, `storeUsers/${found.id}`);
      }
      playSuccessChime();
    }
  };

  const switchStoreUserByPin = (pin: string): StoreUser | null => {
    const matched = storeUsers.find((u) => u.pin === pin.trim() && u.status === 'ACTIVE');
    if (!matched) return null;
    switchStoreUser(matched.id);
    return matched;
  };

  const addStoreUser = (data: {
    displayName: string;
    pin: string;
    role: AccessLevel;
    permissions?: UserPermissions;
    email?: string;
    phone?: string;
    employeeCode?: string;
    notes?: string;
  }): StoreUser => {
    const id = createUniqueId('user');
    const cleanName = data.displayName.trim();
    const fallbackEmail = `${cleanName.toLowerCase().replace(/[^a-z0-9]/g, '.')}@retailos.store`;
    const newUser: StoreUser = {
      id,
      displayName: cleanName,
      pin: data.pin.trim(),
      role: data.role,
      permissions: data.permissions ? { ...data.permissions } : { ...ROLE_DEFINITIONS[data.role].permissions },
      email: data.email?.trim() || fallbackEmail,
      phone: data.phone?.trim(),
      employeeCode: data.employeeCode?.trim() || `EMP-${String(storeUsers.length + 1).padStart(3, '0')}`,
      status: 'ACTIVE',
      createdAt: new Date().toISOString(),
      createdBy: activeStoreUser.displayName,
      notes: data.notes?.trim(),
    };
    setStoreUsers((prev) => [...prev, newUser]);
    if (user) {
      safeSetDoc(doc(db, 'storeUsers', id), newUser as unknown as Record<string, unknown>, undefined, OperationType.CREATE, `storeUsers/${id}`);
    }
    playSuccessChime();
    return newUser;
  };

  const updateStoreUser = (id: string, updates: Partial<StoreUser>) => {
    const updatedAt = new Date().toISOString();
    setStoreUsers((prev) =>
      prev.map((u) => (u.id === id ? { ...u, ...updates, updatedAt } : u))
    );
    if (user) {
      safeSetDoc(doc(db, 'storeUsers', id), { ...updates, updatedAt } as Record<string, unknown>, { merge: true }, OperationType.UPDATE, `storeUsers/${id}`);
    }
  };

  const deleteStoreUser = (id: string) => {
    if (id === activeStoreUser.id) return; // Prevent deleting currently signed-in user
    setStoreUsers((prev) => prev.filter((u) => u.id !== id));
    if (user) {
      deleteDoc(doc(db, 'storeUsers', id)).catch(() => {});
    }
  };

  // Start of Day & End of Day Z-Read Shift Operations
  const computeShiftMetrics = (shift: ShiftSession): ShiftSession => {
    if (shift.status === 'APPROVED') {
      return shift;
    }

    const startTime = new Date(shift.startedAt).getTime();
    const endTime = shift.submittedAt ? new Date(shift.submittedAt).getTime() : Date.now() + 60000;

    // Transactions during this shift
    const shiftTxs = transactions.filter((t) => {
      if (t.shiftId) return t.shiftId === shift.id;
      const ts = new Date(t.timestamp).getTime();
      return ts >= startTime && ts <= endTime;
    });

    // Expenses during this shift
    const shiftExpenses = expenses.filter((e) => {
      if (e.shiftId) return e.shiftId === shift.id;
      const ts = new Date(e.date).getTime();
      return ts >= startTime && ts <= endTime;
    });

    let cashSales = 0;
    let ecoCashSales = 0;
    let cardSales = 0;
    let bankSales = 0;
    let creditSales = 0;
    let checkSales = 0;

    let cashRefunds = 0;
    let ecoCashRefunds = 0;
    let cardRefunds = 0;
    let totalRefunds = 0;

    let transactionCount = 0;
    let refundCount = 0;

    shiftTxs.forEach((tx) => {
      const isRefund = tx.type === 'REFUND';
      if (isRefund) {
        refundCount += 1;
        totalRefunds += tx.total;
      } else {
        transactionCount += 1;
      }

      if (tx.paymentMethod === 'SPLIT' && tx.splitDetails && tx.splitDetails.length > 0) {
        tx.splitDetails.forEach((s) => {
          const amt = Number(s.amount) || 0;
          if (isRefund) {
            if (s.method === 'CASH') cashRefunds += amt;
            else if (s.method === 'MOBILE_PAY') ecoCashRefunds += amt;
            else if (s.method === 'CARD') cardRefunds += amt;
          } else {
            if (s.method === 'CASH') cashSales += amt;
            else if (s.method === 'MOBILE_PAY') ecoCashSales += amt;
            else if (s.method === 'CARD') cardSales += amt;
            else if (s.method === 'BANK_TRANSFER') bankSales += amt;
            else if (s.method === 'STORE_CREDIT') creditSales += amt;
            else if (s.method === 'CHECK') checkSales += amt;
          }
        });
      } else {
        const amt = tx.total;
        if (isRefund) {
          if (tx.paymentMethod === 'CASH') cashRefunds += amt;
          else if (tx.paymentMethod === 'MOBILE_PAY') ecoCashRefunds += amt;
          else if (tx.paymentMethod === 'CARD') cardRefunds += amt;
        } else {
          if (tx.paymentMethod === 'CASH') cashSales += amt;
          else if (tx.paymentMethod === 'MOBILE_PAY') ecoCashSales += amt;
          else if (tx.paymentMethod === 'CARD') cardSales += amt;
          else if (tx.paymentMethod === 'BANK_TRANSFER') bankSales += amt;
          else if (tx.paymentMethod === 'STORE_CREDIT') creditSales += amt;
          else if (tx.paymentMethod === 'CHECK') checkSales += amt;
        }
      }
    });

    let cashExpenses = 0;
    let bankExpenses = 0;
    shiftExpenses.forEach((exp) => {
      if (exp.paymentMethod === 'CASH') cashExpenses += exp.amount;
      else if (exp.paymentMethod === 'BANK_TRANSFER' || exp.paymentMethod === 'DIRECT_DEBIT') {
        bankExpenses += exp.amount;
      }
    });

    const expectedCash = +(shift.openingCashFloat + cashSales - cashRefunds - cashExpenses).toFixed(2);
    const expectedEcoCash = +(shift.openingEcoCash + ecoCashSales - ecoCashRefunds).toFixed(2);
    const expectedCard = +(shift.openingCard + cardSales - cardRefunds).toFixed(2);
    const expectedBank = +(shift.openingBank + bankSales - bankExpenses).toFixed(2);
    const totalGrossSales = +(
      cashSales +
      ecoCashSales +
      cardSales +
      bankSales +
      creditSales +
      checkSales
    ).toFixed(2);

    return {
      ...shift,
      cashSales: +cashSales.toFixed(2),
      cashRefunds: +cashRefunds.toFixed(2),
      cashExpenses: +cashExpenses.toFixed(2),
      expectedCash,
      ecoCashSales: +ecoCashSales.toFixed(2),
      ecoCashRefunds: +ecoCashRefunds.toFixed(2),
      expectedEcoCash,
      cardSales: +cardSales.toFixed(2),
      cardRefunds: +cardRefunds.toFixed(2),
      expectedCard,
      bankSales: +bankSales.toFixed(2),
      bankExpenses: +bankExpenses.toFixed(2),
      expectedBank,
      creditSales: +creditSales.toFixed(2),
      checkSales: +checkSales.toFixed(2),
      totalGrossSales,
      totalRefunds: +totalRefunds.toFixed(2),
      transactionCount,
      refundCount,
    };
  };

  const startShift = (data: {
    tillName: string;
    openingCashFloat: number;
    openingEcoCash: number;
    openingCard: number;
    openingBank: number;
  }): ShiftSession => {
    if (pendingZReadShift) {
      throw new Error(
        `Cannot open a new shift: Z-Read ${pendingZReadShift.shiftNumber} is still awaiting Manager Approval.`
      );
    }
    if (activeShift) {
      throw new Error(`Shift ${activeShift.shiftNumber} is already open on ${activeShift.tillName}.`);
    }

    const id = createUniqueId('shift');
    const shiftNumber = `ZRD-${new Date().getFullYear()}-${String(shifts.length + 1).padStart(4, '0')}`;

    const newShift: ShiftSession = {
      id,
      shiftNumber,
      tillName: data.tillName.trim() || 'Till 1 - Main Counter',
      cashierId: activeStoreUser.id,
      cashierName: activeStoreUser.displayName,
      status: 'OPEN',
      startedAt: new Date().toISOString(),
      openingCashFloat: +data.openingCashFloat.toFixed(2),
      openingEcoCash: +data.openingEcoCash.toFixed(2),
      openingCard: +data.openingCard.toFixed(2),
      openingBank: +data.openingBank.toFixed(2),
      cashSales: 0,
      cashRefunds: 0,
      cashExpenses: 0,
      expectedCash: +data.openingCashFloat.toFixed(2),
      ecoCashSales: 0,
      ecoCashRefunds: 0,
      expectedEcoCash: +data.openingEcoCash.toFixed(2),
      cardSales: 0,
      cardRefunds: 0,
      expectedCard: +data.openingCard.toFixed(2),
      bankSales: 0,
      bankExpenses: 0,
      expectedBank: +data.openingBank.toFixed(2),
      creditSales: 0,
      checkSales: 0,
      totalGrossSales: 0,
      totalRefunds: 0,
      transactionCount: 0,
      refundCount: 0,
    };

    setShifts((prev) => [newShift, ...prev]);
    if (user) {
      safeSetDoc(doc(db, 'shifts', id), newShift as unknown as Record<string, unknown>, undefined, OperationType.CREATE, `shifts/${id}`);
    }
    playDrawerSound();
    playSuccessChime();
    return newShift;
  };

  const submitEndOfDayZRead = (data: {
    shiftId: string;
    countedCashAtHand: number;
    actualEcoCash: number;
    actualCard: number;
    actualBank: number;
    cashierNotes?: string;
  }): ShiftSession => {
    const rawShift = shifts.find((s) => s.id === data.shiftId);
    if (!rawShift) throw new Error('Shift session not found');

    const calculated = computeShiftMetrics(rawShift);

    const cashVariance = +(data.countedCashAtHand - calculated.expectedCash).toFixed(2);
    const ecoCashVariance = +(data.actualEcoCash - calculated.expectedEcoCash).toFixed(2);
    const cardVariance = +(data.actualCard - calculated.expectedCard).toFixed(2);
    const bankVariance = +(data.actualBank - calculated.expectedBank).toFixed(2);
    const totalVariance = +(cashVariance + ecoCashVariance + cardVariance + bankVariance).toFixed(2);

    const submittedShift: ShiftSession = {
      ...calculated,
      status: 'PENDING_APPROVAL',
      submittedAt: new Date().toISOString(),
      countedCashAtHand: +data.countedCashAtHand.toFixed(2),
      actualEcoCash: +data.actualEcoCash.toFixed(2),
      actualCard: +data.actualCard.toFixed(2),
      actualBank: +data.actualBank.toFixed(2),
      cashVariance,
      ecoCashVariance,
      cardVariance,
      bankVariance,
      totalVariance,
      cashierNotes: data.cashierNotes?.trim(),
    };

    setShifts((prev) => prev.map((s) => (s.id === data.shiftId ? submittedShift : s)));
    if (user) {
      safeSetDoc(doc(db, 'shifts', data.shiftId), submittedShift as unknown as Record<string, unknown>, { merge: true }, OperationType.UPDATE, `shifts/${data.shiftId}`);
    }
    playSuccessChime();
    return submittedShift;
  };

  const approveZRead = (data: {
    shiftId: string;
    managerPin?: string;
    managerNotes?: string;
  }): ShiftSession => {
    const shift = shifts.find((s) => s.id === data.shiftId);
    if (!shift) throw new Error('Z-Read shift not found');

    // Verify Manager/Admin permission either from current user or entered Manager PIN
    let approver: StoreUser | undefined;
    if (data.managerPin && data.managerPin.trim()) {
      approver = storeUsers.find(
        (u) =>
          u.pin === data.managerPin!.trim() &&
          u.status === 'ACTIVE' &&
          (u.role === 'ADMIN' || u.role === 'MANAGER')
      );
      if (!approver) {
        throw new Error('Invalid Manager or Admin PIN. Approval denied.');
      }
    } else if (activeStoreUser.role === 'ADMIN' || activeStoreUser.role === 'MANAGER') {
      approver = activeStoreUser;
    } else {
      throw new Error('Manager or Admin authorization PIN is required to approve a Z-Read.');
    }

    const approvedShift: ShiftSession = {
      ...shift,
      status: 'APPROVED',
      approvedAt: new Date().toISOString(),
      approvedBy: approver.displayName,
      approvedById: approver.id,
      managerNotes: data.managerNotes?.trim(),
    };

    setShifts((prev) => prev.map((s) => (s.id === data.shiftId ? approvedShift : s)));
    if (user) {
      safeSetDoc(doc(db, 'shifts', data.shiftId), approvedShift as unknown as Record<string, unknown>, { merge: true }, OperationType.UPDATE, `shifts/${data.shiftId}`);
    }
    playSuccessChime();
    return approvedShift;
  };

  // Refunds processing
  const processRefund = (data: {
    originalTxId?: string;
    amount: number;
    paymentMethod: PaymentMethod;
    reason: string;
    items?: { productId: string; productName: string; quantity: number; unitPrice: number; total: number }[];
  }): Transaction => {
    if (!hasPermission('canRefund')) {
      throw new Error('Access Denied: You do not have permission to process refunds.');
    }

    const id = createUniqueId('ref');
    const receiptNumber = `REF-${new Date().getFullYear()}-${String(transactions.length + 101).padStart(4, '0')}`;

    const refundTx: Transaction = {
      id,
      receiptNumber,
      items: data.items || [],
      subtotal: +data.amount.toFixed(2),
      tax: 0,
      discount: 0,
      total: +data.amount.toFixed(2),
      paymentMethod: data.paymentMethod,
      paymentProvider: `Refund (${data.paymentMethod})`,
      paymentReference: data.originalTxId || 'MANUAL-REFUND',
      timestamp: new Date().toISOString(),
      cashierName: activeStoreUser.displayName,
      deviceId: currentDeviceId,
      type: 'REFUND',
      refundedFromTxId: data.originalTxId,
      refundReason: data.reason,
      shiftId: activeShift?.id,
    };

    // Restore stock for refunded items if provided
    if (data.items && data.items.length > 0) {
      const movements: StockMovement[] = [];
      setProducts((prev) =>
        prev.map((prod) => {
          const item = data.items!.find((it) => it.productId === prod.id);
          if (!item) return prod;
          const newStock = prod.stock + item.quantity;
          movements.push({
            id: createUniqueId(`mov-${prod.id}`),
            productId: prod.id,
            productName: prod.name,
            sku: prod.sku,
            barcode: prod.barcode,
            type: 'ADJUSTMENT_ADD',
            quantityChange: item.quantity,
            previousStock: prod.stock,
            newStock,
            referenceId: receiptNumber,
            referenceType: 'TRANSACTION',
            timestamp: new Date().toISOString(),
            notes: `Customer refund return: ${data.reason}`,
            user: activeStoreUser.displayName,
          });
          if (user) {
            safeSetDoc(doc(db, 'products', prod.id), { stock: newStock }, { merge: true }, OperationType.UPDATE, `products/${prod.id}`);
          }
          return { ...prod, stock: newStock };
        })
      );
      if (movements.length > 0) {
        setStockMovements((prev) => [...movements, ...prev]);
      }
    }

    setTransactions((prev) => [refundTx, ...prev]);
    if (user) {
      safeSetDoc(doc(db, 'transactions', id), refundTx as unknown as Record<string, unknown>, undefined, OperationType.CREATE, `transactions/${id}`);
    }
    playDrawerSound();
    playSuccessChime();
    return refundTx;
  };

  const resetToSampleData = () => {
    setProducts(INITIAL_PRODUCTS);
    setSuppliers(INITIAL_SUPPLIERS);
    setPurchaseOrders(INITIAL_PURCHASE_ORDERS);
    setGrns(INITIAL_GRNS);
    setExpenses(INITIAL_EXPENSES);
    setTransactions(INITIAL_TRANSACTIONS);
    setCustomers(INITIAL_CUSTOMERS);
    setCustomerDeposits(INITIAL_CUSTOMER_DEPOSITS);
    setStoreUsers(INITIAL_STORE_USERS);
    setActiveStoreUserId('user-admin-01');
    setShifts([]);
    setStockMovements([]);
    setStocktakeSessions([]);
    setCart([]);
    setExchangeRates(DEFAULT_EXCHANGE_RATES);
    setSelectedCurrency('USD');
    localStorage.clear();
    setSubscriptionLevelState(1);
    playSuccessChime();
  };

  return (
    <RetailContext.Provider
      value={{
        products,
        addProduct,
        updateProduct,
        deleteProduct,
        subscriptionLevel,
        setSubscriptionLevel,
        isProductLimitReached,
        cart,
        addToCart,
        updateCartQuantity,
        removeFromCart,
        clearCart,
        processTransaction,
        suppliers,
        addSupplier,
        purchaseOrders,
        createPurchaseOrder,
        updatePurchaseOrder,
        grns,
        createGRN,
        approveGRN,
        updateGrnPayment,
        expenses,
        addExpense,
        updateExpense,
        deleteExpense,
        customers,
        addCustomer,
        updateCustomer,
        deleteCustomer,
        customerDeposits,
        receiveAdvanceCash,
        transactions,
        stockMovements,
        stocktakeSessions,
        activeStocktake,
        startStocktake,
        recordStocktakeCount,
        finaliseStocktake,
        cancelStocktake,
        exchangeRates,
        selectedCurrency,
        setSelectedCurrency,
        updateExchangeRate,
        convertAmount,
        formatCurrency,
        storeUsers,
        activeStoreUser,
        switchStoreUser,
        switchStoreUserByPin,
        addStoreUser,
        updateStoreUser,
        deleteStoreUser,
        hasPermission,
        shifts,
        activeShift,
        pendingZReadShift,
        startShift,
        computeShiftMetrics,
        submitEndOfDayZRead,
        approveZRead,
        processRefund,
        user,
        authLoading,
        loginWithGoogle,
        loginWithEmail,
        registerWithEmail,
        logout,
        connectedDevices,
        currentDeviceId,
        currentDeviceName,
        updateCurrentDeviceName,
        isCloudSynced,
        resetToSampleData,
      }}
    >
      {children}
    </RetailContext.Provider>
  );
};

export const useRetail = () => {
  const context = useContext(RetailContext);
  if (!context) {
    throw new Error('useRetail must be used within a RetailProvider');
  }
  return context;
};
