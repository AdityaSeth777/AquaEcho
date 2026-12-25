import type { ApiClient } from '@aquaecho/api-client';
import type { CoachLink, Goal, PeriodStats, Profile, Session } from '@aquaecho/schema';
import { onAuthStateChanged, type Auth, type User } from 'firebase/auth';
import { collection, doc, limit, onSnapshot, orderBy, query, where, type Firestore, type QueryConstraint } from 'firebase/firestore';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

export type Loadable<T> = { state: 'loading' } | { state: 'error' } | { state: 'ready'; data: T };

export type Account =
  | { state: 'loading' | 'unconfigured' | 'signed-out' | 'error' }
  | { state: 'needs-setup'; user: User }
  | { state: 'ready'; user: User; profile: Profile };

export type ClientServices = { auth: Auth; db: Firestore; api: ApiClient };

/** Builds the data hooks for one app. `services` is called lazily, so nothing starts during server rendering. */
export function createData(services: () => ClientServices, isConfigured: boolean) {
  function useDocument<T>(path: string | null): Loadable<T | null> {
    const [value, set] = useState<Loadable<T | null>>({ state: 'loading' });
    useEffect(() => {
      set({ state: 'loading' });
      if (!path) return;
      return onSnapshot(doc(services().db, path),
        (s) => set({ state: 'ready', data: (s.data() as T | undefined) ?? null }),
        () => set({ state: 'error' }));
    }, [path]);
    return value;
  }

  /** `key` must change whenever the constraints do. */
  function useCollection<T>(path: string | null, key: string, constraints: () => QueryConstraint[]): Loadable<T[]> {
    const [value, set] = useState<Loadable<T[]>>({ state: 'loading' });
    useEffect(() => {
      set({ state: 'loading' });
      if (!path) return;
      return onSnapshot(query(collection(services().db, path), ...constraints()),
        (s) => set({ state: 'ready', data: s.docs.map((d) => d.data() as T) }),
        () => set({ state: 'error' }));
    }, [path, key]);
    return value;
  }

  const AccountContext = createContext<Account>({ state: 'loading' });
  const useAccount = () => useContext(AccountContext);
  /** For screens inside the signed-in area. */
  function useProfile(): Profile {
    const a = useAccount();
    if (a.state !== 'ready') throw new Error('useProfile used outside the signed-in area');
    return a.profile;
  }

  function AccountProvider({ children }: { children: ReactNode }) {
    const [user, setUser] = useState<User | null | undefined>(undefined);
    useEffect(() => (isConfigured ? onAuthStateChanged(services().auth, setUser) : undefined), []);
    const profile = useDocument<Profile>(user ? `users/${user.uid}` : null);
    const value: Account = !isConfigured ? { state: 'unconfigured' }
      : user === undefined ? { state: 'loading' }
      : user === null ? { state: 'signed-out' }
      : profile.state !== 'ready' ? { state: profile.state }
      : profile.data ? { state: 'ready', user, profile: profile.data } : { state: 'needs-setup', user };
    return <AccountContext.Provider value={value}>{children}</AccountContext.Provider>;
  }

  const useSwims = (uid: string | null, n: number) =>
    useCollection<Session>(uid && `users/${uid}/sessions`, String(n), () => [orderBy('startedAt', 'desc'), limit(n)]);
  const useGoals = (uid: string) => useCollection<Goal>(`users/${uid}/goals`, 'all', () => []);
  const useStats = (uid: string, period: string) => useDocument<PeriodStats>(`users/${uid}/stats/${period}`);
  /** Active links only. Ended ones stay in the database as a record. */
  const useLinks = (uid: string, as: 'swimmer' | 'coach'): Loadable<CoachLink[]> => {
    const all = useCollection<CoachLink>('links', `${as}${uid}`, () => [where(`${as}Uid`, '==', uid)]);
    return all.state === 'ready' ? { state: 'ready', data: all.data.filter((l) => l.status === 'active') } : all;
  };

  return { useDocument, useCollection, useSwims, useGoals, useStats, useLinks, useAccount, useProfile, AccountProvider };
}
