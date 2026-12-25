'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { AccountProvider, useAccount } from '@/lib/data';
import { ErrorText } from '@/ui';
import { Brand } from '@/ui/logo';
import { SwimmerPicker } from './family';
import { Setup } from './setup';

const NAV = [['/app/', 'This week'], ['/app/swims/', 'Swims'], ['/app/goals/', 'Goals'], ['/app/coach/', 'Coaching'], ['/app/settings/', 'Settings']] as const;

function Gate({ children }: { children: ReactNode }) {
  const account = useAccount();
  const router = useRouter();
  const path = usePathname();
  const out = account.state === 'signed-out' || account.state === 'unconfigured';
  useEffect(() => { if (out) router.replace('/sign-in/'); }, [out, router]);
  if (account.state === 'error') return <main id="main" className="wrap app"><ErrorText>Your account could not be loaded. Check your connection, then reload the page.</ErrorText></main>;
  if (account.state === 'needs-setup') return <Setup suggestedName={account.user.displayName ?? ''} />;
  if (account.state !== 'ready') return <main id="main" className="wrap app"><p role="status">Loading</p></main>;
  return (
    <div className="wrap app">
      <header className="app-head">
        <Brand href="/app/" />
        <nav aria-label="Main">
          {NAV.map(([href, label]) => <Link key={href} href={href} aria-current={path === href ? 'page' : undefined}>{label}</Link>)}
        </nav>
        <SwimmerPicker />
      </header>
      <main id="main" tabIndex={-1} className="sections" key={account.profile.uid}>{children}</main>
    </div>
  );
}
export const AppShell = ({ children }: { children: ReactNode }) => <AccountProvider><Gate>{children}</Gate></AccountProvider>;
