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
  it('never lets an under 18 create their own profile', async () => {
    const minor = { ...profile, ageBand: '13-17' };
    for (const MINORS_ENABLED of ['false', 'true']) {
      expect((await harness({ MINORS_ENABLED }).call('kid', 'PUT', '/me', minor)).body.error.code).toBe('minors_unavailable');
    }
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

describe('children', () => {
  const child = { displayName: 'Mina', ageBand: 'under-13', units: 'metres', pool: { length: 25, units: 'metres' }, consentVersion: profile.consentVersion, isGuardian: true, acceptedSafetyNotice: true };
  const family = async () => {
    const h = await withUser({ MINORS_ENABLED: 'true' });
    const added = await h.call('asha', 'PUT', `/minors/${ID}`, child);
    expect(added.status).toBe(201);
    return { ...h, kid: added.body.uid as string };
  };
  it('stays off until enabled, and needs guardian consent', async () => {
    expect((await (await withUser()).call('asha', 'PUT', `/minors/${ID}`, child)).body.error.code).toBe('minors_unavailable');
    const { call } = await withUser({ MINORS_ENABLED: 'true' });
    expect((await call('asha', 'PUT', `/minors/${ID}`, { ...child, isGuardian: false })).status).toBe(422);
    expect((await call('nobody', 'PUT', `/minors/${ID}`, child)).status).toBe(404);
  });
  it('lets only the guardian act for the child', async () => {
    const { call, store, kid } = await family();
    await call('ben', 'PUT', '/me', profile);
    expect((await call('ben', 'PUT', `/sessions/${ID}`, swim(), kid)).status).toBe(404);
    expect((await call('ben', 'GET', '/me/export', undefined, 'asha')).status).toBe(404);
    expect((await call('ben', 'DELETE', `/minors/${kid}`)).status).toBe(404);
    expect((await call('asha', 'PUT', `/sessions/${ID}`, swim(), kid)).status).toBe(201);
    expect(await store.get(`users/${kid}/stats/all`)).toMatchObject({ sessions: 1 });
    expect(await store.get('users/asha/stats/all')).toBeNull();
    expect((await call('asha', 'PATCH', '/me', { aiInsights: true }, kid)).status).toBe(403);
  });
  it('has the guardian approve and remove coaches', async () => {
    const { call, store, kid } = await family();
    await call('coach', 'PUT', '/me', { ...profile, displayName: 'Coach' });
    const { body } = await call('asha', 'POST', '/links/invite', undefined, kid);
    expect((await call('coach', 'POST', '/links/accept', { code: body.code })).body).toMatchObject({ swimmerUid: kid, swimmerName: 'Mina' });
    expect((await call('asha', 'DELETE', `/links/${kid}_coach`, undefined, kid)).status).toBe(204);
    expect(await store.get(`links/${kid}_coach`)).toMatchObject({ status: 'ended' });
  });
  it('deletes the child when consent is withdrawn or the guardian leaves', async () => {
    const { purgeUser } = await import('../src/account');
    for (const leave of ['consent', 'guardian']) {
      const h = await family();
      await h.call('asha', 'PUT', `/sessions/${ID}`, swim(), h.kid);
      if (leave === 'consent') expect((await h.call('asha', 'DELETE', `/minors/${h.kid}`)).body).toEqual({ done: true });
      else {
        await h.call('asha', 'DELETE', '/me');
        for (let i = 0; i < 5; i++) { const [d] = await h.store.list('deletions', 1); if (d) await purgeUser(h.services, d.id); }
      }
      const left = [...(h.store as unknown as { docs: Map<string, unknown> }).docs.keys()].filter((k) => !k.startsWith('auditLog/'));
      expect(left).toEqual(leave === 'consent' ? ['users/asha'] : []);
      expect(h.deletedAuth).toEqual(leave === 'consent' ? [] : ['asha']);
    }
  });
});

describe('watches', () => {
  it('pairs by code, then may only read settings and upload', async () => {
    const { call, store } = await withUser();
    const { body: start } = await call(null, 'POST', '/pair/start', { kind: 'wear-os' });
    expect((await call(null, 'POST', '/pair/claim', start)).status).toBe(202);
    expect((await call('asha', 'POST', '/devices/approve', { code: start.code })).body).toEqual({ kind: 'wear-os' });
    expect((await call('ben', 'POST', '/devices/approve', { code: start.code })).status).toBe(404);
    expect((await call(null, 'POST', '/pair/claim', { ...start, secret: 'x'.repeat(64) })).status).toBe(404);
    const { token } = (await call(null, 'POST', '/pair/claim', start)).body;
    expect((await call(null, 'POST', '/pair/claim', start)).status).toBe(404);

    expect((await call(token, 'GET', '/me')).body.displayName).toBe('Asha');
    expect((await call(token, 'PUT', `/sessions/${ID}`, swim())).status).toBe(201);
    for (const [m, p] of [['DELETE', '/me'], ['PATCH', '/me'], ['GET', '/me/export'], ['DELETE', `/sessions/${ID}`], ['POST', '/links/invite'], ['POST', '/devices']] as const) {
      expect((await call(token, m, p, m === 'GET' ? undefined : {})).status).toBe(403);
    }
    const [device] = await store.where('devices', 'uid', 'asha', 1);
    expect(JSON.stringify(device)).not.toContain(token);
    expect((await call('ben', 'DELETE', `/devices/${device!.id}`)).status).toBe(404);
    expect((await call('asha', 'DELETE', `/devices/${device!.id}`)).status).toBe(204);
    expect((await call(token, 'GET', '/me')).status).toBe(401);
  });
  it('cannot be steered to another swimmer by header', async () => {
    const { call } = await withUser();
    await call('ben', 'PUT', '/me', { ...profile, displayName: 'Ben' });
    const { token } = (await call('asha', 'POST', '/devices', { kind: 'apple-watch' })).body;
    expect((await call(token, 'GET', '/me', undefined, 'ben')).body.displayName).toBe('Asha');
  });
  it('limits pairing attempts', async () => {
    const { call } = harness({ PAIRING_LIMITER: { limit: async () => ({ success: false }) } });
    expect((await call(null, 'POST', '/pair/start', { kind: 'wear-os' })).status).toBe(429);
  });
  it('clears expired codes and keeps live ones', async () => {
    const h = await withUser();
    const { body } = await h.call(null, 'POST', '/pair/start', { kind: 'wear-os' });
    await h.store.transaction(async (tx) => tx.set('pairings/OLD', { expiresAt: '2026-12-25T09:00:00Z' }));
    await (await import('../src/account')).sweepExpired(h.services);
    expect((await h.store.list('pairings', 9)).map((r) => r.id)).toEqual([body.code]);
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
    const left = [...(h.store as unknown as { docs: Map<string, unknown> }).docs.keys()].filter((k) => !k.startsWith('auditLog/'));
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
    expect([...docs.keys()].filter((k) => !k.startsWith('auditLog/'))).toEqual([]);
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
