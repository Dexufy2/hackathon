import { describe, expect, it } from 'vitest';
// eslint-disable-next-line import/no-restricted-paths -- the drift check reads the stylesheet as text, not as code
import stylesheet from '../index.css?raw';
import { colors } from './theme';

/** Turns a colour's TypeScript name into its CSS token, such as policyPaper into --color-policy-paper. */
function tokenOf(name: string): string {
  return `--color-${name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`;
}

/** Reads every --color-* token and its hex value from the stylesheet's Signboard block. */
function cssColors(): Map<string, string> {
  const found = stylesheet.matchAll(/(--color-[a-z-]+):\s*(#[0-9a-fA-F]{6})\s*;/g);
  return new Map([...found].map(([, token, hex]) => [token ?? '', (hex ?? '').toUpperCase()]));
}

describe('Signboard tokens', () => {
  it('keeps every colour in theme.ts equal to its token in index.css', () => {
    const css = cssColors();
    for (const [name, hex] of Object.entries(colors)) {
      expect(css.get(tokenOf(name)), tokenOf(name)).toBe(hex.toUpperCase());
    }
  });

  it('has a theme.ts colour for every hex token in index.css', () => {
    const named = new Set(Object.keys(colors).map(tokenOf));
    expect([...cssColors().keys()].filter((token) => !named.has(token))).toEqual([]);
  });
});
