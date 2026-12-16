import { expect, test, type Page } from '@playwright/test';
import { trimExample } from './exampleApi.js';
import { EXAMPLE_ID, mockApi, type MockApi } from './mockApi.js';
import { expectNoHorizontalOverflow } from './pageChecks.js';

// The two-click remediation round on the SKAS 2026 example, as it stood after its first test: Step 4's "Fix all open
// issues" (click 1; its two open issues are both critical) drafts coordinated amendments and opens Step 5's review;
// "Approve Version 2 & retest" (click 2) saves and verifies the new version, then Step 6 opens by itself with the
// before-and-after scorecard, which ends the fix round and leads to the report. The API is mocked (mockApi.ts): the
// draft is fixed, and the approval is replayed with @civic/core on the real fixture and data pack. No AI call, no
// write to the real server.

/** Seeds the example, cut back to version 1 before any fix (a retested fix ends the round), and opens its first issue. */
async function openExample(page: Page): Promise<MockApi> {
  const server = await mockApi(page);
  await page.goto('/');
  await page.evaluate(() => fetch('/api/projects/example', { method: 'POST' }));
  server.example = trimExample(server.example!, 1);
  await page.goto(`/projects/${EXAMPLE_ID}`);
  await expect(page).toHaveURL(new RegExp(`/projects/${EXAMPLE_ID}/issues/CZ-001$`));
  return server;
}

/** Runs clicks 1 and 2 and lands on Step 6, checking each screen on the way, including for horizontal overflow. */
async function runLoop(page: Page, server: MockApi): Promise<void> {
  await expect(page.getByRole('heading', { level: 1, name: 'Policy issues' })).toBeVisible();
  const panel = page.getByRole('region', { name: 'Decide what to fix' });
  // Open, critical, medium and low.
  await expect(panel.locator('dd')).toHaveText(['2', '2', '0', '0']);
  await expectNoHorizontalOverflow(page);

  // Click 1: no issue has to be opened first.
  await panel.getByRole('button', { name: 'Fix all open issues (2)' }).click();
  await expect(page).toHaveURL(new RegExp(`/projects/${EXAMPLE_ID}/refine$`));
  await expect(page.getByRole('heading', { level: 1, name: 'Review proposed amendments' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'Version 1 → Version 2 · Draft' })).toBeVisible();
  // Two issues across two clauses, plus clause 7 kept consistent with clause 3: one amendment per clause.
  await expect(page.getByText('3 proposed clause amendments addressing 2 issues')).toBeVisible();
  await expect(page.getByRole('article')).toHaveCount(3);
  const clause3 = page.getByRole('article').filter({ has: page.getByRole('heading', { level: 3, name: /^Clause 3/ }) });
  await expect(clause3.getByRole('list', { name: 'Addresses CZ-001' })).toBeVisible();
  await expect(clause3.getByText('Original wording')).toBeVisible();
  await expect(clause3.getByText('Proposed wording')).toBeVisible();
  await expect(clause3.getByText('Reason for amendment')).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'Add another way to complete a step' })).toHaveCount(0);
  expect(server.amendRequests, 'one coordinated AI draft for every chosen issue').toBe(1);
  await expectNoHorizontalOverflow(page);

  // Click 2: approve and retest at once.
  await page.getByRole('button', { name: 'Approve Version 2 & retest' }).click();
  await expect(page.getByRole('heading', { level: 2, name: 'Verifying Version 2' })).toBeVisible();
  for (const stage of [
    'Save revised policy version', 'Validate amended policy rules', 'Replay original population & citizen scenarios',
    'Check previously identified issues', 'Detect new barriers & regressions', 'Calculate before-and-after impact',
  ]) await expect(page.getByText(stage, { exact: true })).toBeVisible();
  await expectNoHorizontalOverflow(page);

  // Step 6 opens by itself once the verification is done.
  await expect(page).toHaveURL(new RegExp(`/projects/${EXAMPLE_ID}/retest$`), { timeout: 15_000 });
  await expect(page.getByRole('heading', { level: 1, name: 'Policy improvement results' })).toBeVisible();
}

test('runs the 2-click remediation round from Issues to the Step 6 scorecard, then opens the report', async ({ page }) => {
  const server = await openExample(page);
  await runLoop(page, server);

  await expect(page.getByRole('heading', { level: 2, name: 'Both critical issues fixed' })).toBeVisible();
  // Version 2 brought in a new issue, CZ-003, and a new issue counts as worse, so "No regressions" is never said.
  await expect(page.getByText('CZ-003 got worse.', { exact: true })).toBeVisible();
  await expect(page.getByText('No regressions detected in evaluated scenarios.')).toHaveCount(0);
  const comparison = page.getByRole('heading', { level: 3, name: 'Estimated households facing barriers' }).locator('..');
  await expect(comparison.getByText('Before · Version 1')).toBeVisible();
  await expect(comparison.getByText('After · Version 2')).toBeVisible();
  await expect(comparison.getByText(/fewer households? (is|are) estimated to face a barrier \(\d+(\.\d)?% reduction\)\./)).toBeVisible();
  await expect(comparison.getByText(/^Modelled estimate, not a count/)).toBeVisible();
  await expect(page.getByText('From data')).toHaveCount(0);

  const resolution = page.getByRole('region', { name: 'Issue resolution' });
  await expect(resolution.locator('dt').filter({ hasText: /^Issues fixed$/ }).locator('..').locator('dd')).toHaveText('2');
  await expect(resolution.getByText('New issues', { exact: true }).locator('..').locator('dd')).toHaveText('1');
  await expect(resolution.getByText('Regressions', { exact: true }).locator('..').locator('dd')).toHaveText('0');
  await expect(resolution.getByRole('row').filter({ hasText: 'CZ-001' }).getByText('Fixed', { exact: true })).toBeVisible();
  await expect(resolution.getByRole('row').filter({ hasText: 'CZ-003' }).getByText('New', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Mark fixed' })).toHaveCount(0);

  // The new issue is what got worse, so the regression section lists it; the version record lives on the Report.
  const regression = page.getByRole('region', { name: 'Regression analysis' });
  await expect(regression).toBeVisible();
  await expect(regression.getByRole('listitem')).toHaveCount(1);
  await expect(regression.getByRole('listitem')).toContainText('CZ-003');
  await expect(regression.getByRole('listitem').getByText('New', { exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Version history' })).toHaveCount(0);
  await expectNoHorizontalOverflow(page);

  // The fix round ends here: no way round again, and Issues no longer offers a fix once it is retested.
  await expect(page.getByRole('button', { name: /^Fix remaining issues/ })).toHaveCount(0);
  await page.goto(`/projects/${EXAMPLE_ID}/issues`);
  await expect(page.getByRole('heading', { level: 1, name: 'Policy issues' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Decide what to fix' })).toHaveCount(0);

  await page.goto(`/projects/${EXAMPLE_ID}/retest`);
  await page.getByRole('button', { name: 'Go to Report' }).click();
  await expect(page).toHaveURL(new RegExp(`/projects/${EXAMPLE_ID}/report$`));
  await expect(page.getByRole('heading', { level: 2, name: 'Impact report for SKAS 2026 example' })).toBeVisible();

  expect(server.refused, 'writes that would have reached the real API').toEqual([]);
});

test('the remediation loop reflows at 390 px with no horizontal overflow on Steps 4, 5, the verification and Step 6', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const server = await openExample(page);
  await runLoop(page, server);
  await expect(page.getByRole('heading', { level: 2, name: 'Both critical issues fixed' })).toBeVisible();
  await expectNoHorizontalOverflow(page);
  for (const title of ['Clause changes', 'How each test citizen moved', 'Methodology']) {
    await page.getByRole('tab', { name: title }).click();
    await expectNoHorizontalOverflow(page);
  }
  expect(server.refused, 'writes that would have reached the real API').toEqual([]);
});
