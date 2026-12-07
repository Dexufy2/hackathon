import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { loginWords } from '@constants/copy';
import { LoginScreen } from './LoginScreen';

function renderScreen(state: 'signed-out' | 'loading' | 'error') {
  const onSignIn = vi.fn();
  const onRetry = vi.fn();
  render(<LoginScreen state={state} onSignIn={onSignIn} onRetry={onRetry} />);
  return { onSignIn, onRetry };
}

describe('LoginScreen', () => {
  it('signed out: says what the product does and signs in from the one primary button', async () => {
    const { onSignIn } = renderScreen('signed-out');
    expect(screen.getByRole('heading', { level: 1, name: loginWords.title })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: loginWords.signIn }));
    expect(onSignIn).toHaveBeenCalledOnce();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('never asks for an email or password: Cognito Hosted UI does', () => {
    renderScreen('signed-out');
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(document.querySelector('input')).toBeNull();
  });

  it('loading: shows a status line and no sign-in button', () => {
    renderScreen('loading');
    expect(screen.getByRole('status')).toHaveTextContent(loginWords.loading);
    expect(screen.queryByRole('button', { name: loginWords.signIn })).not.toBeInTheDocument();
  });

  it('error: raises an alert with a way to try again', async () => {
    const { onRetry } = renderScreen('error');
    expect(screen.getByRole('alert')).toHaveTextContent(loginWords.errorTitle);
    await userEvent.click(screen.getByRole('button', { name: loginWords.retry }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('greets by the clock of the visitor', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date(2026, 11, 7, 9, 0));
      const { unmount } = render(<LoginScreen state="signed-out" onSignIn={vi.fn()} onRetry={vi.fn()} />);
      expect(screen.getByText(loginWords.greetings.morning)).toBeInTheDocument();
      unmount();
      vi.setSystemTime(new Date(2026, 11, 7, 20, 0));
      render(<LoginScreen state="signed-out" onSignIn={vi.fn()} onRetry={vi.fn()} />);
      expect(screen.getByText(loginWords.greetings.evening)).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('names every AWS service it is built on, as text, not only as icons', () => {
    renderScreen('signed-out');
    for (const service of loginWords.services) expect(screen.getByText(service)).toBeInTheDocument();
  });
});
