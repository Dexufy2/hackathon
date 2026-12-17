import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ProjectResponse } from '@civic/core';
import { getProject } from '@services/projectApi';
import { sideEffectWorldData } from './sideEffectWorldFixture';
import { useWorldData } from './useWorldData';
import { sideEffectProject } from './worldTestProjects';

vi.mock('@services/projectApi', () => ({ getProject: vi.fn() }));
const getProjectMock = vi.mocked(getProject);

/** The side-effect test project as the API would answer it. */
function answer(): ProjectResponse {
  const run = {
    id: 'r1', version: 1, status: 'done' as const, rounds: 1, journeys: [], stopReason: '', startedAt: '2026-12-01T09:00:00.000Z',
    coverage: { total: 0, covered: 0, noData: 0, uncovered: [] },
  };
  return {
    ...sideEffectProject(), createdAt: '2026-12-01T09:00:00.000Z', isExample: false, runs: [run], issues: [], retests: [], aiLog: [],
    approvals: [],
  };
}

afterEach(() => {
  getProjectMock.mockReset();
});

describe('useWorldData', () => {
  it('loads the project through the project route and builds its world', async () => {
    getProjectMock.mockResolvedValue({ ok: true, data: answer() });
    const { result } = renderHook(() => useWorldData('p-side-effect'));
    expect(result.current).toEqual({ world: null, loading: true, error: null });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(getProjectMock).toHaveBeenCalledWith('p-side-effect');
    expect(result.current.world).toEqual(sideEffectWorldData);
  });

  it('gives the error and no world when the project cannot be opened', async () => {
    getProjectMock.mockResolvedValue({ ok: false, error: 'That project could not be found.' });
    const { result } = renderHook(() => useWorldData('missing'));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current).toEqual({ world: null, loading: false, error: 'That project could not be found.' });
  });

  it('asks for nothing without a project id', () => {
    const { result } = renderHook(() => useWorldData(null));
    expect(result.current).toEqual({ world: null, loading: false, error: null });
    expect(getProjectMock).not.toHaveBeenCalled();
  });
});
