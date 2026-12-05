import { randomUUID } from 'node:crypto';
import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fail, ok, type AiCall, type Project, type Result } from '@civic/core';
import { config } from '../config/env.js';
import { failFromError } from '../utils/errorParser.js';

// Saved projects: one JSON file per project in `${dataDir}/projects`, written through a temp file and a rename.

export type ProjectSummary = Pick<Project, 'id' | 'name' | 'createdAt' | 'isExample'>;
export type ProjectChange = (project: Project) => Result<Project>;

// The last queued update per project id; each new update waits for it.
const updateQueues = new Map<string, Promise<unknown>>();
const SAFE_ID = /^[A-Za-z0-9_-]+$/;
const NOT_FOUND = 'This project no longer exists.';
const DAMAGED = 'This project file is damaged.';
const BUSY_CODES = new Set(['EPERM', 'EACCES', 'EBUSY']);

/** Returns the folder that holds every project file. */
function projectsDir(): string {
  return join(config.dataDir, 'projects');
}

/** Reads the error code of a failed file call, such as 'ENOENT'. */
function errorCodeOf(cause: unknown): string {
  return (cause as { code?: string } | null)?.code ?? '';
}

/** Moves the temp file over the project file, retrying briefly while Windows holds the target open. */
async function replaceFile(from: string, to: string, retriesLeft = 4): Promise<void> {
  try {
    await rename(from, to);
  } catch (cause) {
    if (retriesLeft === 0 || !BUSY_CODES.has(errorCodeOf(cause))) throw cause;
    await sleep(50);
    await replaceFile(from, to, retriesLeft - 1);
  }
}

/** Checks the fields a project list relies on, so a damaged file can never break the list. */
function hasProjectShape(value: unknown): value is Project {
  if (typeof value !== 'object' || value === null) return false;
  const p = value as Record<string, unknown>;
  return typeof p.id === 'string' && typeof p.name === 'string' && typeof p.createdAt === 'string' && typeof p.isExample === 'boolean';
}

/** Parses a project file's text; text that is not JSON or not project-shaped reads as damaged. */
function parseProject(text: string): Result<Project> {
  try {
    const value: unknown = JSON.parse(text);
    return hasProjectShape(value) ? ok(value) : fail(DAMAGED, 'damaged');
  } catch {
    return fail(DAMAGED, 'damaged');
  }
}

/** Reads one project by id; an unknown id, or one that could leave the data folder, reads as not found. */
export async function loadProject(id: string): Promise<Result<Project>> {
  if (!SAFE_ID.test(id)) return fail(NOT_FOUND, 'not_found');
  try {
    return parseProject(await readFile(join(projectsDir(), `${id}.json`), 'utf8'));
  } catch (cause) {
    if (errorCodeOf(cause) === 'ENOENT') return fail(NOT_FOUND, 'not_found');
    return failFromError(cause);
  }
}

/** Writes a project to a temp file in the same folder, then renames it, so a crash never leaves half a file. */
export async function saveProject(p: Project): Promise<Result<true>> {
  if (!SAFE_ID.test(p.id)) return fail(NOT_FOUND, 'not_found');
  const temp = join(projectsDir(), `.${p.id}.${randomUUID()}.tmp`);
  try {
    await mkdir(projectsDir(), { recursive: true });
    await writeFile(temp, JSON.stringify(p, null, 2), 'utf8');
    await replaceFile(temp, join(projectsDir(), `${p.id}.json`));
    return ok(true);
  } catch (cause) {
    await rm(temp, { force: true }).catch(() => undefined);
    return failFromError(cause);
  }
}

/** Loads a project, applies a change and saves the result; a failed or throwing change saves nothing. */
async function changeAndSave(id: string, change: ProjectChange): Promise<Result<Project>> {
  try {
    const loaded = await loadProject(id);
    if (!loaded.ok) return loaded;
    const changed = change(loaded.data);
    if (!changed.ok) return changed;
    const saved = await saveProject(changed.data);
    return saved.ok ? changed : saved;
  } catch (cause) {
    return failFromError(cause);
  }
}

/**
 * Changes one project through a per-project queue, so load → change → save never interleaves with another write
 * to it in this process. change gets a fresh copy it may edit in place, and returns the new project or a fail
 * Result, which saves nothing. Never throws.
 */
export function updateProject(id: string, change: ProjectChange): Promise<Result<Project>> {
  const run = (): Promise<Result<Project>> => changeAndSave(id, change);
  const current = (updateQueues.get(id) ?? Promise.resolve()).then(run, run);
  updateQueues.set(id, current);
  void current.then(() => { if (updateQueues.get(id) === current) updateQueues.delete(id); });
  return current;
}

/** Appends AI calls to a project's AI log through the queue, so spend is saved whatever else happens. */
export async function appendAiCalls(id: string, calls: AiCall[]): Promise<Result<true>> {
  if (calls.length === 0) return ok(true);
  const updated = await updateProject(id, (project) => ok({ ...project, aiLog: [...project.aiLog, ...calls] }));
  return updated.ok ? ok(true) : updated;
}

/** Creates and saves an empty project with a fresh id. */
export async function createProject(name: string): Promise<Result<Project>> {
  const trimmed = name.trim();
  if (!trimmed) return fail('Give the project a name.', 'invalid_input');
  const project: Project = {
    id: `p-${randomUUID().slice(0, 8)}`, name: trimmed, createdAt: new Date().toISOString(), isExample: false,
    versions: [], suite: [], runs: [], issues: [], retests: [], aiLog: [], approvals: [],
  };
  const saved = await saveProject(project);
  return saved.ok ? ok(project) : saved;
}

/** Lists every saved project as a summary, newest first; damaged files are skipped. */
export async function listProjects(): Promise<Result<ProjectSummary[]>> {
  try {
    const files = (await readdir(projectsDir())).filter((f) => f.endsWith('.json'));
    const loaded = await Promise.all(files.map((f) => loadProject(f.slice(0, -'.json'.length))));
    const summaries = loaded.flatMap((r) => (r.ok ? [toSummary(r.data)] : []));
    return ok(summaries.sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
  } catch (cause) {
    if (errorCodeOf(cause) === 'ENOENT') return ok([]);
    return failFromError(cause);
  }
}

/** Keeps only the fields a project list shows. */
function toSummary(p: Project): ProjectSummary {
  return { id: p.id, name: p.name, createdAt: p.createdAt, isExample: p.isExample };
}
