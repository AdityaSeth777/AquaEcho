// Draws every logo and icon file from the mark in packages/tokens. Run: pnpm --filter @aquaecho/brand generate
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import opentype from 'opentype.js';
import sharp from 'sharp';
import { logo, palette } from '../tokens/src/index.ts';

const YELLOW = palette.light.signal;
const root = fileURLToPath(new URL('../../', import.meta.url));
const require = createRequire(import.meta.url);
const font = async (name) => {
  const b = await readFile(require.resolve(`@expo-google-fonts/atkinson-hyperlegible-next/${name}.ttf`));
  return opentype.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
};
const black = await font('800ExtraBold/AtkinsonHyperlegibleNext_800ExtraBold');

const save = async (path, data) => {
  await mkdir(dirname(root + path), { recursive: true });
  await writeFile(root + path, data);
};
const svg = (w, h, body, attrs = '') =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"${attrs}>${body}</svg>\n`;
const rect = (w, h, fill, r = 0) => `<rect width="${w}" height="${h}" rx="${r}" fill="${fill}"/>`;

const [vx, vy, vw, vh] = logo.viewBox.split(' ').map(Number);
/** The mark with its top left at x, y. */
const mark = (x, y, height, color) => {
  const k = height / vh;
  const strokes = logo.strokes.map((s) => `<path d="${s.d}" stroke-width="${s.width}"/>`).join('');
  return `<g fill="none" stroke="${color}" transform="translate(${x} ${y}) scale(${k}) translate(${-vx} ${-vy})">${strokes}</g>`;
};
const centred = (size, share, color) => mark((size - (size * share * vw) / vh) / 2, (size * (1 - share)) / 2, size * share, color);
/** Text as outlines, so it looks the same where the font is not installed. */
const words = (text, x, y, size, color) => {
  // The library's own toPathData rounds some coordinates to NaN, which cuts words short.
  const d = black.getPath(text, x, y, size, { kerning: true, letterSpacing: -0.025 }).commands
    .map((c) => c.type + [c.x1, c.y1, c.x2, c.y2, c.x, c.y].filter((v) => v !== undefined).map((v) => +v.toFixed(2)).join(' ')).join('');
  if (d.includes('NaN')) throw new Error(`Could not outline "${text}"`);
  return `<path fill="${color}" d="${d}"/>`;
};

const png = (s, size) => sharp(Buffer.from(s), { density: 72 }).resize(size).png({ compressionLevel: 9 });
const opaque = (s, size) => png(s, size).flatten({ background: YELLOW }).toBuffer(); // App stores refuse transparency.
const tile = (share, bg = YELLOW, fg = '#000') => svg(1024, 1024, (bg ? rect(1024, 1024, bg) : '') + centred(1024, share, fg));

// README and general use
const lockup = (text) => svg(620, 140, rect(140, 140, YELLOW, 30) + mark(27.5, 26, 88 * 0.985, '#000') + words('AquaEcho', 168, 101, 94, text), ' role="img" aria-label="AquaEcho"');
await save('packages/brand/logo/logo-light.svg', lockup('#000'));
await save('packages/brand/logo/logo-dark.svg', lockup('#fff'));
await save('packages/brand/logo/mark.svg', svg(vw, vh, mark(0, 0, vh, '#000'), ' role="img" aria-label="AquaEcho"'));

// Favicon: the same mark redrawn on a 16 pixel grid, so edges stay sharp in a browser tab.
const favicon = svg(16, 16, `${rect(16, 16, YELLOW, 3)}<g fill="none" stroke="#000"><path stroke-width="2" d="M6 14V8a2 2 0 0 1 4 0V14M6 10H10"/><path d="M2.5 14V7.5a5.5 5.5 0 0 1 11 0V14"/></g>`);
await save('apps/web/src/app/icon.svg', favicon);
const icoSizes = [16, 32, 48];
const icoImages = await Promise.all(icoSizes.map((s) => sharp(Buffer.from(favicon), { density: 72 * (s / 16) }).resize(s).png().toBuffer()));
const header = Buffer.alloc(6 + 16 * icoSizes.length);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(icoSizes.length, 4);
let offset = header.length;
icoSizes.forEach((s, i) => {
  const at = 6 + 16 * i;
  header.writeUInt8(s, at); header.writeUInt8(s, at + 1);
  header.writeUInt16LE(1, at + 4); header.writeUInt16LE(32, at + 6);
  header.writeUInt32LE(icoImages[i].length, at + 8); header.writeUInt32LE(offset, at + 12);
  offset += icoImages[i].length;
});
await save('apps/web/src/app/favicon.ico', Buffer.concat([header, ...icoImages]));

// Web
await save('apps/web/src/app/apple-icon.png', await opaque(tile(0.62), 180));
for (const size of [192, 512]) await save(`apps/web/public/icon-${size}.png`, await opaque(tile(0.62), size));
await save('apps/web/public/icon-maskable-512.png', await opaque(tile(0.5), 512));
const card = svg(1200, 630, `${rect(1200, 630, YELLOW)}${mark(72, 68, 92, '#000')}${words('AquaEcho', 184, 142, 76, '#000')}
${['Follow the', 'line you', 'can’t see'].map((t, i) => words(t, 68, 316 + i * 118, 128, '#000')).join('')}
<path fill="none" stroke="#000" stroke-width="40" d="M960 0V110C960 200 1050 205 1050 290S960 385 960 460V560M860 560H1060"/>`);
await save('apps/web/src/app/opengraph-image.png', await png(card, 1200).toBuffer());

// Phones and watches
await save('apps/mobile/assets/icon.png', await opaque(tile(0.6), 1024));
await save('apps/mobile/assets/icon-dark.png', await png(tile(0.6, null, YELLOW), 1024).toBuffer());
await save('apps/mobile/assets/icon-tinted.png', await png(tile(0.6, '#000', '#fff'), 1024).flatten({ background: '#000' }).toBuffer());
// Android crops to a circle and may shift the layer, so the mark stays well inside the safe area.
await save('apps/mobile/assets/icon-android.png', await png(tile(0.42, null), 1024).toBuffer());
await save('apps/mobile/assets/favicon.png', await sharp(Buffer.from(favicon), { density: 216 }).resize(48).png().toBuffer());
for (const [suffix, k] of [['', 1], ['@2x', 2], ['@3x', 3]]) {
  await save(`apps/mobile/assets/mark${suffix}.png`, await png(svg(vw, vh, mark(0, 0, vh, '#000')), 48 * k).toBuffer());
}
// Android draws notification icons as a white shape, whatever colours the file has.
await save('apps/mobile/assets/notification.png', await png(tile(0.8, null, '#fff'), 96).toBuffer());
await save('native/wear/src/main/res/mipmap-xxxhdpi/ic_launcher.png', await png(svg(1024, 1024, `<circle cx="512" cy="512" r="512" fill="${YELLOW}"/>${centred(1024, 0.52, '#000')}`), 192).toBuffer());
const px = 24 / vh * 0.84;
await save('native/wear/src/main/res/drawable/ic_mark.xml', `<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="24dp" android:height="24dp" android:viewportWidth="24" android:viewportHeight="24">
  <group android:scaleX="${px.toFixed(5)}" android:scaleY="${px.toFixed(5)}" android:translateX="${(12 - (vx + vw / 2) * px).toFixed(3)}" android:translateY="${(12 - (vy + vh / 2) * px).toFixed(3)}">
${logo.strokes.map((s) => `    <path android:pathData="${s.d}" android:strokeWidth="${s.width}" android:strokeColor="#FFFFFFFF" />`).join('\n')}
  </group>
</vector>
`);
await save('apps/mobile/assets/splash.png', await png(svg(vw, vh, mark(0, 0, vh, '#000')), 600).toBuffer());
