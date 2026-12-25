import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { addSwim, checkAccessible, signUp } from './helpers';

test('save settings, download data, delete the account', async ({ page }) => {
  await signUp(page, 'Asha');
  await addSwim(page, 10);
  await page.getByRole('link', { name: 'Settings' }).click();
  await page.getByRole('group', { name: 'Show distances in' }).getByLabel('Yards').check();
  await page.getByRole('button', { name: 'Save settings' }).click();
  await expect(page.getByText('Settings saved.')).toBeVisible();
  await checkAccessible(page);

  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download my data' }).click()]);
  const data = JSON.parse(await readFile(await download.path(), 'utf8'));
  expect(data).toMatchObject({ profile: { displayName: 'Asha', units: 'yards' }, sessions: [{ distanceM: 250 }] });

  await page.getByRole('link', { name: 'Swims' }).click();
  await expect(page.locator('.totals')).toContainText('273 yd');
  await page.getByRole('link', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Delete account' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete account' }).click();
  await expect(page).toHaveURL(/sign-in/);
});
