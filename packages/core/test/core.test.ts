import type { Length, Session, SessionInput } from '@aquaecho/schema';
import { describe, expect, it } from 'vitest';
import {
  applySession, distanceMetres, emptyStats, formatDistance, formatDuration, goalProgress,
  insightsFor, isoWeek, newlyEarned, pacePer100, speakDuration, toSession,
} from '../src/index';

const len = (o: Partial<Length> = {}): Length => ({ durationS: 30, restAfterS: 0, strokes: 18, veers: [], ...o });
const swim = (lengths: Length[], o: Partial<SessionInput> = {}): Session =>
  toSession('id', {
    startedAt: '2026-12-25T07:30:00Z', localDate: '2026-12-25', localHour: 7,
    durationS: lengths.reduce((a, l) => a + l.durationS, 0), pool: { length: 25, units: 'metres' },
    stroke: 'freestyle', source: 'iphone', appVersion: '1', algorithmVersion: '1', lengths, ...o,
  }, '2026-12-25T08:00:00Z');

describe('units', () => {
  it('measures yard pools exactly', () => {
    expect(distanceMetres({ length: 25, units: 'yards' }, 40)).toBe(914.4);
    expect(formatDistance(914.4, 'yards')).toBe('1,000 yd');
  });
  it('formats and speaks time', () => {
    expect(formatDuration(65)).toBe('1:05');
    expect(formatDuration(3725)).toBe('1:02:05');
    expect(speakDuration(3661)).toBe('1 hour 1 minute 1 second');
    expect(speakDuration(0)).toBe('0 seconds');
  });
  it('has no pace without distance', () => {
    expect(pacePer100(0, 100, 'metres')).toBeNull();
    expect(pacePer100(200, 240, 'metres')).toBe(120);
  });
});

describe('isoWeek', () => {
  it.each([
    ['2026-12-25', '2026-W52'], ['2026-12-31', '2026-W53'], ['2027-01-03', '2026-W53'],
    ['2027-01-04', '2027-W01'], ['2024-12-30', '2025-W01'],
  ])('%s is %s', (d, w) => expect(isoWeek(d)).toBe(w));
});

describe('stats', () => {
  it('stores start times in UTC', () =>
    expect(swim([len()], { startedAt: '2026-12-25T07:30:00+05:30' }).startedAt).toBe('2026-12-25T02:00:00.000Z'));
  it('returns to zero when every swim is deleted', () => {
    const swims = [swim([len(), len()], { pool: { length: 25, units: 'yards' } }), swim([len({ durationS: 31.37 })])];
    let s = emptyStats('all');
    for (const x of swims) s = applySession(s, x, 1);
    expect(s).toMatchObject({ sessions: 2, lengths: 3, distanceM: 70.72 });
    for (const x of swims) s = applySession(s, x, -1);
    expect(s).toEqual(emptyStats('all'));
  });
  it('drives goal progress', () => {
    const stats = applySession(emptyStats('2026-W52'), swim(Array(20).fill(len())), 1);
    expect(goalProgress({ metric: 'distanceM', period: 'week', target: 1000 }, stats)).toEqual({ value: 500, fraction: 0.5, met: false });
    expect(goalProgress({ metric: 'sessions', period: 'week', target: 1 }, null).met).toBe(false);
  });
});

describe('achievements', () => {
  const all = (s: Session) => applySession(emptyStats('all'), s, 1);
  it('awards once', () => {
    const s = swim([len()]);
    expect(newlyEarned(all(s), s, new Set())).toEqual(['first-swim']);
    expect(newlyEarned(all(s), s, new Set(['first-swim']))).toEqual([]);
  });
  it('needs measured lengths for a straight line', () => {
    const measured = swim(Array(10).fill(len()));
    const unmeasured = swim([...Array(9).fill(len()), len({ veers: null })]);
    expect(newlyEarned(all(measured), measured, new Set())).toContain('straight-line');
    expect(newlyEarned(all(unmeasured), unmeasured, new Set())).not.toContain('straight-line');
  });
});

describe('insights', () => {
  const ids = (s: Session) => insightsFor(s).map((i) => i.id);
  it('stays quiet on short swims', () => expect(insightsFor(swim(Array(7).fill(len())))).toEqual([]));
  it('reports slowing down', () => {
    const s = swim([...Array(6).fill(len()), len({ durationS: 33 }), len({ durationS: 33 })]);
    expect(insightsFor(s)[0]?.text).toBe('Your last 2 lengths were 10% slower than your first 2.');
  });
  it('claims nothing about veering or strokes that were not measured', () =>
    expect(ids(swim(Array(8).fill(len({ strokes: null, veers: null }))))).toEqual([]));
  it('names the side a swimmer favours', () => {
    const veer = { atS: 5, direction: 'left' as const, degrees: 20 };
    expect(ids(swim([...Array(4).fill(len({ veers: [veer] })), ...Array(4).fill(len())]))).toEqual(['veer-side']);
  });
});
