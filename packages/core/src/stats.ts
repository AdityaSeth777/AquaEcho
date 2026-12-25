import type { PeriodStats, Session, SessionInput } from '@aquaecho/schema';
import { distanceMetres } from './units';

const DAY_MS = 86_400_000;

/** ISO 8601 week, e.g. 2026-W53. Weeks start on Monday. */
export function isoWeek(localDate: string): string {
  const d = new Date(`${localDate}T00:00:00Z`);
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const year = d.getUTCFullYear();
  const week = Math.ceil(((d.getTime() - Date.UTC(year, 0, 1)) / DAY_MS + 1) / 7);
  return `${year}-W${String(week).padStart(2, '0')}`;
}

export const periodsFor = (localDate: string) => ({
  week: isoWeek(localDate),
  month: localDate.slice(0, 7),
  all: 'all',
});

export const emptyStats = (period: string): PeriodStats => ({
  period,
  sessions: 0,
  distanceM: 0,
  durationS: 0,
  lengths: 0,
  earlySessions: 0,
});

export const EARLY_HOUR = 8;

export const toSession = (id: string, input: SessionInput, createdAt: string): Session => ({
  ...input,
  id,
  // Stored in UTC so swims sort correctly across time zones; localDate keeps the swimmer's own day.
  startedAt: new Date(input.startedAt).toISOString(),
  distanceM: distanceMetres(input.pool, input.lengths.length),
  createdAt,
});

const round = (n: number) => Math.round(n * 100) / 100;

export function applySession(stats: PeriodStats, s: Session, sign: 1 | -1): PeriodStats {
  const add = (a: number, b: number) => Math.max(0, round(a + sign * b));
  return {
    period: stats.period,
    sessions: add(stats.sessions, 1),
    distanceM: add(stats.distanceM, s.distanceM),
    durationS: add(stats.durationS, s.durationS),
    lengths: add(stats.lengths, s.lengths.length),
    earlySessions: add(stats.earlySessions, s.localHour < EARLY_HOUR ? 1 : 0),
  };
}
