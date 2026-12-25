import Link from 'next/link';
import type { ReactNode } from 'react';

export default function SiteLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <header className="site-head">
        <div className="wrap">
          <Link href="/" className="brand">AquaEcho</Link>
          <nav aria-label="Main"><Link href="/#cues">Try the cues</Link><Link href="/sign-in/">Sign in</Link></nav>
        </div>
      </header>
      <main id="main" tabIndex={-1}>{children}</main>
      <footer className="site-foot">
        <div className="wrap row">
          <Link href="/privacy/">Privacy</Link><Link href="/terms/">Terms</Link>
          <a href="https://github.com/AdityaSeth777/AquaEcho">Source code</a>
          <a href="mailto:contact@adityaseth.in">Contact</a>
        </div>
      </footer>
    </>
  );
}
