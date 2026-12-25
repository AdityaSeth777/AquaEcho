import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Goals } from '@/views/goals';
export const metadata: Metadata = { title: 'Goals' };
export default function Page() { return <Suspense><Goals /></Suspense>; }
