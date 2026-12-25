import { formatDuration, insightsFor, pacePer100, speakDuration } from '@aquaecho/core';
import type { Session } from '@aquaecho/schema';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { useApi, useDocument, useProfile } from '@/lib/data';
import { Button, ErrorText, Heading, Loaded, Notice, Screen, Stack, Text, Title, Totals, confirm, dayName, useAction, useColors } from '@/lib/ui';

export default function Swim() {
  const { id, swimmer } = useLocalSearchParams<{ id: string; swimmer?: string }>();
  const me = useProfile();
  const owner = swimmer ?? me.uid;
  const swim = useDocument<Session>(`users/${owner}/sessions/${id}`);
  return <Screen><Loaded value={swim}>{(s) => (s ? <Detail s={s} mine={owner === me.uid} /> : <Text>This swim was not found. It may have been deleted.</Text>)}</Loaded></Screen>;
}

function Detail({ s, mine }: { s: Session; mine: boolean }) {
  const { units, aiInsights } = useProfile();
  const c = useColors();
  const api = useApi();
  const [summary, setSummary] = useState<string | null>(null);
  const ai = useAction();
  const remove = useAction();
  const pace = pacePer100(s.distanceM, s.durationS, units);
  const facts = insightsFor(s);
  return (
    <>
      <Title>{dayName(s.localDate)}</Title>
      <Totals stats={s} units={units} extra={[['Lengths', String(s.lengths.length)], ...(pace === null ? [] : [[`Pace per 100 ${units}`, formatDuration(pace), speakDuration(pace)] as [string, string, string]])]} />
      {facts.length > 0 && (
        <Stack>
          <Heading>What changed</Heading>
          {facts.map((f) => <Text key={f.id}>{f.text}</Text>)}
          {mine && aiInsights && !summary && <Button quiet title="Summarise with AI" busy={ai.busy} onPress={() => ai.run(async () =>
            setSummary((await api.insight(s.id)).summary ?? 'No AI summary is available for this swim. The facts above are complete.'))} />}
          {summary && <Notice>{summary}</Notice>}
          {ai.error && <ErrorText>{ai.error}</ErrorText>}
        </Stack>
      )}
      {s.source === 'manual' ? <Text>{mine ? 'You added' : 'They added'} this swim by hand, so there is no detail for each length.</Text> : (
        <Stack>
          <Heading>Each length</Heading>
          {s.lengths.map((l, i) => {
            const veering = l.veers === null ? 'Veering not measured' : l.veers.length === 0 ? 'No veering' : `Veered ${l.veers.map((v) => `${v.direction} ${Math.round(v.degrees)} degrees`).join(', ')}`;
            const strokes = l.strokes === null ? 'Strokes not measured' : `${l.strokes} strokes`;
            return (
              <View key={i} accessible aria-label={`Length ${i + 1}. ${speakDuration(l.durationS)}. ${strokes}. ${veering}`} style={{ borderBottomWidth: 2, borderColor: c.track, paddingBottom: 12 }}>
                <Text size="label">Length {i + 1}: {formatDuration(l.durationS)}</Text>
                <Text>{strokes}. {veering}.</Text>
              </View>
            );
          })}
        </Stack>
      )}
      {mine && <Button quiet title="Delete swim" busy={remove.busy} onPress={() => confirm('Delete this swim?', 'It will be removed from your history, totals and goals. This cannot be undone.', 'Delete swim',
        () => void remove.run(async () => { await api.deleteSession(s.id); router.back(); }))} />}
      {remove.error && <ErrorText>{remove.error}</ErrorText>}
    </>
  );
}
