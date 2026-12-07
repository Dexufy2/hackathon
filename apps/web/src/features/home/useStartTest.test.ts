import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fail, ok, type Project } from '@civic/core';
import { uploadPolicy } from '@services/policyApi';
import { createExampleProject, createProject, listProjects } from '@services/projectApi';
import { useStartTest } from './useStartTest';

const navigate = vi.fn();
vi.mock('react-router', () => ({ useNavigate: () => navigate }));
vi.mock('@services/projectApi', () => ({ createProject: vi.fn(), createExampleProject: vi.fn(), listProjects: vi.fn() }));
vi.mock('@services/policyApi', () => ({ uploadPolicy: vi.fn() }));

const PDF = new File(['%PDF-1.7'], 'Bantuan Tunai.pdf', { type: 'application/pdf' });

/** A project as the API answers, with the given id and example flag. */
function project(id: string, isExample = false, createdAt = '2026-12-06T00:00:00.000Z'): Project {
  return { id, name: id, createdAt, isExample, versions: [], suite: [], runs: [], issues: [], retests: [], aiLog: [], approvals: [] };
}

afterEach(() => {
  vi.clearAllMocks();
});

describe('useStartTest upload', () => {
  it('opens Prepare following the new reading', async () => {
    vi.mocked(createProject).mockResolvedValue(ok(project('p1')));
    vi.mocked(uploadPolicy).mockResolvedValue(ok({ jobId: 'j1' }));
    const { result } = renderHook(() => useStartTest());
    await act(() => result.current.upload(PDF));
    expect(createProject).toHaveBeenCalledWith('Bantuan Tunai');
    expect(navigate).toHaveBeenCalledWith('/projects/p1/prepare?job=j1');
  });

  it.each([
    ['SKAS 2026.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'SKAS 2026'],
    ['Budget Aid.TXT', 'text/plain', 'Budget Aid'],
    ['Draft Policy.md', 'text/markdown', 'Draft Policy'],
    ['.md', 'text/markdown', '.md'],
  ])('names the project from %s by stripping supported extensions', async (fileName, type, expectedName) => {
    vi.mocked(createProject).mockResolvedValue(ok(project('p2')));
    vi.mocked(uploadPolicy).mockResolvedValue(ok({ jobId: 'j2' }));
    const { result } = renderHook(() => useStartTest());
    const file = new File(['policy text'], fileName, { type });
    await act(() => result.current.upload(file));
    expect(createProject).toHaveBeenCalledWith(expectedName);
    expect(navigate).toHaveBeenCalledWith('/projects/p2/prepare?job=j2');
  });

  it('hands a file the API refused, such as a scan, to Prepare with the reason', async () => {
    vi.mocked(createProject).mockResolvedValue(ok(project('p1')));
    vi.mocked(uploadPolicy).mockResolvedValue(fail('This PDF looks like a scan. Please upload a PDF with selectable text.'));
    const { result } = renderHook(() => useStartTest());
    await act(() => result.current.upload(PDF));
    expect(navigate).toHaveBeenCalledWith('/projects/p1/prepare', {
      state: { uploadError: 'This PDF looks like a scan. Please upload a PDF with selectable text.' },
    });
  });

  it.each(['network', 'timeout', 'server_error'])('stays on Home when the upload fails with %s', async (kind) => {
    vi.mocked(createProject).mockResolvedValue(ok(project('p1')));
    vi.mocked(uploadPolicy).mockResolvedValue(fail('The app is not answering.', kind));
    const { result } = renderHook(() => useStartTest());
    await act(() => result.current.upload(PDF));
    expect(navigate).not.toHaveBeenCalled();
    expect(result.current.uploading).toBeUndefined();
    expect(result.current.uploadError).toBe("We couldn't upload this file. Check the app is running, then try again.");
  });
});

describe('useStartTest openExample', () => {
  it('opens the example that already exists, the newest when there are several, without making another', async () => {
    vi.mocked(listProjects).mockResolvedValue(ok([
      project('p-old-example', true, '2026-12-01T00:00:00.000Z'),
      project('p-mine'),
      project('p-new-example', true, '2026-12-05T00:00:00.000Z'),
    ]));
    const { result } = renderHook(() => useStartTest());
    await act(() => result.current.openExample());
    expect(createExampleProject).not.toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith('/projects/p-new-example');
  });

  it('makes the example when there is none yet', async () => {
    vi.mocked(listProjects).mockResolvedValue(ok([project('p-mine')]));
    vi.mocked(createExampleProject).mockResolvedValue(ok(project('p-example', true)));
    const { result } = renderHook(() => useStartTest());
    await act(() => result.current.openExample());
    expect(createExampleProject).toHaveBeenCalledOnce();
    expect(navigate).toHaveBeenCalledWith('/projects/p-example');
  });

  it('says so when the example cannot open', async () => {
    vi.mocked(listProjects).mockResolvedValue(fail('The app is not answering.', 'network'));
    vi.mocked(createExampleProject).mockResolvedValue(fail('The app is not answering.', 'network'));
    const { result } = renderHook(() => useStartTest());
    await act(() => result.current.openExample());
    expect(navigate).not.toHaveBeenCalled();
    expect(result.current.openingExample).toBe(false);
    expect(result.current.exampleError).toBe("We couldn't open the example. Check the app is running, then try again.");
  });
});
