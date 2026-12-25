'use client';
import { formatDistance, formatDuration, speakDistance, speakDuration } from '@aquaecho/core';
import type { Length, PeriodStats, Session, Units } from '@aquaecho/schema';
import Link from 'next/link';

export const Spoken = ({ show, say }: { show: string; say: string }) => (
  <><span aria-hidden="true">{show}</span><span className="sr-only">{say}</span></>
);
export const Distance = ({ m, units }: { m: number; units: Units }) => <Spoken show={formatDistance(m, units)} say={speakDistance(m, units)} />;
export const Duration = ({ s }: { s: number }) => <Spoken show={formatDuration(s)} say={speakDuration(s)} />;

export const dayName = (localDate: string) =>
  new Date(`${localDate}T12:00:00`).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });

export function Totals({ stats, units }: { stats: PeriodStats | null; units: Units }) {
  return (
    <dl className="totals">
      <div className="lead"><dt>Distance</dt><dd><Distance m={stats?.distanceM ?? 0} units={units} /></dd></div>
      <div><dt>Swims</dt><dd>{stats?.sessions ?? 0}</dd></div>
      <div><dt>Time</dt><dd><Duration s={stats?.durationS ?? 0} /></dd></div>
    </dl>
  );
}

export function SwimList({ swims, units, owner }: { swims: Session[]; units: Units; owner?: string }) {
  return (
    <ul className="swims">
      {swims.map((s) => (
        <li key={s.id}>
          <Link href={`/app/swim/?id=${s.id}${owner ? `&swimmer=${owner}` : ''}`}>
            <strong>{dayName(s.localDate)}</strong>
            <span><Distance m={s.distanceM} units={units} /> in <Duration s={s.durationS} /></span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

const W = 40;
/** The line on the pool floor, bent wherever the swimmer veered. Decorative: the table below says the same. */
export function FloorLine({ lengths }: { lengths: Length[] }) {
  const mid = 60;
  let d = `M0 ${mid}`;
  lengths.forEach((l, i) => {
    const x = i * W;
    for (const v of l.veers ?? []) {
      const at = x + Math.min(0.75, Math.max(0.25, v.atS / l.durationS)) * W;
      const y = mid + (v.direction === 'left' ? -1 : 1) * Math.min(44, v.degrees * 1.1);
      d += ` L${at - 10} ${mid} L${at} ${y} L${at + 10} ${mid}`;
    }
    d += ` L${x + W} ${mid}`;
  });
  const end = lengths.length * W;
  return (
    <div className="floor" aria-hidden="true">
      <svg viewBox={`0 0 ${end + 12} 120`} style={{ minWidth: Math.min(end, 2400) / 2 }} preserveAspectRatio="none">
        <path d={d} fill="none" stroke="currentColor" strokeWidth="9" strokeLinejoin="round" />
        <path d={`M${end + 4} 28 V92`} stroke="currentColor" strokeWidth="9" />
      </svg>
    </div>
  );
}
