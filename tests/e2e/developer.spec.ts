import { expect, test } from '@playwright/test';
import { signup } from './helpers';

test('create a key, call the API with it, see the request and revoke the key', async ({
  page,
  playwright,
  baseURL,
}) => {
  await signup(page);
  await page.getByRole('navigation').getByRole('link', { name: 'Developer API' }).click();
  await page.getByRole('button', { name: 'Create key' }).click();
  const form = page.getByRole('dialog', { name: 'Create API key' });
  await form.getByLabel('Name').fill('Home dashboard');
  await form.getByLabel('Profile').check();
  await form.getByRole('button', { name: 'Create key' }).click();
  const secret = await page.getByTestId('api-key-secret').innerText();
  expect(secret).toMatch(/^liiv_/);

  await page.getByRole('button', { name: 'Try it in the explorer' }).click();
  await page.getByRole('button', { name: 'Send request' }).click();
  await expect(page.getByText('Status 200')).toBeVisible();
  await expect(page.getByLabel('Response body')).toContainText('Ada Lovelace');
  // The key may read the profile only.
  await page.getByLabel('Endpoint').selectOption('/sleep/summary');
  await page.getByRole('button', { name: 'Send request' }).click();
  await expect(page.getByText('Status 403')).toBeVisible();

  await page.getByRole('tab', { name: 'Usage' }).click();
  const recent = page.getByRole('region', { name: 'Recent requests' });
  await expect(recent.getByText('/api/v1/sleep/summary')).toBeVisible();

  // Outside the browser there is no session, only the key.
  const program = await playwright.request.newContext({
    baseURL,
    extraHTTPHeaders: { authorization: `Bearer ${secret}` },
  });
  expect((await program.get('/api/v1/profile')).status()).toBe(200);
  await page.getByRole('tab', { name: 'API keys' }).click();
  await page.getByRole('button', { name: 'Revoke Home dashboard' }).click();
  await page.getByRole('button', { name: 'Revoke key' }).click();
  await expect(page.getByText('No API keys yet')).toBeVisible();
  expect((await program.get('/api/v1/profile')).status()).toBe(401);
  await program.dispose();
});
