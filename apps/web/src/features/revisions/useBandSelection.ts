import { useEffect, useRef, useState, type KeyboardEvent, type RefObject } from 'react';
import type { FlowBand } from './outcomeFlowGeometry';

// Which band of the "who moved" chart is chosen, hovered or keyboard-focused, and where focus goes: into the citizen
// list when a band is chosen, back to that band's button when the list closes.

/** The chart's band selection: state, the refs focus moves between, and the handlers the bands and list call. */
export interface BandSelection {
  activeBand: FlowBand | null;
  hoveredKey: string | null;
  focusedKey: string | null;
  /** The band every other band, box and dot dims against: the chosen one, else the focused, else the hovered. */
  focusKey: string | null;
  drawerRef: RefObject<HTMLDivElement | null>;
  bandButtonRefs: RefObject<Map<string, HTMLButtonElement>>;
  toggleBand: (key: string) => void;
  clearSelection: () => void;
  onBandButtonKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void;
  setHovered: (key: string, on: boolean) => void;
  setFocused: (key: string, on: boolean) => void;
}

/** Returns a setter that marks one key on, or clears it only if it is still the marked one. */
function markKey(set: (update: (current: string | null) => string | null) => void) {
  return (key: string, on: boolean) => set((current) => (on ? key : current === key ? null : current));
}

/** Holds the selection of one band of the chart and moves focus between the band buttons and its citizen list. */
export function useBandSelection(bands: readonly FlowBand[]): BandSelection {
  const drawerRef = useRef<HTMLDivElement>(null);
  const bandButtonRefs = useRef(new Map<string, HTMLButtonElement>());
  const restoreBandKey = useRef<string | null>(null);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const [focusedKey, setFocusedKey] = useState<string | null>(null);

  const activeBand = selectedKey ? bands.find((band) => band.key === selectedKey) ?? null : null;

  // Move focus into the opened citizen list when a band is chosen, and restore focus to its band button when cleared.
  useEffect(() => {
    if (activeBand) {
      drawerRef.current?.focus();
    } else if (restoreBandKey.current) {
      bandButtonRefs.current.get(restoreBandKey.current)?.focus();
      restoreBandKey.current = null;
    }
  }, [activeBand]);

  const clearSelection = () => {
    restoreBandKey.current = activeBand?.key ?? null;
    setSelectedKey(null);
  };

  const toggleBand = (key: string) => {
    if (selectedKey === key) {
      clearSelection();
    } else {
      restoreBandKey.current = null;
      setSelectedKey(key);
    }
  };

  const onBandButtonKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'Escape' && selectedKey !== null) {
      event.preventDefault();
      clearSelection();
    }
  };

  return {
    activeBand,
    hoveredKey,
    focusedKey,
    focusKey: activeBand?.key ?? focusedKey ?? hoveredKey,
    drawerRef,
    bandButtonRefs,
    toggleBand,
    clearSelection,
    onBandButtonKeyDown,
    setHovered: markKey(setHoveredKey),
    setFocused: markKey(setFocusedKey),
  };
}
