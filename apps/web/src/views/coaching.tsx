'use client';
import { linkId, type CoachLink, type Goal, type PeriodStats } from '@aquaecho/schema';
import { where } from 'firebase/firestore';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useCollection, useDocument, useProfile } from '@/lib/data';
import { firebase } from '@/lib/firebase';
import { currentPeriods } from '@/lib/today';
import { Button, Confirm, ErrorText, Field, Form, Loaded, useAction } from '@/ui';
import { SwimList, Totals } from '@/ui/swims';
import { GoalList } from './goals';
import { useSwims } from './overview';

const active = (links: CoachLink[]) => links.filter((l) => l.status === 'active');

export function Coaching() {
  const { uid } = useProfile();
  const coaches = useCollection<CoachLink>('links', `s${uid}`, () => [where('swimmerUid', '==', uid)]);
  const swimmers = useCollection<CoachLink>('links', `c${uid}`, () => [where('coachUid', '==', uid)]);
  const [code, setCode] = useState<string | null>(null);
  const [entered, setEntered] = useState('');
  const invite = useAction();
  const accept = useAction();
  return (
    <>
      <h1>Coaching</h1>
      <section className="stack">
        <h2>Your coaches</h2>
        <Loaded value={coaches}>{(l) => (active(l).length ? (
          <ul className="plain">{active(l).map((c) => (
            <li key={c.id} className="section-head"><h3>{c.coachName}</h3>
              <Confirm trigger={`Remove ${c.coachName}`} title={`Remove ${c.coachName}?`} body="They will lose access to your swims immediately." action="Remove coach" onConfirm={() => firebase().api.endLink(c.id)} />
            </li>
          ))}</ul>
        ) : <p>No coaches yet. A coach you invite can see your swims, totals and goals, but cannot change them.</p>)}</Loaded>
        <Button busy={invite.busy} onClick={() => invite.run(async () => setCode((await firebase().api.invite()).code))}>Create coach code</Button>
        <div role="status">{code && <><p>Give this code to your coach. It works once, within 24 hours.</p><p className="code"><span aria-hidden="true">{code}</span><span className="sr-only">{code.split('').join(', ')}</span></p></>}</div>
        {invite.error && <ErrorText>{invite.error}</ErrorText>}
      </section>
      <section className="stack">
        <h2>Swimmers you coach</h2>
        <Loaded value={swimmers}>{(l) => (active(l).length ? (
          <ul className="swims">{active(l).map((s) => <li key={s.id}><Link href={`/app/swimmer/?id=${s.swimmerUid}`}><strong>{s.swimmerName}</strong></Link></li>)}</ul>
        ) : <p>No swimmers yet. Ask a swimmer for their coach code.</p>)}</Loaded>
        <Form onSubmit={() => accept.run(async () => { await firebase().api.acceptInvite(entered.replace(/\s/g, '').toUpperCase()); setEntered(''); })}>
          <Field label="Coach code" hint="8 letters and numbers" required autoComplete="off" autoCapitalize="characters" spellCheck={false} value={entered} onChange={(e) => setEntered(e.target.value)} />
          {accept.error && <ErrorText>{accept.error}</ErrorText>}
          <div><Button quiet type="submit" busy={accept.busy}>Add swimmer</Button></div>
        </Form>
      </section>
    </>
  );
}

export function Swimmer() {
  const me = useProfile();
  const id = useSearchParams().get('id');
  const link = useCollection<CoachLink>('links', `c${me.uid}`, () => [where('coachUid', '==', me.uid)]);
  return <Loaded value={link}>{(all) => {
    const l = active(all).find((x) => id && x.id === linkId(id, me.uid));
    return l ? <SwimmerDetail link={l} /> : <><h1>Swimmer not found</h1><p>They may have removed your access. <Link href="/app/coach/">Go to coaching</Link>.</p></>;
  }}</Loaded>;
}

function SwimmerDetail({ link }: { link: CoachLink }) {
  const { units } = useProfile();
  const uid = link.swimmerUid;
  const stats = useDocument<PeriodStats>(`users/${uid}/stats/${currentPeriods().week}`);
  const goals = useCollection<Goal>(`users/${uid}/goals`, 'all', () => []);
  const swims = useSwims(uid, 20);
  return (
    <>
      <h1>{link.swimmerName}</h1>
      <section className="stack"><h2>This week</h2><Loaded value={stats}>{(s) => <Totals stats={s} units={units} />}</Loaded></section>
      <Loaded value={goals}>{(g) => (g.length ? <section className="stack"><h2>Goals</h2><GoalList goals={g} uid={uid} /></section> : null)}</Loaded>
      <section className="stack"><h2>Latest swims</h2><Loaded value={swims}>{(s) => (s.length ? <SwimList swims={s} units={units} owner={uid} /> : <p>No swims yet.</p>)}</Loaded></section>
      <div><Confirm trigger="Stop coaching" title={`Stop coaching ${link.swimmerName}?`} body="You will lose access to their swims. They can invite you again." action="Stop coaching" onConfirm={() => firebase().api.endLink(link.id)} /></div>
    </>
  );
}
