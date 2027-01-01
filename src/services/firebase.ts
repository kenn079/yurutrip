import { initializeApp, getApps, FirebaseApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check';
import { getAuth, GoogleAuthProvider, Auth } from 'firebase/auth';
import {
  Firestore,
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY?.trim() || '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN?.trim() || '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID?.trim() || '',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET?.trim() || '',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID?.trim() || '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID?.trim() || '',
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID?.trim() || '',
};

const appCheckSiteKey = import.meta.env.VITE_FIREBASE_APP_CHECK_SITE_KEY?.trim() || '';
const isFirebaseDisabled = import.meta.env.VITE_FIREBASE_DISABLED === 'true';

export const isFirebaseConfigured = Boolean(
  !isFirebaseDisabled && firebaseConfig.apiKey && firebaseConfig.projectId
);

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;
let googleProvider: GoogleAuthProvider | null = null;
let isAppCheckEnabled = false;

if (isFirebaseConfigured) {
  try {
    const existingApps = getApps();
    if (existingApps.length > 0) {
      app = existingApps[0];
      db = getFirestore(app);
    } else {
      app = initializeApp(firebaseConfig);
      if (typeof indexedDB !== 'undefined') {
        try {
          db = initializeFirestore(app, {
            localCache: persistentLocalCache({
              tabManager: persistentMultipleTabManager(),
            }),
          });
        } catch (cacheErr) {
          console.warn('[Firebase] 無法啟用 IndexedDB 離線快取，改用記憶體快取:', cacheErr);
          db = getFirestore(app);
        }
      } else {
        db = getFirestore(app);
      }
    }

    if (app && appCheckSiteKey && typeof window !== 'undefined') {
      try {
        if (import.meta.env.DEV && import.meta.env.VITE_FIREBASE_APP_CHECK_DEBUG_TOKEN) {
          (self as unknown as Record<string, unknown>).FIREBASE_APPCHECK_DEBUG_TOKEN =
            import.meta.env.VITE_FIREBASE_APP_CHECK_DEBUG_TOKEN === 'true'
              ? true
              : import.meta.env.VITE_FIREBASE_APP_CHECK_DEBUG_TOKEN;
        }
        initializeAppCheck(app, {
          provider: new ReCaptchaEnterpriseProvider(appCheckSiteKey),
          isTokenAutoRefreshEnabled: true,
        });
        isAppCheckEnabled = true;
      } catch (appCheckErr) {
        console.warn('[Firebase] App Check 初始化失敗:', appCheckErr);
      }
    }

    auth = getAuth(app);
    googleProvider = new GoogleAuthProvider();
    googleProvider.setCustomParameters({ prompt: 'select_account' });
  } catch (err) {
    console.warn('[Firebase] 初始化失敗，將以本機模式運行:', err);
  }
}

export { app, auth, db, googleProvider, isAppCheckEnabled };
