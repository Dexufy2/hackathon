import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fixtureModel, type Condition, type PolicyModel, type PolicyVersion, type Project } from '@civic/core';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { PublicEvidence } from './publicWorkflow.js';

// config reads CIVIC_DATA_DIR when first imported, so the app and store are imported after the env is stubbed.
let app: typeof import('../../app.js')['app'];
let store: typeof import('../../services/projectStore.js');
let dataDir: string;
let messyCsv: string;
const WEB_ORIGIN = 'http://localhost:5173';
const CONFIRMED_AT = '2026-12-05T00:00:00.000Z';
const MESSY_MAPPING = { pendapatan: 'householdIncome', boleh_guna_app: 'appAccess' };

beforeAll(async () => {
  dataDir = await mkdtemp(join(tmpdir(), 'civic-population-'));
  vi.stubEnv('CIVIC_DATA_DIR', dataDir);
  app = (await import('../../app.js')).app;
  store = await import('../../services/projectStore.js');
  messyCsv = await readFile(fileURLToPath(new URL('../../../fixtures/messy.csv', import.meta.url)), 'utf8');
});
afterAll(async () => {
  vi.unstubAllEnvs();
  await rm(dataDir, { recursive: true, force: true });
});

/** Builds a version of the policy, confirmed unless said otherwise. */
function version(model: PolicyModel, number = 1, confirmed = true): PolicyVersion {
  return { number, model, editedClauseIds: [], ...(confirmed ? { confirmedAt: CONFIRMED_AT } : {}) };
}

/** Creates a saved project holding the given policy versions. */
async function makeProject(versions: PolicyVersion[]): Promise<Project> {
  const created = await store.createProject('SKAS 2026');
  if (!created.ok) throw new Error(created.error);
  const project = { ...created.data, versions };
  await store.saveProject(project);
  return project;
}

/** Creates a project whose Appendix A reading, with its income limit below RM4,670, is confirmed. */
function makeConfirmedProject(): Promise<Project> {
  return makeProject([version(fixtureModel(['app']))]);
}

/** Loads a saved project or fails the test. */
async function reload(id: string): Promise<Project> {
  const loaded = await store.loadProject(id);
  if (!loaded.ok) throw new Error(loaded.error);
  return loaded.data;
}

/** Reads a project's saved file as text, to check what it holds. */
function readProjectFile(id: string): Promise<string> {
  return readFile(join(dataDir, 'projects', `${id}.json`), 'utf8');
}

/** Sends a JSON PUT from the web app to a population route. */
async function putJson(projectId: string, route: string, body: unknown): Promise<Response> {
  return app.request(`/api/projects/${projectId}/population/${route}`, {
    method: 'PUT', body: JSON.stringify(body), headers: { 'content-type': 'application/json', origin: WEB_ORIGIN },
  });
}

/** Sends a JSON POST from the web app to a population route. */
async function postJson(projectId: string, route: string, body: unknown): Promise<Response> {
  return app.request(`/api/projects/${projectId}/population/${route}`, {
    method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json', origin: WEB_ORIGIN },
  });
}

/** Uploads a CSV from the web app as the multipart `file` field. */
async function uploadCsv(projectId: string, content: string, name = 'people.csv'): Promise<Response> {
  const form = new FormData();
  form.append('file', new File([content], name, { type: 'text/csv' }));
  return app.request(`/api/projects/${projectId}/population/csv`, { method: 'POST', body: form, headers: { origin: WEB_ORIGIN } });
}

/** Builds CSV text with one income column and the given number of data rows. */
function csvWithRows(count: number): string {
  return `income\n${'3000\n'.repeat(count)}`;
}

describe('PUT /api/projects/:id/population/public', () => {
  it('returns Sarawak evidence with an income range for the confirmed limit', async () => {
    const { id } = await makeConfirmedProject();
    const res = await putJson(id, 'public', { states: ['SWK'] });
    expect(res.status).toBe(200);
    const body = (await res.json()) as PublicEvidence;
    expect(body.states[0]).toMatchObject({ code: 'SWK', shareBelow: { lowerPct: expect.any(Number), upperPct: expect.any(Number) } });
    expect(body.states[0]?.unknowns).toContain('How many of these households can use the app');
    expect(body).toEqual({
      incomeLimit: { op: '<', value: 4670 },
      relevantDomains: ['income_poverty', 'demographics', 'digital'],
      states: [{
        code: 'SWK', name: 'Sarawak',
        households: { year: 2024, count: 656300 },
        shareBelow: { lowerPct: 40, upperPct: 40 },
        householdsBelow: { lower: 262520, upper: 262520 },
        internetAccessPct: { year: 2025, value: 91.7 },
        sources: expect.arrayContaining([expect.stringContaining('hies_state_percentile')]),
        unknowns: ['How many of these households can use the app', 'How far people live from a counter'],
        domains: ['income_poverty', 'demographics', 'digital'],
        indicators: expect.arrayContaining([
          expect.objectContaining({
            domain: 'income_poverty',
            key: 'poverty_absolute',
            year: 2024,
            source: 'https://open.dosm.gov.my/data-catalogue/hh_poverty_state',
          }),
          expect.objectContaining({
            domain: 'digital',
            key: 'internet_access',
            year: 2025,
            source: 'https://open.dosm.gov.my/data-catalogue/hh_access_internet',
          }),
        ]),
      }],
    });
    expect((await reload(id)).population).toEqual({ mode: 'public', states: ['SWK'] });
  });

  it('selects dynamic policy domains and returns matching OpenDOSM indicators with source and year', async () => {
    const model = fixtureModel(['app']);
    model.clauses = [
      ...model.clauses,
      { id: '99', page: 2, text: 'Provides clinic and hospital subsidy to offset rising cost of living and inflation.' },
    ];
    const { id } = await makeProject([version(model)]);
    const res = await putJson(id, 'public', { states: ['SWK'] });
    expect(res.status).toBe(200);
    const body = (await res.json()) as PublicEvidence;
    expect(body.relevantDomains).toEqual(['income_poverty', 'demographics', 'inflation', 'digital', 'healthcare']);
    expect(body.states[0]?.domains).toEqual(body.relevantDomains);
    expect(body.states[0]?.indicators).toEqual(expect.arrayContaining([
      expect.objectContaining({
        domain: 'inflation',
        key: 'cpi_overall_yoy',
        year: expect.any(Number),
        source: 'https://open.dosm.gov.my/data-catalogue/cpi_state_inflation',
      }),
      expect.objectContaining({
        domain: 'healthcare',
        key: 'hospital_beds_per_10k',
        year: expect.any(Number),
        source: 'https://open.dosm.gov.my/data-catalogue/hospital_beds',
      }),
    ]));
  });

  it('refuses an empty state list', async () => {
    const { id } = await makeConfirmedProject();
    for (const body of [{ states: [] }, {}, { states: 'SWK' }]) {
      const res = await putJson(id, 'public', body);
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: 'Pick at least one state or territory.' });
    }
    expect((await reload(id)).population).toBeUndefined();
  });

  it('refuses a place that is not a state or territory', async () => {
    const { id } = await makeConfirmedProject();
    const res = await putJson(id, 'public', { states: ['SWK', 'XYZ'] });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'Unknown place: XYZ' });
  });

  it('asks for a confirmed policy reading first', async () => {
    const unread = await makeProject([]);
    const unconfirmed = await makeProject([version(fixtureModel(['app']), 1, false)]);
    for (const { id } of [unread, unconfirmed]) {
      const res = await putJson(id, 'public', { states: ['SWK'] });
      expect(res.status).toBe(409);
      expect(await res.json()).toEqual({ error: 'Confirm the policy reading first.' });
      expect((await reload(id)).population).toBeUndefined();
    }
  });

  it('reads the limit from the latest confirmed version and lists each state once', async () => {
    const draftLimit: Condition = { field: 'householdIncome', op: '<=', value: 3000 };
    const draft = fixtureModel(['app']);
    draft.rules = draft.rules.map((rule) => (rule.kind === 'eligibility' ? { ...rule, conditions: [draftLimit] } : rule));
    const { id } = await makeProject([version(fixtureModel(['app'])), version(draft, 2, false)]);
    const res = await putJson(id, 'public', { states: ['SWK', 'SBH', 'SWK'] });
    expect(res.status).toBe(200);
    const body = (await res.json()) as PublicEvidence;
    expect(body.incomeLimit).toEqual({ op: '<', value: 4670 });
    expect(body.states.map((state) => state.code)).toEqual(['SWK', 'SBH']);
    expect((await reload(id)).population).toEqual({ mode: 'public', states: ['SWK', 'SBH'] });
  });

  it('says when the policy sets no income limit', async () => {
    const model = fixtureModel(['app']);
    model.rules = model.rules.filter((rule) => rule.kind !== 'eligibility');
    const { id } = await makeProject([version(model)]);
    const res = await putJson(id, 'public', { states: ['SWK'] });
    expect(res.status).toBe(200);
    const body = (await res.json()) as PublicEvidence;
    expect(body.incomeLimit).toBeNull();
    expect(body.states[0]).toMatchObject({ shareBelow: null, householdsBelow: null, households: { year: 2024, count: 656300 } });
    expect(body.states[0]?.unknowns).toEqual([
      'How many of these households can use the app', 'How far people live from a counter', 'The policy sets no income limit',
    ]);
  });

  it('answers 404 for a project that does not exist', async () => {
    const res = await putJson('p-missing', 'public', { states: ['SWK'] });
    expect(res.status).toBe(404);
  });
});

describe('POST /api/projects/:id/population/csv', () => {
  it('reads the header row, guesses the mapping and previews the first five rows', async () => {
    const { id } = await makeConfirmedProject();
    const res = await uploadCsv(id, messyCsv, 'messy.csv');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      headers: ['pendapatan', 'boleh_guna_app'],
      guessedMapping: MESSY_MAPPING,
      preview: [['', 'Ya'], ['RM 4,200', 'Ya'], ['3900', 'Tidak'], ['RM3100', 'Tidak'], ['4669', 'ya']],
    });
    expect((await reload(id)).population).toBeUndefined();
    expect(await readProjectFile(id)).not.toContain('RM 4,200');
  });

  it('trims header cells, taking the first non-blank line as the header', async () => {
    const { id } = await makeConfirmedProject();
    const res = await uploadCsv(id, '\n,\n Gaji , Umur \n3000,40\n');
    expect(await res.json()).toMatchObject({ headers: ['Gaji', 'Umur'], guessedMapping: { Gaji: 'householdIncome', Umur: 'age' } });
  });

  it('refuses a request with no file', async () => {
    const { id } = await makeConfirmedProject();
    const res = await app.request(`/api/projects/${id}/population/csv`, { method: 'POST', body: new FormData(), headers: { origin: WEB_ORIGIN } });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'Please choose a CSV file to upload.' });
  });

  it('refuses a file whose name does not end in .csv, in any case', async () => {
    const { id } = await makeConfirmedProject();
    const refused = await uploadCsv(id, messyCsv, 'messy.txt');
    expect(refused.status).toBe(400);
    expect(await refused.json()).toEqual({ error: 'Please upload a CSV file.' });
    expect((await uploadCsv(id, messyCsv, 'MESSY.CSV')).status).toBe(200);
  });

  it('refuses a file over 4 MB with its own message, past the upload body limit', async () => {
    const { id } = await makeConfirmedProject();
    const res = await uploadCsv(id, `income\n${'1'.repeat(4 * 1024 * 1024)}\n`);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'This file is too large. The limit is 4 MB.' });
  });

  it('refuses more than 20,000 rows and accepts exactly 20,000, not counting blank lines', async () => {
    const { id } = await makeConfirmedProject();
    const refused = await uploadCsv(id, csvWithRows(20_001));
    expect(refused.status).toBe(400);
    expect(await refused.json()).toEqual({ error: 'This file has more than 20,000 rows. Please split it.' });
    expect((await uploadCsv(id, csvWithRows(20_000))).status).toBe(200);
    expect((await uploadCsv(id, `${csvWithRows(10_000)}\n,\n${'3000\n'.repeat(10_000)}\n\n`)).status).toBe(200);
  });

  it('refuses a file with no rows to test, counting a line of only commas as empty', async () => {
    const { id } = await makeConfirmedProject();
    for (const content of ['', '\n\n', 'income,age\n', 'income,age\n,\n , \n']) {
      const res = await uploadCsv(id, content);
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: 'This file has no rows to test.' });
    }
  });

  it('refuses a file with a quote mark that is not closed, naming the row, and keeps nothing', async () => {
    const { id } = await makeConfirmedProject();
    const files: [string, string][] = [
      ['pendapatan,nama\n3000,"Mat" Ali\n4000,Siti\n5000,Abu\n', 'Row 1'],
      ['pendapatan,umur\n3000,40\n"4000,50\n5000,60\n6000,70\n', 'Row 2'],
    ];
    for (const [content, line] of files) {
      const res = await uploadCsv(id, content);
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: `${line} has a quote mark that is not closed. Fix it in your spreadsheet and upload again.` });
    }
    expect((await putJson(id, 'private', { mapping: { pendapatan: 'householdIncome' } })).status).toBe(409);
  });

  it('reads every row of a file that mixes line endings', async () => {
    const { id } = await makeConfirmedProject();
    await uploadCsv(id, 'pendapatan,umur\r\n3000,40\n4000,50\n5000,60\r\n6000,70\r\n', 'mixed.csv');
    const res = await putJson(id, 'private', { mapping: { pendapatan: 'householdIncome', umur: 'age' } });
    expect(await res.json()).toEqual({ rowCount: 4, accepted: 4, rejected: [], missingByColumn: { pendapatan: 0, umur: 0 } });
  });

  it('answers 404 and keeps nothing for a project that does not exist', async () => {
    const res = await uploadCsv('p-missing', messyCsv);
    expect(res.status).toBe(404);
    expect(existsSync(join(dataDir, 'uploads', 'p-missing.json'))).toBe(false);
  });
});

describe('PUT /api/projects/:id/population/private', () => {
  it('lists rejected CSV rows with row numbers', async () => {
    const { id } = await makeConfirmedProject();
    await uploadCsv(id, messyCsv, 'messy.csv');
    const res = await putJson(id, 'private', { mapping: MESSY_MAPPING });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      rowCount: 7, accepted: 6,
      rejected: [{ row: 1, reason: 'Household income is empty' }],
      missingByColumn: { pendapatan: 1, boleh_guna_app: 1 },
    });
    expect((await reload(id)).population).toEqual({ mode: 'private', fileName: 'messy.csv', rowCount: 7, mapping: MESSY_MAPPING });
    expect(await readProjectFile(id)).not.toContain('RM 4,200');
  });

  it('asks for a CSV upload first', async () => {
    const { id } = await makeConfirmedProject();
    const res = await putJson(id, 'private', { mapping: MESSY_MAPPING });
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'Upload a CSV file first.' });
  });

  it('refuses a column the file does not have', async () => {
    const { id } = await makeConfirmedProject();
    await uploadCsv(id, messyCsv, 'messy.csv');
    const res = await putJson(id, 'private', { mapping: { ...MESSY_MAPPING, umur: 'age' } });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'This file has no column called "umur".' });
  });

  it('refuses a column mapped to something that is not a fact, or no mapping at all', async () => {
    const { id } = await makeConfirmedProject();
    await uploadCsv(id, messyCsv, 'messy.csv');
    const res = await putJson(id, 'private', { mapping: { pendapatan: 'householdIncome', boleh_guna_app: 'phone' } });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'Choose what the column "boleh_guna_app" holds.' });
    const shapeless = await putJson(id, 'private', { mapping: 'pendapatan' });
    expect(shapeless.status).toBe(400);
    expect(await shapeless.json()).toEqual({ error: 'Choose what each column holds.' });
  });

  it('asks for the household income column', async () => {
    const { id } = await makeConfirmedProject();
    await uploadCsv(id, messyCsv, 'messy.csv');
    const res = await putJson(id, 'private', { mapping: { boleh_guna_app: 'appAccess' } });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'Pick the column that holds household income.' });
    expect((await reload(id)).population).toBeUndefined();
  });

  it('refuses to save when 0 rows can be used, while check still returns 200 with accepted 0', async () => {
    const { id } = await makeConfirmedProject();
    await uploadCsv(id, messyCsv, 'messy.csv');
    const badMapping = { boleh_guna_app: 'householdIncome' };
    const checked = await postJson(id, 'private/check', { mapping: badMapping });
    expect(checked.status).toBe(200);
    expect(await checked.json()).toMatchObject({ rowCount: 7, accepted: 0 });
    const saved = await putJson(id, 'private', { mapping: badMapping });
    expect(saved.status).toBe(400);
    expect(await saved.json()).toEqual({ error: 'None of these rows can be used. Check what each column holds.' });
    expect((await reload(id)).population).toBeUndefined();
  });

  it('keeps each row number matching its data line when blank lines sit between rows', async () => {
    const { id } = await makeConfirmedProject();
    const upload = await uploadCsv(id, 'Gaji,Umur\n3000,40\n\n4000,abc\n,\n5000,\n\n', 'gaps.csv');
    expect(await upload.json()).toMatchObject({ preview: [['3000', '40'], [''], ['4000', 'abc'], ['', ''], ['5000', '']] });
    const res = await putJson(id, 'private', { mapping: { Gaji: 'householdIncome', Umur: 'age' } });
    expect(await res.json()).toEqual({
      rowCount: 3, accepted: 2,
      rejected: [{ row: 3, reason: 'Age "abc" can\'t be read' }],
      missingByColumn: { Gaji: 0, Umur: 1 },
    });
    expect((await reload(id)).population).toMatchObject({ mode: 'private', fileName: 'gaps.csv', rowCount: 3 });
  });

  it('clears a saved private population when a new file is uploaded, so the new file is mapped again', async () => {
    const { id } = await makeConfirmedProject();
    await uploadCsv(id, messyCsv, 'messy.csv');
    expect((await putJson(id, 'private', { mapping: MESSY_MAPPING })).status).toBe(200);
    expect((await uploadCsv(id, 'Gaji,Umur\n3000,40\n', 'second.csv')).status).toBe(200);
    expect((await reload(id)).population).toBeUndefined();
    const stale = await putJson(id, 'private', { mapping: MESSY_MAPPING });
    expect(stale.status).toBe(400);
    expect(await stale.json()).toEqual({ error: 'This file has no column called "pendapatan".' });
    const res = await putJson(id, 'private', { mapping: { Gaji: 'householdIncome' } });
    expect(await res.json()).toMatchObject({ rowCount: 1, accepted: 1 });
    expect((await reload(id)).population).toEqual({ mode: 'private', fileName: 'second.csv', rowCount: 1, mapping: { Gaji: 'householdIncome' } });
  });

  it('replaces the stored rows when a file is uploaded again, leaving a public population as it was', async () => {
    const { id } = await makeConfirmedProject();
    await putJson(id, 'public', { states: ['SWK'] });
    await uploadCsv(id, messyCsv, 'messy.csv');
    await uploadCsv(id, 'Gaji,Umur\n3000,40\n4000,\n', 'second.csv');
    expect((await reload(id)).population).toEqual({ mode: 'public', states: ['SWK'] });
    const stale = await putJson(id, 'private', { mapping: MESSY_MAPPING });
    expect(await stale.json()).toEqual({ error: 'This file has no column called "pendapatan".' });
    const res = await putJson(id, 'private', { mapping: { Gaji: 'householdIncome', Umur: 'age' } });
    expect(await res.json()).toEqual({ rowCount: 2, accepted: 2, rejected: [], missingByColumn: { Gaji: 0, Umur: 1 } });
    expect((await reload(id)).population).toMatchObject({ mode: 'private', fileName: 'second.csv', rowCount: 2 });
  });

  it('reports a damaged upload file', async () => {
    const { id } = await makeConfirmedProject();
    await mkdir(join(dataDir, 'uploads'), { recursive: true });
    await writeFile(join(dataDir, 'uploads', `${id}.json`), '{"rows": "not rows"}', 'utf8');
    const res = await putJson(id, 'private', { mapping: MESSY_MAPPING });
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'This uploaded file is damaged. Please upload it again.' });
  });

  it('answers 404 for a project that does not exist', async () => {
    const res = await putJson('p-missing', 'private', { mapping: MESSY_MAPPING });
    expect(res.status).toBe(404);
  });
});

describe('POST /api/projects/:id/population/private/check', () => {
  it('answers with the same summary as saving would, and saves nothing', async () => {
    const { id } = await makeConfirmedProject();
    await uploadCsv(id, messyCsv, 'messy.csv');
    const before = await readProjectFile(id);
    const res = await postJson(id, 'private/check', { mapping: MESSY_MAPPING });
    expect(res.status).toBe(200);
    const summary = await res.json();
    expect(summary).toEqual({
      rowCount: 7, accepted: 6,
      rejected: [{ row: 1, reason: 'Household income is empty' }],
      missingByColumn: { pendapatan: 1, boleh_guna_app: 1 },
    });
    expect(await readProjectFile(id)).toBe(before);
    expect((await reload(id)).population).toBeUndefined();
    expect(await (await putJson(id, 'private', { mapping: MESSY_MAPPING })).json()).toEqual(summary);
  });

  it('leaves a saved private list and its mapping as they were', async () => {
    const { id } = await makeConfirmedProject();
    await uploadCsv(id, messyCsv, 'messy.csv');
    await putJson(id, 'private', { mapping: MESSY_MAPPING });
    const res = await postJson(id, 'private/check', { mapping: { pendapatan: 'householdIncome' } });
    expect(await res.json()).toMatchObject({ rowCount: 7, accepted: 6, missingByColumn: { pendapatan: 1 } });
    expect((await reload(id)).population).toEqual({ mode: 'private', fileName: 'messy.csv', rowCount: 7, mapping: MESSY_MAPPING });
  });

  it('leaves a saved public population as it was', async () => {
    const { id } = await makeConfirmedProject();
    await putJson(id, 'public', { states: ['SWK'] });
    await uploadCsv(id, messyCsv, 'messy.csv');
    expect((await postJson(id, 'private/check', { mapping: MESSY_MAPPING })).status).toBe(200);
    expect((await reload(id)).population).toEqual({ mode: 'public', states: ['SWK'] });
  });

  it('refuses what saving refuses, in the same words', async () => {
    const { id } = await makeConfirmedProject();
    const noUpload = await postJson(id, 'private/check', { mapping: MESSY_MAPPING });
    expect(noUpload.status).toBe(409);
    expect(await noUpload.json()).toEqual({ error: 'Upload a CSV file first.' });
    await uploadCsv(id, messyCsv, 'messy.csv');
    const noIncome = await postJson(id, 'private/check', { mapping: { boleh_guna_app: 'appAccess' } });
    expect(noIncome.status).toBe(400);
    expect(await noIncome.json()).toEqual({ error: 'Pick the column that holds household income.' });
    const shapeless = await postJson(id, 'private/check', { mapping: 'pendapatan' });
    expect(await shapeless.json()).toEqual({ error: 'Choose what each column holds.' });
    expect((await postJson('p-missing', 'private/check', { mapping: MESSY_MAPPING })).status).toBe(404);
  });
});
