'use client';
import { CONSENT_VERSION, type AgeBand, type Pool, type Units } from '@aquaecho/schema';
import Link from 'next/link';
import { useState } from 'react';
import { firebase } from '@/lib/firebase';
import { Button, Check, Choice, ErrorText, Field, Form, PoolPicker, useAction } from '@/ui';

export function Setup({ suggestedName }: { suggestedName: string }) {
  const [displayName, setName] = useState(suggestedName);
  const [ageBand, setAge] = useState<AgeBand | null>(null);
  const [units, setUnits] = useState<Units>('metres');
  const [pool, setPool] = useState<Pool>({ length: 25, units: 'metres' });
  const { busy, error, run } = useAction();
  return (
    <main id="main" tabIndex={-1} className="wrap app sections">
      <div className="stack"><h1>Set up your profile</h1><p>You can change everything except your age group later.</p></div>
      <Form onSubmit={() => run(async () => {
        if (!ageBand) return;
        await firebase().api.createProfile({ displayName, ageBand, units, pool, consentVersion: CONSENT_VERSION, acceptedSafetyNotice: true });
      })}>
        <Field label="Name" hint="Coaches you link with will see this." autoComplete="nickname" required maxLength={60} value={displayName} onChange={(e) => setName(e.target.value)} />
        <Choice<AgeBand> legend="Your age" name="age" value={ageBand} onChange={setAge} options={[['adult', '18 or over'], ['13-17', '13 to 17'], ['under-13', 'Under 13']]} />
        <PoolPicker value={pool} onChange={setPool} />
        <Choice<Units> legend="Show distances in" name="units" value={units} onChange={setUnits} options={[['metres', 'Metres'], ['yards', 'Yards']]} />
        <Check required label="I understand AquaEcho is an aid. It does not detect walls and does not replace a tapper, lifeguard or coach." />
        <Check required label={<>I agree to the <Link href="/terms/">terms</Link> and to AquaEcho storing my swim data as described in <Link href="/privacy/">privacy</Link>.</>} />
        {error && <ErrorText>{error}</ErrorText>}
        <div><Button type="submit" busy={busy}>Save profile</Button></div>
      </Form>
    </main>
  );
}
