'use client';
import type { Profile } from '@aquaecho/schema';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { collection, doc, onSnapshot, query, type QueryConstraint } from 'firebase/firestore';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { firebase, isConfigured } from './firebase';

export type Loadable<T> = { state: 'loading' } | { state: 'error' } | { state: 'ready'; data: T };

export function useDocument<T>(path: string | null): Loadable<T | null> {
  const [value, set] = useState<Loadable<T | null>>({ state: 'loading' });
  useEffect(() => {
    set({ state: 'loading' });
    if (!path) return;
    return onSnapshot(doc(firebase().db, path),
      (s) => set({ state: 'ready', data: (s.data() as T | undefined) ?? null }),
      () => set({ state: 'error' }));
  }, [path]);
  return value;
}

/** `key` must change whenever the constraints do. */
export function useCollection<T>(path: string | null, key: string, constraints: () => QueryConstraint[]): Loadable<T[]> {
  const [value, set] = useState<Loadable<T[]>>({ state: 'loading' });
  useEffect(() => {
    set({ state: 'loading' });
    if (!path) return;
    return onSnapshot(query(collection(firebase().db, path), ...constraints()),
      (s) => set({ state: 'ready', data: s.docs.map((d) => d.data() as T) }),
      () => set({ state: 'error' }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, key]);
  return value;
}

type Account =
  | { state: 'loading' | 'unconfigured' | 'signed-out' | 'error' }
  | { state: 'needs-setup'; user: User }
  | { state: 'ready'; user: User; profile: Profile };

const AccountContext = createContext<Account>({ state: 'loading' });
export const useAccount = () => useContext(AccountContext);
/** For screens inside the signed-in area. */
export function useProfile(): Profile {
  const a = useAccount();
  if (a.state !== 'ready') throw new Error('useProfile used outside the signed-in area');
  return a.profile;
}

export function AccountProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  useEffect(() => (isConfigured ? onAuthStateChanged(firebase().auth, setUser) : undefined), []);
  const profile = useDocument<Profile>(user ? `users/${user.uid}` : null);
  const value: Account = !isConfigured ? { state: 'unconfigured' }
    : user === undefined ? { state: 'loading' }
    : user === null ? { state: 'signed-out' }
    : profile.state !== 'ready' ? { state: profile.state }
    : profile.data ? { state: 'ready', user, profile: profile.data } : { state: 'needs-setup', user };
  return <AccountContext.Provider value={value}>{children}</AccountContext.Provider>;
}
