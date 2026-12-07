import type { StateCode } from '@civic/core';

// The 16 places in their two groups: Peninsular Malaysia (11 states with Kuala Lumpur and Putrajaya), and East
// Malaysia across the sea (Sabah, Sarawak and Labuan). The order is the order the place list shows them in.

export const westPlaces: readonly StateCode[] = ['JHR', 'KDH', 'KTN', 'MLK', 'NSN', 'PHG', 'PNG', 'PRK', 'PLS', 'SGR', 'TRG', 'KUL', 'PJY'];
export const eastPlaces: readonly StateCode[] = ['SBH', 'SWK', 'LBN'];
export const allPlaces: readonly StateCode[] = [...westPlaces, ...eastPlaces];

/** Adds a place to the selection, or takes it out when it is already chosen; the others keep their order. */
export function togglePlace(selected: readonly StateCode[], code: StateCode): StateCode[] {
  return selected.includes(code) ? selected.filter((chosen) => chosen !== code) : [...selected, code];
}

/** Says whether two selections hold the same places, in any order. */
export function samePlaces(a: readonly StateCode[], b: readonly StateCode[]): boolean {
  return a.length === b.length && a.every((code) => b.includes(code));
}
