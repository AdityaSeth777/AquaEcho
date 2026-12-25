import { expect, test } from '@playwright/test';
import { addSwim, checkAccessible, signUp } from './helpers';

const API = 'http://127.0.0.1:8787';
const post = (path: string, body: unknown) => fetch(API + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

test('a guardian adds a child, manages their swims, then removes them', async ({ page }) => {
  await signUp(page, 'Asha');
  await page.getByRole('link', { name: 'Settings' }).click();
  await page.getByRole('link', { name: 'Add a child' }).click();
  await page.getByLabel(/Child’s name/).fill('Mina');
  await page.getByLabel('Under 13').check();
  for (const statement of [/legal guardian/, /I agree to AquaEcho/, /responsible adult/]) await page.getByLabel(statement).check();
  await checkAccessible(page);
  await page.getByRole('button', { name: 'Add child' }).click();
  await expect(page.getByLabel('Swimmer')).toHaveValue(/^minor-/);
  await addSwim(page, 10);

  // The child's swim must not count towards the guardian, or the other way round.
  await page.getByRole('link', { name: 'This week' }).click();
  await expect(page.locator('.totals')).toContainText('250 m');
  await checkAccessible(page);
  await page.getByLabel('Swimmer').selectOption({ label: 'Asha (you)' });
  await expect(page.locator('.totals')).toContainText('0 m');
  await page.getByLabel('Swimmer').selectOption({ label: 'Mina' });
  await expect(page.locator('.totals')).toContainText('250 m');

  await page.getByRole('link', { name: 'Coaching' }).click();
  await expect(page.getByRole('heading', { name: 'Mina’s coaches' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Swimmers you coach' })).toHaveCount(0);

  await page.getByRole('link', { name: 'Settings' }).click();
  await expect(page.getByLabel(/Allow AI summaries/)).toHaveCount(0);
  await checkAccessible(page);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/child-settings.png`, fullPage: true });
  await page.getByRole('button', { name: 'Remove Mina' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Remove child' }).click();
  await expect(page.getByLabel('Swimmer')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Children' })).toBeVisible();
});

test('a watch pairs by code and is cut off when unpaired', async ({ page }) => {
  await signUp(page, 'Ben');
  const start = (await (await post('/pair/start', { kind: 'wear-os' })).json()) as { code: string; secret: string };
  await page.getByRole('link', { name: 'Settings' }).click();
  await page.getByLabel(/Watch code/).fill(`${start.code.slice(0, 4)} ${start.code.slice(4).toLowerCase()}`);
  await page.getByRole('button', { name: 'Pair watch' }).click();
  await expect(page.getByText('Wear OS watch approved.')).toBeVisible();
  const { token } = (await (await post('/pair/claim', start)).json()) as { token: string };
  const me = () => fetch(`${API}/v1/me`, { headers: { authorization: `Bearer ${token}` } });
  expect((await me()).status).toBe(200);

  await expect(page.getByRole('heading', { name: /Wear OS watch, paired/ })).toBeVisible();
  await checkAccessible(page);
  await page.getByRole('button', { name: /^Unpair/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Unpair watch' }).click();
  await expect(page.getByText('No watch is paired with Ben yet.')).toBeVisible();
  expect((await me()).status).toBe(401);
});
