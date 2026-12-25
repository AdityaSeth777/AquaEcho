import type { Store } from './store';

type Limiter = { limit(o: { key: string }): Promise<{ success: boolean }> };

export type Env = {
  FIREBASE_PROJECT_ID: string;
  ALLOWED_ORIGINS: string;
  MINORS_ENABLED: string;
  AI_MODEL: string;
  FIREBASE_CLIENT_EMAIL?: string;
  FIREBASE_PRIVATE_KEY?: string;
  APPLE_CLIENT_ID?: string;
  APPLE_TEAM_ID?: string;
  APPLE_KEY_ID?: string;
  APPLE_PRIVATE_KEY?: string;
  FIRESTORE_EMULATOR_HOST?: string;
  FIREBASE_AUTH_EMULATOR_HOST?: string;
  AI?: { run(model: string, input: unknown): Promise<unknown> };
  RATE_LIMITER?: Limiter;
  PAIRING_LIMITER?: Limiter;
};

export type User = { uid: string; authTime: number };

/** Everything that touches the outside world, so tests can replace it. */
export type Services = {
  store: Store;
  verifyToken(token: string): Promise<User>;
  deleteAuthUser(uid: string): Promise<void>;
  /** False when Apple could not be told. */
  revokeApple(code: string): Promise<boolean>;
  now(): Date;
};

export type AppEnv = { Bindings: Env; Variables: {
    services: Services;
    /** Who is signed in. */
    user: User;
    /** Whose data this request is about: the user, or a child they are guardian of. */
    subject: string;
  } };
