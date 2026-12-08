import { act, render } from '@testing-library/react';
import { StrictMode, type ReactElement } from 'react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { vi } from 'vitest';
import type { ProjectResponse as Project } from '@civic/core';
import type { ShellStepStates } from '@domain/steps';
import { FakeShell, type FakeShellState } from './FakeShell';

// What the Refine and Retest route tests share: a fake EventSource the test drives by hand, a fake project shell whose
// reload brings whatever the test says the API saved, and a matchMedia stand-in. Nothing here reaches a server.

/** A stand-in for the browser's EventSource that a test drives by hand. */
export class FakeEventSource {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSED = 2;
  static instances: FakeEventSource[] = [];
  readonly url: string;
  readyState = FakeEventSource.CONNECTING;
  onopen: ((event: Event) => void) | null = null;
  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  close = vi.fn(() => {
    this.readyState = FakeEventSource.CLOSED;
  });

  constructor(url: string) {
    this.url = url;
    FakeEventSource.instances.push(this);
  }

  /** Delivers one event from the server. */
  send(data: unknown): void {
    act(() => this.onmessage?.(new MessageEvent('message', { data: JSON.stringify(data) })));
  }
}

/** The most recently opened fake stream that is still open. */
export function openStream(): FakeEventSource {
  const source = FakeEventSource.instances.filter((candidate) => candidate.readyState !== FakeEventSource.CLOSED).at(-1);
  if (!source) throw new Error('No open EventSource');
  return source;
}

/** What the fake shell holds: the project the API "saved", and the spies the screens call. */
export const shell: FakeShellState = {
  saved: undefined as unknown as Project,
  reload: vi.fn<() => void>(),
  setStatusLine: vi.fn<(text: string | null) => void>(),
};

const OPEN_STEPS: ShellStepStates = { prepare: 'done', population: 'done', test: 'done', issues: 'done', refine: 'ready', retest: 'ready', report: 'ready' };

/** Opens one step of project p1 inside the fake shell, under StrictMode as the app runs, with an optional location state. */
export function openStep(path: string, element: ReactElement, steps: Partial<ShellStepStates> = {}, state?: unknown) {
  const router = createMemoryRouter(
    [{
      path: '/projects/:id',
      element: <FakeShell state={shell} steps={{ ...OPEN_STEPS, ...steps }} />,
      children: [
        { path: path.split('?')[0], element },
        { path: 'retest', element: <p>The retest screen</p> },
        { path: 'issues', element: <p>The issues screen</p> },
        { path: 'report', element: <p>The report screen</p> },
      ],
    }],
    { initialEntries: [{ pathname: `/projects/p1/${path.split('?')[0]}`, search: path.includes('?') ? `?${path.split('?')[1]}` : '', state }] },
  );
  render(
    <StrictMode>
      <RouterProvider router={router} />
    </StrictMode>,
  );
  return router;
}

const realMatchMedia = window.matchMedia;

/** Swaps in the fake EventSource and a matchMedia that matches nothing; call in beforeEach. */
export function fakeBrowser(): void {
  FakeEventSource.instances = [];
  vi.stubGlobal('EventSource', FakeEventSource);
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (query: string) => ({ matches: false, media: query, onchange: null, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent: () => false }),
  });
}

/** Puts the real browser back; call in afterEach. */
export function realBrowser(): void {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  Object.defineProperty(window, 'matchMedia', { configurable: true, writable: true, value: realMatchMedia });
}

/** The wording a clause with its change marked reads as now: its text without the struck-through words, the tab, the
 * quote mark or the screen-reader prefixes, with spaces collapsed. */
export function wordingNow(figure: HTMLElement): string {
  const copy = figure.cloneNode(true) as HTMLElement;
  copy.querySelectorAll('del, figcaption, .sr-only, [aria-hidden="true"]').forEach((node) => node.remove());
  return (copy.textContent ?? '').replace(/\s+/g, ' ').trim();
}
