/** Vercel supplies its own address. Set NEXT_PUBLIC_SITE_URL for any other domain. Share images and the sitemap need full addresses. */
const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || (vercel ? `https://${vercel}` : 'http://localhost:3000');
export const TITLE = 'AquaEcho: swim straight by touch';
export const DESCRIPTION = 'AquaEcho uses vibration on your wrist to help blind and low-vision swimmers hold a straight line and count lengths.';
