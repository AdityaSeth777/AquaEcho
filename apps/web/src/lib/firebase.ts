import { createApiClient } from '@aquaecho/api-client';
import { getApps, initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth } from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore';

const emulated = process.env.NEXT_PUBLIC_USE_EMULATORS === '1';
const config = emulated
  ? { apiKey: 'demo', projectId: 'demo-aquaecho' }
  : {
      apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
      authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
      projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
      appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
    };

/** False until the project's settings are supplied, so the public pages still work without them. */
export const isConfigured = Boolean(config.apiKey && config.projectId);

/** Keep this off until under 18s are open on the server too. */
export const minorsOpen = emulated || process.env.NEXT_PUBLIC_MINORS_ENABLED === 'true';

let services: ReturnType<typeof start> | null = null;
function start() {
  const app = getApps()[0] ?? initializeApp(config);
  const auth = getAuth(app);
  const db = getFirestore(app);
  if (emulated) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectFirestoreEmulator(db, '127.0.0.1', 8080);
  }
  const api = createApiClient({
    baseUrl: process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8787',
    getToken: async () => (await auth.currentUser?.getIdToken()) ?? null,
  });
  return { auth, db, api };
}
/** Browser only. */
export const firebase = () => (services ??= start());
