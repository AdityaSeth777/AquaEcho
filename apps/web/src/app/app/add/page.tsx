import type { Metadata } from 'next';
import { Suspense } from 'react';
import { AddSwim } from '@/views/add-swim';
export const metadata: Metadata = { title: 'Add a swim' };
export default function Page() { return <Suspense><AddSwim /></Suspense>; }
