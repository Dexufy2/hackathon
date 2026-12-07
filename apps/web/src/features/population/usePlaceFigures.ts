import { useCallback, useEffect, useMemo, useState } from 'react';
import { confirmedModel, findIncomeLimit, selectRelevantDomains, type DataPack, type PolicyVersion, type Result } from '@civic/core';
import { getDataPack } from '@services/populationApi';
import { detectPolicyScope, type PolicyScope } from './policyScope';
import type { PlaceFigures } from './populationTypes';

// Loads the DOSM data pack once (a plain read, no AI and no write) and reads from the confirmed reading what the
// Population step asks of it: the income line, the OpenDOSM domains the policy touches, and where it says it applies.

export interface PlaceFiguresState {
  figures: PlaceFigures;
  scope: PolicyScope | null;
  /** Loads the data pack again after a failure. */
  retry: () => void;
}

/** Reads the data pack while enabled; loading until the first answer, failed on an error. */
export function usePlaceFigures(versions: readonly PolicyVersion[], enabled: boolean): PlaceFiguresState {
  const [attempt, setAttempt] = useState(0);
  const [answer, setAnswer] = useState<{ attempt: number; result: Result<DataPack> } | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let live = true;
    void getDataPack().then((result) => {
      if (live) setAnswer({ attempt, result });
    });
    return () => {
      live = false;
    };
  }, [enabled, attempt]);

  const result = answer?.attempt === attempt ? answer.result : null;
  const model = useMemo(() => confirmedModel(versions), [versions]);
  const incomeLimit = useMemo(() => (model ? findIncomeLimit(model) : null), [model]);
  const domains = useMemo(() => (model ? selectRelevantDomains(model) : []), [model]);
  const scope = useMemo(() => detectPolicyScope(model), [model]);
  const retry = useCallback(() => setAttempt((count) => count + 1), []);
  const status = result === null ? 'loading' : result.ok ? 'ready' : 'failed';
  const pack = result?.ok ? result.data : null;
  return { figures: { status, pack, incomeLimit, domains }, scope, retry };
}
