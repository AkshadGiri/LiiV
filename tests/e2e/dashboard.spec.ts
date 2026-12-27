import { expect, test } from '@playwright/test';

test('explore the demo, filter, add an entry and delete it', async ({ page }) => {
  await page.goto('/login');
  await page.getByRole('button', { name: 'Explore a demo' }).click();
  await expect(page.getByText('Demo workspace.')).toBeVisible();
  await expect(page.getByRole('figure', { name: 'Records per day by category' })).toBeVisible();

  await page.getByLabel('Date range').selectOption('7');
  await expect(page).toHaveURL(/range=7/);
  await expect(page.getByText('of 7 days')).toBeVisible();

  for (const name of ['Coding', 'Fitness', 'Sleep', 'Reading', 'Productivity']) {
    await page.getByRole('navigation').getByRole('link', { name }).click();
    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
    await expect(page.getByRole('figure')).toBeVisible();
  }

  await page.getByRole('button', { name: 'Add entry' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Save entry' }).click();
  await expect(dialog.getByRole('alert').first()).toBeVisible();
  await dialog.getByLabel('Type').selectOption('TASK_COMPLETED');
  await dialog.getByLabel('Title').fill('Water the plants');
  await dialog.getByRole('button', { name: 'Save entry' }).click();
  await expect(dialog).toBeHidden();

  await page.getByRole('searchbox', { name: 'Search activities' }).fill('water the');
  await page.keyboard.press('Enter');
  await expect(page.getByText('1 record, page 1 of 1')).toBeVisible();
  await page.getByRole('button', { name: 'Delete Water the plants' }).click();
  await page.getByRole('button', { name: 'Confirm delete' }).click();
  await expect(page.getByText('No matching records.')).toBeVisible();
});
