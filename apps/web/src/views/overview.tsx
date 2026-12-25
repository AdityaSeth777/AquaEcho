'use client';
import type { Goal, PeriodStats, Session } from '@aquaecho/schema';
import { limit, orderBy } from 'firebase/firestore';
import Link from 'next/link';
import { useState } from 'react';
import { useCollection, useDocument, useProfile } from '@/lib/data';
import { currentPeriods } from '@/lib/today';
import { Button, Loaded } from '@/ui';
import { SwimList, Totals } from '@/ui/swims';
import { GoalList } from './goals';

export const useSwims = (uid: string | null, n: number) =>
  useCollection<Session>(uid && `users/${uid}/sessions`, String(n), () => [orderBy('startedAt', 'desc'), limit(n)]);

const AddLink = () => <Link className="button" href="/app/add/">Add a swim</Link>;

export function Overview() {
  const { uid, units } = useProfile();
  const { week } = currentPeriods();
  const stats = useDocument<PeriodStats>(`users/${uid}/stats/${week}`);
  const goals = useCollection<Goal>(`users/${uid}/goals`, 'all', () => []);
  const swims = useSwims(uid, 5);
  return (
    <>
      <div className="section-head"><h1>This week</h1><AddLink /></div>
      <Loaded value={stats}>{(s) => <Totals stats={s} units={units} />}</Loaded>
      <Loaded value={goals}>{(g) => (g.length ? <section className="stack"><h2>Goals</h2><GoalList goals={g} /></section> : null)}</Loaded>
      <section className="stack">
        <h2>Latest swims</h2>
        <Loaded value={swims}>{(s) => (s.length ? <SwimList swims={s} units={units} /> : <p>No swims yet. Add one by hand to get started.</p>)}</Loaded>
      </section>
    </>
  );
}

const PAGE = 20;
export function Swims() {
  const { uid, units } = useProfile();
  const [count, setCount] = useState(PAGE);
  const all = useDocument<PeriodStats>(`users/${uid}/stats/all`);
  const swims = useSwims(uid, count);
  return (
    <>
      <div className="section-head"><h1>Swims</h1><AddLink /></div>
      <Loaded value={all}>{(s) => <section className="stack"><h2>All time</h2><Totals stats={s} units={units} /></section>}</Loaded>
      <Loaded value={swims}>{(s) => (
        <section className="stack">
          <h2>History</h2>
          {s.length ? <SwimList swims={s} units={units} /> : <p>No swims yet. Add one by hand to get started.</p>}
          {s.length === count && <Button quiet onClick={() => setCount(count + PAGE)}>Show older swims</Button>}
        </section>
      )}</Loaded>
    </>
  );
}
