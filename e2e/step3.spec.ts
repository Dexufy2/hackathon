import { expect, test, type Page, type Route } from '@playwright/test';
import type { Project } from '@civic/core';
import { expectNoHorizontalOverflow } from './pageChecks.js';
import { STEP3_ID, STEP3_JOB, step3Project } from './step3Fixture.js';

// Step 3 (Test): the simulation-in-progress panel and the five-tab completed overview, on a project built by
// step3Fixture.ts with @civic/core and no AI call. The API is mocked in the browser: reads come from the fixture, the
// running job's event stream replays round 1's simulation progress, and any write is refused and recorded.

const WEB_ORIGIN = 'http://localhost:5173';
const CORS = { 'access-control-allow-origin': WEB_ORIGIN, 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'GET,POST,PUT,PATCH,OPTIONS' };

interface Mock { refused: string[]; streamOpens: number }

/** Mocks the API for one Step 3 project, running (with a live job) or finished. */
async function mockStep3(page: Page, project: Project, running: boolean): Promise<Mock> {
  const mock: Mock = { refused: [], streamOpens: 0 };
  await page.route('**/api/**', (route) => answer(route, project, running, mock));
  return mock;
}

/** Answers with JSON and the CORS headers the real API sends. */
function json(route: Route, body: unknown, status = 200): Promise<void> {
  return route.fulfill({ status, headers: CORS, contentType: 'application/json', body: JSON.stringify(body) });
}

/** Answers one API call from the fixture; writes are refused. */
function answer(route: Route, project: Project, running: boolean, mock: Mock): Promise<void> {
  const request = route.request();
  const method = request.method();
  const path = new URL(request.url()).pathname;
  const base = `/api/projects/${STEP3_ID}`;
  if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
  if (method !== 'GET') {
    mock.refused.push(`${method} ${path}`);
    return route.abort();
  }
  if (path === '/api/projects') return json(route, [{ id: project.id, name: project.name, createdAt: project.createdAt, isExample: false }]);
  if (path === base) return json(route, project);
  if (path === `${base}/runs/current`) return running ? json(route, { jobId: STEP3_JOB }) : json(route, { error: 'No test is running for this project.' }, 404);
  if (path === `${base}/issues`) return json(route, { issues: project.issues });
  if (path === `/api/jobs/${STEP3_JOB}/events`) {
    mock.streamOpens += 1;
    const events = [
      { type: 'progress', message: 'Simulating 30 of 100 citizens…', data: { stage: 'simulating', completed: 30, total: 100 } },
      { type: 'progress', message: 'Simulating 70 of 100 citizens…', data: { stage: 'simulating', completed: 70, total: 100 } },
    ];
    const body = ['retry: 60000\n\n', ...events.map((event) => `data: ${JSON.stringify(event)}\n\n`)].join('');
    return route.fulfill({ status: 200, headers: { ...CORS, 'cache-control': 'no-cache' }, contentType: 'text/event-stream', body });
  }
  if (path.startsWith('/api/projects/')) return json(route, { error: "This project doesn't exist." }, 404);
  return route.continue();
}

/** Opens Step 3 of the fixture project. */
async function openTest(page: Page): Promise<void> {
  await page.goto(`/projects/${STEP3_ID}/test`);
}

test.describe('Step 3 simulation in progress', () => {
  test('shows genuine round 1 progress, both engines, stages, rounds and details, and a refresh never starts a run', async ({ page }) => {
    const running = step3Project(true);
    // The saved run is still in round 1, as the API saves it before its first round ends.
    running.runs[0] = { ...running.runs[0]!, rounds: 0, journeys: [], populationImpact: undefined };
    const mock = await mockStep3(page, running, true);
    await openTest(page);

    await expect(page.getByRole('heading', { level: 1, name: 'Testing your policy' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: 'Evaluating your policy' })).toBeVisible();
    await expect(page.getByText('Simulation running')).toBeVisible();
    const bar = page.getByRole('progressbar', { name: 'Simulation progress' });
    await expect(bar).toHaveAttribute('aria-valuenow', '70');
    await expect(page.getByText('70 / 100')).toBeVisible();
    await expect(page.getByRole('region', { name: 'Statistical modelling' })).toContainText('10,000');
    await expect(page.getByRole('region', { name: 'Statistical modelling' })).toContainText('OpenDOSM');
    await expect(page.getByRole('region', { name: 'AI citizen simulation' })).toContainText('Amazon Bedrock');
    await expect(page.getByRole('listitem').filter({ hasText: 'Initial citizen testing' })).toContainText('In progress');
    await expect(page.getByRole('listitem').filter({ hasText: 'Population preparation' })).toContainText('Complete');
    await expect(page.getByText('Round 1 of up to 3').first()).toBeVisible();

    await page.getByRole('button', { name: 'Execution details' }).click();
    await expect(page.getByText('Run ID')).toBeVisible();
    await expect(page.getByText('Sabah, Sarawak and Labuan').first()).toBeVisible();

    await page.getByRole('button', { name: 'Stop simulation' }).click();
    await expect(page.getByRole('group', { name: 'Stop the simulation?' })).toBeVisible();
    await page.getByRole('button', { name: 'Cancel' }).click();
    await expectNoHorizontalOverflow(page);

    await page.reload();
    await expect(page.getByRole('heading', { level: 2, name: 'Evaluating your policy' })).toBeVisible();
    expect(mock.refused, 'a refresh must never start another run').toEqual([]);
  });
});

test.describe('Step 3 completed overview', () => {
  test('opens on Overview with the summary, impact, groups, coverage and evidence, and moves through all five tabs', async ({ page }) => {
    const project = step3Project();
    const mock = await mockStep3(page, project, false);
    await openTest(page);

    await expect(page.getByRole('heading', { level: 1, name: 'Simulation overview' })).toBeVisible();
    // The fixture's run decides outcomes and its issues come from groupIssues, so the summary leads with them.
    await expect(page.getByRole('heading', { level: 2, name: /^\d+ potential issues? found in version 1$/ })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('heading', { level: 3, name: 'Estimated population impact' })).toBeVisible();
    await expect(page.getByText('Of 1,489,300 households in Sabah, Sarawak and Labuan')).toBeVisible();
    await expect(page.locator('[data-evidence="modelled"]').first()).toBeVisible();
    await expect(page.getByText('From data')).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 3, name: 'Most affected groups' })).toBeVisible();
    await expect(page.getByText('Groups overlap, so their figures are not added together.')).toBeVisible();
    await expect(page.getByRole('heading', { level: 3, name: 'Not modelled in this run' })).toBeVisible();
    await expectNoHorizontalOverflow(page);

    await page.getByRole('button', { name: 'View methodology' }).click();
    await expect(page.getByRole('tab', { name: 'Population impact' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('heading', { level: 3, name: 'Methodology and denominators' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 3, name: 'Geographic analysis' })).toBeVisible();
    await page.getByRole('button', { name: 'Sort by Population group' }).click();
    await expect(page.getByRole('columnheader', { name: /Population group/ })).toHaveAttribute('aria-sort', 'ascending');
    await expectNoHorizontalOverflow(page);

    // Arrow keys move between tabs.
    await page.getByRole('tab', { name: 'Population impact' }).focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.getByRole('tab', { name: /Citizen journeys/ })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('combobox', { name: 'Outcome' }).locator('option').first()).toHaveText('All outcomes (124)');
    await expectNoHorizontalOverflow(page);

    await page.getByRole('tab', { name: 'Scenario coverage' }).click();
    await expect(page.getByRole('heading', { level: 3, name: 'Scenario matrix' })).toBeVisible();
    const summary = page.getByLabel('Scenario coverage summary');
    await expect(summary).toContainText('Insufficient data');
    await expect(summary).toContainText(`of ${project.runs[0]!.coverage.total - project.runs[0]!.coverage.noData} testable`);
    await expectNoHorizontalOverflow(page);

    await page.getByRole('tab', { name: 'Run details' }).click();
    await expect(page.getByRole('heading', { level: 3, name: 'Execution log' })).toBeVisible();
    await expect(page.getByText('Amazon Nova 2 Lite').first()).toBeVisible();
    await expect(page.getByText(/USD|^Cost$/)).toHaveCount(0);
    await expectNoHorizontalOverflow(page);
    expect(mock.refused).toEqual([]);
  });

  test('opens a synthetic citizen in a side drawer, filters the table, and follows the related issue', async ({ page }) => {
    const project = step3Project();
    await mockStep3(page, project, false);
    await openTest(page);
    await page.getByRole('tab', { name: /Citizen journeys/ }).click();

    await page.getByLabel('Outcome', { exact: true }).selectOption('blocked');
    const firstView = page.getByRole('button', { name: /^View / }).first();
    await expect(firstView).toBeVisible();
    await firstView.click();
    const drawer = page.getByRole('dialog');
    await expect(drawer).toBeVisible();
    await expect(drawer.getByText('Synthetic citizen')).toBeVisible();
    await expect(drawer.getByRole('heading', { level: 3, name: 'Demographic profile' })).toBeVisible();
    await expect(drawer.getByRole('heading', { level: 3, name: 'Policy journey' })).toBeVisible();
    await expect(drawer.getByRole('heading', { level: 3, name: 'Blocking clause' })).toBeVisible();
    await drawer.getByRole('button', { name: 'View source passage' }).click();
    await expect(drawer.locator('blockquote')).toBeVisible();
    await expect(drawer.getByRole('heading', { level: 3, name: 'Potential consequence' })).toBeVisible();
    await expectNoHorizontalOverflow(page);

    await page.keyboard.press('Escape');
    await expect(drawer).toHaveCount(0);
    await expect(firstView).toBeFocused();

    await firstView.click();
    await page.getByRole('dialog').getByRole('button', { name: /^View related issue / }).click();
    await expect(page).toHaveURL(new RegExp(`/projects/${STEP3_ID}/issues/CZ-\\d+$`));
  });

  test('stays usable on a 390 px phone with no horizontal overflow on any tab', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mockStep3(page, step3Project(), false);
    await openTest(page);
    await expect(page.getByRole('heading', { level: 1, name: 'Simulation overview' })).toBeVisible();
    for (const tab of ['Overview', 'Population impact', 'Citizen journeys', 'Scenario coverage', 'Run details']) {
      await page.getByRole('tab', { name: new RegExp(`^${tab}`) }).click();
      await expect(page.getByRole('tab', { name: new RegExp(`^${tab}`) })).toHaveAttribute('aria-selected', 'true');
      await expectNoHorizontalOverflow(page);
    }
  });
});
