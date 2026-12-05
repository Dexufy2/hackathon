import type { Project } from '@civic/core';

// Readies a live project for the committed example: an uploaded file keeps only its base name, never the folder it
// came from on the officer's computer.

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
