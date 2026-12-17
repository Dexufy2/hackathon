import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { EXAMPLE_ID, mockApi, seedPastTests, type MockApi } from './mockApi.js';
import { expectNoHorizontalOverflow } from './pageChecks.js';

// Policy World 3D end-to-end checks at 1440 × 900 and 1280 × 800 (see playwright.config.ts), plus a 1366 × 768
// rail-fit check. Every API call is answered locally by mockApi.ts from committed fixtures — zero AWS spend, zero AI
// calls, zero writes to the real server, and zero requests to live sites.
//
// Aligned with the Three.js 3D Malaysian Civic Town engine (World3DScene.ts), Step 8 shell integration
// (ExploreRoute.tsx, ExploreScreen.tsx, GameBoundary.tsx, StepNav.tsx), and HUD (PolicyWorldHud.tsx,
// CitizenSelect.tsx, PolicyPanel.tsx, PauseCard.tsx, TownsfolkPanel.tsx, StopCard.tsx):
// - Test 1: Step 8 locked before Report (standard lock hint, no canvas), steps 1–7 & 4 workspace links unchanged,
//   Step 8 unlocked after Report, 1366 × 768 desktop rail fits all 8 steps + "Sign out" without scrolling, and no
//   page outside the town requests Three.js or World3DScene.
// - Test 2: Full 3D Policy World flow via Step 8 "Explore" (Three.js loaded only once Explore opens, helped-only
//   picker without "Everyone else" or Azlan, 3D canvas > 100×100, Third-Person default + V toggle to First-Person &
//   back, Fullscreen toggle expanding canvas + clean exit, E neighbour talk with Azlan, F enter civic car + hold W
//   north until parked at Stop 1 Assessment Office + F exit + E open Stop 1 card, T Original <-> Amended toggle with live
//   counter highlight, Esc pause card with F car & V camera controls + "Back to report", zero console/page errors).
// - Test 3: No-amendment project (hasAmendment: false) shows eligible citizens only (no "Everyone else"), disables
//   Amended policy with the plain hint, and ignores T with zero errors.
// - Test 4: Forced lazy-load failure of Three.js / World3DScene / Policy World triggers GameBoundary ("The game could
//   not load.") and leaves the rest of the app unbroken.

const EXPECTED_WORKSPACE_LINKS = ['Dashboard', 'New policy', 'All policies', 'How it works'];
const EXPECTED_STEPS_1_TO_7 = ['Prepare', 'Population', 'Test', 'Issues', 'Refine', 'Results', 'Report'] as const;
const STEP_8_LABEL = /^Explore\b/;

const PROHIBITED_AI_COST_COPY = /\b(tokens?|ai\s+credits?|credits?\s+(?:left|used|remaining)|bedrock|usd\s*\d|\$\d+\.\d+)/i;
const PROHIBITED_VIOLENCE_COPY = /\b(gta|grand\s+theft\s+auto|shoot|shooting|gun|weapon|kill|murder|violence|violent|assault|gang|wanted\s+level|wasted)\b/i;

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

/** Removes keyboard focus from any active button/link so WASD/E/F/V/T/Esc reach the 3D engine cleanly. */
async function blurActiveControl(page: Page): Promise<void> {
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  });
}

/** Waits for two animation frames to confirm the browser WebGL render loop is alive without fixed sleeps. */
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

/** Waits for the Three.js WebGL canvas to mount and have non-trivial rendered dimensions (> 100 × 100). */
async function expectRenderedCanvas(page: Page): Promise<Locator> {
  const canvas = page.locator('[data-testid="policy-world-canvas"] canvas, canvas').first();
  await expect(canvas).toBeVisible({ timeout: 15_000 });
  await expect
    .poll(
      async () => {
        const box = await canvas.boundingBox();
        return box && box.width > 100 && box.height > 100 ? { width: box.width, height: box.height } : null;
      },
      { message: 'Policy World 3D <canvas> should render larger than 100 × 100 px', timeout: 15_000 },
    )
    .not.toBeNull();
  const box = await canvas.boundingBox();
  expect(box, 'Policy World canvas boundingBox').not.toBeNull();
  expect(box!.width, 'Policy World canvas width').toBeGreaterThan(100);
  expect(box!.height, 'Policy World canvas height').toBeGreaterThan(100);
  return canvas;
}

/** Returns the CitizenSelect dialog once visible. */
async function expectCitizenPicker(page: Page): Promise<Locator> {
  const selectDialog = page.getByRole('dialog', { name: /choose whose life to live/i }).first();
  await expect(selectDialog, 'citizen picker dialog should appear when entering Explore').toBeVisible({ timeout: 10_000 });
  return selectDialog;
}

/** Clicks the first citizen button inside CitizenSelect and returns focus cleanly to the 3D canvas. */
async function pickFirstCitizen(page: Page, selectDialog: Locator): Promise<void> {
  const firstCitizenButton = selectDialog.getByRole('button', { name: /^Play as /i }).first();
  await expect(firstCitizenButton, 'first citizen choice should be clickable').toBeVisible();
  await firstCitizenButton.click();
  await expect(selectDialog).toBeHidden();
  await blurActiveControl(page);
}

/** Locates the Original or Amended policy switch control. */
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

/** Asserts both persistent HUD panels (PolicyPanel and JourneyTracker) sit cleanly docked inside the full-bleed town canvas without overlapping each other. */
async function expectHudClearOfCanvas(page: Page, canvas: Locator): Promise<void> {
  const canvasBox = await canvas.boundingBox();
  const policyPanel = page.locator('section[aria-labelledby="policy-world-toggle-label"]').first();
  const journeyTracker = page.locator('section[aria-labelledby="policy-world-journey-title"]').first();
  const panelBox = await policyPanel.boundingBox();
  const trackerBox = await journeyTracker.boundingBox();
  expect(canvasBox, 'canvas bounding box should exist').not.toBeNull();
  expect(panelBox, 'PolicyPanel bounding box should exist').not.toBeNull();
  expect(trackerBox, 'JourneyTracker bounding box should exist').not.toBeNull();
  expect(panelBox!.x, 'PolicyPanel should sit inside the town canvas').toBeGreaterThanOrEqual(canvasBox!.x);
  expect(trackerBox!.x, 'JourneyTracker should sit inside the town canvas').toBeGreaterThanOrEqual(canvasBox!.x);
  expect(trackerBox!.y - (panelBox!.y + panelBox!.height), 'JourneyTracker should sit below PolicyPanel without overlapping it').toBeGreaterThanOrEqual(0);
}

/** Closes an open neighbour talk panel or stop card cleanly. */
async function closeInteractionCard(page: Page, card: Locator): Promise<void> {
  const closeButton = card.getByRole('button', { name: /^(Close|Continue|See how it ends)$/i }).first();
  if (await closeButton.isVisible().catch(() => false)) {
    await closeButton.click();
  } else {
    await page.keyboard.press('Escape');
  }
  await expect(card).toBeHidden();
  await blurActiveControl(page);
}

/** Reads the world-projected [E] prompt's label, or '' while it is hidden. */
async function interactPromptText(page: Page): Promise<string> {
  const pill = page.getByTestId('world-prompt-interact');
  if (!(await pill.isVisible().catch(() => false))) return '';
  return ((await pill.textContent().catch(() => '')) ?? '').trim();
}

/** How long the "[E] 1 · Assessment office" prompt must stay up while driving before the car counts as parked at Stop 1. */
const STOP_PROMPT_SETTLE_MS = 800;
/** The interact pill reads "E" then "1 · Assessment office": the stop number and its place. */
const STOP_1_PROMPT = /(?:^|\D)1 · Assessment office/i;

/**
 * Boards the civic car with F, holds W to drive straight north up the avenue to Stop 1 (Assessment office), steps out with F
 * and presses E to open StopCard. The car stops against the Assessment office, where it still reaches Stop 1, so the poll
 * waits until the "[E] 1 · Assessment office" prompt has stayed up for STOP_PROMPT_SETTLE_MS: the car has arrived, not just passed
 * through. Polling instead of timing key holds keeps this steady on slow software-WebGL frames.
 */
async function driveCarToStop1AndOpen(page: Page, captureDrivingShot: boolean): Promise<Locator> {
  const carPill = page.getByTestId('world-prompt-car');
  const interactPill = page.getByTestId('world-prompt-interact');
  const stopCard = stopCardLocator(page);

  await blurActiveControl(page);
  // Walk ahead-right from spawn to the parked civic car on the right curb until "[F] Drive car" appears.
  await page.keyboard.down('KeyW');
  await page.keyboard.down('KeyD');
  try {
    await expect(carPill, 'car prompt should show Drive car near parked civic car').toBeVisible({ timeout: 10_000 });
  } finally {
    await page.keyboard.up('KeyD');
    await page.keyboard.up('KeyW');
  }
  await expect(carPill).toContainText(/Drive car/i);
  expect(await interactPromptText(page), 'Stop 1 should be out of reach from spawn').not.toMatch(STOP_1_PROMPT);

  // F boards the car: the camera pulls back to the driving chase view and the prompt switches to Exit car.
  await page.keyboard.press('KeyF');
  await expect(carPill, 'after pressing F, car prompt should switch to Exit car').toContainText(/Exit car/i, { timeout: 5_000 });
  await waitTwoAnimationFrames(page);

  // Hold W (one keydown, no repeats) so the car accelerates north up the civic boulevard to Stop 1 (Assessment office).
  await page.keyboard.down('KeyW');
  try {
    const pressedAt = Date.now();
    let shotTaken = !captureDrivingShot;
    let stopSince: number | null = null;
    await expect
      .poll(
        async () => {
          if (!shotTaken && Date.now() - pressedAt >= 350) {
            shotTaken = true;
            await maybeCaptureShot(page, '3d-1440-driving-car.png');
          }
          if (!STOP_1_PROMPT.test(await interactPromptText(page))) {
            stopSince = null;
            return 'driving';
          }
          stopSince ??= Date.now();
          return Date.now() - stopSince >= STOP_PROMPT_SETTLE_MS ? 'arrived' : 'arriving';
        },
        {
          message: 'holding W in the car should reach Stop 1 (Assessment office) and keep its [E] prompt up once parked',
          timeout: 30_000,
          intervals: [100],
        },
      )
      .toBe('arrived');
  } finally {
    await page.keyboard.up('KeyW');
  }
  await expect(interactPill, 'parked at the Assessment office, the car should still reach Stop 1').toContainText(STOP_1_PROMPT);

  // F steps out beside the driver's door, still within reach of Stop 1; E opens its card.
  await page.keyboard.press('KeyF');
  await expect(carPill, 'after pressing F again, the player should be back on foot beside the car').toContainText(/Drive car/i, { timeout: 5_000 });
  await expect(interactPill, 'Stop 1 prompt should remain active after stepping out of car beside Assessment office').toContainText(STOP_1_PROMPT, { timeout: 5_000 });
  await page.keyboard.press('KeyE');
  await expect(stopCard, 'pressing E at Stop 1 (Assessment office) should open StopCard').toBeVisible({ timeout: 5_000 });
  return stopCard;
}

/**
 * Matches a request for Three.js or the 3D scene module: /node_modules/.vite/deps/three.js and
 * src/features/policyWorld/engine/World3DScene.ts on the dev server, assets/World3DScene-<hash>.js in a build.
 */
function isThreeEngineUrl(url: URL): boolean {
  const { pathname } = url;
  if (pathname.startsWith('/api/')) return false;
  return /(^|[/_-])three([._/-]|$)/i.test(pathname) || /\/World3DScene([.-][a-z0-9_-]+)?\.(ts|tsx|m?js)$/i.test(pathname);
}

/** Records every Three.js / World3DScene request the page makes from now on. */
function trackThreeEngineRequests(page: Page): string[] {
  const urls: string[] = [];
  page.on('request', (request) => {
    if (isThreeEngineUrl(new URL(request.url()))) urls.push(request.url());
  });
  return urls;
}

/** Matches lazy-loaded Three.js / World3DScene / Policy World bundle requests so forced failure hits GameBoundary. */
function isLazyPolicyWorldBundleUrl(url: URL): boolean {
  return isThreeEngineUrl(url) || /\/assets\/.*(World3DScene|policy[-_]?world|explore).*\.(m?js)$/i.test(url.pathname);
}

test('Step 8 lock/unlock, steps 1–7 & sidebar unchanged, and 1366 × 768 Sign out rail fit', async ({ page }) => {
  test.setTimeout(60_000);
  const errors = attachErrorTrap(page);
  const engineRequests = trackThreeEngineRequests(page);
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
  await maybeCaptureShot(page, '3d-1366-rail.png');

  // Three.js and the 3D scene stay lazy: the dashboard, a locked Explore step and the Report never load them.
  expect(engineRequests, 'no page outside the Explore town may load Three.js or World3DScene').toEqual([]);

  await expectNoHorizontalOverflow(page);
  errors.expectNone();
  expect(server.refused, 'writes that would have reached the real API').toEqual([]);
});

test('3D Malaysian civic town: helped-only picker, V camera toggle, E dialogue, F car drive to Stop 1, T policy toggle & fullscreen', async ({ page }) => {
  // The whole journey runs in one live WebGL town. Headless Chromium renders it in software (SwiftShader) at roughly
  // 15 fps, slower still beside other parallel workers, which slows every step; this flow gets more than the default 30 s.
  test.setTimeout(180_000);
  const viewport = page.viewportSize();
  expect(viewport?.width === 1280 || viewport?.width === 1440, `expected desktop width 1280 or 1440, got ${viewport?.width}`).toBe(true);
  const is1440 = viewport!.width === 1440;
  const shotPrefix = `3d-${viewport!.width}`;

  const errors = attachErrorTrap(page);
  const engineRequests = trackThreeEngineRequests(page);
  const server = await seedSkasExample(page);

  // Open finished SKAS example (lands on Report) and enter 3D town via Step 8 "Explore".
  await page.goto(`/projects/${EXAMPLE_ID}`);
  await expect(page).toHaveURL(new RegExp(`/projects/${EXAMPLE_ID}/report$`));
  await expect(page.getByRole('heading', { level: 2, name: 'Impact report for SKAS 2026 example' })).toBeVisible();
  expect(engineRequests, 'the Report must not load Three.js or World3DScene').toEqual([]);
  await openExploreFromStepRail(page, EXAMPLE_ID);

  // 1. 3D Three.js WebGL canvas renders cleanly (> 100 × 100) behind helped-only CitizenSelect, loaded on demand.
  const canvas = await expectRenderedCanvas(page);
  expect(engineRequests.length, 'opening Explore should load Three.js / World3DScene on demand').toBeGreaterThan(0);
  await expectNoHorizontalOverflow(page);

  // 2. Helped-only Citizen Picker: ONLY newly helped SKAS citizens appear; no "Everyone else", no Azlan bin Rahman.
  const selectDialog = await expectCitizenPicker(page);
  const helpedList = selectDialog.getByTestId('helped-citizen-list');
  await expect(helpedList).toBeVisible();
  await expect(helpedList.getByRole('button', { name: 'Play as Haziq bin Salleh' })).toBeVisible();
  await expect(helpedList.getByRole('button', { name: 'Play as Zulaikha binti Kassim' })).toBeVisible();
  await expect(helpedList.getByRole('button')).toHaveCount(2);
  await expect(selectDialog.getByText(/Everyone else/i)).toHaveCount(0);
  await expect(selectDialog.getByText(/Azlan bin Rahman/i)).toHaveCount(0);
  if (is1440) await maybeCaptureShot(page, '3d-1440-picker.png');

  // Pick Haziq bin Salleh (first newly helped citizen)
  await pickFirstCitizen(page, selectDialog);
  await waitTwoAnimationFrames(page);
  await expectHudClearOfCanvas(page, canvas);
  await expectNoProhibitedCopy(page);
  await expect(page.getByTestId('world-controls-hint'), 'in-town controls hint should list the car and camera keys').toContainText(/F Car · V View/);

  // 2b. Pressing T right at spawn switches Original <-> Amended cleanly with zero errors
  const spawnOriginal = policyVersionControl(page, 'original');
  const spawnAmended = policyVersionControl(page, 'amended');
  await page.keyboard.press('KeyT');
  await expect
    .poll(() => isPolicyVersionActive(spawnAmended), { message: 'pressing T at spawn should switch to Amended policy', timeout: 5_000 })
    .toBe(true);
  await page.keyboard.press('KeyT');
  await expect
    .poll(() => isPolicyVersionActive(spawnOriginal), { message: 'pressing T again at spawn should switch back to Original policy', timeout: 5_000 })
    .toBe(true);
  await waitTwoAnimationFrames(page);

  // 3. Third-Person default + V First-Person toggle round-trip
  const cameraModePill = page.getByTestId('world-camera-mode');
  await expect(cameraModePill).toBeVisible();
  await expect(cameraModePill).toContainText(/Third-person/i);
  await maybeCaptureShot(page, `${shotPrefix}-thirdperson-start.png`);

  await page.keyboard.press('KeyV');
  await expect(cameraModePill).toContainText(/First-person/i, { timeout: 3_000 });
  await waitTwoAnimationFrames(page);
  if (is1440) await maybeCaptureShot(page, '3d-1440-firstperson.png');

  await page.keyboard.press('KeyV');
  await expect(cameraModePill).toContainText(/Third-person/i, { timeout: 3_000 });
  await waitTwoAnimationFrames(page);

  // 4. Fullscreen Mode toggle: expands canvas to full viewport with edge-docked HUD over panoramic town, then exits cleanly
  const fsToggle = page.getByTestId('fullscreen-toggle');
  await expect(fsToggle).toBeVisible();
  await expect(fsToggle).toHaveAttribute('aria-pressed', 'false');
  await expect(fsToggle).toContainText(/Full screen/i);

  await fsToggle.click();
  await expect(fsToggle).toHaveAttribute('aria-pressed', 'true', { timeout: 5_000 });
  await expect(fsToggle).toContainText(/Exit full screen/i);
  await expect(page.getByTestId('policy-world-hud')).toHaveAttribute('data-fullscreen', 'true');
  await waitTwoAnimationFrames(page);

  const fsBox = await canvas.boundingBox();
  expect(fsBox, 'fullscreen canvas bounding box').not.toBeNull();
  expect(fsBox!.width, 'fullscreen canvas should span viewport width').toBeGreaterThanOrEqual(viewport!.width - 4);
  expect(fsBox!.height, 'fullscreen canvas should span viewport height').toBeGreaterThanOrEqual(viewport!.height - 4);
  await maybeCaptureShot(page, `${shotPrefix}-fullscreen.png`);

  await fsToggle.click();
  await expect(fsToggle).toHaveAttribute('aria-pressed', 'false', { timeout: 5_000 });
  await expect(fsToggle).toContainText(/Full screen/i);
  await expect(page.getByTestId('policy-world-hud')).toHaveAttribute('data-fullscreen', 'false');
  await waitTwoAnimationFrames(page);
  await blurActiveControl(page);

  // 5. Neighbour Dialogue (E) with Azlan bin Rahman standing at the curb
  const interactPill = page.getByTestId('world-prompt-interact');
  await expect(interactPill).toBeVisible();
  await expect(interactPill).toContainText(/Azlan bin Rahman/i);
  await page.keyboard.press('KeyE');

  const talkPanel = talkPanelLocator(page);
  await expect(talkPanel, 'pressing E near neighbour Azlan bin Rahman should open TownsfolkPanel').toBeVisible({ timeout: 5_000 });
  await expect(talkPanel.getByRole('heading', { name: 'Azlan bin Rahman' })).toBeVisible();
  expect((await talkPanel.innerText()).trim(), 'neighbour dialogue should show a civic aid outcome, clause, or reason').toMatch(CIVIC_OUTCOME_COPY);
  await expectNoProhibitedCopy(page);
  await maybeCaptureShot(page, `${shotPrefix}-dialogue.png`);
  await closeInteractionCard(page, talkPanel);

  // 6. Drivable Civic Car (F) + Drive North to Stop 1 (Assessment Office) + Exit Car (F) + Open Stop 1 Card (E)
  const stopCard = await driveCarToStop1AndOpen(page, is1440);
  const stopText = (await stopCard.innerText()).trim();
  expect(stopText, 'Stop 1 card should name the Assessment office stop').toMatch(/Assessment office/i);
  expect(stopText, 'Stop 1 card should report Passed and Clause 4').toMatch(/Passed/i);
  expect(stopText, 'Stop 1 card should cite Clause 4').toMatch(/Clause\s+4/i);
  await expectNoProhibitedCopy(page);
  if (is1440) await maybeCaptureShot(page, '3d-1440-stop1-card.png');
  await closeInteractionCard(page, stopCard);

  // 7. Live Policy Toggle (T): Original <-> Amended with Helped 2 -> 4, Newly blocked 0
  const originalControl = policyVersionControl(page, 'original');
  const amendedControl = policyVersionControl(page, 'amended');
  const counter = impactCounterLocator(page);
  await expect(originalControl).toBeVisible();
  await expect(amendedControl).toBeVisible();
  await expect(counter).toBeVisible();
  expect(await isPolicyVersionActive(originalControl), 'town should start on Original policy').toBe(true);
  expect(await isPolicyVersionActive(amendedControl), 'Amended policy should start inactive').toBe(false);

  const counterText = (await counter.innerText()).trim();
  expect(counterText, 'impact counter should display Can claim 2 of 23 → 4 of 23').toMatch(/Can claim:?\s*2\s*of\s*23\s*→\s*4\s*of\s*23/i);
  expect(counterText, 'impact counter should display No one newly blocked').toMatch(/No one newly blocked/i);
  const liveCount = counter.locator('[data-live="true"]');
  await expect(liveCount, 'the Original count should be highlighted as live').toHaveAttribute('aria-label', /^Original policy:/i);

  await blurActiveControl(page);
  await page.keyboard.press('KeyT');
  await expect
    .poll(() => isPolicyVersionActive(amendedControl), { message: 'pressing T should switch to Amended policy', timeout: 5_000 })
    .toBe(true);
  expect(await isPolicyVersionActive(originalControl)).toBe(false);
  await expect(liveCount, 'the Amended count should be highlighted as live').toHaveAttribute('aria-label', /^Amended policy:/i);
  await waitTwoAnimationFrames(page);
  await maybeCaptureShot(page, `${shotPrefix}-amended.png`);

  await page.keyboard.press('KeyT');
  await expect
    .poll(() => isPolicyVersionActive(originalControl), { message: 'pressing T again should switch back to Original policy', timeout: 5_000 })
    .toBe(true);
  await expect(liveCount).toHaveAttribute('aria-label', /^Original policy:/i);
  await expectNoProhibitedCopy(page);
  await waitTwoAnimationFrames(page);

  // 7b. Sound Mute Toggle (N): flips data-muted cleanly without errors
  const soundToggle = page.getByTestId('sound-toggle');
  await expect(soundToggle).toBeVisible();
  const initialMuted = await soundToggle.getAttribute('data-muted');
  const flippedMuted = initialMuted === 'true' ? 'false' : 'true';
  await blurActiveControl(page);
  await page.keyboard.press('KeyN');
  await expect(soundToggle).toHaveAttribute('data-muted', flippedMuted, { timeout: 3_000 });
  await page.keyboard.press('KeyN');
  await expect(soundToggle).toHaveAttribute('data-muted', initialMuted ?? 'false', { timeout: 3_000 });

  // 8. Pause Card (Esc) documents F (car) and V (camera view), and "Back to report" returns cleanly
  await blurActiveControl(page);
  await page.keyboard.press('Escape');
  const pauseDialog = page.getByRole('dialog', { name: /^Paused$/i });
  await expect(pauseDialog, 'pressing Esc should open PauseCard').toBeVisible({ timeout: 5_000 });
  await expect(pauseDialog).toContainText(/Get in or out of car/i);
  await expect(pauseDialog).toContainText(/Switch camera view/i);
  if (is1440) await maybeCaptureShot(page, '3d-1440-pause.png');

  await pauseDialog.getByRole('button', { name: /back to report/i }).click();
  await expect(page).toHaveURL(new RegExp(`/projects/${EXAMPLE_ID}/report$`));
  await expect(page.getByRole('heading', { level: 2, name: 'Impact report for SKAS 2026 example' })).toBeVisible();
  await expectNoHorizontalOverflow(page);

  errors.expectNone();
  expect(server.refused, 'writes that would have reached the real API').toEqual([]);
});

test('no-amendment project shows eligible citizens only, disables Amended policy with plain hint, and ignores T', async ({ page }) => {
  test.setTimeout(60_000);
  const errors = attachErrorTrap(page);
  // Trimming the SKAS example to version 1 produces a finished test run with Report unlocked and zero amendments.
  const server = await seedSkasExample(page, 1);

  await page.goto(`/projects/${EXAMPLE_ID}/report`);
  await expect(page).toHaveURL(new RegExp(`/projects/${EXAMPLE_ID}/report$`));
  await openExploreFromStepRail(page, EXAMPLE_ID);

  await expectRenderedCanvas(page);

  // Picker lists eligible citizens only (no "Everyone else" bucket)
  const selectDialog = await expectCitizenPicker(page);
  const helpedList = selectDialog.getByTestId('helped-citizen-list');
  await expect(helpedList).toBeVisible();
  await expect(selectDialog.getByText(/Everyone else/i)).toHaveCount(0);
  expect(await helpedList.getByRole('button').count()).toBeGreaterThan(0);

  await pickFirstCitizen(page, selectDialog);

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
  expect(abortedBundles.length, 'at least one lazy Three.js / World3DScene bundle request must be aborted').toBeGreaterThan(0);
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
