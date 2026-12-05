import { OctagonAlert } from 'lucide-react';
import { ActionWithReason } from '@components/ActionWithReason/ActionWithReason';
import { Pane } from '@components/Pane/Pane';
import { homeWords } from '@constants/copy';
import { TestList } from './TestList';
import { UploadDropzone } from './UploadDropzone';
import type { TestListStatus, TestRow } from './useTestList';

// The Home screen, inside the shell whose top bar already says "Test a policy before it reaches people": Start on the
// left (744 px, 676 at 1280) with the policy PDF drop zone as the main action, the line saying its reading uses AI,
// and "Open the SKAS 2026 example" under it; "Your tests" on the right (400 px, 360 at 1280). It only draws what it is
// given; HomeRoute does the work.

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

/** Lays out Home: the start panel beside the list of past tests. */
export function HomeScreen(props: HomeScreenProps) {
  return (
    <div className="grid h-full min-h-0 grid-cols-[minmax(0,1fr)_360px] gap-gutter design:grid-cols-[minmax(0,1fr)_400px]">
      <Pane aria-labelledby="home-start" header={<h2 id="home-start" className="text-title text-ink">{homeWords.start}</h2>}>
        <UploadDropzone onFile={props.onFile} uploading={props.uploading} error={props.uploadError} />
        <p className="mt-2 text-table text-ink-muted">{homeWords.readingUsesAi}</p>
        <div className="mt-6 grid justify-items-start gap-1">
          <ActionWithReason
            label={homeWords.openExample}
            variant="secondary"
            busy={props.openingExample}
            onClick={props.onOpenExample}
          />
          <p className="text-table text-ink-muted">{homeWords.exampleNote}</p>
          {props.exampleError && (
            <p role="alert" className="mt-1 flex items-start gap-2 text-table font-semibold text-blocked">
              <OctagonAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              {props.exampleError}
            </p>
          )}
        </div>
      </Pane>
      <TestList status={props.listStatus} tests={props.tests} onRetry={props.onRetryList} />
    </div>
  );
}
