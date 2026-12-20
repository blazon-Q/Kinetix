import { initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  indexedDBLocalPersistence,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

// Keep signed-in users remembered across reloads, tab closes, and browser restarts
export const authPersistenceReady: Promise<void> = setPersistence(
  auth,
  indexedDBLocalPersistence
)
  .catch(() => setPersistence(auth, browserLocalPersistence))
  .catch((err) => {
    console.warn('Could not enable persistent auth storage:', err);
  });

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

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

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export async function signInWithGoogle(): Promise<User> {
  const cred = await signInWithPopup(auth, googleProvider);
  const user = cred.user;
  // Refresh the ID token so Firestore immediately sees email_verified == true
  try {
    await user.getIdToken(true);
  } catch (tokenErr) {
    console.warn('Could not refresh ID token after Google sign-in:', tokenErr);
  }
  // Do not block or fail Google sign-in if the initial profile sync hits a transient Firestore error
  void ensureUserDocuments(user).catch((syncErr) => {
    console.warn('Post-login profile sync deferred:', syncErr);
  });
  return user;
}

export async function signUpWithEmail(
  name: string,
  email: string,
  password: string
): Promise<User> {
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  const cleanName = name.trim().slice(0, 80) || email.split('@')[0] || 'Athlete';
  await updateProfile(cred.user, { displayName: cleanName });
  await sendEmailVerification(cred.user);
  if (cred.user.emailVerified) {
    await ensureUserDocuments(cred.user);
  }
  return cred.user;
}

export async function signInWithEmail(email: string, password: string): Promise<User> {
  const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
  if (cred.user.emailVerified) {
    await ensureUserDocuments(cred.user);
  }
  return cred.user;
}

export async function sendResetPassword(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim());
}

export async function resendVerificationEmail(user: User): Promise<void> {
  await sendEmailVerification(user);
}

export async function signOut(): Promise<void> {
  await firebaseSignOut(auth);
}

const inFlightUserEnsure = new Map<string, Promise<void>>();

export async function ensureUserDocuments(user: User): Promise<void> {
  if (!user.emailVerified) return;

  const existingPromise = inFlightUserEnsure.get(user.uid);
  if (existingPromise) {
    return existingPromise;
  }

  const task = (async () => {
    try {
      await user.getIdToken();
    } catch {
      // Proceed with cached token
    }
    const userRef = doc(db, 'users', user.uid);
    const athleteRef = doc(db, 'athletes', user.uid);
    const displayName =
      (user.displayName?.trim() || user.email?.split('@')[0] || 'Athlete').slice(0, 80) ||
      'Athlete';
    const email = (user.email || '').slice(0, 256);
    const photoURL = (user.photoURL || '').slice(0, 512);

    try {
      const snap = await getDoc(userRef);
      if (!snap.exists()) {
        await setDoc(userRef, {
          uid: user.uid,
          email,
          displayName,
          photoURL,
          preferredSport: 'run',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        const data = snap.data() as { displayName?: string; photoURL?: string };
        if (data.displayName !== displayName || (data.photoURL || '') !== photoURL) {
          await updateDoc(userRef, {
            displayName,
            photoURL,
            updatedAt: serverTimestamp(),
          });
        }
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}`);
    }

    try {
      const athleteSnap = await getDoc(athleteRef);
      if (!athleteSnap.exists()) {
        await setDoc(athleteRef, {
          uid: user.uid,
          displayName,
          photoURL,
          totalDistanceMeters: 0,
          totalRaces: 0,
          preferredSport: 'run',
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `athletes/${user.uid}`);
    }
  })().finally(() => {
    inFlightUserEnsure.delete(user.uid);
  });

  inFlightUserEnsure.set(user.uid, task);
  return task;
}
