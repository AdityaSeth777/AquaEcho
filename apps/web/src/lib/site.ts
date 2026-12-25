/** Set NEXT_PUBLIC_SITE_URL when building for the real domain. Share images and the sitemap need full addresses. */
export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
export const TITLE = 'AquaEcho: swim straight by touch';
export const DESCRIPTION = 'AquaEcho uses vibration on your wrist to help blind and low-vision swimmers hold a straight line and count lengths.';
