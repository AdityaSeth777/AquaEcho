// Deterministic: running this again produces identical files.
import { writeFileSync } from 'node:fs';

const HZ = 25;
const rad = (d) => (d * Math.PI) / 180;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

function swim(name, { legs, wobbleDeg = 8, strokeS = 1.25, driftDegPerMin = 2, expect }) {
  let seed = 7, t = 0;
  const noise = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 2;
  const rows = [];
  const push = (deg, accel, rotation) => {
    const yaw = wrap(rad(deg + (driftDegPerMin * t) / 60 + noise() * 1.5));
    rows.push([t.toFixed(2), yaw.toFixed(3), Math.max(0, accel + noise() * 0.03).toFixed(3), Math.max(0, rotation + noise() * 0.05).toFixed(3)].join());
    t += 1 / HZ;
  };
  legs.forEach((leg, i) => {
    const base = 40 + (i % 2) * 180;
    for (let k = 0; k < leg.s * HZ; k++) {
      const s = k / HZ, phase = (2 * Math.PI * s) / strokeS;
      const v = leg.veer && s >= leg.veer.from && s < leg.veer.to ? leg.veer.deg : 0;
      const stopped = leg.pause && s >= leg.pause.from && s < leg.pause.to;
      if (leg.gap && s >= leg.gap.from && s < leg.gap.to) { t += 1 / HZ; continue; }
      if (leg.chaos && s >= leg.chaos.from && s < leg.chaos.to) { push(noise() * 180, 0.6, 3); continue; }
      if (stopped) push(base, 0.02, 0.05);
      else push(base + v + wobbleDeg * Math.sin(phase / 2), 0.45 + 0.35 * Math.sin(phase), 1.2);
    }
    for (let k = 0; k < (leg.restS ?? 0) * HZ; k++) push(base, 0.02, 0.05);
    if (i < legs.length - 1) for (let k = 0; k < HZ; k++) push(base + 180 * (k / HZ), 0.9, 3.5);
  });
  writeFileSync(new URL(`${name}.csv`, import.meta.url), `t,yaw,accel,rotation\n${rows.join('\n')}\n`);
  writeFileSync(new URL(`${name}.json`, import.meta.url), `${JSON.stringify({ synthetic: true, ...expect }, null, 2)}\n`);
}

const L = (s, o = {}) => ({ s, ...o });
const ok = (n) => Array(n).fill([]);
swim('straight', { legs: [L(25), L(26), L(25), L(27)], expect: { durations: [25, 26, 25, 27], strokes: [20, 21, 20, 22], veers: ok(4), cues: [] } });
swim('veers', {
  legs: [L(25), L(25, { veer: { from: 12, to: 18, deg: 28 } }), L(25, { veer: { from: 10, to: 17, deg: -26 } }), L(25)],
  expect: { durations: [25, 25, 25, 25], veers: [[], ['left'], ['right'], []], cues: ['veer-left', 'on-course', 'veer-right', 'on-course'] },
});
swim('small-drift-is-ignored', { legs: [L(25, { veer: { from: 10, to: 20, deg: 7 } }), L(25)], expect: { durations: [25, 25], veers: ok(2), cues: [] } });
swim('rest-at-wall', { legs: [L(25), L(25, { restS: 20 }), L(25)], expect: { durations: [25, 25, 25], rests: [0, 20, 0], veers: ok(3), cues: [] } });
swim('stop-mid-length', { legs: [L(40, { pause: { from: 12, to: 20 } }), L(25)], expect: { durations: [40, 25], rests: [0, 0], veers: ok(2), cues: [] } });
swim('sensor-gap', { legs: [L(25), L(25, { gap: { from: 12, to: 14 } }), L(25)], expect: { durations: [25, 25, 25], veers: [[], null, []], cues: ['paused'] } });
swim('lost-heading', { legs: [L(25), L(28, { chaos: { from: 12, to: 18 } }), L(25)], expect: { durations: [25, 28, 25], veers: [[], null, []], cues: ['paused'] } });
swim('big-arm-swing', { wobbleDeg: 40, legs: [L(25), L(25), L(25)], expect: { durations: [25, 25, 25], strokes: [20, 20, 20], veers: ok(3), cues: [] } });
