'use client';
import { ACHIEVEMENTS, formatDistance, formatDuration, goalProgress } from '@aquaecho/core';
import { YARD_IN_METRES, type Achievement, type AchievementId, type Goal, type GoalInput, type PeriodStats, type Units } from '@aquaecho/schema';
import { useId, useState } from 'react';
import { useCollection, useDocument, useProfile } from '@/lib/data';
import { firebase } from '@/lib/firebase';
import { currentPeriods } from '@/lib/today';
import { Button, Choice, ErrorText, Field, Form, Loaded, useAction } from '@/ui';

const show = (metric: GoalInput['metric'], v: number, units: Units) =>
  metric === 'distanceM' ? formatDistance(v, units) : metric === 'durationS' ? formatDuration(v) : `${v} ${v === 1 ? 'swim' : 'swims'}`;

export function GoalList({ goals, uid, units, editable }: { goals: Goal[]; uid?: string; units?: Units; editable?: boolean }) {
  const me = useProfile();
  const owner = uid ?? me.uid;
  const periods = currentPeriods();
  const week = useDocument<PeriodStats>(`users/${owner}/stats/${periods.week}`);
  const month = useDocument<PeriodStats>(`users/${owner}/stats/${periods.month}`);
  const { error, run } = useAction();
  return (
    <>
      <ul className="plain">
        {goals.map((g) => (
          <Loaded key={g.id} value={g.period === 'week' ? week : month}>
            {(stats) => <GoalRow goal={g} stats={stats} units={units ?? me.units}
              onRemove={editable ? () => run(() => firebase().api.deleteGoal(g.id)) : undefined} />}
          </Loaded>
        ))}
      </ul>
      {error && <ErrorText>{error}</ErrorText>}
    </>
  );
}

function GoalRow({ goal, stats, units, onRemove }: { goal: Goal; stats: PeriodStats | null; units: Units; onRemove?: () => void }) {
  const id = useId();
  const { value, fraction, met } = goalProgress(goal, stats);
  const name = `${show(goal.metric, goal.target, units)} this ${goal.period}`;
  return (
    <li className="goal">
      <h3 id={id}>{name}</h3>
      <progress aria-labelledby={id} max={100} value={Math.round(fraction * 100)} />
      <p>{met ? 'Goal met. ' : ''}{show(goal.metric, value, units)} so far.</p>
      {onRemove && <div><Button quiet onClick={onRemove}>Remove goal<span className="sr-only">: {name}</span></Button></div>}
    </li>
  );
}

export function Goals() {
  const { uid, units } = useProfile();
  const goals = useCollection<Goal>(`users/${uid}/goals`, 'all', () => []);
  const earned = useDocument<{ items: Partial<Record<AchievementId, Achievement>> }>(`users/${uid}/meta/achievements`);
  const [metric, setMetric] = useState<GoalInput['metric']>('distanceM');
  const [period, setPeriod] = useState<GoalInput['period']>('week');
  const [target, setTarget] = useState('');
  const { busy, error, run } = useAction();
  const unit = { distanceM: units, sessions: 'swims', durationS: 'minutes' }[metric];
  return (
    <>
      <h1>Goals</h1>
      <Loaded value={goals}>{(g) => (g.length ? <section><h2 className="sr-only">Current goals</h2><GoalList goals={g} editable /></section> : <p>No goals yet. Set one below and your swims will count towards it.</p>)}</Loaded>
      <section className="stack">
        <h2>Set a goal</h2>
        <Form onSubmit={() => run(async () => {
          const n = Number(target);
          const scale = metric === 'durationS' ? 60 : metric === 'distanceM' && units === 'yards' ? YARD_IN_METRES : 1;
          await firebase().api.saveGoal(crypto.randomUUID(), { metric, period, target: n * scale });
          setTarget('');
        })}>
          <Choice legend="Measure" name="metric" value={metric} onChange={setMetric} options={[['distanceM', 'Distance'], ['sessions', 'Number of swims'], ['durationS', 'Time']]} />
          <Choice legend="Every" name="period" value={period} onChange={setPeriod} options={[['week', 'Week'], ['month', 'Month']]} />
          <Field label={`Target in ${unit}`} type="number" inputMode="numeric" required min={1} max={1_000_000} value={target} onChange={(e) => setTarget(e.target.value)} />
          {error && <ErrorText>{error}</ErrorText>}
          <div><Button type="submit" busy={busy}>Set goal</Button></div>
        </Form>
      </section>
      <section className="stack">
        <h2>Achievements</h2>
        <Loaded value={earned}>{(doc) => (
          <ul className="plain">
            {(Object.keys(ACHIEVEMENTS) as AchievementId[]).map((a) => {
              const got = doc?.items[a];
              return <li key={a}><h3>{ACHIEVEMENTS[a].title}</h3><p>{ACHIEVEMENTS[a].description}. <strong>{got ? `Earned ${new Date(got.earnedAt).toLocaleDateString()}` : 'Not earned yet'}</strong></p></li>;
            })}
          </ul>
        )}</Loaded>
      </section>
    </>
  );
}
