import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { FRESH_ID, QUESTIONS, SAMPLE_PDF } from './freshReading.js';
import { EXAMPLE_ID, mockApi, seedPastTests } from './mockApi.js';
import { expectNoHorizontalOverflow } from './pageChecks.js';

// Home and Prepare in a real browser, at 1440 × 900 and 1280 × 800 (see playwright.config.ts). The API is mocked in the
// browser (mockApi.ts): the example comes from the committed fixture and a fresh upload's reading job is mocked, so
// these flows never write to the real server, never start the real reading job and never call the AI. Screenshots go
// to test-results, which git ignores.

const SAMPLE = { name: 'skas-2026.pdf', mimeType: 'application/pdf', buffer: readFileSync(SAMPLE_PDF) };
const READING_USES_AI = 'Reading the PDF uses AI · adds to Spent so far (USD).';

const [ASKED_OPEN, PROPOSED] = QUESTIONS as [(typeof QUESTIONS)[number], (typeof QUESTIONS)[number]];

/** Reads what has keyboard focus: null on the page itself, else whether it sits in main and shows its outline. */
async function readFocus(page: Page): Promise<{ inMain: boolean; visible: boolean; name: string } | null> {
  return page.evaluate(() => {
    const element = document.activeElement as HTMLElement | null;
    if (!element || element === document.body) return null;
    const style = getComputedStyle(element);
    const name = element.getAttribute('aria-label') ?? element.textContent?.trim().slice(0, 40) ?? element.tagName;
    return { inMain: Boolean(element.closest('main')), visible: style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) >= 2, name };
  });
}

/** Tabs once round the whole page and checks that every control reached inside main shows a visible focus outline. */
async function expectVisibleFocusOnEveryControl(page: Page): Promise<number> {
  // Tab on to the end of the page first, so the walk below starts at the top whatever had focus.
  for (let press = 0; press < 200; press += 1) {
    await page.keyboard.press('Tab');
    if ((await readFocus(page)) === null) break;
  }
  const missing: string[] = [];
  let reached = 0;
  for (let press = 0; press < 200; press += 1) {
    await page.keyboard.press('Tab');
    const focus = await readFocus(page);
    if (!focus) break;
    if (!focus.inMain) continue;
    reached += 1;
    if (!focus.visible) missing.push(focus.name);
  }
  expect(missing, 'controls with no visible focus').toEqual([]);
  return reached;
}

test('Dashboard links to New Policy Check where upload refuses an unsupported file', async ({ page }, testInfo) => {
  const server = await mockApi(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible();
  const workspaceNav = page.getByRole('navigation', { name: 'Workspace' });
  await expect(workspaceNav.getByRole('link', { name: 'Dashboard' })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('navigation', { name: 'Steps' })).toHaveCount(0);
  await expect(page.getByText('No policy yet')).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 2, name: 'Saved policy checks' })).toBeVisible();
  await expect(page.getByText('No policy checks yet')).toBeVisible();

  await expectNoHorizontalOverflow(page);
  await page.screenshot({ path: testInfo.outputPath('home.png') });

  await page.getByRole('link', { name: 'New Policy Check' }).first().click();
  await expect(page).toHaveURL(/\/new$/);
  await expect(page.getByRole('heading', { level: 1, name: 'New Policy Check' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Drop your policy document here (PDF, DOCX, TXT, or MD), or choose a file' })).toBeVisible();
  await expect(page.getByText(READING_USES_AI).first()).toBeVisible();
  await expect(page.getByRole('button', { name: /SKAS/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /BUDI MADANI/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /STR & SARA/ })).toBeVisible();

  await page.locator('input[type="file"]').setInputFiles({ name: 'scan.png', mimeType: 'image/png', buffer: Buffer.from('not a policy') });
  await expect(page.getByRole('alert')).toHaveText('Choose a PDF, DOCX, TXT, or Markdown policy file.');
  await expect(page).toHaveURL(/\/new$/);

  await expectNoHorizontalOverflow(page);
  expect(await expectVisibleFocusOnEveryControl(page)).toBeGreaterThan(1);
  await page.screenshot({ path: testInfo.outputPath('new-policy-check.png') });
  expect(server.refused, 'writes that would have reached the real API').toEqual([]);
});

test('a long Saved policy checks list renders all 20 past tests cleanly without horizontal overflow', async ({ page }) => {
  const server = await mockApi(page);
  server.pastTests = seedPastTests(20);
  await page.goto('/');
  await expect(page.getByText('20 policy checks')).toBeVisible();
  const list = page.getByRole('region', { name: 'Saved policy checks' });
  await expect(list.getByRole('link', { name: /Continue Past welfare policy/ })).toHaveCount(20);
  await expectNoHorizontalOverflow(page);
  expect(server.refused, 'writes that would have reached the real API').toEqual([]);
});

test('confirm stays locked until every question is answered', async ({ page }, testInfo) => {
  const server = await mockApi(page);

  // Seed the example via the API, then open it from the Dashboard table.
  await page.goto('/');
  await page.evaluate(() => fetch('/api/projects/example', { method: 'POST' }));
  await page.reload();
  await expect(page.getByRole('link', { name: /SKAS 2026 example/ }).first()).toBeVisible();
  await page.getByRole('link', { name: 'Continue SKAS 2026 example' }).click();
  // Wait for IssuesRoute's redirect to its first open issue to settle before clicking Prepare.
  await expect(page).toHaveURL(new RegExp(`/projects/${EXAMPLE_ID}/issues/CZ-001$`));
  expect(server.examplesMade, 'examples made').toBe(1);

  // In the example, version 1 is already confirmed, so every clause is read and nothing is left to answer.
  await page.getByRole('link', { name: /Prepare/ }).click();
  const clauses = server.example?.versions[0]?.model.clauses.length ?? 0;
  await expect(page.getByText(`${clauses} of ${clauses} clauses read`)).toBeVisible();
  await expect(page.getByText('Confirmed the reading of version 1')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Confirm this reading' })).toHaveCount(0);
  await expectNoHorizontalOverflow(page);
  await page.screenshot({ path: testInfo.outputPath('prepare-example.png') });

  // A fresh upload on /new, whose reading job is mocked, to see the questions.
  await page.goto('/new');
  await page.locator('input[type="file"]').setInputFiles(SAMPLE);
  await expect(page).toHaveURL(new RegExp(`/projects/${FRESH_ID}/prepare`));
  const confirm = page.getByRole('button', { name: 'Confirm this reading' });

  // While reading: the count from the job's events (its chunks finish in any order), and Confirm waits.
  await expect(page.getByText('Read 1 of 13 clauses')).toBeVisible();
  await expect(confirm).toBeDisabled();
  await expect(page.getByText('Wait for the reading to finish.')).toBeVisible();

  // Read: every clause is checked, two questions are open, and Confirm stays locked with its reason. The job has left
  // the address, so a reload would not replay it.
  await expect(page.getByText('13 of 13 clauses read')).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/projects/${FRESH_ID}/prepare$`));
  await expect(page.getByText('2 questions left')).toBeVisible();
  await expect(confirm).toBeDisabled();
  await expect(page.getByText('Answer the 2 questions first.')).toBeVisible();
  await expectNoHorizontalOverflow(page);
  await page.screenshot({ path: testInfo.outputPath('prepare-questions.png') });

  // A chip brings its clause into view and focuses it without horizontal overflow.
  await page.getByRole('button', { name: /^Clause 13: / }).click();
  const clause13 = page.getByRole('article', { name: /^Clause 13/ });
  await expect(clause13).toBeFocused();
  await expect(clause13).toBeInViewport();
  await expectNoHorizontalOverflow(page);

  // What was understood of an uncertain clause shows above its question.
  await expect(page.getByRole('article', { name: /^Clause 6/ }).getByText(/who counts as one is unclear/)).toBeVisible();

  // The question with no proposed reading offers no "Yes, that's right". Typed words hold Confirm and a careless leave.
  const open = page.getByRole('article', { name: ASKED_OPEN.text });
  await expect(open.getByRole('button', { name: "Yes, that's right" })).toHaveCount(0);
  await open.getByRole('button', { name: 'Clarify' }).click();
  await open.getByRole('textbox', { name: 'What does this clause mean?' }).fill('Children under 18 only.');
  await expect(page.getByText('Save or clear your answer for clause 6 first.')).toBeVisible();
  await page.getByRole('link', { name: 'Civic Zero' }).click();
  await expect(page.getByRole('group', { name: 'Leave without saving?' })).toBeVisible();
  await page.getByRole('group', { name: 'Leave without saving?' }).getByRole('button', { name: 'Cancel' }).click();
  await expect(page).toHaveURL(new RegExp(`/projects/${FRESH_ID}/prepare`));
  await open.getByRole('button', { name: 'Save answer' }).click();
  await expect(page.getByText('1 question left')).toBeVisible();
  await expect(confirm).toBeDisabled();
  await expect(page.getByText('Answer the last question first.')).toBeVisible();

  // The last answer unlocks Confirm, which says it uses AI, since one answer is Clarify.
  await page.getByRole('article', { name: PROPOSED.text }).getByRole('button', { name: "Yes, that's right" }).click();
  await expect(page.getByText('0 questions left')).toBeVisible();
  await expect(confirm).toBeEnabled();
  await expect(page.getByText('Confirming uses AI · adds to Spent so far (USD).')).toBeVisible();
  await expectNoHorizontalOverflow(page);
  expect(await expectVisibleFocusOnEveryControl(page)).toBeGreaterThan(10);
  await page.screenshot({ path: testInfo.outputPath('prepare-answered.png') });

  // Confirm (mocked) opens Population.
  await confirm.click();
  await expect(page).toHaveURL(new RegExp(`/projects/${FRESH_ID}/population`));
  expect(server.refused, 'writes that would have reached the real API').toEqual([]);
});

test('a scanned PDF is refused with the reason, and "Choose another file" starts a fresh reading', async ({ page }, testInfo) => {
  // The API's own words for a scan (apps/api/src/services/pdfService.ts), sent as its 400 { error }.
  const scanned = 'This PDF looks like a scan. Please upload a PDF with selectable text.';
  const server = await mockApi(page);
  server.refuseNextUpload = scanned;
  await page.goto('/new');
  await page.locator('input[type="file"]').setInputFiles({ ...SAMPLE, name: 'scan.pdf' });

  // Home hands the refusal to Prepare, which says why and offers another file, saying its reading uses AI.
  await expect(page).toHaveURL(new RegExp(`/projects/${FRESH_ID}/prepare$`));
  await expect(page.getByText(scanned)).toBeVisible();
  await expect(page.getByText(READING_USES_AI)).toBeVisible();
  const chooseAnother = page.getByRole('button', { name: 'Choose another file' });
  await expect(chooseAnother).toBeVisible();
  await expect(page.getByRole('button', { name: 'Confirm this reading' })).toBeDisabled();
  await expectNoHorizontalOverflow(page);
  await page.screenshot({ path: testInfo.outputPath('prepare-scanned.png') });

  // An unsupported file is refused on the spot; a text PDF from the picker starts the reading.
  let chooser = page.waitForEvent('filechooser');
  await chooseAnother.click();
  await (await chooser).setFiles({ name: 'scan.png', mimeType: 'image/png', buffer: Buffer.from('not a policy') });
  await expect(page.getByText('Choose a PDF, DOCX, TXT, or Markdown policy file.')).toBeVisible();
  chooser = page.waitForEvent('filechooser');
  await chooseAnother.click();
  await (await chooser).setFiles(SAMPLE);
  await expect(page.getByText('13 of 13 clauses read')).toBeVisible();
  await expect(page.getByText(scanned)).toHaveCount(0);
  expect(server.refused, 'writes that would have reached the real API').toEqual([]);
});

test('Policy Selection starts a ready-to-use Malaysian policy and Back to Workspace returns to searchable Dashboard', async ({ page }) => {
  const server = await mockApi(page);
  await page.goto('/');
  await page.getByRole('link', { name: 'New Policy Check' }).first().click();
  await expect(page).toHaveURL(/\/new$/);

  await page.getByRole('button', { name: /Sarawak Basic Necessities Contribution Policy \(SKAS\)/ }).click();
  await expect(page).toHaveURL(new RegExp(`/projects/${FRESH_ID}/prepare`));

  const rail = page.locator('aside[data-surface="rail"]');
  await expect(rail.getByRole('link', { name: 'Back to Workspace' })).toHaveAttribute('href', '/');
  await expect(rail.getByRole('navigation', { name: 'Steps' })).toBeVisible();
  await expect(rail.getByRole('navigation', { name: 'Workspace' })).toHaveCount(0);

  await rail.getByRole('link', { name: 'Back to Workspace' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible();

  const search = page.getByRole('searchbox', { name: 'Search policy checks' });
  await search.fill('skas');
  await expect(page.getByText('Showing 1 of 1 policy check')).toBeVisible();

  await search.fill('zzz');
  await expect(page.getByText('Showing 0 of 1 policy check')).toBeVisible();
  await page.getByRole('button', { name: 'Clear search' }).last().click();
  await expect(search).toHaveValue('');
  await expect(page.getByText('1 policy check')).toBeVisible();
  expect(server.refused, 'writes that would have reached the real API').toEqual([]);
});
