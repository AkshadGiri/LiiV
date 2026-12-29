import { expect, test } from '@playwright/test';

test('read findings, ask a question and write a weekly report in a demo', async ({ page }) => {
  await page.goto('/login');
  await page.getByRole('button', { name: 'Explore a demo' }).click();
  await expect(page.getByText('Demo workspace.')).toBeVisible();
  await page.getByRole('navigation').getByRole('link', { name: 'Insights' }).click();
  await expect(page.getByText(/^Records on \d+ of 30 days$/)).toBeVisible();
  await expect(page.getByText(/Based on .* records from Simulated demo data/)).toBeVisible();

  await page.getByRole('tab', { name: 'Ask' }).click();
  await page.getByLabel('Ask about your records').fill('How much did I sleep last week?');
  await page.getByRole('button', { name: 'Ask', exact: true }).click();
  await expect(page.getByText(/Average sleep: \d+h/)).toBeVisible();
  await page.reload();
  await expect(page.getByText(/Average sleep: \d+h/)).toBeVisible();

  await page.getByRole('tab', { name: 'Weekly report' }).click();
  await page.getByRole('button', { name: 'Write last week’s report' }).click();
  await expect(page.getByText(/You added \d+ records on \d of 7 days/)).toBeVisible();
});
