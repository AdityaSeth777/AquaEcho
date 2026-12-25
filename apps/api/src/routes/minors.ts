import { CreateMinor, DEFAULT_CUES, Id, MINOR_PREFIX, type Profile } from '@aquaecho/schema';
import { Hono } from 'hono';
import { audit, purgeUser } from '../account';
import type { AppEnv } from '../env';
import { ApiFailure } from '../errors';
import { parse } from '../validate';

const MAX_CHILDREN = 10;

export const minors = new Hono<AppEnv>()
  /** The client chooses the id, so a retry cannot add the same child twice. */
  .put('/:id', async (c) => {
    if (c.env.MINORS_ENABLED !== 'true') throw new ApiFailure('minors_unavailable', 'AquaEcho is not open to under 18s yet.');
    const id = Id.safeParse(c.req.param('id'));
    if (!id.success) throw new ApiFailure('invalid', 'Invalid id.');
    const { isGuardian: _, acceptedSafetyNotice: __, ...input } = await parse(c, CreateMinor);
    const { uid: guardianUid } = c.var.user;
    const { store, now } = c.var.services;
    const uid = MINOR_PREFIX + id.data;
    const at = now().toISOString();
    if ((await store.where('users', 'guardianUid', guardianUid, MAX_CHILDREN)).length >= MAX_CHILDREN) {
      throw new ApiFailure('conflict', `You can add up to ${MAX_CHILDREN} children.`);
    }
    const profile = await store.transaction(async (tx) => {
      const [guardian, existing, deletion] = (await tx.getAll([`users/${guardianUid}`, `users/${uid}`, `deletions/${uid}`])) as [Profile | null, Profile | null, unknown];
      if (!guardian) throw new ApiFailure('not_found', 'Finish setting up your own profile first.');
      if (guardian.ageBand !== 'adult') throw new ApiFailure('forbidden', 'Guardians must be adults.');
      if (deletion || (existing && existing.guardianUid !== guardianUid)) throw new ApiFailure('conflict', 'Try adding this child again.');
      if (existing) return existing;
      const next: Profile = { ...input, uid, guardianUid, cues: DEFAULT_CUES, aiInsights: false, consentAt: at, createdAt: at };
      tx.set(`users/${uid}`, next);
      audit(tx, 'guardian-consent-given', guardianUid, uid, at);
      return next;
    });
    return c.json(profile, 201);
  })
  /** Withdrawing consent deletes everything held about the child. */
  .delete('/:uid', async (c) => {
    const uid = c.req.param('uid');
    const { services, user } = c.var;
    await services.store.transaction(async (tx) => {
      const child = uid.startsWith(MINOR_PREFIX) ? ((await tx.getAll([`users/${uid}`]))[0] as Profile | null) : null;
      if (child?.guardianUid !== user.uid) throw new ApiFailure('not_found', 'Swimmer not found.');
      const at = services.now().toISOString();
      tx.set(`deletions/${uid}`, { uid, requestedAt: at });
      audit(tx, 'guardian-consent-withdrawn', user.uid, uid, at);
    });
    const done = await purgeUser(services, uid);
    return c.json({ done }, done ? 200 : 202);
  });
