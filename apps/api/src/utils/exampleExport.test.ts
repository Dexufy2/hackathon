import type { Citizen, Project } from '@civic/core';
import { describe, expect, it } from 'vitest';
import { prepareExampleExport, stripLocalPaths } from './exampleExport.js';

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

describe('prepareExampleExport', () => {
  it('refuses a project whose population is a private CSV', () => {
    const priv = projectWith({ population: { mode: 'private', fileName: 'people.csv', rowCount: 4, mapping: {} } });
    const result = prepareExampleExport(priv);
    expect(result).toMatchObject({ ok: false, kind: 'private_data' });
  });

  it('refuses a project whose suite contains private_row citizens even after switching to public mode', () => {
    const citizen: Citizen = { id: 'CZ-ROW-0001', name: 'Row 1', story: '', facts: [], origin: 'private_row', round: 1, createdInVersion: 1 };
    const switched = projectWith({ population: { mode: 'public', states: ['SWK'] }, suite: [citizen] });
    const result = prepareExampleExport(switched);
    expect(result).toMatchObject({ ok: false, kind: 'private_data' });
  });

  it('returns the path-stripped copy for a public project', () => {
    const pub = projectWith({ pdfName: 'C:\\Users\\officer\\skas.pdf', population: { mode: 'public', states: ['SWK'] } });
    const result = prepareExampleExport(pub);
    expect(result).toEqual({ ok: true, data: { ...pub, pdfName: 'skas.pdf' } });
  });
});
