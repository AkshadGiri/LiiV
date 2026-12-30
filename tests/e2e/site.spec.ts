import { expect, test } from '@playwright/test';
import { signup } from './helpers';

test('the landing page leads to sign-up, the legal pages and the demo', async ({ page }) => {
  const problems: string[] = [];
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
  page.on('pageerror', (error) => problems.push(error.message));
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/one intelligent api/i);

  await page.getByRole('button', { name: /^Don Quixote/ }).click();
  await expect(page.getByLabel('Record as JSON')).toContainText('READING_SESSION');

  const footer = page.getByRole('navigation', { name: 'Footer' });
  await footer.getByRole('link', { name: 'Terms and conditions' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Terms and conditions' })).toBeVisible();
  await footer.getByRole('link', { name: 'Privacy policy' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Privacy policy' })).toBeVisible();

  await page.goto('/');
  await page.getByRole('main').getByRole('link', { name: 'Get started' }).first().click();
  await expect(page.getByRole('button', { name: 'Create account' })).toBeVisible();
  await page.goBack();
  await page.getByRole('button', { name: 'Explore dashboard' }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'Overview' })).toBeVisible();

  // The way out of a demo.
  await page.getByRole('button', { name: 'Create an account' }).click();
  await expect(page.getByRole('button', { name: 'Create account' })).toBeVisible();
  // Also catches anything that the content security policy blocks.
  expect(problems).toEqual([]);
});

test('signed-in visitors get a way back instead of a demo', async ({ page }) => {
  await signup(page);
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Explore dashboard' })).toHaveCount(0);
  await page.getByRole('link', { name: 'Open LiiV' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Overview' })).toBeVisible();
});

test('pages send a policy that keeps injected scripts from running', async ({ page }) => {
  const response = await page.goto('/login');
  expect(response?.headers()['content-security-policy']).toContain("'strict-dynamic'");
  const ran = await page.evaluate(() => {
    const holder = document.createElement('div');
    holder.innerHTML = '<img src="data:," onerror="window.injected = true">';
    document.body.append(holder);
    return new Promise((done) => setTimeout(() => done('injected' in window), 500));
  });
  expect(ran).toBe(false);
});
