import { expect, test } from '@playwright/test';
import { addSwim, checkAccessible, signUp } from './helpers';

test('a coach sees a swimmer only while linked', async ({ browser }) => {
  const swimmer = await (await browser.newContext()).newPage();
  const coach = await (await browser.newContext()).newPage();
  await Promise.all([signUp(swimmer, 'Asha'), signUp(coach, 'Ben')]);
  await addSwim(swimmer, 20);

  await swimmer.getByRole('link', { name: 'Coaching' }).click();
  await swimmer.getByRole('button', { name: 'Create coach code' }).click();
  const code = (await swimmer.locator('.code [aria-hidden]').textContent())!;
  await checkAccessible(swimmer);

  await coach.getByRole('link', { name: 'Coaching' }).click();
  await coach.getByLabel('Coach code').fill(code.toLowerCase());
  await coach.getByRole('button', { name: 'Add swimmer' }).click();
  await coach.getByRole('link', { name: 'Asha' }).click();
  await expect(coach.locator('.totals')).toContainText('500 m');
  await checkAccessible(coach);
  await coach.getByRole('list').getByRole('link', { name: /500 metres/ }).click();
  await expect(coach).toHaveURL(/\/app\/swim\//);
  await expect(coach.locator('.totals')).toContainText('500 m');
  await expect(coach.getByRole('button', { name: 'Delete swim' })).toHaveCount(0);
  const swimUrl = coach.url();

  await swimmer.getByRole('button', { name: 'Remove Ben' }).click();
  await swimmer.getByRole('dialog').getByRole('button', { name: 'Remove coach' }).click();
  await expect(swimmer.getByText('No coaches yet.')).toBeVisible();
  await coach.goto(swimUrl);
  await expect(coach.getByText('This could not be loaded.')).toBeVisible();
});
