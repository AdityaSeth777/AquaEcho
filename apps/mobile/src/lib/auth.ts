import AsyncStorage from '@react-native-async-storage/async-storage';
import type { FirebaseApp } from 'firebase/app';
// @ts-expect-error Present in the React Native build that Metro resolves, but missing from Firebase's shared types.
import { getReactNativePersistence, initializeAuth } from 'firebase/auth';

export const startAuth = (app: FirebaseApp) => initializeAuth(app, { persistence: getReactNativePersistence(AsyncStorage) });
