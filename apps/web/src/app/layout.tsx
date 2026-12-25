import { cssVariables, palette } from '@aquaecho/tokens';
import '@fontsource-variable/atkinson-hyperlegible-next';
import '@fontsource-variable/montserrat';
import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { DESCRIPTION, SITE_URL, TITLE } from '@/lib/site';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  applicationName: 'AquaEcho',
  title: { default: TITLE, template: '%s | AquaEcho' },
  description: DESCRIPTION,
  keywords: ['swimming', 'blind swimmers', 'low vision', 'accessible sport', 'haptic guidance', 'Apple Watch', 'Wear OS'],
  openGraph: { type: 'website', siteName: 'AquaEcho', locale: 'en', title: TITLE, description: DESCRIPTION },
  twitter: { card: 'summary_large_image' },
  appleWebApp: { title: 'AquaEcho' },
  formatDetection: { telephone: false, email: false, address: false },
};
export const viewport: Viewport = { themeColor: palette.dark.ground };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head><style dangerouslySetInnerHTML={{ __html: cssVariables }} /></head>
      <body><a className="skip" href="#main">Skip to content</a>{children}</body>
    </html>
  );
}
