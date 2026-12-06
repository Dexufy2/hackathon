import { saveExampleTemplate } from '../src/services/exampleStore.js';
import { loadProject } from '../src/services/projectStore.js';
import { prepareExampleExport } from '../src/utils/exampleExport.js';

// Copies a live project over the committed SKAS 2026 example, keeping only the base name of any uploaded file.
// Refuses projects that use a private CSV population or private-row citizens so real household data is never committed.
// Run from the repo root: npx tsx apps/api/scripts/exportExample.ts <projectId>

/** Exports one saved project to the example fixture; returns false and says why when it can't. */
async function exportExample(projectId: string | undefined): Promise<boolean> {
  if (!projectId) {
    console.log('Give the id of the project to export: npx tsx apps/api/scripts/exportExample.ts <projectId>');
    return false;
  }
  const loaded = await loadProject(projectId);
  if (!loaded.ok) {
    console.log(`Could not read project ${projectId}: ${loaded.error}`);
    return false;
  }
  const prepared = prepareExampleExport(loaded.data);
  if (!prepared.ok) {
    console.log(`Could not export ${projectId}: ${prepared.error}`);
    return false;
  }
  const saved = await saveExampleTemplate(prepared.data);
  console.log(saved.ok ? `Exported ${projectId} to apps/api/fixtures/skas-2026/project.json.` : `Could not write the example: ${saved.error}`);
  return saved.ok;
}

if (!(await exportExample(process.argv[2]))) process.exitCode = 1;
