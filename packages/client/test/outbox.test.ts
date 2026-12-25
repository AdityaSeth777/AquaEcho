import { ApiRequestError } from '@aquaecho/api-client';
import type { SessionInput } from '@aquaecho/schema';
import { beforeEach, expect, it, vi } from 'vitest';
import { createOutbox } from '../src/outbox';

const swim = { durationS: 1 } as SessionInput;
let data: Map<string, string>;
const storage = { getItem: async (k: string) => data.get(k) ?? null, setItem: async (k: string, v: string) => void data.set(k, v) };
beforeEach(() => { data = new Map(); });
const box = (save: (id: string) => Promise<unknown>, uid = 'a') => createOutbox(storage, { saveSession: save as never }, uid);

it('keeps swims while offline and sends them later, once', async () => {
  let online = false;
  const save = vi.fn(async () => { if (!online) throw new ApiRequestError('offline', 'x'); });
  const o = box(save);
  await Promise.all([o.add('1', swim), o.add('2', swim), o.add('1', swim)]);
  await o.flush();
  expect((await o.list()).map((q) => q.id)).toEqual(['1', '2']);
  online = true; save.mockClear();
  await Promise.all([o.flush(), o.flush()]);
  expect(await o.list()).toEqual([]);
  expect(save).toHaveBeenCalledTimes(2);
});
it('sets aside a refused swim without blocking the rest', async () => {
  const o = box(async (id) => { if (id === 'bad') throw new ApiRequestError('invalid', 'No good', 422); });
  await o.add('bad', swim); await o.add('ok', swim); await o.flush();
  expect(await o.list()).toEqual([{ id: 'bad', swim, problem: 'No good' }]);
});
it('drops a swim that was deleted elsewhere', async () => {
  const o = box(async () => { throw new ApiRequestError('gone', 'x', 410); });
  await o.add('1', swim); await o.flush();
  expect(await o.list()).toEqual([]);
});
it('keeps a swim added during an upload', async () => {
  const o = box(async (id) => { if (id === '1') await o.add('late', swim); });
  await o.add('1', swim); await o.flush();
  expect((await o.list()).map((q) => q.id)).toEqual(['late']);
});
it('separates users on a shared device', async () => {
  await box(async () => {}).add('1', swim);
  expect(await box(async () => {}, 'b').list()).toEqual([]);
});
