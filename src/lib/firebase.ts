import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut as fbSignOut,
  onAuthStateChanged,
  User,
} from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  setLogLevel,
  doc,
  collection,
  deleteDoc,
  getDoc,
  getDocs,
  getDocFromServer,
  onSnapshot,
  query,
  setDoc,
  where,
  writeBatch,
  Unsubscribe,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  Customer,
  CustomerTransaction,
  Department,
  ExpenseCode,
  ExpenseRecord,
  GrnRecord,
  HeldDiscountSale,
  Product,
  Promotion,
  PurchaseOrder,
  Quotation,
  Sale,
  ShiftSession,
  ShopProfile,
  StaffUser,
  StockAdjustment,
  StockwalkReport,
  SubscriptionState,
  Supplier,
  SupplierTransaction,
  TillRegister,
} from '../types/retail';
import { resolveUniqueReceiptNumber } from '../utils/receiptNumbering';

setLogLevel('silent');

const isNewApp = getApps().length === 0;
const app = isNewApp ? initializeApp(firebaseConfig) : getApps()[0];

export const db = isNewApp
  ? initializeFirestore(
      app,
      {
        experimentalForceLongPolling: true,
        experimentalLongPollingOptions: { timeoutSeconds: 5 },
        ignoreUndefinedProperties: true,
      },
      firebaseConfig.firestoreDatabaseId
    )
  : getFirestore(app, firebaseConfig.firestoreDatabaseId);

export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
export { signInWithPopup, fbSignOut, onAuthStateChanged };
export type { User };

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function generateShopCode(shopName: string): string {
  const alpha = shopName
    .toUpperCase()
    .replace(/[^A-Z]/g, '')
    .slice(0, 4);
  const prefix = (alpha + 'MUSO').slice(0, 4);
  const num = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-${num}`;
}

export function generateShopId(shopName: string): string {
  const slug = shopName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24) || 'shop';
  const suffix = Math.random().toString(36).slice(2, 8);
  return `shop-${slug}-${suffix}`;
}

export function normalizeShopCode(code: string): string {
  return code
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9\-]/g, '');
}

export async function hashPinForInvite(pin: string, shopCode: string): Promise<string> {
  const input = `${normalizeShopCode(shopCode)}:${pin.trim()}`;
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const encoded = new TextEncoder().encode(input);
      const buf = await crypto.subtle.digest('SHA-256', encoded);
      return Array.from(new Uint8Array(buf))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
  } catch {
    // fallback below
  }
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `pin-${(h >>> 0).toString(16).padStart(8, '0')}`;
}

export function sanitizeForFirestore<T>(obj: T): T {
  if (obj === null || obj === undefined) return obj;
  if (Array.isArray(obj)) {
    return obj.map((item) => sanitizeForFirestore(item)) as unknown as T;
  }
  if (typeof obj === 'object') {
    const clean: Record<string, unknown> = {};
    Object.entries(obj as Record<string, unknown>).forEach(([key, val]) => {
      if (val !== undefined) {
        clean[key] = sanitizeForFirestore(val);
      }
    });
    return clean as T;
  }
  return obj;
}

export async function testConnection(): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return false;
  }
  try {
    await Promise.race([
      getDocFromServer(doc(db, 'test', 'connection')),
      new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 4500)),
    ]);
    return true;
  } catch (error) {
    const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
    if (
      msg.includes('offline') ||
      msg.includes('unavailable') ||
      msg.includes('network') ||
      msg.includes('timeout')
    ) {
      return false;
    }
    return true;
  }
}

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 120) || 'doc';
}

export interface RetailCloudPayload {
  shopProfile: ShopProfile;
  subscription: SubscriptionState;
  tills: TillRegister[];
  staffUsers: StaffUser[];
  departments?: Department[];
  products: Product[];
  sales: Sale[];
  customers: Customer[];
  customerTransactions: CustomerTransaction[];
  suppliers: Supplier[];
  supplierTransactions: SupplierTransaction[];
  purchaseOrders: PurchaseOrder[];
  grns: GrnRecord[];
  stockwalks: StockwalkReport[];
  stockAdjustments?: StockAdjustment[];
  promotions?: Promotion[];
  quotations?: Quotation[];
  heldSales?: HeldDiscountSale[];
  shifts: ShiftSession[];
  expenses: ExpenseRecord[];
  expenseCodes?: ExpenseCode[];
}

export interface MergeResult {
  merged: RetailCloudPayload;
  warnings: string[];
}

export interface CloudDeletion {
  col:
    | 'products'
    | 'staff'
    | 'suppliers'
    | 'departments'
    | 'promotions'
    | 'quotations'
    | 'heldSales'
    | 'expenseCodes';
  id: string;
}

export function mergeWithConflictResolution(
  local: RetailCloudPayload,
  remote: RetailCloudPayload,
  deletions: CloudDeletion[] = []
): MergeResult {
  const warnings: string[] = [];
  const deletedProductIds = new Set(
    deletions.filter((d) => d.col === 'products').flatMap((d) => [d.id, sanitizeId(d.id)])
  );
  const deletedStaffIds = new Set(
    deletions.filter((d) => d.col === 'staff').flatMap((d) => [d.id, sanitizeId(d.id)])
  );
  const deletedSupplierIds = new Set(
    deletions.filter((d) => d.col === 'suppliers').flatMap((d) => [d.id, sanitizeId(d.id)])
  );
  const deletedDepartmentIds = new Set(
    deletions.filter((d) => d.col === 'departments').flatMap((d) => [d.id, sanitizeId(d.id)])
  );

  // Latest edit wins by updatedAt timestamp for products
  const prodMap = new Map<string, Product>();
  remote.products.forEach((p) => {
    if (!deletedProductIds.has(p.id) && !deletedProductIds.has(sanitizeId(p.id))) {
      prodMap.set(p.id, p);
    }
  });
  local.products.forEach((lp) => {
    if (deletedProductIds.has(lp.id)) return;
    const rp = prodMap.get(lp.id);
    if (!rp) {
      prodMap.set(lp.id, lp);
      return;
    }
    const localTime = new Date(lp.updatedAt).getTime() || 0;
    const remoteTime = new Date(rp.updatedAt).getTime() || 0;
    if (localTime > remoteTime) {
      prodMap.set(lp.id, lp);
      if (
        lp.sellingPrice !== rp.sellingPrice ||
        lp.stockUnits !== rp.stockUnits ||
        lp.packCost !== rp.packCost
      ) {
        warnings.push(`Product conflict resolved (kept latest local edit): ${lp.name}`);
      }
    } else if (remoteTime > localTime) {
      prodMap.set(lp.id, rp);
      if (
        lp.sellingPrice !== rp.sellingPrice ||
        lp.stockUnits !== rp.stockUnits ||
        lp.packCost !== rp.packCost
      ) {
        warnings.push(`Product conflict resolved (kept latest cloud edit): ${rp.name}`);
      }
    }
  });

  // Deduplicate receipts with -R1 suffix if two different sale IDs share a receiptNumber
  const saleMap = new Map<string, Sale>();
  const usedReceiptNumbers = new Set<string>();
  remote.sales.forEach((s) => {
    saleMap.set(s.id, s);
    usedReceiptNumbers.add(s.receiptNumber);
  });
  local.sales.forEach((ls) => {
    if (saleMap.has(ls.id)) return;
    const { receiptNumber, wasDeduplicated } = resolveUniqueReceiptNumber(
      ls.receiptNumber,
      usedReceiptNumbers
    );
    usedReceiptNumbers.add(receiptNumber);
    if (wasDeduplicated) {
      warnings.push(
        `Duplicate offline receipt auto-fixed: ${ls.receiptNumber} -> ${receiptNumber}`
      );
      saleMap.set(ls.id, { ...ls, receiptNumber });
    } else {
      saleMap.set(ls.id, ls);
    }
  });

  const mergeById = <T extends { id: string }>(
    a: T[],
    b: T[],
    excludedIds?: Set<string>
  ): T[] => {
    const map = new Map<string, T>();
    b.forEach((item) => {
      if (
        !excludedIds ||
        (!excludedIds.has(item.id) && !excludedIds.has(sanitizeId(item.id)))
      ) {
        map.set(item.id, item);
      }
    });
    a.forEach((item) => {
      if (
        !excludedIds ||
        (!excludedIds.has(item.id) && !excludedIds.has(sanitizeId(item.id)))
      ) {
        map.set(item.id, item);
      }
    });
    return Array.from(map.values());
  };

  const deptMap = new Map<string, Department>();
  (remote.departments || []).forEach((d) => {
    if (!deletedDepartmentIds.has(d.id) && !deletedDepartmentIds.has(sanitizeId(d.id))) {
      deptMap.set(d.id, d);
    }
  });
  (local.departments || []).forEach((ld) => {
    if (deletedDepartmentIds.has(ld.id) || deletedDepartmentIds.has(sanitizeId(ld.id))) return;
    const rd = deptMap.get(ld.id);
    if (!rd) {
      deptMap.set(ld.id, ld);
      return;
    }
    const lt = new Date(ld.updatedAt).getTime() || 0;
    const rt = new Date(rd.updatedAt).getTime() || 0;
    if (lt >= rt) {
      deptMap.set(ld.id, ld);
    }
  });

  const deletedPromoIds = new Set(
    deletions.filter((d) => d.col === 'promotions').flatMap((d) => [d.id, sanitizeId(d.id)])
  );
  const deletedQuotationIds = new Set(
    deletions.filter((d) => d.col === 'quotations').flatMap((d) => [d.id, sanitizeId(d.id)])
  );
  const deletedHeldSaleIds = new Set(
    deletions.filter((d) => d.col === 'heldSales').flatMap((d) => [d.id, sanitizeId(d.id)])
  );

  const deletedExpenseCodeIds = new Set(
    deletions.filter((d) => d.col === 'expenseCodes').flatMap((d) => [d.id, sanitizeId(d.id)])
  );

  const merged: RetailCloudPayload = {
    shopProfile: local.shopProfile.shopName ? local.shopProfile : remote.shopProfile,
    subscription:
      local.subscription.plan !== 'TRIAL' || local.subscription.testingUnlocked
        ? local.subscription
        : remote.subscription,
    tills: mergeById(local.tills || [], remote.tills || []),
    staffUsers: mergeById(local.staffUsers, remote.staffUsers, deletedStaffIds),
    departments: Array.from(deptMap.values()),
    products: Array.from(prodMap.values()),
    sales: Array.from(saleMap.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    ),
    customers: mergeById(local.customers, remote.customers),
    customerTransactions: mergeById(local.customerTransactions, remote.customerTransactions),
    suppliers: mergeById(local.suppliers, remote.suppliers, deletedSupplierIds),
    supplierTransactions: mergeById(local.supplierTransactions, remote.supplierTransactions),
    purchaseOrders: mergeById(local.purchaseOrders, remote.purchaseOrders),
    grns: mergeById(local.grns, remote.grns),
    stockwalks: mergeById(local.stockwalks, remote.stockwalks),
    stockAdjustments: mergeById(
      local.stockAdjustments || [],
      remote.stockAdjustments || []
    ),
    promotions: mergeById(local.promotions || [], remote.promotions || [], deletedPromoIds),
    quotations: mergeById(local.quotations || [], remote.quotations || [], deletedQuotationIds),
    heldSales: mergeById(local.heldSales || [], remote.heldSales || [], deletedHeldSaleIds),
    shifts: mergeById(local.shifts, remote.shifts),
    expenses: mergeById(local.expenses, remote.expenses),
    expenseCodes: mergeById(local.expenseCodes || [], remote.expenseCodes || [], deletedExpenseCodeIds),
  };

  return { merged, warnings };
}

export async function syncShopToCloud(
  shopId: string,
  currentUid: string,
  payload: RetailCloudPayload,
  deletions: CloudDeletion[] = []
): Promise<void> {
  const safeShopId = sanitizeId(shopId || currentUid);
  const rootPath = `shops/${safeShopId}`;
  try {
    const safeShopName =
      (payload.shopProfile.shopName || 'My Shop').trim().slice(0, 140) || 'My Shop';
    const safeShopCode =
      normalizeShopCode(payload.shopProfile.shopCode || '') ||
      generateShopCode(safeShopName);

    const shopRef = doc(db, 'shops', safeShopId);
    const existingSnap = await getDoc(shopRef);
    const existingOwnerUid = existingSnap.exists()
      ? (existingSnap.data().ownerUid as string) || currentUid
      : currentUid;

    const nowIso = new Date().toISOString();

    // Commit root shop document first so subcollection security rules can validate ownership/membership
    await setDoc(
      shopRef,
      sanitizeForFirestore({
        shopId: safeShopId,
        shopCode: safeShopCode,
        ownerUid: existingOwnerUid,
        shopName: safeShopName,
        adminName: (payload.shopProfile.adminName || '').slice(0, 140),
        phone: (payload.shopProfile.phone || '').slice(0, 80),
        address: (payload.shopProfile.address || '').slice(0, 300),
        email: (payload.shopProfile.email || '').slice(0, 160),
        logoDataUrl:
          payload.shopProfile.logoDataUrl && payload.shopProfile.logoDataUrl.length <= 340000
            ? payload.shopProfile.logoDataUrl
            : '',
        receiptFooterNote: (payload.shopProfile.receiptFooterNote || '').slice(0, 300),
        securityQuestion: (
          payload.shopProfile.securityQuestion || 'What is your favourite food?'
        ).slice(0, 200),
        securityAnswer: (payload.shopProfile.securityAnswer || '').slice(0, 200),
        currencyRates: payload.shopProfile.currencyRates,
        autoBackupDaily: Boolean(payload.shopProfile.autoBackupDaily),
        lastAutoBackupAt: payload.shopProfile.lastAutoBackupAt || '',
        expenseApprovalLimitUsd: Number(payload.shopProfile.expenseApprovalLimitUsd ?? 100),
        openingCapitalUsd: Number(payload.shopProfile.openingCapitalUsd ?? 0),
        openingCashUsd: Number(payload.shopProfile.openingCashUsd ?? 0),
        openingBankUsd: Number(payload.shopProfile.openingBankUsd ?? 0),
        openingMobileMoneyUsd: Number(payload.shopProfile.openingMobileMoneyUsd ?? 0),
        drawingsUsd: Number(payload.shopProfile.drawingsUsd ?? 0),
        subscription: payload.subscription,
        tills: (payload.tills || []).slice(0, 20),
        updatedAt: nowIso,
      })
    );

    // If owner is syncing, keep shopInvites/{shopCode} + owner's member record up to date
    const adminUser =
      payload.staffUsers.find((u) => u.role === 'ADMIN' && u.status === 'ACTIVE') ||
      payload.staffUsers[0];
    if (existingOwnerUid === currentUid && adminUser?.pin) {
      const adminPinHash = await hashPinForInvite(adminUser.pin, safeShopCode);
      await setDoc(
        doc(db, 'shopInvites', safeShopCode),
        sanitizeForFirestore({
          shopId: safeShopId,
          shopCode: safeShopCode,
          shopName: safeShopName,
          ownerUid: existingOwnerUid,
          adminPinHash,
          updatedAt: nowIso,
        })
      );
      await setDoc(
        doc(db, 'shops', safeShopId, 'members', currentUid),
        sanitizeForFirestore({
          id: currentUid,
          shopId: safeShopId,
          shopCode: safeShopCode,
          ownerUid: existingOwnerUid,
          pinProof: adminPinHash,
          joinedAt: nowIso,
        })
      );
    }

    type BatchOp =
      | { type: 'set'; ref: ReturnType<typeof doc>; data: Record<string, unknown> }
      | { type: 'delete'; ref: ReturnType<typeof doc> };
    const ops: BatchOp[] = [];

    const deletedKeys = new Set(deletions.map((d) => `${d.col}:${sanitizeId(d.id)}`));
    const pushCollection = <T extends { id: string }>(colName: string, items: T[]) => {
      items.forEach((item) => {
        const sid = sanitizeId(item.id);
        if (deletedKeys.has(`${colName}:${sid}`)) return;
        ops.push({
          type: 'set',
          ref: doc(db, 'shops', safeShopId, colName, sid),
          data: sanitizeForFirestore({
            ...item,
            id: sid,
            shopId: safeShopId,
            ownerUid: existingOwnerUid,
          }),
        });
      });
    };

    pushCollection('staff', payload.staffUsers);
    pushCollection('departments', payload.departments || []);
    pushCollection('products', payload.products);
    pushCollection('sales', payload.sales);
    pushCollection('customers', payload.customers);
    pushCollection('customerTxs', payload.customerTransactions);
    pushCollection('suppliers', payload.suppliers);
    pushCollection('supplierTxs', payload.supplierTransactions);
    pushCollection('purchaseOrders', payload.purchaseOrders);
    pushCollection('grns', payload.grns);
    pushCollection('stockwalks', payload.stockwalks);
    pushCollection('stockAdjustments', payload.stockAdjustments || []);
    pushCollection('promotions', payload.promotions || []);
    pushCollection('quotations', payload.quotations || []);
    pushCollection('heldSales', payload.heldSales || []);
    pushCollection('shifts', payload.shifts);
    pushCollection('expenses', payload.expenses);
    pushCollection('expenseCodes', payload.expenseCodes || []);

    deletions.forEach((d) => {
      ops.push({
        type: 'delete',
        ref: doc(db, 'shops', safeShopId, d.col, sanitizeId(d.id)),
      });
    });

    for (let i = 0; i < ops.length; i += 400) {
      const batch = writeBatch(db);
      ops.slice(i, i + 400).forEach((op) => {
        if (op.type === 'delete') {
          batch.delete(op.ref);
        } else {
          batch.set(op.ref, op.data);
        }
      });
      await batch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, rootPath);
  }
}

export async function findUserCloudShopId(uid: string): Promise<string | null> {
  try {
    const q = query(collection(db, 'shops'), where('ownerUid', '==', uid));
    const snap = await getDocs(q);
    if (!snap.empty) {
      return snap.docs[0].id;
    }
    // Legacy doc check
    const legacy = await getDoc(doc(db, 'shops', uid));
    if (legacy.exists()) return uid;
    return null;
  } catch {
    return null;
  }
}

export async function pullShopFromCloud(
  shopId: string
): Promise<RetailCloudPayload | null> {
  const safeShopId = sanitizeId(shopId);
  const rootPath = `shops/${safeShopId}`;
  try {
    const shopSnap = await getDoc(doc(db, 'shops', safeShopId));
    if (!shopSnap.exists()) {
      return null;
    }
    const rootData = shopSnap.data();

    const [
      staffSnap,
      deptSnap,
      prodSnap,
      salesSnap,
      custSnap,
      custTxSnap,
      suppSnap,
      suppTxSnap,
      poSnap,
      grnSnap,
      swSnap,
      adjSnap,
      promoSnap,
      qtnSnap,
      heldSnap,
      shiftSnap,
      expSnap,
      expCodeSnap,
    ] = await Promise.all([
      getDocs(collection(db, 'shops', safeShopId, 'staff')),
      getDocs(collection(db, 'shops', safeShopId, 'departments')),
      getDocs(collection(db, 'shops', safeShopId, 'products')),
      getDocs(collection(db, 'shops', safeShopId, 'sales')),
      getDocs(collection(db, 'shops', safeShopId, 'customers')),
      getDocs(collection(db, 'shops', safeShopId, 'customerTxs')),
      getDocs(collection(db, 'shops', safeShopId, 'suppliers')),
      getDocs(collection(db, 'shops', safeShopId, 'supplierTxs')),
      getDocs(collection(db, 'shops', safeShopId, 'purchaseOrders')),
      getDocs(collection(db, 'shops', safeShopId, 'grns')),
      getDocs(collection(db, 'shops', safeShopId, 'stockwalks')),
      getDocs(collection(db, 'shops', safeShopId, 'stockAdjustments')),
      getDocs(collection(db, 'shops', safeShopId, 'promotions')),
      getDocs(collection(db, 'shops', safeShopId, 'quotations')),
      getDocs(collection(db, 'shops', safeShopId, 'heldSales')),
      getDocs(collection(db, 'shops', safeShopId, 'shifts')),
      getDocs(collection(db, 'shops', safeShopId, 'expenses')),
      getDocs(collection(db, 'shops', safeShopId, 'expenseCodes')),
    ]);

    const now = new Date();
    const defaultEnds = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();

    return {
      shopProfile: {
        shopId: rootData.shopId || safeShopId,
        shopCode: rootData.shopCode || generateShopCode(rootData.shopName || 'Muso'),
        shopName: rootData.shopName || '',
        adminName: rootData.adminName || '',
        phone: rootData.phone || '',
        address: rootData.address || '',
        email: rootData.email || '',
        logoDataUrl: rootData.logoDataUrl || '',
        receiptFooterNote: rootData.receiptFooterNote || 'Thank you for shopping with us!',
        securityQuestion: rootData.securityQuestion || 'What is your favourite food?',
        securityAnswer: rootData.securityAnswer || '',
        currencyRates: rootData.currencyRates || { USD: 1, ZiG: 27.5, ZAR: 18.5, BWP: 13.6 },
        autoBackupDaily: Boolean(rootData.autoBackupDaily),
        lastAutoBackupAt: rootData.lastAutoBackupAt || '',
        expenseApprovalLimitUsd: Number(rootData.expenseApprovalLimitUsd ?? 100),
        openingCapitalUsd: Number(rootData.openingCapitalUsd ?? 0),
        openingCashUsd: Number(rootData.openingCashUsd ?? 0),
        openingBankUsd: Number(rootData.openingBankUsd ?? 0),
        openingMobileMoneyUsd: Number(rootData.openingMobileMoneyUsd ?? 0),
        drawingsUsd: Number(rootData.drawingsUsd ?? 0),
      },
      subscription: rootData.subscription || {
        plan: 'TRIAL',
        billingCycle: 'MONTHLY',
        trialStartedAt: now.toISOString(),
        trialEndsAt: defaultEnds,
        upgradedAt: '',
      },
      tills:
        Array.isArray(rootData.tills) && rootData.tills.length > 0
          ? (rootData.tills as TillRegister[])
          : [{ id: 'till-1', name: 'Till 1', createdAt: now.toISOString() }],
      staffUsers: staffSnap.docs.map((d) => d.data() as StaffUser),
      departments: deptSnap.docs.map((d) => d.data() as Department),
      products: prodSnap.docs.map((d) => d.data() as Product),
      sales: salesSnap.docs.map((d) => d.data() as Sale),
      customers: custSnap.docs.map((d) => d.data() as Customer),
      customerTransactions: custTxSnap.docs.map((d) => d.data() as CustomerTransaction),
      suppliers: suppSnap.docs.map((d) => d.data() as Supplier),
      supplierTransactions: suppTxSnap.docs.map((d) => d.data() as SupplierTransaction),
      purchaseOrders: poSnap.docs.map((d) => d.data() as PurchaseOrder),
      grns: grnSnap.docs.map((d) => d.data() as GrnRecord),
      stockwalks: swSnap.docs.map((d) => d.data() as StockwalkReport),
      stockAdjustments: adjSnap.docs.map((d) => d.data() as StockAdjustment),
      promotions: promoSnap.docs.map((d) => d.data() as Promotion),
      quotations: qtnSnap.docs.map((d) => d.data() as Quotation),
      heldSales: heldSnap.docs.map((d) => d.data() as HeldDiscountSale),
      shifts: shiftSnap.docs.map((d) => d.data() as ShiftSession),
      expenses: expSnap.docs.map((d) => d.data() as ExpenseRecord),
      expenseCodes: expCodeSnap.docs.map((d) => d.data() as ExpenseCode),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, rootPath);
  }
}

export async function joinShopByCodeAndPin(
  rawCode: string,
  adminPin: string
): Promise<{ ok: boolean; payload?: RetailCloudPayload; error?: string }> {
  const user = auth.currentUser;
  if (!user) {
    return { ok: false, error: 'Sign in with Google Cloud first to join a synced shop.' };
  }
  const code = normalizeShopCode(rawCode);
  if (!code) {
    return { ok: false, error: 'Enter a valid Shop Code (e.g. PURE-1234).' };
  }
  const invitePath = `shopInvites/${code}`;
  try {
    const inviteSnap = await getDoc(doc(db, 'shopInvites', code));
    if (!inviteSnap.exists()) {
      return {
        ok: false,
        error: `Shop Code "${code}" not found. Ask Admin on Phone 1 to connect Google Cloud & Sync once.`,
      };
    }
    const invite = inviteSnap.data() as {
      shopId: string;
      shopCode: string;
      shopName: string;
      ownerUid: string;
      adminPinHash: string;
    };
    const pinProof = await hashPinForInvite(adminPin, code);
    if (pinProof !== invite.adminPinHash) {
      return { ok: false, error: 'Incorrect Admin PIN for this Shop Code.' };
    }

    await setDoc(
      doc(db, 'shops', invite.shopId, 'members', user.uid),
      sanitizeForFirestore({
        id: user.uid,
        shopId: invite.shopId,
        shopCode: code,
        ownerUid: invite.ownerUid,
        pinProof,
        joinedAt: new Date().toISOString(),
      })
    );

    const payload = await pullShopFromCloud(invite.shopId);
    if (!payload) {
      return { ok: false, error: 'Shop data could not be loaded.' };
    }
    return { ok: true, payload };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, invitePath);
  }
}

export function subscribeToShopRealtime(
  shopId: string,
  onRemoteUpdate: () => void,
  onListenerError?: (err: unknown) => void
): Unsubscribe {
  const safeShopId = sanitizeId(shopId);
  if (!safeShopId || !auth.currentUser) {
    return () => {};
  }
  let debounceTimer: ReturnType<typeof setTimeout> | null = null;
  const trigger = () => {
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      onRemoteUpdate();
    }, 600);
  };

  const watchCol = (colName: string) =>
    onSnapshot(
      collection(db, 'shops', safeShopId, colName),
      (snap) => {
        if (!snap.metadata.hasPendingWrites && snap.docChanges().length > 0) {
          trigger();
        }
      },
      (error) => {
        if (onListenerError) onListenerError(error);
      }
    );

  const unsubs: Unsubscribe[] = [
    onSnapshot(
      doc(db, 'shops', safeShopId),
      (snap) => {
        if (snap.exists() && !snap.metadata.hasPendingWrites) {
          trigger();
        }
      },
      (error) => {
        if (onListenerError) onListenerError(error);
      }
    ),
    watchCol('departments'),
    watchCol('products'),
    watchCol('sales'),
    watchCol('customers'),
    watchCol('suppliers'),
    watchCol('staff'),
    watchCol('purchaseOrders'),
    watchCol('grns'),
    watchCol('stockAdjustments'),
    watchCol('promotions'),
    watchCol('quotations'),
    watchCol('heldSales'),
    watchCol('shifts'),
    watchCol('expenses'),
    watchCol('expenseCodes'),
  ];

  return () => {
    if (debounceTimer) clearTimeout(debounceTimer);
    unsubs.forEach((u) => u());
  };
}

const OPERATIONAL_SUBCOLLECTIONS = [
  'products',
  'sales',
  'customers',
  'customerTxs',
  'suppliers',
  'supplierTxs',
  'purchaseOrders',
  'grns',
  'stockwalks',
  'stockAdjustments',
  'promotions',
  'quotations',
  'heldSales',
  'shifts',
  'expenses',
] as const;

export async function clearShopOperationalDataInCloud(
  shopId: string,
  staffUsers?: StaffUser[]
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !shopId) return;
  const safeShopId = sanitizeId(shopId);
  const rootPath = `shops/${safeShopId}`;
  try {
    const snaps = await Promise.all(
      OPERATIONAL_SUBCOLLECTIONS.map((sub) =>
        getDocs(collection(db, 'shops', safeShopId, sub))
      )
    );
    const refsToDelete = snaps.flatMap((s) => s.docs.map((d) => d.ref));
    for (let i = 0; i < refsToDelete.length; i += 400) {
      const batch = writeBatch(db);
      refsToDelete.slice(i, i + 400).forEach((ref) => batch.delete(ref));
      await batch.commit();
    }
    if (staffUsers && staffUsers.length > 0) {
      const batch = writeBatch(db);
      staffUsers.forEach((u) => {
        const sid = sanitizeId(u.id);
        batch.set(
          doc(db, 'shops', safeShopId, 'staff', sid),
          sanitizeForFirestore({
            ...u,
            id: sid,
            nextReceiptSeq: 1,
            shopId: safeShopId,
          }),
          { merge: true }
        );
      });
      await batch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, rootPath);
  }
}

export async function deleteShopCompletelyFromCloud(
  shopId: string,
  shopCode?: string
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !shopId) return;
  const safeShopId = sanitizeId(shopId);
  const rootPath = `shops/${safeShopId}`;
  try {
    const shopRef = doc(db, 'shops', safeShopId);
    const shopSnap = await getDoc(shopRef);
    const isOwner = shopSnap.exists() && shopSnap.data().ownerUid === user.uid;

    if (isOwner) {
      const allCols = [
        ...OPERATIONAL_SUBCOLLECTIONS,
        'expenseCodes',
        'departments',
        'staff',
        'members',
      ] as const;
      const snaps = await Promise.all(
        allCols.map((sub) => getDocs(collection(db, 'shops', safeShopId, sub)))
      );
      const refsToDelete = snaps.flatMap((s) => s.docs.map((d) => d.ref));
      for (let i = 0; i < refsToDelete.length; i += 400) {
        const batch = writeBatch(db);
        refsToDelete.slice(i, i + 400).forEach((ref) => batch.delete(ref));
        await batch.commit();
      }
      const code = normalizeShopCode(shopCode || (shopSnap.data().shopCode as string) || '');
      if (code) {
        await deleteDoc(doc(db, 'shopInvites', code));
      }
      await deleteDoc(shopRef);
    } else {
      await deleteDoc(doc(db, 'shops', safeShopId, 'members', user.uid));
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, rootPath);
  }
}
