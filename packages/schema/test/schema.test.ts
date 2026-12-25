import { describe, expect, it } from 'vitest';
import { SessionInput, UpdateProfile } from '../src/index';

const length = { durationS: 30, restAfterS: 0, strokes: 18, veers: [] };
const valid = {
  startedAt: '2026-12-25T07:30:00+05:30',
  localDate: '2026-12-25',
  localHour: 7,
  durationS: 60,
  pool: { length: 25, units: 'metres' },
  stroke: 'freestyle',
  source: 'apple-watch',
  appVersion: '1.0.0',
  algorithmVersion: '1',
  lengths: [length, length],
};

describe('SessionInput', () => {
  it('accepts a valid swim', () => expect(SessionInput.parse(valid).lengths).toHaveLength(2));
  it('keeps "not measured" separate from zero', () => {
    const s = SessionInput.parse({ ...valid, lengths: [{ ...length, strokes: null, veers: null }] });
    expect(s.lengths[0]).toMatchObject({ strokes: null, veers: null });
  });
  it.each([
    ['lengths longer than the swim', { durationS: 40 }],
    ['no lengths', { lengths: [] }],
    ['an impossible date', { localDate: '2026-02-31' }],
    ['an unknown source', { source: 'toaster' }],
  ])('rejects %s', (_, patch) =>
    expect(SessionInput.safeParse({ ...valid, ...patch }).success).toBe(false));
});

describe('UpdateProfile', () => {
  it('refuses fields users must not change', () =>
    expect(UpdateProfile.safeParse({ ageBand: 'adult' }).success).toBe(false));
  it('refuses an empty update', () => expect(UpdateProfile.safeParse({}).success).toBe(false));
});
