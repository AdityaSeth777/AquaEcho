import { SessionInput } from '@aquaecho/schema';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { CUES } from '../src/cues';

const fixture = (name: string) => JSON.parse(readFileSync(new URL(`../../../fixtures/${name}`, import.meta.url), 'utf8'));

// The Swift and Kotlin tests check that the apps produce exactly these files.
it('the server accepts what the phone and watch apps send', () => {
  const { expected } = fixture('payload.json');
  for (const source of ['apple-watch', 'wear-os', 'iphone', 'android']) {
    expect(SessionInput.parse({ ...expected, source })).toEqual({ ...expected, source });
  }
});
it('the apps play the cues the website teaches', () => expect(fixture('cues.json')).toEqual(CUES));
