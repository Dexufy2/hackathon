import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import type { Project } from '@civic/core';
import { FRESH_ID, QUESTIONS, SAMPLE_PDF, mockFreshReading } from './freshReading.js';

// Home and Prepare in a real browser, at 1440 × 900 and 1280 × 800 (see playwright.config.ts). The SKAS 2026 example
// comes from the real API with no AI call. A fresh upload's reading job is mocked (freshReading.ts), so these flows
// never start the real reading job and never call the AI. Screenshots go to test-results, which git ignores.

const [ASKED_OPEN, PROPOSED] = QUESTIONS as [(typeof QUESTIONS)[number], (typeof QUESTIONS)[number]];

/** Fails when the page itself scrolls: only panel bodies may scroll. */
async function expectNoPageScroll(page: Page): Promise<void> {
  const size = await page.evaluate(() => ({
    height: document.documentElement.scrollHeight, innerHeight: window.innerHeight,
    width: document.documentElement.scrollWidth, innerWidth: window.innerWidth,
  }));
  expect(size.height, 'the page scrolls up and down').toBeLessThanOrEqual(size.innerHeight);
  expect(size.width, 'the page scrolls sideways').toBeLessThanOrEqual(size.innerWidth);
}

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

test('Home offers the PDF drop, the example and the list, and refuses a file that is not a PDF', async ({ page }, testInfo) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Test a policy before it reaches people' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Drop a policy PDF here, or choose a file' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Open the SKAS 2026 example' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'Your tests' })).toBeVisible();

  await page.locator('input[type="file"]').setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('not a policy') });
  await expect(page.getByRole('alert')).toHaveText('Only PDF files can be tested for now.');
  await expect(page).toHaveURL(/\/$/);

  await expectNoPageScroll(page);
  expect(await expectVisibleFocusOnEveryControl(page)).toBeGreaterThan(1);
  await page.screenshot({ path: testInfo.outputPath('home.png') });
});

test('confirm stays locked until every question is answered', async ({ page }, testInfo) => {
  // The example: version 1 is already confirmed, so every clause is read and nothing is left to answer.
  await page.goto('/');
  const created = page.waitForResponse((r) => r.url().endsWith('/api/projects/example') && r.request().method() === 'POST');
  await page.getByRole('button', { name: 'Open the SKAS 2026 example' }).click();
  const example = (await (await created).json()) as Project;
  await expect(page).toHaveURL(new RegExp(`/projects/${example.id}/`));
  await page.getByRole('link', { name: /Prepare/ }).click();
  const clauses = example.versions[0]?.model.clauses.length ?? 0;
  await expect(page.getByText(`${clauses} of ${clauses} clauses read`)).toBeVisible();
  await expect(page.getByText('Confirmed the reading of version 1')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Confirm this reading' })).toHaveCount(0);
  await expectNoPageScroll(page);
  await page.screenshot({ path: testInfo.outputPath('prepare-example.png') });

  // A fresh upload with the reading job mocked, to see the questions.
  const server = await mockFreshReading(page);
  await page.goto('/');
  await page.locator('input[type="file"]').setInputFiles({ name: 'skas-2026.pdf', mimeType: 'application/pdf', buffer: readFileSync(SAMPLE_PDF) });
  await expect(page).toHaveURL(new RegExp(`/projects/${FRESH_ID}/prepare`));
  const confirm = page.getByRole('button', { name: 'Confirm this reading' });

  // While reading: the progress line from the job's events, and Confirm waits.
  await expect(page.getByText('Reading clauses 1 to 12')).toBeVisible();
  await expect(confirm).toBeDisabled();
  await expect(page.getByText('Wait for the reading to finish.')).toBeVisible();

  // Read: every clause is checked, two questions are open, and Confirm stays locked with its reason.
  await expect(page.getByText('13 of 13 clauses read')).toBeVisible();
  await expect(page.getByText('2 questions left')).toBeVisible();
  await expect(confirm).toBeDisabled();
  await expect(page.getByText('Answer the 2 questions first.')).toBeVisible();
  await expectNoPageScroll(page);
  await page.screenshot({ path: testInfo.outputPath('prepare-questions.png') });

  // A chip scrolls the reading to its clause and focuses it.
  await page.getByRole('button', { name: /^Clause 13: / }).click();
  await expect(page.getByRole('article', { name: /^Clause 13/ })).toBeFocused();

  // The question with no proposed reading offers no "Yes, that's right". Typed words are kept from a careless leave.
  const open = page.getByRole('article', { name: ASKED_OPEN.text });
  await expect(open.getByRole('button', { name: "Yes, that's right" })).toHaveCount(0);
  await open.getByRole('button', { name: 'Clarify' }).click();
  await open.getByRole('textbox', { name: 'What does this clause mean?' }).fill('Children under 18 only.');
  await page.getByRole('link', { name: 'Civic Zero' }).click();
  await expect(page.getByRole('group', { name: 'Leave without saving?' })).toBeVisible();
  await page.getByRole('group', { name: 'Leave without saving?' }).getByRole('button', { name: 'Cancel' }).click();
  await expect(page).toHaveURL(new RegExp(`/projects/${FRESH_ID}/prepare`));
  await open.getByRole('button', { name: 'Save answer' }).click();
  await expect(page.getByText('1 question left')).toBeVisible();
  await expect(confirm).toBeDisabled();
  await expect(page.getByText('Answer the last question first.')).toBeVisible();

  // The last answer unlocks Confirm.
  await page.getByRole('article', { name: PROPOSED.text }).getByRole('button', { name: "Yes, that's right" }).click();
  await expect(page.getByText('0 questions left')).toBeVisible();
  await expect(confirm).toBeEnabled();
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
  const pdf = { name: 'skas-2026.pdf', mimeType: 'application/pdf', buffer: readFileSync(SAMPLE_PDF) };
  const server = await mockFreshReading(page);
  server.refuseNextUpload = scanned;
  await page.goto('/');
  await page.locator('input[type="file"]').setInputFiles({ ...pdf, name: 'scan.pdf' });

  // Home hands the refusal to Prepare, which says why and offers another file.
  await expect(page).toHaveURL(new RegExp(`/projects/${FRESH_ID}/prepare$`));
  await expect(page.getByText(scanned)).toBeVisible();
  const chooseAnother = page.getByRole('button', { name: 'Choose another file' });
  await expect(chooseAnother).toBeVisible();
  await expect(page.getByRole('button', { name: 'Confirm this reading' })).toBeDisabled();
  await expectNoPageScroll(page);
  await page.screenshot({ path: testInfo.outputPath('prepare-scanned.png') });

  // A text PDF from the picker starts the reading, and the refusal goes.
  const chooser = page.waitForEvent('filechooser');
  await chooseAnother.click();
  await (await chooser).setFiles(pdf);
  await expect(page).toHaveURL(/\?job=/);
  await expect(page.getByText('13 of 13 clauses read')).toBeVisible();
  await expect(page.getByText(scanned)).toHaveCount(0);
  expect(server.refused, 'writes that would have reached the real API').toEqual([]);
});
