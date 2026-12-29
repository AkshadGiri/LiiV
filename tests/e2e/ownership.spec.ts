import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { PASSWORD, signup } from './helpers';

test('build a dashboard and open a day from the calendar', async ({ page }) => {
  await page.goto('/login');
  await page.getByRole('button', { name: 'Explore a demo' }).click();
  await expect(page.getByText('Demo workspace.')).toBeVisible();
  await page.getByRole('navigation').getByRole('link', { name: 'Dashboards' }).click();
  await page.getByRole('button', { name: 'New dashboard' }).click();
  await page.getByLabel('Name').fill('Mornings');
  await page.getByRole('button', { name: 'Create dashboard' }).click();

  await page.getByLabel('Category').selectOption('SLEEP');
  await page.getByRole('button', { name: 'Add widget' }).click();
  await page.getByLabel('Widget', { exact: true }).selectOption('calendar');
  await page.getByLabel('Category').selectOption('all');
  await page.getByRole('button', { name: 'Add widget' }).click();
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Mornings' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'All records, last 52 weeks' })).toBeVisible();

  const day = page.getByRole('button', { name: /: \d+ records$/ }).last();
  const count = /: (\d+) records$/.exec((await day.getAttribute('aria-label'))!)![1];
  await day.click();
  await expect(page.getByRole('heading', { level: 1, name: 'Activity' })).toBeVisible();
  await expect(page.getByText(`${count} records, page 1 of`)).toBeVisible();
});

test('export the data, limit programs and delete the account', async ({ page }) => {
  const email = await signup(page);
  await page.getByRole('navigation').getByRole('link', { name: 'Settings' }).click();
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download JSON' }).click();
  const file = await downloading;
  expect(file.suggestedFilename()).toMatch(/^liiv-export-.*\.json$/);
  const data = JSON.parse(await readFile(await file.path(), 'utf8')) as {
    account: { email: string };
  };
  expect(data.account.email).toBe(email);

  const sleep = page.getByLabel('Sleep may be used by programs');
  await sleep.click();
  await expect(sleep).toBeEnabled();
  await page.reload();
  await expect(sleep).not.toBeChecked();

  await page.getByRole('button', { name: 'Delete account' }).click();
  await page.getByLabel('Type your email address to confirm').fill(email);
  await page.getByLabel('Your password').fill('not my password');
  await page.getByRole('button', { name: 'Delete account for good' }).click();
  await expect(page.getByText('Your password is incorrect.')).toBeVisible();
  await page.getByLabel('Your password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Delete account for good' }).click();
  await expect(page).toHaveURL(/\/login/);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Log in', exact: true }).click();
  await expect(page.getByText(/incorrect/i)).toBeVisible();
});

test('add a webhook', async ({ page }) => {
  await signup(page);
  await page.goto('/developer?tab=webhooks');
  await page.getByRole('button', { name: 'Add webhook' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('A sync fails').check();
  await dialog.getByLabel('Address').fill('https://127.0.0.1/hook');
  await dialog.getByRole('button', { name: 'Add webhook' }).click();
  await expect(page.getByText('The address does not lead to a public server.')).toBeVisible();
  // A name that is reserved and never exists, so nothing leaves this computer.
  await dialog.getByLabel('Address').fill('https://liiv.invalid/hook');
  await dialog.getByRole('button', { name: 'Add webhook' }).click();
  await expect(page.getByTestId('new-secret')).toHaveText(/^whsec_/);
  await page.getByRole('button', { name: 'I saved it' }).click();
  await page.getByRole('button', { name: 'Send a test' }).click();
  await expect(page.getByText(/Could not connect to the address/)).toBeVisible();
});
