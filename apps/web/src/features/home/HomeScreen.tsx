import { ClipboardCheck, FileText, FileUp, OctagonAlert, Users, type LucideIcon } from 'lucide-react';
import { ActionWithReason } from '@components/ActionWithReason/ActionWithReason';
import { Pane } from '@components/Pane/Pane';
import { homeWords } from '@constants/copy';
import { TestList } from './TestList';
import { UploadDropzone } from './UploadDropzone';
import type { TestListStatus, TestRow } from './useTestList';

// The Home screen, inside the shell whose top bar says "Test a policy before it reaches people": a concise four-stage
// orientation band across the top, then a fluid two-column workspace pairing the primary Start panel (upload drop zone
// and SKAS 2026 example) with the past tests list. Pure presentation; HomeRoute handles state and navigation.

const WORKFLOW_ICONS: readonly LucideIcon[] = [FileUp, ClipboardCheck, Users, FileText];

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

/** Lays out Home: the workflow orientation strip above the Start panel and the list of past tests. */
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

/** Shows the four stages of a policy check in one quiet, frameless orientation strip. */
function WorkflowStrip() {
  return (
    <section aria-label={homeWords.howItWorksLabel} className="border-b border-hairline pb-5">
      <ol className="grid grid-cols-1 gap-4 sm:grid-cols-2 split:grid-cols-4 split:gap-6">
        {homeWords.workflowSteps.map((step, index) => {
          const Icon = WORKFLOW_ICONS[index] ?? FileText;
          return (
            <li key={step.title} className="flex items-start gap-3">
              <span
                aria-hidden="true"
                className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-control border border-hairline bg-panel text-signboard"
              >
                <Icon className="size-4" />
              </span>
              <div className="min-w-0">
                <p className="text-table font-semibold text-ink">{step.title}</p>
                <p className="mt-0.5 text-meta leading-5 text-ink-muted">{step.detail}</p>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
