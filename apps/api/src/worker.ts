import { fixJob, answerJob } from './features/issues/index.js';
import { confirmJob, readUploadedPdf } from './features/policy/index.js';
import { reportJob } from './features/reports/index.js';
import { amendJob, approveJob, versionJob } from './features/revisions/index.js';
import { discoveryJob, runJob } from './features/testRuns/index.js';
import { executeJob } from './services/durableJobs.js';
import type { JobListener } from './services/jobService.js';

function decode<T>(work: (input: T, emit: JobListener, signal: AbortSignal) => Promise<void>) {
  return (payload: string, emit: JobListener, signal: AbortSignal) => work(JSON.parse(payload) as T, emit, signal);
}
const commands = {
  answer: decode(answerJob), fix: decode(fixJob), pdf: decode(readUploadedPdf), report: decode(reportJob),
  version: decode(versionJob), discover: decode(discoveryJob), run: decode(runJob),
  amend: decode(amendJob), approve: decode(approveJob), confirm: decode(confirmJob),
};

export async function handler({ owner, id }: { owner: string; id: string }) {
  await executeJob(owner, id, (kind, input, emit, signal) => {
    if (!Object.hasOwn(commands, kind)) throw new Error('Unknown job');
    return commands[kind as keyof typeof commands](input, emit, signal);
  });
}
