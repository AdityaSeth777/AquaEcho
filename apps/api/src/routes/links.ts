import { AcceptLink, linkId, type CoachLink, type Invite, type Profile } from '@aquaecho/schema';
import { Hono } from 'hono';
import { audit } from '../account';
import { newCode } from '../codes';
import type { AppEnv } from '../env';
import { ApiFailure } from '../errors';
import { parse } from '../validate';

const INVITE_HOURS = 24;

export const links = new Hono<AppEnv>()
  .post('/invite', async (c) => {
    const uid = c.var.subject;
    const { store, now } = c.var.services;
    const code = newCode();
    const invite = await store.transaction(async (tx) => {
      const profile = (await tx.getAll([`users/${uid}`]))[0] as Profile | null;
      if (!profile) throw new ApiFailure('not_found', 'Finish setting up your profile.');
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
      const swimmer = (await tx.getAll([`users/${invite.swimmerUid}`]))[0] as Profile | null;
      if (!swimmer) throw new ApiFailure('not_found', 'That code is wrong or has expired.');
      if (invite.swimmerUid === uid || swimmer.guardianUid === uid) throw new ApiFailure('conflict', 'You already have access to this swimmer.');
      const next: CoachLink = {
        id: linkId(invite.swimmerUid, uid), swimmerUid: invite.swimmerUid, swimmerName: invite.swimmerName,
        coachUid: uid, coachName: coach.displayName, status: 'active', createdAt: now().toISOString(),
      };
      tx.set(`links/${next.id}`, next);
      audit(tx, 'coach-linked', uid, invite.swimmerUid, next.createdAt);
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
      if (!link || (link.swimmerUid !== c.var.subject && link.coachUid !== uid)) throw new ApiFailure('not_found', 'Link not found.');
      tx.set(path, { ...link, status: 'ended' });
      audit(tx, 'coach-unlinked', uid, link.swimmerUid, c.var.services.now().toISOString());
    });
    return c.body(null, 204);
  });
