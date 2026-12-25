import { currentPeriods } from '@aquaecho/client';
import { emptyStats } from '@aquaecho/core';
import { linkId, type CoachLink } from '@aquaecho/schema';
import { router, useLocalSearchParams } from 'expo-router';
import { useApi, useGoals, useLinks, useProfile, useStats, useSwims } from '@/lib/data';
import { GoalList } from '@/lib/goal-list';
import { Button, ErrorText, Heading, Loaded, Screen, Stack, SwimLinks, Text, Title, Totals, confirm, useAction } from '@/lib/ui';

export default function Swimmer() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const me = useProfile();
  const links = useLinks(me.uid, 'coach');
  return <Screen><Loaded value={links}>{(all) => {
    const link = all.find((l) => l.id === linkId(id, me.uid));
    return link ? <Detail link={link} /> : <Text>This swimmer was not found. They may have removed your access.</Text>;
  }}</Loaded></Screen>;
}

function Detail({ link }: { link: CoachLink }) {
  const { units } = useProfile();
  const api = useApi();
  const uid = link.swimmerUid;
  const { week } = currentPeriods();
  const stats = useStats(uid, week);
  const goals = useGoals(uid);
  const swims = useSwims(uid, 20);
  const { error, run } = useAction();
  return (
    <>
      <Title>{link.swimmerName}</Title>
      <Stack><Heading>This week</Heading><Loaded value={stats}>{(s) => { const t = s ?? emptyStats(week); return <Totals stats={t} units={units} extra={[['Swims', String(t.sessions)]]} />; }}</Loaded></Stack>
      <Loaded value={goals}>{(g) => (g.length ? <Stack><Heading>Goals</Heading><GoalList goals={g} uid={uid} /></Stack> : null)}</Loaded>
      <Stack><Heading>Latest swims</Heading><Loaded value={swims}>{(s) => (s.length ? <SwimLinks swims={s} units={units} owner={uid} /> : <Text>No swims yet.</Text>)}</Loaded></Stack>
      <Button quiet title="Stop coaching" onPress={() => confirm(`Stop coaching ${link.swimmerName}?`, 'You will lose access to their swims. They can invite you again.', 'Stop coaching',
        () => void run(async () => { await api.endLink(link.id); router.back(); }))} />
      {error && <ErrorText>{error}</ErrorText>}
    </>
  );
}
