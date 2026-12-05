import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import gsap from 'gsap';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { motionQueries } from '@constants/theme';
import { InlineConfirm } from './InlineConfirm';

// jsdom has no matchMedia, and GSAP's matchMedia needs one: answer as a browser with full or reduced motion would.
const realMatchMedia = window.matchMedia;

/** Makes window.matchMedia match only the given motion query. */
function stubMotion(mode: 'full' | 'reduced'): void {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (query: string) => ({
      matches: query === motionQueries[mode],
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }),
  });
}

interface HarnessProps {
  onConfirm?: () => void;
  onCancel?: () => void;
  busy?: boolean;
  tone?: 'default' | 'destructive';
}

/** A trigger that opens the confirmation under it, as a screen would, closing it again on Cancel. */
function Harness({ onConfirm = () => {}, onCancel = () => {}, busy = false, tone = 'default' }: HarnessProps) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button type="button" aria-expanded={open} aria-controls="confirm-fixed" onClick={() => setOpen(true)}>
        Mark as fixed
      </button>
      <InlineConfirm
        id="confirm-fixed"
        open={open}
        title="Mark CZ-001 as fixed?"
        body="The retest of version 2 shows both citizens can now claim."
        confirmLabel="Mark CZ-001 as fixed"
        tone={tone}
        busy={busy}
        onConfirm={onConfirm}
        onCancel={() => {
          onCancel();
          setOpen(false);
        }}
      />
    </div>
  );
}

afterEach(() => {
  Object.defineProperty(window, 'matchMedia', { configurable: true, writable: true, value: realMatchMedia });
  vi.restoreAllMocks();
});

describe('InlineConfirm', () => {
  it('moves focus to Cancel, the safe choice, when it opens', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole('button', { name: 'Mark as fixed' }));
    expect(screen.getByRole('group', { name: 'Mark CZ-001 as fixed?' })).toHaveAccessibleDescription(
      'The retest of version 2 shows both citizens can now claim.',
    );
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
  });

  it('cancels on Escape', async () => {
    const onCancel = vi.fn();
    const user = userEvent.setup();
    render(<Harness onCancel={onCancel} />);
    await user.click(screen.getByRole('button', { name: 'Mark as fixed' }));
    await user.keyboard('{Escape}');
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('group')).not.toBeInTheDocument();
  });

  it('calls onConfirm once when Confirm is pressed', async () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    const user = userEvent.setup();
    render(<Harness onConfirm={onConfirm} onCancel={onCancel} />);
    await user.click(screen.getByRole('button', { name: 'Mark as fixed' }));
    await user.click(screen.getByRole('button', { name: 'Mark CZ-001 as fixed' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onCancel).not.toHaveBeenCalled();
  });

  it('gives focus back to the button that opened it when it closes', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const trigger = screen.getByRole('button', { name: 'Mark as fixed' });
    await user.click(trigger);
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(trigger).toHaveFocus();
  });

  it('renders nothing while closed', () => {
    render(<InlineConfirm open={false} title="Stop?" confirmLabel="Stop" tone="default" onConfirm={() => {}} onCancel={() => {}} />);
    expect(screen.queryByRole('group')).not.toBeInTheDocument();
  });

  it('ignores Confirm and Escape while busy, and keeps focus where it is', async () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    const user = userEvent.setup();
    render(<InlineConfirm open title="Stop?" confirmLabel="Stop" tone="default" busy onConfirm={onConfirm} onCancel={onCancel} />);
    const confirm = screen.getByRole('button', { name: 'Stop' });
    expect(confirm).toHaveAttribute('aria-disabled', 'true');
    await user.click(confirm);
    await user.keyboard('{Escape}');
    expect(onConfirm).not.toHaveBeenCalled();
    expect(onCancel).not.toHaveBeenCalled();
    expect(confirm).toHaveFocus();
  });

  it('marks the destructive tone with a stop sign as well as colour', () => {
    render(<InlineConfirm open title="Discard the draft?" confirmLabel="Discard the draft" tone="destructive" onConfirm={() => {}} onCancel={() => {}} />);
    const group = screen.getByRole('group', { name: 'Discard the draft?' });
    expect(group).toHaveAttribute('data-tone', 'destructive');
    expect(group.querySelector('[data-slot="confirm-sign"]')).toHaveAttribute('aria-hidden', 'true');
  });

  it('slides in over 200 ms when it opens, and not when it first renders open', async () => {
    stubMotion('full');
    const fromTo = vi.spyOn(gsap, 'fromTo');
    render(<InlineConfirm open title="Stop?" confirmLabel="Stop" tone="default" onConfirm={() => {}} onCancel={() => {}} />);
    expect(fromTo).not.toHaveBeenCalled();

    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole('button', { name: 'Mark as fixed' }));
    const panel = screen.getByRole('group', { name: 'Mark CZ-001 as fixed?' });
    expect(fromTo).toHaveBeenCalledWith(panel, { opacity: 0, y: -8 }, expect.objectContaining({ opacity: 1, y: 0, duration: 0.2, ease: 'power2.out' }));
  });

  it('jumps straight to the end state under reduced motion', async () => {
    stubMotion('reduced');
    const fromTo = vi.spyOn(gsap, 'fromTo');
    const set = vi.spyOn(gsap, 'set');
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole('button', { name: 'Mark as fixed' }));
    expect(fromTo).not.toHaveBeenCalled();
    expect(set).toHaveBeenCalledWith(screen.getByRole('group'), expect.objectContaining({ opacity: 1, y: 0 }));
  });
});
