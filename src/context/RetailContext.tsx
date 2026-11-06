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
} from '../types';
import {
  INITIAL_PRODUCTS,
  INITIAL_SUPPLIERS,
  INITIAL_PURCHASE_ORDERS,
  INITIAL_GRNS,
  INITIAL_EXPENSES,
  INITIAL_TRANSACTIONS,
} from '../data/initialData';
import {
  collection,
  doc,
  setDoc,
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
    cashierName?: string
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

  // Demo state
  resetToSampleData: () => void;
}

const RetailContext = createContext<RetailContextType | undefined>(undefined);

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
      setDoc(doc(db, 'settings', 'subscription'), { level, updatedAt: new Date().toISOString() }, { merge: true }).catch(() => {});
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
    const saved = localStorage.getItem('retailos_products');
    return saved ? JSON.parse(saved) : INITIAL_PRODUCTS;
  });

  const [suppliers, setSuppliers] = useState<Supplier[]>(() => {
    const saved = localStorage.getItem('retailos_suppliers');
    return saved ? JSON.parse(saved) : INITIAL_SUPPLIERS;
  });

  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>(() => {
    const saved = localStorage.getItem('retailos_pos');
    return saved ? JSON.parse(saved) : INITIAL_PURCHASE_ORDERS;
  });

  const [grns, setGrns] = useState<GoodsReceivedNote[]>(() => {
    const saved = localStorage.getItem('retailos_grns');
    return saved ? JSON.parse(saved) : INITIAL_GRNS;
  });

  const [expenses, setExpenses] = useState<Expense[]>(() => {
    const saved = localStorage.getItem('retailos_expenses');
    return saved ? JSON.parse(saved) : INITIAL_EXPENSES;
  });

  const [transactions, setTransactions] = useState<Transaction[]>(() => {
    const saved = localStorage.getItem('retailos_transactions');
    return saved ? JSON.parse(saved) : INITIAL_TRANSACTIONS;
  });

  const [stockMovements, setStockMovements] = useState<StockMovement[]>(() => {
    const saved = localStorage.getItem('retailos_movements');
    return saved ? JSON.parse(saved) : [];
  });

  const [stocktakeSessions, setStocktakeSessions] = useState<StocktakeSession[]>(() => {
    const saved = localStorage.getItem('retailos_stocktakes');
    return saved ? JSON.parse(saved) : [];
  });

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

    const unsubProducts = onSnapshot(collection(db, 'products'), (snapshot) => {
      if (!snapshot.empty) {
        const loaded: Product[] = [];
        snapshot.forEach((docSnap) => loaded.push(docSnap.data() as Product));
        setProducts(loaded);
      }
    });

    const unsubSuppliers = onSnapshot(collection(db, 'suppliers'), (snapshot) => {
      if (!snapshot.empty) {
        const loaded: Supplier[] = [];
        snapshot.forEach((docSnap) => loaded.push(docSnap.data() as Supplier));
        setSuppliers(loaded);
      }
    });

    const unsubPOs = onSnapshot(collection(db, 'purchaseOrders'), (snapshot) => {
      if (!snapshot.empty) {
        const loaded: PurchaseOrder[] = [];
        snapshot.forEach((docSnap) => loaded.push(docSnap.data() as PurchaseOrder));
        setPurchaseOrders(loaded);
      }
    });

    const unsubGRNs = onSnapshot(collection(db, 'grns'), (snapshot) => {
      if (!snapshot.empty) {
        const loaded: GoodsReceivedNote[] = [];
        snapshot.forEach((docSnap) => loaded.push(docSnap.data() as GoodsReceivedNote));
        setGrns(loaded);
      }
    });

    const unsubExpenses = onSnapshot(collection(db, 'expenses'), (snapshot) => {
      if (!snapshot.empty) {
        const loaded: Expense[] = [];
        snapshot.forEach((docSnap) => loaded.push(docSnap.data() as Expense));
        setExpenses(loaded);
      }
    });

    const unsubTransactions = onSnapshot(collection(db, 'transactions'), (snapshot) => {
      if (!snapshot.empty) {
        const loaded: Transaction[] = [];
        snapshot.forEach((docSnap) => loaded.push(docSnap.data() as Transaction));
        setTransactions(loaded);
      }
    });

    const unsubDevices = onSnapshot(collection(db, 'devices'), (snapshot) => {
      const loaded: ConnectedDevice[] = [];
      snapshot.forEach((docSnap) => loaded.push(docSnap.data() as ConnectedDevice));
      setConnectedDevices(loaded);
    });

    return () => {
      unsubProducts();
      unsubSuppliers();
      unsubPOs();
      unsubGRNs();
      unsubExpenses();
      unsubTransactions();
      unsubDevices();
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

    setDoc(doc(db, 'devices', currentDeviceId), deviceRecord).catch(() => {});

    const interval = setInterval(() => {
      setDoc(doc(db, 'devices', currentDeviceId), {
        ...deviceRecord,
        lastSeen: new Date().toISOString(),
      }, { merge: true }).catch(() => {});
    }, 45000);

    return () => clearInterval(interval);
  }, [user, currentDeviceId, currentDeviceName]);

  const updateCurrentDeviceName = (name: string) => {
    setCurrentDeviceName(name);
    localStorage.setItem('retailos_device_name', name);
    if (user) {
      setDoc(doc(db, 'devices', currentDeviceId), { name }, { merge: true }).catch(() => {});
    }
  };

  // Subscription Product Limit Check
  const currentPlan = SUBSCRIPTION_PLANS[subscriptionLevel];
  const isProductLimitReached = products.length >= currentPlan.productLimit;

  // Product Operations
  const addProduct = (prodData: Omit<Product, 'id'> & { id?: string }): boolean => {
    if (products.length >= currentPlan.productLimit) {
      return false;
    }

    const id = prodData.id || `prod-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
    const newProduct: Product = {
      ...prodData,
      id,
      updatedAt: new Date().toISOString(),
    };

    setProducts((prev) => [newProduct, ...prev]);

    if (user) {
      setDoc(doc(db, 'products', id), newProduct).catch((err) =>
        handleFirestoreError(err, OperationType.CREATE, `products/${id}`)
      );
    }
    return true;
  };

  const updateProduct = (id: string, updates: Partial<Product>) => {
    setProducts((prev) =>
      prev.map((p) => (p.id === id ? { ...p, ...updates, updatedAt: new Date().toISOString() } : p))
    );

    if (user) {
      setDoc(doc(db, 'products', id), { ...updates, updatedAt: new Date().toISOString() }, { merge: true }).catch((err) =>
        handleFirestoreError(err, OperationType.UPDATE, `products/${id}`)
      );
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
    setCart((prev) => {
      const existing = prev.find((item) => item.product.id === product.id);
      if (existing) {
        return prev.map((item) =>
          item.product.id === product.id
            ? {
                ...item,
                quantity: item.quantity + quantity,
                total: +( (item.quantity + quantity) * item.unitPrice ).toFixed(2),
              }
            : item
        );
      }
      return [
        ...prev,
        {
          product,
          quantity,
          unitPrice: product.sellingPrice,
          total: +(quantity * product.sellingPrice).toFixed(2),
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
    cashierName = 'Alex Rivera'
  ): Transaction => {
    const subtotal = cart.reduce((sum, item) => sum + item.total, 0);
    const discount = +(subtotal * (discountPercent / 100)).toFixed(2);
    const taxableAmount = subtotal - discount;
    const tax = +(taxableAmount * 0.08).toFixed(2); // 8% sales tax
    const total = +(taxableAmount + tax).toFixed(2);
    const changeDue = cashTendered && cashTendered > total ? +(cashTendered - total).toFixed(2) : 0;

    const receiptNumber = `RCP-${new Date().getFullYear()}-${String(transactions.length + 1051).padStart(4, '0')}`;
    const id = `tx-${Date.now()}`;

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
      cashTendered,
      changeDue,
      timestamp: new Date().toISOString(),
      cashierName,
      deviceId: currentDeviceId,
    };

    // Update product stock and log movements
    const movements: StockMovement[] = [];
    setProducts((prev) =>
      prev.map((prod) => {
        const cartItem = cart.find((it) => it.product.id === prod.id);
        if (!cartItem) return prod;

        const newStock = Math.max(0, prod.stock - cartItem.quantity);
        movements.push({
          id: `mov-${Date.now()}-${prod.id}`,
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
          setDoc(doc(db, 'products', prod.id), { stock: newStock }, { merge: true }).catch(() => {});
        }

        return { ...prod, stock: newStock };
      })
    );

    setTransactions((prev) => [newTx, ...prev]);
    if (movements.length > 0) {
      setStockMovements((prev) => [...movements, ...prev]);
    }

    if (user) {
      setDoc(doc(db, 'transactions', id), newTx).catch((err) =>
        handleFirestoreError(err, OperationType.CREATE, `transactions/${id}`)
      );
    }

    clearCart();
    playDrawerSound();
    return newTx;
  };

  // Suppliers & Purchase Orders
  const addSupplier = (supplierData: Omit<Supplier, 'id'>): Supplier => {
    const id = `sup-${Date.now()}`;
    const newSup: Supplier = { ...supplierData, id };
    setSuppliers((prev) => [...prev, newSup]);
    if (user) {
      setDoc(doc(db, 'suppliers', id), newSup).catch(() => {});
    }
    return newSup;
  };

  const createPurchaseOrder = (poData: Omit<PurchaseOrder, 'id' | 'poNumber'>): PurchaseOrder => {
    const poNumber = `PO-${new Date().getFullYear()}-${String(purchaseOrders.length + 44).padStart(4, '0')}`;
    const id = `po-${Date.now()}`;
    const newPo: PurchaseOrder = { ...poData, id, poNumber };
    setPurchaseOrders((prev) => [newPo, ...prev]);
    if (user) {
      setDoc(doc(db, 'purchaseOrders', id), newPo).catch(() => {});
    }
    return newPo;
  };

  const updatePurchaseOrder = (poId: string, updates: Partial<PurchaseOrder>) => {
    setPurchaseOrders((prev) =>
      prev.map((po) => (po.id === poId ? { ...po, ...updates } : po))
    );
    if (user) {
      setDoc(doc(db, 'purchaseOrders', poId), updates, { merge: true }).catch(() => {});
    }
  };

  // GRV / GRN with Cash Movement Affecting Cashflow Balance
  const createGRN = (grnData: Omit<GoodsReceivedNote, 'id' | 'grnNumber'>): GoodsReceivedNote => {
    const grnNumber = `GRN-${new Date().getFullYear()}-${String(grns.length + 39).padStart(4, '0')}`;
    const grnId = `grn-${Date.now()}`;

    const isCashSettled = grnData.affectCashFlow ?? (grnData.paymentMethod !== 'CREDIT_TERMS' && grnData.paymentStatus === 'PAID');
    const paymentAmount = grnData.cashDisbursed !== undefined ? grnData.cashDisbursed : grnData.totalAcceptedValue;

    let createdExpenseId: string | undefined = undefined;

    // Record cashflow outflow if settled via cash/card/bank
    if (isCashSettled && paymentAmount > 0) {
      const expId = `exp-grn-${Date.now()}`;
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
        setDoc(doc(db, 'expenses', expId), newExpense).catch(() => {});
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
          setDoc(doc(db, 'products', prod.id), { stock: newStock, costPrice: item.unitCost, sellingPrice: updatedPrice }, { merge: true }).catch(() => {});
        }

        return { ...prod, stock: newStock, costPrice: item.unitCost, sellingPrice: updatedPrice };
      })
    );

    if (newGRN.poId) {
      updatePurchaseOrder(newGRN.poId, { status: 'FULFILLED' });
    }

    if (user) {
      setDoc(doc(db, 'grns', grnId), newGRN).catch(() => {});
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
      const expId = `exp-grn-${Date.now()}`;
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
        setDoc(doc(db, 'expenses', expId), newExpense).catch(() => {});
      }
    }

    const updated = {
      ...grn,
      status: 'APPROVED' as const,
      cashExpenseId: createdExpenseId,
    };

    setGrns((prev) => prev.map((g) => (g.id === grnId ? updated : g)));
    if (user) {
      setDoc(doc(db, 'grns', grnId), updated, { merge: true }).catch(() => {});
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
        const expId = `exp-grn-${Date.now()}`;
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
          setDoc(doc(db, 'expenses', expId), newExpense).catch(() => {});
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
      setDoc(doc(db, 'grns', grnId), updatedGrn, { merge: true }).catch(() => {});
    }
  };

  // Expenses & Cashflow
  const addExpense = (expenseData: Omit<Expense, 'id' | 'expenseNumber'>): Expense => {
    const expenseNumber = `EXP-${new Date().getFullYear()}-${String(expenses.length + 83).padStart(4, '0')}`;
    const id = `exp-${Date.now()}`;
    const newExp: Expense = { ...expenseData, id, expenseNumber };
    setExpenses((prev) => [newExp, ...prev]);
    if (user) {
      setDoc(doc(db, 'expenses', id), newExp).catch(() => {});
    }
    return newExp;
  };

  const updateExpense = (id: string, updates: Partial<Expense>) => {
    setExpenses((prev) => prev.map((e) => (e.id === id ? { ...e, ...updates } : e)));
    if (user) {
      setDoc(doc(db, 'expenses', id), updates, { merge: true }).catch(() => {});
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
    const id = `stk-${Date.now()}`;

    const items: StocktakeItem[] = products.map((p) => ({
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
      setDoc(doc(db, 'stocktakeSessions', id), newSession).catch(() => {});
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
      setDoc(doc(db, 'stocktakeSessions', activeStocktake.id), updatedSession, { merge: true }).catch(() => {});
    }
  };

  const finaliseStocktake = (sessionId: string): StocktakeSession => {
    const session = stocktakeSessions.find((s) => s.id === sessionId);
    if (!session) throw new Error('Stocktake session not found');

    // Reconcile products stock to match counted stock
    setProducts((prev) =>
      prev.map((prod) => {
        const item = session.items.find((si) => si.productId === prod.id);
        if (!item) return prod;
        if (user) {
          setDoc(doc(db, 'products', prod.id), { stock: item.countedStock }, { merge: true }).catch(() => {});
        }
        return { ...prod, stock: item.countedStock };
      })
    );

    const completed: StocktakeSession = {
      ...session,
      status: 'COMPLETED',
      completedAt: new Date().toISOString(),
    };

    setStocktakeSessions((prev) => prev.map((s) => (s.id === sessionId ? completed : s)));
    if (user) {
      setDoc(doc(db, 'stocktakeSessions', sessionId), completed, { merge: true }).catch(() => {});
    }
    playSuccessChime();
    return completed;
  };

  const cancelStocktake = (sessionId: string) => {
    setStocktakeSessions((prev) =>
      prev.map((s) => (s.id === sessionId ? { ...s, status: 'CANCELLED' } : s))
    );
    if (user) {
      setDoc(doc(db, 'stocktakeSessions', sessionId), { status: 'CANCELLED' }, { merge: true }).catch(() => {});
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

  const resetToSampleData = () => {
    setProducts(INITIAL_PRODUCTS);
    setSuppliers(INITIAL_SUPPLIERS);
    setPurchaseOrders(INITIAL_PURCHASE_ORDERS);
    setGrns(INITIAL_GRNS);
    setExpenses(INITIAL_EXPENSES);
    setTransactions(INITIAL_TRANSACTIONS);
    setStockMovements([]);
    setStocktakeSessions([]);
    setCart([]);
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
        transactions,
        stockMovements,
        stocktakeSessions,
        activeStocktake,
        startStocktake,
        recordStocktakeCount,
        finaliseStocktake,
        cancelStocktake,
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
