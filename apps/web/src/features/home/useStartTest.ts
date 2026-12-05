import { useState } from 'react';
import { useNavigate } from 'react-router';
import { homeWords } from '@constants/copy';
import { createExampleProject, createProject } from '@services/projectApi';
import { uploadPolicy } from '@services/policyApi';

// Home's two ways to start: a dropped policy PDF becomes a new project whose reading starts at once, and Prepare opens
// to follow it (the job's id goes along in the address, since the project holds none until the reading is done); or
// the ready-made SKAS 2026 example opens at its current step. A file the API refuses, such as a scan, still opens
// Prepare, which shows why and offers "Choose another file".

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

/** Names a project after its PDF: the file name without ".pdf", or the whole name if that leaves nothing. */
function projectNameOf(file: File): string {
  const name = file.name.replace(/\.pdf$/i, '').trim();
  return name || file.name;
}

/** Starts a test from a policy PDF or from the example, and opens it. */
export function useStartTest(): StartTestState {
  const navigate = useNavigate();
  const [uploading, setUploading] = useState<string | undefined>();
  const [uploadError, setUploadError] = useState<string | undefined>();
  const [exampleError, setExampleError] = useState<string | undefined>();
  const [openingExample, setOpeningExample] = useState(false);

  const upload = async (file: File) => {
    setUploading(file.name);
    setUploadError(undefined);
    const created = await createProject(projectNameOf(file));
    if (!created.ok) {
      setUploading(undefined);
      return setUploadError(homeWords.uploadFailed);
    }
    const prepare = `/projects/${encodeURIComponent(created.data.id)}/prepare`;
    const started = await uploadPolicy(created.data.id, file);
    if (!started.ok) return navigate(prepare, { state: { uploadError: started.error } });
    navigate(`${prepare}?job=${encodeURIComponent(started.data.jobId)}`);
  };

  const openExample = async () => {
    setOpeningExample(true);
    setExampleError(undefined);
    const created = await createExampleProject();
    if (created.ok) return navigate(`/projects/${encodeURIComponent(created.data.id)}`);
    setOpeningExample(false);
    setExampleError(homeWords.exampleFailed);
  };

  return { uploading, uploadError, exampleError, openingExample, upload, openExample };
}
