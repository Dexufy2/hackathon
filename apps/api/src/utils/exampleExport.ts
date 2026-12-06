import { fail, ok, type Project, type Result } from '@civic/core';

// Readies a live project for the committed example: refuses projects that hold private CSV data, and keeps only
// the base name of any uploaded file, never the folder it came from on the officer's computer.

const PRIVATE_REFUSED = 'Cannot export a project with private CSV data to the committed example.';

/** Keeps the last part of a path, split on either slash, so Windows and POSIX paths both lose their folders. */
function baseName(path: string): string {
  return path.split(/[\\/]/).at(-1) ?? path;
}

/** Copies a project with its PDF name and a private population's file name cut down to their base names. */
export function stripLocalPaths(project: Project): Project {
  const copy: Project = { ...project };
  if (project.pdfName !== undefined) copy.pdfName = baseName(project.pdfName);
  if (project.population?.mode === 'private') copy.population = { ...project.population, fileName: baseName(project.population.fileName) };
  return copy;
}

/** Refuses a project backed by private CSV data, then returns a path-stripped copy safe to commit as an example. */
export function prepareExampleExport(project: Project): Result<Project> {
  if (project.population?.mode === 'private' || project.suite.some((citizen) => citizen.origin === 'private_row')) {
    return fail(PRIVATE_REFUSED, 'private_data');
  }
  return ok(stripLocalPaths(project));
}
