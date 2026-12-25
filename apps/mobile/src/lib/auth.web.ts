import type { FirebaseApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';

export const startAuth = (app: FirebaseApp) => getAuth(app);
