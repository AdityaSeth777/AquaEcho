import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 } });

const shot = async (page: Page, name: string) => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/mobile-${name}.png` }); };
const accessible = async (page: Page) => {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html.slice(0, 120)).join(' | ')}`)).toEqual([]);
};

test('sign up, save a swim offline, and see it upload once online', async ({ page, context }) => {
  await page.goto('http://localhost:8081/');
  await page.getByRole('button', { name: 'Create an account' }).click();
  await page.getByLabel('Email').fill(`m-${crypto.randomUUID()}@example.com`);
  await page.getByLabel(/^Password/).fill('correct horse');
  await accessible(page);
  await page.getByRole('button', { name: 'Create account' }).click();
  await page.getByLabel(/^Name/).fill('Asha');
  await page.getByRole('button', { name: 'Save profile' }).click();
  await expect(page.getByRole('alert')).toHaveText('Choose your age.');
  await page.getByRole('radio', { name: '18 or over' }).click();
  for (const box of await page.getByRole('checkbox').all()) await box.click();
  await accessible(page);
  await page.getByRole('button', { name: 'Save profile' }).click();
  await expect(page.getByRole('heading', { name: 'This week' })).toBeVisible();

  // No tab label may be cut short.
  const cut = await page.getByRole('tab').evaluateAll((tabs) =>
    tabs.flatMap((t) => [...t.querySelectorAll('*')]).filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).textOverflow === 'ellipsis').map((e) => e.textContent));
  expect(cut).toEqual([]);
  await expect(page.getByRole('tab')).toHaveCount(5);

  await context.route('**/v1/sessions/**', (r) => r.abort());
  await page.getByRole('button', { name: 'Add a swim' }).click();
  await page.getByRole('radio', { name: 'Yesterday' }).click();
  await page.getByLabel(/^Start time/).fill('07:30');
  await page.getByLabel('Number of lengths').fill('40');
  await page.getByLabel('Minutes').fill('20');
  await shot(page, 'add');
  await page.getByRole('button', { name: 'Save swim' }).click();
  await expect(page.getByRole('heading', { name: 'Waiting to upload' })).toBeVisible();
  await shot(page, 'offline');

  // The swim must survive the app closing before it was sent.
  await context.unroute('**/v1/sessions/**');
  await page.reload();
  await expect(page.getByRole('link', { name: /1000 metres in 20 minutes/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Waiting to upload' })).toHaveCount(0);
  await accessible(page);
  await shot(page, 'week');

  await page.getByRole('link', { name: /1000 metres in 20 minutes/ }).click();
  await expect(page.getByText(/added this swim by hand/)).toBeVisible();
  page.on('dialog', (d) => d.accept());
  await page.getByRole('button', { name: 'Delete swim' }).click();
  await expect(page.getByText(/No swims yet/).first()).toBeVisible();
});
