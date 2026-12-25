import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/site';

export const dynamic = 'force-static';
export default (): MetadataRoute.Sitemap => ['/', '/privacy/', '/terms/'].map((path) => ({ url: SITE_URL + path }));
