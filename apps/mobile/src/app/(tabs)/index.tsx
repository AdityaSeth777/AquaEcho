import { currentPeriods } from '@aquaecho/client';
import { emptyStats } from '@aquaecho/core';
import { router } from 'expo-router';
import { SwimmerPicker } from '@/lib/family';
import { GoalList } from '@/lib/goal-list';
import { useGoals, useProfile, useStats, useSwims } from '@/lib/data';
import { Button, Heading, Loaded, Screen, Stack, SwimLinks, Text, Title, Totals } from '@/lib/ui';
import { WaitingSwims } from '@/lib/waiting';

export default function Week() {
  const { uid, units } = useProfile();
  const { week } = currentPeriods();
  const stats = useStats(uid, week);
  const goals = useGoals(uid);
  const swims = useSwims(uid, 5);
  return (
    <Screen>
      <Title>This week</Title>
      <SwimmerPicker />
      <Loaded value={stats}>{(s) => { const t = s ?? emptyStats(week); return <Totals stats={t} units={units} extra={[['Swims', String(t.sessions)]]} />; }}</Loaded>
      <Button title="Start a guided swim" onPress={() => router.push('/guide')} />
      <Button quiet title="Add a swim" onPress={() => router.push('/add')} />
      <WaitingSwims />
      <Loaded value={goals}>{(g) => (g.length ? <Stack><Heading>Goals</Heading><GoalList goals={g} uid={uid} /></Stack> : null)}</Loaded>
      <Stack>
        <Heading>Latest swims</Heading>
        <Loaded value={swims}>{(s) => (s.length ? <SwimLinks swims={s} units={units} /> : <Text>No swims yet. Add one by hand to get started.</Text>)}</Loaded>
      </Stack>
    </Screen>
  );
}
