import { createApiClient } from '@aquaecho/api-client';
import { createData, createOutbox, type ClientServices, type Outbox, type Queued } from '@aquaecho/client';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { initializeApp } from 'firebase/app';
import { connectAuthEmulator } from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { startAuth } from './auth';

const host = process.env.EXPO_PUBLIC_EMULATOR_HOST;
const config = host
  ? { apiKey: 'demo', projectId: 'demo-aquaecho' }
  : {
      apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
      projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
      appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
    };
const isConfigured = Boolean(config.apiKey && config.projectId);

let started: ClientServices | null = null;
export function services(): ClientServices {
  if (started) return started;
  const app = initializeApp(config);
  const auth = startAuth(app);
  const db = getFirestore(app);
  if (host) {
    connectAuthEmulator(auth, `http://${host}:9099`, { disableWarnings: true });
    connectFirestoreEmulator(db, host, 8080);
  }
  const api = createApiClient({
    baseUrl: host ? `http://${host}:8787` : (process.env.EXPO_PUBLIC_API_URL ?? ''),
    getToken: async () => (await auth.currentUser?.getIdToken()) ?? null,
  });
  return (started = { auth, db, api });
}

export const { useDocument, useSwims, useGoals, useStats, useLinks, useAccount, useProfile, AccountProvider } =
  createData(services, isConfigured);

const outboxes = new Map<string, Outbox>();
export function outboxFor(uid: string): Outbox {
  let box = outboxes.get(uid);
  if (!box) outboxes.set(uid, (box = createOutbox(AsyncStorage, services().api, uid)));
  return box;
}
export function useQueued(uid: string): Queued[] {
  const [queued, set] = useState<Queued[]>([]);
  useEffect(() => outboxFor(uid).subscribe(set), [uid]);
  return queued;
}
