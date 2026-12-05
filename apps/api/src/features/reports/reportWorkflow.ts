import { fail, ok, type AiCall, type Population, type Project, type Result, type StateData } from '@civic/core';
import { writeReport, type ReportFacts, type ReportText } from '../../services/ai/reportWriter.js';
import { loadDataPack } from '../../services/dataPackService.js';
import { findRunningJob, startJob, type JobListener } from '../../services/jobService.js';
import { appendAiCalls, loadProject, updateProject } from '../../services/projectStore.js';
import { buildFacts, plural, type ReportContext } from './reportFacts.js';
import { buildSections, type ReportSection } from './reportSections.js';

// The Report screen's work: build the 9 sections live from the project, and write the AI summary as a job. The AI sees
// only facts code built from the project: counts, issue titles, clause ids, versions, data source names, sign-off lines
// and the limits, never a citizen or the officer's notes. Every write goes through updateProject or appendAiCalls, so
// every billed AI call reaches the AI log.

export interface Report { sections: ReportSection[]; writtenAt?: string }

const REPORT_JOB = 'report';
const NO_RUN = 'Run the tests first.';
const STILL_WRITING = 'The summary is already being written. Wait for it to finish.';

/** Names a DOSM source by its table, as in "DOSM table hies_state_percentile (2024)". */
function tableName(source: string): string {
  return `DOSM table ${source.split('/').at(-1) ?? source}`;
}

/** Names the data behind the population: the officer's own list, or the DOSM tables of the picked states. */
function findDataSources(population: Population | undefined, states: StateData[]): string[] {
  if (population?.mode === 'private') return [`Your own list of ${plural(population.rowCount, 'person', 'people')}`];
  const picked = states.filter((state) => population?.states.includes(state.code));
  return [...new Set(picked.flatMap((state) => state.sources.map(tableName)))];
}

/** Reads what the report needs from the data pack; when it can't be read, states keep their codes and no table is named. */
async function loadContext(project: Project): Promise<ReportContext> {
  const pack = await loadDataPack();
  const states = pack.ok ? pack.data.states : [];
  return { dataSources: findDataSources(project.population, states), stateNames: Object.fromEntries(states.map((s) => [s.code, s.name])) };
}

/** Builds a project's report from the project as it is now; writtenAt is there only once the summary is written. */
export async function loadReport(projectId: string): Promise<Result<Report>> {
  const loaded = await loadProject(projectId);
  if (!loaded.ok) return loaded;
  const project = loaded.data;
  const sections = buildSections(project, await loadContext(project));
  return ok(project.report?.summary === undefined ? { sections } : { sections, writtenAt: project.report.at });
}

/** Keeps the AI summary and recommendations as the project's report, with a plain markdown copy, and adds the AI calls. */
function storeReport(project: Project, text: ReportText, calls: AiCall[]): Project {
  const bullets = text.recommendations.map((line) => `- ${line}`).join('\n');
  const markdown = bullets ? `${text.summary}\n\n${bullets}` : text.summary;
  const report = { markdown, at: new Date().toISOString(), summary: text.summary, recommendations: text.recommendations };
  return { ...project, report, aiLog: [...project.aiLog, ...calls] };
}

/** The report job: asks the AI for the summary and saves it, or ends with the plain reason it couldn't. */
async function reportJob(projectId: string, facts: ReportFacts, emit: JobListener): Promise<void> {
  emit({ type: 'progress', message: 'Writing the summary.' });
  const calls: AiCall[] = [];
  const written = await writeReport(facts, (call) => { calls.push(call); });
  if (!written.ok) {
    await appendAiCalls(projectId, calls); // spend is saved even when the summary fails
    return emit({ type: 'failed', message: written.error, kind: written.kind ?? 'unknown' });
  }
  const { data, call } = written.data;
  const saved = await updateProject(projectId, (project) => ok(storeReport(project, data, [...calls, call])));
  if (!saved.ok) return emit({ type: 'failed', message: saved.error, kind: saved.kind ?? 'unknown' });
  emit({ type: 'done', data: { writtenAt: saved.data.report?.at } });
}

/** Checks the project has been tested, then starts the job that writes the summary; gives its job id. */
export async function startReport(projectId: string): Promise<Result<string>> {
  const loaded = await loadProject(projectId);
  if (!loaded.ok) return loaded;
  if (loaded.data.runs.length === 0) return fail(NO_RUN, 'conflict');
  const facts = buildFacts(loaded.data, await loadContext(loaded.data));
  // Checked after the last await, so two presses at once can never start two report jobs.
  if (findRunningJob(projectId, REPORT_JOB)) return fail(STILL_WRITING, 'conflict');
  return ok(startJob(REPORT_JOB, projectId, (emit) => reportJob(projectId, facts, emit)));
}
