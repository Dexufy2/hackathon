import { useEffect } from 'react';
import { useNavigate } from 'react-router';
import { prepareWords } from '@constants/copy';
import { useProjectOutlet } from '@hooks/useProjectOutlet';
import { prepareLocalWords } from './prepareCopy';
import { PrepareScreen } from './PrepareScreen';
import { confirmUsesAi, openQuestions, readingVersion } from './readingFacts';
import { useAnswers } from './useAnswers';
import { useLeaveGuard } from './useLeaveGuard';
import { useReadingJob } from './useReadingJob';
import { readableName } from '@utils/readableName';

// The Prepare step's route element: reads the open project from the shell, follows the reading job, saves answers,
// confirms the reading and guards unsaved words, then draws PrepareScreen with all of it. After Confirm it opens
// Population, which the confirmed reading unlocks. While Confirm runs the guard stands down: the cards are busy, and
// once the reading is confirmed no answer can be saved anyway.

/** Wires the open project, the reading job and the officer's answers into the Prepare screen. */
export function PrepareRoute() {
  const { project, reload, setStatusLine } = useProjectOutlet();
  const navigate = useNavigate();
  const reading = useReadingJob(project.id, reload);
  const answers = useAnswers(project.id, reload);
  const version = readingVersion(project.versions);
  const asking = version && !version.confirmedAt ? version.model.questions : [];
  const unsaved = answers.unsavedClauses(asking);
  const leave = useLeaveGuard(answers.confirming ? [] : unsaved);
  const open = version && !version.confirmedAt ? openQuestions(version.model).length : 0;
  const busy = reading.job.state === 'running';
  const populationPath = `/projects/${encodeURIComponent(project.id)}/population`;

  const versionNumber = busy ? undefined : version?.number;
  useEffect(() => {
    const extra = busy ? prepareWords.reading : open > 0 ? prepareWords.questionsToAnswer(open) : null;
    setStatusLine(prepareLocalWords.statusLine(readableName(project.name), versionNumber, extra));
  }, [busy, open, versionNumber, project.name, setStatusLine]);

  return (
    <PrepareScreen
      version={version}
      pdfName={project.pdfName}
      confirmedWhat={project.approvals.find((approval) => approval.at === version?.confirmedAt)?.what}
      latestVersion={project.versions.at(-1)?.number}
      job={reading.job}
      uploadError={reading.uploadError}
      saving={answers.saving}
      answerError={answers.answerError}
      unsavedClauses={unsaved}
      confirming={answers.confirming}
      stillConfirming={answers.stillConfirming}
      confirmError={answers.confirmError}
      leave={leave}
      onAnswer={(questionId, answer) => void answers.answer(questionId, answer)}
      onDraftChange={answers.setDraft}
      onConfirm={async () => {
        if (await answers.confirm(Boolean(version && confirmUsesAi(version.model)))) navigate(populationPath);
      }}
      onFile={(file) => void reading.upload(file)}
      onRetry={reading.retry}
      canRetry={reading.canRetry}
      onNext={() => navigate(populationPath)}
    />
  );
}
