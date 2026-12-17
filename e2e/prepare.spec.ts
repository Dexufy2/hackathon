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
const READING_GUIDANCE = 'Civic Zero reads the document so you can review its interpretation.';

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
  await expect(page.getByRole('heading', { level: 1, name: 'Workspace' })).toBeVisible();
  const workspaceNav = page.getByRole('navigation', { name: 'Workspace' });
  await expect(workspaceNav.getByRole('link', { name: 'Dashboard' })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('navigation', { name: 'Steps' })).toHaveCount(0);
  await expect(page.getByText('No policy yet')).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 2, name: 'Recent policies' })).toBeVisible();
  await expect(page.getByText('No unfinished policy checks.')).toBeVisible();

  await expectNoHorizontalOverflow(page);
  await page.screenshot({ path: testInfo.outputPath('home.png') });

  await page.getByRole('banner').getByRole('link', { name: 'New policy', exact: true }).click();
  await expect(page).toHaveURL(/\/new$/);
  await expect(page.getByRole('heading', { level: 1, name: 'New policy' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Choose document' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Explore existing policies' })).toBeVisible();
  await expect(page.getByRole('button', { name: /SKAS/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /BUDI MADANI/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /STR & SARA/ })).toBeVisible();

  await page.locator('input[type="file"]').setInputFiles({ name: 'scan.png', mimeType: 'image/png', buffer: Buffer.from('not a policy') });
  await expect(page.getByRole('alert')).toHaveText('Choose a PDF, DOCX, TXT, or Markdown policy file.');
  await expect(page).toHaveURL(/\/new$/);

  for (const width of [1440, 1366]) {
    await page.setViewportSize({ width, height: width === 1440 ? 900 : 768 });
    await expectNoHorizontalOverflow(page);
    await expect(page.locator('img[src^="/samples/"]')).toHaveCount(3);
    expect(await page.locator('img[src^="/samples/"]').evaluateAll((images) =>
      images.every((image) => (image as HTMLImageElement).naturalWidth > 0))).toBe(true);
    await page.screenshot({ path: testInfo.outputPath(`new-policy-${width}.png`) });
  }
  const sampleUrl = await page.getByRole('link', { name: 'View document for SKAS' }).getAttribute('href');
  expect((await page.request.get(sampleUrl!)).headers()['content-type']).toContain('application/pdf');

  const drop = await page.evaluateHandle(() => {
    const transfer = new DataTransfer();
    transfer.items.add(new File(['draft policy'], 'draft.txt', { type: 'text/plain' }));
    return transfer;
  });
  await page.getByRole('region', { name: 'Upload your policy' }).dispatchEvent('drop', { dataTransfer: drop });
  await expect(page.getByText('Document ready')).toBeVisible();
  const preview = await page.getByRole('link', { name: 'Preview document' }).getAttribute('href');
  expect(await page.evaluate((url) => fetch(url!).then((response) => response.text()), preview)).toBe('draft policy');
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Change document' }).click();
  await (await picker).setFiles(SAMPLE);
  await expect(page.getByRole('heading', { name: SAMPLE.name })).toBeVisible();
  expect(server.created).toBe(false);
  await expect(page).toHaveURL(/\/new$/);
  await expectNoHorizontalOverflow(page);
  expect(await expectVisibleFocusOnEveryControl(page)).toBeGreaterThan(1);
  await page.screenshot({ path: testInfo.outputPath('new-policy-check.png') });
  expect(server.refused, 'writes that would have reached the real API').toEqual([]);
});

test('Workspace shows five recent policies and opens the complete library', async ({ page }, testInfo) => {
  const server = await mockApi(page);
  server.pastTests = seedPastTests(20);
  await page.goto('/');
  const recent = page.getByRole('region', { name: 'Recent policies' });
  await expect(recent.getByRole('row')).toHaveCount(6);
  await expect(page.getByRole('region', { name: 'Continue working' }).getByRole('link', { name: 'Select population' })).toBeVisible();
  for (const viewport of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]) {
    await page.setViewportSize(viewport);
    await expectNoHorizontalOverflow(page);
    await page.screenshot({ path: testInfo.outputPath(`workspace-${viewport.width}.png`) });
  }
  await recent.getByRole('link', { name: 'View all policies (20)' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'All policies' })).toBeVisible();
  await expect(page.getByText('20 policy checks')).toBeVisible();
  const list = page.getByRole('region', { name: 'Saved policy checks' });
  await expect(list.getByRole('link', { name: /Past welfare policy/ })).toHaveCount(20);
  await expectNoHorizontalOverflow(page);
  await list.getByRole('button', { name: 'Actions for Past welfare policy 20' }).click();
  await page.getByRole('menuitem', { name: 'Delete policy' }).click();
  const confirmation = page.getByRole('alertdialog', { name: 'Delete policy?' });
  await expect(confirmation).toBeVisible();
  await expect(page).toHaveURL(/\/policies$/);
  await confirmation.getByRole('button', { name: 'Delete policy' }).click();
  await expect(list.getByRole('link', { name: 'Past welfare policy 20', exact: true })).toHaveCount(0);
  await page.getByRole('link', { name: 'Back to workspace' }).click();
  await expect(page.getByRole('heading', { name: 'Workspace', exact: true })).toBeVisible();
  expect(server.refused, 'writes that would have reached the real API').toEqual([]);
});

test('review by exception: clarify, keep "Not sure" as uncertainty, then confirm', async ({ page }, testInfo) => {
  const server = await mockApi(page);

  // Seed the example via the API, then open it from the Dashboard table.
  await page.goto('/');
  await page.evaluate(() => fetch('/api/projects/example', { method: 'POST' }));
  await page.reload();
  await expect(page.getByRole('heading', { name: 'SKAS 2026 example' })).toBeVisible();
  await page.getByRole('link', { name: 'Compare results' }).click();
  await expect(page).toHaveURL(new RegExp(`/projects/${EXAMPLE_ID}/retest$`));
  expect(server.examplesMade, 'examples made').toBe(1);

  // In the example, version 1 is already confirmed: the review opens on All clauses with nothing left to answer.
  await page.locator('aside[data-surface="rail"]').getByRole('link', { name: /^Prepare\b/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Review policy interpretation' })).toBeVisible();
  const model = server.example?.versions[0]?.model;
  const summary = page.getByRole('region', { name: 'Interpretation summary' });
  await expect(summary.getByText(`${model?.clauses.length ?? 0} identified`)).toBeVisible();
  await expect(summary.getByText(`${model?.rules.length ?? 0} extracted`)).toBeVisible();
  await expect(summary.getByText('0 questions')).toBeVisible();
  await expect(page.getByRole('tab', { name: 'All clauses' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByText('Confirmed the reading of version 1')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Confirm & continue' })).toHaveCount(0);
  await expectNoHorizontalOverflow(page);
  await page.screenshot({ path: testInfo.outputPath('prepare-example.png') });

  // A fresh upload on /new, whose reading job is mocked, to see the questions.
  await page.goto('/new');
  await page.locator('input[type="file"]').setInputFiles(SAMPLE);
  await page.getByRole('button', { name: 'Prepare policy' }).click();
  await expect(page).toHaveURL(new RegExp(`/projects/${FRESH_ID}/prepare`));
  const confirm = page.getByRole('button', { name: 'Confirm & continue' });

  // While reading: the count from the job's events (its chunks finish in any order), and Confirm waits.
  await expect(page.getByText('Read 1 of 13 clauses')).toBeVisible();
  await expect(confirm).toBeDisabled();
  await expect(page.getByText('Wait for the reading to finish.')).toBeVisible();

  // Read: the strip counts clauses, rules and open questions; the review opens on Needs attention.
  await expect(summary.getByText('13 identified')).toBeVisible();
  await expect(summary.getByText('7 extracted')).toBeVisible();
  await expect(summary.getByText('2 questions')).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/projects/${FRESH_ID}/prepare$`));
  await expect(page.getByRole('tab', { name: 'Needs attention (2)' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByText('Clarification 1 of 2')).toBeVisible();
  await expect(page.getByText('0 of 2 questions resolved')).toBeVisible();
  await expect(confirm).toBeDisabled();
  await expect(page.getByText('Answer the 2 questions first.')).toBeVisible();
  await expectNoHorizontalOverflow(page);
  await page.screenshot({ path: testInfo.outputPath('prepare-questions.png'), fullPage: true });

  // The first clarification: no proposed reading, so no "Accept"; its source words highlight in the document.
  const first = page.getByRole('article', { name: ASKED_OPEN.text });
  await expect(first.getByRole('radio', { name: /Accept the proposed reading/ })).toHaveCount(0);
  await first.getByRole('button', { name: 'View original passage' }).click();
  const viewer = page.getByRole('region', { name: 'Original document' });
  await expect(viewer.locator('mark', { hasText: 'without eligible children' })).toBeVisible();

  // Typed own words hold Confirm and a careless leave.
  await first.getByRole('radio', { name: /Write my own reading/ }).check();
  await first.getByRole('textbox', { name: 'What does this clause mean?' }).fill('Children under 18 only.');
  await expect(page.getByText('Save or clear your answer for clause 6 first.')).toBeVisible();
  await page.getByRole('link', { name: 'Civic Zero' }).click();
  await expect(page.getByRole('group', { name: 'Leave without saving?' })).toBeVisible();
  await page.getByRole('group', { name: 'Leave without saving?' }).getByRole('button', { name: 'Cancel' }).click();
  await expect(page).toHaveURL(new RegExp(`/projects/${FRESH_ID}/prepare`));

  // "Not sure" is saved as not_sure, never as a firm reading, and stays marked as uncertain.
  await first.getByRole('radio', { name: /Not sure/ }).check();
  await expect(first.getByText(/stays marked as uncertain/)).toBeVisible();
  await first.getByRole('button', { name: 'Save and continue' }).click();
  await expect(page.getByText('Clarification 2 of 2')).toBeVisible();
  expect(server.project.versions[0]?.model.questions.find((q) => q.id === ASKED_OPEN.id)?.answer).toEqual({ kind: 'not_sure' });
  await expect(page.getByText(/1 of 2 questions resolved/)).toBeVisible();
  await expect(page.getByText('· 1 answered Not sure, shown as Unclear in the test')).toBeVisible();
  await expect(page.getByRole('region', { name: 'All clarifications' }).getByText('Answered Not sure')).toBeVisible();
  await expect(page.getByText('Answer the last question first.')).toBeVisible();

  // The last clarification accepts the proposed reading, which unlocks Confirm; Confirm no longer carries an AI-usage notice.
  const second = page.getByRole('article', { name: PROPOSED.text });
  await expect(second).toBeFocused();
  await second.getByRole('radio', { name: /Accept the proposed reading/ }).check();
  await second.getByRole('button', { name: 'Save answer' }).click();
  await expect(page.getByRole('heading', { name: 'All questions resolved' })).toBeVisible();
  await expect(page.getByText(/2 of 2 questions resolved/)).toBeVisible();
  await expect(confirm).toBeEnabled();
  await expect(page.getByText('Confirming uses AI.')).toHaveCount(0);

  // All clauses: four-layer cards with the uncertainty kept visible; Extracted rules lists the real rules.
  await page.getByRole('tab', { name: 'All clauses' }).click();
  const clause6 = page.getByRole('article', { name: 'Clause 6' });
  await expect(clause6.getByText('Answered Not sure', { exact: true })).toBeVisible();
  await expect(clause6.getByText('Not sure. The test shows this clause as Unclear.')).toBeVisible();
  await page.getByRole('article', { name: 'Clause 13' }).getByRole('button', { name: 'View original passage' }).click();
  await expect(viewer.getByRole('combobox', { name: 'Go to page' })).toHaveValue('2');
  await page.getByRole('tab', { name: 'Extracted rules' }).click();
  await expect(page.getByRole('list', { name: 'Extracted rules' }).getByRole('listitem')).toHaveCount(7);

  // The document zooms and hides, giving the review the full width.
  await viewer.getByRole('button', { name: 'Zoom in' }).click();
  await expect(viewer.getByRole('button', { name: 'Reset zoom, now 115%' })).toBeVisible();
  await viewer.getByRole('button', { name: 'Hide document' }).click();
  await expect(viewer).toHaveCount(0);
  await page.getByRole('button', { name: 'Show document' }).click();
  await expect(page.getByRole('region', { name: 'Original document' })).toBeVisible();
  await page.getByRole('tab', { name: /Needs attention/ }).click();
  await expectNoHorizontalOverflow(page);
  expect(await expectVisibleFocusOnEveryControl(page)).toBeGreaterThan(10);
  await page.screenshot({ path: testInfo.outputPath('prepare-answered.png'), fullPage: true });

  // At a 390 px phone width the review stacks above the document with no sideways scroll.
  await page.setViewportSize({ width: 390, height: 844 });
  await expectNoHorizontalOverflow(page);
  await page.screenshot({ path: testInfo.outputPath('prepare-mobile-390.png'), fullPage: true });
  await page.getByRole('tab', { name: 'All clauses' }).click();
  await expectNoHorizontalOverflow(page);
  await page.screenshot({ path: testInfo.outputPath('prepare-mobile-390-clauses.png'), fullPage: true });
  await page.setViewportSize(testInfo.project.use.viewport ?? { width: 1440, height: 900 });

  // Confirm (mocked) opens Population.
  await confirm.click();
  await expect(page).toHaveURL(new RegExp(`/projects/${FRESH_ID}/population`));
  expect(server.refused, 'writes that would have reached the real API').toEqual([]);
});

test('a long policy file name shortens with an ellipsis and Hide document keeps its gap from the panel edge', async ({ page }) => {
  const server = await mockApi(page);
  await page.goto('/');
  await page.evaluate(() => fetch('/api/projects/example', { method: 'POST' }));
  server.example = { ...server.example!, pdfName: 'SPK Bil. 5 Tahun 2024_Bantuan Awal Persekolahan.pdf' };
  await page.goto(`/projects/${EXAMPLE_ID}/prepare`);

  const hide = page.getByRole('region', { name: 'Original document' }).getByRole('button', { name: 'Hide document' });
  await expect(hide).toBeVisible();
  const fit = await hide.evaluate((button) => {
    const header = button.closest('[data-slot="pane-header"]') as HTMLElement;
    const contentRight = header.getBoundingClientRect().right - parseFloat(getComputedStyle(header).paddingRight);
    const name = header.querySelector('p') as HTMLElement;
    return { overhang: button.getBoundingClientRect().right - contentRight, nameShortened: name.scrollWidth > name.clientWidth };
  });
  expect(fit.overhang, 'Hide document runs past the header padding').toBeLessThanOrEqual(0);
  expect(fit.nameShortened, 'the file name ellipsizes instead of widening the header').toBe(true);
  expect(server.refused, 'writes that would have reached the real API').toEqual([]);
});

test('the reading loader sits centred between the status line and the footer at every desktop size', async ({ page }, testInfo) => {
  const server = await mockApi(page);
  server.holdReading = true;
  await page.goto('/new');
  await page.locator('input[type="file"]').setInputFiles(SAMPLE);
  await page.getByRole('button', { name: 'Prepare policy' }).click();
  const loader = page.getByRole('region', { name: 'Reading your policy document' });
  // The loader's entrance has settled once its inline transform is cleared.
  await expect.poll(() => loader.evaluate((card) => card.style.transform)).toBe('');

  const status = page.getByRole('region', { name: 'Reading status' });
  const footer = page.getByRole('region', { name: 'Confirm the interpretation' });
  for (const viewport of [{ width: 1920, height: 1080 }, { width: 1536, height: 864 }, { width: 1440, height: 900 }, { width: 1366, height: 768 }, { width: 1280, height: 800 }]) {
    await page.setViewportSize(viewport);
    const [above, card, below] = await Promise.all([status.boundingBox(), loader.boundingBox(), footer.boundingBox()]);
    const spaceAbove = card!.y - (above!.y + above!.height);
    const spaceBelow = below!.y - (card!.y + card!.height);
    expect(spaceBelow, `${viewport.width} × ${viewport.height}: the footer covers the loader`).toBeGreaterThanOrEqual(16);
    expect(Math.abs(spaceAbove - spaceBelow), `${viewport.width} × ${viewport.height}: off centre by`).toBeLessThanOrEqual(2);
    await page.screenshot({ path: testInfo.outputPath(`reading-loader-${viewport.width}x${viewport.height}.png`) });
  }
  expect(server.refused, 'writes that would have reached the real API').toEqual([]);
});

test('a scanned PDF is refused with the reason, and the drop zone starts a fresh reading', async ({ page }, testInfo) => {
  // The API's own words for a scan (apps/api/src/services/pdfService.ts), sent as its 400 { error }.
  const scanned = 'This PDF looks like a scan. Please upload a PDF with selectable text.';
  const server = await mockApi(page);
  server.refuseNextUpload = scanned;
  await page.goto('/new');
  await page.locator('input[type="file"]').setInputFiles({ ...SAMPLE, name: 'scan.pdf' });

  await page.getByRole('button', { name: 'Prepare policy' }).click();

  // Home hands the refusal to Prepare, which says why and offers another file.
  await expect(page).toHaveURL(new RegExp(`/projects/${FRESH_ID}/prepare$`));
  await expect(page.getByText(scanned)).toBeVisible();
  await expect(page.getByText(READING_GUIDANCE)).toBeVisible();
  const chooseAnother = page.getByRole('button', { name: /Drop your policy document here/ });
  await expect(chooseAnother).toBeVisible();
  await expect(page.getByRole('button', { name: 'Confirm & continue' })).toBeDisabled();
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
  await expect(page.getByRole('region', { name: 'Interpretation summary' }).getByText('13 identified')).toBeVisible();
  await expect(page.getByText(scanned)).toHaveCount(0);
  expect(server.refused, 'writes that would have reached the real API').toEqual([]);
});

test('Policy Selection starts a ready-to-use Malaysian policy and Back to Workspace returns to searchable Dashboard', async ({ page }) => {
  const server = await mockApi(page);
  await page.goto('/');
  await page.getByRole('banner').getByRole('link', { name: 'New policy', exact: true }).click();
  await expect(page).toHaveURL(/\/new$/);

  await page.getByRole('button', { name: /Sarawak Basic Necessities Contribution Policy \(SKAS\)/ }).click();
  await expect(page).toHaveURL(new RegExp(`/projects/${FRESH_ID}/prepare`));

  const rail = page.locator('aside[data-surface="rail"]');
  await expect(rail.getByRole('link', { name: 'Back to Workspace' })).toHaveAttribute('href', '/');
  await expect(rail.getByRole('navigation', { name: 'Steps' })).toBeVisible();
  await expect(rail.getByRole('navigation', { name: 'Workspace' })).toHaveCount(0);

  await rail.getByRole('link', { name: 'Back to Workspace' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Workspace' })).toBeVisible();

  await page.getByRole('link', { name: 'View all policies (1)' }).click();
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
