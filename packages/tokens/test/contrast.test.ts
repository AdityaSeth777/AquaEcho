import { expect, it } from 'vitest';
import { palette } from '../src/index';

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};

it.each(['light', 'dark'] as const)('%s text meets 7:1', (theme) => {
  const p = palette[theme];
  for (const [fg, bg] of [[p.text, p.ground], [p.quiet, p.ground], [p.danger, p.ground], [p.onSignal, p.signal]] as const) {
    expect(contrast(fg, bg)).toBeGreaterThanOrEqual(7);
  }
});
