import { expect, it } from 'vitest';
import { createApiClient } from '../src/index';

const client = (reply: () => Promise<Response>, token: string | null = 't') =>
  createApiClient({ baseUrl: 'https://api.test', getToken: async () => token, fetch: reply });

it('marks failures as retryable or final', async () => {
  const err = (status: number) => client(async () => Response.json({ error: { code: 'x', message: 'm' } }, { status })).invite();
  await expect(err(503)).rejects.toMatchObject({ retryable: true, message: 'm' });
  await expect(err(410)).rejects.toMatchObject({ retryable: false });
  await expect(client(async () => { throw new TypeError(); }).invite()).rejects.toMatchObject({ code: 'offline', retryable: true });
  await expect(client(async () => new Response(), null).invite()).rejects.toMatchObject({ code: 'unauthenticated' });
});
it('names the swimmer only when acting for a child', async () => {
  const seen: (string | null)[] = [];
  const api = createApiClient({ baseUrl: '', getToken: async () => 't', fetch: async (_, init) => { seen.push(new Headers(init?.headers).get('x-swimmer')); return new Response(null, { status: 204 }); } });
  await api.deleteGoal('a');
  await api.forSwimmer('minor-1').deleteGoal('a');
  await api.forSwimmer('asha').deleteGoal('a');
  expect(seen).toEqual([null, 'minor-1', null]);
});
it('handles empty and non-JSON replies', async () => {
  await expect(client(async () => new Response(null, { status: 204 })).deleteGoal('a')).resolves.toBeUndefined();
  await expect(client(async () => new Response('<html>', { status: 502 })).invite()).rejects.toMatchObject({ code: 'internal' });
});
