import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { loginWords } from '@constants/copy';
import { LoginScreen, type LoginState } from './LoginScreen';

function renderScreen(state: LoginState) {
  const onSignIn = vi.fn();
  const onRetry = vi.fn();
  render(<LoginScreen state={state} onSignIn={onSignIn} onRetry={onRetry} />);
  return { onSignIn, onRetry };
}

describe('LoginScreen', () => {
  it('signed out: says it is moving on to sign-in, with a button in case the browser does not', async () => {
    const { onSignIn } = renderScreen('signed-out');
    expect(screen.getByRole('heading', { level: 1, name: loginWords.product })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(loginWords.redirecting);
    await userEvent.click(screen.getByRole('button', { name: loginWords.fallback }));
    expect(onSignIn).toHaveBeenCalledOnce();
  });

  it('never asks for an email or password: the Cognito page does', () => {
    renderScreen('signed-out');
    expect(document.querySelector('input')).toBeNull();
  });

  it('loading: shows the check in progress and no button', () => {
    renderScreen('loading');
    expect(screen.getByRole('status')).toHaveTextContent(loginWords.loading);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('error: raises an alert with a way to try again', async () => {
    const { onRetry } = renderScreen('error');
    expect(screen.getByRole('alert')).toHaveTextContent(loginWords.errorTitle);
    await userEvent.click(screen.getByRole('button', { name: loginWords.retry }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('names every AWS service it is built on, as text, not only as icons', () => {
    renderScreen('signed-out');
    for (const service of loginWords.services) expect(screen.getByText(service)).toBeInTheDocument();
  });
});
