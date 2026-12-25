import type { NextConfig } from 'next';

export default {
  // Plain files, so the site can move between hosts.
  output: 'export',
  trailingSlash: true,
  transpilePackages: ['@aquaecho/api-client', '@aquaecho/client', '@aquaecho/core', '@aquaecho/schema', '@aquaecho/tokens'],
} satisfies NextConfig;
