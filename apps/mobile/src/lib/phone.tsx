import { distanceMetres } from '@aquaecho/core';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Sharing from 'expo-sharing';
import { useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { guide } from '../../modules/aqua-guide';
import { useApi, useFamily, useSwims } from './data';
import { sha256 } from './hash';
import { loadReminders, saveReminders } from './reminders';
import { Button, Check, ErrorText, Field, Heading, Notice, Row, Stack, Text, useAction } from './ui';

const isApple = Platform.OS === 'ios';
const STORE = isApple ? 'Apple Health' : 'Health Connect';
const HEALTH = 'health-sync';
/** An Apple Watch saves its own workouts, so the iPhone only adds swims it recorded itself. */
const HEALTH_SOURCES = isApple ? ['iphone'] : ['android', 'wear-os'];

/** Copies the account owner's recorded swims to the phone's health store. Never a child's: it is not their phone. */
export function HealthSync() {
  const { me } = useFamily();
  const swims = useSwims(me.uid, 20);
  const recorded = swims.state === 'ready' ? swims.data.filter((s) => HEALTH_SOURCES.includes(s.source)) : [];
  const ids = recorded.map((s) => s.id).join();
  useEffect(() => {
    if (!ids) return;
    void (async () => {
      const key = `${HEALTH}:${me.uid}`;
      if ((await AsyncStorage.getItem(key)) !== 'on' || !(await guide.healthAllowed())) return;
      const done = new Set(JSON.parse((await AsyncStorage.getItem(`${key}:saved`)) ?? '[]') as string[]);
      for (const s of recorded) {
        if (done.has(s.id)) continue;
        await guide.saveToHealth(s.id, s.startedAt, s.durationS, s.distanceM, distanceMetres(s.pool, 1));
        done.add(s.id);
      }
      await AsyncStorage.setItem(`${key}:saved`, JSON.stringify([...done].slice(-100)));
    })().catch(() => undefined); // Tried again the next time swims change or the app opens.
  }, [ids, me.uid]);
  return null;
}

export function HealthSettings() {
  const { me } = useFamily();
  const key = `${HEALTH}:${me.uid}`;
  const [available, setAvailable] = useState(false);
  const [on, setOn] = useState(false);
  const { error, run } = useAction();
  useEffect(() => {
    const check = async () => {
      if (!(await guide.healthAvailable())) return;
      setAvailable(true);
      setOn((await AsyncStorage.getItem(key)) === 'on' && (await guide.healthAllowed()));
    };
    void check();
    // Permission is granted on another screen, so look again on return.
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') void check(); });
    return () => sub.remove();
  }, [key]);
  if (!available) return null;
  return (
    <Stack>
      <Heading>{STORE}</Heading>
      <Check value={on} label={`Copy my recorded swims to ${STORE}`} onChange={(next) => void run(async () => {
        await AsyncStorage.setItem(key, next ? 'on' : 'off');
        if (next) await guide.requestHealth();
        setOn(next && (await guide.healthAllowed()));
      })} />
      <Text>AquaEcho only writes swims. It does not read your health data. Deleting a swim here does not delete the copy.</Text>
      {error && <ErrorText>{error}</ErrorText>}
    </Stack>
  );
}

const DAYS = [[2, 'Monday'], [3, 'Tuesday'], [4, 'Wednesday'], [5, 'Thursday'], [6, 'Friday'], [7, 'Saturday'], [1, 'Sunday']] as const;
export function ReminderSettings() {
  const [days, setDays] = useState<number[]>([]);
  const [time, setTime] = useState('18:00');
  const [notice, setNotice] = useState('');
  const { busy, error, run } = useAction();
  useEffect(() => { void loadReminders().then((r) => { setDays(r.days); setTime(r.time); }); }, []);
  if (Platform.OS === 'web') return null;
  return (
    <Stack>
      <Heading>Reminders</Heading>
      <Row>{DAYS.map(([d, name]) => <Check key={d} label={name} value={days.includes(d)} onChange={(on) => setDays(on ? [...days, d] : days.filter((x) => x !== d))} />)}</Row>
      <Field label="Reminder time" hint="24-hour clock, such as 18:00" value={time} onChangeText={setTime} />
      {error && <ErrorText>{error}</ErrorText>}
      <Button quiet title="Save reminders" busy={busy} onPress={() => run(async () => {
        setNotice('');
        await saveReminders({ days, time });
        setNotice(days.length ? 'Reminders saved.' : 'Reminders are off.');
      })} />
      {notice ? <Notice>{notice}</Notice> : null}
    </Stack>
  );
}

/** Pairs this phone's own watch without typing a code. */
export function ConnectWatch() {
  const api = useApi();
  const [notice, setNotice] = useState('');
  const { busy, error, run } = useAction();
  if (Platform.OS === 'web') return null;
  return (
    <Stack>
      <Button title="Connect my watch" busy={busy} onPress={() => run(async () => {
        setNotice('');
        if (!(await guide.watchReachable())) throw new Error('Open AquaEcho on your watch and keep it near your phone, then try again.');
        const { token } = await api.watchToken(isApple ? 'apple-watch' : 'wear-os');
        if (!(await guide.sendWatchToken(token).catch(() => false))) {
          await api.unpairWatch(await sha256(token)); // The watch never got it, so do not leave it listed.
          throw new Error('Your watch did not answer. Keep AquaEcho open on it and try again.');
        }
        setNotice('Your watch is connected.');
      })} />
      {error && <ErrorText>{error}</ErrorText>}
      {notice ? <Notice>{notice}</Notice> : null}
    </Stack>
  );
}

/** Motion data the swimmer chose to record on their watch, waiting to be shared or deleted. Hidden when there is none. */
export function WatchRecordings() {
  const [files, setFiles] = useState<string[]>([]);
  const { error, run } = useAction();
  const load = async () => setFiles(await guide.watchRecordings());
  useEffect(() => {
    void load();
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') void load(); });
    return () => sub.remove();
  }, []);
  if (!files.length) return null;
  return (
    <Stack>
      <Heading>Motion recordings from your watch</Heading>
      <Text>These are only on this phone. Sharing one helps us test guidance.</Text>
      {files.map((uri) => {
        const at = new Date(Number(/swim-(\d+)/.exec(uri)?.[1]) * 1000);
        const name = Number.isNaN(at.getTime()) ? 'Recording' : at.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
        return (
          <Stack key={uri}>
            <Text weight="bold">{name}</Text>
            <Button quiet title="Share" aria-label={`Share recording, ${name}`} onPress={() => run(() => Sharing.shareAsync(uri, { mimeType: 'text/csv' }))} />
            <Button quiet title="Delete" aria-label={`Delete recording, ${name}`} onPress={() => run(async () => { await guide.deleteWatchRecording(uri); await load(); })} />
          </Stack>
        );
      })}
      {error && <ErrorText>{error}</ErrorText>}
    </Stack>
  );
}
