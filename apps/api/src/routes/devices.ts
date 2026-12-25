import { ApprovePairing, ClaimPairing, DEVICE_TOKEN_PREFIX, StartPairing, type Device, type DeviceKind } from '@aquaecho/schema';
import { Hono, type Context } from 'hono';
import { hash, newCode, newSecret } from '../codes';
import type { AppEnv } from '../env';
import { ApiFailure } from '../errors';
import type { Tx } from '../store';
import { parse } from '../validate';

type Pairing = { kind: DeviceKind; secretHash: string; expiresAt: string; uid: string | null; ownerUid: string | null };
const PAIRING_MINUTES = 10;
const expired = (p: Pairing, now: Date) => Date.parse(p.expiresAt) < now.getTime();

/** Only the hash is stored: the token exists on the watch and nowhere else. */
async function issue(tx: Tx, owner: { uid: string; ownerUid: string }, kind: DeviceKind, now: Date, token: string) {
  const id = await hash(token);
  const device: Device = { id, ...owner, kind, createdAt: now.toISOString() };
  tx.set(`devices/${id}`, device);
}
const newToken = () => DEVICE_TOKEN_PREFIX + newSecret();

async function limited(c: Context<AppEnv>) {
  const key = c.req.header('cf-connecting-ip') ?? 'local';
  if (c.env.PAIRING_LIMITER && !(await c.env.PAIRING_LIMITER.limit({ key })).success) {
    throw new ApiFailure('rate_limited', 'Too many attempts. Try again in a minute.');
  }
}

/** Called by a watch that has no account yet. It shows the code, then asks until someone approves it. */
export const pairing = new Hono<AppEnv>()
  .post('/start', async (c) => {
    await limited(c);
    const { kind } = await parse(c, StartPairing);
    const { store, now } = c.var.services;
    const [code, secret] = [newCode(), newSecret()];
    const expiresAt = new Date(now().getTime() + PAIRING_MINUTES * 60_000).toISOString();
    const record: Pairing = { kind, secretHash: await hash(secret), expiresAt, uid: null, ownerUid: null };
    await store.transaction(async (tx) => tx.set(`pairings/${code}`, record));
    return c.json({ code, secret, expiresAt }, 201);
  })
  .post('/claim', async (c) => {
    await limited(c);
    const { code, secret } = await parse(c, ClaimPairing);
    const { store, now } = c.var.services;
    const token = newToken();
    const secretHash = await hash(secret);
    const ready = await store.transaction(async (tx) => {
      const p = /^\w+$/.test(code) ? ((await tx.getAll([`pairings/${code}`]))[0] as Pairing | null) : null;
      if (!p || p.secretHash !== secretHash || expired(p, now())) throw new ApiFailure('not_found', 'This code has expired. Start again.');
      if (!p.uid || !p.ownerUid) return false;
      await issue(tx, { uid: p.uid, ownerUid: p.ownerUid }, p.kind, now(), token);
      tx.delete(`pairings/${code}`);
      return true;
    });
    return ready ? c.json({ token }) : c.json({ token: null }, 202);
  });

export const devices = new Hono<AppEnv>()
  /** The phone app asks for a token and hands it to the watch, so nobody has to type a code. */
  .post('/', async (c) => {
    const { kind } = await parse(c, StartPairing);
    const { store, now } = c.var.services;
    const token = newToken();
    await store.transaction(async (tx) => {
      if (!(await tx.getAll([`users/${c.var.subject}`]))[0]) throw new ApiFailure('not_found', 'Finish setting up your profile.');
      await issue(tx, { uid: c.var.subject, ownerUid: c.var.user.uid }, kind, now(), token);
    });
    return c.json({ token }, 201);
  })
  .post('/approve', async (c) => {
    const { code } = await parse(c, ApprovePairing);
    const { store, now } = c.var.services;
    const kind = await store.transaction(async (tx) => {
      const [p, profile] = (await tx.getAll([`pairings/${code}`, `users/${c.var.subject}`])) as [Pairing | null, unknown];
      if (!profile) throw new ApiFailure('not_found', 'Finish setting up your profile.');
      if (!p || p.uid || expired(p, now())) throw new ApiFailure('not_found', 'That code is wrong or has expired.');
      tx.set(`pairings/${code}`, { ...p, uid: c.var.subject, ownerUid: c.var.user.uid });
      return p.kind;
    });
    return c.json({ kind });
  })
  .delete('/:id', async (c) => {
    const path = `devices/${c.req.param('id')}`;
    await c.var.services.store.transaction(async (tx) => {
      const d = (await tx.getAll([path]))[0] as Device | null;
      if (d?.ownerUid !== c.var.user.uid) throw new ApiFailure('not_found', 'Watch not found.');
      tx.delete(path);
    });
    return c.body(null, 204);
  });
