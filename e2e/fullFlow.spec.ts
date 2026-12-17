import { expect, test, type Page } from '@playwright/test';
import { EXAMPLE_ID, mockApi, type MockApi } from './mockApi.js';
import { expectNoHorizontalOverflow } from './pageChecks.js';

// Full-flow checks on the SKAS 2026 example at 1440 × 900 and 1280 × 800 (see playwright.config.ts), plus responsive
// reflow checks across narrow tablet and compact laptop sizes. All project reads and example creation are answered by
// mockApi.ts from the committed fixture, with zero writes to the real server and zero AI calls.

/**
 * Seeds the SKAS 2026 example via mockApi and opens it, waiting until its initial redirect settles. Its fix round is
 * already retested, so every step before the Report is done and it opens there.
 */
async function openExample(page: Page): Promise<MockApi> {
  const server = await mockApi(page);
  await page.goto('/');
  await page.evaluate(() => fetch('/api/projects/example', { method: 'POST' }));
  await page.goto(`/projects/${EXAMPLE_ID}`);
  await expect(page).toHaveURL(new RegExp(`/projects/${EXAMPLE_ID}/report$`));
  return server;
}

/**
 * Moves to one step via the left rail, checks its h1 (the step name, or the screen's own title when it has one) and
 * screen h2 are visible, and asserts no horizontal overflow.
 */
async function visitStep(page: Page, stepName: string, screenHeading: string | RegExp, title = stepName): Promise<void> {
  await page.locator('aside[data-surface="rail"]').getByRole('link', { name: new RegExp(`^${stepName}\\b`) }).click();
  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: screenHeading })).toBeVisible();
  await expectNoHorizontalOverflow(page);
}

test('opens the SKAS 2026 example, visits all 7 steps, checks CZ-001 and V2/V3 retests', async ({ page }) => {
  const server = await openExample(page);

  await visitStep(page, 'Prepare', 'Policy interpretation', 'Review policy interpretation');
  await visitStep(page, 'Population', 'Places to test', 'Define your test population');
  await visitStep(page, 'Test', /^\d+ potential issues? found in version 1$/, 'Simulation overview');

  await visitStep(page, 'Issues', 'Who this affects', 'Policy issues');
  await expect(page).toHaveURL(new RegExp(`/projects/${EXAMPLE_ID}/issues/CZ-001$`));
  const firstClauseId = server.example?.issues.find((issue) => issue.id === 'CZ-001')?.clauseId ?? '';
  expect(firstClauseId).not.toBe('');
  const citizenCard = page.getByRole('region', { name: /citizen card/i }).getByRole('article');
  await expect(citizenCard).toBeVisible();
  await expect(citizenCard.getByText(new RegExp(`clause ${firstClauseId}`, 'i')).first()).toBeVisible();
  await expectNoHorizontalOverflow(page);

  // Version 3 is retested and nothing new is drafted, so Refine says so instead of "No amendments proposed yet".
  await visitStep(page, 'Refine', 'Version 3 is retested', 'Review proposed amendments');
  await page.goto(`/projects/${EXAMPLE_ID}/refine?issue=CZ-001`);
  await expect(page.getByRole('heading', { level: 2, name: `Change to clause ${firstClauseId}` })).toBeVisible();
  await expectNoHorizontalOverflow(page);

  // Version 2 retest: switching to counter-only removed app-only test citizens, so more face a barrier (that leads the
  // headline) and the side-effect banner names who can no longer claim.
  server.exampleUpTo = 2;
  await page.goto(`/projects/${EXAMPLE_ID}/retest`);
  await expect(page.getByRole('heading', { level: 1, name: 'Policy improvement results' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: /^\d+ more test citizens? faces? a barrier than in version 1$/ })).toBeVisible();
  await expect(page.getByText('Version 2 did not fix the issue it set out to fix.')).toBeVisible();
  await expect(page.getByRole('alert')).toContainText(/can no longer claim\./);
  await expectNoHorizontalOverflow(page);

  // Version 3 retest: allowing app or counter restores app-only test citizens, so fewer face a barrier and no
  // side-effect banner is shown.
  server.exampleUpTo = undefined;
  await page.goto(`/projects/${EXAMPLE_ID}/retest`);
  await expect(page.getByRole('heading', { level: 1, name: 'Policy improvement results' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: /^\d+ fewer test citizens? faces? a barrier than in version 1$/ })).toBeVisible();
  await expect(page.getByText('Version 3 did not fix the issue it set out to fix.')).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.getByText(/can no longer claim/)).toHaveCount(0);
  await expectNoHorizontalOverflow(page);

  await visitStep(page, 'Report', 'Contents');
  await expect(page.getByRole('heading', { level: 2, name: 'Impact report for SKAS 2026 example' })).toBeVisible();
  await expectNoHorizontalOverflow(page);

  expect(server.refused, 'writes that would have reached the real API').toEqual([]);
});

test('Issues, Refine, Retest, and Report reflow cleanly on narrow tablet and compact laptop viewports', async ({ page }) => {
  // Twelve full page loads on the dev server, each one to three seconds under a full run, so 30 s is too tight.
  test.setTimeout(60_000);
  const server = await openExample(page);
  const viewports = [
    { width: 768, height: 900 },
    { width: 1024, height: 768 },
  ];
  const routes = [
    { path: `/projects/${EXAMPLE_ID}/issues/CZ-001`, heading: 'Who this affects' },
    { path: `/projects/${EXAMPLE_ID}/refine`, heading: 'Version 3 is retested' },
    { path: `/projects/${EXAMPLE_ID}/refine?issue=CZ-001`, heading: /^Change to clause/ },
    { path: `/projects/${EXAMPLE_ID}/retest`, heading: /^\d+ fewer test citizens? faces? a barrier than in version 1$/ },
    { path: `/projects/${EXAMPLE_ID}/report`, heading: 'Impact report for SKAS 2026 example' },
  ];
  for (const viewport of viewports) {
    await page.setViewportSize(viewport);
    for (const route of routes) {
      await page.goto(route.path);
      await expect(page.getByRole('heading', { level: 2, name: route.heading })).toBeVisible();
      await expectNoHorizontalOverflow(page);
    }
  }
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

test('Report switches to Bahasa Malaysia with the same figures, and prints the A4 sheet in Bahasa Malaysia', async ({ page }) => {
  const server = await openExample(page);
  await visitStep(page, 'Report', 'Contents');
  const sheet = page.locator('[data-report-sheet]');
  const figures = async (): Promise<string[]> => ((await sheet.textContent()) ?? '').match(/[+-]?\d[\d,.]*/g) ?? [];
  const english = await figures();
  expect(english.length).toBeGreaterThan(10);

  // The radios are drawn as a segmented control, so the officer presses the language's name.
  await page.getByRole('radiogroup', { name: 'Report language' }).getByText('Bahasa Malaysia').click();
  await expect(page.getByRole('heading', { level: 2, name: 'Laporan Impak Dasar: SKAS 2026 example' })).toBeVisible();
  await expect(page).toHaveURL(/[?&]lang=ms\b/);
  await expect(sheet).toHaveAttribute('lang', 'ms');
  await expect(sheet.getByRole('heading', { level: 3, name: '1 Ringkasan' })).toBeVisible();
  await expect(sheet.getByRole('heading', { level: 3, name: '4 Isu mengikut tahap keterukan' })).toBeVisible();
  expect(await figures()).toEqual(english);
  await expectNoHorizontalOverflow(page);

  // The choice is kept in the address, so a reload (and the print that follows) stays in Bahasa Malaysia.
  await page.reload();
  await expect(page.getByRole('heading', { level: 2, name: 'Laporan Impak Dasar: SKAS 2026 example' })).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Bahasa Malaysia' })).toBeChecked();

  await page.emulateMedia({ media: 'print' });
  await expect(sheet).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'Laporan Impak Dasar: SKAS 2026 example' })).toBeVisible();
  await expect(page.getByRole('radiogroup')).not.toBeVisible();
  await expect(page.locator('[data-slot="pane-actions"]')).not.toBeVisible();
  const overflowing = await sheet.locator('table').evaluateAll((tables) => tables.filter((table) => table.scrollWidth > table.clientWidth + 1).length);
  expect(overflowing, 'report tables wider than the printed sheet').toBe(0);
  await page.emulateMedia({ media: 'screen' });
  expect(server.refused, 'writes that would have reached the real API').toEqual([]);
});
