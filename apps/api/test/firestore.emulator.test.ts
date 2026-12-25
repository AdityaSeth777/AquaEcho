import { randomUUID } from 'node:crypto';
import { expect, it } from 'vitest';
import { FirestoreStore } from '../src/firestore';
import { harness, profile, swim } from './helpers';

const host = process.env.FIRESTORE_EMULATOR_HOST;
if (!host) throw new Error('Run through `pnpm test:rules`, which starts the emulator');
const store = new FirestoreStore('demo-aquaecho', async () => 'owner', host);

it('saves, repeats, exports and deletes through real Firestore', async () => {
  const uid = `u-${randomUUID()}`;
  const { call } = harness({}, store);
  const ids = Array.from({ length: 27 }, () => randomUUID());
  expect((await call(uid, 'PUT', '/me', profile)).status).toBe(200);
  for (const id of ids) expect((await call(uid, 'PUT', `/sessions/${id}`, swim())).status).toBe(201);
  expect((await call(uid, 'PUT', `/sessions/${ids[0]}`, swim())).status).toBe(200);
  expect(await store.get(`users/${uid}/stats/all`)).toMatchObject({ sessions: 27, distanceM: 13_500 });

  const one = (await call(uid, 'GET', '/me/export')).body;
  const two = (await call(uid, 'GET', `/me/export?after=${one.next}`)).body;
  expect(new Set([...one.sessions, ...two.sessions].map((s: { id: string }) => s.id))).toEqual(new Set(ids));

  expect((await call(uid, 'DELETE', `/sessions/${ids[0]}`)).status).toBe(204);
  expect(await store.get(`users/${uid}/stats/all`)).toMatchObject({ sessions: 26 });
  expect((await call(uid, 'DELETE', '/me')).body).toEqual({ done: true });
  expect(await store.get(`users/${uid}`)).toBeNull();
  expect(await store.list(`users/${uid}/sessions`, 5)).toEqual([]);
});

it('does not lose totals when swims arrive at the same time', async () => {
  const uid = `u-${randomUUID()}`;
  const { call } = harness({}, store);
  await call(uid, 'PUT', '/me', profile);
  const res = await Promise.all([1, 2, 3].map(() => call(uid, 'PUT', `/sessions/${randomUUID()}`, swim())));
  const saved = res.filter((r) => r.status === 201).length;
  expect(saved).toBe(3);
  expect(await store.get(`users/${uid}/stats/all`)).toMatchObject({ sessions: saved });
}, 40_000);
