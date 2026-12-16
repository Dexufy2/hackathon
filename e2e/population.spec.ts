import { expect, test, type Page } from '@playwright/test';
import { EXAMPLE_ID, mockApi, type MockApi } from './mockApi.js';
import { expectNoHorizontalOverflow } from './pageChecks.js';

// Step 2, "Define your test population", on the SKAS 2026 example: its clause 2 says recipients live in Sarawak, and
// the example's saved places are Sarawak and Selangor, so the screen opens with a recommendation and a calm
// out-of-scope note for Selangor. The DOSM data pack is the real one, read from the dev API; every project read is
// mocked and nothing is written, so Start simulation is checked but never pressed (it would spend AI credit).

/** Seeds the SKAS 2026 example via mockApi and opens its Population step. */
async function openPopulation(page: Page): Promise<MockApi> {
  const server = await mockApi(page);
  await page.goto('/');
  await page.evaluate(() => fetch('/api/projects/example', { method: 'POST' }));
  await page.goto(`/projects/${EXAMPLE_ID}/population`);
  await expect(page.getByRole('heading', { level: 1, name: 'Define your test population' })).toBeVisible();
  return server;
}

const mapOf = (page: Page) => page.getByRole('group', { name: 'Map of Malaysia' });
const profileOf = (page: Page) => page.getByRole('region', { name: 'Population profile' });
const outsideNote = (page: Page) => page.locator('[data-outside-note]');

test('recommends the policy scope, warns without blocking, and selects on the map, callouts and list', async ({ page }) => {
  const server = await openPopulation(page);
  await expect(page.locator('aside[data-surface="rail"]').getByRole('link', { name: /^Population\b/ })).toBeVisible();

  // Policy-based recommendation, with the clause that says so folded behind its toggle.
  await expect(page.getByText('The confirmed policy names Sarawak as where it applies. Test the population there first.')).toBeVisible();
  await expect(page.getByText('Clause 2', { exact: true })).toBeHidden();
  await page.getByRole('button', { name: 'Show the clause' }).click();
  await expect(page.getByText('Clause 2', { exact: true })).toBeVisible();

  // The saved Selangor is outside the scope: striped, noted calmly, and Start simulation stays available.
  await expect(outsideNote(page)).toContainText("Selangor is outside the policy's stated scope.");
  await expect(page.locator('path[data-outside]')).toHaveCount(15);
  await expect(page.locator('[data-legend="outside"]')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Start simulation' })).toBeEnabled();
  await expectNoHorizontalOverflow(page);

  await page.getByRole('button', { name: 'Select recommended regions' }).click();
  await expect(page.getByText('Recommended regions selected')).toBeVisible();
  await expect(outsideNote(page)).toHaveCount(0);
  await expect(mapOf(page).getByRole('button', { name: 'Sarawak' })).toHaveAttribute('aria-pressed', 'true');

  // Choosing an excluded state is allowed, and brings the note back.
  await mapOf(page).getByRole('button', { name: 'Sabah, outside policy scope' }).click();
  await expect(mapOf(page).getByRole('button', { name: 'Sabah, outside policy scope' })).toHaveAttribute('aria-pressed', 'true');
  await expect(outsideNote(page)).toContainText('You can still include Sabah to investigate geographical exclusion');

  // Hover names the place; keyboard focus and Enter toggle it.
  await mapOf(page).getByRole('button', { name: 'Pahang, outside policy scope' }).hover();
  await expect(page.locator('[data-tooltip="PHG"]')).toContainText('Pahang');
  await mapOf(page).getByRole('button', { name: 'Johor, outside policy scope' }).focus();
  await page.keyboard.press('Enter');
  await expect(mapOf(page).getByRole('button', { name: 'Johor, outside policy scope' })).toHaveAttribute('aria-pressed', 'true');

  // The federal territory callouts.
  for (const name of ['Kuala Lumpur', 'Putrajaya', 'Labuan']) {
    const callout = page.getByRole('group', { name: 'Federal territories' }).getByRole('button', { name: `${name}, outside policy scope` });
    await callout.click();
    await expect(callout).toHaveAttribute('aria-pressed', 'true');
  }
  await expect(page.getByText('6 places selected', { exact: true })).toBeVisible();

  // Quick selections, then the searchable list.
  await page.getByRole('button', { name: 'East Malaysia', exact: true }).click();
  await expect(page.getByText('3 places selected', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Peninsular', exact: true }).click();
  await expect(page.getByText('13 places selected', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Clear', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Start simulation' })).toBeDisabled();
  await page.getByRole('searchbox', { name: 'Search states and territories' }).fill('sara');
  await expect(page.getByRole('checkbox')).toHaveCount(1);
  await page.getByRole('checkbox', { name: 'Sarawak' }).check();
  await expect(mapOf(page).getByRole('button', { name: 'Sarawak' })).toHaveAttribute('aria-pressed', 'true');

  await expectNoHorizontalOverflow(page);
  expect(server.refused, 'writes that would have reached the real API').toEqual([]);
});

test('profiles the chosen places from DOSM data, prioritised for the policy, with everything else behind View all', async ({ page }) => {
  const server = await openPopulation(page);
  const profile = profileOf(page);
  await expect(profile.getByText('Official DOSM statistics for Sarawak and Selangor')).toBeVisible();
  await expect(profile.locator('[data-figure="total_population"]')).toContainText('Added across 2 places');
  await expect(profile.locator('[data-figure="income_limit_share"]')).toContainText('Households earning RM5,000 or less a month');
  // SKAS uses the S Pay Global app, so digital access comes forward.
  await expect(profile.locator('[data-figure="internet_access"]')).toBeVisible();
  await expect(profile.getByText('From data')).toHaveCount(0);

  const viewAll = profile.getByText('View all demographic data');
  await expect(profile.getByText('Seniors, 60 and over')).toBeHidden();
  await viewAll.click();
  await expect(profile.getByText('Seniors, 60 and over')).toBeVisible();
  await expect(profile.getByText('Source: Department of Statistics Malaysia (DOSM), OpenDOSM data catalogue')).toBeVisible();
  await expect(profile.getByText(/^Reference years \d{4} to \d{4}$/)).toBeVisible();

  // Whole Malaysia reads DOSM's national figures.
  await page.getByRole('button', { name: 'Whole Malaysia', exact: true }).click();
  await expect(profile.getByText('Official DOSM statistics for all of Malaysia')).toBeVisible();
  await expect(profile.locator('[data-figure="total_population"]')).not.toContainText('Added across');
  expect(server.refused, 'writes that would have reached the real API').toEqual([]);
});

test('shows the two-engine simulation plan, its methodology, the custom-list plan, and the action bar', async ({ page }) => {
  const server = await openPopulation(page);
  // The action bar stays pinned to the foot of the window, as on Prepare, so Back and Start simulation are always in reach.
  await expect(page.getByRole('button', { name: 'Start simulation' })).toBeInViewport();
  await expect(page.getByRole('button', { name: 'Back', exact: true })).toBeInViewport();
  const plan = page.getByRole('region', { name: 'Simulation plan' });
  await expect(plan.locator('[data-engine="Statistical modelling"]')).toContainText('10,000 synthetic households');
  await expect(plan.locator('[data-engine="Statistical modelling"]')).toContainText('Powered by DOSM statistics');
  await expect(plan.locator('[data-engine="AI citizen simulation"]')).toContainText('100 detailed citizen journeys');
  await expect(plan.locator('[data-engine="AI citizen simulation"]')).toContainText('Powered by Amazon Bedrock');
  await expect(plan.getByText(/Neither is an observed real-world outcome\./)).toBeVisible();
  // The AI-usage notice was removed on purpose.
  await expect(plan.getByText(/Uses AI\./)).toHaveCount(0);

  await plan.getByText('How the simulation works').click();
  await expect(plan.getByText(/draws 10,000 synthetic household profiles from DOSM/)).toBeVisible();

  // Start simulation is described by the line saying when it was last tested, then by the simulation plan.
  const start = page.getByRole('button', { name: 'Start simulation' });
  await expect(start).toHaveAccessibleDescription(/Starting again replaces those results\..*Simulation plan/);

  // Upload custom population: the statistical model is skipped, and the privacy note is truthful.
  await page.getByRole('radio', { name: /Upload custom population/ }).click();
  await page.getByRole('button', { name: 'Switch to a custom population' }).click();
  await expect(plan.locator('[data-engine="Statistical modelling"]')).toHaveAttribute('data-skipped', 'true');
  await expect(plan.getByText('Only your uploaded rows are evaluated.', { exact: false })).toBeVisible();
  const privacy = page.getByRole('region', { name: 'How your list is handled' });
  await expect(privacy).toContainText('Stored with this policy check on the Civic Zero server');
  await expect(privacy).toContainText('Rows are never sent to the AI.');
  await expect(start).toBeDisabled();
  await expectNoHorizontalOverflow(page);

  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/projects/${EXAMPLE_ID}/prepare$`));
  expect(server.refused, 'writes that would have reached the real API').toEqual([]);
});

test('reflows to a 390 px phone with the map, territory buttons and list, and no sideways scroll', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const server = await openPopulation(page);
  await expect(mapOf(page)).toBeVisible();
  await expect(page.getByRole('group', { name: 'Federal territories' }).getByRole('button', { name: /Labuan/ })).toBeVisible();
  await mapOf(page).getByRole('button', { name: 'Sabah, outside policy scope' }).click();
  await expect(outsideNote(page)).toContainText('Selangor and Sabah are outside');
  await expect(page.getByRole('checkbox', { name: /Kedah/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Start simulation' })).toBeVisible();
  await expectNoHorizontalOverflow(page);
  expect(server.refused, 'writes that would have reached the real API').toEqual([]);
});
