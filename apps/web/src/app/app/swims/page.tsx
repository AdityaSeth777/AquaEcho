import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Swims } from '@/views/overview';
export const metadata: Metadata = { title: 'Swims' };
export default function Page() { return <Suspense><Swims /></Suspense>; }
