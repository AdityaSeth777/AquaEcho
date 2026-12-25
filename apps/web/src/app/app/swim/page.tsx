import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Swim } from '@/views/swim';
export const metadata: Metadata = { title: 'Swim' };
export default function Page() { return <Suspense><Swim /></Suspense>; }
