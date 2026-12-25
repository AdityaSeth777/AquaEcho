export type CueId = 'veer-left' | 'veer-right' | 'on-course' | 'length' | 'paused';

/**
 * Milliseconds, alternating on and off. Cues differ by rhythm rather than strength,
 * because strength is hard to judge in water. The watch apps use the same values.
 */
export const CUES: Record<CueId, { label: string; meaning: string; pattern: number[]; pan: -1 | 0 | 1; hz: number }> = {
  'veer-left': { label: 'Veering left', meaning: 'One long pulse. Steer right.', pattern: [700], pan: -1, hz: 330 },
  'veer-right': { label: 'Veering right', meaning: 'Two short pulses. Steer left.', pattern: [200, 150, 200], pan: 1, hz: 494 },
  'on-course': { label: 'Back on course', meaning: 'One light tap.', pattern: [70], pan: 0, hz: 660 },
  length: { label: 'Length counted', meaning: 'One light tap at the turn, if you switch it on.', pattern: [70], pan: 0, hz: 880 },
  paused: { label: 'Guidance paused', meaning: 'Four quick pulses. AquaEcho has lost track of your heading.', pattern: [90, 90, 90, 90, 90, 90, 90], pan: 0, hz: 220 },
};
