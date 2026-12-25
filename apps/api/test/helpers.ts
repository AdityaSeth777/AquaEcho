import { CONSENT_VERSION } from '@aquaecho/schema';
import { createApp } from '../src/app';
import type { Env, Services } from '../src/env';
import type { Store } from '../src/store';
import { MemoryStore } from './memory';

export const NOW = new Date('2026-12-25T10:00:00Z');
export const ID = '11111111-1111-4111-8111-111111111111';
export const profile = {
  displayName: 'Asha', ageBand: 'adult', units: 'metres', pool: { length: 25, units: 'metres' },
  consentVersion: CONSENT_VERSION, acceptedSafetyNotice: true,
};
export const swim = (lengths = 20) => ({
  startedAt: '2026-12-25T07:30:00Z', localDate: '2026-12-25', localHour: 7, durationS: lengths * 30,
  pool: { length: 25, units: 'metres' }, stroke: 'freestyle', source: 'iphone', appVersion: '1',
  algorithmVersion: '1',
  lengths: Array.from({ length: lengths }, () => ({ durationS: 30, restAfterS: 0, strokes: 18, veers: [] })),
});

/** The bearer token is the user id. "stale:" marks an old sign-in. */
export function harness(envPatch: Partial<Env> = {}, store: Store = new MemoryStore()) {
  const deletedAuth: string[] = [];
  const services: Services = {
    store, now: () => NOW,
    verifyToken: async (t) => {
      if (t === 'bad') throw new Error('bad token');
      const stale = t.startsWith('stale:');
      return { uid: t.replace('stale:', ''), authTime: NOW.getTime() / 1000 - (stale ? 9999 : 10) };
    },
    revokeApple: async () => true,
    deleteAuthUser: async (uid) => void deletedAuth.push(uid),
  };
  const env: Env = {
    FIREBASE_PROJECT_ID: 'demo-aquaecho', ALLOWED_ORIGINS: 'https://app.test', MINORS_ENABLED: 'false', AI_MODEL: '', ...envPatch,
  };
  const app = createApp(() => services);
  const call = async (as: string | null, method: string, path: string, body?: unknown, swimmer?: string) => {
    const res = await app.request(path.startsWith('/pair') ? path : `/v1${path}`, {
      method,
      headers: { 'content-type': 'application/json', ...(as ? { authorization: `Bearer ${as}` } : {}), ...(swimmer ? { 'x-swimmer': swimmer } : {}) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    }, env);
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : null };
  };
  return { app, call, store, env, deletedAuth, services };
}
