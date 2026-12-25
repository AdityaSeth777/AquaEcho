import { expect, it } from 'vitest';
import { createBackup, openBackup, readAll, restoreBackup } from '../src/backup';
import { harness, profile, swim } from './helpers';
import { MemoryStore } from './memory';

const key = btoa(String.fromCharCode(...new Uint8Array(32).fill(7)));
const other = btoa(String.fromCharCode(...new Uint8Array(32).fill(8)));
const all = async (s: MemoryStore) => { const out = []; for await (const r of readAll(s)) out.push(r); return out; };

it('brings everything back, and only with the right key into an empty database', async () => {
  const store = new MemoryStore();
  const { call } = harness({}, store);
  await call('asha', 'PUT', '/me', profile);
  await call('asha', 'PUT', `/sessions/${crypto.randomUUID()}`, swim());
  for (let i = 0; i < 310; i++) store.docs.set(`users/asha/goals/g${i}`, { i, half: 0.5, none: null });
  const { file, count } = await createBackup(store, key);
  // Every stored document must be in the backup, so a new collection cannot be forgotten.
  expect(count).toBe(store.docs.size);
  expect(new TextDecoder().decode(file)).not.toContain('Asha');

  await expect(openBackup(file, other)).rejects.toThrow('Wrong key');
  const damaged = file.slice(); damaged[40]! ^= 1;
  await expect(openBackup(damaged, key)).rejects.toThrow('damaged');
  await expect(restoreBackup(store, file, key)).rejects.toThrow('already has data');

  const fresh = new MemoryStore();
  expect(await restoreBackup(fresh, file, key)).toBe(count);
  expect(await all(fresh)).toEqual(await all(store));
  await expect(createBackup(store, 'c2hvcnQ=')).rejects.toThrow('32 random bytes');
});
