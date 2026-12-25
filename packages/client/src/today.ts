import { periodsFor } from '@aquaecho/core';

export const localDate = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const currentPeriods = () => periodsFor(localDate());
