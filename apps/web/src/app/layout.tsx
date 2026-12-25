import { cssVariables } from '@aquaecho/tokens';
import '@fontsource-variable/atkinson-hyperlegible-next';
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'AquaEcho: swim straight by touch', template: '%s | AquaEcho' },
  description: 'AquaEcho uses vibration on your wrist to help blind and low-vision swimmers hold a straight line and count lengths.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head><style dangerouslySetInnerHTML={{ __html: cssVariables }} /></head>
      <body><a className="skip" href="#main">Skip to content</a>{children}</body>
    </html>
  );
}
