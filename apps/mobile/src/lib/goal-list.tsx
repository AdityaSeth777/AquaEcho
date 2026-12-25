import { currentPeriods } from '@aquaecho/client';
import { formatDistance, formatDuration, goalProgress, speakDistance, speakDuration } from '@aquaecho/core';
import type { Goal, GoalInput, Units } from '@aquaecho/schema';
import { View } from 'react-native';
import { useApi, useProfile, useStats } from './data';
import { Button, ErrorText, Loaded, Stack, Text, useAction, useColors } from './ui';

const show = (m: GoalInput['metric'], v: number, u: Units, spoken = false) =>
  m === 'distanceM' ? (spoken ? speakDistance : formatDistance)(v, u) : m === 'durationS' ? (spoken ? speakDuration : formatDuration)(v) : `${v} ${v === 1 ? 'swim' : 'swims'}`;

export function GoalList({ goals, uid, editable }: { goals: Goal[]; uid: string; editable?: boolean }) {
  const { units } = useProfile();
  const c = useColors();
  const api = useApi();
  const periods = currentPeriods();
  const stats = { week: useStats(uid, periods.week), month: useStats(uid, periods.month) };
  const { error, run } = useAction();
  return (
    <Stack>
      {goals.map((g) => (
        <Loaded key={g.id} value={stats[g.period]}>{(s) => {
          const { value, fraction, met } = goalProgress(g, s);
          const percent = Math.round(fraction * 100);
          return (
            <Stack>
              <View accessible role="progressbar" aria-label={`${show(g.metric, g.target, units, true)} this ${g.period}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}
                aria-valuetext={`${met ? 'Goal met. ' : ''}${show(g.metric, value, units, true)} so far`} style={{ gap: 6 }}>
                <Text size="label">{show(g.metric, g.target, units)} this {g.period}</Text>
                <View style={{ height: 26, borderWidth: 3, borderColor: c.text }}><View style={{ height: '100%', width: `${percent}%`, backgroundColor: c.text }} /></View>
                <Text>{met ? 'Goal met. ' : ''}{show(g.metric, value, units)} so far.</Text>
              </View>
              {editable && <Button quiet title="Remove goal" label={`Remove goal: ${show(g.metric, g.target, units, true)} this ${g.period}`} onPress={() => run(() => api.deleteGoal(g.id))} />}
            </Stack>
          );
        }}</Loaded>
      ))}
      {error && <ErrorText>{error}</ErrorText>}
    </Stack>
  );
}
