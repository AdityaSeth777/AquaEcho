import type { Units } from '@aquaecho/schema';
import { signOut } from 'firebase/auth';
import { useState } from 'react';
import { services, useProfile, useQueued } from '@/lib/data';
import { Button, Check, Choice, ErrorText, Field, Heading, Notice, PoolPicker, Screen, Stack, Text, Title, confirm, useAction } from '@/lib/ui';

export default function Settings() {
  const profile = useProfile();
  const waiting = useQueued(profile.uid).length;
  const [displayName, setName] = useState(profile.displayName);
  const [pool, setPool] = useState(profile.pool);
  const [units, setUnits] = useState<Units>(profile.units);
  const [cues, setCues] = useState(profile.cues);
  const [aiInsights, setAi] = useState(profile.aiInsights);
  const [notice, setNotice] = useState('');
  const save = useAction();
  const account = useAction();
  const adult = profile.ageBand === 'adult';
  const leave = () => signOut(services().auth);
  return (
    <Screen>
      <Title>Settings</Title>
      <Field label="Name" maxLength={60} value={displayName} onChangeText={setName} />
      <PoolPicker value={pool} onChange={setPool} />
      <Choice<Units> legend="Show distances in" value={units} onChange={setUnits} options={[['metres', 'Metres'], ['yards', 'Yards']]} />
      <Stack>
        <Heading>Cues while swimming</Heading>
        <Check label="Vibration" value={cues.vibration} onChange={(vibration) => setCues({ ...cues, vibration })} />
        <Check label="Sound, when wired earphones are connected" value={cues.audio} onChange={(audio) => setCues({ ...cues, audio })} />
        <Check label="Tap when a length is counted" value={cues.lengthTap} onChange={(lengthTap) => setCues({ ...cues, lengthTap })} />
        <Choice legend="Warn me when I veer" value={String(cues.veerThresholdDeg)} onChange={(v) => setCues({ ...cues, veerThresholdDeg: Number(v) })} options={[['10', 'Slightly'], ['15', 'Moderately'], ['25', 'A lot']]} />
      </Stack>
      {adult && <Check value={aiInsights} onChange={setAi} label="Allow AI summaries. Calculated facts about a swim are sent to an AI model run by Cloudflare. Your name and account are not." />}
      {save.error && <ErrorText>{save.error}</ErrorText>}
      <Button title="Save settings" busy={save.busy} onPress={() => save.run(async () => {
        setNotice('');
        await services().api.updateProfile({ displayName, pool, units, cues, ...(adult ? { aiInsights } : {}) });
        setNotice('Settings saved.');
      })} />
      {notice ? <Notice>{notice}</Notice> : null}
      <Stack>
        <Heading>Account</Heading>
        <Text>To download your data, use Settings on the AquaEcho website.</Text>
        <Button quiet title="Sign out" onPress={() => (waiting
          ? confirm('Sign out?', `${waiting} ${waiting === 1 ? 'swim has' : 'swims have'} not uploaded. They stay on this phone and upload when you sign in again.`, 'Sign out', () => void leave())
          : void leave())} />
        <Button quiet title="Delete account" busy={account.busy} onPress={() => confirm('Delete your account?', 'Your profile, swims, goals and coach links will be permanently deleted.', 'Delete account',
          () => void account.run(async () => { await services().api.deleteAccount(); await leave(); }))} />
        {account.error && <ErrorText>{account.error}</ErrorText>}
      </Stack>
    </Screen>
  );
}
