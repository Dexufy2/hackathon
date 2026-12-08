import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fail, ok, type ProjectResponse as Project } from '@civic/core';
import { uploadPolicy } from '@services/policyApi';
import { createProject } from '@services/projectApi';
import { fetchBundledFile } from '@services/sampleFileApi';
import { SAMPLE_POLICIES } from './samplePolicies';
import { useStartPolicyCheck } from './useStartPolicyCheck';

const navigate = vi.fn();
vi.mock('react-router', () => ({ useNavigate: () => navigate }));
vi.mock('@services/projectApi', () => ({ createProject: vi.fn() }));
vi.mock('@services/sampleFileApi', () => ({ fetchBundledFile: vi.fn() }));
vi.mock('@services/policyApi', () => ({ uploadPolicy: vi.fn() }));

const PDF = new File(['%PDF-1.7'], 'Bantuan Tunai.pdf', { type: 'application/pdf' });

/** A project as the API answers, with the given id. */
function project(id: string): Project {
  return { id, name: id, createdAt: '2026-12-06T00:00:00.000Z', isExample: false, versions: [], suite: [], runs: [], issues: [], retests: [], aiLog: [], approvals: [] };
}

afterEach(() => {
  vi.clearAllMocks();
});

describe('useStartPolicyCheck upload', () => {
  it('opens Prepare following the new reading', async () => {
    vi.mocked(createProject).mockResolvedValue(ok(project('p1')));
    vi.mocked(uploadPolicy).mockResolvedValue(ok({ jobId: 'j1' }));
    const { result } = renderHook(() => useStartPolicyCheck());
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
    const { result } = renderHook(() => useStartPolicyCheck());
    const file = new File(['policy text'], fileName, { type });
    await act(() => result.current.upload(file));
    expect(createProject).toHaveBeenCalledWith(expectedName);
    expect(navigate).toHaveBeenCalledWith('/projects/p2/prepare?job=j2');
  });

  it('hands a file the API refused, such as a scan, to Prepare with the reason', async () => {
    vi.mocked(createProject).mockResolvedValue(ok(project('p1')));
    vi.mocked(uploadPolicy).mockResolvedValue(fail('This PDF looks like a scan. Please upload a PDF with selectable text.'));
    const { result } = renderHook(() => useStartPolicyCheck());
    await act(() => result.current.upload(PDF));
    expect(navigate).toHaveBeenCalledWith('/projects/p1/prepare', {
      state: { uploadError: 'This PDF looks like a scan. Please upload a PDF with selectable text.' },
    });
  });

  it('reuses an existing draft after a failed send', async () => {
    vi.mocked(createProject).mockResolvedValue(ok(project('p1')));
    vi.mocked(uploadPolicy).mockResolvedValueOnce(fail('Try again', 'network')).mockResolvedValueOnce(ok({ jobId: 'j1' }));
    const { result } = renderHook(() => useStartPolicyCheck());
    await act(() => result.current.upload(PDF));
    await act(() => result.current.upload(PDF));
    expect(createProject).toHaveBeenCalledTimes(1);
    expect(uploadPolicy).toHaveBeenNthCalledWith(2, 'p1', PDF);
    expect(navigate).toHaveBeenCalledWith('/projects/p1/prepare?job=j1');
  });

  it.each(['network', 'timeout', 'server_error'])('stays on Policy Selection when the upload fails with %s', async (kind) => {
    vi.mocked(createProject).mockResolvedValue(ok(project('p1')));
    vi.mocked(uploadPolicy).mockResolvedValue(fail('The app is not answering.', kind));
    const { result } = renderHook(() => useStartPolicyCheck());
    await act(() => result.current.upload(PDF));
    expect(navigate).not.toHaveBeenCalled();
    expect(result.current.starting).toBeNull();
    expect(result.current.uploadError).toBe('The app is not answering.');
  });
});

describe('useStartPolicyCheck startSample', () => {
  const skas = SAMPLE_POLICIES[0]!;

  it('fetches the bundled PDF and starts a new policy check named after the policy', async () => {
    const file = new File(['%PDF-1.7'], skas.fileName, { type: 'application/pdf' });
    vi.mocked(fetchBundledFile).mockResolvedValue(ok(file));
    vi.mocked(createProject).mockResolvedValue(ok(project('p3')));
    vi.mocked(uploadPolicy).mockResolvedValue(ok({ jobId: 'j3' }));
    const { result } = renderHook(() => useStartPolicyCheck());
    await act(() => result.current.startSample(skas));
    expect(fetchBundledFile).toHaveBeenCalledWith(`/samples/${skas.fileName}`, skas.fileName, 'application/pdf');
    expect(createProject).toHaveBeenCalledWith(skas.title);
    expect(uploadPolicy).toHaveBeenCalledWith('p3', file);
    expect(navigate).toHaveBeenCalledWith('/projects/p3/prepare?job=j3');
  });

  it('says so, and creates nothing, when the bundled PDF cannot be fetched', async () => {
    vi.mocked(fetchBundledFile).mockResolvedValue(fail('The file answered 404.'));
    const { result } = renderHook(() => useStartPolicyCheck());
    await act(() => result.current.startSample(skas));
    expect(createProject).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
    expect(result.current.starting).toBeNull();
    expect(result.current.sampleError?.sampleId).toBe(skas.id);
  });
});
