import { CONSENT_VERSION, type CreateMinor, type Pool, type Units } from '@aquaecho/schema';
import { randomUUID } from 'expo-crypto';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { services, useFamily } from '@/lib/data';
import { Button, Check, Choice, ErrorText, Field, PoolPicker, Screen, Text, useAction } from '@/lib/ui';

export default function AddChild() {
  const { me, choose } = useFamily();
  // One id per form, so pressing the button twice cannot add the child twice.
  const id = useRef(randomUUID());
  const [displayName, setName] = useState('');
  const [ageBand, setAge] = useState<CreateMinor['ageBand'] | null>(null);
  const [pool, setPool] = useState<Pool>(me.pool);
  const [units, setUnits] = useState<Units>(me.units);
  const [guardian, setGuardian] = useState(false);
  const [privacy, setPrivacy] = useState(false);
  const [safety, setSafety] = useState(false);
  const { busy, error, run } = useAction();
  return (
    <Screen>
      <Text>You will manage their swims, settings, watches and coaches. They do not get a sign-in of their own.</Text>
      <Field label="Child’s name" hint="A first name or nickname is enough. Coaches you approve will see it." maxLength={60} value={displayName} onChangeText={setName} />
      <Choice<CreateMinor['ageBand']> legend="Their age" value={ageBand} onChange={setAge} options={[['13-17', '13 to 17'], ['under-13', 'Under 13']]} />
      <PoolPicker value={pool} onChange={setPool} />
      <Choice<Units> legend="Show distances in" value={units} onChange={setUnits} options={[['metres', 'Metres'], ['yards', 'Yards']]} />
      <Check value={guardian} onChange={setGuardian} label="I am this child’s parent or legal guardian." />
      <Check value={privacy} onChange={setPrivacy} label="I agree to AquaEcho storing their swim data as described in the privacy page on the AquaEcho website. I can withdraw this at any time by removing them, which deletes their data." />
      <Check value={safety} onChange={setSafety} label="I understand AquaEcho is an aid. It does not detect walls, and a responsible adult must supervise them in the water." />
      {error && <ErrorText>{error}</ErrorText>}
      <Button title="Add child" busy={busy} onPress={() => run(async () => {
        if (!displayName.trim()) throw new Error('Enter their name.');
        if (!ageBand) throw new Error('Choose their age.');
        if (!guardian || !privacy || !safety) throw new Error('Tick all three statements to continue.');
        const child = await services().api.addChild(id.current, { displayName, ageBand, units, pool, consentVersion: CONSENT_VERSION, isGuardian: true, acceptedSafetyNotice: true });
        choose(child.uid);
        router.dismissTo('/');
      })} />
    </Screen>
  );
}
