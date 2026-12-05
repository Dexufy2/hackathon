import { useCallback, useEffect, useState } from 'react';
import type { Spend } from '@domain/spend';
import { getSpend } from '@services/spendApi';

// The app's AI spend for the top bar's pill. It is read once, and again on reload after an AI job has run.

export interface SpendState {
  spentUsd: number | null;
  limitUsd: number | null;
  reload: () => Promise<void>;
}

/** Reads the AI spend so far and its limit in USD; both stay null until the first read works, and a failed read keeps the last figures. */
export function useSpend(): SpendState {
  const [spend, setSpend] = useState<Spend | null>(null);

  const reload = useCallback(
    () => getSpend().then((result) => {
      if (result.ok) setSpend(result.data);
    }),
    [],
  );

  useEffect(() => {
    void reload();
  }, [reload]);

  return { spentUsd: spend?.spentUsd ?? null, limitUsd: spend?.limitUsd ?? null, reload };
}
