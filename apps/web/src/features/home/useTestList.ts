import { useCallback, useEffect, useState } from 'react';
import { accountEmail } from '@services/auth';
import { lastProjectAccess } from '@utils/projectAccess';
import { getProject, listProjects } from '@services/projectApi';
import { policyCheckFactsOf, type PolicyCheckFacts } from './policyCheckFacts';

// The Dashboard's saved policy checks: every saved project, newest first. The listing holds only id, name and creation
// time, so each project is opened once and its facts (current step, status, open issues) are read from it. A row shows
// without facts until its project arrives, and says its status isn't available if it can't be opened.

/** One saved policy check on the Dashboard. */
export interface TestRow {
  id: string;
  name: string;
  createdAt: string;
  /** 'loading' until the project is opened, then 'ready' with its facts, or 'failed'. */
  lastOpened?: string;
  detail: 'loading' | 'ready' | 'failed';
  facts?: PolicyCheckFacts;
}

export type TestListStatus = 'loading' | 'ready' | 'failed';

interface TestListState {
  status: TestListStatus;
  tests: TestRow[];
  reload: () => void;
}

/** Loads every saved project as a row, then fills in each row's facts. */
export function useTestList(enabled = true): TestListState {
  const [status, setStatus] = useState<TestListStatus>('loading');
  const [tests, setTests] = useState<TestRow[]>([]);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    let live = true;
    const load = async () => {
      const listed = await listProjects();
      if (!live) return;
      if (!listed.ok) return setStatus('failed');
      const rows = [...listed.data].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      setTests(rows.map(({ id, name, createdAt }) => ({ id, name, createdAt, lastOpened: lastProjectAccess(accountEmail(), id), detail: 'loading' })));
      setStatus('ready');
      for (const row of rows) {
        void getProject(row.id).then((opened) => {
          if (!live) return;
          const filled: Partial<TestRow> = opened.ok ? { detail: 'ready', facts: policyCheckFactsOf(opened.data) } : { detail: 'failed' };
          setTests((all) => all.map((test) => (test.id === row.id ? { ...test, ...filled } : test)));
        });
      }
    };
    void load();
    return () => {
      live = false;
    };
  }, [attempt, enabled]);

  const reload = useCallback(() => {
    setStatus('loading');
    setAttempt((count) => count + 1);
  }, []);

  return { status, tests, reload };
}
