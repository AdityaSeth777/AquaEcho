import { logo } from '@aquaecho/tokens';
import Link from 'next/link';

/** Takes the colour of the text around it. */
export const Mark = () => (
  <svg className="mark" viewBox={logo.viewBox} fill="none" stroke="currentColor" aria-hidden="true">
    {logo.strokes.map((s) => <path key={s.d} d={s.d} strokeWidth={s.width} />)}
  </svg>
);

export const Brand = ({ href }: { href: string }) => <Link href={href} className="brand"><Mark />AquaEcho</Link>;
