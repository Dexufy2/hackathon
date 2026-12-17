import { fixtureCitizens, fixtureModel, type Channel, type PolicyVersion as SavedVersion } from '@civic/core';
import type { WorldSource } from './buildWorldData';

// Small projects for the data lane's tests and the side-effect fixture, built from @civic/core's Appendix A fixture:
// seven Sarawak households, one income rule (clause 4) and one acknowledge step (clause 10). Moving clause 10 from the
// app to a counter helps H2 (no app, near a counter) and blocks H7 (app, no counter): a true side effect.

/** A confirmed version whose acknowledge step allows the given channels. */
export function version(number: number, channels: Channel[], confirmed = true): SavedVersion {
  return {
    number, model: fixtureModel(channels), editedClauseIds: number > 1 ? ['10'] : [],
    ...(confirmed ? { confirmedAt: `2026-12-0${number}T09:00:00.000Z` } : {}),
  };
}

/** A project tested on version 1 (app only) and amended to version 2 (counter only). */
export function sideEffectProject(): WorldSource {
  return {
    id: 'p-side-effect', name: 'Counter-only acknowledgement (test policy)',
    versions: [version(1, ['app']), version(2, ['counter'])], suite: fixtureCitizens(), runs: [{ version: 1 }],
  };
}

/** The same project before any Refine version: one confirmed, tested version. */
export function unamendedProject(): WorldSource {
  return { ...sideEffectProject(), id: 'p-unamended', versions: [version(1, ['app'])] };
}
