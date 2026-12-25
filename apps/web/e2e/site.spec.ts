import { expect, test } from '@playwright/test';
import { checkAccessible } from './helpers';

for (const colorScheme of ['light', 'dark'] as const) {
  for (const [size, viewport] of [['phone', { width: 360, height: 740 }], ['desktop', { width: 1280, height: 800 }]] as const) {
    test(`public pages, ${colorScheme}, ${size}`, async ({ browser }) => {
      const page = await (await browser.newContext({ colorScheme, viewport, reducedMotion: 'reduce', baseURL: 'http://localhost:3000' })).newPage();
      for (const path of ['/', '/privacy/', '/terms/', '/sign-in/']) {
        await page.goto(path);
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
        await checkAccessible(page);
        if (process.env.SHOTS && (path === '/' || path === '/sign-in/')) {
          await page.screenshot({ path: `${process.env.SHOTS}/${path === '/' ? 'home' : 'signin'}-${colorScheme}-${size}.png`, fullPage: true });
        }
      }
    });
  }
}

test('cues are described in words when played', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Veering right' }).click();
  await expect(page.getByText('Two short pulses. Steer left.')).toBeVisible();
});

test('signed-out visitors are sent to sign in', async ({ page }) => {
  await page.goto('/app/goals/');
  await expect(page).toHaveURL(/sign-in/);
});

test('the home page leads straight to account creation', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Create an account' }).click();
  await expect(page.getByRole('heading', { name: 'Create an account' })).toBeVisible();
});

test('icons, share image and manifest are all served', async ({ page, request }) => {
  await page.goto('/');
  const head = (selector: string, attr: string) => page.locator(`head ${selector}`).first().getAttribute(attr);
  const paths = [
    await head('link[rel=icon][type="image/svg+xml"]', 'href'),
    await head('link[rel=icon][href*=favicon]', 'href'),
    await head('link[rel=apple-touch-icon]', 'href'),
    await head('meta[property="og:image"]', 'content'),
    await head('meta[name="twitter:image"]', 'content'),
  ];
  const manifest = await (await request.get((await head('link[rel=manifest]', 'href'))!)).json() as { icons: { src: string }[] };
  for (const path of [...paths, ...manifest.icons.map((i) => i.src), '/robots.txt', '/sitemap.xml']) {
    expect(path).toBeTruthy();
    const res = await request.get(path!);
    expect(res.status(), path!).toBe(200);
    expect((await res.body()).length, path!).toBeGreaterThan(50);
  }
  expect(await head('meta[property="og:image:alt"]', 'content')).toContain('AquaEcho');
  await page.goto('/privacy/');
  expect(await head('link[rel=canonical]', 'href')).toMatch(/\/privacy\/$/);
});
