import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Coaching } from '@/views/coaching';
export const metadata: Metadata = { title: 'Coaching' };
export default function Page() { return <Suspense><Coaching /></Suspense>; }
