import { useCallback, useEffect, useRef, useState } from 'react';
import type { FactKey, Population, Project, Result } from '@civic/core';
import { mapPrivateColumns, uploadPopulationCsv } from '@services/populationApi';
import type { ListCheck, OwnListView } from './populationTypes';

// The officer's own list: upload the CSV to the local API, say what each column holds, and check the rows. The file goes
// only to the local API, which keeps the rows on this computer. The API's only way to check a mapping also saves it
// (PUT /population/private), so each check saves the current mapping; "Use this list" checks and saves it once more,
// then reloads the project so the rail shows Test ready. A newer step always wins over an answer still on its way.

type ListState = Omit<OwnListView, 'onUpload' | 'onMappingChange' | 'onUseList' | 'onRecheck' | 'onClear'>;

const EMPTY: ListState = {
  fileName: null, preview: null, mapping: {}, savedRows: null, uploading: null, uploadError: null,
  check: { status: 'idle' }, inUse: false, using: false, useError: null,
};

/** Says whether some column holds household income, which the API needs before it reads any row. */
function hasIncomeColumn(mapping: Record<string, FactKey>): boolean {
  return Object.values(mapping).includes('householdIncome');
}

/** The check to show for a mapping: checking when the API can read it, else idle until income has a column. */
function checkFor(mapping: Record<string, FactKey>): ListCheck {
  return hasIncomeColumn(mapping) ? { status: 'checking' } : { status: 'idle' };
}

/** Starts from the list saved on an earlier visit, which is in use and gets checked again, or from nothing. */
function savedListState(saved: Population | undefined): ListState {
  if (saved?.mode !== 'private') return EMPTY;
  return { ...EMPTY, fileName: saved.fileName, mapping: saved.mapping, savedRows: saved.rowCount, check: checkFor(saved.mapping), inUse: true };
}

/** Sets or clears the fact one column holds, leaving the other columns as they are. */
function withFact(mapping: Record<string, FactKey>, column: string, fact: FactKey | null): Record<string, FactKey> {
  const next = { ...mapping };
  if (fact === null) delete next[column];
  else next[column] = fact;
  return next;
}

/** Holds the own list's file, mapping and quality check, and the officer's actions on them. */
export function useOwnList(projectId: string, saved: Population | undefined, reload: () => Promise<Result<Project>>): OwnListView {
  const [state, setState] = useState<ListState>(() => savedListState(saved));
  const [savedMapping] = useState(() => (saved?.mode === 'private' ? saved.mapping : null));
  const latest = useRef(0);

  /** Checks the rows with a mapping and shows the summary, unless a newer step has started since. */
  const runCheck = useCallback((mapping: Record<string, FactKey>) => {
    const run = ++latest.current;
    void mapPrivateColumns(projectId, mapping).then((result) => {
      if (run !== latest.current) return;
      setState((current) => ({ ...current, check: result.ok ? { status: 'done', summary: result.data } : { status: 'failed', error: result.error } }));
    });
  }, [projectId]);

  // A list saved on an earlier visit has no summary on this screen yet, so check it once on arrival.
  useEffect(() => {
    if (savedMapping && hasIncomeColumn(savedMapping)) runCheck(savedMapping);
  }, [savedMapping, runCheck]);

  /** Uploads a CSV, then shows its columns with the API's guessed mapping and checks the rows. */
  const onUpload = (file: File) => {
    const run = ++latest.current;
    setState((current) => ({ ...current, uploading: file.name, uploadError: null }));
    void uploadPopulationCsv(projectId, file).then((result) => {
      if (run !== latest.current) return;
      if (!result.ok) {
        setState((current) => ({ ...current, uploading: null, uploadError: result.error }));
        return;
      }
      const mapping = result.data.guessedMapping;
      setState({ ...EMPTY, fileName: file.name, preview: result.data, mapping, check: checkFor(mapping) });
      if (hasIncomeColumn(mapping)) runCheck(mapping);
    });
  };

  /** Changes what one column holds; the list is no longer in use until the officer presses Use this list again. */
  const onMappingChange = (column: string, fact: FactKey | null) => {
    const mapping = withFact(state.mapping, column, fact);
    setState((current) => ({ ...current, mapping, check: checkFor(mapping), inUse: false, useError: null }));
    if (hasIncomeColumn(mapping)) runCheck(mapping);
    else latest.current += 1;
  };

  /** Saves the current mapping as the list to test, then reloads the project so the rail sees it. */
  const onUseList = () => {
    const run = ++latest.current;
    setState((current) => ({ ...current, using: true, useError: null }));
    void mapPrivateColumns(projectId, state.mapping).then(async (result) => {
      if (run !== latest.current) return;
      if (!result.ok) {
        setState((current) => ({ ...current, using: false, useError: result.error }));
        return;
      }
      setState((current) => ({ ...current, using: false, inUse: result.data.accepted > 0, check: { status: 'done', summary: result.data } }));
      await reload();
    });
  };

  /** Checks the rows again after a failed check. */
  const onRecheck = () => {
    setState((current) => ({ ...current, check: checkFor(current.mapping) }));
    if (hasIncomeColumn(state.mapping)) runCheck(state.mapping);
  };

  /** Forgets the file and its mapping on this screen; any answer still on its way is dropped. */
  const onClear = useCallback(() => {
    latest.current += 1;
    setState(EMPTY);
  }, []);

  return { ...state, onUpload, onMappingChange, onUseList, onRecheck, onClear };
}
