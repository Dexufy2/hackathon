import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ProjectResponse as Project, Result } from '@civic/core';
import { shellWords } from '@constants/copy';
import { getProject } from '@services/projectApi';
import { useProject } from './useProject';

vi.mock('@services/projectApi', () => ({ getProject: vi.fn() }));
const getProjectMock = vi.mocked(getProject);

/** Builds an empty saved project with the given id and name. */
function project(id: string, name = 'SKAS 2026'): Project {
  return {
    id, name, createdAt: '2026-12-06T09:00:00.000Z', isExample: false, versions: [], suite: [], runs: [], issues: [],
    retests: [], aiLog: [], approvals: [],
  };
}

/** A promise with its resolve function, so a test decides when the API answers. */
function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
  let resolve: (value: T) => void = () => {};
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}

afterEach(() => {
  getProjectMock.mockReset();
});

describe('useProject', () => {
  it('does nothing without a project id, and a reload says no project is open', async () => {
    const { result } = renderHook(() => useProject(null));
    expect(result.current).toMatchObject({ project: null, loading: false, error: null });
    await expect(result.current.reload()).resolves.toEqual({ ok: false, error: shellWords.noProjectOpen });
    expect(getProjectMock).not.toHaveBeenCalled();
  });

  it('loads the project, showing loading until it arrives', async () => {
    getProjectMock.mockResolvedValue({ ok: true, data: project('p1') });
    const { result } = renderHook(() => useProject('p1'));
    expect(result.current).toMatchObject({ project: null, loading: true, error: null });
    await waitFor(() => expect(result.current.project?.id).toBe('p1'));
    expect(result.current).toMatchObject({ loading: false, error: null });
    expect(getProjectMock).toHaveBeenCalledWith('p1');
  });

  it("passes the server's message on when the project can't be opened", async () => {
    getProjectMock.mockResolvedValue({ ok: false, error: 'This project no longer exists.' });
    const { result } = renderHook(() => useProject('gone'));
    await waitFor(() => expect(result.current.error).toBe('This project no longer exists.'));
    expect(result.current).toMatchObject({ project: null, loading: false });
  });

  it('keeps showing the project while it reloads, then shows the new copy', async () => {
    getProjectMock.mockResolvedValueOnce({ ok: true, data: project('p1', 'Before') });
    const { result } = renderHook(() => useProject('p1'));
    await waitFor(() => expect(result.current.project?.name).toBe('Before'));
    const later = deferred<Result<Project>>();
    getProjectMock.mockReturnValueOnce(later.promise);
    let reloading: Promise<Result<Project>> = Promise.resolve({ ok: false, error: 'not started' });
    act(() => { reloading = result.current.reload(); });
    expect(result.current).toMatchObject({ project: { name: 'Before' }, loading: false });
    await act(async () => {
      later.resolve({ ok: true, data: project('p1', 'After') });
      await reloading;
    });
    expect(result.current.project?.name).toBe('After');
    await expect(reloading).resolves.toMatchObject({ ok: true, data: { name: 'After' } });
  });

  it('keeps the project it has when a reload fails, and says why', async () => {
    getProjectMock.mockResolvedValueOnce({ ok: true, data: project('p1') });
    const { result } = renderHook(() => useProject('p1'));
    await waitFor(() => expect(result.current.project).not.toBeNull());
    getProjectMock.mockResolvedValueOnce({ ok: false, error: "Can't reach the Civic Zero server.", kind: 'network' });
    let answer: Result<Project> | undefined;
    await act(async () => { answer = await result.current.reload(); });
    expect(answer).toEqual({ ok: false, error: "Can't reach the Civic Zero server.", kind: 'network' });
    expect(result.current).toMatchObject({ project: { id: 'p1' }, error: "Can't reach the Civic Zero server." });
  });

  it('ignores a late answer for a project the screen has already left', async () => {
    const first = deferred<Result<Project>>();
    getProjectMock.mockReturnValueOnce(first.promise).mockResolvedValueOnce({ ok: true, data: project('p2', 'Second') });
    const { result, rerender } = renderHook(({ id }) => useProject(id), { initialProps: { id: 'p1' } });
    rerender({ id: 'p2' });
    await waitFor(() => expect(result.current.project?.name).toBe('Second'));
    await act(async () => first.resolve({ ok: true, data: project('p1', 'First') }));
    expect(result.current.project?.name).toBe('Second');
  });

  it('shows loading again, not the old project, after switching to another project', async () => {
    getProjectMock.mockResolvedValueOnce({ ok: true, data: project('p1') });
    const { result, rerender } = renderHook(({ id }) => useProject(id), { initialProps: { id: 'p1' } });
    await waitFor(() => expect(result.current.project?.id).toBe('p1'));
    getProjectMock.mockReturnValueOnce(new Promise(() => {}));
    rerender({ id: 'p2' });
    expect(result.current).toMatchObject({ project: null, loading: true });
  });
});
