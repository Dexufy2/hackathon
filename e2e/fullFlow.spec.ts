import { expect, test, type Page } from '@playwright/test';
import { EXAMPLE_ID, mockApi, type MockApi } from './mockApi.js';
import { expectNoPageScroll } from './pageChecks.js';

// Full-flow checks on the SKAS 2026 example at 1440 × 900 and 1280 × 800 (see playwright.config.ts). All project reads
// and the example creation are answered by mockApi.ts from the committed fixture, with zero writes to the real server
// and zero AI calls.

/** Opens Home, clicks the SKAS 2026 example button, and waits until its initial redirect settles. */
async function openExample(page: Page): Promise<MockApi> {
  const server = await mockApi(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Open the SKAS 2026 example' }).click();
  await expect(page).toHaveURL(new RegExp(`/projects/${EXAMPLE_ID}/issues/CZ-001$`));
  return server;
}

/** Moves to one step via the left rail, checks its h1 and screen h2 are visible, and asserts no page scroll. */
async function visitStep(page: Page, stepName: string, screenHeading: string | RegExp): Promise<void> {
  await page.locator('aside[data-surface="rail"]').getByRole('link', { name: new RegExp(`^${stepName}\\b`) }).click();
  await expect(page.getByRole('heading', { level: 1, name: stepName })).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: screenHeading })).toBeVisible();
  await expectNoPageScroll(page);
}

test('opens the SKAS 2026 example, visits all 7 steps, checks CZ-001 and V2/V3 retests', async ({ page }) => {
  const server = await openExample(page);

  await visitStep(page, 'Prepare', 'What I understood');
  await visitStep(page, 'Population', 'Places');
  await visitStep(page, 'Test', 'Test finished');

  await visitStep(page, 'Issues', 'Who this affects');
  await expect(page).toHaveURL(new RegExp(`/projects/${EXAMPLE_ID}/issues/CZ-001$`));
  const firstClauseId = server.example?.issues.find((issue) => issue.id === 'CZ-001')?.clauseId ?? '';
  expect(firstClauseId).not.toBe('');
  const citizenCard = page.getByRole('region', { name: /citizen card/i }).getByRole('article');
  await expect(citizenCard).toBeVisible();
  await expect(citizenCard.getByText(new RegExp(`clause ${firstClauseId}`, 'i')).first()).toBeVisible();
  await expectNoPageScroll(page);

  await visitStep(page, 'Refine', `Change to clause ${firstClauseId}`);

  // Version 2 retest: switching to counter-only removed app-only households, so the side-effect banner appears.
  server.exampleUpTo = 2;
  await page.goto(`/projects/${EXAMPLE_ID}/retest`);
  await expect(page.getByRole('heading', { level: 1, name: 'Retest' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'Retest of version 2' })).toBeVisible();
  await expect(page.getByRole('alert')).toContainText(/This change removes \d+ households? that could claim before\./);
  await expectNoPageScroll(page);

  // Version 3 retest: allowing app or counter restores app-only households, so no side-effect banner is shown.
  server.exampleUpTo = undefined;
  await page.goto(`/projects/${EXAMPLE_ID}/retest`);
  await expect(page.getByRole('heading', { level: 1, name: 'Retest' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'Retest of version 3' })).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.getByText(/This change removes/)).toHaveCount(0);
  await expectNoPageScroll(page);

  await visitStep(page, 'Report', 'Contents');
  await expect(page.getByRole('heading', { level: 2, name: 'Impact report for SKAS 2026 example' })).toBeVisible();
  await expectNoPageScroll(page);

  expect(server.refused, 'writes that would have reached the real API').toEqual([]);
});

test('Report hides chrome and shows only the A4 sheet in print media', async ({ page }) => {
  const server = await openExample(page);
  await visitStep(page, 'Report', 'Contents');
  await expect(page.locator('[data-report-sheet]')).toBeVisible();

  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('[data-report-sheet]')).toBeVisible();
  await expect(page.locator('aside[data-surface="rail"]')).not.toBeVisible();
  await expect(page.locator('header')).not.toBeVisible();
  await expect(page.locator('.report-contents')).not.toBeVisible();
  await expect(page.locator('[data-slot="pane-actions"]')).not.toBeVisible();
  await expect(page.locator('.report-paper [data-slot="pane-header"]')).not.toBeVisible();

  await page.emulateMedia({ media: 'screen' });
  await expect(page.locator('aside[data-surface="rail"]')).toBeVisible();
  expect(server.refused, 'writes that would have reached the real API').toEqual([]);
});
