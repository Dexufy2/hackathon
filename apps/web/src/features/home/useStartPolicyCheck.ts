import { useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { homeWords, newCheckWords } from '@constants/copy';
import { uploadPolicy } from '@services/policyApi';
import { createProject } from '@services/projectApi';
import { fetchBundledFile } from '@services/sampleFileApi';
import { samplePolicyUrl, type SamplePolicy } from './samplePolicies';

// Policy Selection's two ways to start: a policy document the officer chooses, or one of the ready-to-use Malaysian
// policies, fetched from the bundle as a File. Both run the same flow: create a new project, upload the file so its
// reading starts at once, and open Prepare to follow it (the job's id goes along in the address, since the project
// holds none until the reading is done). Every start makes a new, separate project; nothing is shared or reused.
// A file the API itself refuses, such as a scan, still opens Prepare, which shows why and offers "Choose another file";
// any other failure, such as the app not answering, stays here with a plain line. Only one start runs at a time.

/** What is starting: the chosen file's name, or the ready-to-use policy's id. */
export type StartingWhat = { kind: 'upload'; fileName: string } | { kind: 'sample'; sampleId: string };

export interface StartPolicyCheckState {
  starting: StartingWhat | null;
  uploadError?: string;
  /** Why a ready-to-use policy couldn't open, and which one. */
  sampleError?: { sampleId: string; message: string };
  upload: (file: File) => Promise<void>;
  startSample: (sample: SamplePolicy) => Promise<void>;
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

/** Starts a new policy check from a chosen file or a ready-to-use policy, and opens its Prepare step. */
export function useStartPolicyCheck(): StartPolicyCheckState {
  const navigate = useNavigate();
  const [starting, setStarting] = useState<StartingWhat | null>(null);
  const [uploadError, setUploadError] = useState<string | undefined>();
  const [sampleError, setSampleError] = useState<StartPolicyCheckState['sampleError']>();
  // A ref as well as state, so a quick second press in the same frame is refused before React re-renders.
  const busy = useRef(false);

  /** Creates the project and sends the file. True once Prepare opens; false when the app couldn't be reached. */
  const createAndOpen = async (file: File, name: string): Promise<boolean> => {
    const created = await createProject(name);
    if (!created.ok) return false;
    const prepare = `/projects/${encodeURIComponent(created.data.id)}/prepare`;
    const started = await uploadPolicy(created.data.id, file);
    if (started.ok) {
      void navigate(`${prepare}?job=${encodeURIComponent(started.data.jobId)}`);
      return true;
    }
    if (isRefusal(started)) {
      void navigate(prepare, { state: { uploadError: started.error } });
      return true;
    }
    return false;
  };

  /** Claims the one start slot; false when another start is already running. */
  const claim = (what: StartingWhat): boolean => {
    if (busy.current) return false;
    busy.current = true;
    setStarting(what);
    setUploadError(undefined);
    setSampleError(undefined);
    return true;
  };

  const release = () => {
    busy.current = false;
    setStarting(null);
  };

  const upload = async (file: File) => {
    if (!claim({ kind: 'upload', fileName: file.name })) return;
    if (await createAndOpen(file, projectNameOf(file))) return;
    release();
    setUploadError(homeWords.uploadFailed);
  };

  const startSample = async (sample: SamplePolicy) => {
    if (!claim({ kind: 'sample', sampleId: sample.id })) return;
    const fetched = await fetchBundledFile(samplePolicyUrl(sample), sample.fileName, 'application/pdf');
    if (fetched.ok && (await createAndOpen(fetched.data, sample.title))) return;
    release();
    setSampleError({ sampleId: sample.id, message: newCheckWords.sampleFailed(sample.title) });
  };

  return { starting, uploadError, sampleError, upload, startSample };
}
