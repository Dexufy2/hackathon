import type { Lang, WorldData } from '../types';
import { strings } from './strings';

export type QuestId = 'left_out' | 'amendment_hurts' | 'visit_aid_office';

export interface QuestDef {
  id: QuestId;
  title: string;
  hint: string;
  total: number;
  citizenIds: string[];
  progress(done: number): string;
}

const copy = {
  en: {
    leftTitle: 'Talk to people left out by the original policy',
    leftHint: (total: number) => total === 1
      ? 'Talk to the one person here whose result under the original policy does not show eligibility.'
      : `Talk to ${total} different people whose results under the original policy do not show eligibility.`,
    leftUnavailable: 'Nobody here was left out under the original policy.',
    amendmentTitle: 'Find someone blocked by the amendment',
    amendmentHint: 'Talk to someone whose result became blocked after the amendment.',
    amendmentUnavailable: 'Nobody here became blocked after the amendment.',
    officeTitle: 'Visit the aid office',
    officeHint: 'Go to the aid office entrance.',
  },
  ms: {
    leftTitle: 'Temui penduduk yang tercicir di bawah dasar asal',
    leftHint: (total: number) => `Bercakap dengan ${total} orang penduduk yang kelayakannya tidak ditunjukkan dalam keputusan dasar asal.`,
    leftUnavailable: 'Tiada penduduk di sini yang tercicir di bawah dasar asal.',
    amendmentTitle: 'Temui penduduk yang terhalang selepas pindaan',
    amendmentHint: 'Bercakap dengan seorang penduduk yang terhalang daripada menerima bantuan selepas dasar dipinda.',
    amendmentUnavailable: 'Tiada penduduk di sini yang mula terhalang selepas dasar dipinda.',
    officeTitle: 'Lawati pejabat bantuan',
    officeHint: 'Pergi ke pintu masuk pejabat bantuan.',
  },
};

export function getQuests(world: WorldData, lang: Lang): QuestDef[] {
  const words = copy[lang];
  const hud = strings(lang);
  const leftOut = world.citizens.filter(({ outcome }) => outcome.original !== 'eligible').map(({ id }) => id);
  const newlyBlocked = world.hasAmendment
    ? world.citizens.filter(({ change }) => change === 'newly_blocked').map(({ id }) => id)
    : [];

  function quest(id: QuestId, title: string, hint: string, total: number, citizenIds: string[]): QuestDef {
    return {
      id, title, hint, total, citizenIds,
      progress(done) {
        if (!total) return hint;
        const count = Number.isFinite(done) ? Math.max(0, Math.min(total, Math.floor(done))) : 0;
        return hud['quests.progress'].replace('{done}', String(count)).replace('{total}', String(total));
      },
    };
  }

  const leftTotal = Math.min(3, leftOut.length);
  return [
    quest('left_out', words.leftTitle, leftTotal ? words.leftHint(leftTotal) : words.leftUnavailable, leftTotal, leftOut),
    quest('amendment_hurts', words.amendmentTitle,
      world.hasAmendment
        ? (newlyBlocked.length ? words.amendmentHint : words.amendmentUnavailable)
        : hud['toggle.noAmendment'],
      Math.min(1, newlyBlocked.length), newlyBlocked),
    quest('visit_aid_office', words.officeTitle, words.officeHint, 1, []),
  ];
}
