import type { ReactNode } from 'react';
import { DeepScene } from './deep';

/** The sea from the home page, as the top of a quieter page. */
export const SeaHead = ({ title, children }: { title: string; children?: ReactNode }) => (
  <div className="sea-head">
    <DeepScene seaOnly />
    <div className="wrap">{children}<h1>{title}</h1></div>
  </div>
);
