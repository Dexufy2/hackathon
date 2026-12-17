import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

// Vitest runs without globals, so Testing Library can't register its own cleanup: unmount every render after each test.
afterEach(() => cleanup());

// jsdom has no window.scrollTo and logs "Not implemented" on every call; the shell scrolls to the top on each step.
window.scrollTo = () => {};
