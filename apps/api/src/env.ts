import type { Store } from './store';

export type Env = {
  FIREBASE_PROJECT_ID: string;
  ALLOWED_ORIGINS: string;
  MINORS_ENABLED: string;
  AI_MODEL: string;
  FIREBASE_CLIENT_EMAIL?: string;
  FIREBASE_PRIVATE_KEY?: string;
  FIRESTORE_EMULATOR_HOST?: string;
  FIREBASE_AUTH_EMULATOR_HOST?: string;
  AI?: { run(model: string, input: unknown): Promise<unknown> };
  RATE_LIMITER?: { limit(o: { key: string }): Promise<{ success: boolean }> };
};

export type User = { uid: string; authTime: number };

/** Everything that touches the outside world, so tests can replace it. */
export type Services = {
  store: Store;
  verifyToken(token: string): Promise<User>;
  deleteAuthUser(uid: string): Promise<void>;
  now(): Date;
};

export type AppEnv = { Bindings: Env; Variables: { user: User; services: Services } };
