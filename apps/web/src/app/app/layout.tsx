import type { ReactNode } from 'react';
import { AppShell } from '@/views/shell';
export default function Layout({ children }: { children: ReactNode }) { return <AppShell>{children}</AppShell>; }
