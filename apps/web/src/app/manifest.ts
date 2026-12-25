import { palette } from '@aquaecho/tokens';
import type { MetadataRoute } from 'next';
import { DESCRIPTION } from '@/lib/site';

export const dynamic = 'force-static';
export default (): MetadataRoute.Manifest => ({
  name: 'AquaEcho', short_name: 'AquaEcho', description: DESCRIPTION, lang: 'en',
  start_url: '/app/', scope: '/', display: 'standalone',
  background_color: palette.light.signal, theme_color: palette.light.signal,
  categories: ['sports', 'fitness', 'health'],
  icons: [
    { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
    { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
    { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
});
