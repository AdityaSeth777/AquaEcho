import { randomUUID } from 'node:crypto';
import { expect, it } from 'vitest';
import { createBackup, restoreBackup } from '../src/backup';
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

it('backs up and restores through real Firestore', async () => {
  const uid = `u-${randomUUID()}`;
  await harness({}, store).call(uid, 'PUT', '/me', profile);
  await store.transaction(async (tx) => tx.set(`users/${uid}/meta/numbers`, { half: 0.5, whole: 2, none: null, list: [{ a: 1 }], at: '2026-12-25T10:00:00Z' }));
  const key = Buffer.alloc(32, 7).toString('base64');
  const { file } = await createBackup(store, key);
  await expect(restoreBackup(store, file, key)).rejects.toThrow('already has data');
  const empty = new FirestoreStore(`demo-restore-${randomUUID().slice(0, 8)}`, async () => 'owner', host);
  await restoreBackup(empty, file, key);
  for (const path of [`users/${uid}`, `users/${uid}/meta/numbers`]) expect(await empty.get(path)).toEqual(await store.get(path));
}, 40_000);
