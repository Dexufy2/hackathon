import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router';
import type { Project, Result } from '@civic/core';
import { homeWords } from '@constants/copy';
import { useJobEvents, type JobEventsState } from '@hooks/useJobEvents';
import { uploadPolicy } from '@services/policyApi';
import type { BarJob } from './ReadingCheckBar';
import { recallReadingJob, rememberReadingJob } from './readingJobMemory';
import { readingProgress } from './readingProgress';

// Prepare's reading job: which job to follow (the ?job= that Home hands over, or the one this tab remembers), its
// line for the check bar, and uploading a new PDF from Prepare itself. When the job ends the project is fetched again,
// so the new reading appears. A file Home sent that the API refused arrives as the location's uploadError.

interface ReadingJobState {
  job: BarJob;
  uploadError?: string;
  /** Uploads a PDF into this project and follows its reading. */
  upload: (file: File) => Promise<void>;
  /** Uploads the last file chosen here again; false when this screen has no file to retry. */
  retry: () => boolean;
}

/** Reads the uploadError that Home hands over when the API refused its file. */
function handedUploadError(state: unknown): string | undefined {
  const error = (state as { uploadError?: unknown } | null)?.uploadError;
  return typeof error === 'string' ? error : undefined;
}

/** Follows the project's reading job, and uploads a new PDF on request. */
export function useReadingJob(projectId: string, reload: () => Promise<Result<Project>>): ReadingJobState {
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const [jobId, setJobId] = useState<string | null>(() => params.get('job') ?? recallReadingJob(projectId));
  const [uploading, setUploading] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | undefined>(() => handedUploadError(location.state));
  const lastFile = useRef<File | null>(null);
  const feed = useJobEvents(jobId);
  const ended = feed.status === 'done' || feed.status === 'failed';

  const fetchReading = useEffectEvent(() => {
    rememberReadingJob(projectId, null);
    void reload();
  });
  useEffect(() => {
    if (jobId && !ended) rememberReadingJob(projectId, jobId);
  }, [projectId, jobId, ended]);
  useEffect(() => {
    if (ended) fetchReading();
  }, [jobId, ended]);

  const upload = async (file: File) => {
    lastFile.current = file;
    setUploading(file.name);
    setUploadError(undefined);
    const started = await uploadPolicy(projectId, file);
    setUploading(null);
    if (!started.ok) return setUploadError(started.error);
    setJobId(started.data.jobId);
    setParams({ job: started.data.jobId }, { replace: true });
  };

  const retry = () => {
    if (!lastFile.current) return false;
    void upload(lastFile.current);
    return true;
  };

  return { job: barJob(uploading, feed), uploadError, upload, retry };
}

/** Works out what the check bar shows of the job: the upload, the reading's line, or why it failed. */
function barJob(uploading: string | null, feed: JobEventsState): BarJob {
  if (uploading) return { state: 'running', line: homeWords.uploading(uploading) };
  if (feed.status === 'running') return { state: 'running', line: readingProgress(feed.events) };
  if (feed.status === 'failed') return { state: 'failed', failed: feed.last };
  return { state: 'idle' };
}
