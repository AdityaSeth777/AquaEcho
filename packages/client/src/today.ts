import { periodsFor } from '@aquaecho/core';

export const localDate = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const currentPeriods = () => periodsFor(localDate());

/** Codes are often typed with spaces or in lower case. */
export const cleanCode = (typed: string) => typed.replace(/[\s-]/g, '').toUpperCase();
export const WATCH_NAMES = { 'apple-watch': 'Apple Watch', 'wear-os': 'Wear OS watch' } as const;
