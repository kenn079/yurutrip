import { initializeApp, getApps, FirebaseApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, Auth } from 'firebase/auth';
import {
  Firestore,
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore';

const firebaseConfig = {
  apiKey:
    import.meta.env.VITE_FIREBASE_API_KEY?.trim() ||
    'AIzaSyDAKDfG0Lc3jmc8cYdLBh04RH1yKh62yjY',
  authDomain:
    import.meta.env.VITE_FIREBASE_AUTH_DOMAIN?.trim() ||
    'yurutrip-18b4e.firebaseapp.com',
  projectId:
    import.meta.env.VITE_FIREBASE_PROJECT_ID?.trim() || 'yurutrip-18b4e',
  storageBucket:
    import.meta.env.VITE_FIREBASE_STORAGE_BUCKET?.trim() ||
    'yurutrip-18b4e.firebasestorage.app',
  messagingSenderId:
    import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID?.trim() || '269672756856',
  appId:
    import.meta.env.VITE_FIREBASE_APP_ID?.trim() ||
    '1:269672756856:web:c11e8210ec65fad783df8d',
  measurementId:
    import.meta.env.VITE_FIREBASE_MEASUREMENT_ID?.trim() || 'G-7E8DDQVJ8D',
};

const isFirebaseDisabled = import.meta.env.VITE_FIREBASE_DISABLED === 'true';

export const isFirebaseConfigured = Boolean(
  !isFirebaseDisabled && firebaseConfig.apiKey && firebaseConfig.projectId
);

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;
let googleProvider: GoogleAuthProvider | null = null;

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
    auth = getAuth(app);
    googleProvider = new GoogleAuthProvider();
    googleProvider.setCustomParameters({ prompt: 'select_account' });
  } catch (err) {
    console.warn('[Firebase] 初始化失敗，將以本機模式運行:', err);
  }
}

export { app, auth, db, googleProvider };
