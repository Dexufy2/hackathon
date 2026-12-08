import { useCallback, useEffect, useRef, useState } from 'react';
import type { FactKey, Population, ProjectResponse as Project, Result } from '@civic/core';
import { checkPrivateColumns, mapPrivateColumns, uploadPopulationCsv } from '@services/populationApi';
import type { ListCheck, OwnListView } from './populationTypes';

// The officer's own list: upload the CSV to the local API, say what each column holds, and check the rows. The file goes
// only to the local API, which keeps the rows on this computer. Checks save nothing (POST /population/private/check);
// only "Use this list" saves the list (PUT /population/private), then reloads the project so the rail shows Test ready.
// A list counts as in use only while the project holds it with this mapping and some of its rows can be used. A newer
// check or Use this list always wins over an answer still on its way.

type ListState = Omit<OwnListView, 'onUpload' | 'onMappingChange' | 'onUseList' | 'onRecheck' | 'onSetAside'>;

const EMPTY: ListState = {
  fileName: null, columns: [], preview: null, mapping: {}, savedRows: null, uploading: null, uploadError: null,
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

/** Starts from the list saved on an earlier visit, not in use until its check finds usable rows, or from nothing. */
function savedListState(saved: Population | undefined): ListState {
  if (saved?.mode !== 'private') return EMPTY;
  const { fileName, mapping, rowCount } = saved;
  return { ...EMPTY, fileName, columns: Object.keys(mapping), mapping, savedRows: rowCount, check: checkFor(mapping) };
}

/** Sets or clears the fact one column holds, leaving the other columns as they are. */
function withFact(mapping: Record<string, FactKey>, column: string, fact: FactKey | null): Record<string, FactKey> {
  const next = { ...mapping };
  if (fact === null) delete next[column];
  else next[column] = fact;
  return next;
}

/** Holds the own list's file, columns, mapping and quality check, and the officer's actions on them. */
export function useOwnList(projectId: string, saved: Population | undefined, reload: () => Promise<Result<Project>>): OwnListView {
  const [state, setState] = useState<ListState>(() => savedListState(saved));
  const [savedMapping] = useState(() => (saved?.mode === 'private' ? saved.mapping : null));
  const latest = useRef(0);
  // True while the mapping on screen is the one the project holds, so a check of it can say the list is in use.
  const mappingSaved = useRef(savedMapping !== null);

  /** Checks the rows with a mapping, saving nothing, and shows the summary unless a newer step has started since. */
  const runCheck = useCallback((mapping: Record<string, FactKey>) => {
    const run = ++latest.current;
    void checkPrivateColumns(projectId, mapping).then((result) => {
      if (run !== latest.current) return;
      setState((current) => ({
        ...current,
        check: result.ok ? { status: 'done', summary: result.data } : { status: 'failed', error: result.error },
        inUse: mappingSaved.current && result.ok && result.data.accepted > 0,
      }));
    });
  }, [projectId]);

  // A list saved on an earlier visit has no summary on this screen yet, so check it once on arrival.
  useEffect(() => {
    if (savedMapping && hasIncomeColumn(savedMapping)) runCheck(savedMapping);
  }, [savedMapping, runCheck]);

  /** Uploads a CSV, then shows its columns with the API's guessed mapping and checks the rows. A list already loaded
   * stays on show until the upload answers, and stays as it was if the upload fails. */
  const onUpload = (file: File) => {
    setState((current) => ({ ...current, uploading: file.name, uploadError: null }));
    void uploadPopulationCsv(projectId, file).then(async (result) => {
      if (!result.ok) {
        setState((current) => ({ ...current, uploading: null, uploadError: result.error }));
        return;
      }
      latest.current += 1;
      mappingSaved.current = false;
      const mapping = result.data.guessedMapping;
      setState({ ...EMPTY, fileName: file.name, columns: result.data.headers, preview: result.data, mapping, check: checkFor(mapping) });
      if (hasIncomeColumn(mapping)) runCheck(mapping);
      // The API drops a saved private list when a new file arrives, so the rail must see the project again.
      await reload();
    });
  };

  /** Changes what one column holds; the list is no longer in use until the officer presses Use this list again. */
  const onMappingChange = (column: string, fact: FactKey | null) => {
    const mapping = withFact(state.mapping, column, fact);
    mappingSaved.current = false;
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
      mappingSaved.current = true;
      setState((current) => ({ ...current, using: false, inUse: result.data.accepted > 0, check: { status: 'done', summary: result.data } }));
      await reload();
    });
  };

  /** Checks the rows again after a failed check. */
  const onRecheck = () => {
    setState((current) => ({ ...current, check: checkFor(current.mapping) }));
    if (hasIncomeColumn(state.mapping)) runCheck(state.mapping);
  };

  /** Keeps the list loaded but no longer the one to test: the places chosen next replace it at Start simulation. */
  const onSetAside = useCallback(() => {
    mappingSaved.current = false;
    setState((current) => ({ ...current, inUse: false }));
  }, []);

  return { ...state, onUpload, onMappingChange, onUseList, onRecheck, onSetAside };
}
