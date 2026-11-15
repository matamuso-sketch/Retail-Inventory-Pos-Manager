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
  getDoc,
  getDocs,
  getDocFromServer,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  Customer,
  CustomerTransaction,
  ExpenseRecord,
  GrnRecord,
  Product,
  PurchaseOrder,
  Sale,
  ShiftSession,
  ShopProfile,
  StaffUser,
  StockwalkReport,
  SubscriptionState,
  Supplier,
  SupplierTransaction,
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
}

export interface MergeResult {
  merged: RetailCloudPayload;
  warnings: string[];
}

export interface CloudDeletion {
  col: 'products' | 'staff';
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
      if (lp.sellingPrice !== rp.sellingPrice || lp.stockUnits !== rp.stockUnits || lp.packCost !== rp.packCost) {
        warnings.push(`Product conflict resolved (kept latest local edit): ${lp.name}`);
      }
    } else if (remoteTime > localTime) {
      prodMap.set(lp.id, rp);
      if (lp.sellingPrice !== rp.sellingPrice || lp.stockUnits !== rp.stockUnits || lp.packCost !== rp.packCost) {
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
      warnings.push(`Duplicate offline receipt auto-fixed: ${ls.receiptNumber} -> ${receiptNumber}`);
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
      if (!excludedIds || (!excludedIds.has(item.id) && !excludedIds.has(sanitizeId(item.id)))) {
        map.set(item.id, item);
      }
    });
    a.forEach((item) => {
      if (!excludedIds || (!excludedIds.has(item.id) && !excludedIds.has(sanitizeId(item.id)))) {
        map.set(item.id, item);
      }
    });
    return Array.from(map.values());
  };

  const merged: RetailCloudPayload = {
    shopProfile: local.shopProfile.shopName ? local.shopProfile : remote.shopProfile,
    subscription: local.subscription.plan !== 'TRIAL' ? local.subscription : remote.subscription,
    staffUsers: mergeById(local.staffUsers, remote.staffUsers, deletedStaffIds),
    products: Array.from(prodMap.values()),
    sales: Array.from(saleMap.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    ),
    customers: mergeById(local.customers, remote.customers),
    customerTransactions: mergeById(local.customerTransactions, remote.customerTransactions),
    suppliers: mergeById(local.suppliers, remote.suppliers),
    supplierTransactions: mergeById(local.supplierTransactions, remote.supplierTransactions),
    purchaseOrders: mergeById(local.purchaseOrders, remote.purchaseOrders),
    grns: mergeById(local.grns, remote.grns),
    stockwalks: mergeById(local.stockwalks, remote.stockwalks),
    shifts: mergeById(local.shifts, remote.shifts),
    expenses: mergeById(local.expenses, remote.expenses),
  };

  return { merged, warnings };
}

export async function syncShopToCloud(
  ownerUid: string,
  payload: RetailCloudPayload,
  deletions: CloudDeletion[] = []
): Promise<void> {
  const rootPath = `shops/${ownerUid}`;
  try {
    type BatchOp =
      | { type: 'set'; ref: ReturnType<typeof doc>; data: Record<string, unknown> }
      | { type: 'delete'; ref: ReturnType<typeof doc> };
    const ops: BatchOp[] = [];
    const safeShopName =
      (payload.shopProfile.shopName || 'My Shop').trim().slice(0, 140) || 'My Shop';
    const shopRef = doc(db, 'shops', ownerUid);
    ops.push({
      type: 'set',
      ref: shopRef,
      data: sanitizeForFirestore({
        ownerUid,
        shopName: safeShopName,
        phone: (payload.shopProfile.phone || '').slice(0, 80),
        address: (payload.shopProfile.address || '').slice(0, 300),
        email: (payload.shopProfile.email || '').slice(0, 160),
        logoDataUrl:
          payload.shopProfile.logoDataUrl && payload.shopProfile.logoDataUrl.length <= 340000
            ? payload.shopProfile.logoDataUrl
            : '',
        receiptFooterNote: (payload.shopProfile.receiptFooterNote || '').slice(0, 300),
        currencyRates: payload.shopProfile.currencyRates,
        autoBackupDaily: Boolean(payload.shopProfile.autoBackupDaily),
        lastAutoBackupAt: payload.shopProfile.lastAutoBackupAt || '',
        subscription: payload.subscription,
        updatedAt: new Date().toISOString(),
      }),
    });

    const deletedKeys = new Set(deletions.map((d) => `${d.col}:${sanitizeId(d.id)}`));
    const pushCollection = <T extends { id: string }>(colName: string, items: T[]) => {
      items.forEach((item) => {
        const sid = sanitizeId(item.id);
        if (deletedKeys.has(`${colName}:${sid}`)) return;
        ops.push({
          type: 'set',
          ref: doc(db, 'shops', ownerUid, colName, sid),
          data: sanitizeForFirestore({
            ...item,
            id: sid,
            ownerUid,
          }),
        });
      });
    };

    pushCollection('staff', payload.staffUsers);
    pushCollection('products', payload.products);
    pushCollection('sales', payload.sales);
    pushCollection('customers', payload.customers);
    pushCollection('customerTxs', payload.customerTransactions);
    pushCollection('suppliers', payload.suppliers);
    pushCollection('supplierTxs', payload.supplierTransactions);
    pushCollection('purchaseOrders', payload.purchaseOrders);
    pushCollection('grns', payload.grns);
    pushCollection('stockwalks', payload.stockwalks);
    pushCollection('shifts', payload.shifts);
    pushCollection('expenses', payload.expenses);

    deletions.forEach((d) => {
      ops.push({
        type: 'delete',
        ref: doc(db, 'shops', ownerUid, d.col, sanitizeId(d.id)),
      });
    });

    // Chunk into batches of 400 to respect Firestore 500-write batch limit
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

export async function pullShopFromCloud(
  ownerUid: string
): Promise<RetailCloudPayload | null> {
  const rootPath = `shops/${ownerUid}`;
  try {
    const shopSnap = await getDoc(doc(db, 'shops', ownerUid));
    if (!shopSnap.exists()) {
      return null;
    }
    const rootData = shopSnap.data();

    const [
      staffSnap,
      prodSnap,
      salesSnap,
      custSnap,
      custTxSnap,
      suppSnap,
      suppTxSnap,
      poSnap,
      grnSnap,
      swSnap,
      shiftSnap,
      expSnap,
    ] = await Promise.all([
      getDocs(collection(db, 'shops', ownerUid, 'staff')),
      getDocs(collection(db, 'shops', ownerUid, 'products')),
      getDocs(collection(db, 'shops', ownerUid, 'sales')),
      getDocs(collection(db, 'shops', ownerUid, 'customers')),
      getDocs(collection(db, 'shops', ownerUid, 'customerTxs')),
      getDocs(collection(db, 'shops', ownerUid, 'suppliers')),
      getDocs(collection(db, 'shops', ownerUid, 'supplierTxs')),
      getDocs(collection(db, 'shops', ownerUid, 'purchaseOrders')),
      getDocs(collection(db, 'shops', ownerUid, 'grns')),
      getDocs(collection(db, 'shops', ownerUid, 'stockwalks')),
      getDocs(collection(db, 'shops', ownerUid, 'shifts')),
      getDocs(collection(db, 'shops', ownerUid, 'expenses')),
    ]);

    const now = new Date();
    const defaultEnds = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();

    return {
      shopProfile: {
        shopName: rootData.shopName || '',
        phone: rootData.phone || '',
        address: rootData.address || '',
        email: rootData.email || '',
        logoDataUrl: rootData.logoDataUrl || '',
        receiptFooterNote: rootData.receiptFooterNote || 'Thank you for shopping with us!',
        currencyRates: rootData.currencyRates || { USD: 1, ZiG: 27.5, ZAR: 18.5, BWP: 13.6 },
        autoBackupDaily: Boolean(rootData.autoBackupDaily),
        lastAutoBackupAt: rootData.lastAutoBackupAt || '',
      },
      subscription: rootData.subscription || {
        plan: 'TRIAL',
        trialStartedAt: now.toISOString(),
        trialEndsAt: defaultEnds,
        upgradedAt: '',
      },
      staffUsers: staffSnap.docs.map((d) => d.data() as StaffUser),
      products: prodSnap.docs.map((d) => d.data() as Product),
      sales: salesSnap.docs.map((d) => d.data() as Sale),
      customers: custSnap.docs.map((d) => d.data() as Customer),
      customerTransactions: custTxSnap.docs.map((d) => d.data() as CustomerTransaction),
      suppliers: suppSnap.docs.map((d) => d.data() as Supplier),
      supplierTransactions: suppTxSnap.docs.map((d) => d.data() as SupplierTransaction),
      purchaseOrders: poSnap.docs.map((d) => d.data() as PurchaseOrder),
      grns: grnSnap.docs.map((d) => d.data() as GrnRecord),
      stockwalks: swSnap.docs.map((d) => d.data() as StockwalkReport),
      shifts: shiftSnap.docs.map((d) => d.data() as ShiftSession),
      expenses: expSnap.docs.map((d) => d.data() as ExpenseRecord),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, rootPath);
  }
}
