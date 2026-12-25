/** Signal is the yellow of tactile paving. It is a ground for black text, never a text colour on white. */
export const palette = {
  light: { ground: '#FFFFFF', text: '#000000', quiet: '#404040', signal: '#FFD400', onSignal: '#000000', danger: '#9B0000', track: '#D9D9D9' },
  dark: { ground: '#000000', text: '#FFFFFF', quiet: '#D0D0D0', signal: '#FFD400', onSignal: '#000000', danger: '#FFB4AB', track: '#4A4A4A' },
} as const;
export type Theme = keyof typeof palette;

export const space = { xs: 4, s: 8, m: 16, l: 24, xl: 40, xxl: 72 } as const;
export const minTarget = 48;
export const font = 'Atkinson Hyperlegible Next';

const vars = (t: Theme) => Object.entries(palette[t]).map(([k, v]) => `--${k}:${v}`).join(';');
export const cssVariables = `:root{color-scheme:light dark;${vars('light')}}@media(prefers-color-scheme:dark){:root{${vars('dark')}}}`;
