import type { Session } from '@aquaecho/schema';

export type Insight = { id: 'pace-fade' | 'stroke-rise' | 'veer-side' | 'veer-none'; text: string };

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const MIN_LENGTHS = 8;

/** Plain facts from measured data. Says nothing when there is not enough to go on. */
export function insightsFor(s: Session): Insight[] {
  const n = s.lengths.length;
  if (n < MIN_LENGTHS) return [];
  const out: Insight[] = [];
  const quarter = Math.floor(n / 4);
  const first = s.lengths.slice(0, quarter);
  const last = s.lengths.slice(-quarter);

  const change = (mean(last.map((l) => l.durationS)) / mean(first.map((l) => l.durationS)) - 1) * 100;
  if (Math.abs(change) >= 3) {
    out.push({
      id: 'pace-fade',
      text: `Your last ${quarter} lengths were ${Math.round(Math.abs(change))}% ${change > 0 ? 'slower' : 'faster'} than your first ${quarter}.`,
    });
  }

  const strokes = (ls: typeof first) => ls.flatMap((l) => (l.strokes === null ? [] : [l.strokes]));
  const [a, b] = [strokes(first), strokes(last)];
  if (a.length === quarter && b.length === quarter) {
    const diff = Math.round(mean(b) - mean(a));
    if (Math.abs(diff) >= 2) {
      out.push({
        id: 'stroke-rise',
        text: `You took about ${Math.abs(diff)} ${diff > 0 ? 'more' : 'fewer'} strokes per length by the end.`,
      });
    }
  }

  if (s.lengths.every((l) => l.veers !== null)) {
    const veers = s.lengths.flatMap((l) => l.veers ?? []);
    const left = veers.filter((v) => v.direction === 'left').length;
    if (veers.length === 0) {
      out.push({ id: 'veer-none', text: `No veering was detected in ${n} lengths.` });
    } else if (veers.length >= 4) {
      const side = left >= veers.length * 0.7 ? 'left' : left <= veers.length * 0.3 ? 'right' : null;
      if (side) {
        const count = side === 'left' ? left : veers.length - left;
        out.push({ id: 'veer-side', text: `You veered ${side} ${count} times out of ${veers.length}.` });
      }
    }
  }
  return out;
}
