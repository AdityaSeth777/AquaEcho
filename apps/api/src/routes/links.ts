import { AcceptLink, linkId, type CoachLink, type Invite, type Profile } from '@aquaecho/schema';
import { Hono } from 'hono';
import type { AppEnv } from '../env';
import { ApiFailure } from '../errors';
import { parse } from '../validate';

/** No 0/O or 1/I: codes are read aloud and typed by hand. */
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const INVITE_HOURS = 24;
const newCode = () => [...crypto.getRandomValues(new Uint8Array(8))].map((b) => ALPHABET[b % ALPHABET.length]).join('');

export const links = new Hono<AppEnv>()
  .post('/invite', async (c) => {
    const { uid } = c.var.user;
    const { store, now } = c.var.services;
    const code = newCode();
    const invite = await store.transaction(async (tx) => {
      const profile = (await tx.getAll([`users/${uid}`]))[0] as Profile | null;
      if (!profile) throw new ApiFailure('not_found', 'Finish setting up your profile.');
      // Guardian approval arrives with minor accounts; until then minors cannot share.
      if (profile.ageBand !== 'adult') throw new ApiFailure('forbidden', 'A guardian must approve coaches.');
      const next: Invite = {
        code, swimmerUid: uid, swimmerName: profile.displayName,
        expiresAt: new Date(now().getTime() + INVITE_HOURS * 3_600_000).toISOString(),
      };
      tx.set(`invites/${code}`, next);
      return next;
    });
    return c.json({ code: invite.code, expiresAt: invite.expiresAt }, 201);
  })
  .post('/accept', async (c) => {
    const { code } = await parse(c, AcceptLink);
    const { uid } = c.var.user;
    const { store, now } = c.var.services;
    const link = await store.transaction(async (tx) => {
      const [invite, coach] = (await tx.getAll([`invites/${code}`, `users/${uid}`])) as [Invite | null, Profile | null];
      if (!coach) throw new ApiFailure('not_found', 'Finish setting up your profile.');
      if (!invite || Date.parse(invite.expiresAt) < now().getTime()) {
        throw new ApiFailure('not_found', 'That code is wrong or has expired.');
      }
      if (coach.ageBand !== 'adult') throw new ApiFailure('forbidden', 'Coaches must be adults.');
      if (invite.swimmerUid === uid) throw new ApiFailure('conflict', 'You cannot coach yourself.');
      const next: CoachLink = {
        id: linkId(invite.swimmerUid, uid), swimmerUid: invite.swimmerUid, swimmerName: invite.swimmerName,
        coachUid: uid, coachName: coach.displayName, status: 'active', createdAt: now().toISOString(),
      };
      tx.set(`links/${next.id}`, next);
      tx.delete(`invites/${code}`);
      return next;
    });
    return c.json(link, 201);
  })
  .delete('/:id', async (c) => {
    const path = `links/${c.req.param('id')}`;
    const { uid } = c.var.user;
    await c.var.services.store.transaction(async (tx) => {
      const link = (await tx.getAll([path]))[0] as CoachLink | null;
      if (!link || (link.swimmerUid !== uid && link.coachUid !== uid)) throw new ApiFailure('not_found', 'Link not found.');
      tx.set(path, { ...link, status: 'ended' });
    });
    return c.body(null, 204);
  });
