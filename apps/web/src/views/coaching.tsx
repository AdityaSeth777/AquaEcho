'use client';
import { cleanCode, currentPeriods } from '@aquaecho/client';
import { linkId, type CoachLink } from '@aquaecho/schema';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useApi, useGoals, useLinks, useProfile, useStats, useSwims } from '@/lib/data';
import { Button, Confirm, ErrorText, Field, Form, Loaded, useAction } from '@/ui';
import { SwimList, Totals } from '@/ui/swims';
import { GoalList } from './goals';

export function Coaching() {
  const { uid, guardianUid, displayName } = useProfile();
  const api = useApi();
  const coaches = useLinks(uid, 'swimmer');
  const [code, setCode] = useState<string | null>(null);
  const invite = useAction();
  return (
    <>
      <h1>Coaching</h1>
      <section className="stack">
        <h2>{guardianUid ? `${displayName}’s coaches` : 'Your coaches'}</h2>
        <Loaded value={coaches}>{(l) => (l.length ? (
          <ul className="plain">{l.map((c) => (
            <li key={c.id} className="section-head"><h3>{c.coachName}</h3>
              <Confirm trigger={`Remove ${c.coachName}`} title={`Remove ${c.coachName}?`} body="They will lose access to your swims immediately." action="Remove coach" onConfirm={() => api.endLink(c.id)} />
            </li>
          ))}</ul>
        ) : <p>No coaches yet. A coach you invite can see your swims, totals and goals, but cannot change them.</p>)}</Loaded>
        <Button busy={invite.busy} onClick={() => invite.run(async () => setCode((await api.invite()).code))}>Create coach code</Button>
        <div role="status">{code && <><p>Give this code to your coach. It works once, within 24 hours.</p><p className="code"><span aria-hidden="true">{code}</span><span className="sr-only">{code.split('').join(', ')}</span></p></>}</div>
        {invite.error && <ErrorText>{invite.error}</ErrorText>}
      </section>
      {!guardianUid && <Coached uid={uid} />}
    </>
  );
}

function Coached({ uid }: { uid: string }) {
  const api = useApi();
  const swimmers = useLinks(uid, 'coach');
  const [entered, setEntered] = useState('');
  const accept = useAction();
  return (
      <section className="stack">
        <h2>Swimmers you coach</h2>
        <Loaded value={swimmers}>{(l) => (l.length ? (
          <ul className="swims">{l.map((s) => <li key={s.id}><Link href={`/app/swimmer/?id=${s.swimmerUid}`}><strong>{s.swimmerName}</strong></Link></li>)}</ul>
        ) : <p>No swimmers yet. Ask a swimmer for their coach code.</p>)}</Loaded>
        <Form onSubmit={() => accept.run(async () => { await api.acceptInvite(cleanCode(entered)); setEntered(''); })}>
          <Field label="Coach code" hint="8 letters and numbers" required autoComplete="off" autoCapitalize="characters" spellCheck={false} value={entered} onChange={(e) => setEntered(e.target.value)} />
          {accept.error && <ErrorText>{accept.error}</ErrorText>}
          <div><Button quiet type="submit" busy={accept.busy}>Add swimmer</Button></div>
        </Form>
      </section>
  );
}

export function Swimmer() {
  const me = useProfile();
  const id = useSearchParams().get('id');
  const link = useLinks(me.uid, 'coach');
  return <Loaded value={link}>{(all) => {
    const l = all.find((x) => id && x.id === linkId(id, me.uid));
    return l ? <SwimmerDetail link={l} /> : <><h1>Swimmer not found</h1><p>They may have removed your access. <Link href="/app/coach/">Go to coaching</Link>.</p></>;
  }}</Loaded>;
}

function SwimmerDetail({ link }: { link: CoachLink }) {
  const { units } = useProfile();
  const api = useApi();
  const uid = link.swimmerUid;
  const stats = useStats(uid, currentPeriods().week);
  const goals = useGoals(uid);
  const swims = useSwims(uid, 20);
  return (
    <>
      <h1>{link.swimmerName}</h1>
      <section className="stack"><h2>This week</h2><Loaded value={stats}>{(s) => <Totals stats={s} units={units} />}</Loaded></section>
      <Loaded value={goals}>{(g) => (g.length ? <section className="stack"><h2>Goals</h2><GoalList goals={g} uid={uid} /></section> : null)}</Loaded>
      <section className="stack"><h2>Latest swims</h2><Loaded value={swims}>{(s) => (s.length ? <SwimList swims={s} units={units} owner={uid} /> : <p>No swims yet.</p>)}</Loaded></section>
      <div><Confirm trigger="Stop coaching" title={`Stop coaching ${link.swimmerName}?`} body="You will lose access to their swims. They can invite you again." action="Stop coaching" onConfirm={() => api.endLink(link.id)} /></div>
    </>
  );
}
