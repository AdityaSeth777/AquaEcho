import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Overview } from '@/views/overview';
export const metadata: Metadata = { title: 'This week' };
export default function Page() { return <Suspense><Overview /></Suspense>; }
