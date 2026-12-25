import type { CueId } from '@aquaecho/core';
import type { CueSettings, Pool } from '@aquaecho/schema';

export type GuideEvents = {
  /** Sent as each length is counted. */
  onProgress(e: { lengths: number }): void;
  onCue(e: { cue: CueId }): void;
  /** Guidance has stopped working and will not recover by itself. */
  onProblem(e: { message: string }): void;
};
export type Finished = {
  /** JSON for the API, or null when no whole length was counted. */
  swim: string | null;
  /** Motion data file, when asked for. It never leaves the phone unless the swimmer shares it. */
  recording: string | null;
};
export type Guide = {
  /** False on phones without the sensors guidance needs, and in browsers. */
  isAvailable(): boolean;
  startSwim(cues: CueSettings, record: boolean): Promise<void>;
  finishSwim(pool: Pool, appVersion: string): Promise<Finished>;
  playCue(cue: CueId, vibration: boolean, audio: boolean): Promise<void>;
  /** Whether this phone's own watch is nearby with AquaEcho open. */
  watchReachable(): Promise<boolean>;
  /** Resolves to false when the watch did not confirm it. */
  sendWatchToken(token: string): Promise<boolean>;
  /** Files of motion data this phone has received from its own watch. */
  watchRecordings(): Promise<string[]>;
  deleteWatchRecording(uri: string): Promise<void>;
  healthAvailable(): Promise<boolean>;
  healthAllowed(): Promise<boolean>;
  requestHealth(): Promise<void>;
  /** Safe to repeat: the id stops a second copy. */
  saveToHealth(id: string, startedAt: string, durationS: number, distanceM: number, poolLengthM: number): Promise<void>;
  addListener<K extends keyof GuideEvents>(event: K, listener: GuideEvents[K]): { remove(): void };
};
