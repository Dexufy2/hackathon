import { useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { newCheckWords } from '@constants/copy';
import { uploadPolicy } from '@services/policyApi';
import { createProject } from '@services/projectApi';
import { fetchBundledFile } from '@services/sampleFileApi';
import { samplePolicyUrl, type SamplePolicy } from './samplePolicies';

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

  const drafts = useRef(new Map<File | string, string>());

  /** Reuse the draft if sending the document fails and the user retries. */
  const createAndOpen = async (file: File, name: string, key: File | string): Promise<string | undefined> => {
    let id = drafts.current.get(key);
    if (!id) {
      const created = await createProject(name);
      if (!created.ok) return created.error;
      id = created.data.id;
      drafts.current.set(key, id);
    }
    const prepare = `/projects/${encodeURIComponent(id)}/prepare`;
    const started = await uploadPolicy(id, file);
    if (started.ok) {
      void navigate(`${prepare}?job=${encodeURIComponent(started.data.jobId)}`);
      return undefined;
    }
    if (isRefusal(started)) {
      void navigate(prepare, { state: { uploadError: started.error } });
      return undefined;
    }
    return started.error;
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
    const error = await createAndOpen(file, projectNameOf(file), file);
    if (!error) return;
    release();
    setUploadError(error);
  };

  const startSample = async (sample: SamplePolicy) => {
    if (!claim({ kind: 'sample', sampleId: sample.id })) return;
    const fetched = await fetchBundledFile(samplePolicyUrl(sample), sample.fileName, 'application/pdf');
    const error = fetched.ok ? await createAndOpen(fetched.data, sample.title, sample.id) : fetched.error;
    if (!error) return;
    release();
    setSampleError({ sampleId: sample.id, message: newCheckWords.sampleFailed(sample.title) });
  };

  return { starting, uploadError, sampleError, upload, startSample };
}
