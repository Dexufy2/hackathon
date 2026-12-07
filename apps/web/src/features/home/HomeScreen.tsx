import { OctagonAlert } from 'lucide-react';
import { ActionWithReason } from '@components/ActionWithReason/ActionWithReason';
import { Pane } from '@components/Pane/Pane';
import { homeWords, shellWords, stepNames, stepOrder } from '@constants/copy';
import { TestList } from './TestList';
import { UploadDropzone } from './UploadDropzone';
import type { TestListStatus, TestRow } from './useTestList';

// The Home screen, inside the shell whose top bar names it "Your policy checks": an orientation band across the top
// that names the rail's seven steps under three plain phases, then a fluid two-column workspace pairing the primary
// Start panel (upload drop zone and SKAS 2026 example) with the saved policy checks. Pure presentation; HomeRoute
// handles state and navigation.

export interface HomeScreenProps {
  tests: TestRow[];
  listStatus: TestListStatus;
  /** The name of the PDF being uploaded, while it is. */
  uploading?: string;
  uploadError?: string;
  openingExample?: boolean;
  exampleError?: string;
  onFile: (file: File) => void;
  onOpenExample: () => void;
  onRetryList: () => void;
}

/** Lays out Home: the workflow orientation strip above the Start panel and the list of saved policy checks. */
export function HomeScreen(props: HomeScreenProps) {
  return (
    <div className="flex flex-col gap-gutter">
      <WorkflowStrip />
      <div className="grid grid-cols-1 items-start gap-gutter rail:grid-cols-[minmax(0,1.35fr)_minmax(300px,1fr)]">
        <Pane aria-labelledby="home-start" header={<h2 id="home-start" className="text-title text-ink">{homeWords.start}</h2>}>
          <UploadDropzone onFile={props.onFile} uploading={props.uploading} error={props.uploadError} />
          <p className="mt-3 text-table text-ink-muted">{homeWords.readingUsesAi}</p>
          <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-hairline pt-6">
            <div className="min-w-0">
              <ActionWithReason
                label={homeWords.openExample}
                variant="secondary"
                busy={props.openingExample}
                onClick={props.onOpenExample}
              />
              <p className="mt-1.5 text-table text-ink-muted">{homeWords.exampleNote}</p>
              {props.exampleError && (
                <p role="alert" className="mt-2 flex items-start gap-2 text-table font-semibold text-blocked">
                  <OctagonAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                  {props.exampleError}
                </p>
              )}
            </div>
          </div>
        </Pane>
        <TestList status={props.listStatus} tests={props.tests} onRetry={props.onRetryList} />
      </div>
    </div>
  );
}

/** Shows the seven steps of a policy check, named as the rail names them, grouped under three plain phases. */
function WorkflowStrip() {
  return (
    <section aria-label={homeWords.howItWorksLabel} className="border-b border-hairline pb-5">
      <ol className="grid grid-cols-1 gap-x-8 gap-y-5 split:grid-cols-[2fr_2fr_3fr]">
        {homeWords.phases.map((phase) => (
          <li key={phase.title} className="min-w-0">
            <p className="text-table font-semibold text-ink">{phase.title}</p>
            <ol className="mt-2 grid gap-2.5">
              {phase.steps.map((step) => (
                <li key={step} className="flex items-start gap-2.5">
                  <span
                    aria-hidden="true"
                    className="mt-px grid size-6 shrink-0 place-items-center rounded-full border border-hairline bg-panel font-num text-caption font-semibold text-signboard tabular-nums"
                  >
                    {stepOrder.indexOf(step) + 1}
                  </span>
                  <p className="min-w-0 text-meta leading-5 text-ink-muted">
                    <span className="block text-table font-semibold text-ink">
                      {stepNames[step]}
                      <span className="sr-only">{`, ${shellWords.stepOf(stepOrder.indexOf(step) + 1, stepOrder.length)}.`}</span>
                    </span>
                    {homeWords.stepDetails[step]}
                  </p>
                </li>
              ))}
            </ol>
          </li>
        ))}
      </ol>
    </section>
  );
}
