'use client';
import { WATCH_NAMES, cleanCode } from '@aquaecho/client';
import { CONSENT_VERSION, type CreateMinor, type Pool, type Units } from '@aquaecho/schema';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { useApi, useFamily, useProfile, useWatches } from '@/lib/data';
import { firebase, minorsOpen } from '@/lib/firebase';
import { Button, Check, Choice, Confirm, ErrorText, Field, Form, Loaded, PoolPicker, useAction } from '@/ui';

/** Shown only to people who look after a child. */
export function SwimmerPicker() {
  const { me, children, choose } = useFamily();
  const { uid } = useProfile();
  const router = useRouter();
  if (!children.length) return null;
  return (
    <label className="who">Swimmer
      <select value={uid} onChange={(e) => { choose(e.target.value); router.push('/app/'); }}>
        {[me, ...children].map((p) => <option key={p.uid} value={p.uid}>{p.displayName}{p.uid === me.uid ? ' (you)' : ''}</option>)}
      </select>
    </label>
  );
}

export function Children() {
  const { me, children } = useFamily();
  if (me.ageBand !== 'adult' || (!minorsOpen && !children.length)) return null;
  return (
    <section className="stack">
      <h2>Children</h2>
      <p>{children.length
        ? `You look after ${children.map((c) => c.displayName).join(', ')}. Choose a swimmer at the top of the page to see their swims, settings and watches.`
        : 'Under 18s cannot have their own account. A parent or guardian can add them here and stays in charge of their data.'}</p>
      {minorsOpen && <div><Link className="button quiet" href="/app/child/">Add a child</Link></div>}
    </section>
  );
}

export function AddChild() {
  const { me, choose } = useFamily();
  const router = useRouter();
  // One id per form, so pressing the button twice cannot add the child twice.
  const id = useRef<string>(undefined);
  const [displayName, setName] = useState('');
  const [ageBand, setAge] = useState<CreateMinor['ageBand'] | null>(null);
  const [pool, setPool] = useState<Pool>(me.pool);
  const [units, setUnits] = useState<Units>(me.units);
  const { busy, error, run } = useAction();
  if (!minorsOpen) return <><h1>Add a child</h1><p>AquaEcho is not open to under 18s yet.</p></>;
  return (
    <>
      <div className="stack">
        <h1>Add a child</h1>
        <p>You will manage their swims, settings, watches and coaches. They do not get a sign-in of their own.</p>
      </div>
      <Form onSubmit={() => run(async () => {
        if (!ageBand) return;
        const child = await firebase().api.addChild((id.current ??= crypto.randomUUID()), {
          displayName, ageBand, units, pool, consentVersion: CONSENT_VERSION, isGuardian: true, acceptedSafetyNotice: true,
        });
        choose(child.uid);
        router.push('/app/');
      })}>
        <Field label="Child’s name" hint="A first name or nickname is enough. Coaches you approve will see it." autoComplete="off" required maxLength={60} value={displayName} onChange={(e) => setName(e.target.value)} />
        <Choice<CreateMinor['ageBand']> legend="Their age" name="age" value={ageBand} onChange={setAge} options={[['13-17', '13 to 17'], ['under-13', 'Under 13']]} />
        <PoolPicker value={pool} onChange={setPool} />
        <Choice<Units> legend="Show distances in" name="units" value={units} onChange={setUnits} options={[['metres', 'Metres'], ['yards', 'Yards']]} />
        <Check required label="I am this child’s parent or legal guardian." />
        <Check required label={<>I agree to AquaEcho storing their swim data as described in <Link href="/privacy/">privacy</Link>. I can withdraw this at any time by removing them, which deletes their data.</>} />
        <Check required label="I understand AquaEcho is an aid. It does not detect walls, and a responsible adult must supervise them in the water." />
        {error && <ErrorText>{error}</ErrorText>}
        <div><Button type="submit" busy={busy}>Add child</Button></div>
      </Form>
    </>
  );
}

export function Watches() {
  const api = useApi();
  const profile = useProfile();
  const watches = useWatches();
  const [code, setCode] = useState('');
  const [notice, setNotice] = useState('');
  const { busy, error, run } = useAction();
  return (
    <section className="stack">
      <h2>Watches</h2>
      <Loaded value={watches}>{(all) => (all.length ? (
        <ul className="plain">{all.map((w) => {
          const name = `${WATCH_NAMES[w.kind]}, paired ${new Date(w.createdAt).toLocaleDateString()}`;
          return (
            <li key={w.id} className="section-head"><h3>{name}</h3>
              <Confirm trigger="Unpair" label={`Unpair ${name}`} title="Unpair this watch?" action="Unpair watch"
                body="It can no longer upload swims to this account. Swims it has not uploaded stay on the watch." onConfirm={() => api.unpairWatch(w.id)} />
            </li>
          );
        })}</ul>
      ) : <p>No watch is paired with {profile.displayName} yet.</p>)}</Loaded>
      <Form onSubmit={() => run(async () => {
        setNotice('');
        const { kind } = await api.pairWatch(cleanCode(code));
        setCode('');
        setNotice(`${WATCH_NAMES[kind]} approved. It will finish pairing in a few seconds.`);
      })}>
        <Field label="Watch code" hint="Open AquaEcho on the watch and choose Pair. It shows 8 letters and numbers." required autoComplete="off" autoCapitalize="characters" spellCheck={false} value={code} onChange={(e) => setCode(e.target.value)} />
        {error && <ErrorText>{error}</ErrorText>}
        <div><Button quiet type="submit" busy={busy}>Pair watch</Button></div>
      </Form>
      <p role="status">{notice}</p>
    </section>
  );
}
