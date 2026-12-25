import type { Services } from './env';

const PAGE = 200;
/** The free Workers plan allows 50 outgoing requests per call, so stop well short of that. */
const MAX_STEPS = 12;
const SUBCOLLECTIONS = ['sessions', 'stats', 'goals', 'meta', 'insights', 'deletedSessions'];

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
  for (const sub of SUBCOLLECTIONS) {
    const path = `users/${uid}/${sub}`;
    if (!(await drain(async () => (await store.list(path, PAGE)).map((d) => `${path}/${d.id}`)))) return false;
  }
  await store.deleteMany([`users/${uid}`]);
  await deleteAuthUser(uid);
  await store.deleteMany([`deletions/${uid}`]);
  return true;
}
