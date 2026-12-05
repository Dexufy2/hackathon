import type { Project } from '@civic/core';
import { describe, expect, it } from 'vitest';
import { stripLocalPaths } from './exampleExport.js';

/** Builds a bare project with the given upload names. */
function projectWith(over: Partial<Project>): Project {
  return {
    id: 'p-1', name: 'SKAS 2026', createdAt: '2026-12-05T00:00:00.000Z', isExample: false,
    versions: [], suite: [], runs: [], issues: [], retests: [], aiLog: [], approvals: [], ...over,
  };
}

describe('stripLocalPaths', () => {
  it('keeps only the base name of a Windows or a leading-slash path', () => {
    const windows = projectWith({
      pdfName: 'C:\\Users\\officer\\Documents\\skas.pdf',
      population: { mode: 'private', fileName: 'D:/exports/list.csv', rowCount: 7, mapping: {} },
    });
    expect(stripLocalPaths(windows)).toMatchObject({ pdfName: 'skas.pdf', population: { fileName: 'list.csv', rowCount: 7 } });
    const posix = projectWith({ pdfName: '/home/officer/skas.pdf', population: { mode: 'private', fileName: '/tmp/list.csv', rowCount: 7, mapping: {} } });
    expect(stripLocalPaths(posix)).toMatchObject({ pdfName: 'skas.pdf', population: { fileName: 'list.csv' } });
  });

  it('leaves bare names, a public population and a project with no upload as they are', () => {
    const bare = projectWith({ pdfName: 'policy.pdf', population: { mode: 'private', fileName: 'list.csv', rowCount: 7, mapping: {} } });
    expect(stripLocalPaths(bare)).toEqual(bare);
    const open = projectWith({ population: { mode: 'public', states: ['SWK', 'SGR'] } });
    expect(stripLocalPaths(open)).toEqual(open);
  });

  it('never changes the project it is given', () => {
    const original = projectWith({ pdfName: 'C:\\skas.pdf', population: { mode: 'private', fileName: '/tmp/list.csv', rowCount: 7, mapping: {} } });
    const before = structuredClone(original);
    stripLocalPaths(original);
    expect(original).toEqual(before);
  });
});
