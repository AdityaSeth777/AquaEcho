import { emptyStats } from '@aquaecho/core';
import { useState } from 'react';
import { useProfile, useStats, useSwims } from '@/lib/data';
import { ForChild } from '@/lib/family';
import { Button, Heading, Loaded, Screen, Stack, SwimLinks, Text, Title, Totals } from '@/lib/ui';
import { WaitingSwims } from '@/lib/waiting';

const PAGE = 20;
export default function Swims() {
  const { uid, units } = useProfile();
  const [count, setCount] = useState(PAGE);
  const all = useStats(uid, 'all');
  const swims = useSwims(uid, count);
  return (
    <Screen>
      <Title>Swims</Title>
      <ForChild />
      <WaitingSwims />
      <Stack>
        <Heading>All time</Heading>
        <Loaded value={all}>{(s) => { const t = s ?? emptyStats('all'); return <Totals stats={t} units={units} extra={[['Swims', String(t.sessions)]]} />; }}</Loaded>
      </Stack>
      <Stack>
        <Heading>History</Heading>
        <Loaded value={swims}>{(s) => (
          <>
            {s.length ? <SwimLinks swims={s} units={units} /> : <Text>No swims yet. Add one from the Week tab.</Text>}
            {s.length === count && <Button quiet title="Show older swims" onPress={() => setCount(count + PAGE)} />}
          </>
        )}</Loaded>
      </Stack>
    </Screen>
  );
}
