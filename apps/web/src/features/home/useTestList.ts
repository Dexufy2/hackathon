import { useCallback, useEffect, useState } from 'react';
import type { StepKey } from '@constants/copy';
import { getProject, listProjects } from '@services/projectApi';
import { firstOpenStep } from '@utils/stepStates';

// Home's list of past tests: every saved project, newest first, each with the step it opens at. The listing has no
// step, so each project is opened once and its step worked out the way the shell does (firstOpenStep); a row shows
// without a step until its project arrives, and keeps showing without one if it can't be opened.

/** One past test on Home. */
export interface TestRow {
  id: string;
  name: string;
  createdAt: string;
  /** The step the project opens at; left out until known. */
  step?: StepKey;
}

export type TestListStatus = 'loading' | 'ready' | 'failed';

interface TestListState {
  status: TestListStatus;
  tests: TestRow[];
  reload: () => void;
}

/** Loads every saved project as a row, then fills in each row's current step. */
export function useTestList(): TestListState {
  const [status, setStatus] = useState<TestListStatus>('loading');
  const [tests, setTests] = useState<TestRow[]>([]);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    const load = async () => {
      const listed = await listProjects();
      if (!live) return;
      if (!listed.ok) return setStatus('failed');
      const rows = [...listed.data].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      setTests(rows.map(({ id, name, createdAt }) => ({ id, name, createdAt })));
      setStatus('ready');
      for (const row of rows) {
        void getProject(row.id).then((opened) => {
          if (live && opened.ok) setTests((all) => all.map((test) => (test.id === row.id ? { ...test, step: firstOpenStep(opened.data) } : test)));
        });
      }
    };
    void load();
    return () => {
      live = false;
    };
  }, [attempt]);

  const reload = useCallback(() => {
    setStatus('loading');
    setAttempt((count) => count + 1);
  }, []);

  return { status, tests, reload };
}
