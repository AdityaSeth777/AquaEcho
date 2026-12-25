import { expect, test } from '@playwright/test';
import { addSwim, checkAccessible, signUp, uploadRecorded } from './helpers';

test('add a swim, see it counted, then delete it', async ({ page }) => {
  await signUp(page, 'Asha');
  await checkAccessible(page);
  await addSwim(page, 40);
  await expect(page.getByText('1,000 m').first()).toBeVisible();
  await expect(page.getByText(/added this swim by hand/)).toBeVisible();
  await checkAccessible(page);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/swim.png`, fullPage: true });

  await page.getByRole('link', { name: 'Goals' }).click();
  await page.getByLabel('Target in metres').fill('2000');
  await page.getByRole('button', { name: 'Set goal' }).click();
  await expect(page.getByRole('progressbar', { name: '2,000 m this week' })).toHaveAttribute('value', '50');
  await checkAccessible(page);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/goals.png`, fullPage: true });

  await page.getByRole('link', { name: 'Swims' }).click();
  await expect(page.locator('.totals')).toContainText('1,000 m');
  await checkAccessible(page);
  await page.getByRole('list').getByRole('link', { name: /1000 metres/ }).click();
  await page.getByRole('button', { name: 'Delete swim' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete swim' }).click();
  await expect(page.getByText('No swims yet.')).toBeVisible();
  await expect(page.locator('.totals')).toContainText('0 m');
});

test('under 18s are told accounts are not open to them', async ({ page }) => {
  await page.goto('/sign-in/');
  await page.getByRole('button', { name: 'Create an account' }).click();
  await page.getByLabel('Email').fill(`kid-${crypto.randomUUID()}@example.com`);
  await page.getByLabel('Password').fill('correct horse');
  await page.getByRole('button', { name: 'Create account' }).click();
  await page.getByLabel('Name').fill('Kid');
  await page.getByLabel('13 to 17').check();
  await page.getByLabel(/I understand/).check();
  await page.getByLabel(/I agree/).check();
  await checkAccessible(page);
  await page.getByRole('button', { name: 'Save profile' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'not open to under 18s' })).toBeVisible();
});

test('a recorded swim appears live, with its line and each length', async ({ page }) => {
  const email = await signUp(page, 'Asha');
  const veer = (direction: string, degrees: number, atS: number) => ({ direction, degrees, atS });
  const veers = [[], [veer('left', 24, 12)], [], [veer('right', 18, 9)], [], [], [veer('left', 33, 15)], []];
  await uploadRecorded(email, {
    startedAt: new Date(Date.now() - 600_000).toISOString(), localDate: new Date().toLocaleDateString('en-CA'), localHour: 9,
    durationS: 260, pool: { length: 25, units: 'metres' }, stroke: 'freestyle', source: 'apple-watch', appVersion: '1', algorithmVersion: '1',
    lengths: veers.map((v, i) => ({ durationS: 28 + i, restAfterS: 0, strokes: i === 3 ? null : 18 + i, veers: v })),
  });
  await page.getByRole('list').getByRole('link', { name: /200 metres/ }).click();
  await expect(page.getByText('You veered 3 times: 2 left, 1 right.')).toBeVisible();
  await expect(page.getByRole('row', { name: /^4 / })).toContainText('Not measured');
  await expect(page.getByText(/slower than your first 2/)).toBeVisible();
  await checkAccessible(page);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/recorded.png`, fullPage: true });
});
