'use client';
import { formatDuration, insightsFor, pacePer100, speakDuration } from '@aquaecho/core';
import type { Session } from '@aquaecho/schema';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useDocument, useProfile } from '@/lib/data';
import { firebase } from '@/lib/firebase';
import { Button, Confirm, ErrorText, Loaded, useAction } from '@/ui';
import { Distance, Duration, FloorLine, Spoken, dayName } from '@/ui/swims';

export function Swim() {
  const params = useSearchParams();
  const me = useProfile();
  const id = params.get('id');
  const owner = params.get('swimmer') ?? me.uid;
  const swim = useDocument<Session>(id && /^[\w-]+$/.test(id) && /^[\w-]+$/.test(owner) ? `users/${owner}/sessions/${id}` : null);
  if (!id) return <Missing />;
  return <Loaded value={swim}>{(s) => (s ? <Detail s={s} mine={owner === me.uid} /> : <Missing />)}</Loaded>;
}

const Missing = () => <><h1>Swim not found</h1><p>It may have been deleted. <Link href="/app/swims/">See all swims</Link>.</p></>;

function Detail({ s, mine }: { s: Session; mine: boolean }) {
  const { units, aiInsights } = useProfile();
  const router = useRouter();
  const pace = pacePer100(s.distanceM, s.durationS, units);
  const facts = insightsFor(s);
  const manual = s.source === 'manual';
  const veersMeasured = s.lengths.every((l) => l.veers !== null);
  const veers = s.lengths.flatMap((l) => l.veers ?? []);
  return (
    <>
      <h1>{dayName(s.localDate)}</h1>
      <dl className="totals">
        <div className="lead"><dt>Distance</dt><dd><Distance m={s.distanceM} units={units} /></dd></div>
        <div><dt>Time</dt><dd><Duration s={s.durationS} /></dd></div>
        <div><dt>Lengths</dt><dd>{s.lengths.length}</dd></div>
        {pace !== null && <div><dt>Pace per 100 {units}</dt><dd><Spoken show={formatDuration(pace)} say={speakDuration(pace)} /></dd></div>}
      </dl>
      {veersMeasured && (
        <section className="stack">
          <h2>Your line</h2>
          <p>{veers.length === 0 ? 'No veering was detected.' : `You veered ${veers.length} ${veers.length === 1 ? 'time' : 'times'}: ${veers.filter((v) => v.direction === 'left').length} left, ${veers.filter((v) => v.direction === 'right').length} right.`}</p>
          <FloorLine lengths={s.lengths} />
        </section>
      )}
      {facts.length > 0 && (
        <section className="stack">
          <h2>What changed</h2>
          <ul className="plain">{facts.map((f) => <li key={f.id}>{f.text}</li>)}</ul>
          {mine && aiInsights && <Summary id={s.id} />}
        </section>
      )}
      {manual ? <p>You added this swim by hand, so there is no detail for each length.</p> : (
        <section className="stack">
          <h2>Each length</h2>
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Each length">
            <table>
              <thead><tr><th scope="col">Length</th><th scope="col">Time</th><th scope="col">Strokes</th><th scope="col">Veering</th></tr></thead>
              <tbody>{s.lengths.map((l, i) => (
                <tr key={i}>
                  <th scope="row">{i + 1}</th><td><Duration s={l.durationS} /></td>
                  <td>{l.strokes ?? 'Not measured'}</td>
                  <td>{l.veers === null ? 'Not measured' : l.veers.length === 0 ? 'None' : l.veers.map((v) => `${v.direction}, ${Math.round(v.degrees)}°`).join('; ')}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </section>
      )}
      {mine && <div><Confirm trigger="Delete swim" title="Delete this swim?" body="It will be removed from your history, totals and goals. This cannot be undone." action="Delete swim"
        onConfirm={async () => { await firebase().api.deleteSession(s.id); router.replace('/app/swims/'); }} /></div>}
    </>
  );
}

function Summary({ id }: { id: string }) {
  const [text, setText] = useState<string | null>(null);
  const { busy, error, run } = useAction();
  return (
    <div className="stack">
      {!text && <Button quiet busy={busy} onClick={() => run(async () => setText((await firebase().api.insight(id)).summary ?? 'No AI summary is available for this swim. The facts above are complete.'))}>Summarise with AI</Button>}
      <p role="status">{text}</p>
      {error && <ErrorText>{error}</ErrorText>}
    </div>
  );
}
