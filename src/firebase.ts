import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut as fbSignOut,
  onAuthStateChanged,
  updateProfile,
  User,
} from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  setLogLevel,
  doc,
  getDocFromServer,
  setDoc,
  DocumentReference,
  SetOptions,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

// Suppress @firebase/firestore internal OnlineStateTracker 10s transient offline-mode console.error
// spam; app-level handleFirestoreError and safeSetDoc still log real permission/write errors.
setLogLevel('silent');

const isNewApp = getApps().length === 0;
const app = isNewApp ? initializeApp(firebaseConfig) : getApps()[0];

// CRITICAL: The app will break without the firestoreDatabaseId parameter.
// Force HTTP long-polling with a 5s cycle timeout to prevent 10s WebChannel timeout errors
// in iframe/proxied runtimes, and ignoreUndefinedProperties as a defense-in-depth safeguard.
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
export {
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  fbSignOut,
  onAuthStateChanged,
  updateProfile,
};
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

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): never {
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

export function sanitizeForFirestore<T>(value: T): T {
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => sanitizeForFirestore(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object' && !(value instanceof Date)) {
    const proto = Object.getPrototypeOf(value);
    if (proto === Object.prototype || proto === null) {
      const cleaned: Record<string, unknown> = {};
      for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
        if (val !== undefined) {
          cleaned[key] = sanitizeForFirestore(val);
        }
      }
      return cleaned as T;
    }
  }
  return value;
}

export function safeSetDoc<T extends Record<string, unknown>>(
  reference: DocumentReference,
  data: T,
  options?: SetOptions,
  operationType: OperationType = OperationType.WRITE,
  path: string | null = null
): void {
  try {
    const cleanData = sanitizeForFirestore(data);
    const promise = options ? setDoc(reference, cleanData, options) : setDoc(reference, cleanData);
    promise.catch((err) => {
      if (err?.code === 'permission-denied') {
        handleFirestoreError(err, operationType, path || reference.path);
      } else {
        console.warn('Firestore write warning:', path || reference.path, err?.message || err);
      }
    });
  } catch (err) {
    console.warn('Firestore write preparation failed:', path || reference.path, err);
  }
}

export async function testConnection(): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return false;
  }
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
    if (msg.includes('offline') || msg.includes('unavailable') || msg.includes('network')) {
      console.warn('Firestore backend unreachable; continuing with local offline cache.');
      return false;
    }
    // Document might just not exist or permission checked, connection reached server
    return true;
  }
}

// Perform non-blocking connectivity check on startup
testConnection().catch(() => false);
