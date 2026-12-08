import { ArrowLeft, ArrowRight, Loader2, MapPin, OctagonAlert } from 'lucide-react';
import { Link } from 'react-router';
import { Pane } from '@components/Pane/Pane';
import { homeWords, newCheckWords } from '@constants/copy';
import { cn } from '@utils/cn';
import type { SamplePolicy } from './samplePolicies';
import { UploadDropzone } from './UploadDropzone';
import type { StartPolicyCheckState, StartingWhat } from './useStartPolicyCheck';

// Policy Selection (/new), inside the global workspace shell whose top bar names it "New Policy Check": a way back
// to the Dashboard and one orienting line, then two balanced ways to start side by side from 1200px (stacked below):
// upload a policy document, or pick one of three ready-to-use Malaysian policies that reach one state, Peninsular
// Malaysia only, and the whole country. Only one start runs at a time; the one opening says so. Pure presentation.

export interface PolicySelectionScreenProps {
  samples: readonly SamplePolicy[];
  starting: StartingWhat | null;
  uploadError?: string;
  sampleError?: StartPolicyCheckState['sampleError'];
  onFile: (file: File) => void;
  onSample: (sample: SamplePolicy) => void;
}

/** Lays out Policy Selection: the way back, the lead, and the upload and ready-to-use panels. */
export function PolicySelectionScreen({ samples, starting, uploadError, sampleError, onFile, onSample }: PolicySelectionScreenProps) {
  return (
    <div className="flex flex-col gap-6 design:gap-8">
      <div className="flex flex-col items-start gap-3">
        <Link to="/" className="inline-flex min-h-8 items-center gap-1.5 text-table font-semibold text-signboard underline-offset-3 hover:underline">
          <ArrowLeft aria-hidden="true" className="size-4" strokeWidth={2.25} />
          {newCheckWords.back}
        </Link>
        <p className="max-w-[68ch] text-body text-ink-muted">{newCheckWords.lead}</p>
      </div>

      <div className="grid grid-cols-1 items-stretch gap-gutter split:grid-cols-2">
        <Pane
          aria-labelledby="new-upload"
          header={<h2 id="new-upload" className="text-title text-ink">{newCheckWords.uploadTitle}</h2>}
          className="h-full"
          bodyClassName="flex flex-1 flex-col gap-4"
        >
          <p className="text-table text-ink-muted">{newCheckWords.uploadBody}</p>
          <UploadDropzone
            onFile={onFile}
            uploading={starting?.kind === 'upload' ? starting.fileName : undefined}
            disabled={starting?.kind === 'sample'}
            error={uploadError}
          />
          <p className="text-table text-ink-muted">{homeWords.readingUsesAi}</p>
        </Pane>

        <Pane
          aria-labelledby="new-ready"
          header={
            <div>
              <h2 id="new-ready" className="text-title text-ink">{newCheckWords.readyTitle}</h2>
              <p className="mt-1 text-table text-ink-muted">{newCheckWords.readyBody}</p>
            </div>
          }
          className="h-full"
          bodyClassName="flex flex-1 flex-col p-0 design:px-0"
        >
          <ul className="divide-y divide-hairline">
            {samples.map((sample) => (
              <li key={sample.id}>
                <SampleChoice
                  sample={sample}
                  opening={starting?.kind === 'sample' && starting.sampleId === sample.id}
                  held={starting !== null}
                  error={sampleError?.sampleId === sample.id ? sampleError.message : undefined}
                  onChoose={() => onSample(sample)}
                />
              </li>
            ))}
          </ul>
          <p className="mt-auto border-t border-hairline px-5 py-4 text-table text-ink-muted design:px-6">{homeWords.readingUsesAi}</p>
        </Pane>
      </div>
    </div>
  );
}

interface SampleChoiceProps {
  sample: SamplePolicy;
  /** True while this policy is being fetched and its policy check created. */
  opening: boolean;
  /** True while any start runs, this one or another: presses do nothing. */
  held: boolean;
  error?: string;
  onChoose: () => void;
}

/** One ready-to-use policy as a single full-width button: its reach, title, issuer and summary, then Use this policy. */
function SampleChoice({ sample, opening, held, error, onChoose }: SampleChoiceProps) {
  const errorId = `sample-error-${sample.id}`;
  return (
    <div>
      <button
        type="button"
        onClick={() => {
          if (!held) onChoose();
        }}
        aria-disabled={held || undefined}
        aria-busy={opening || undefined}
        aria-describedby={error ? errorId : undefined}
        className={cn(
          'group flex w-full cursor-pointer flex-col gap-3 px-5 py-4 text-left -outline-offset-2 transition-colors design:px-6',
          opening ? 'bg-selected-soft' : 'hover:bg-panel-hover',
          held && 'cursor-progress',
          held && !opening && 'opacity-60',
        )}
      >
        <span className="min-w-0 flex-1">
          <span className="inline-flex items-center gap-1 rounded-tag bg-selected px-2 py-0.5 text-caption font-semibold text-signboard">
            <MapPin aria-hidden="true" className="size-3 shrink-0" strokeWidth={2.5} />
            {sample.reachLabel}
          </span>
          <span className="mt-2 block text-body font-semibold text-pretty text-ink">{sample.title}</span>
          <span className="mt-1 block max-w-[64ch] text-table text-pretty text-ink-muted">{sample.summary}</span>
        </span>
        <span className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <span className="text-meta text-ink-muted tabular-nums">
            {sample.issuer} <span aria-hidden="true">{'\u00b7'}</span> {newCheckWords.pages(sample.pages)}
          </span>
          <span
            className={cn(
              'inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded-control border px-3 text-table font-semibold whitespace-nowrap transition-colors',
              opening
                ? 'border-hairline bg-disabled text-disabled-ink'
                : 'border-control bg-panel text-ink group-hover:border-signboard group-hover:text-signboard',
            )}
          >
            {opening ? (
              <>
                <Loader2 aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" strokeWidth={2.25} />
                {newCheckWords.opening}
              </>
            ) : (
              <>
                {newCheckWords.use}
                <ArrowRight aria-hidden="true" className="size-4" strokeWidth={2.25} />
              </>
            )}
          </span>
        </span>
      </button>
      {error && (
        <p id={errorId} role="alert" className="flex items-start gap-2 px-5 pb-4 text-table font-semibold text-blocked design:px-6">
          <OctagonAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          {error}
        </p>
      )}
    </div>
  );
}
