import type { Units } from '@aquaecho/schema';
import { signOut } from 'firebase/auth';
import { confirmApple, leaveGoogle } from '@/lib/providers';
import { useState } from 'react';
import { Alert } from 'react-native';
import { perSwimmer, services, useApi, useProfile, useQueued } from '@/lib/data';
import { Children, ForChild, Watches } from '@/lib/family';
import { ConnectWatch, HealthSettings, ReminderSettings, WatchRecordings } from '@/lib/phone';
import { Button, Check, Choice, ErrorText, Field, Heading, Notice, PoolPicker, Screen, Stack, Text, Title, confirm, useAction } from '@/lib/ui';

export default perSwimmer(Settings);
function Settings() {
  const api = useApi();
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
  const leave = async () => { await leaveGoogle().catch(() => undefined); await signOut(services().auth); };
  const erase = async () => {
    const { auth, api: own } = services();
    const apple = await confirmApple(auth.currentUser!);
    if (!apple) return;
    const { appleRevoked } = await own.deleteAccount(apple.code);
    await leave();
    if (appleRevoked === false) Alert.alert('Account deleted', 'Apple could not be reached. To end its link with AquaEcho, open iPhone Settings, your name, Sign in with Apple.');
  };
  return (
    <Screen>
      <Title>Settings</Title>
      <ForChild />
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
        await api.updateProfile({ displayName, pool, units, cues, ...(adult ? { aiInsights } : {}) });
        setNotice('Settings saved.');
      })} />
      {notice ? <Notice>{notice}</Notice> : null}
      <ConnectWatch />
      <Watches />
      {profile.guardianUid ? (
        <Stack>
          <Heading>Remove child</Heading>
          <Text>This withdraws your consent and deletes everything AquaEcho holds about {profile.displayName}.</Text>
          <Button quiet title={`Remove ${profile.displayName}`} busy={account.busy} onPress={() => confirm(`Remove ${profile.displayName}?`, 'Their profile, swims, goals and coach links will be permanently deleted.', 'Remove child',
            () => void account.run(() => services().api.removeChild(profile.uid)))} />
          {account.error && <ErrorText>{account.error}</ErrorText>}
        </Stack>
      ) : <>
      <Children />
      <ReminderSettings />
      <HealthSettings />
      <WatchRecordings />
      <Stack>
        <Heading>Account</Heading>
        <Text>To download your data, use Settings on the AquaEcho website.</Text>
        <Button quiet title="Sign out" onPress={() => (waiting
          ? confirm('Sign out?', `${waiting} ${waiting === 1 ? 'swim has' : 'swims have'} not uploaded. They stay on this phone and upload when you sign in again.`, 'Sign out', () => void leave())
          : void leave())} />
        <Button quiet title="Delete account" busy={account.busy} onPress={() => confirm('Delete your account?', 'Your profile, swims, goals and coach links will be permanently deleted, along with any children you added.', 'Delete account',
          () => void account.run(erase))} />
        {account.error && <ErrorText>{account.error}</ErrorText>}
      </Stack>
      </>}
    </Screen>
  );
}
