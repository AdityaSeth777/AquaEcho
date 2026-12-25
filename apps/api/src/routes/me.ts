import { CreateProfile, DEFAULT_CUES, DeleteAccount, UpdateProfile, type Profile } from '@aquaecho/schema';
import { Hono } from 'hono';
import { audit, purgeUser } from '../account';
import type { AppEnv } from '../env';
import { ApiFailure } from '../errors';
import { parse } from '../validate';

const RECENT_SIGN_IN_S = 600;
const EXPORT_PAGE = 25;

export const me = new Hono<AppEnv>()
  .get('/', async (c) => {
    const profile = await c.var.services.store.get(`users/${c.var.subject}`);
    if (!profile) throw new ApiFailure('not_found', 'Finish setting up your profile.');
    return c.json(profile as Profile);
  })
  .put('/', async (c) => {
    const input = await parse(c, CreateProfile);
    if (input.ageBand !== 'adult') {
      throw new ApiFailure('minors_unavailable', c.env.MINORS_ENABLED === 'true'
        ? 'If you are under 18, ask a parent or guardian to create an account and add you.'
        : 'AquaEcho is not open to under 18s yet.');
    }
    const { uid } = c.var.user;
    const now = c.var.services.now().toISOString();
    const { acceptedSafetyNotice: _, ...rest } = input;
    const created: Profile = {
      ...rest, uid, cues: DEFAULT_CUES, aiInsights: false, consentAt: now, createdAt: now,
    };
    const profile = await c.var.services.store.transaction(async (tx) => {
      const [existing, deletion] = await tx.getAll([`users/${uid}`, `deletions/${uid}`]);
      if (deletion) throw new ApiFailure('gone', 'This account is being deleted.');
      if (existing) return existing as Profile;
      tx.set(`users/${uid}`, created);
      audit(tx, 'consent-given', uid, uid, now);
      return created;
    });
    return c.json(profile);
  })
  .patch('/', async (c) => {
    const patch = await parse(c, UpdateProfile);
    const path = `users/${c.var.subject}`;
    const updated = await c.var.services.store.transaction(async (tx) => {
      const profile = (await tx.getAll([path]))[0] as Profile | null;
      if (!profile) throw new ApiFailure('not_found', 'Finish setting up your profile.');
      if (patch.aiInsights && profile.ageBand !== 'adult') {
        throw new ApiFailure('forbidden', 'AI insights are only available to adults.');
      }
      const next = { ...profile, ...patch };
      tx.set(path, next);
      return next;
    });
    return c.json(updated);
  })
  .get('/export', async (c) => {
    const { store } = c.var.services;
    const base = `users/${c.var.subject}`;
    const after = c.req.query('after');
    const sessions = await store.list(`${base}/sessions`, EXPORT_PAGE, after);
    const next = sessions.length === EXPORT_PAGE ? sessions.at(-1)!.id : null;
    if (after) return c.json({ sessions: sessions.map((s) => s.data), next });
    const [profile, stats, goals, meta, insights] = await Promise.all([
      store.get(base),
      ...['stats', 'goals', 'meta', 'insights'].map((s) => store.list(`${base}/${s}`, 200)),
    ]);
    const data = (rows: typeof sessions | undefined) => (rows ?? []).map((r) => r.data);
    return c.json({
      profile, sessions: data(sessions), stats: data(stats), goals: data(goals),
      achievements: data(meta), insights: data(insights), next,
    });
  })
  .delete('/', async (c) => {
    const { services, user } = c.var;
    if (services.now().getTime() / 1000 - user.authTime > RECENT_SIGN_IN_S) {
      throw new ApiFailure('forbidden', 'For your safety, sign in again before deleting your account.');
    }
    if (c.var.subject !== user.uid) throw new ApiFailure('invalid', 'Remove a child from their own page.');
    const { appleCode } = (await c.req.text()) ? await parse(c, DeleteAccount) : {};
    const appleRevoked = appleCode ? await services.revokeApple(appleCode) : undefined;
    const now = services.now().toISOString();
    await services.store.transaction(async (tx) => {
      tx.set(`deletions/${user.uid}`, { uid: user.uid, requestedAt: now });
      audit(tx, 'account-deleted', user.uid, user.uid, now);
    });
    // Whatever does not fit in this request is finished by the hourly job.
    const done = await purgeUser(services, user.uid);
    return c.json({ done, appleRevoked }, done ? 200 : 202);
  });
