// A fixed list of 40 fictional Malaysian names for code-generated citizens: Malay, Chinese, Indian,
// and Sabah and Sarawak communities (Iban, Bidayuh, Kadazan-Dusun, Bajau, Kenyah), 20 women and
// 20 men, interleaved so that neighbouring seeds come from different communities.

export interface PickedName { name: string; gender: 'f' | 'm' }

const NAMES = [
  { name: 'Nur Aisyah binti Hamzah', gender: 'f' },
  { name: 'Lim Wei Jie', gender: 'm' },
  { name: 'Linda anak Ngelai', gender: 'f' },
  { name: 'Rajesh a/l Muniandy', gender: 'm' },
  { name: 'Ahmad Faiz bin Ismail', gender: 'm' },
  { name: 'Tan Mei Ling', gender: 'f' },
  { name: 'Ugak anak Bujang', gender: 'm' },
  { name: 'Kavitha a/p Subramaniam', gender: 'f' },
  { name: 'Siti Khadijah binti Omar', gender: 'f' },
  { name: 'Lee Kok Hin', gender: 'm' },
  { name: 'Juliana Gansau', gender: 'f' },
  { name: 'Suresh a/l Ganesan', gender: 'm' },
  { name: 'Mohd Hafiz bin Yusof', gender: 'm' },
  { name: 'Wong Siew Lan', gender: 'f' },
  { name: 'Rayner Gimbang', gender: 'm' },
  { name: 'Priya a/p Krishnan', gender: 'f' },
  { name: 'Nor Hidayah binti Salleh', gender: 'f' },
  { name: 'Ng Boon Keat', gender: 'm' },
  { name: 'Sitti Rohaya binti Jumadil', gender: 'f' },
  { name: 'Arun a/l Selvaraj', gender: 'm' },
  { name: 'Muhammad Amirul bin Zakaria', gender: 'm' },
  { name: 'Chong Pei Shan', gender: 'f' },
  { name: 'Hasbullah bin Laja', gender: 'm' },
  { name: 'Devi a/p Ramasamy', gender: 'f' },
  { name: 'Farah Wahidah binti Kamal', gender: 'f' },
  { name: 'Ong Kah Seng', gender: 'm' },
  { name: 'Melina Jitam', gender: 'f' },
  { name: 'Vinod a/l Pillai', gender: 'm' },
  { name: 'Azman bin Abdullah', gender: 'm' },
  { name: 'Teo Hui Min', gender: 'f' },
  { name: 'Dominic Lenya', gender: 'm' },
  { name: 'Malar a/p Arumugam', gender: 'f' },
  { name: 'Rohana binti Mat Isa', gender: 'f' },
  { name: 'Chan Weng Fatt', gender: 'm' },
  { name: 'Rosalind anak Entalai', gender: 'f' },
  { name: 'Khairul Anuar bin Hassan', gender: 'm' },
  { name: 'Zawiyah binti Ibrahim', gender: 'f' },
  { name: 'Yap Li Ying', gender: 'f' },
  { name: 'Usun Lawai', gender: 'm' },
  { name: 'Rosli bin Daud', gender: 'm' },
] as const satisfies readonly PickedName[];

const FEMALE_NAMES = NAMES.filter(entry => entry.gender === 'f');
const MALE_NAMES = NAMES.filter(entry => entry.gender === 'm');

/** Picks a name for a seed; any number, even negative, fractional or not finite, lands on the list. */
export function pickName(seed: number): PickedName {
  const whole = Number.isFinite(seed) ? Math.trunc(seed) : 0;
  const index = ((whole % NAMES.length) + NAMES.length) % NAMES.length;
  return { ...(NAMES[index] ?? NAMES[0]) };
}

/** Picks a gender-matched name for a seed; any number, even negative, fractional or not finite, lands on the list. */
export function pickNameForSex(seed: number, sex: 'female' | 'male'): PickedName {
  const pool = sex === 'female' ? FEMALE_NAMES : MALE_NAMES;
  const whole = Number.isFinite(seed) ? Math.trunc(seed) : 0;
  const index = ((whole % pool.length) + pool.length) % pool.length;
  return { ...(pool[index] ?? pool[0]!) };
}
