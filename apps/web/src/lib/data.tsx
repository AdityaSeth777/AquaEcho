'use client';
import { createData } from '@aquaecho/client';
import { firebase, isConfigured } from './firebase';

export type { Loadable } from '@aquaecho/client';
export const { useDocument, useCollection, useSwims, useGoals, useStats, useLinks, useAccount, useProfile, useFamily, useApi, useWatches, AccountProvider } =
  createData(firebase, isConfigured);
