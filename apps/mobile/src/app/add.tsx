import { localDate } from '@aquaecho/client';
import { SessionInput, type Stroke } from '@aquaecho/schema';
import { randomUUID } from 'expo-crypto';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { outboxFor, useProfile } from '@/lib/data';
import { Button, Choice, ErrorText, Field, PoolPicker, Screen, useAction } from '@/lib/ui';

const STROKES = [['freestyle', 'Freestyle'], ['backstroke', 'Backstroke'], ['breaststroke', 'Breaststroke'], ['butterfly', 'Butterfly'], ['mixed', 'Mixed']] as const;

export default function AddSwim() {
  const profile = useProfile();
  // One id per form, so saving twice cannot create two swims.
  const id = useRef(randomUUID());
  const [day, setDay] = useState<'today' | 'yesterday'>('today');
  const [time, setTime] = useState('');
  const [pool, setPool] = useState(profile.pool);
  const [stroke, setStroke] = useState<Stroke>('freestyle');
  const [lengths, setLengths] = useState('');
  const [minutes, setMinutes] = useState('');
  const [seconds, setSeconds] = useState('0');
  const { busy, error, run } = useAction();
  return (
    <Screen>
      <Choice legend="Day" value={day} onChange={setDay} options={[['today', 'Today'], ['yesterday', 'Yesterday']]} />
      <Field label="Start time" hint="24-hour clock, such as 07:30" value={time} onChangeText={setTime} inputMode="text" />
      <PoolPicker value={pool} onChange={setPool} />
      <Field label="Number of lengths" inputMode="numeric" value={lengths} onChangeText={setLengths} />
      <Field label="Minutes" inputMode="numeric" value={minutes} onChangeText={setMinutes} />
      <Field label="Seconds" inputMode="numeric" value={seconds} onChangeText={setSeconds} />
      <Choice<Stroke> legend="Stroke" value={stroke} options={STROKES} onChange={setStroke} />
      {error && <ErrorText>{error}</ErrorText>}
      <Button title="Save swim" busy={busy} onPress={() => run(async () => {
        const clock = /^([01]?\d|2[0-3])[:.]?([0-5]\d)$/.exec(time.trim());
        if (!clock) throw new Error('Enter the start time as hours and minutes, such as 07:30.');
        const start = new Date();
        if (day === 'yesterday') start.setDate(start.getDate() - 1);
        start.setHours(Number(clock[1]), Number(clock[2]), 0, 0);
        if (start > new Date()) throw new Error('The start time is in the future. Check the day and time.');
        const n = Number(lengths);
        if (!Number.isInteger(n) || n < 1 || n > 1000) throw new Error('Enter between 1 and 1,000 lengths.');
        const durationS = Number(minutes) * 60 + Number(seconds);
        if (!(durationS > 0)) throw new Error('Enter how long you swam.');
        const swim = SessionInput.safeParse({
          startedAt: start.toISOString(), localDate: localDate(start), localHour: start.getHours(), durationS, pool, stroke,
          source: 'manual', appVersion: 'mobile', algorithmVersion: null,
          // Only the average is known. The swim page hides per-length detail for manual entries.
          lengths: Array.from({ length: n }, () => ({ durationS: durationS / n, restAfterS: 0, strokes: null, veers: null })),
        });
        if (!swim.success) throw new Error('Check the pool length and time, then try again.');
        const outbox = outboxFor(profile.uid);
        await outbox.add(id.current, swim.data);
        void outbox.flush();
        router.back();
      })} />
    </Screen>
  );
}
