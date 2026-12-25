import type { Guide, GuideEvents } from './types';

/** Browsers have no guidance. Local test builds get a scripted swim, so the screens around it can be tested. */
const scripted = Boolean(process.env.EXPO_PUBLIC_EMULATOR_HOST);
const listeners: { [K in keyof GuideEvents]: Set<GuideEvents[K]> } = { onProgress: new Set(), onCue: new Set(), onProblem: new Set() };
let startedAt = 0;
let timers: ReturnType<typeof setTimeout>[] = [];

export const guide: Guide = {
  isAvailable: () => scripted,
  startSwim: async () => {
    startedAt = Date.now();
    timers = [
      setTimeout(() => listeners.onCue.forEach((l) => l({ cue: 'veer-left' })), 150),
      setTimeout(() => listeners.onProgress.forEach((l) => l({ lengths: 2 })), 300),
    ];
  },
  finishSwim: async (pool, appVersion) => {
    timers.forEach(clearTimeout);
    const start = new Date(startedAt);
    const lengths = [{ durationS: 30, restAfterS: 0, strokes: 18, veers: [{ atS: 9, direction: 'left', degrees: 21 }] }, { durationS: 31, restAfterS: 0, strokes: null, veers: null }];
    const swim = { startedAt: start.toISOString(), localDate: start.toLocaleDateString('en-CA'), localHour: start.getHours(), durationS: 61, pool, stroke: 'freestyle', source: 'iphone', appVersion, algorithmVersion: '1', lengths };
    return { swim: JSON.stringify(swim), recording: null };
  },
  playCue: async () => {},
  watchReachable: async () => false,
  sendWatchToken: async () => false,
  watchRecordings: async () => [],
  deleteWatchRecording: async () => {},
  healthAvailable: async () => false,
  healthAllowed: async () => false,
  requestHealth: async () => {},
  saveToHealth: async () => {},
  addListener: (event, listener) => {
    listeners[event].add(listener);
    return { remove: () => void listeners[event].delete(listener) };
  },
};
export type { Finished, GuideEvents } from './types';
