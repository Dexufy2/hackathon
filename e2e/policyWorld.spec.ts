import { expect, test, type Locator, type Page } from '@playwright/test';
import { EXAMPLE_ID, mockApi, seedPastTests, type MockApi } from './mockApi.js';
import { expectNoHorizontalOverflow } from './pageChecks.js';

// Policy World end-to-end checks at both 1440 × 900 and 1280 × 800 desktop widths (see playwright.config.ts), plus a
// 1366 × 768 step-rail fit check ensuring all 8 steps and "Sign out" stay visible without vertical scrolling.
// Every API call is answered locally by mockApi.ts from committed fixtures — zero AWS spend, zero AI calls, zero writes
// to the real server, and zero requests to live sites.
//
// Contract hooks aligned with apps/web/src/features/policyWorld/types.ts and the 8-step policy check rail:
// - Step rail: Steps 1–7 unchanged (Prepare, Population, Test, Issues, Refine, Results, Report) + Step 8 "Explore"
//   (BM "Jelajah"), routed via the existing step convention /projects/:id/explore (no new top-level workspace sidebar
//   entry; same step style, spacing, lock hint, and focus rings as steps 1–7)
// - Step 8 gating: locked with the standard locked-step hint before Report is reached; unlocked once Report is reached
// - Controls: WASD / Arrow keys to walk, E to talk to a nearby citizen, T to toggle Original <-> Amended, Esc to pause
// - Pause menu: includes "Back to report" returning to /projects/:id/report
// - No-amendment project (hasAmendment: false): toggle disabled with a plain hint; pressing T does not flip to Amended
// - Lazy-load error boundary: forced bundle failure displays "The game could not load" without breaking the app

const EXPECTED_WORKSPACE_LINKS = ['Dashboard', 'New Policy', 'All Policy', 'How it works'];
const EXPECTED_STEPS_1_TO_7 = ['Prepare', 'Population', 'Test', 'Issues', 'Refine', 'Results', 'Report'] as const;
const STEP_8_LABEL = /^(Explore|Jelajah)\b/i;

const PROHIBITED_AI_COST_COPY = /\b(tokens?|ai\s+credits?|credits?\s+(?:left|used|remaining)|bedrock|usd\s*\d|\$\d+\.\d+)/i;
const PROHIBITED_VIOLENCE_COPY = /\b(gta|grand\s+theft\s+auto|shoot|shooting|gun|weapon|kill|murder|violence|violent|assault|gang|wanted\s+level|wasted)\b/i;

const CIVIC_OUTCOME_COPY = /\b(can claim|eligible|blocked|unclear|not covered|clause|helped|barrier|policy|aid|skas|sarawak)\b/i;
const VERSION_COPY = /\b(original|amended)\b/i;
const NO_AMENDMENT_HINT_COPY = /(no amendment|without an amendment|refine|only one version|original only|add an amendment|amend the policy|no revised|nothing to compare)/i;

interface RuntimeErrorTrap {
  consoleErrors: string[];
  pageErrors: string[];
  expectNone: () => void;
}

/** Captures browser console errors and uncaught page errors for the lifetime of a test. */
function attachErrorTrap(page: Page): RuntimeErrorTrap {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('pageerror', (error) => {
    pageErrors.push(error.message);
  });
  return {
    consoleErrors,
    pageErrors,
    expectNone() {
      expect(consoleErrors, 'unexpected browser console.error messages').toEqual([]);
      expect(pageErrors, 'unexpected uncaught pageerror exceptions').toEqual([]);
    },
  };
}

/** Asserts that the viewport itself does not overflow horizontally (works on full-bleed screens without <main>). */
async function expectNoDocumentHorizontalOverflow(page: Page): Promise<void> {
  const box = await page.evaluate(() => {
    const root = document.scrollingElement;
    return root ? { scrollWidth: root.scrollWidth, clientWidth: root.clientWidth } : null;
  });
  expect(box, 'the document has a scrollingElement').not.toBeNull();
  expect(box!.scrollWidth, 'the document overflows horizontally').toBeLessThanOrEqual(box!.clientWidth);
}

/** Asserts no prohibited AI-spend/token jargon or GTA/violence copy appears anywhere visible on screen. */
async function expectNoProhibitedCopy(page: Page): Promise<void> {
  const visibleText = await page.evaluate(() => document.body.innerText ?? '');
  expect(visibleText, 'screen must not mention AI tokens, credits, or cost').not.toMatch(PROHIBITED_AI_COST_COPY);
  expect(visibleText, 'screen must not contain GTA or violence references').not.toMatch(PROHIBITED_VIOLENCE_COPY);
}

/** Seeds the mocked SKAS 2026 example project via mockApi and returns the live mock server state. */
async function seedSkasExample(page: Page, upToVersion?: number): Promise<MockApi> {
  const server = await mockApi(page);
  if (upToVersion !== undefined) server.exampleUpTo = upToVersion;
  await page.goto('/');
  await page.evaluate(() => fetch('/api/projects/example', { method: 'POST' }));
  return server;
}

/** Verifies steps 1–7 stay unchanged in order and labels, followed by Step 8 ("Explore" / "Jelajah"). */
async function expectEightStepRail(page: Page): Promise<Locator> {
  const stepRail = page.locator('nav[aria-label="Steps"]');
  await expect(stepRail).toBeVisible();
  const items = stepRail.locator('ol > li');
  await expect(items).toHaveCount(8);
  for (const [index, label] of EXPECTED_STEPS_1_TO_7.entries()) {
    await expect(items.nth(index), `step ${index + 1} should remain "${label}"`).toContainText(new RegExp(`^\\s*${label}\\b`));
  }
  await expect(items.nth(7), 'step 8 should be named "Explore" (BM "Jelajah")').toContainText(STEP_8_LABEL);
  return stepRail;
}

/** Clicks Step 8 ("Explore") in the project step rail and waits for the explore step route to open. */
async function openExploreFromStepRail(page: Page, projectId: string): Promise<void> {
  const stepRail = await expectEightStepRail(page);
  const exploreLink = stepRail.getByRole('link', { name: STEP_8_LABEL });
  await expect(exploreLink, 'Step 8 "Explore" should be unlocked as a link once Report is reached').toBeVisible();
  await exploreLink.click();
  await expect(page).toHaveURL(new RegExp(`/projects/${projectId}/explore$`));
}

/** Removes keyboard focus from any active button/link so WASD/E/T/Esc reach the game cleanly. */
async function blurActiveControl(page: Page): Promise<void> {
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  });
}

/** Waits for two animation frames to confirm the browser render loop is alive without fixed sleeps. */
async function waitTwoAnimationFrames(page: Page): Promise<void> {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => resolve());
        });
      }),
  );
}

/** Holds a movement key for a short bounded window and releases it cleanly. */
async function holdKey(page: Page, key: string, durationMs: number): Promise<void> {
  await page.keyboard.down(key);
  await page.waitForTimeout(durationMs);
  await page.keyboard.up(key);
}

/** Waits for the Phaser canvas to mount and have non-trivial rendered dimensions (> 100 × 100). */
async function expectRenderedCanvas(page: Page): Promise<Locator> {
  const canvas = page.locator('canvas').first();
  await expect(canvas).toBeVisible({ timeout: 15_000 });
  await expect
    .poll(
      async () => {
        const box = await canvas.boundingBox();
        return box ? { width: box.width, height: box.height } : null;
      },
      { message: 'Policy World <canvas> should render larger than 100 × 100 px', timeout: 15_000 },
    )
    .toEqual(expect.objectContaining({ width: expect.any(Number), height: expect.any(Number) }));
  const box = await canvas.boundingBox();
  expect(box, 'Policy World canvas boundingBox').not.toBeNull();
  expect(box!.width, 'Policy World canvas width').toBeGreaterThan(100);
  expect(box!.height, 'Policy World canvas height').toBeGreaterThan(100);
  return canvas;
}

/** Locates the intro card overlay shown on entering Policy World. */
function introCardLocator(page: Page): Locator {
  return page
    .locator('[data-testid="policy-world-intro"]')
    .or(page.getByRole('dialog').filter({ has: page.getByRole('button', { name: /start|explore|enter|play|continue|begin|walk|got it/i }) }))
    .first();
}

/** Dismisses the intro card when shown, or requires it when `required` is true. */
async function dismissIntroCard(page: Page, required: boolean): Promise<void> {
  const intro = introCardLocator(page);
  if (required) {
    await expect(intro, 'intro card should appear on entering Policy World').toBeVisible({ timeout: 10_000 });
  } else {
    const visible = await intro.isVisible().catch(() => false);
    if (!visible) return;
  }
  await expectNoProhibitedCopy(page);
  const startButton = intro
    .locator('[data-testid="policy-world-start"]')
    .or(intro.getByRole('button', { name: /start|explore|enter|play|continue|begin|walk|got it/i }))
    .first();
  await expect(startButton).toBeVisible();
  await startButton.click();
  await expect(intro).toBeHidden();
  await blurActiveControl(page);
}

/** Locates the citizen dialogue panel opened by pressing E near a citizen. */
function dialoguePanelLocator(page: Page): Locator {
  return page
    .locator('[data-testid="policy-world-dialogue"]')
    .or(page.getByRole('region', { name: /dialogue|citizen|conversation/i }))
    .or(page.getByRole('dialog', { name: /dialogue|citizen|conversation/i }))
    .first();
}

/**
 * Presses E to talk to a nearby citizen. If the player does not spawn within immediate interaction range, performs a
 * small deterministic spiral search across cardinal directions until a citizen dialogue opens.
 */
async function talkToCitizen(page: Page): Promise<Locator> {
  const dialogue = dialoguePanelLocator(page);
  await blurActiveControl(page);

  await page.keyboard.press('KeyE');
  if (await dialogue.isVisible().catch(() => false)) return dialogue;

  const searchSteps: readonly { key: string; ms: number }[] = [
    { key: 'KeyD', ms: 220 },
    { key: 'KeyS', ms: 220 },
    { key: 'KeyA', ms: 440 },
    { key: 'KeyW', ms: 440 },
    { key: 'KeyD', ms: 440 },
    { key: 'KeyD', ms: 260 },
    { key: 'KeyS', ms: 440 },
    { key: 'KeyA', ms: 260 },
  ];

  for (const step of searchSteps) {
    await holdKey(page, step.key, step.ms);
    await waitTwoAnimationFrames(page);
    await page.keyboard.press('KeyE');
    if (await dialogue.isVisible().catch(() => false)) return dialogue;
  }

  await expect(dialogue, 'pressing E near a citizen should open the citizen dialogue panel').toBeVisible({ timeout: 5_000 });
  return dialogue;
}

/** Closes the open citizen dialogue panel without accidentally triggering the Esc pause menu. */
async function closeDialogue(page: Page, dialogue: Locator): Promise<void> {
  const closeButton = dialogue
    .locator('[data-testid="policy-world-dialogue-close"]')
    .or(dialogue.getByRole('button', { name: /close|done|continue|next|leave|back/i }))
    .first();
  if (await closeButton.isVisible().catch(() => false)) {
    await closeButton.click();
  } else {
    await page.keyboard.press('KeyE');
  }
  await expect(dialogue).toBeHidden();
  await blurActiveControl(page);
}

/** Locates the HUD policy version label (Original vs Amended). */
function hudVersionLocator(page: Page): Locator {
  return page
    .locator('[data-testid="policy-world-version"]')
    .or(page.locator('[data-testid="policy-world-hud"]').getByText(VERSION_COPY))
    .or(page.getByText(/\b(original|amended)\b/i))
    .first();
}

/** Locates the HUD live citizen impact counters (e.g., Helped / Eligible / Blocked counts). */
function hudCountersLocator(page: Page): Locator {
  return page
    .locator('[data-testid="policy-world-counters"]')
    .or(page.getByRole('status'))
    .or(page.locator('[data-testid="policy-world-hud"]'))
    .first();
}

/** Locates the HUD policy toggle control used to check disabled state on no-amendment projects. */
function policyToggleControlLocator(page: Page): Locator {
  return page
    .locator('[data-testid="policy-world-toggle"]')
    .or(page.getByRole('switch', { name: /original|amended|policy|compare|toggle/i }))
    .or(page.getByRole('button', { name: /original|amended|toggle policy|compare/i }))
    .first();
}

/** Locates the pause menu dialog opened by pressing Esc. */
function pauseMenuLocator(page: Page): Locator {
  return page
    .locator('[data-testid="policy-world-pause"]')
    .or(page.getByRole('dialog').filter({ hasText: /back to report/i }))
    .first();
}

/** Matches lazy-loaded Policy World / Phaser bundle requests so forced-failure tests trigger the error boundary. */
function isLazyPolicyWorldBundleUrl(rawUrl: string): boolean {
  const { pathname } = new URL(rawUrl);
  if (pathname.startsWith('/api/')) return false;
  return /(^|[/_-])phaser([._/-]|$)/i.test(pathname) || /\/assets\/.*(policy[-_]?world|explore).*\.(m?js)$/i.test(pathname);
}

test('full playthrough via Step 8 Explore on finished SKAS example: rail checks, canvas, intro, walk, talk, toggle, pause, and back to report', async ({ page }) => {
  const viewport = page.viewportSize();
  expect(viewport?.width === 1280 || viewport?.width === 1440, `expected desktop width 1280 or 1440, got ${viewport?.width}`).toBe(true);

  const errors = attachErrorTrap(page);
  const server = await seedSkasExample(page);

  // Verify the locked Dashboard top-level sidebar has NO new entry for Policy World or Explore.
  const workspaceRail = page.locator('aside[data-surface="rail"]');
  await expect(workspaceRail).toBeVisible();
  await expect(workspaceRail.getByRole('link')).toHaveText(EXPECTED_WORKSPACE_LINKS);
  await expect(workspaceRail).not.toContainText(/policy world|\bexplore\b|\bjelajah\b|\bworld\b/i);
  await expectNoHorizontalOverflow(page);

  // Open the finished SKAS example (lands on Report): verify steps 1–7 unchanged and Step 8 Explore unlocked.
  await page.goto(`/projects/${EXAMPLE_ID}`);
  await expect(page).toHaveURL(new RegExp(`/projects/${EXAMPLE_ID}/report$`));
  await expectNoHorizontalOverflow(page);

  // Reach Policy World via Step 8 ("Explore") in the step rail.
  await openExploreFromStepRail(page, EXAMPLE_ID);
  await expectRenderedCanvas(page);
  await expectNoDocumentHorizontalOverflow(page);

  await dismissIntroCard(page, true);
  await expectNoProhibitedCopy(page);

  // Walk with keyboard controls (WASD + Arrow keys) and verify the canvas stays alive.
  await holdKey(page, 'KeyD', 200);
  await holdKey(page, 'ArrowDown', 180);
  await holdKey(page, 'KeyA', 120);
  await holdKey(page, 'ArrowUp', 120);
  await waitTwoAnimationFrames(page);
  await expectRenderedCanvas(page);

  // Talk to a citizen using E and verify speaker + civic aid outcome/reason copy.
  const dialogue = await talkToCitizen(page);
  const dialogueText = (await dialogue.innerText()).trim();
  expect(dialogueText.length, 'citizen dialogue should display speaker and aid outcome text').toBeGreaterThan(10);
  expect(dialogueText, 'citizen dialogue should explain a civic aid outcome or clause reason').toMatch(CIVIC_OUTCOME_COPY);
  await expectNoProhibitedCopy(page);
  await closeDialogue(page, dialogue);

  // Toggle policy (T) between Original and Amended and assert HUD version + live counter both update.
  const versionBadge = hudVersionLocator(page);
  const counters = hudCountersLocator(page);
  await expect(versionBadge).toBeVisible();
  await expect(counters).toBeVisible();

  const initialVersion = (await versionBadge.innerText()).trim();
  const initialCounters = (await counters.innerText()).trim();
  expect(initialVersion, 'HUD should indicate Original or Amended policy').toMatch(VERSION_COPY);
  expect(initialCounters, 'HUD counters should show numeric citizen totals').toMatch(/\d+/);

  await blurActiveControl(page);
  await page.keyboard.press('KeyT');

  await expect
    .poll(async () => (await versionBadge.innerText()).trim(), {
      message: 'pressing T should flip the HUD policy version between Original and Amended',
      timeout: 5_000,
    })
    .not.toBe(initialVersion);

  const toggledVersion = (await versionBadge.innerText()).trim();
  expect(toggledVersion, 'toggled HUD label should show Original or Amended').toMatch(VERSION_COPY);

  await expect
    .poll(async () => (await counters.innerText()).trim(), {
      message: 'pressing T should update the live citizen counters when Original and Amended differ',
      timeout: 5_000,
    })
    .not.toBe(initialCounters);

  const toggledCounters = (await counters.innerText()).trim();
  expect(toggledCounters, 'updated HUD counters should still display numeric counts').toMatch(/\d+/);
  await expectNoProhibitedCopy(page);

  // Flip back with T to verify the round-trip returns to the initial policy version and counts.
  await page.keyboard.press('KeyT');
  await expect
    .poll(async () => (await versionBadge.innerText()).trim(), { timeout: 5_000 })
    .toBe(initialVersion);
  await expect
    .poll(async () => (await counters.innerText()).trim(), { timeout: 5_000 })
    .toBe(initialCounters);

  // Pause with Esc and return cleanly to the Report step via "Back to report".
  await page.keyboard.press('Escape');
  const pauseMenu = pauseMenuLocator(page);
  await expect(pauseMenu, 'pressing Esc should open the pause menu').toBeVisible({ timeout: 5_000 });
  const backToReport = pauseMenu
    .getByRole('button', { name: /back to report/i })
    .or(pauseMenu.getByRole('link', { name: /back to report/i }))
    .first();
  await expect(backToReport).toBeVisible();
  await backToReport.click();

  await expect(page).toHaveURL(new RegExp(`/projects/${EXAMPLE_ID}/report$`));
  await expect(page.getByRole('heading', { level: 2, name: 'Impact report for SKAS 2026 example' })).toBeVisible();
  await expectNoHorizontalOverflow(page);

  errors.expectNone();
  expect(server.refused, 'writes that would have reached the real API').toEqual([]);
});

test('Step 8 Explore is locked with the standard lock hint before Report is reached and cannot open the game', async ({ page }) => {
  const errors = attachErrorTrap(page);
  const server = await mockApi(page);
  const unfinished = seedPastTests(1);
  server.pastTests = unfinished;
  const projectId = unfinished[0]!.id;

  // Open an unfinished project (confirmed V1, no test run or report yet).
  await page.goto(`/projects/${projectId}`);
  await expect(page).toHaveURL(new RegExp(`/projects/${projectId}/population$`));

  const stepRail = await expectEightStepRail(page);
  const exploreItem = stepRail.locator('ol > li').nth(7);

  // Step 8 must be locked with no link, showing "Locked" and the same tooltip hint pattern as locked steps 1–7.
  await expect(exploreItem.getByRole('link')).toHaveCount(0);
  await expect(exploreItem).toContainText(/\bLocked\b/);
  await expect(exploreItem.locator('[data-step-lock="explore"]')).toBeVisible();

  const lockedTrigger = exploreItem.locator('[tabindex="0"][title][aria-describedby]');
  await expect(lockedTrigger).toBeVisible();
  const lockTitle = await lockedTrigger.getAttribute('title');
  expect(lockTitle, 'locked Step 8 should expose the same "Locked. ..." hint as steps 1–7').toMatch(/^Locked\.\s+\S+/);

  const tooltip = exploreItem.getByRole('tooltip', { includeHidden: true });
  await expect(tooltip).toHaveText(lockTitle!);
  await lockedTrigger.focus();
  await expect(tooltip).toBeVisible();

  // Direct navigation to Step 8 before Report must not launch the game canvas.
  await page.goto(`/projects/${projectId}/explore`);
  await waitTwoAnimationFrames(page);
  await expect(page.locator('canvas')).toHaveCount(0);

  await expectNoHorizontalOverflow(page);
  errors.expectNone();
  expect(server.refused, 'writes that would have reached the real API').toEqual([]);
});

test('all 8 steps and "Sign out" fit inside the 1366 × 768 desktop rail without vertical scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  const errors = attachErrorTrap(page);
  const server = await seedSkasExample(page);

  // Use the local dev ?previewAccount flag (railAccount.ts) so the hosted AccountCard + "Sign out" render in the rail.
  await page.goto(`/projects/${EXAMPLE_ID}/report?previewAccount`);
  await expect(page).toHaveURL(new RegExp(`/projects/${EXAMPLE_ID}/report(\\?previewAccount)?$`));
  await expectEightStepRail(page);

  const rail = page.locator('aside[data-surface="rail"]');
  await expect(rail).toBeVisible();

  const signOutButton = rail.getByRole('button', { name: 'Sign out' });
  await expect(signOutButton, '"Sign out" button should be rendered in the rail at 1366 × 768').toBeVisible();

  const signOutBox = await signOutButton.boundingBox();
  expect(signOutBox, '"Sign out" bounding box should be measurable').not.toBeNull();
  expect(signOutBox!.y, '"Sign out" top should be inside the viewport').toBeGreaterThanOrEqual(0);
  expect(signOutBox!.y + signOutBox!.height, '"Sign out" bottom must fit within 768 px without scrolling').toBeLessThanOrEqual(768);

  const railScroll = await rail.evaluate((el) => ({
    scrollHeight: el.scrollHeight,
    clientHeight: el.clientHeight,
    scrollTop: el.scrollTop,
  }));
  expect(railScroll.scrollTop, 'rail must not require scrolling to show Sign out').toBe(0);
  expect(railScroll.scrollHeight, '8-step rail with Sign out must fit without vertical overflow at 1366 × 768').toBeLessThanOrEqual(railScroll.clientHeight);

  await expectNoHorizontalOverflow(page);
  errors.expectNone();
  expect(server.refused, 'writes that would have reached the real API').toEqual([]);
});

test('no-amendment project disables Original/Amended toggle with a plain hint and ignores T', async ({ page }) => {
  const errors = attachErrorTrap(page);
  // Trimming the SKAS example to version 1 produces a finished test run with Report unlocked and zero amendments.
  const server = await seedSkasExample(page, 1);

  await page.goto(`/projects/${EXAMPLE_ID}/report`);
  await expect(page).toHaveURL(new RegExp(`/projects/${EXAMPLE_ID}/report$`));
  await openExploreFromStepRail(page, EXAMPLE_ID);

  await expectRenderedCanvas(page);
  await expectNoDocumentHorizontalOverflow(page);
  await dismissIntroCard(page, false);

  const toggle = policyToggleControlLocator(page);
  await expect(toggle, 'policy toggle control should remain visible when disabled').toBeVisible({ timeout: 10_000 });
  const isDisabledAttr = await toggle.isDisabled().catch(() => false);
  const ariaDisabled = await toggle.getAttribute('aria-disabled');
  expect(isDisabledAttr || ariaDisabled === 'true', 'policy toggle must be disabled when hasAmendment is false').toBe(true);

  const hint = page
    .locator('[data-testid="policy-world-toggle-hint"]')
    .or(page.getByText(NO_AMENDMENT_HINT_COPY))
    .first();
  await expect(hint, 'a plain hint should explain why the amendment toggle is disabled').toBeVisible();

  const versionBadge = hudVersionLocator(page);
  const counters = hudCountersLocator(page);
  await expect(versionBadge).toBeVisible();
  const beforeVersion = (await versionBadge.innerText()).trim();
  const beforeCounters = (await counters.innerText()).trim();
  expect(beforeVersion).toMatch(/\boriginal\b/i);

  // Pressing T must not switch to Amended or throw any runtime error.
  await blurActiveControl(page);
  await page.keyboard.press('KeyT');
  await waitTwoAnimationFrames(page);

  await expect(versionBadge).toHaveText(beforeVersion);
  await expect(counters).toHaveText(beforeCounters);
  expect((await versionBadge.innerText()).trim()).not.toMatch(/\bamended\b/i);

  await expectNoProhibitedCopy(page);
  errors.expectNone();
  expect(server.refused, 'writes that would have reached the real API').toEqual([]);
});

test('forced lazy-load failure displays "The game could not load" without breaking the rest of the app', async ({ page }) => {
  const server = await seedSkasExample(page);
  const abortedBundles: string[] = [];

  await page.goto(`/projects/${EXAMPLE_ID}/report`);
  await expect(page).toHaveURL(new RegExp(`/projects/${EXAMPLE_ID}/report$`));

  await page.route('**/*', (route) => {
    const requestUrl = route.request().url();
    if (isLazyPolicyWorldBundleUrl(requestUrl)) {
      abortedBundles.push(requestUrl);
      return route.abort('failed');
    }
    return route.continue();
  });

  await openExploreFromStepRail(page, EXAMPLE_ID);

  await expect(page.getByText('The game could not load')).toBeVisible({ timeout: 15_000 });
  expect(abortedBundles.length, 'at least one lazy Policy World / Phaser bundle request must be aborted').toBeGreaterThan(0);
  await expectNoProhibitedCopy(page);

  // App must stay unbroken: returning to the Report screen renders cleanly with zero runtime errors.
  const recoveryErrors = attachErrorTrap(page);
  const backAction = page
    .getByRole('link', { name: /back to report/i })
    .or(page.getByRole('button', { name: /back to report/i }))
    .first();
  if (await backAction.isVisible().catch(() => false)) {
    await backAction.click();
  } else {
    await page.goto(`/projects/${EXAMPLE_ID}/report`);
  }

  await expect(page).toHaveURL(new RegExp(`/projects/${EXAMPLE_ID}/report$`));
  await expect(page.getByRole('heading', { level: 2, name: 'Impact report for SKAS 2026 example' })).toBeVisible();
  await expectNoHorizontalOverflow(page);

  recoveryErrors.expectNone();
  expect(server.refused, 'writes that would have reached the real API').toEqual([]);
});
