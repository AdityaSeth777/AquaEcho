import { YARD_IN_METRES, type Pool, type Units } from '@aquaecho/schema';

export const poolMetres = (pool: Pool): number =>
  pool.units === 'yards' ? pool.length * YARD_IN_METRES : pool.length;

/** Rounded to the centimetre so repeated sums stay clean. */
export const distanceMetres = (pool: Pool, lengths: number): number =>
  Math.round(poolMetres(pool) * lengths * 100) / 100;

export const fromMetres = (metres: number, units: Units): number =>
  units === 'yards' ? metres / YARD_IN_METRES : metres;

export function formatDistance(metres: number, units: Units): string {
  const n = Math.round(fromMetres(metres, units)).toLocaleString('en');
  return `${n} ${units === 'yards' ? 'yd' : 'm'}`;
}

export const speakDistance = (metres: number, units: Units): string =>
  `${Math.round(fromMetres(metres, units))} ${units}`;

function hms(totalSeconds: number) {
  const s = Math.max(0, Math.round(totalSeconds));
  return { h: Math.floor(s / 3600), m: Math.floor((s % 3600) / 60), s: s % 60 };
}

export function formatDuration(seconds: number): string {
  const { h, m, s } = hms(seconds);
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

/** Screen readers read "1:05" as a clock time, so give them words. */
export function speakDuration(seconds: number): string {
  const { h, m, s } = hms(seconds);
  const part = (n: number, word: string) => (n ? [`${n} ${word}${n === 1 ? '' : 's'}`] : []);
  const parts = [...part(h, 'hour'), ...part(m, 'minute'), ...part(s, 'second')];
  return parts.length ? parts.join(' ') : '0 seconds';
}

/** Seconds per 100 m or 100 yd. null when there is no distance to divide by. */
export function pacePer100(metres: number, seconds: number, units: Units): number | null {
  const d = fromMetres(metres, units);
  return d > 0 && seconds > 0 ? (seconds / d) * 100 : null;
}
