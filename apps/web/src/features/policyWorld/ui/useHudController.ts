import { useCallback, useMemo, useReducer } from 'react';
import type { GameEvents, Lang, PolicyVersion, WorldData } from '../types';
import { makeTranslate, placeholderStory, type HudStory, type HudTranslate, type QuestDef } from './storyAdapter';

// The HUD's state, kept in one reducer so the screen, the Phaser scene and the HUD all read the same truth.
// The scene reports through `events` (the GameEvents contract); the HUD's buttons and its T, M and Esc keys act through
// the returned actions. The outro opens by itself the first time every quest is done. The scene should freeze the player while `inputLocked` is true and repaint the town whenever
// `state.version` changes.

export type HudScreen = 'intro' | 'playing' | 'paused' | 'outro';

export interface QuestProgress {
  done: number;
  total: number;
}

export interface HudState {
  screen: HudScreen;
  version: PolicyVersion;
  lang: Lang;
  mapOpen: boolean;
  /** The citizen the officer is talking to, or null. */
  talkingTo: string | null;
  /** Everyone the officer has talked to, in order, for the outro count. */
  met: string[];
  progress: Record<string, QuestProgress>;
  /** Each quest's total from STORY, so the reducer can tell when the last one is done. */
  questTotals: Record<string, number>;
  /** The outro shows once, when every quest is done; after "Keep exploring" it stays away. */
  outroShown: boolean;
}

type HudAction =
  | { type: 'start' }
  | { type: 'pause' }
  | { type: 'resume' }
  | { type: 'finish' }
  | { type: 'setVersion'; version: PolicyVersion }
  | { type: 'setLang'; lang: Lang }
  | { type: 'toggleMap' }
  | { type: 'closeMap' }
  | { type: 'talk'; citizenId: string }
  | { type: 'closeDialogue' }
  | { type: 'quest'; id: string; done: number; total: number };

/** Applies one HUD action. Exported for tests. */
export function hudReducer(state: HudState, action: HudAction): HudState {
  switch (action.type) {
    case 'start':
      return state.screen === 'intro' ? { ...state, screen: 'playing' } : state;
    case 'pause':
      return state.screen === 'playing' ? { ...state, screen: 'paused', mapOpen: false } : state;
    case 'resume':
      return state.screen === 'paused' || state.screen === 'outro' ? { ...state, screen: 'playing' } : state;
    case 'finish':
      return state.outroShown ? state : { ...state, screen: 'outro', outroShown: true, mapOpen: false, talkingTo: null };
    case 'setVersion':
      return state.version === action.version ? state : { ...state, version: action.version };
    case 'setLang':
      return state.lang === action.lang ? state : { ...state, lang: action.lang };
    case 'toggleMap':
      return state.screen === 'playing' ? { ...state, mapOpen: !state.mapOpen, talkingTo: state.mapOpen ? state.talkingTo : null } : state;
    case 'closeMap':
      return state.mapOpen ? { ...state, mapOpen: false } : state;
    case 'talk': {
      if (state.screen !== 'playing') return state;
      const met = state.met.includes(action.citizenId) ? state.met : [...state.met, action.citizenId];
      return { ...state, talkingTo: action.citizenId, mapOpen: false, met };
    }
    case 'closeDialogue':
      return state.talkingTo === null ? state : { ...state, talkingTo: null };
    case 'quest': {
      const total = Math.max(0, Math.floor(action.total));
      const done = Math.max(0, Math.min(total, Math.floor(action.done)));
      const prev = state.progress[action.id];
      if (prev && prev.done === done && prev.total === total) return state;
      const next = { ...state, progress: { ...state.progress, [action.id]: { done, total } } };
      const finished = allQuestsDone(next.questTotals, next.progress);
      return finished && !next.outroShown && next.screen === 'playing' ? hudReducer(next, { type: 'finish' }) : next;
    }
  }
}

/** Says whether every quest that can be done is done; false when there are none to do. */
export function allQuestsDone(totals: Record<string, number>, progress: Record<string, QuestProgress>): boolean {
  const doable = Object.entries(totals).filter(([, total]) => total > 0);
  return doable.length > 0 && doable.every(([id, total]) => (progress[id]?.done ?? 0) >= total);
}

export interface HudControllerOptions {
  world: WorldData;
  /** The STORY module; the placeholder until story/ lands. */
  story?: HudStory;
  initialLang?: Lang;
  /** Skips the intro card, for tests and previews. */
  skipIntro?: boolean;
}

export interface HudController {
  world: WorldData;
  story: HudStory;
  state: HudState;
  quests: QuestDef[];
  t: HudTranslate;
  /** True while the officer should not walk: a card, the big map or a conversation is open. */
  inputLocked: boolean;
  /** Pass to the Phaser scene. onToggle sets the version it names; it never flips it. */
  events: GameEvents;
  start(): void;
  pause(): void;
  resume(): void;
  setVersion(version: PolicyVersion): void;
  toggleVersion(): void;
  setLang(lang: Lang): void;
  toggleMap(): void;
  closeMap(): void;
  closeDialogue(): void;
}

/** Holds the HUD's state for one world and gives the scene its GameEvents. */
export function useHudController({ world, story = placeholderStory, initialLang = 'en', skipIntro = false }: HudControllerOptions): HudController {
  const [state, dispatch] = useReducer(hudReducer, undefined, (): HudState => ({
    screen: skipIntro ? 'playing' : 'intro',
    version: 'original',
    lang: initialLang,
    mapOpen: false,
    talkingTo: null,
    met: [],
    progress: {},
    questTotals: Object.fromEntries(story.getQuests(world, initialLang).map((quest) => [quest.id, quest.total])),
    outroShown: false,
  }));

  const quests = useMemo(() => story.getQuests(world, state.lang), [story, world, state.lang]);
  const t = useMemo(() => makeTranslate(story, state.lang), [story, state.lang]);

  const events = useMemo<GameEvents>(() => ({
    onTalk: (citizenId) => dispatch({ type: 'talk', citizenId }),
    onToggle: (version) => dispatch({ type: 'setVersion', version: world.hasAmendment ? version : 'original' }),
    onQuestProgress: (id, done, total) => dispatch({ type: 'quest', id, done, total }),
  }), [world.hasAmendment]);

  const setVersion = useCallback((version: PolicyVersion) => {
    if (version === 'amended' && !world.hasAmendment) return;
    dispatch({ type: 'setVersion', version });
  }, [world.hasAmendment]);

  const toggleVersion = useCallback(() => {
    setVersion(state.version === 'original' ? 'amended' : 'original');
  }, [setVersion, state.version]);

  return {
    world,
    story,
    state,
    quests,
    t,
    inputLocked: state.screen !== 'playing' || state.mapOpen || state.talkingTo !== null,
    events,
    start: useCallback(() => dispatch({ type: 'start' }), []),
    pause: useCallback(() => dispatch({ type: 'pause' }), []),
    resume: useCallback(() => dispatch({ type: 'resume' }), []),
    setVersion,
    toggleVersion,
    setLang: useCallback((lang: Lang) => dispatch({ type: 'setLang', lang }), []),
    toggleMap: useCallback(() => dispatch({ type: 'toggleMap' }), []),
    closeMap: useCallback(() => dispatch({ type: 'closeMap' }), []),
    closeDialogue: useCallback(() => dispatch({ type: 'closeDialogue' }), []),
  };
}
