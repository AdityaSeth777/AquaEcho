import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

export async function signUp(page: Page, name: string) {
  await page.goto('/sign-in/');
  await page.getByRole('button', { name: 'Create an account' }).click();
  const email = `${name.toLowerCase()}-${crypto.randomUUID()}@example.com`;
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill('correct horse');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { name: 'Set up your profile' })).toBeVisible();
  await page.getByLabel('Name').fill(name);
  await page.getByLabel('18 or over').check();
  await page.getByLabel(/I understand AquaEcho is an aid/).check();
  await page.getByLabel(/I agree to the/).check();
  await page.getByRole('button', { name: 'Save profile' }).click();
  await expect(page.getByRole('heading', { name: 'This week' })).toBeVisible();
  return email;
}

/** Uploads a swim the way a watch will: straight to the API with a token. */
export async function uploadRecorded(email: string, swim: unknown) {
  const auth = await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password: 'correct horse', returnSecureToken: true }),
  });
  const { idToken } = (await auth.json()) as { idToken: string };
  const res = await fetch(`http://127.0.0.1:8787/v1/sessions/${crypto.randomUUID()}`, {
    method: 'PUT', headers: { authorization: `Bearer ${idToken}`, 'content-type': 'application/json' }, body: JSON.stringify(swim),
  });
  expect(res.status).toBe(201);
}

export async function addSwim(page: Page, lengths: number) {
  await page.getByRole('link', { name: 'Add a swim' }).click();
  await page.getByLabel('Start time').fill('00:00');
  await page.getByLabel('Number of lengths').fill(String(lengths));
  await page.getByLabel('Minutes').fill('20');
  await page.getByRole('button', { name: 'Save swim' }).click();
  await expect(page.getByRole('button', { name: 'Delete swim' })).toBeVisible();
}

export async function checkAccessible(page: Page) {
  const passes = [
    new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice']),
    new AxeBuilder({ page }).withRules(['color-contrast-enhanced']),
  ];
  for (const pass of passes) {
    const { violations } = await pass.analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(', ')}`)).toEqual([]);
  }
}
