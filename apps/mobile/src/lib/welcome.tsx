import { explainSignIn } from '@aquaecho/client';
import { CONSENT_VERSION, type AgeBand, type Pool, type Units } from '@aquaecho/schema';
import { createUserWithEmailAndPassword, sendPasswordResetEmail, signInWithCredential, signInWithEmailAndPassword, type AuthCredential } from 'firebase/auth';
import { useEffect, useState } from 'react';
import { services } from './data';
import { appleReady, askApple, askGoogle, googleReady } from './providers';
import { Brand, Button, Check, Choice, ErrorText, Field, Notice, PoolPicker, Screen, Text, Title, useAction } from './ui';

export function SignIn() {
  const [creating, setCreating] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [notice, setNotice] = useState('');
  const { busy, error, run } = useAction();
  const submit = () => run(async () => {
    if (!email.trim() || !password) throw new Error('Enter your email and password.');
    if (creating && password.length < 8) throw new Error('Use at least 8 characters for your password.');
    await explainSignIn(() => (creating ? createUserWithEmailAndPassword : signInWithEmailAndPassword)(services().auth, email.trim(), password));
  });
  const [apple, setApple] = useState(false);
  useEffect(() => { void appleReady().then(setApple); }, []);
  const provider = (ask: () => Promise<AuthCredential | null>) => run(async () => {
    const credential = await ask();
    if (credential) await explainSignIn(() => signInWithCredential(services().auth, credential));
  });
  return (
    <Screen>
      <Brand />
      <Title>{creating ? 'Create an account' : 'Sign in'}</Title>
      <Field label="Email" inputMode="email" autoCapitalize="none" autoComplete="email" value={email} onChangeText={setEmail} />
      <Field label="Password" hint={creating ? 'At least 8 characters' : undefined} secureTextEntry autoCapitalize="none"
        autoComplete={creating ? 'new-password' : 'current-password'} value={password} onChangeText={setPassword} onSubmitEditing={submit} />
      {error && <ErrorText>{error}</ErrorText>}
      <Button title={creating ? 'Create account' : 'Sign in'} busy={busy} onPress={submit} />
      <Button quiet title={creating ? 'I have an account' : 'Create an account'} onPress={() => setCreating(!creating)} />
      {apple && <Button quiet title="Continue with Apple" onPress={() => provider(askApple)} />}
      {googleReady && <Button quiet title="Continue with Google" onPress={() => provider(askGoogle)} />}
      {!creating && <Button quiet title="Reset password" onPress={() => run(async () => {
        if (!email.trim()) throw new Error('Enter your email above first.');
        await explainSignIn(() => sendPasswordResetEmail(services().auth, email.trim()));
        setNotice('If that email has an account, a reset link is on its way.');
      })} />}
      {notice ? <Notice>{notice}</Notice> : null}
    </Screen>
  );
}

export function Setup() {
  const [displayName, setName] = useState('');
  const [ageBand, setAge] = useState<AgeBand | null>(null);
  const [units, setUnits] = useState<Units>('metres');
  const [pool, setPool] = useState<Pool>({ length: 25, units: 'metres' });
  const [safety, setSafety] = useState(false);
  const [privacy, setPrivacy] = useState(false);
  const { busy, error, run } = useAction();
  return (
    <Screen>
      <Title>Set up your profile</Title>
      <Text>You can change everything except your age group later.</Text>
      <Field label="Name" hint="Coaches you link with will see this." maxLength={60} value={displayName} onChangeText={setName} />
      <Choice<AgeBand> legend="Your age" value={ageBand} onChange={setAge} options={[['adult', '18 or over'], ['13-17', '13 to 17'], ['under-13', 'Under 13']]} />
      <PoolPicker value={pool} onChange={setPool} />
      <Choice<Units> legend="Show distances in" value={units} onChange={setUnits} options={[['metres', 'Metres'], ['yards', 'Yards']]} />
      <Check value={safety} onChange={setSafety} label="I understand AquaEcho is an aid. It does not detect walls and does not replace a tapper, lifeguard or coach." />
      <Check value={privacy} onChange={setPrivacy} label="I agree to the terms and to AquaEcho storing my swim data as described in the privacy page on the AquaEcho website." />
      {error && <ErrorText>{error}</ErrorText>}
      <Button title="Save profile" busy={busy} onPress={() => run(async () => {
        if (!displayName.trim()) throw new Error('Enter your name.');
        if (!ageBand) throw new Error('Choose your age.');
        if (!safety || !privacy) throw new Error('Tick both statements to continue.');
        await services().api.createProfile({ displayName, ageBand, units, pool, consentVersion: CONSENT_VERSION, acceptedSafetyNotice: true });
      })} />
    </Screen>
  );
}
