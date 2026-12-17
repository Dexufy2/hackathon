// Fictional, Malaysian-plausible names for the people of Policy World, picked from the citizen id alone. Each name is
// a common given name joined to a common family or father's name, so no single combination points at a real person.
// The pool covers Malay, Chinese, Indian and Sabah and Sarawak naming styles, women and men alike.

export type NameGender = 'female' | 'male';
export interface WorldName { name: string; gender: NameGender }

interface Community {
  female: readonly string[];
  male: readonly string[];
  /** Joins a given name and a family or father's name in the community's style. */
  join: (given: string, family: string, gender: NameGender) => string;
  families: readonly string[];
}

const COMMUNITIES: readonly Community[] = [
  {
    female: ['Nur Aina', 'Siti Mariam', 'Farhana', 'Noraini', 'Hafizah', 'Zulaikha', 'Rahimah', 'Nadia'],
    male: ['Amir Hakim', 'Mohd Syafiq', 'Firdaus', 'Hairul', 'Azlan', 'Shahrul', 'Haziq', 'Rizal'],
    families: ['Rahman', 'Yusof', 'Ismail', 'Salleh', 'Hamid', 'Kassim', 'Othman', 'Jamil'],
    join: (given, family, gender) => `${given} ${gender === 'female' ? 'binti' : 'bin'} ${family}`,
  },
  {
    female: ['Mei Hua', 'Xin Yi', 'Siew Ling', 'Pei Wen', 'Hui Shan'],
    male: ['Wei Ming', 'Jun Hao', 'Kah Wai', 'Chee Keong', 'Boon Seng'],
    families: ['Tan', 'Lim', 'Lee', 'Wong', 'Ng', 'Chong', 'Goh', 'Teo'],
    join: (given, family) => `${family} ${given}`,
  },
  {
    female: ['Kavitha', 'Thilaga', 'Revathi', 'Shanti', 'Malini'],
    male: ['Ganesh', 'Prakash', 'Kumaran', 'Ravi', 'Saravanan'],
    families: ['Murugan', 'Raju', 'Nathan', 'Velu', 'Perumal', 'Sinnasamy'],
    join: (given, family, gender) => `${given} ${gender === 'female' ? 'a/p' : 'a/l'} ${family}`,
  },
  {
    female: ['Jenny', 'Agnes', 'Sally', 'Rosnah', 'Magdalene'],
    male: ['Jimmy', 'Edward', 'Nicholas', 'Albert', 'Julius'],
    families: ['Ngumbang', 'Sendi', 'Unggang', 'Ladi', 'Gumis', 'Sibat'],
    join: (given, family) => `${given} anak ${family}`,
  },
];

/** Every name in the pool, in one fixed order, so a hash can index it. */
const POOL: readonly WorldName[] = COMMUNITIES.flatMap((community) =>
  community.families.flatMap((family) => [
    ...community.female.map((given) => ({ name: community.join(given, family, 'female'), gender: 'female' as const })),
    ...community.male.map((given) => ({ name: community.join(given, family, 'male'), gender: 'male' as const })),
  ]),
);

/** How many distinct names the pool holds. */
export const NAME_POOL_SIZE = POOL.length;

/** FNV-1a: a small, stable 32-bit hash of a string. */
function hashOf(text: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** Gives the name a citizen id always maps to. */
export function nameForId(citizenId: string): WorldName {
  return { ...(POOL[hashOf(citizenId) % POOL.length] ?? POOL[0]!) };
}

/**
 * Names every id, in order, with no two people sharing a name while the pool lasts: an id whose name is taken steps to
 * the next free name in the pool. The same ids in the same order always get the same names.
 */
export function namesForIds(citizenIds: readonly string[]): Map<string, WorldName> {
  const taken = new Set<number>();
  const names = new Map<string, WorldName>();
  for (const id of citizenIds) {
    const start = hashOf(id) % POOL.length;
    let index = start;
    for (let step = 0; step < POOL.length && taken.has(index); step += 1) index = (start + step + 1) % POOL.length;
    taken.add(index);
    names.set(id, { ...POOL[index]! });
  }
  return names;
}
