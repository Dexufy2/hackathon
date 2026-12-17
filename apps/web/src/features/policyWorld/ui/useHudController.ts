import { useCallback, useMemo, useReducer } from 'react';
import * as storyModule from '../story';
import type { GameEvents, Lang, PolicyVersion, WorldCitizen, WorldData } from '../types';
import { endsJourney, journeyOf } from './journey';
import { makeTranslate, type HudStory, type HudTranslate } from './storyAdapter';

// The HUD's state, kept in one reducer so the screen, the Phaser scene and the HUD all read the same truth.
//
// The officer lives one citizen's life: they choose a citizen (select), walk that citizen to each stop of their
// journey (playing), and see how it ends under both versions (ending). The scene reports arrival at step k (1-based)
// as onQuestProgress('journey', k, steps.length); the HUD then opens that stop's card. A blocked or unclear stop, or the
// last stop, leads to the ending. T switches the version and replays the same citizen from the start.
//
// The scene reads `state.playerId`, `state.version` and `state.reached`, resets the walk when the version or the
// player changes, and freezes the player while `inputLocked` is true.

export const JOURNEY_QUEST = 'journey';

export type HudScreen = 'select' | 'playing' | 'paused' | 'ending';

export interface HudState {
  screen: HudScreen;
  version: PolicyVersion;
  lang: Lang;
  /** The citizen the officer is playing, or null before they choose. */
  playerId: string | null;
  /** How many stops the player has reached under the current version. */
  reached: number;
  /** The index of the stop whose card is open, or null. */
  openStop: number | null;
  /** A townsperson the officer is talking to, or null. */
  talkingTo: string | null;
}

type HudAction =
  | { type: 'choose'; citizenId: string }
  | { type: 'chooseAnother' }
  | { type: 'pause' }
  | { type: 'resume' }
  | { type: 'setVersion'; version: PolicyVersion }
  | { type: 'setLang'; lang: Lang }
  | { type: 'arrive'; done: number }
  | { type: 'closeStop'; endsHere: boolean }
  | { type: 'talk'; citizenId: string }
  | { type: 'closeTalk' };

/** Applies one HUD action. Exported for tests. */
export function hudReducer(state: HudState, action: HudAction): HudState {
  switch (action.type) {
    case 'choose':
      return { ...state, screen: 'playing', playerId: action.citizenId, reached: 0, openStop: null, talkingTo: null };
    case 'chooseAnother':
      // Every new citizen starts from the original policy, as the picker says, even after an amended replay.
      return { ...state, screen: 'select', version: 'original', playerId: null, reached: 0, openStop: null, talkingTo: null };
    case 'pause':
      return state.screen === 'playing' ? { ...state, screen: 'paused' } : state;
    case 'resume':
      return state.screen === 'paused' ? { ...state, screen: 'playing' } : state;
    case 'setVersion':
      if (state.version === action.version) return state;
      return {
        ...state,
        version: action.version,
        talkingTo: null,
        reached: 0,
        openStop: null,
        screen: state.screen === 'ending' ? 'playing' : state.screen,
      };
    case 'setLang':
      return state.lang === action.lang ? state : { ...state, lang: action.lang };
    case 'arrive': {
      if (state.screen !== 'playing' || state.playerId === null) return state;
      const done = Math.max(0, Math.floor(action.done));
      if (done === state.reached) return state;
      if (done < state.reached) return { ...state, reached: done };
      return { ...state, reached: done, openStop: done - 1, talkingTo: null };
    }
    case 'closeStop':
      if (state.openStop === null) return state;
      return action.endsHere ? { ...state, openStop: null, screen: 'ending' } : { ...state, openStop: null };
    case 'talk':
      return state.screen === 'playing' && state.openStop === null && action.citizenId !== state.playerId
        ? { ...state, talkingTo: action.citizenId }
        : state;
    case 'closeTalk':
      return state.talkingTo === null ? state : { ...state, talkingTo: null };
  }
}

export interface HudControllerOptions {
  world: WorldData;
  /** The STORY module; story/ by default. */
  story?: HudStory;
  initialLang?: Lang;
  /** Starts already playing this citizen, for tests and previews. */
  initialPlayerId?: string;
}

export interface HudController {
  world: WorldData;
  story: HudStory;
  state: HudState;
  t: HudTranslate;
  /** The citizen being played, or null. */
  player: WorldCitizen | null;
  /** True while the officer should not walk: a card or a conversation is open. */
  inputLocked: boolean;
  /** Pass to the Phaser scene. onToggle sets the version it names; it never flips it. */
  events: GameEvents;
  choose(citizenId: string): void;
  chooseAnother(): void;
  pause(): void;
  resume(): void;
  setVersion(version: PolicyVersion): void;
  toggleVersion(): void;
  setLang(lang: Lang): void;
  /** Closes the open stop card: on to the next stop, or to the ending when this stop ends the walk. */
  closeStop(): void;
  closeTalk(): void;
}

/** Holds the HUD's state for one world and gives the scene its GameEvents. */
export function useHudController({ world, story = storyModule, initialLang = 'en', initialPlayerId }: HudControllerOptions): HudController {
  const [state, dispatch] = useReducer(hudReducer, undefined, (): HudState => {
    const validInitialPlayerId =
      initialPlayerId && world.citizens.some((citizen) => citizen.id === initialPlayerId) ? initialPlayerId : null;
    return {
      screen: validInitialPlayerId ? 'playing' : 'select',
      version: 'original',
      lang: initialLang,
      playerId: validInitialPlayerId,
      reached: 0,
      openStop: null,
      talkingTo: null,
    };
  });

  const t = useMemo(() => makeTranslate(story, state.lang), [story, state.lang]);
  const player = useMemo(() => world.citizens.find((citizen) => citizen.id === state.playerId) ?? null, [world, state.playerId]);

  const events = useMemo<GameEvents>(() => ({
    onTalk: (citizenId) => dispatch({ type: 'talk', citizenId }),
    onToggle: (version) => dispatch({ type: 'setVersion', version: world.hasAmendment ? version : 'original' }),
    onQuestProgress: (questId, done) => {
      if (questId === JOURNEY_QUEST) dispatch({ type: 'arrive', done });
    },
  }), [world.hasAmendment]);

  const setVersion = useCallback((version: PolicyVersion) => {
    if (version === 'amended' && !world.hasAmendment) return;
    dispatch({ type: 'setVersion', version });
  }, [world.hasAmendment]);

  const toggleVersion = useCallback(() => {
    setVersion(state.version === 'original' ? 'amended' : 'original');
  }, [setVersion, state.version]);

  const closeStop = useCallback(() => {
    if (state.openStop === null || !player) return;
    const steps = journeyOf(player, state.version).steps;
    const step = steps[state.openStop];
    const endsHere = !step || endsJourney(step) || state.openStop >= steps.length - 1;
    dispatch({ type: 'closeStop', endsHere });
  }, [player, state.openStop, state.version]);

  return {
    world,
    story,
    state,
    t,
    player,
    inputLocked: state.screen !== 'playing' || state.openStop !== null || state.talkingTo !== null,
    events,
    choose: useCallback((citizenId: string) => dispatch({ type: 'choose', citizenId }), []),
    chooseAnother: useCallback(() => dispatch({ type: 'chooseAnother' }), []),
    pause: useCallback(() => dispatch({ type: 'pause' }), []),
    resume: useCallback(() => dispatch({ type: 'resume' }), []),
    setVersion,
    toggleVersion,
    setLang: useCallback((lang: Lang) => dispatch({ type: 'setLang', lang }), []),
    closeStop,
    closeTalk: useCallback(() => dispatch({ type: 'closeTalk' }), []),
  };
}
