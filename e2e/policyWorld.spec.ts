import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { EXAMPLE_ID, mockApi, seedPastTests, type MockApi } from './mockApi.js';
import { expectNoHorizontalOverflow } from './pageChecks.js';

// Policy World end-to-end checks at 1440 × 900 and 1280 × 800 (see playwright.config.ts), plus a 1366 × 768 rail-fit
// check. Every API call is answered locally by mockApi.ts from committed fixtures — zero AWS spend, zero AI calls,
// zero writes to the real server, and zero requests to live sites.
//
// Aligned with the real Play-as-the-Citizen engine (apps/web/src/features/policyWorld/engine/WorldScene.ts),
// Step 8 shell integration (ExploreRoute.tsx, GameBoundary.tsx, StepNav.tsx), and PR #71 HUD (PolicyWorldHud.tsx,
// CitizenSelect.tsx, PolicyPanel.tsx, PauseCard.tsx, TownsfolkPanel.tsx, StopCard.tsx, hudText.ts):
// - Test 1: Step 8 locked before Report (standard lock hint, no canvas), steps 1–7 & 4 workspace links unchanged,
//   Step 8 unlocked after Report, and 1366 × 768 desktop rail fits all 8 steps + "Sign out" without scrolling.
// - Test 2: Full Play-as-the-Citizen MVP flow via Step 8 "Explore" (canvas > 100×100, pick first citizen, WASD walk,
//   E neighbour talk / stop card with outcome/clause/reason, T Original <-> Amended toggle with live counter/highlight,
//   Esc pause + "Back to report" returning to Report, zero console/page errors).
// - Test 3: No-amendment project (hasAmendment: false) disables the Amended policy control with the plain hint and
//   ignores T with zero errors.
// - Test 4: Forced lazy-load failure of Phaser / WorldScene triggers GameBoundary ("The game could not load") and
//   leaves the rest of the app unbroken.

const EXPECTED_WORKSPACE_LINKS = ['Dashboard', 'New policy', 'All policies', 'How it works'];
const EXPECTED_STEPS_1_TO_7 = ['Prepare', 'Population', 'Test', 'Issues', 'Refine', 'Results', 'Report'] as const;
const STEP_8_LABEL = /^Explore\b/;

const PROHIBITED_AI_COST_COPY = /\b(tokens?|ai\s+credits?|credits?\s+(?:left|used|remaining)|bedrock|usd\s*\d|\$\d+\.\d+)/i;
const PROHIBITED_VIOLENCE_COPY = /\b(gta|grand\s+theft\s+auto|shoot|shooting|gun|weapon|kill|murder|violence|violent|assault|gang|wanted\s+level|wasted)\b/i;
const PROHIBITED_CAR_COPY = /\b(car|kereta)\b/i;

const CIVIC_OUTCOME_COPY = /\b(can claim|eligible|blocked|unclear|not covered|outside this policy|passed|clause|helped|barrier|policy|aid|skas|sarawak)\b/i;
const NO_AMENDMENT_HINT_COPY = /(there is no amended policy to compare yet|no amended version yet|refine the policy in step 5)/i;

/** Captures a screenshot only when PW_SCREENSHOT_DIR is set, keeping default CI runs clean and filesystem-neutral. */
async function maybeCaptureShot(page: Page, filename: string): Promise<void> {
  const dir = process.env.PW_SCREENSHOT_DIR?.trim();
  if (!dir) return;
  mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: join(dir, filename) });
}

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

/** Verifies steps 1–7 stay unchanged in order and labels, followed by Step 8 ("Explore"). */
async function expectEightStepRail(page: Page): Promise<Locator> {
  const stepRail = page.locator('nav[aria-label="Steps"]');
  await expect(stepRail).toBeVisible();
  const items = stepRail.locator('ol > li');
  await expect(items).toHaveCount(8);
  for (const [index, label] of EXPECTED_STEPS_1_TO_7.entries()) {
    await expect(items.nth(index), `step ${index + 1} should remain "${label}"`).toContainText(new RegExp(`^\\s*${label}\\b`));
  }
  await expect(items.nth(7), 'step 8 should be named "Explore"').toContainText(STEP_8_LABEL);
  return stepRail;
}

/** Clicks Step 8 ("Explore") in the project step rail and waits for /projects/:id/explore. */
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
  const canvas = page.locator('[data-testid="policy-world-canvas"] canvas, canvas').first();
  await expect(canvas).toBeVisible({ timeout: 15_000 });
  await expect
    .poll(
      async () => {
        const box = await canvas.boundingBox();
        return box && box.width > 100 && box.height > 100 ? { width: box.width, height: box.height } : null;
      },
      { message: 'Policy World <canvas> should render larger than 100 × 100 px', timeout: 15_000 },
    )
    .not.toBeNull();
  const box = await canvas.boundingBox();
  expect(box, 'Policy World canvas boundingBox').not.toBeNull();
  expect(box!.width, 'Policy World canvas width').toBeGreaterThan(100);
  expect(box!.height, 'Policy World canvas height').toBeGreaterThan(100);
  return canvas;
}

/**
 * Picks the first citizen from CitizenSelect ("Choose whose life to live" in PR #71, where changed-by-amendment
 * citizens come first, or the placeholder picker on dac2994).
 */
async function pickFirstCitizen(page: Page): Promise<void> {
  const selectDialog = page
    .getByRole('dialog', { name: /choose whose life to live|choose a resident to play/i })
    .first();
  await expect(selectDialog, 'citizen picker dialog should appear when entering Explore').toBeVisible({ timeout: 10_000 });

  const firstCitizenButton = selectDialog
    .getByRole('button', { name: /^Play as /i })
    .or(selectDialog.locator('[data-testid="policy-world-picker"] button'))
    .first();
  await expect(firstCitizenButton, 'first citizen choice should be clickable').toBeVisible();
  await firstCitizenButton.click();
  await expect(selectDialog).toBeHidden();
  await blurActiveControl(page);
}

/** Locates the Original or Amended policy switch control (role="radio" in PolicyPanel, or button fallback). */
function policyVersionControl(page: Page, version: 'original' | 'amended'): Locator {
  const label = version === 'original' ? /^Original policy$/i : /^Amended policy$/i;
  return page
    .getByRole('radio', { name: label })
    .or(page.getByRole('button', { name: label }))
    .first();
}

/** Reads whether a policy switch control is currently selected (aria-checked on radio, aria-pressed on button). */
async function isPolicyVersionActive(control: Locator): Promise<boolean> {
  const checked = await control.getAttribute('aria-checked');
  if (checked !== null) return checked === 'true';
  return (await control.getAttribute('aria-pressed')) === 'true';
}

/** Locates the HUD impact counter ("Helped X → Y · Newly blocked Z"). */
function impactCounterLocator(page: Page): Locator {
  return page.locator('[data-testid="impact-counter"], [data-testid="policy-world-counter"]').first();
}

/** Locates an open neighbour talk panel (TownsfolkPanel). */
function talkPanelLocator(page: Page): Locator {
  return page.locator('section[role="dialog"][aria-labelledby="policy-world-talk-title"]').first();
}

/** Locates an open journey stop card (StopCard). */
function stopCardLocator(page: Page): Locator {
  return page.locator('[data-testid="stop-card"]').first();
}

/**
 * Presses E immediately after Haziq spawns (~16 px from neighbour Azlan bin Rahman in their shared front yard).
 * If Azlan has wandered slightly across the yard, performs a short deterministic yard sweep before pressing E again.
 */
async function talkToNeighbourAzlan(page: Page): Promise<Locator> {
  const panel = talkPanelLocator(page);
  await blurActiveControl(page);

  await page.keyboard.press('KeyE');
  if (await panel.isVisible().catch(() => false)) return panel;

  const yardSweep: readonly { key: string; ms: number }[] = [
    { key: 'KeyA', ms: 160 },
    { key: 'KeyW', ms: 120 },
    { key: 'KeyA', ms: 200 },
    { key: 'KeyS', ms: 160 },
    { key: 'KeyD', ms: 260 },
    { key: 'KeyD', ms: 200 },
  ];

  for (const step of yardSweep) {
    await holdKey(page, step.key, step.ms);
    await waitTwoAnimationFrames(page);
    await page.keyboard.press('KeyE');
    if (await panel.isVisible().catch(() => false)) return panel;
  }

  await expect(panel, 'pressing E near neighbour Azlan bin Rahman should open TownsfolkPanel').toBeVisible({ timeout: 5_000 });
  return panel;
}

/**
 * Walks with pure WASD keys from Haziq's Sarawak front yard (~908, 240) across the open vertical road (~710, 312)
 * onto Stop 1 at the Aid office plaza (384, 312), captures the unobstructed arrival frame, and presses E to open
 * StopCard. Returns the open StopCard locator.
 */
async function walkByWasdToStop1AndOpen(page: Page, shotPrefix: string): Promise<Locator> {
  const stopCard = stopCardLocator(page);
  await blurActiveControl(page);

  // 1. Head left out of the Sarawak front yard to the open vertical road (clear of house at y<=192 and trees at y>=279).
  await holdKey(page, 'KeyA', 1200);
  // 2. Step down along the open vertical road to the Aid office plaza row (y ~= 312).
  await holdKey(page, 'KeyS', 430);
  // 3. Walk straight left across the open plaza corridor onto Marker 1 (384, 312), stepping into STATION_RADIUS (44 px).
  await holdKey(page, 'KeyA', 1650);
  await waitTwoAnimationFrames(page);

  for (let attempt = 0; attempt < 8; attempt += 1) {
    await maybeCaptureShot(page, `${shotPrefix}-stop1-arrival.png`);
    await page.keyboard.press('KeyE');
    if (await stopCard.isVisible().catch(() => false)) return stopCard;
    // Close any incidental neighbour panel if one wandered across the path.
    const talkPanel = talkPanelLocator(page);
    if (await talkPanel.isVisible().catch(() => false)) {
      await closeInteractionCard(page, talkPanel);
    }
    await holdKey(page, 'KeyA', 180);
    await waitTwoAnimationFrames(page);
  }

  await expect(stopCard, 'pure-WASD walk to Stop 1 (Aid office) + pressing E should open StopCard').toBeVisible({ timeout: 5_000 });
  return stopCard;
}

/** Asserts both persistent HUD panels (PolicyPanel and JourneyTracker) sit beside the canvas without overlapping it. */
async function expectHudClearOfCanvas(page: Page, canvas: Locator): Promise<void> {
  const canvasBox = await canvas.boundingBox();
  const policyPanel = page.locator('section[aria-labelledby="policy-world-toggle-label"]').first();
  const journeyTracker = page.locator('section[aria-labelledby="policy-world-journey-title"]').first();
  const panelBox = await policyPanel.boundingBox();
  const trackerBox = await journeyTracker.boundingBox();
  expect(canvasBox, 'canvas bounding box should exist').not.toBeNull();
  expect(panelBox, 'PolicyPanel bounding box should exist').not.toBeNull();
  expect(trackerBox, 'JourneyTracker bounding box should exist').not.toBeNull();
  expect(canvasBox!.x - (panelBox!.x + panelBox!.width), 'PolicyPanel must sit beside the town canvas without overlapping it').toBeGreaterThanOrEqual(0);
  expect(canvasBox!.x - (trackerBox!.x + trackerBox!.width), 'JourneyTracker must sit beside the town canvas without overlapping it').toBeGreaterThanOrEqual(0);
}

/** Closes an open neighbour talk panel or stop card cleanly. */
async function closeInteractionCard(page: Page, card: Locator): Promise<void> {
  const closeButton = card.getByRole('button', { name: /^(Close|Continue|See how the month ends)$/i }).first();
  if (await closeButton.isVisible().catch(() => false)) {
    await closeButton.click();
  } else {
    await page.keyboard.press('Escape');
  }
  await expect(card).toBeHidden();
  await blurActiveControl(page);
}

/** Matches lazy-loaded Phaser / WorldScene / Policy World bundle requests so forced failure hits GameBoundary. */
function isLazyPolicyWorldBundleUrl(url: URL): boolean {
  const { pathname } = url;
  if (pathname.startsWith('/api/')) return false;
  return (
    /(^|[/_-])phaser([._/-]|$)/i.test(pathname) ||
    /\/WorldScene(\.[a-z0-9]+)?\.(ts|tsx|m?js)$/i.test(pathname) ||
    /\/assets\/.*(policy[-_]?world|explore).*\.(m?js)$/i.test(pathname)
  );
}

test('Step 8 lock/unlock, steps 1–7 & sidebar unchanged, and 1366 × 768 Sign out rail fit', async ({ page }) => {
  const errors = attachErrorTrap(page);
  const server = await mockApi(page);
  const unfinished = seedPastTests(1);
  server.pastTests = unfinished;
  const unfinishedId = unfinished[0]!.id;

  // 1. Dashboard workspace rail still has only its 4 entries (no new top-level sidebar entry).
  await page.goto('/');
  const workspaceRail = page.locator('aside[data-surface="rail"]');
  await expect(workspaceRail).toBeVisible();
  await expect(workspaceRail.locator('nav[aria-label="Workspace"]').getByRole('link')).toHaveText(EXPECTED_WORKSPACE_LINKS);
  await expect(workspaceRail).not.toContainText(/policy world|\bexplore\b|\bworld\b/i);
  await expectNoHorizontalOverflow(page);

  // 2. Before Report is reached: Step 8 "Explore" is locked with standard locked-step hint and cannot open the town.
  await page.goto(`/projects/${unfinishedId}`);
  await expect(page).toHaveURL(new RegExp(`/projects/${unfinishedId}/population$`));
  const lockedRail = await expectEightStepRail(page);
  const lockedExplore = lockedRail.locator('ol > li').nth(7);

  await expect(lockedExplore.getByRole('link')).toHaveCount(0);
  await expect(lockedExplore.locator('[data-step-lock="explore"]')).toBeVisible();

  const lockedTrigger = lockedExplore.locator('[tabindex="0"][title][aria-describedby]');
  await expect(lockedTrigger).toBeVisible();
  await expect(lockedTrigger).toContainText(/\bLocked\b/);
  const lockTitle = await lockedTrigger.getAttribute('title');
  expect(lockTitle, 'locked Step 8 should match the standard "Locked. ..." tooltip format').toMatch(/^Locked\.\s+\S+/);

  const tooltip = lockedExplore.getByRole('tooltip', { includeHidden: true });
  await expect(tooltip).toHaveText(lockTitle!);
  await lockedTrigger.focus();
  await expect(tooltip).toBeVisible();

  await page.goto(`/projects/${unfinishedId}/explore`);
  await waitTwoAnimationFrames(page);
  await expect(page.locator('canvas')).toHaveCount(0);
  await expect(page.getByText(/Explore\.\s+Locked\./i)).toBeVisible();
  await expectNoHorizontalOverflow(page);

  // 3. After Report is reached (finished SKAS example): Step 8 unlocks, and all 8 steps + "Sign out" fit at 1366 × 768.
  await page.evaluate(() => fetch('/api/projects/example', { method: 'POST' }));
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto(`/projects/${EXAMPLE_ID}/report?previewAccount`);
  await expect(page).toHaveURL(new RegExp(`/projects/${EXAMPLE_ID}/report(\\?previewAccount)?$`));

  const unlockedRail = await expectEightStepRail(page);
  await expect(unlockedRail.getByRole('link', { name: STEP_8_LABEL })).toBeVisible();

  const railAside = page.locator('aside[data-surface="rail"]');
  const signOutButton = railAside.getByRole('button', { name: 'Sign out' });
  await expect(signOutButton, '"Sign out" button should be rendered in the rail at 1366 × 768').toBeVisible();

  const signOutBox = await signOutButton.boundingBox();
  expect(signOutBox, '"Sign out" bounding box should be measurable').not.toBeNull();
  expect(signOutBox!.y, '"Sign out" top should be inside the viewport').toBeGreaterThanOrEqual(0);
  expect(signOutBox!.y + signOutBox!.height, '"Sign out" bottom must fit within 768 px without scrolling').toBeLessThanOrEqual(768);

  const railScroll = await railAside.evaluate((el) => ({
    scrollHeight: el.scrollHeight,
    clientHeight: el.clientHeight,
    scrollTop: el.scrollTop,
  }));
  expect(railScroll.scrollTop, 'rail must not require scrolling to show Sign out').toBe(0);
  expect(railScroll.scrollHeight, '8-step rail with Sign out must fit without vertical overflow at 1366 × 768').toBeLessThanOrEqual(railScroll.clientHeight);
  await maybeCaptureShot(page, '1366-rail.png');

  await expectNoHorizontalOverflow(page);
  errors.expectNone();
  expect(server.refused, 'writes that would have reached the real API').toEqual([]);
});

test('Play-as-the-Citizen full MVP flow on SKAS example via Step 8 Explore', async ({ page }) => {
  const viewport = page.viewportSize();
  expect(viewport?.width === 1280 || viewport?.width === 1440, `expected desktop width 1280 or 1440, got ${viewport?.width}`).toBe(true);
  const shotPrefix = String(viewport!.width);

  const errors = attachErrorTrap(page);
  const server = await seedSkasExample(page);

  // Open finished SKAS example (lands on Report) and enter town via Step 8 "Explore".
  await page.goto(`/projects/${EXAMPLE_ID}`);
  await expect(page).toHaveURL(new RegExp(`/projects/${EXAMPLE_ID}/report$`));
  await openExploreFromStepRail(page, EXAMPLE_ID);

  // Canvas renders cleanly with non-zero bounding box (> 100 × 100).
  const canvas = await expectRenderedCanvas(page);
  await expectNoHorizontalOverflow(page);

  // Pick the first citizen (Haziq bin Salleh, newly_helped listed first in CitizenSelect).
  await pickFirstCitizen(page);
  await waitTwoAnimationFrames(page);
  await expectHudClearOfCanvas(page, canvas);
  await expectNoProhibitedCopy(page);
  await maybeCaptureShot(page, `${shotPrefix}-town-start.png`);

  // Press E immediately near Haziq's front-yard neighbour Azlan bin Rahman to open TownsfolkPanel.
  const talkPanel = await talkToNeighbourAzlan(page);
  await expect(talkPanel.getByRole('heading', { name: 'Azlan bin Rahman' })).toBeVisible();
  const talkText = (await talkPanel.innerText()).trim();
  expect(talkText, 'neighbour dialogue should show a civic aid outcome, clause, or reason').toMatch(CIVIC_OUTCOME_COPY);
  await expectNoProhibitedCopy(page);
  await maybeCaptureShot(page, `${shotPrefix}-dialogue.png`);
  await closeInteractionCard(page, talkPanel);

  // Walk with pure WASD from Haziq's yard to Stop 1 (Aid office) and press E to open StopCard cleanly.
  const stopCard = await walkByWasdToStop1AndOpen(page, shotPrefix);
  const stopText = (await stopCard.innerText()).trim();
  expect(stopText, 'Stop 1 card should name the Aid office stop').toMatch(/Aid office/i);
  expect(stopText, 'Stop 1 card should show outcome, clause, or reason').toMatch(CIVIC_OUTCOME_COPY);
  await expectNoProhibitedCopy(page);
  await maybeCaptureShot(page, `${shotPrefix}-stop1-card.png`);
  await closeInteractionCard(page, stopCard);

  // Policy switch (Original / Amended) and live counter ("Helped 2 → 4 · Newly blocked 0").
  const originalControl = policyVersionControl(page, 'original');
  const amendedControl = policyVersionControl(page, 'amended');
  const counter = impactCounterLocator(page);

  await expect(originalControl).toBeVisible();
  await expect(amendedControl).toBeVisible();
  await expect(counter).toBeVisible();
  expect(await isPolicyVersionActive(originalControl), 'town should start on Original policy').toBe(true);
  expect(await isPolicyVersionActive(amendedControl), 'Amended policy should start inactive').toBe(false);

  const counterText = (await counter.innerText()).trim();
  expect(counterText, 'impact counter should display Helped 2 → 4').toMatch(/Helped\s+2\s*→\s*4/i);
  expect(counterText, 'impact counter should display Newly blocked 0').toMatch(/Newly blocked\s+0/i);

  const liveCounterSpan = counter.locator('[data-live="true"]');
  const hasLiveHighlight = (await liveCounterSpan.count()) > 0;
  if (hasLiveHighlight) {
    await expect(liveCounterSpan).toHaveAttribute('aria-label', /^Original policy:/i);
  }

  // Press T to flip Original -> Amended.
  await blurActiveControl(page);
  await page.keyboard.press('KeyT');
  await expect
    .poll(() => isPolicyVersionActive(amendedControl), {
      message: 'pressing T should switch the policy toggle to Amended policy',
      timeout: 5_000,
    })
    .toBe(true);
  expect(await isPolicyVersionActive(originalControl)).toBe(false);
  if (hasLiveHighlight) {
    await expect(counter.locator('[data-live="true"]')).toHaveAttribute('aria-label', /^Amended policy:/i);
  }
  await waitTwoAnimationFrames(page);
  await maybeCaptureShot(page, `${shotPrefix}-amended.png`);

  // Press T again to verify the round-trip back to Original policy.
  await page.keyboard.press('KeyT');
  await expect
    .poll(() => isPolicyVersionActive(originalControl), {
      message: 'pressing T a second time should switch back to Original policy',
      timeout: 5_000,
    })
    .toBe(true);
  if (hasLiveHighlight) {
    await expect(counter.locator('[data-live="true"]')).toHaveAttribute('aria-label', /^Original policy:/i);
  }
  await expectNoProhibitedCopy(page);

  // Open PauseCard via Esc, assert zero stale "car" copy, and return cleanly to Report via "Back to report".
  await blurActiveControl(page);
  await page.keyboard.press('Escape');
  const pauseDialog = page.getByRole('dialog', { name: /^Paused$/i });
  await expect(pauseDialog, 'pressing Esc should open the PauseCard dialog').toBeVisible({ timeout: 5_000 });
  const pauseText = (await pauseDialog.innerText()).trim();
  expect(pauseText, 'PauseCard must not contain stale "car" or "kereta" controls copy').not.toMatch(PROHIBITED_CAR_COPY);
  await maybeCaptureShot(page, `${shotPrefix}-pause.png`);

  const backToReport = pauseDialog.getByRole('button', { name: /back to report/i });
  await expect(backToReport, '"Back to report" should be visible in PauseCard').toBeVisible({ timeout: 5_000 });
  await backToReport.click();

  await expect(page).toHaveURL(new RegExp(`/projects/${EXAMPLE_ID}/report$`));
  await expect(page.getByRole('heading', { level: 2, name: 'Impact report for SKAS 2026 example' })).toBeVisible();
  await expectNoHorizontalOverflow(page);

  errors.expectNone();
  expect(server.refused, 'writes that would have reached the real API').toEqual([]);
});

test('no-amendment project disables Amended policy control with a plain hint and ignores T', async ({ page }) => {
  const errors = attachErrorTrap(page);
  // Trimming the SKAS example to version 1 produces a finished test run with Report unlocked and zero amendments.
  const server = await seedSkasExample(page, 1);

  await page.goto(`/projects/${EXAMPLE_ID}/report`);
  await expect(page).toHaveURL(new RegExp(`/projects/${EXAMPLE_ID}/report$`));
  await openExploreFromStepRail(page, EXAMPLE_ID);

  await expectRenderedCanvas(page);
  await pickFirstCitizen(page);

  const originalControl = policyVersionControl(page, 'original');
  const amendedControl = policyVersionControl(page, 'amended');
  await expect(originalControl).toBeVisible({ timeout: 10_000 });
  await expect(amendedControl).toBeVisible();

  expect(await isPolicyVersionActive(originalControl), 'no-amendment project starts on Original policy').toBe(true);
  const isDisabledAttr = await amendedControl.isDisabled().catch(() => false);
  const ariaDisabled = await amendedControl.getAttribute('aria-disabled');
  expect(isDisabledAttr || ariaDisabled === 'true', 'Amended policy control must be disabled when hasAmendment is false').toBe(true);

  await expect(page.getByText(NO_AMENDMENT_HINT_COPY), 'plain no-amendment hint should be visible').toBeVisible();

  // Pressing T must stay on Original policy and emit zero runtime errors.
  await blurActiveControl(page);
  await page.keyboard.press('KeyT');
  await waitTwoAnimationFrames(page);
  expect(await isPolicyVersionActive(originalControl)).toBe(true);
  expect(await isPolicyVersionActive(amendedControl)).toBe(false);

  await expectNoProhibitedCopy(page);
  errors.expectNone();
  expect(server.refused, 'writes that would have reached the real API').toEqual([]);
});

test('forced lazy-load failure displays "The game could not load" via GameBoundary without breaking the app', async ({ page }) => {
  const server = await seedSkasExample(page);
  const abortedBundles: string[] = [];

  await page.goto(`/projects/${EXAMPLE_ID}/report`);
  await expect(page).toHaveURL(new RegExp(`/projects/${EXAMPLE_ID}/report$`));

  await page.route(isLazyPolicyWorldBundleUrl, (route) => {
    abortedBundles.push(route.request().url());
    return route.abort('failed');
  });

  await openExploreFromStepRail(page, EXAMPLE_ID);

  await expect(page.getByText('The game could not load')).toBeVisible({ timeout: 15_000 });
  expect(abortedBundles.length, 'at least one lazy Phaser / WorldScene bundle request must be aborted').toBeGreaterThan(0);
  await expectNoProhibitedCopy(page);

  // Rest of the app stays unbroken: "Back to report" in GameBoundary returns cleanly with zero runtime errors.
  const recoveryErrors = attachErrorTrap(page);
  const backAction = page
    .getByRole('button', { name: /back to report/i })
    .or(page.getByRole('link', { name: /back to report/i }))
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
