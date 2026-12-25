import { cleanCode } from '@aquaecho/client';
import { useState } from 'react';
import { View } from 'react-native';
import { perSwimmer, useApi, useLinks, useProfile } from '@/lib/data';
import { ForChild } from '@/lib/family';
import { Button, ErrorText, Field, Heading, ListLink, Loaded, Screen, Stack, Text, Title, confirm, useAction } from '@/lib/ui';

export default perSwimmer(Coaching);
function Coaching() {
  const { uid, guardianUid } = useProfile();
  const api = useApi();
  const coaches = useLinks(uid, 'swimmer');
  const [code, setCode] = useState<string | null>(null);
  const invite = useAction();
  return (
    <Screen>
      <Title>Coaching</Title>
      <ForChild />
      <Stack>
        <Heading>{guardianUid ? 'Their coaches' : 'Your coaches'}</Heading>
        <Loaded value={coaches}>{(l) => (l.length ? l.map((c) => (
          <Stack key={c.id}>
            <Text size="label">{c.coachName}</Text>
            <Button quiet title={`Remove ${c.coachName}`} onPress={() => confirm(`Remove ${c.coachName}?`, 'They will lose access to your swims immediately.', 'Remove coach', () => void invite.run(() => api.endLink(c.id)))} />
          </Stack>
        )) : <Text>No coaches yet. A coach you invite can see your swims, totals and goals, but cannot change them.</Text>)}</Loaded>
        <Button title="Create coach code" busy={invite.busy} onPress={() => invite.run(async () => setCode((await api.invite()).code))} />
        {code && <View role="status" aria-live="polite">
          <Text>Give this code to your coach. It works once, within 24 hours.</Text>
          <Text size="h1" selectable aria-label={code.split('').join(', ')}>{code}</Text>
        </View>}
        {invite.error && <ErrorText>{invite.error}</ErrorText>}
      </Stack>
      {!guardianUid && <Coached uid={uid} />}
    </Screen>
  );
}

function Coached({ uid }: { uid: string }) {
  const api = useApi();
  const swimmers = useLinks(uid, 'coach');
  const [entered, setEntered] = useState('');
  const accept = useAction();
  return (
      <Stack>
        <Heading>Swimmers you coach</Heading>
        <Loaded value={swimmers}>{(l) => (l.length ? <View>{l.map((s) => <ListLink key={s.id} href={{ pathname: '/swimmer/[id]', params: { id: s.swimmerUid } }} title={s.swimmerName} />)}</View> : <Text>No swimmers yet. Ask a swimmer for their coach code.</Text>)}</Loaded>
        <Field label="Coach code" hint="8 letters and numbers" autoCapitalize="characters" autoCorrect={false} value={entered} onChangeText={setEntered} />
        {accept.error && <ErrorText>{accept.error}</ErrorText>}
        <Button quiet title="Add swimmer" busy={accept.busy} onPress={() => accept.run(async () => { await api.acceptInvite(cleanCode(entered)); setEntered(''); })} />
      </Stack>
  );
}
