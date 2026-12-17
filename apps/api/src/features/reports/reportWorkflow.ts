import { z } from 'zod';
import { queueWork, runningJob } from '../../services/workQueue.js';
import {
  REPORT_LANGUAGES, computeImpactDelta, computePopulationImpact, confirmedModel, extractStateIndicators, fail, ok, selectRelevantDomains,
  type AiCall, type ImpactDelta, type Population, type PopulationImpact, type Project, type ReportLanguage, type Result,
  type SavedReport, type StateData,
} from '@civic/core';
import { writeReport, type ReportFacts, type ReportStateIndicator, type ReportText } from '../../services/ai/reportWriter.js';
import { loadDataPack } from '../../services/dataPackService.js';
import { type JobListener } from '../../services/jobService.js';
import { appendAiCalls, loadProject, updateProject } from '../../services/projectStore.js';
import { buildFacts, hashFacts, plural, type ReportContext } from './reportFacts.js';
import { buildSections, type ReportSection } from './reportSections.js';

// The Report screen's work: build the 9 sections live from the project, and write the AI summary as a job. The AI sees
// only facts code built from the project: counts, issue titles, clause ids, versions, data source names, sign-off lines
// and the limits, never a citizen or the officer's notes. Every write goes through updateProject or appendAiCalls, so
// every billed AI call reaches the AI log. The saved summary keeps a hash of its facts, so a later change shows it is stale.
// The summary can be written in English or Bahasa Malaysia; each language keeps its own saved summary (report and
// reportMs), so switching language reuses one already written and never shows the other language's text. Every other
// section is built by code from the same facts in both languages, so their numbers never differ.

export interface Report {
  sections: ReportSection[];
  writtenAt?: string;
  stale: boolean;
  populationImpact?: PopulationImpact;
  impactDelta?: ImpactDelta;
}
interface Written { text: ReportText; calls: AiCall[]; factsHash: string }

const REPORT_JOB = 'report';
// The testRuns feature's job kinds (testRuns/testJobs.ts): a full test run and a discovery round, which also saves a run.
// A feature never imports a sibling, so they are named here.
const TEST_JOBS = ['run', 'discover'];
const NO_RUN = 'Run the tests first.';
const WAIT_FOR_RUN = 'Wait for the test run to finish.';
const STILL_WRITING = 'The summary is already being written. Wait for it to finish.';
const BAD_LANGUAGE = 'Choose English (en) or Bahasa Malaysia (ms) for the report.';

// The report's language, from the GET query or the POST body; left out, it is English, as before languages existed.
const LanguageSchema = z.enum(REPORT_LANGUAGES).default('en');
const WriteBodySchema = z.object({ language: LanguageSchema }).nullish();

/** Reads the report's language from a query value: "en", "ms" or nothing (English); anything else is refused. */
export function readLanguage(value: unknown): Result<ReportLanguage> {
  const parsed = LanguageSchema.safeParse(value);
  return parsed.success ? ok(parsed.data) : fail(BAD_LANGUAGE, 'invalid_input');
}

/** Reads the language from POST /report's JSON body, which may be empty (English); anything else is refused. */
export function readWriteBody(body: unknown): Result<ReportLanguage> {
  const parsed = WriteBodySchema.safeParse(body);
  return parsed.success ? ok(parsed.data?.language ?? 'en') : fail(BAD_LANGUAGE, 'invalid_input');
}

/** The summary saved in one language; the other language's summary is never given in its place. */
export function savedReport(project: Project, language: ReportLanguage): SavedReport | undefined {
  return language === 'ms' ? project.reportMs : project.report;
}

/** Names a DOSM source by its table, as in "DOSM table hies_state_percentile (2024)". */
function tableName(source: string): string {
  return `DOSM table ${source.split('/').at(-1) ?? source}`;
}

/** Names a dynamic indicator's DOSM table with its year, as in "DOSM table hh_poverty_state (2024)". */
function indicatorTableName(source: string, year: number): string {
  const base = tableName(source);
  return /\(\d{4}\)$/.test(base) ? base : `${base} (${year})`;
}

/** Names the data behind the population: the officer's own list, or the DOSM tables of the picked states. */
function findDataSources(population: Population | undefined, states: StateData[]): string[] {
  if (population?.mode === 'private') return [`Your own list of ${plural(population.rowCount, 'person', 'people')}`];
  const picked = states.filter((state) => population?.states.includes(state.code));
  return [...new Set(picked.flatMap((state) => state.sources.map(tableName)))];
}

/** Resolves the Before vs. After impact delta from saved retest/run data or two runs on different versions. */
function resolveImpactDelta(project: Project, latestImpact: PopulationImpact | undefined): ImpactDelta | undefined {
  const latestRun = project.runs.at(-1);
  const saved = project.retests.at(-1)?.impactDelta ?? latestRun?.impactDelta;
  if (saved) return saved;
  if (!latestRun || !latestImpact) return undefined;
  const beforeRun = [...project.runs].slice(0, -1).reverse().find(
    (run) => run.version !== latestRun.version && run.populationImpact !== undefined,
  );
  if (!beforeRun?.populationImpact) return undefined;
  return computeImpactDelta(beforeRun.populationImpact, latestImpact, beforeRun.version, latestRun.version);
}

/** The retest's version-2 population figures, when that retest is newer than the last run (as Results reads them). */
function retestImpactAfterLastRun(project: Project): PopulationImpact | undefined {
  const retest = project.retests.at(-1);
  const latestRun = project.runs.at(-1);
  if (!retest?.impacts || !latestRun || retest.toVersion <= latestRun.version) return undefined;
  return retest.impacts.after.impact;
}

/** Reads what the report needs from the data pack; when it can't be read, states keep their codes and no table is named. */
async function loadContext(project: Project): Promise<ReportContext> {
  const pack = await loadDataPack();
  const states = pack.ok ? pack.data.states : [];
  const baseSources = findDataSources(project.population, states);
  const stateNames = Object.fromEntries(states.map((s) => [s.code, s.name]));
  const population = project.population;
  if (population?.mode !== 'public') {
    return { dataSources: baseSources, stateNames };
  }

  const latestRun = project.runs.at(-1);
  const hasStratified = project.suite.some((citizen) => citizen.origin === 'stratified');
  const populationImpact = retestImpactAfterLastRun(project) ?? latestRun?.populationImpact ?? (
    hasStratified && pack.ok && latestRun
      ? computePopulationImpact({
        dataPack: pack.data,
        citizens: project.suite,
        journeys: latestRun.journeys,
        states: population.states,
      }) ?? undefined
      : undefined
  );
  const impactDelta = resolveImpactDelta(project, populationImpact);

  const model = confirmedModel(project.versions);
  if (!model) {
    return {
      dataSources: baseSources,
      stateNames,
      ...(populationImpact ? { populationImpact } : {}),
      ...(impactDelta ? { impactDelta } : {}),
    };
  }
  const domains = selectRelevantDomains(model);
  const picked = states.filter((state) => population.states.includes(state.code));
  const stateIndicators: ReportStateIndicator[] = picked.flatMap((state) =>
    extractStateIndicators(state, domains).map((ind) => ({
      state: state.name,
      domain: ind.domain,
      label: ind.label,
      value: ind.formattedValue,
      year: ind.year,
      source: ind.source,
    })),
  );
  const indicatorSources = stateIndicators.map((ind) => indicatorTableName(ind.source, ind.year));
  return {
    dataSources: stateIndicators.length > 0 ? [...new Set([...baseSources, ...indicatorSources])] : baseSources,
    stateNames,
    ...(stateIndicators.length > 0 ? { stateIndicators } : {}),
    ...(populationImpact ? { populationImpact } : {}),
    ...(impactDelta ? { impactDelta } : {}),
  };
}

/** Builds a project's report as it is now, with the summary saved in the given language. Once that summary is written it
 * carries writtenAt, and stale says whether the facts it was written from have changed since; a summary saved without a
 * hash can't be checked, so it reads as stale. */
export async function loadReport(projectId: string, language: ReportLanguage = 'en'): Promise<Result<Report>> {
  const loaded = await loadProject(projectId);
  if (!loaded.ok) return loaded;
  const project = loaded.data;
  const context = await loadContext(project);
  const report = savedReport(project, language);
  const sections = buildSections(project, context, report);
  const impactFields = {
    ...(context.populationImpact ? { populationImpact: context.populationImpact } : {}),
    ...(context.impactDelta ? { impactDelta: context.impactDelta } : {}),
  };
  if (report?.summary === undefined) return ok({ sections, stale: false, ...impactFields });
  return ok({
    sections,
    writtenAt: report.at,
    stale: report.factsHash !== hashFacts(buildFacts(project, context)),
    ...impactFields,
  });
}

/** Keeps the AI summary and recommendations as the project's report in their language, with a plain markdown copy and
 * the hash of the facts they were written from, and adds the AI calls. The other language's summary is left alone. */
function storeReport(project: Project, { text, calls, factsHash }: Written, language: ReportLanguage): Project {
  const bullets = text.recommendations.map((line) => `- ${line}`).join('\n');
  const markdown = bullets ? `${text.summary}\n\n${bullets}` : text.summary;
  const report: SavedReport = { markdown, at: new Date().toISOString(), summary: text.summary, recommendations: text.recommendations, factsHash };
  const field = language === 'ms' ? { reportMs: report } : { report };
  return { ...project, ...field, aiLog: [...project.aiLog, ...calls] };
}

/** The report job's input; a job queued before languages existed has none and is English. */
export interface ReportJobInput { projectId: string; facts: ReportFacts; language?: ReportLanguage }

/** The report job: asks the AI for the summary in the job's language and saves it, or ends with the plain reason it
 * couldn't. */
export async function reportJob({ projectId, facts, language = 'en' }: ReportJobInput, emit: JobListener): Promise<void> {
  emit({ type: 'progress', message: 'Writing the summary.' });
  const calls: AiCall[] = [];
  const written = await writeReport(facts, (call) => { calls.push(call); }, language);
  if (!written.ok) {
    await appendAiCalls(projectId, calls); // spend is saved even when the summary fails
    return emit({ type: 'failed', message: written.error, kind: written.kind ?? 'unknown' });
  }
  const { data, call } = written.data;
  const done: Written = { text: data, calls: [...calls, call], factsHash: hashFacts(facts) };
  const saved = await updateProject(projectId, (project) => ok(storeReport(project, done, language)));
  if (!saved.ok) return emit({ type: 'failed', message: saved.error, kind: saved.kind ?? 'unknown' });
  emit({ type: 'done', data: { writtenAt: savedReport(saved.data, language)?.at, language } });
}

/** Says why no summary may be written now: a test run still going, nobody tested yet, or a summary already being
 * written; nothing means one may. */
async function whyNotWrite(project: Project): Promise<Result<never> | undefined> {
  if ((await Promise.all(TEST_JOBS.map((kind) => runningJob(project.id, kind)))).some(Boolean)) return fail(WAIT_FOR_RUN, 'conflict');
  if ((project.runs.at(-1)?.journeys.length ?? 0) === 0) return fail(NO_RUN, 'conflict');
  return await runningJob(project.id, REPORT_JOB) ? fail(STILL_WRITING, 'conflict') : undefined;
}

/** Checks the project's tests are finished, then starts the job that writes the summary in the given language; gives its
 * job id. */
export async function startReport(projectId: string, language: ReportLanguage = 'en'): Promise<Result<string>> {
  const loaded = await loadProject(projectId);
  if (!loaded.ok) return loaded;
  const facts = buildFacts(loaded.data, await loadContext(loaded.data));
  // Checked after the last await, so neither a test run nor a second press can start in between.
  const refused = await whyNotWrite(loaded.data);
  if (refused) return refused;
  const input: ReportJobInput = { projectId, facts, language };
  return queueWork(REPORT_JOB, projectId, input, reportJob);
}
