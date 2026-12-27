import { randomUUID } from 'node:crypto';
import { expect, type Page, test } from '@playwright/test';

const MAILPIT = process.env.E2E_MAILPIT_URL ?? 'http://localhost:8035';
const PASSWORD = 'correct horse battery';

/** Reads the newest link sent to an address from the development mail catcher. */
async function mailedLink(email: string, path: string): Promise<string> {
  let link: string | undefined;
  await expect(async () => {
    const query = encodeURIComponent(`to:${email} "${path}"`);
    const search = await fetch(`${MAILPIT}/api/v1/search?query=${query}`);
    const { messages } = (await search.json()) as { messages: { ID: string }[] };
    expect(messages.length).toBeGreaterThan(0);
    const message = await fetch(`${MAILPIT}/api/v1/message/${messages[0]?.ID}`);
    const { Text } = (await message.json()) as { Text: string };
    link = new RegExp(`https?://\\S+/${path}#\\S+`).exec(Text)?.[0];
    expect(link).toBeDefined();
  }).toPass({ timeout: 10_000 });
  return new URL(link ?? '').pathname + new URL(link ?? '').hash;
}

async function signup(page: Page): Promise<string> {
  const email = `e2e-${randomUUID()}@example.test`;
  await page.goto('/signup');
  await page.getByLabel('Name').fill('Ada Lovelace');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Overview' })).toBeVisible();
  return email;
}

test('sign up, confirm the email, log out and log back in', async ({ page }) => {
  const email = await signup(page);
  const resend = page.getByRole('button', { name: 'Resend link' });
  await expect(resend).toBeVisible();
  await page.goto(await mailedLink(email, 'verify-email'));
  await page.getByRole('button', { name: 'Confirm email' }).click();
  await page.getByRole('link', { name: 'Continue to LiiV' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Overview' })).toBeVisible();
  await expect(resend).toBeHidden();

  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.getByRole('menuitem', { name: 'Log out' }).click();
  await expect(page.getByRole('heading', { name: 'Log in to LiiV' })).toBeVisible();
  await page.goto('/overview');
  await expect(page).toHaveURL(/\/login$/);

  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page).toHaveURL(/\/overview$/);
});

test('reset a forgotten password', async ({ page, browser }) => {
  const email = await signup(page);
  const context = await browser.newContext();
  const other = await context.newPage();
  await other.goto('/forgot-password');
  await other.getByLabel('Email').fill(email);
  await other.getByRole('button', { name: 'Send reset link' }).click();
  await expect(other.getByText(/reset link is on its way/)).toBeVisible();
  await other.goto(await mailedLink(email, 'reset-password'));
  await other.getByLabel('New password').fill('a brand new password');
  await other.getByRole('button', { name: 'Save password' }).click();
  await expect(other.getByText(/Password saved/)).toBeVisible();
  await context.close();

  await page.goto('/overview');
  await expect(page).toHaveURL(/\/login$/);
});

test('settings persist after a reload', async ({ page }) => {
  await signup(page);
  await page.goto('/settings');
  await page.getByLabel('Name').fill('Grace');
  await page.getByLabel('Timezone').selectOption('Asia/Tokyo');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Profile saved')).toBeVisible();
  await expect(page.getByText('This device')).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Name')).toHaveValue('Grace');
  await expect(page.getByLabel('Timezone')).toHaveValue('Asia/Tokyo');
});
