import type { FormEvent } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Button } from './button';

describe('Button', () => {
  it('is a plain button by default, so pressing it inside a form never submits the form', async () => {
    const onSubmit = vi.fn((event: FormEvent) => event.preventDefault());
    render(
      <form onSubmit={onSubmit}>
        <Button>Cancel</Button>
      </form>,
    );
    const button = screen.getByRole('button', { name: 'Cancel' });
    expect(button).toHaveAttribute('type', 'button');
    await userEvent.click(button);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('still submits when asked to', async () => {
    const onSubmit = vi.fn((event: FormEvent) => event.preventDefault());
    render(
      <form onSubmit={onSubmit}>
        <Button type="submit">Save answer</Button>
      </form>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Save answer' }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('sets no type on the element it stands in for', () => {
    render(
      <Button asChild>
        <a href="/projects/p1/report">Open the report</a>
      </Button>,
    );
    expect(screen.getByRole('link', { name: 'Open the report' })).not.toHaveAttribute('type');
  });
});
