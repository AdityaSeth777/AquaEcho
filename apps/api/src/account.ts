import { MINOR_PREFIX } from '@aquaecho/schema';
import type { Services } from './env';
import type { Tx } from './store';

const PAGE = 200;
/** The free Workers plan allows 50 outgoing requests per call, so stop well short of that. */
const MAX_STEPS = 12;
/** For consent, sharing and deletion: who did what, to whom, and when. No swim data. */
export const audit = (tx: Tx, type: string, actorUid: string, subjectUid: string, at: string) =>
  tx.set(`auditLog/${crypto.randomUUID()}`, { type, actorUid, subjectUid, at });

/** Everything stored under one user. Deletion and backup both use this list. */
export const SUBCOLLECTIONS = ['sessions', 'stats', 'goals', 'meta', 'insights', 'deletedSessions'];

/** Deletes a bounded amount. Returns true once nothing is left. Safe to call repeatedly. */
export async function purgeUser({ store, deleteAuthUser }: Services, uid: string): Promise<boolean> {
  let steps = 0;
  const drain = async (next: () => Promise<string[]>) => {
    while (steps < MAX_STEPS) {
      steps++;
      const paths = await next();
      if (!paths.length) return true;
      await store.deleteMany(paths);
      if (paths.length < PAGE) return true;
    }
    return false;
  };
  const matching = (collection: string, field: string) => async () =>
    (await store.where(collection, field, uid, PAGE)).map((d) => `${collection}/${d.id}`);

  // Links first, so coaches lose access before anything else happens.
  if (!(await drain(matching('links', 'swimmerUid')))) return false;
  if (!(await drain(matching('links', 'coachUid')))) return false;
  if (!(await drain(matching('invites', 'swimmerUid')))) return false;
  if (!(await drain(matching('devices', 'uid')))) return false;
  if (!(await drain(matching('devices', 'ownerUid')))) return false;
  // A child's profile cannot outlive the guardian who consented to it.
  const children = await store.where('users', 'guardianUid', uid, 20);
  if (children.length) {
    await store.transaction(async (tx) => {
      for (const c of children) tx.set(`deletions/${c.id}`, { uid: c.id, managed: true });
    });
    await store.deleteMany(children.map((c) => `users/${c.id}`));
    return false;
  }
  for (const sub of SUBCOLLECTIONS) {
    const path = `users/${uid}/${sub}`;
    if (!(await drain(async () => (await store.list(path, PAGE)).map((d) => `${path}/${d.id}`)))) return false;
  }
  await store.deleteMany([`users/${uid}`]);
  // Children have no sign-in to delete.
  if (!uid.startsWith(MINOR_PREFIX)) await deleteAuthUser(uid);
  await store.deleteMany([`deletions/${uid}`]);
  return true;
}

/** Codes are already refused once expired. This only stops them piling up. */
export async function sweepExpired({ store, now }: Services) {
  for (const collection of ['pairings', 'invites']) {
    const rows = await store.list(collection, PAGE);
    await store.deleteMany(rows.filter((r) => Date.parse(String(r.data.expiresAt)) < now().getTime()).map((r) => `${collection}/${r.id}`));
  }
}
