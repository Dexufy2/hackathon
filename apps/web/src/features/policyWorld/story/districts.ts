import type { Lang, WorldCitizen, WorldData } from '../types';

// Where a citizen lives, as the picker and the neighbour card show it. The district is the citizen's real place from
// the test data ("Sarawak", "Kuching · Sarawak"); each citizen also gets a neighbourhood of their own, a made-up but
// Malaysian-plausible name that is deterministic and distinct within the town, so no two cards read the same.
// Proper names are shared between languages and stay the same under either policy.

const PREFIXES = ['Taman', 'Kampung', 'Bukit', 'Lorong', 'Desa', 'Pekan', 'Teluk', 'Lembah', 'Bandar', 'Jalan'] as const;
const ROOTS = [
  'Serunai', 'Pucuk', 'Senduduk', 'Nyatoh', 'Belimbing', 'Pelangi', 'Meranti', 'Pandan', 'Jambu',
  'Kenanga', 'Teratai', 'Lada', 'Damar', 'Surian', 'Keruing', 'Kepayang', 'Resam', 'Cempaka',
] as const;

/** Labels that are not a real place: the builder's placeholder when the data names none. */
const UNKNOWN = new Set(['', 'unknown', 'unknown area']);

/** The citizen's real district as the data names it, or null when it names none. */
function realDistrict(district: string): string | null {
  const label = district.trim();
  return UNKNOWN.has(label.toLowerCase()) ? null : label;
}

/**
 * The n-th neighbourhood name (0-based). Every prefix and root pair is used once before any name repeats, and
 * neighbours in the list differ in both words: 180 distinct names, then a number is added.
 */
export function neighbourhoodName(index: number): string {
  const n = Math.max(0, Math.floor(index));
  const unique = PREFIXES.length * ROOTS.length;
  const slot = n % unique;
  const prefix = PREFIXES[slot % PREFIXES.length]!;
  const root = ROOTS[(slot + Math.floor(slot / PREFIXES.length)) % ROOTS.length]!;
  return n < unique ? `${prefix} ${root}` : `${prefix} ${root} ${Math.floor(n / unique) + 1}`;
}

/** A district's name as the HUD shows it: the real place, or "Unknown area" when the data names none. */
export function districtName(_world: WorldData, district: string, lang: Lang): string {
  return realDistrict(district) ?? (lang === 'ms' ? 'Kawasan tidak diketahui' : 'Unknown area');
}

/**
 * Where one citizen lives: their own neighbourhood and their real district, as "Taman Serunai, Sarawak". The
 * neighbourhood follows the citizen's id, so it is the same whatever order the town lists people in.
 */
export function citizenArea(world: WorldData, citizen: WorldCitizen, lang: Lang): string {
  const ids = [...new Set(world.citizens.map((person) => person.id))].sort();
  const index = ids.indexOf(citizen.id);
  const home = neighbourhoodName(index < 0 ? ids.length : index);
  return `${home}, ${districtName(world, citizen.district, lang)}`;
}
