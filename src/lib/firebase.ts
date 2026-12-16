import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';
import { getDatabase, type Database } from 'firebase/database';
import { getFirestore, doc, getDocFromServer } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

const envRtdbUrl =
  typeof import.meta !== 'undefined' && import.meta.env?.VITE_FIREBASE_DATABASE_URL
    ? String(import.meta.env.VITE_FIREBASE_DATABASE_URL).trim().replace(/\/+$/, '')
    : '';
const configRtdbUrl =
  (firebaseConfig as { databaseURL?: string }).databaseURL?.trim().replace(/\/+$/, '') ?? '';

export const rtdbDatabaseUrl =
  envRtdbUrl || configRtdbUrl || `https://${firebaseConfig.projectId}-default-rtdb.firebaseio.com`;

let _rtdb: Database | null = null;
export function getRtdb(): Database {
  if (!_rtdb) {
    _rtdb = getDatabase(app, rtdbDatabaseUrl);
  }
  return _rtdb;
}

export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const rtdb = getRtdb();
export const auth = getAuth(app);
export const googleAuthProvider = new GoogleAuthProvider();

export const signInWithGoogle = () => signInWithPopup(auth, googleAuthProvider);
export const logOut = () => signOut(auth);

let cachedRtdbProbe: {
  result: { ok: boolean; reason?: 'not-provisioned' | 'permission-denied' | 'offline' };
  expiresAt: number;
} | null = null;
let inflightRtdbProbe: Promise<{ ok: boolean; reason?: 'not-provisioned' | 'permission-denied' | 'offline' }> | null = null;

export async function checkRtdbAvailability(): Promise<{ ok: boolean; reason?: 'not-provisioned' | 'permission-denied' | 'offline' }> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { ok: false, reason: 'offline' };
  }
  const now = Date.now();
  if (cachedRtdbProbe && now < cachedRtdbProbe.expiresAt) {
    return cachedRtdbProbe.result;
  }
  if (inflightRtdbProbe) {
    return inflightRtdbProbe;
  }

  inflightRtdbProbe = (async () => {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 2200);
      const res = await fetch(`${rtdbDatabaseUrl}/rooms.json?shallow=true`, {
        cache: 'no-store',
        signal: controller.signal,
      });
      clearTimeout(timer);
      let result: { ok: boolean; reason?: 'not-provisioned' | 'permission-denied' | 'offline' };
      if (res.status === 404) {
        result = { ok: false, reason: 'not-provisioned' };
      } else if (res.status === 401 || res.status === 403) {
        result = { ok: false, reason: 'permission-denied' };
      } else {
        result = { ok: res.ok };
      }
      cachedRtdbProbe = {
        result,
        expiresAt: Date.now() + (result.reason === 'not-provisioned' ? 300_000 : 30_000),
      };
      return result;
    } catch {
      return { ok: false, reason: 'offline' };
    } finally {
      inflightRtdbProbe = null;
    }
  })();

  return inflightRtdbProbe;
}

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
  path: string | null,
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

let connectionTested = false;
export async function testFirestoreConnection(): Promise<boolean> {
  if (connectionTested) return true;
  connectionTested = true;
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return false;
  }
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.warn('Firestore reports offline state.');
    }
    return false;
  }
}
