import type { Project, ProjectResponse, Run, RunResponse } from '@civic/core';

const LOCAL_BUDGET_MESSAGE = 'The AI budget for this app is used up. Raise CIVIC_SPEND_LIMIT_USD in .env to continue.';

/** Removes the amount embedded in budget messages saved by earlier versions. */
export function publicBudgetMessage(message: string): string {
  return message.replace(
    /^The AI budget for this app is used up \(USD \d+(?:\.\d+)?\)\. Raise CIVIC_SPEND_LIMIT_USD in \.env to continue\.$/,
    LOCAL_BUDGET_MESSAGE,
  );
}

export function runResponse({ costUsd: _costUsd, ...run }: Run): RunResponse {
  return { ...run, stopReason: publicBudgetMessage(run.stopReason) };
}

export function projectResponse({ deletedAt: _deletedAt, ...project }: Project): ProjectResponse {
  return {
    ...project,
    runs: project.runs.map(runResponse),
    aiLog: project.aiLog.map(({ costUsd: _costUsd, ...call }) => call),
  };
}
