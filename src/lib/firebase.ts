import { initializeApp, type FirebaseApp } from 'firebase/app'
import {
  browserSessionPersistence,
  connectAuthEmulator,
  initializeAuth,
  signInAnonymously,
  type Auth,
} from 'firebase/auth'
import { connectDatabaseEmulator, getDatabase, onValue, ref, type Database } from 'firebase/database'

const env = import.meta.env
const useEmulator = env.VITE_USE_EMULATOR === 'true'

const config = useEmulator
  ? {
      apiKey: 'demo-key',
      projectId: 'demo-fungrid',
      databaseURL: 'http://127.0.0.1:9000/?ns=demo-fungrid-default-rtdb',
    }
  : {
      apiKey: env.VITE_FIREBASE_API_KEY,
      authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
      databaseURL: env.VITE_FIREBASE_DATABASE_URL,
      projectId: env.VITE_FIREBASE_PROJECT_ID,
      storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
      messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
      appId: env.VITE_FIREBASE_APP_ID,
    }

/** false khi chưa điền biến môi trường VITE_FIREBASE_* */
export const isFirebaseConfigured = Boolean(config.apiKey && config.databaseURL && config.projectId)

let app: FirebaseApp | undefined
let auth: Auth | undefined
let database: Database | undefined
let offset = 0

if (isFirebaseConfigured) {
  app = initializeApp(config)
  // Phiên theo từng tab: tải lại trang vẫn giữ ghế, mở tab mới là một người chơi khác.
  auth = initializeAuth(app, { persistence: browserSessionPersistence })
  database = getDatabase(app)
  if (useEmulator) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
    connectDatabaseEmulator(database, '127.0.0.1', 9000)
  }
  onValue(ref(database, '.info/serverTimeOffset'), (s) => {
    offset = s.val() ?? 0
  })
}

export function db(): Database {
  if (!database) throw new Error('Chưa cấu hình Firebase')
  return database
}

/** Đăng nhập ẩn danh, trả về uid. */
export async function ensureUser(): Promise<string> {
  if (!auth) throw new Error('Chưa cấu hình Firebase')
  await auth.authStateReady()
  const user = auth.currentUser ?? (await signInAnonymously(auth)).user
  return user.uid
}

/** Thời gian máy chủ Firebase, để đồng hồ của mọi người khớp nhau. */
export const serverNow = () => Date.now() + offset
