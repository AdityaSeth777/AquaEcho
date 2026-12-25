import { expect, test, type Page } from '@playwright/test';
import { checkAccessible } from './helpers';

/** Waits for the 3D scene and sets it moving. Without a graphics card, as on CI, it starts still. */
async function play(page: Page) {
  await expect(page.locator('canvas[data-ready]')).toBeAttached({ timeout: 20_000 });
  const button = page.getByRole('button', { name: /^(Play|Pause) motion$/ });
  if (await button.getAttribute('aria-label') === 'Play motion') await button.click();
  await expect(page.getByRole('button', { name: 'Pause motion' })).toBeVisible();
}

for (const colorScheme of ['light', 'dark'] as const) {
  for (const [size, viewport] of [['phone', { width: 360, height: 740 }], ['desktop', { width: 1280, height: 800 }]] as const) {
    test(`public pages, ${colorScheme}, ${size}`, async ({ browser, baseURL }) => {
      const page = await (await browser.newContext({ colorScheme, viewport, reducedMotion: 'reduce', baseURL })).newPage();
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
    const res = await request.get(new URL(path!, page.url()).pathname); // Share images use the live site's full address.
    expect(res.status(), path!).toBe(200);
    expect((await res.body()).length, path!).toBeGreaterThan(50);
  }
  expect(await head('meta[property="og:image:alt"]', 'content')).toContain('AquaEcho');
  await page.goto('/privacy/');
  expect(await head('link[rel=canonical]', 'href')).toMatch(/\/privacy\/$/);
});

test('the 3D scene moves, can be paused, and stays still for people who ask for less motion', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('/');
  await play(page);
  await page.getByRole('button', { name: 'Pause motion' }).click();
  await expect(page.getByRole('button', { name: 'Play motion' })).toBeVisible();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload();
  await expect(page.getByRole('button', { name: 'Play motion' })).toBeVisible({ timeout: 20_000 });
  for (const name of ['Then you’re back on it', 'Learn three cues', 'Every length, there and back', 'Swim with us before launch']) {
    await page.getByRole('heading', { name }).scrollIntoViewIfNeeded();
  }
  await page.getByRole('button', { name: 'Veering left' }).click();
  expect(errors).toEqual([]);
});

test('without a graphics card the scene waits to be played', async ({ page }) => {
  await page.addInitScript(() => {
    const real = WebGL2RenderingContext.prototype.getParameter;
    WebGL2RenderingContext.prototype.getParameter = function (name) { return name === 0x9246 ? 'Google SwiftShader' : real.call(this, name); };
  });
  await page.goto('/');
  await expect(page.locator('canvas[data-ready]')).toBeAttached({ timeout: 20_000 });
  await expect(page.getByRole('button', { name: 'Play motion' })).toBeVisible();
  await page.mouse.move(200, 200);
  await expect(page.locator('html[data-cursor]')).toHaveCount(0);
});

test('without WebGL the page still works', async ({ page }) => {
  await page.addInitScript(() => { HTMLCanvasElement.prototype.getContext = () => null; });
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.getByRole('button', { name: 'Veering left' }).click();
  await expect(page.getByText('One long pulse. Steer right.')).toBeVisible();
  await expect(page.locator('canvas[data-ready]')).toHaveCount(0);
});

test('the preloader plays once a visit and never blocks the page', async ({ page }) => {
  await page.goto('/');
  await page.locator('.loader').waitFor({ state: 'hidden', timeout: 15_000 });
  await page.reload();
  await expect(page.locator('.loader')).toBeHidden({ timeout: 300 });
  await page.route('**/*.js', (r) => r.abort());
  await page.evaluate(() => sessionStorage.clear());
  await page.reload();
  await page.locator('.loader').waitFor({ state: 'hidden', timeout: 15_000 }); // Even if no script ever loads.
});

test('the custom pointer frames what it is over, and pausing brings the normal one back', async ({ page }) => {
  await page.goto('/');
  await play(page);
  const link = page.getByRole('link', { name: 'Create an account' });
  await link.hover();
  await expect(page.locator('html[data-cursor]')).toBeAttached();
  const box = (await link.boundingBox())!;
  await expect.poll(async () => Math.round((await page.locator('.cursor-ring').boundingBox())!.width)).toBe(Math.round(box.width + 16));
  await page.getByRole('button', { name: 'Pause motion' }).click();
  await expect(page.locator('html[data-cursor]')).toHaveCount(0);
});
