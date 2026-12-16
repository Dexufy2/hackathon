import { useId, type ReactNode } from 'react';
import { CircleCheck, PanelRightOpen } from 'lucide-react';
import type { ClauseId, PolicyVersion, Question } from '@civic/core';
import { EmptyState } from '@components/EmptyState/EmptyState';
import { Button } from '@components/ui/button';
import { prepareWords, words } from '@constants/copy';
import { cn } from '@utils/cn';
import { figureTextClass } from '@utils/figure';
import { ClarificationCard, PassageLink } from './ClarificationCard';
import { ClauseCard } from './ClauseCard';
import type { PendingAnswer, QuestionAnswer } from './pendingAnswers';
import { prepareLocalWords } from './prepareCopy';
import { questionsAbout } from './readingFacts';
import { answerText, clauseOf, nextOpenQuestion, reviewCounts, type ReviewTab } from './reviewFacts';
import { ReviewTabs } from './ReviewTabs';
import { RuleTable } from './RuleTable';
import type { ReviewView } from './useReviewView';

// The review column, exception first: Needs attention (the open clarifications, one decision at a time), All clauses
// (every clause as a four-layer card, for traceability) and Extracted rules (the structured rules the test run will
// use). It opens on Needs attention while a question is open, otherwise on All clauses.

export interface ReviewPanelProps {
  version: PolicyVersion;
  view: ReviewView;
  pending: Record<string, PendingAnswer>;
  onPending: (questionId: string, pending: PendingAnswer) => void;
  /** The question whose answer is being saved. */
  saving?: string;
  /** While Confirm runs: every answer waits. */
  confirming?: boolean;
  answerError?: { questionId: string; message: string };
  onSave: (questionId: string, answer: QuestionAnswer) => void;
  /** Opens a clause's clarification with "Write my own reading" chosen. */
  onEditInterpretation: (questionId: string, clauseId: ClauseId) => void;
}

/** Shows the review column: its heading, the three tabs and the selected tab's panel. */
export function ReviewPanel(props: ReviewPanelProps) {
  const { version, view } = props;
  const { model } = version;
  const counts = reviewCounts(model);
  const confirmed = Boolean(version.confirmedAt);
  const base = useId();
  const idOf = (tab: ReviewTab) => ({ tab: `${base}-${tab}-tab`, panel: `${base}-${tab}-panel` });
  const tabs: { value: ReviewTab; label: string }[] = [
    { value: 'attention', label: prepareWords.tabAttention(confirmed ? 0 : counts.open) },
    { value: 'clauses', label: prepareWords.tabClauses },
    { value: 'rules', label: prepareWords.tabRules },
  ];
  const panels: Record<ReviewTab, () => ReactNode> = {
    attention: () => <NeedsAttention {...props} />,
    clauses: () => <AllClauses {...props} />,
    rules: () => <ExtractedRules {...props} />,
  };

  return (
    <section aria-labelledby={`${base}-title`} className="min-w-0">
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1 border-b border-hairline">
        <div className="grid min-w-0 max-w-full gap-1.5">
          <h2 id={`${base}-title`} className="sr-only">{prepareWords.understood}</h2>
          <ReviewTabs label={prepareWords.tabsLabel} tabs={tabs} selected={view.tab} onSelect={view.setTab} idOf={idOf} />
        </div>
        {!view.documentShown && (
          <Button variant="outline" size="sm" className="mb-2" onClick={() => view.setDocumentShown(true)}>
            <PanelRightOpen aria-hidden="true" />
            {prepareWords.showDocument}
          </Button>
        )}
      </div>
      {tabs.map((tab) => (
        <div
          key={tab.value}
          role="tabpanel"
          id={idOf(tab.value).panel}
          aria-labelledby={idOf(tab.value).tab}
          hidden={tab.value !== view.tab}
          className="pt-4"
        >
          {tab.value === view.tab && panels[tab.value]()}
        </div>
      ))}
    </section>
  );
}

/** The open clarifications, one decision at a time, above the list of every clarification. */
function NeedsAttention(props: ReviewPanelProps) {
  const { version, view, pending } = props;
  const { registerClarification } = view;
  const { model } = version;
  const questions = model.questions;
  const confirmed = Boolean(version.confirmedAt);
  if (questions.length === 0) return <EmptyState className="px-0" title={prepareWords.noQuestionsTitle} body={prepareWords.noQuestionsBody} />;
  if (confirmed) return <AnswerRecord questions={questions} onShowPassage={view.showPassage} />;

  const active = activeQuestionOf(questions, view.activeQuestion);
  const counts = reviewCounts(model);

  return (
    <div className="grid gap-5">
      {active ? (
        <ClarificationCard
          key={active.id}
          ref={registerClarification}
          question={active}
          index={questions.indexOf(active) + 1}
          total={questions.length}
          clause={clauseOf(model, active.clauseId)}
          reading={model.readings.find((reading) => reading.clauseId === active.clauseId)}
          rules={model.rules.filter((rule) => rule.clauseId === active.clauseId)}
          pending={pending[active.id]}
          onPending={(next) => props.onPending(active.id, next)}
          last={!nextOpenQuestion(questions, active.id)}
          busy={props.confirming || props.saving === active.id}
          error={props.answerError?.questionId === active.id ? props.answerError.message : undefined}
          onSave={(answer) => props.onSave(active.id, answer)}
          onShowPassage={() => view.showPassage(active.clauseId)}
        />
      ) : (
        <section
          ref={registerClarification}
          tabIndex={-1}
          className="flex items-start gap-3 rounded-panel border border-can/40 bg-can-tint px-5 py-4"
        >
          <CircleCheck aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-can" />
          <div>
            <h3 className="text-title text-ink">{prepareWords.resolvedTitle}</h3>
            <p className="mt-0.5 text-table text-ink-muted">
              {prepareWords.resolvedBody}
              {counts.uncertain > 0 && ` ${prepareLocalWords.notSureNote(counts.uncertain)}.`}
            </p>
          </div>
        </section>
      )}
      <ClarificationList questions={questions} activeId={active?.id} onOpen={(question) => view.openQuestion(question.id, question.clauseId)} />
    </div>
  );
}

/** Picks the clarification shown: the one chosen, else the first open one; null after the last is saved. */
function activeQuestionOf(questions: Question[], chosen: string | null | undefined): Question | undefined {
  if (chosen) {
    const found = questions.find((question) => question.id === chosen);
    if (found) return found;
  }
  if (chosen === null && questions.every((question) => question.answer)) return undefined;
  return nextOpenQuestion(questions);
}

interface ClarificationListProps {
  questions: Question[];
  activeId?: string;
  onOpen: (question: Question) => void;
}

/** Lists every clarification with its status; each opens its decision. */
function ClarificationList({ questions, activeId, onOpen }: ClarificationListProps) {
  return (
    <section aria-labelledby="prepare-all-clarifications" className="grid gap-2">
      <h3 id="prepare-all-clarifications" className="text-table font-semibold text-ink">{prepareWords.allClarifications}</h3>
      <ol className="overflow-hidden rounded-panel border border-hairline bg-panel">
        {questions.map((question, index) => {
          const status = question.answer?.kind === 'not_sure' ? 'uncertain' : question.answer ? 'resolved' : 'open';
          const isActive = question.id === activeId;
          return (
            <li key={question.id} className="border-b border-hairline last:border-b-0">
              <button
                type="button"
                aria-current={isActive || undefined}
                onClick={() => onOpen(question)}
                className={cn(
                  'grid w-full cursor-pointer grid-cols-[auto_minmax(0,1fr)] items-start gap-x-3 gap-y-1 px-4 py-3 text-left transition-colors hover:bg-panel-hover sm:grid-cols-[auto_minmax(0,1fr)_auto]',
                  isActive && 'bg-selected hover:bg-selected',
                )}
              >
                <span className={cn(figureTextClass, 'pt-px text-meta text-ink-muted')}>{index + 1}</span>
                <span className="grid min-w-0 gap-0.5">
                  <span className="text-caption font-semibold text-ink-muted">{`${words.clause} ${question.clauseId}`}</span>
                  <span className="text-table text-ink">{question.text}</span>
                </span>
                <StatusTag status={status} />
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

const STATUS_TAG = {
  open: { words: prepareWords.needsAnswer, look: 'border-side-effect/40 bg-side-effect-tint text-side-effect' },
  resolved: { words: prepareWords.resolved, look: 'border-can/40 bg-can-tint text-can' },
  uncertain: { words: prepareLocalWords.answeredNotSure, look: 'border-hairline bg-subtle text-ink-muted' },
} as const;

/** A clarification's status in words, on its tone. */
function StatusTag({ status }: { status: keyof typeof STATUS_TAG }) {
  const tag = STATUS_TAG[status];
  return (
    <span className={cn('col-start-2 inline-flex h-6 w-fit items-center rounded-tag border px-2 text-caption font-semibold whitespace-nowrap sm:col-start-3', tag.look)}>
      {tag.words}
    </span>
  );
}

/** Once confirmed, the officer's answers as a record, uncertain ones marked. */
function AnswerRecord({ questions, onShowPassage }: { questions: Question[]; onShowPassage: (clauseId: ClauseId) => void }) {
  return (
    <section aria-labelledby="prepare-answer-record" className="grid gap-2">
      <h3 id="prepare-answer-record" className="text-table font-semibold text-ink">{prepareWords.confirmedQuestionsTitle}</h3>
      <ol className="overflow-hidden rounded-panel border border-hairline bg-panel">
        {questions.map((question) => (
          <li key={question.id} className="grid gap-1 border-b border-hairline px-4 py-3 last:border-b-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-caption font-semibold text-ink-muted">{`${words.clause} ${question.clauseId}`}</span>
              <StatusTag status={question.answer?.kind === 'not_sure' ? 'uncertain' : 'resolved'} />
            </div>
            <p className="text-table text-ink">{question.text}</p>
            <p className="text-table text-ink-muted">{`${prepareWords.yourAnswer}: `}<span className="text-ink">{answerText(question)}</span></p>
            <PassageLink onClick={() => onShowPassage(question.clauseId)} />
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Every clause as a four-layer card, in document order. */
function AllClauses({ version, view, saving, confirming, onSave, onEditInterpretation }: ReviewPanelProps) {
  const { model } = version;
  const confirmed = Boolean(version.confirmedAt);
  return (
    <ol aria-label={prepareWords.tabClauses} className="grid gap-3">
      {model.clauses.map((clause) => (
        <li key={clause.id}>
          <ClauseCard
            clause={clause}
            reading={model.readings.find((reading) => reading.clauseId === clause.id)}
            rules={model.rules.filter((rule) => rule.clauseId === clause.id)}
            questions={questionsAbout(model, clause.id)}
            confirmed={confirmed}
            focused={view.focused === clause.id}
            saving={saving}
            busy={confirming}
            onFocus={() => view.focusClause(clause.id)}
            onShowPassage={() => view.showPassage(clause.id)}
            onConfirmInterpretation={(questionId) => onSave(questionId, { kind: 'confirm' })}
            onEditInterpretation={(questionId) => onEditInterpretation(questionId, clause.id)}
            onChangeAnswer={(questionId) => view.openQuestion(questionId, clause.id)}
          />
        </li>
      ))}
    </ol>
  );
}

/** The structured rules the test run will use, each with its clause, fields and the words it rests on. */
function ExtractedRules({ version, view }: ReviewPanelProps) {
  const { model } = version;
  if (model.rules.length === 0) return <EmptyState className="px-0" title={prepareWords.noRules} />;
  return (
    <ol aria-label={prepareWords.tabRules} className="grid gap-3">
      {model.rules.map((rule) => {
        const clause = clauseOf(model, rule.clauseId);
        return (
          <li key={rule.id} className="grid gap-3 rounded-panel border border-hairline bg-panel px-5 py-4 design:px-6">
            <p className="text-meta font-semibold text-ink-muted">
              {prepareWords.ruleFrom(rule.clauseId)}
              {clause && <span className="font-normal">{` · ${prepareWords.pagePill(clause.page)}`}</span>}
            </p>
            <RuleTable rule={rule} className="max-w-policy" />
            <p className="max-w-policy text-table text-ink-muted">
              {`${prepareWords.basedOn}: `}
              <q className="font-policy text-ink">{rule.quote}</q>
            </p>
            <PassageLink onClick={() => view.showPassage(rule.clauseId)} />
          </li>
        );
      })}
    </ol>
  );
}
