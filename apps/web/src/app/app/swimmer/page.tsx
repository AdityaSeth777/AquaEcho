import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Swimmer } from '@/views/coaching';
export const metadata: Metadata = { title: 'Swimmer' };
export default function Page() { return <Suspense><Swimmer /></Suspense>; }
