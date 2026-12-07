import { useState } from 'react';
import { useNavigate } from 'react-router';
import { ok, type Project, type Result } from '@civic/core';
import { homeWords } from '@constants/copy';
import type { ProjectSummary } from '@domain/projects';
import { uploadPolicy } from '@services/policyApi';
import { createExampleProject, createProject, listProjects } from '@services/projectApi';

// Home's two ways to start: a dropped policy PDF becomes a new project whose reading starts at once, and Prepare opens
// to follow it (the job's id goes along in the address, since the project holds none until the reading is done); or
// the SKAS 2026 example opens at its current step. A file the API itself refuses, such as a scan, still opens Prepare,
// which shows why and offers "Choose another file"; any other failure, such as the app not answering, stays on Home.
// The example is made only once: a later press opens the one already there.

interface StartTestState {
  /** The file being uploaded, while it is. */
  uploading?: string;
  /** Why the upload couldn't start, such as the server being unreachable. */
  uploadError?: string;
  /** Why the example couldn't open. */
  exampleError?: string;
  openingExample: boolean;
  upload: (file: File) => Promise<void>;
  openExample: () => Promise<void>;
}

/** Names a project after its policy file: the file name without ".pdf", ".docx", ".txt", or ".md", or the whole name if that leaves nothing. */
function projectNameOf(file: File): string {
  const name = file.name.replace(/\.(pdf|docx|txt|md)$/i, '').trim();
  return name || file.name;
}

/** Tells a refusal in the API's own words (it carries no kind) from the app not answering in time or at all. */
function isRefusal(failed: { kind?: string }): boolean {
  return failed.kind === undefined;
}

/** Picks the newest example among the saved projects, if there is one. */
function newestExample(projects: ProjectSummary[]): ProjectSummary | undefined {
  return projects.filter((project) => project.isExample).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
}

/** Finds the example already saved, or makes it when there is none (or the list can't be read). */
async function findOrMakeExample(): Promise<Result<Pick<Project, 'id'>>> {
  const listed = await listProjects();
  const existing = listed.ok ? newestExample(listed.data) : undefined;
  return existing ? ok(existing) : createExampleProject();
}

/** Starts a test from a policy PDF or from the example, and opens it. */
export function useStartTest(): StartTestState {
  const navigate = useNavigate();
  const [uploading, setUploading] = useState<string | undefined>();
  const [uploadError, setUploadError] = useState<string | undefined>();
  const [exampleError, setExampleError] = useState<string | undefined>();
  const [openingExample, setOpeningExample] = useState(false);

  /** Creates the project and sends the PDF; opens Prepare unless the app couldn't be reached, which stays here. */
  const upload = async (file: File) => {
    setUploading(file.name);
    setUploadError(undefined);
    const created = await createProject(projectNameOf(file));
    if (created.ok) {
      const prepare = `/projects/${encodeURIComponent(created.data.id)}/prepare`;
      const started = await uploadPolicy(created.data.id, file);
      if (started.ok) return navigate(`${prepare}?job=${encodeURIComponent(started.data.jobId)}`);
      if (isRefusal(started)) return navigate(prepare, { state: { uploadError: started.error } });
    }
    setUploading(undefined);
    setUploadError(homeWords.uploadFailed);
  };

  /** Opens the example, making it first only when none is saved yet. */
  const openExample = async () => {
    setOpeningExample(true);
    setExampleError(undefined);
    const example = await findOrMakeExample();
    if (example.ok) return navigate(`/projects/${encodeURIComponent(example.data.id)}`);
    setOpeningExample(false);
    setExampleError(homeWords.exampleFailed);
  };

  return { uploading, uploadError, exampleError, openingExample, upload, openExample };
}
