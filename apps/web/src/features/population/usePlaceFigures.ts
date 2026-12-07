import { useCallback, useEffect, useMemo, useState } from 'react';
import { confirmedModel, findIncomeLimit, type DataPack, type PolicyVersion, type Result } from '@civic/core';
import { getDataPack } from '@services/populationApi';
import { evidenceByPlace } from './placeEvidence';
import type { PlaceFigures } from './populationTypes';

// Loads the DOSM data pack once (a plain read, no AI and no write) and works out every place's figures against the
// confirmed reading's income line, so the evidence panel can show whichever place the officer points at.

export interface PlaceFiguresState {
  figures: PlaceFigures;
  /** Loads the data pack again after a failure. */
  retry: () => void;
}

/** Reads the data pack while enabled and gives each place's figures; loading until the first answer, failed on an error. */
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
  const byPlace = useMemo(() => (result?.ok ? evidenceByPlace(result.data, incomeLimit, model) : {}), [result, incomeLimit, model]);
  const retry = useCallback(() => setAttempt((count) => count + 1), []);
  const status = result === null ? 'loading' : result.ok ? 'ready' : 'failed';
  return { figures: { status, incomeLimit, byPlace }, retry };
}
