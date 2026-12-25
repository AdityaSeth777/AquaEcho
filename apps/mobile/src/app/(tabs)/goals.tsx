import { ACHIEVEMENTS } from '@aquaecho/core';
import { YARD_IN_METRES, type Achievement, type AchievementId, type GoalInput } from '@aquaecho/schema';
import { randomUUID } from 'expo-crypto';
import { useState } from 'react';
import { View } from 'react-native';
import { perSwimmer, useApi, useDocument, useGoals, useProfile } from '@/lib/data';
import { ForChild } from '@/lib/family';
import { GoalList } from '@/lib/goal-list';
import { Button, Choice, ErrorText, Field, Heading, Loaded, Screen, Stack, Text, Title, useAction } from '@/lib/ui';

export default perSwimmer(Goals);
function Goals() {
  const api = useApi();
  const { uid, units } = useProfile();
  const goals = useGoals(uid);
  const earned = useDocument<{ items: Partial<Record<AchievementId, Achievement>> }>(`users/${uid}/meta/achievements`);
  const [metric, setMetric] = useState<GoalInput['metric']>('distanceM');
  const [period, setPeriod] = useState<GoalInput['period']>('week');
  const [target, setTarget] = useState('');
  const { busy, error, run } = useAction();
  const unit = { distanceM: units, sessions: 'swims', durationS: 'minutes' }[metric];
  return (
    <Screen>
      <Title>Goals</Title>
      <ForChild />
      <Loaded value={goals}>{(g) => (g.length ? <GoalList goals={g} uid={uid} editable /> : <Text>No goals yet. Set one below and your swims will count towards it.</Text>)}</Loaded>
      <Stack>
        <Heading>Set a goal</Heading>
        <Choice legend="Measure" value={metric} onChange={setMetric} options={[['distanceM', 'Distance'], ['sessions', 'Number of swims'], ['durationS', 'Time']]} />
        <Choice legend="Every" value={period} onChange={setPeriod} options={[['week', 'Week'], ['month', 'Month']]} />
        <Field label={`Target in ${unit}`} inputMode="numeric" value={target} onChangeText={setTarget} />
        {error && <ErrorText>{error}</ErrorText>}
        <Button title="Set goal" busy={busy} onPress={() => run(async () => {
          const n = Number(target);
          if (!(n > 0)) throw new Error('Enter a target above zero.');
          const scale = metric === 'durationS' ? 60 : metric === 'distanceM' && units === 'yards' ? YARD_IN_METRES : 1;
          await api.saveGoal(randomUUID(), { metric, period, target: n * scale });
          setTarget('');
        })} />
      </Stack>
      <Stack>
        <Heading>Achievements</Heading>
        <Loaded value={earned}>{(doc) => (Object.keys(ACHIEVEMENTS) as AchievementId[]).map((a) => {
          const got = doc?.items[a];
          return (
            <View key={a} accessible>
              <Text size="label">{ACHIEVEMENTS[a].title}</Text>
              <Text>{ACHIEVEMENTS[a].description}.</Text>
              <Text weight="bold">{got ? `Earned ${new Date(got.earnedAt).toLocaleDateString()}` : 'Not earned yet'}</Text>
            </View>
          );
        })}</Loaded>
      </Stack>
    </Screen>
  );
}
