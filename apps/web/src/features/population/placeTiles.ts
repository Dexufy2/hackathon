import type { StateCode } from '@civic/core';

// The 16 places as a tile map drawn in code, with no GeoJSON file: each tile has a row and a column in its block, laid
// out roughly as the country lies. West is Peninsular Malaysia; East is Sabah, Sarawak and Labuan across the sea.

export interface PlaceTile {
  code: StateCode;
  /** 1-based grid row and column inside the tile's block. */
  row: number;
  column: number;
}

export const westTiles: readonly PlaceTile[] = [
  { code: 'PLS', row: 1, column: 1 }, { code: 'KDH', row: 1, column: 2 },
  { code: 'PNG', row: 2, column: 1 }, { code: 'PRK', row: 2, column: 2 }, { code: 'KTN', row: 2, column: 3 },
  { code: 'SGR', row: 3, column: 1 }, { code: 'KUL', row: 3, column: 2 }, { code: 'PHG', row: 3, column: 3 }, { code: 'TRG', row: 3, column: 4 },
  { code: 'PJY', row: 4, column: 1 }, { code: 'NSN', row: 4, column: 2 }, { code: 'MLK', row: 4, column: 3 }, { code: 'JHR', row: 4, column: 4 },
];

export const eastTiles: readonly PlaceTile[] = [
  { code: 'LBN', row: 1, column: 2 }, { code: 'SBH', row: 1, column: 3 },
  { code: 'SWK', row: 2, column: 1 },
];

export const westPlaces: readonly StateCode[] = westTiles.map((tile) => tile.code);
export const eastPlaces: readonly StateCode[] = eastTiles.map((tile) => tile.code);
export const allPlaces: readonly StateCode[] = [...westPlaces, ...eastPlaces];

/** Adds a place to the selection, or takes it out when it is already chosen; the others keep their order. */
export function togglePlace(selected: readonly StateCode[], code: StateCode): StateCode[] {
  return selected.includes(code) ? selected.filter((chosen) => chosen !== code) : [...selected, code];
}
