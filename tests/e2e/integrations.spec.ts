import { expect, test } from '@playwright/test';
import { signup } from './helpers';

test('import a CSV file, see it in the dashboards and undo it', async ({ page }) => {
  await signup(page);
  await page.getByRole('navigation').getByRole('link', { name: 'Integrations' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Integrations' })).toBeVisible();

  const day = new Date(Date.now() - 3 * 86_400_000).toISOString().slice(0, 10);
  const content = `start,type,duration_minutes\n${day} 07:30,run,32\n${day} 18:00,swim,oops\n`;
  await page
    .getByLabel('CSV file')
    .setInputFiles({ name: 'week.csv', mimeType: 'text/csv', buffer: Buffer.from(content) });
  await page.getByRole('button', { name: 'Import' }).click();
  await expect(page.getByText('1 imported, 1 skipped')).toBeVisible();
  await page.getByText('Why rows were skipped').click();
  await expect(page.getByText('Row 3: duration_minutes: "oops" is not a number')).toBeVisible();

  await page.getByRole('navigation').getByRole('link', { name: 'Fitness' }).click();
  await expect(page.getByText('32m').first()).toBeVisible();

  await page.getByRole('navigation').getByRole('link', { name: 'Integrations' }).click();
  await page.getByRole('button', { name: 'Undo week.csv' }).click();
  await page.getByRole('button', { name: 'Delete records' }).click();
  await expect(page.getByText('week.csv')).toBeHidden();
  await page.getByRole('navigation').getByRole('link', { name: 'Overview' }).click();
  await expect(page.getByText('Nothing recorded in this period')).toBeVisible();
});

test('a demo cannot connect accounts or import files', async ({ page }) => {
  await page.goto('/login');
  await page.getByRole('button', { name: 'Explore a demo' }).click();
  await expect(page.getByText('Demo workspace.')).toBeVisible();
  await page.goto('/integrations');
  await expect(page.getByText(/Demo workspaces hold sample records only/)).toBeVisible();
  await expect(page.getByLabel('CSV file')).toBeHidden();
  expect((await page.request.get('/api/integrations/github/connect')).ok()).toBe(false);
});
