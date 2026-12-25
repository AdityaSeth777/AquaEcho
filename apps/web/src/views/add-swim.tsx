'use client';
import { localDate } from '@aquaecho/client';
import type { SessionInput, Stroke } from '@aquaecho/schema';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { useProfile } from '@/lib/data';
import { firebase } from '@/lib/firebase';
import { Button, Choice, ErrorText, Field, Form, PoolPicker, useAction } from '@/ui';

const STROKES = [['freestyle', 'Freestyle'], ['backstroke', 'Backstroke'], ['breaststroke', 'Breaststroke'], ['butterfly', 'Butterfly'], ['mixed', 'Mixed']] as const;

export function AddSwim() {
  const profile = useProfile();
  const router = useRouter();
  // One id per form, so pressing Save twice cannot create two swims.
  const id = useRef<string>(undefined);
  const [date, setDate] = useState(localDate());
  const [time, setTime] = useState('');
  const [pool, setPool] = useState(profile.pool);
  const [stroke, setStroke] = useState<Stroke>('freestyle');
  const [lengths, setLengths] = useState('');
  const [minutes, setMinutes] = useState('');
  const [seconds, setSeconds] = useState('0');
  const { busy, error, run } = useAction();
  return (
    <>
      <h1>Add a swim</h1>
      <Form onSubmit={() => run(async () => {
        const n = Number(lengths);
        const durationS = Number(minutes) * 60 + Number(seconds);
        if (durationS <= 0) throw new Error('Enter how long you swam.');
        const start = new Date(`${date}T${time}`);
        if (start > new Date()) throw new Error('The start time is in the future. Check the date and time.');
        const swim: SessionInput = {
          startedAt: start.toISOString(), localDate: date, localHour: start.getHours(), durationS, pool, stroke,
          source: 'manual', appVersion: 'web', algorithmVersion: null,
          // Only the average is known. The swim page hides per-length detail for manual entries.
          lengths: Array.from({ length: n }, () => ({ durationS: durationS / n, restAfterS: 0, strokes: null, veers: null })),
        };
        await firebase().api.saveSession((id.current ??= crypto.randomUUID()), swim);
        router.replace(`/app/swim/?id=${id.current}`);
      })}>
        <Field label="Date" type="date" required max={localDate()} value={date} onChange={(e) => setDate(e.target.value)} />
        <Field label="Start time" type="time" required value={time} onChange={(e) => setTime(e.target.value)} />
        <PoolPicker value={pool} onChange={setPool} />
        <Field label="Number of lengths" type="number" inputMode="numeric" required min={1} max={1000} value={lengths} onChange={(e) => setLengths(e.target.value)} />
        <Field label="Minutes" type="number" inputMode="numeric" required min={0} max={719} value={minutes} onChange={(e) => setMinutes(e.target.value)} />
        <Field label="Seconds" type="number" inputMode="numeric" required min={0} max={59} value={seconds} onChange={(e) => setSeconds(e.target.value)} />
        <Choice<Stroke> legend="Stroke" name="stroke" value={stroke} options={STROKES} onChange={setStroke} />
        {error && <ErrorText>{error}</ErrorText>}
        <div><Button type="submit" busy={busy}>Save swim</Button></div>
      </Form>
    </>
  );
}
