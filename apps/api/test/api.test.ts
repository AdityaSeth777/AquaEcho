import { describe, expect, it } from 'vitest';
import { isGrounded } from '../src/ai';
import { decode, encode } from '../src/firestore';
import { googleServices } from '../src/google';
import { ID, harness, profile, swim } from './helpers';

const withUser = async (env = {}, uid = 'asha') => {
  const h = harness(env);
  expect((await h.call(uid, 'PUT', '/me', profile)).status).toBe(200);
  return h;
};

describe('auth', () => {
  it('rejects missing and bad tokens', async () => {
    const { call } = harness();
    expect((await call(null, 'GET', '/me')).status).toBe(401);
    expect((await call('bad', 'GET', '/me')).body.error.code).toBe('unauthenticated');
  });
  it('refuses unsigned emulator tokens for a real project', () => {
    const { env } = harness({ FIREBASE_PROJECT_ID: 'aquaecho-prod', FIRESTORE_EMULATOR_HOST: 'x', FIREBASE_AUTH_EMULATOR_HOST: 'x' });
    expect(() => googleServices(env)).toThrow(/demo-/);
  });
  it('only allows listed origins', async () => {
    const { app, env } = harness();
    const from = (origin: string) => app.request('/health', { headers: { origin } }, env);
    expect((await from('https://app.test')).headers.get('access-control-allow-origin')).toBe('https://app.test');
    expect((await from('https://evil.test')).headers.get('access-control-allow-origin')).toBeNull();
  });
});

describe('profile', () => {
  it('keeps the first profile when setup is retried', async () => {
    const { call } = await withUser();
    expect((await call('asha', 'PUT', '/me', { ...profile, displayName: 'Other' })).body.displayName).toBe('Asha');
  });
  it('keeps minors out until the feature is switched on', async () => {
    const minor = { ...profile, ageBand: '13-17' };
    expect((await harness().call('kid', 'PUT', '/me', minor)).body.error.code).toBe('minors_unavailable');
    const { call } = harness({ MINORS_ENABLED: 'true' });
    expect((await call('kid', 'PUT', '/me', minor)).status).toBe(200);
    expect((await call('kid', 'PATCH', '/me', { aiInsights: true })).status).toBe(403);
    expect((await call('kid', 'POST', '/links/invite')).status).toBe(403);
  });
  it('requires the safety notice', async () =>
    expect((await harness().call('a', 'PUT', '/me', { ...profile, acceptedSafetyNotice: false })).status).toBe(422));
});

describe('swims', () => {
  it('counts a retried upload once', async () => {
    const { call, store } = await withUser();
    const first = await call('asha', 'PUT', `/sessions/${ID}`, swim());
    expect(first).toMatchObject({ status: 201, body: { session: { distanceM: 500 }, earned: ['first-swim', 'straight-line'] } });
    expect(await call('asha', 'PUT', `/sessions/${ID}`, swim())).toMatchObject({ status: 200, body: { earned: [] } });
    for (const p of ['all', '2026-12', '2026-W52']) {
      expect(await store.get(`users/asha/stats/${p}`)).toMatchObject({ sessions: 1, distanceM: 500, earlySessions: 1 });
    }
  });
  it('removes totals on delete and never lets the swim return', async () => {
    const { call, store } = await withUser();
    await call('asha', 'PUT', `/sessions/${ID}`, swim());
    expect((await call('asha', 'DELETE', `/sessions/${ID}`)).status).toBe(204);
    expect((await call('asha', 'DELETE', `/sessions/${ID}`)).status).toBe(204);
    expect(await store.get('users/asha/stats/all')).toMatchObject({ sessions: 0, distanceM: 0 });
    expect((await call('asha', 'PUT', `/sessions/${ID}`, swim())).status).toBe(410);
  });
  it('keeps two users with the same swim id apart', async () => {
    const { call, store } = await withUser();
    await call('ben', 'PUT', '/me', profile);
    await call('asha', 'PUT', `/sessions/${ID}`, swim());
    await call('ben', 'DELETE', `/sessions/${ID}`);
    expect(await store.get(`users/asha/sessions/${ID}`)).not.toBeNull();
  });
  it('rejects bad ids, bad bodies and users without a profile', async () => {
    const { call } = await withUser();
    expect((await call('asha', 'PUT', '/sessions/nope', swim())).status).toBe(422);
    expect((await call('asha', 'PUT', `/sessions/${ID}`, { ...swim(), durationS: 1 })).body.error.message).toMatch(/lengths/);
    expect((await call('ghost', 'PUT', `/sessions/${ID}`, swim())).status).toBe(404);
  });
});

describe('insights', () => {
  const slowing = () => { const s = swim(8); s.lengths.slice(-2).forEach((l) => (l.durationS = 33)); s.durationS = 300; return s; };
  const run = async (reply: string, optIn = true) => {
    const seen: unknown[] = [];
    const h = await withUser({ AI_MODEL: 'm', AI: { run: async (_: string, i: unknown) => { seen.push(i); return { response: reply }; } } });
    if (optIn) await h.call('asha', 'PATCH', '/me', { aiInsights: true });
    await h.call('asha', 'PUT', `/sessions/${ID}`, slowing());
    return { res: await h.call('asha', 'POST', `/sessions/${ID}/insight`), seen };
  };
  it('never calls the model without opt-in', async () => {
    const { res, seen } = await run('hi', false);
    expect(seen).toEqual([]);
    expect(res.body).toMatchObject({ summary: null });
    expect(res.body.facts).toHaveLength(2);
  });
  it('sends facts only, and drops wording with invented numbers', async () => {
    const good = await run('You were 10% slower over your last 2 lengths.');
    expect(good.res.body.summary).toMatch(/10%/);
    expect(JSON.stringify(good.seen)).not.toMatch(/Asha|asha|2026/);
    expect((await run('You burned 350 kcal!')).res.body.summary).toBeNull();
  });
  it('checks numbers', () => expect(isGrounded('up 6.5%', ['up 6%'])).toBe(false));
});

describe('goals', () => {
  it('caps the number of goals but allows edits', async () => {
    const { call } = await withUser();
    const goal = { metric: 'distanceM', period: 'week', target: 1000 };
    const id = (n: number) => `11111111-1111-4111-8111-1111111111${String(n).padStart(2, '0')}`;
    for (let i = 0; i < 10; i++) expect((await call('asha', 'PUT', `/goals/${id(i)}`, goal)).status).toBe(200);
    expect((await call('asha', 'PUT', `/goals/${id(10)}`, goal)).status).toBe(409);
    expect((await call('asha', 'PUT', `/goals/${id(0)}`, { ...goal, target: 2000 })).body.target).toBe(2000);
  });
});

describe('coach links', () => {
  const linked = async () => {
    const h = await withUser();
    await h.call('coach', 'PUT', '/me', { ...profile, displayName: 'Coach' });
    const { body } = await h.call('asha', 'POST', '/links/invite');
    return { ...h, code: body.code as string };
  };
  it('works once per code', async () => {
    const { call, code } = await linked();
    expect((await call('asha', 'POST', '/links/accept', { code })).status).toBe(409);
    expect((await call('coach', 'POST', '/links/accept', { code })).body).toMatchObject({ id: 'asha_coach', status: 'active' });
    expect((await call('coach', 'POST', '/links/accept', { code })).status).toBe(404);
  });
  it('rejects expired codes', async () => {
    const { call, code, store } = await linked();
    const invite = (await store.get(`invites/${code}`))!;
    await store.transaction(async (tx) => tx.set(`invites/${code}`, { ...invite, expiresAt: '2026-12-25T09:59:59Z' }));
    expect((await call('coach', 'POST', '/links/accept', { code })).status).toBe(404);
  });
  it('lets either side end it, and nobody else', async () => {
    const { call, code, store } = await linked();
    await call('coach', 'POST', '/links/accept', { code });
    expect((await call('stranger', 'DELETE', '/links/asha_coach')).status).toBe(404);
    expect((await call('coach', 'DELETE', '/links/asha_coach')).status).toBe(204);
    expect(await store.get('links/asha_coach')).toMatchObject({ status: 'ended' });
  });
});

describe('account deletion', () => {
  it('needs a recent sign-in', async () => {
    const { call } = await withUser();
    expect((await call('stale:asha', 'DELETE', '/me')).status).toBe(403);
  });
  it('removes everything about the user and nothing else', async () => {
    const h = await withUser();
    await h.call('coach', 'PUT', '/me', profile);
    const { body } = await h.call('asha', 'POST', '/links/invite');
    await h.call('coach', 'POST', '/links/accept', { code: body.code });
    await h.call('asha', 'POST', '/links/invite');
    await h.call('asha', 'PUT', `/sessions/${ID}`, swim());
    expect(await h.call('asha', 'DELETE', '/me')).toMatchObject({ status: 200, body: { done: true } });
    const left = [...(h.store as unknown as { docs: Map<string, unknown> }).docs.keys()];
    expect(left).toEqual(['users/coach']);
    expect(h.deletedAuth).toEqual(['asha']);
  });
  it('finishes large accounts across several runs', async () => {
    const h = await withUser();
    const docs = (h.store as unknown as { docs: Map<string, object> }).docs;
    for (let i = 0; i < 3000; i++) docs.set(`users/asha/sessions/${String(i).padStart(5, '0')}`, {});
    expect((await h.call('asha', 'DELETE', '/me')).status).toBe(202);
    expect((await h.call('asha', 'PUT', '/me', profile)).status).toBe(410);
    const { purgeUser } = await import('../src/account');
    let runs = 1;
    while (!(await purgeUser(h.services, 'asha'))) expect(++runs).toBeLessThan(5);
    expect(docs.size).toBe(0);
    expect(h.deletedAuth).toEqual(['asha']);
  });
});

describe('export', () => {
  it('pages through every swim', async () => {
    const h = await withUser();
    const docs = (h.store as unknown as { docs: Map<string, object> }).docs;
    for (let i = 0; i < 30; i++) docs.set(`users/asha/sessions/${String(i).padStart(3, '0')}`, { i });
    const one = (await h.call('asha', 'GET', '/me/export')).body;
    const two = (await h.call('asha', 'GET', `/me/export?after=${one.next}`)).body;
    expect([one.sessions.length, two.sessions.length, two.next]).toEqual([25, 5, null]);
  });
});

it('round-trips Firestore values', () => {
  const v = { a: 1, b: 1.5, c: null, d: [true, 'x', { e: [] }], f: {} };
  expect(decode(encode(v))).toEqual(v);
});
