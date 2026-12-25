import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { AppShell } from '@/views/shell';
export const metadata: Metadata = { robots: { index: false } };
export default function Layout({ children }: { children: ReactNode }) { return <AppShell>{children}</AppShell>; }
