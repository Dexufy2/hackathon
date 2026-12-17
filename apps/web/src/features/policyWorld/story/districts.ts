import type { Lang, WorldData } from '../types';

// Proper names are shared between languages and stay the same under either policy.
const names = [
  'Taman Serunai Embun', 'Laman Pucuk Raya', 'Kampung Senduduk Bayu',
  'Teluk Nyatoh Permai', 'Pekan Belimbing Wangi', 'Bukit Pelangi Saga',
  'Lembah Meranti Embun', 'Tanjung Pucuk Pandan', 'Dusun Jambu Sari',
  'Dataran Kenanga Teduh', 'Kota Teratai Bayu', 'Kampung Lada Kemuning',
  'Tebing Damar Permai', 'Paya Surian Indah', 'Pekan Keruing Wangi',
  'Lorong Bunga Kepayang', 'Kuala Resam Teduh', 'Rantau Cempaka Embun',
] as const;

export function districtName(world: WorldData, district: string, lang: Lang): string {
  const districts = [...new Set(world.districts.filter((name) => name.trim()))].sort();
  const index = districts.indexOf(district);
  if (index < 0) return lang === 'ms' ? 'Kawasan tidak diketahui' : 'Unknown area';
  const name = names[index % names.length] ?? names[0];
  return index < names.length ? name : `${name} ${Math.floor(index / names.length) + 1}`;
}
