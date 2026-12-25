'use client';
import { explainSignIn } from '@aquaecho/client';
import {
  GoogleAuthProvider, OAuthProvider, createUserWithEmailAndPassword, sendPasswordResetEmail,
  signInWithEmailAndPassword, signInWithPopup, type AuthProvider,
} from 'firebase/auth';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { firebase, isConfigured } from '@/lib/firebase';
import { Button, ErrorText, Field, Form, useAction } from '@/ui';
import { SeaHead } from '@/deep/sea-head';
import { Brand } from '@/ui/logo';

export function SignIn() {
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  useEffect(() => { if (location.hash === '#new') setCreating(true); }, []);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [notice, setNotice] = useState('');
  const { busy, error, run } = useAction();
  const enter = (fn: () => Promise<unknown>) => run(async () => { if (await explainSignIn(fn)) router.push('/app/'); });
  const provider = (p: AuthProvider) => enter(() => signInWithPopup(firebase().auth, p));

  return (
    <main id="main" tabIndex={-1}>
      <SeaHead title={creating ? 'Create an account' : 'Sign in'}><p><Brand href="/" /></p></SeaHead>
      <div className="wrap app sections">
      {!isConfigured ? <p>Accounts are not open yet. <Link href="/">Go back to the home page</Link>.</p> : (
        <>
          <Form onSubmit={() => enter(() => (creating ? createUserWithEmailAndPassword : signInWithEmailAndPassword)(firebase().auth, email, password))}>
            <Field label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            <Field label="Password" type="password" hint={creating ? 'At least 8 characters' : undefined} minLength={creating ? 8 : undefined}
              autoComplete={creating ? 'new-password' : 'current-password'} required value={password} onChange={(e) => setPassword(e.target.value)} />
            {error && <ErrorText>{error}</ErrorText>}
            <div className="row">
              <Button type="submit" busy={busy}>{creating ? 'Create account' : 'Sign in'}</Button>
              <Button quiet onClick={() => { setCreating(!creating); setNotice(''); }}>{creating ? 'I have an account' : 'Create an account'}</Button>
            </div>
          </Form>
          <div className="row">
            <Button quiet onClick={() => provider(new OAuthProvider('apple.com'))}>Continue with Apple</Button>
            <Button quiet onClick={() => provider(new GoogleAuthProvider())}>Continue with Google</Button>
            {!creating && <Button quiet onClick={() => run(async () => {
              if (!email) throw new Error('Enter your email above first.');
              await explainSignIn(() => sendPasswordResetEmail(firebase().auth, email));
              setNotice('If that email has an account, a reset link is on its way.');
            })}>Reset password</Button>}
          </div>
          <p role="status">{notice}</p>
        </>
      )}
      </div>
    </main>
  );
}
