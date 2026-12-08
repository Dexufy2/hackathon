import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fail, ok, type PolicyModel, type ProjectResponse as Project, type Result } from '@civic/core';
import { confirmReading } from '@services/policyApi';
import { useAnswers } from './useAnswers';

vi.mock('@services/policyApi', () => ({ answerQuestion: vi.fn(), confirmReading: vi.fn() }));

const MODEL: PolicyModel = { family: 'household_cash_aid', clauses: [], readings: [], rules: [], questions: [] };

/** The project as a fetch returns it, with its reading confirmed or not. */
function project(confirmed: boolean): Result<Project> {
  return ok({
    id: 'p1', name: 'SKAS', createdAt: '2026-12-06T00:00:00.000Z', isExample: false, suite: [], runs: [], issues: [], retests: [],
    aiLog: [], approvals: [],
    versions: [{ number: 1, model: MODEL, editedClauseIds: [], ...(confirmed ? { confirmedAt: '2026-12-06T01:00:00.000Z' } : {}) }],
  });
}

/** A reload that answers with the given projects in turn, then keeps answering with the last one. */
function reloadAnswering(...answers: Result<Project>[]) {
  let call = 0;
  return vi.fn(async () => answers[Math.min(call++, answers.length - 1)]!);
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.mocked(confirmReading).mockReset();
});

describe('useAnswers confirm', () => {
  it('treats a failed Confirm as done when the project shows the reading confirmed', async () => {
    vi.mocked(confirmReading).mockResolvedValue(fail('This reading is already confirmed.'));
    const reload = reloadAnswering(project(true));
    const { result } = renderHook(() => useAnswers('p1', reload));
    let confirmed = false;
    await act(async () => {
      confirmed = await result.current.confirm();
    });
    expect(confirmed).toBe(true);
    expect(result.current.confirmError).toBeUndefined();
  });

  it('says why Confirm failed when the reading is still unconfirmed', async () => {
    vi.mocked(confirmReading).mockResolvedValue(fail('Answer every question first.'));
    const { result } = renderHook(() => useAnswers('p1', reloadAnswering(project(false))));
    let confirmed = true;
    await act(async () => {
      confirmed = await result.current.confirm();
    });
    expect(confirmed).toBe(false);
    expect(result.current.confirmError).toBe('Answer every question first.');
    expect(result.current.confirming).toBe(false);
  });

  it('keeps checking after a timed-out Confirm, and finishes once the reading shows confirmed', async () => {
    vi.mocked(confirmReading).mockResolvedValue(fail('The app took too long to answer.', 'timeout'));
    const reload = reloadAnswering(project(false), project(false), project(true));
    const { result } = renderHook(() => useAnswers('p1', reload));
    let done: Promise<boolean> = Promise.resolve(false);
    await act(async () => {
      done = result.current.confirm();
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(result.current.stillConfirming).toBe(true);
    expect(result.current.confirming).toBe(true);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(6_000);
    });
    expect(await done).toBe(true);
    expect(reload).toHaveBeenCalledTimes(3);
    expect(result.current.stillConfirming).toBe(false);
    expect(result.current.confirmError).toBeUndefined();
  });

  it('gives Confirm back with a plain line when checking never shows the reading confirmed', async () => {
    vi.mocked(confirmReading).mockResolvedValue(fail('The app took too long to answer.', 'timeout'));
    const { result } = renderHook(() => useAnswers('p1', reloadAnswering(project(false))));
    let done: Promise<boolean> = Promise.resolve(true);
    await act(async () => {
      done = result.current.confirm();
      await vi.advanceTimersByTimeAsync(120_000);
    });
    expect(await done).toBe(false);
    expect(result.current.stillConfirming).toBe(false);
    expect(result.current.confirming).toBe(false);
    expect(result.current.confirmError).toBe("We couldn't tell whether the reading was confirmed. Check the app is running, then try again.");
  });

  it('passes usesAi to confirmReading only when Confirm will call the AI', async () => {
    vi.mocked(confirmReading).mockResolvedValue(ok({ number: 1, model: MODEL, editedClauseIds: [], confirmedAt: '2026-12-06T01:00:00.000Z' }));
    const { result } = renderHook(() => useAnswers('p1', reloadAnswering(project(true))));
    await act(async () => {
      await result.current.confirm(true);
    });
    expect(confirmReading).toHaveBeenLastCalledWith('p1', { usesAi: true });
    await act(async () => {
      await result.current.confirm(false);
    });
    expect(confirmReading).toHaveBeenLastCalledWith('p1', undefined);
  });

  it('stops checking once the screen is gone', async () => {
    vi.mocked(confirmReading).mockResolvedValue(fail('The app took too long to answer.', 'timeout'));
    const reload = reloadAnswering(project(false));
    const { result, unmount } = renderHook(() => useAnswers('p1', reload));
    await act(async () => {
      void result.current.confirm();
      await vi.advanceTimersByTimeAsync(3_000);
    });
    const calls = reload.mock.calls.length;
    unmount();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(reload.mock.calls.length).toBe(calls);
  });
});
