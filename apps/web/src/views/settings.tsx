'use client';
import { explainSignIn } from '@aquaecho/client';
import type { Units, UpdateProfile } from '@aquaecho/schema';
import { OAuthProvider, reauthenticateWithPopup, revokeAccessToken, signOut } from 'firebase/auth';
import { useState } from 'react';
import { useApi, useProfile } from '@/lib/data';
import { firebase } from '@/lib/firebase';
import { Button, Check, Choice, Confirm, ErrorText, Field, Form, PoolPicker, useAction } from '@/ui';
import { Children, Watches } from './family';

/** Apple requires its sign-in link to be ended too. If Apple cannot be reached the account is still deleted. */
async function deleteAccount() {
  const { auth, api } = firebase();
  if (auth.currentUser?.providerData.some((p) => p.providerId === 'apple.com')) {
    const result = await reauthenticateWithPopup(auth.currentUser, new OAuthProvider('apple.com'));
    const token = OAuthProvider.credentialFromResult(result)?.accessToken;
    if (token) await revokeAccessToken(auth, token).catch(() => undefined);
  }
  await api.deleteAccount();
  await signOut(auth);
}

async function downloadEverything(api: ReturnType<typeof useApi>) {
  const first = await api.exportPage();
  const sessions = [...first.sessions];
  for (let next = first.next; next; ) {
    const page = await api.exportPage(next);
    sessions.push(...page.sessions);
    next = page.next;
  }
  const { next: _, ...data } = first;
  const url = URL.createObjectURL(new Blob([JSON.stringify({ ...data, sessions }, null, 2)], { type: 'application/json' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: 'aquaecho-data.json' });
  a.click();
  URL.revokeObjectURL(url);
}

export function Settings() {
  const profile = useProfile();
  const api = useApi();
  const child = Boolean(profile.guardianUid);
  const [name, setName] = useState(profile.displayName);
  const [pool, setPool] = useState(profile.pool);
  const [units, setUnits] = useState<Units>(profile.units);
  const [cues, setCues] = useState(profile.cues);
  const [ai, setAi] = useState(profile.aiInsights);
  const [notice, setNotice] = useState('');
  const save = useAction();
  const exporting = useAction();
  const adult = profile.ageBand === 'adult';
  return (
    <>
      <h1>Settings</h1>
      <Form onSubmit={() => save.run(async () => {
        setNotice('');
        const patch: UpdateProfile = { displayName: name, pool, units, cues, ...(adult ? { aiInsights: ai } : {}) };
        await api.updateProfile(patch);
        setNotice('Settings saved.');
      })}>
        <Field label="Name" required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
        <PoolPicker value={pool} onChange={setPool} />
        <Choice<Units> legend="Show distances in" name="units" value={units} onChange={setUnits} options={[['metres', 'Metres'], ['yards', 'Yards']]} />
        <fieldset className="choice stack">
          <legend>Cues while swimming</legend>
          <Check label="Vibration" checked={cues.vibration} onChange={(e) => setCues({ ...cues, vibration: e.target.checked })} />
          <Check label="Sound, when wired earphones are connected" checked={cues.audio} onChange={(e) => setCues({ ...cues, audio: e.target.checked })} />
          <Check label="Tap when a length is counted" checked={cues.lengthTap} onChange={(e) => setCues({ ...cues, lengthTap: e.target.checked })} />
        </fieldset>
        <Choice legend="Warn me when I veer" name="threshold" value={String(cues.veerThresholdDeg)} onChange={(v) => setCues({ ...cues, veerThresholdDeg: Number(v) })}
          options={[['10', 'Slightly'], ['15', 'Moderately'], ['25', 'A lot']]} />
        {adult && <Check label="Allow AI summaries. Calculated facts about a swim are sent to an AI model run by Cloudflare. Your name and account are not." checked={ai} onChange={(e) => setAi(e.target.checked)} />}
        {save.error && <ErrorText>{save.error}</ErrorText>}
        <div><Button type="submit" busy={save.busy}>Save settings</Button></div>
        <p role="status">{notice}</p>
      </Form>
      <Watches />
      {!child && <Children />}
      <section className="stack">
        <h2>{child ? 'Their data' : 'Your data'}</h2>
        <div className="row">
          <Button quiet busy={exporting.busy} onClick={() => exporting.run(() => downloadEverything(api))}>{child ? 'Download their data' : 'Download my data'}</Button>
          {child ? <Confirm trigger={`Remove ${profile.displayName}`} title={`Remove ${profile.displayName}?`} action="Remove child"
            body="This withdraws your consent. Their profile, swims, goals and coach links will be permanently deleted."
            onConfirm={() => firebase().api.removeChild(profile.uid)} /> : <>
          <Button quiet onClick={() => void signOut(firebase().auth)}>Sign out</Button>
          <Confirm trigger="Delete account" title="Delete your account?" action="Delete account"
            body="Your profile, swims, goals and coach links will be permanently deleted, along with any children you added. Download your data first if you want to keep it."
            onConfirm={() => explainSignIn(deleteAccount)} /></>}
        </div>
        {exporting.error && <ErrorText>{exporting.error}</ErrorText>}
      </section>
    </>
  );
}
