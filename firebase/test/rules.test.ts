import { readFileSync } from 'node:fs';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, doc, getDoc, getDocs, query, setDoc, where } from 'firebase/firestore';
import { afterAll, beforeAll, describe, it } from 'vitest';

let env: RulesTestEnvironment;
const as = (uid: string | null) => (uid ? env.authenticatedContext(uid) : env.unauthenticatedContext()).firestore();
const OWN = ['users/asha', 'users/asha/sessions/s', 'users/asha/stats/all', 'users/asha/goals/g', 'users/asha/meta/achievements', 'users/asha/insights/s'];
const SHARED = ['users/asha/sessions/s', 'users/asha/stats/all', 'users/asha/goals/g'];

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-aquaecho-rules',
    firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8') },
  });
  await env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore();
    for (const p of [...OWN, 'invites/CODE', 'deletions/asha']) await setDoc(doc(db, p), { x: 1 });
    await setDoc(doc(db, 'links/asha_coach'), { swimmerUid: 'asha', coachUid: 'coach', status: 'active' });
    await setDoc(doc(db, 'links/asha_former'), { swimmerUid: 'asha', coachUid: 'former', status: 'ended' });
  });
});
afterAll(() => env.cleanup());

describe('reads', () => {
  it.each(OWN)('owner reads %s; strangers and guests cannot', async (p) => {
    await assertSucceeds(getDoc(doc(as('asha'), p)));
    await assertFails(getDoc(doc(as('stranger'), p)));
    await assertFails(getDoc(doc(as(null), p)));
  });
  it.each(OWN)('coach access to %s', async (p) => {
    const read = getDoc(doc(as('coach'), p));
    await (SHARED.includes(p) ? assertSucceeds(read) : assertFails(read));
    await assertFails(getDoc(doc(as('former'), p)));
  });
  it('coach lists swims; the swimmer gets no access back', async () => {
    await assertSucceeds(getDocs(collection(as('coach'), 'users/asha/sessions')));
    await assertFails(getDocs(collection(as('asha'), 'users/coach/sessions')));
  });
  it('links are visible to their two parties only', async () => {
    const mine = (uid: string, f: string) => getDocs(query(collection(as(uid), 'links'), where(f, '==', uid)));
    await assertSucceeds(mine('asha', 'swimmerUid'));
    await assertSucceeds(mine('coach', 'coachUid'));
    await assertFails(getDoc(doc(as('stranger'), 'links/asha_coach')));
    await assertFails(getDocs(collection(as('asha'), 'links')));
  });
  it('nobody reads invites or deletions', async () => {
    await assertFails(getDoc(doc(as('asha'), 'invites/CODE')));
    await assertFails(getDoc(doc(as('asha'), 'deletions/asha')));
  });
});

describe('writes', () => {
  it.each([...OWN, 'links/asha_coach', 'links/asha_stranger', 'invites/NEW'])('nobody writes %s directly', async (p) => {
    for (const uid of ['asha', 'coach', 'stranger']) await assertFails(setDoc(doc(as(uid), p), { status: 'active' }));
  });
});
