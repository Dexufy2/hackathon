import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { fail, ok, type Project, type Result } from '@civic/core';
import { failFromError } from '../utils/errorParser.js';
import { writeFileAtomic } from './atomicFile.js';

// The committed SKAS 2026 example: one whole project kept as JSON beside the policy it is about. The scripts write it;
// the example route copies it into a new project, so the example opens with no AI call.

const EXAMPLE_PATH = fileURLToPath(new URL('../../fixtures/skas-2026/project.json', import.meta.url));
const DAMAGED = 'The example project file is damaged.';
const LISTS = ['versions', 'suite', 'runs', 'issues', 'retests', 'aiLog', 'approvals'] as const;

/** Checks the example has a project's name fields and every list a project screen reads. */
function hasExampleShape(value: unknown): value is Project {
  if (typeof value !== 'object' || value === null) return false;
  const p = value as Record<string, unknown>;
  return typeof p.id === 'string' && typeof p.name === 'string' && LISTS.every((key) => Array.isArray(p[key]));
}

/** Parses the example's text; text that is not JSON or not project-shaped reads as damaged. */
function parseExample(text: string): Result<Project> {
  try {
    const value: unknown = JSON.parse(text);
    return hasExampleShape(value) ? ok(value) : fail(DAMAGED, 'damaged');
  } catch {
    return fail(DAMAGED, 'damaged');
  }
}

/** Reads the committed example project, a fresh copy on every call. */
export async function loadExampleTemplate(): Promise<Result<Project>> {
  try {
    return parseExample(await readFile(EXAMPLE_PATH, 'utf8'));
  } catch (cause) {
    return failFromError(cause);
  }
}

/** Writes a project over the committed example, through a temp file and a rename. */
export async function saveExampleTemplate(project: Project): Promise<Result<true>> {
  return writeFileAtomic(EXAMPLE_PATH, `${JSON.stringify(project, null, 2)}\n`);
}
