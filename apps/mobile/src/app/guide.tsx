import { CUES, type CueId } from '@aquaecho/core';
import { SessionInput } from '@aquaecho/schema';
import Constants from 'expo-constants';
import { randomUUID } from 'expo-crypto';
import { useKeepAwake } from 'expo-keep-awake';
import { Stack as Nav, router } from 'expo-router';
import * as Sharing from 'expo-sharing';
import * as Speech from 'expo-speech';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, BackHandler, Pressable, View } from 'react-native';
import { outboxFor, useProfile } from '@/lib/data';
import { ForChild } from '@/lib/family';
import { Button, Check, Choice, ErrorText, Heading, Notice, PoolPicker, Screen, Stack, Text, confirm, useAction } from '@/lib/ui';
import { guide } from '../../modules/aqua-guide';

const VERSION = Constants.expoConfig?.version ?? 'unknown';
/** Spoken moments before the start. Every second would talk over the swimmer getting into place. */
const SPOKEN = new Set([30, 20, 10, 5, 4, 3, 2, 1]);
const HOLD_MS = 1500;
type Phase = 'ready' | 'countdown' | 'swimming' | 'done';

export default function GuideScreen() {
  const { uid, pool: usualPool, cues } = useProfile();
  const [phase, setPhase] = useState<Phase>('ready');
  const [pool, setPool] = useState(usualPool);
  const [delay, setDelay] = useState<'10' | '30' | '60'>('30');
  const [record, setRecord] = useState(false);
  const [recording, setRecording] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const { busy, error, run } = useAction();

  // Leaving by any route must stop the sensors.
  const active = useRef(false);
  useEffect(() => () => { if (active.current) void guide.finishSwim(usualPool, VERSION); void Speech.stop(); }, []);

  const start = () => run(async () => {
    active.current = true;
    try { await guide.startSwim(cues, record); } catch (e) { active.current = false; setPhase('ready'); throw e; }
    setPhase('swimming');
  });
  const finish = () => run(async () => {
    if (!active.current) return;
    active.current = false;
    const { swim, recording: file } = await guide.finishSwim(pool, VERSION);
    setRecording(file);
    if (swim) {
      const outbox = outboxFor(uid);
      await outbox.add(randomUUID(), SessionInput.parse(JSON.parse(swim)));
      void outbox.flush();
    }
    setSaved(swim !== null);
    setPhase('done');
    Speech.speak(swim ? 'Swim saved.' : 'Finished. No whole length was counted.');
  });

  if (phase === 'countdown') return <Countdown seconds={Number(delay)} onDone={start} onCancel={() => setPhase('ready')} />;
  if (phase === 'swimming') return <Swimming error={error ?? problem} onProblem={setProblem} onFinish={finish} />;
  if (phase === 'done') return (
    <Screen>
      <Nav.Screen options={{ title: 'Swim finished' }} />
      <Notice>{saved ? 'Your swim is saved. It uploads when you are online.' : 'No whole length was counted, so there is nothing to save.'}</Notice>
      {recording && <>
        <Text>The motion recording is only on this phone. Sharing it helps us test guidance.</Text>
        <Button quiet title="Share motion recording" onPress={() => run(() => Sharing.shareAsync(recording, { mimeType: 'text/csv' }))} />
      </>}
      {error && <ErrorText>{error}</ErrorText>}
      <Button title="See my swims" onPress={() => router.dismissTo('/swims')} />
    </Screen>
  );
  return (
    <Screen>
      <Nav.Screen options={{ title: 'Guided swim' }} />
      <ForChild />
      {guide.isAvailable() ? <>
        <Text weight="bold">AquaEcho does not detect walls, lane ropes or other swimmers. Swim with your tapper, coach or lifeguard as usual.</Text>
        <Text>Put your phone in a waterproof pouch at your waist, with its long side in line with your body. Guidance has not been tested in a pool yet, so treat it as an experiment.</Text>
        <PoolPicker value={pool} onChange={setPool} />
        <Choice legend="Start after" value={delay} onChange={setDelay} options={[['10', '10 seconds'], ['30', '30 seconds'], ['60', '1 minute']]} />
        <Check value={record} onChange={setRecord} label="Keep a motion recording on this phone for testing" />
        {!cues.vibration && !cues.audio && <ErrorText>Vibration and sound are both off, so you will get no cues. Turn one on in Settings.</ErrorText>}
        {error && <ErrorText>{error}</ErrorText>}
        <Button title="Start" busy={busy} onPress={() => { setProblem(null); setPhase('countdown'); }} />
        <Practise />
      </> : <Text>This device does not have the motion sensors guidance needs.</Text>}
    </Screen>
  );
}

function Countdown({ seconds, onDone, onCancel }: { seconds: number; onDone: () => void; onCancel: () => void }) {
  const [left, setLeft] = useState(seconds);
  useKeepAwake();
  useEffect(() => {
    // Counted from the clock, because timers drift.
    const end = Date.now() + seconds * 1000;
    let last = seconds;
    Speech.speak(`Starting in ${seconds} seconds`);
    const timer = setInterval(() => {
      const now = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      if (now === last) return;
      last = now;
      setLeft(now);
      if (now === 0) { clearInterval(timer); Speech.speak('Go'); onDone(); } else if (SPOKEN.has(now)) Speech.speak(String(now));
    }, 100);
    return () => clearInterval(timer);
  }, []);
  return (
    <Screen>
      <Nav.Screen options={{ title: 'Get ready' }} />
      <Text size="h1" accessible={false} style={{ fontSize: 160, lineHeight: 170 }}>{left}</Text>
      <Button quiet title="Cancel" onPress={() => { void Speech.stop(); onCancel(); }} />
    </Screen>
  );
}

function Swimming({ error, onProblem, onFinish }: { error: string | null; onProblem: (m: string) => void; onFinish: () => void }) {
  const [lengths, setLengths] = useState(0);
  const [cue, setCue] = useState<CueId | null>(null);
  useKeepAwake();
  useEffect(() => {
    const subs = [
      guide.addListener('onProgress', (e) => setLengths(e.lengths)),
      guide.addListener('onCue', (e) => setCue(e.cue)),
      guide.addListener('onProblem', (e) => { onProblem(e.message); Speech.speak(e.message); }),
    ];
    // The only way out is the finish button, so a splash cannot end a swim.
    const back = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => { subs.forEach((s) => s.remove()); back.remove(); };
  }, []);
  /** Water touches the screen, so a tap is not enough. Screen readers cannot hold, so they get a question instead. */
  const tapped = async () => {
    if (await AccessibilityInfo.isScreenReaderEnabled()) confirm('Finish this swim?', 'Your lengths so far will be saved.', 'Finish swim', onFinish);
  };
  return (
    <Screen>
      <Nav.Screen options={{ headerShown: false, gestureEnabled: false }} />
      <View accessible>
        <Text size="h1" style={{ fontSize: 160, lineHeight: 170 }}>{lengths}</Text>
        <Text size="h2">{lengths === 1 ? 'length' : 'lengths'}</Text>
      </View>
      <Text>{cue ? `Last cue: ${CUES[cue].label}` : 'No cues yet'}</Text>
      {error && <ErrorText>{error}</ErrorText>}
      <HoldButton title="Hold to finish" label="Finish swim" onPress={() => void tapped()} onHold={onFinish} />
    </Screen>
  );
}

function HoldButton({ title, label, onPress, onHold }: { title: string; label: string; onPress: () => void; onHold: () => void }) {
  return (
    <Pressable role="button" aria-label={label} onPress={onPress} onLongPress={onHold} delayLongPress={HOLD_MS}
      style={({ pressed }) => ({ minHeight: 160, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? '#000' : '#FFD400', borderWidth: 4, borderColor: '#000' })}>
      {({ pressed }) => <Text size="h2" color={pressed ? '#FFD400' : '#000'}>{title}</Text>}
    </Pressable>
  );
}

function Practise() {
  const { cues } = useProfile();
  const { error, run } = useAction();
  return (
    <Stack>
      <Heading>Practise the cues</Heading>
      {(Object.keys(CUES) as CueId[]).map((id) => (
        <Stack key={id}>
          <Button quiet title={CUES[id].label} onPress={() => run(() => guide.playCue(id, cues.vibration, cues.audio))} />
          <Text>{CUES[id].meaning}</Text>
        </Stack>
      ))}
      {error && <ErrorText>{error}</ErrorText>}
    </Stack>
  );
}
