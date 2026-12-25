import { WATCH_NAMES, cleanCode } from '@aquaecho/client';
import { router } from 'expo-router';
import { useState } from 'react';
import { minorsOpen, useApi, useFamily, useProfile, useWatches } from './data';
import { Button, Choice, ErrorText, Field, Heading, Loaded, Notice, Stack, Text, confirm, useAction } from './ui';

/** Shown only to people who look after a child. */
export function SwimmerPicker() {
  const { me, children, choose } = useFamily();
  const { uid } = useProfile();
  if (!children.length) return null;
  return <Choice legend="Swimmer" value={uid} onChange={choose} options={[me, ...children].map((p) => [p.uid, p.uid === me.uid ? `${p.displayName} (you)` : p.displayName] as const)} />;
}

/** Says whose data is on screen when it is not your own. */
export function ForChild() {
  const { displayName, guardianUid } = useProfile();
  return guardianUid ? <Text weight="bold">Swimmer: {displayName}</Text> : null;
}

export function Children() {
  const { me, children } = useFamily();
  if (me.ageBand !== 'adult' || (!minorsOpen && !children.length)) return null;
  return (
    <Stack>
      <Heading>Children</Heading>
      <Text>{children.length
        ? `You look after ${children.map((c) => c.displayName).join(', ')}. Choose a swimmer on the Week tab to see their swims, settings and watches.`
        : 'Under 18s cannot have their own account. A parent or guardian can add them here and stays in charge of their data.'}</Text>
      {minorsOpen && <Button quiet title="Add a child" onPress={() => router.push('/child')} />}
    </Stack>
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
    <Stack>
      <Heading>Watches</Heading>
      <Loaded value={watches}>{(all) => (all.length ? all.map((w) => {
        const name = `${WATCH_NAMES[w.kind]}, paired ${new Date(w.createdAt).toLocaleDateString()}`;
        return (
          <Stack key={w.id}>
            <Text size="label">{name}</Text>
            <Button quiet title="Unpair" label={`Unpair ${name}`} onPress={() => confirm('Unpair this watch?', 'It can no longer upload swims to this account. Swims it has not uploaded stay on the watch.', 'Unpair watch', () => void run(() => api.unpairWatch(w.id)))} />
          </Stack>
        );
      }) : <Text>No watch is paired with {profile.displayName} yet.</Text>)}</Loaded>
      <Field label="Watch code" hint="Open AquaEcho on the watch and choose Pair. It shows 8 letters and numbers." autoCapitalize="characters" autoCorrect={false} value={code} onChangeText={setCode} />
      {error && <ErrorText>{error}</ErrorText>}
      <Button quiet title="Pair watch" busy={busy} onPress={() => run(async () => {
        setNotice('');
        const { kind } = await api.pairWatch(cleanCode(code));
        setCode('');
        setNotice(`${WATCH_NAMES[kind]} approved. It will finish pairing in a few seconds.`);
      })} />
      {notice ? <Notice>{notice}</Notice> : null}
    </Stack>
  );
}
