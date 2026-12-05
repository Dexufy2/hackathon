import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getSpend } from '@services/spendApi';
import { useSpend } from './useSpend';

vi.mock('@services/spendApi', () => ({ getSpend: vi.fn() }));
const getSpendMock = vi.mocked(getSpend);

afterEach(() => {
  getSpendMock.mockReset();
});

describe('useSpend', () => {
  it('reads the spend once it arrives', async () => {
    getSpendMock.mockResolvedValue({ ok: true, data: { spentUsd: 0.35, limitUsd: 10 } });
    const { result } = renderHook(() => useSpend());
    expect(result.current).toMatchObject({ spentUsd: null, limitUsd: null });
    await waitFor(() => expect(result.current).toMatchObject({ spentUsd: 0.35, limitUsd: 10 }));
  });

  it('reads it again on reload, after an AI job has added to it', async () => {
    getSpendMock.mockResolvedValueOnce({ ok: true, data: { spentUsd: 0.35, limitUsd: 10 } });
    const { result } = renderHook(() => useSpend());
    await waitFor(() => expect(result.current.spentUsd).toBe(0.35));
    getSpendMock.mockResolvedValueOnce({ ok: true, data: { spentUsd: 0.41, limitUsd: 10 } });
    await act(() => result.current.reload());
    expect(result.current.spentUsd).toBe(0.41);
  });

  it('keeps the last known figures when a read fails', async () => {
    getSpendMock.mockResolvedValueOnce({ ok: true, data: { spentUsd: 0.35, limitUsd: 10 } });
    const { result } = renderHook(() => useSpend());
    await waitFor(() => expect(result.current.spentUsd).toBe(0.35));
    getSpendMock.mockResolvedValueOnce({ ok: false, error: "Can't reach the Civic Zero server." });
    await act(() => result.current.reload());
    expect(result.current).toMatchObject({ spentUsd: 0.35, limitUsd: 10 });
  });
});
