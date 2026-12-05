import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { FRESH_ID, QUESTIONS, SAMPLE_PDF } from './freshReading.js';
import { EXAMPLE_ID, mockApi } from './mockApi.js';

// Home and Prepare in a real browser, at 1440 × 900 and 1280 × 800 (see playwright.config.ts). The API is mocked in the
// browser (mockApi.ts): the example comes from the committed fixture and a fresh upload's reading job is mocked, so
// these flows never write to the real server, never start the real reading job and never call the AI. Screenshots go
// to test-results, which git ignores.

const SAMPLE = { name: 'skas-2026.pdf', mimeType: 'application/pdf', buffer: readFileSync(SAMPLE_PDF) };
const READING_USES_AI = 'Reading the PDF uses AI, so it adds to Spent so far.';

const [ASKED_OPEN, PROPOSED] = QUESTIONS as [(typeof QUESTIONS)[number], (typeof QUESTIONS)[number]];

/**
 * Fails when the screen itself scrolls: only panel bodies may. The shell's root is a fixed-height frame that hides
 * overflow, so anything too big spills into <main> instead; main must fit, and must not have been scrolled.
 */
async function expectNoPageScroll(page: Page): Promise<void> {
  const main = await page.evaluate(() => {
    const element = document.querySelector('main');
    if (!element) return null;
    return {
      scrollHeight: element.scrollHeight, clientHeight: element.clientHeight,
      scrollWidth: element.scrollWidth, clientWidth: element.clientWidth, scrollTop: element.scrollTop,
    };
  });
  expect(main, 'the screen has a <main>').not.toBeNull();
  expect(main!.scrollHeight, 'the screen scrolls up and down').toBeLessThanOrEqual(main!.clientHeight);
  expect(main!.scrollWidth, 'the screen scrolls sideways').toBeLessThanOrEqual(main!.clientWidth);
  expect(main!.scrollTop, 'the screen was scrolled').toBe(0);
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
  const server = await mockApi(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Test a policy before it reaches people' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Drop a policy PDF here, or choose a file' })).toBeVisible();
  await expect(page.getByText(READING_USES_AI)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Open the SKAS 2026 example' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'Your tests' })).toBeVisible();
  await expect(page.getByText('Your tests will appear here.')).toBeVisible();

  await page.locator('input[type="file"]').setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('not a policy') });
  await expect(page.getByRole('alert')).toHaveText('Only PDF files can be tested for now.');
  await expect(page).toHaveURL(/\/$/);

  await expectNoPageScroll(page);
  expect(await expectVisibleFocusOnEveryControl(page)).toBeGreaterThan(1);
  await page.screenshot({ path: testInfo.outputPath('home.png') });
  expect(server.refused, 'writes that would have reached the real API').toEqual([]);
});

test('confirm stays locked until every question is answered', async ({ page }, testInfo) => {
  const server = await mockApi(page);

  // The example is made on the first press, and the second press opens that same one instead of another copy.
  await page.goto('/');
  await page.getByRole('button', { name: 'Open the SKAS 2026 example' }).click();
  await expect(page).toHaveURL(new RegExp(`/projects/${EXAMPLE_ID}/`));
  await page.goto('/');
  await expect(page.getByRole('link', { name: /SKAS 2026 example/ })).toBeVisible();
  await page.getByRole('button', { name: 'Open the SKAS 2026 example' }).click();
  await expect(page).toHaveURL(new RegExp(`/projects/${EXAMPLE_ID}/`));
  expect(server.examplesMade, 'examples made').toBe(1);

  // In the example, version 1 is already confirmed, so every clause is read and nothing is left to answer.
  await page.getByRole('link', { name: /Prepare/ }).click();
  const clauses = server.example?.versions[0]?.model.clauses.length ?? 0;
  await expect(page.getByText(`${clauses} of ${clauses} clauses read`)).toBeVisible();
  await expect(page.getByText('Confirmed the reading of version 1')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Confirm this reading' })).toHaveCount(0);
  await expectNoPageScroll(page);
  await page.screenshot({ path: testInfo.outputPath('prepare-example.png') });

  // A fresh upload, whose reading job is mocked, to see the questions.
  await page.goto('/');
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
  await expectNoPageScroll(page);
  await page.screenshot({ path: testInfo.outputPath('prepare-questions.png') });

  // A chip brings its clause to the top of the reading panel and focuses it; the screen itself never moves.
  await page.getByRole('button', { name: /^Clause 13: / }).click();
  const clause13 = page.getByRole('article', { name: /^Clause 13/ });
  await expect(clause13).toBeFocused();
  await expect(clause13).toBeInViewport();
  await expectNoPageScroll(page);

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
  await expect(page.getByText('Confirming uses AI, so it adds to Spent so far.')).toBeVisible();
  await expectNoPageScroll(page);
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
  await page.goto('/');
  await page.locator('input[type="file"]').setInputFiles({ ...SAMPLE, name: 'scan.pdf' });

  // Home hands the refusal to Prepare, which says why and offers another file, saying its reading uses AI.
  await expect(page).toHaveURL(new RegExp(`/projects/${FRESH_ID}/prepare$`));
  await expect(page.getByText(scanned)).toBeVisible();
  await expect(page.getByText(READING_USES_AI)).toBeVisible();
  const chooseAnother = page.getByRole('button', { name: 'Choose another file' });
  await expect(chooseAnother).toBeVisible();
  await expect(page.getByRole('button', { name: 'Confirm this reading' })).toBeDisabled();
  await expectNoPageScroll(page);
  await page.screenshot({ path: testInfo.outputPath('prepare-scanned.png') });

  // A file that is not a PDF is refused on the spot; a text PDF from the picker starts the reading.
  let chooser = page.waitForEvent('filechooser');
  await chooseAnother.click();
  await (await chooser).setFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('not a policy') });
  await expect(page.getByText('Only PDF files can be tested for now.')).toBeVisible();
  chooser = page.waitForEvent('filechooser');
  await chooseAnother.click();
  await (await chooser).setFiles(SAMPLE);
  await expect(page.getByText('13 of 13 clauses read')).toBeVisible();
  await expect(page.getByText(scanned)).toHaveCount(0);
  expect(server.refused, 'writes that would have reached the real API').toEqual([]);
});
