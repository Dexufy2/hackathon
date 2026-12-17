import type { GameEvents, WorldData } from '../types';

// The three quests the engine counts. STORY owns their titles and hints (keyed by these IDs); the HUD shows progress
// from onQuestProgress. Counting ignores the Original/Amended toggle, so a quest never goes backwards.
//   left_out          talk to distinct citizens the original policy does not help (outcome.original !== 'eligible'), up to 3
//   amendment_hurts   talk to a citizen the amendment newly blocks (change === 'newly_blocked'), 1
//   visit_aid_office  reach the aid office's door, 1 (the office always exists, so this is always possible)
// A quest whose total is 0 cannot be done; the HUD shows it as not available.

export const QUEST_IDS = ['left_out', 'amendment_hurts', 'visit_aid_office'] as const;
export type QuestId = (typeof QUEST_IDS)[number];

const LEFT_OUT_GOAL = 3;

/** Works out how many steps each quest needs in this world. */
export function questTotals(world: WorldData): Record<QuestId, number> {
  const leftOut = world.citizens.filter((citizen) => citizen.outcome.original !== 'eligible').length;
  const hurt = world.citizens.filter((citizen) => citizen.change === 'newly_blocked').length;
  return {
    left_out: Math.min(LEFT_OUT_GOAL, leftOut),
    amendment_hurts: Math.min(1, hurt),
    visit_aid_office: 1,
  };
}

export interface QuestTracker {
  /** Emits every quest at 0 so the HUD can draw the list. */
  start(): void;
  /** Counts a conversation with one citizen. */
  talked(citizenId: string): void;
  /** Counts arriving at the aid office's door. */
  visitedAidOffice(): void;
  /** Reads the current count of one quest. */
  done(questId: QuestId): number;
}

/** Tracks quest progress for one world and reports each rise through events.onQuestProgress. */
export function createQuestTracker(world: WorldData, events: Pick<GameEvents, 'onQuestProgress'>): QuestTracker {
  const totals = questTotals(world);
  const byId = new Map(world.citizens.map((citizen) => [citizen.id, citizen]));
  const counted: Record<QuestId, Set<string>> = {
    left_out: new Set(),
    amendment_hurts: new Set(),
    visit_aid_office: new Set(),
  };

  const done = (questId: QuestId) => Math.min(counted[questId].size, totals[questId]);

  /** Adds one key to a quest and emits only when its count rose. */
  const count = (questId: QuestId, key: string) => {
    const before = done(questId);
    counted[questId].add(key);
    const after = done(questId);
    if (after > before) events.onQuestProgress(questId, after, totals[questId]);
  };

  return {
    start() {
      for (const questId of QUEST_IDS) events.onQuestProgress(questId, done(questId), totals[questId]);
    },
    talked(citizenId) {
      const citizen = byId.get(citizenId);
      if (!citizen) return;
      if (citizen.outcome.original !== 'eligible') count('left_out', citizen.id);
      if (citizen.change === 'newly_blocked') count('amendment_hurts', citizen.id);
    },
    visitedAidOffice() {
      count('visit_aid_office', 'door');
    },
    done,
  };
}
