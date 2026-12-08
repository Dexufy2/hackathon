import { memo, useId, type CSSProperties, type ReactNode } from 'react';
import type { PersonKind, Side } from './humanTransformationContent';
import type { Placed, Scene } from './humanTransformationScene';

// Page 03's landscape, drawn once per side: one row of nine people in front of the hills, as the owner's reference
// composes it. After refinement (left of the divider) the world is the institutional blue and every person is drawn
// in light tints; before (right) it is grey, and the three people who meet a barrier are paler still, unseen. Their
// circumstances differ between the drawings, not just their colour: the phone becomes a completed application, the
// rejected form an accepted one, the stairs a ramp. People are built from shapes with weight, clothing and the props
// of their lives, facing the viewer. Nothing here moves after the entrance.

interface Palette {
  skin: string; skin2: string; hair: string; grey: string;
  c1: string; c1s: string; c2: string; c2s: string; c3: string; c3s: string; c4: string; c4s: string;
  shoe: string; paper: string; ink: string; frame: string;
}

interface World {
  sky: string; far: string; near: string; shadow: string; dot: string; node: string; link: string;
  mark: string; ring: 'dashed' | 'solid'; step: string; stepEdge: string;
  people: Palette; unseen: Palette;
}

const afterPeople: Palette = {
  skin: '#EEF4FB', skin2: '#D9E6F4', hair: '#7FA3CB', grey: '#F7FAFD',
  c1: '#C6DAEF', c1s: '#B2CBE7', c2: '#8DB0D8', c2s: '#7FA4CF', c3: '#A8C5E6', c3s: '#98B9DE', c4: '#E4EEF8', c4s: '#D3E2F2',
  shoe: '#6E96C6', paper: '#FFFFFF', ink: '#123F69', frame: '#5D86B5',
};

const worlds: Record<Side, World> = {
  after: {
    sky: '#123F69', far: '#15466F', near: '#174D7D', shadow: '#0F3A63', dot: '#BBD5EF', node: '#BBD5EF', link: '#6F98C6',
    mark: '#A7E5D1', ring: 'solid', step: '#21598F', stepEdge: '#6F98C6',
    people: afterPeople,
    unseen: afterPeople,
  },
  before: {
    sky: '#E4E7EC', far: '#DADEE4', near: '#D0D5DD', shadow: '#BEC4CD', dot: '#8491A3', node: '#8491A3', link: '#8491A3',
    mark: '#B42318', ring: 'dashed', step: '#BCC2CB', stepEdge: '#EEF0F3',
    people: {
      skin: '#8C97A6', skin2: '#7E8999', hair: '#3E4858', grey: '#B9C0CA',
      c1: '#64748B', c1s: '#58687F', c2: '#4E5A6D', c2s: '#454F61', c3: '#76849A', c3s: '#6A788E', c4: '#97A2B3', c4s: '#8A96A8',
      shoe: '#3A4454', paper: '#F2F4F7', ink: '#475569', frame: '#3E4858',
    },
    unseen: {
      skin: '#BAC1CA', skin2: '#B0B7C1', hair: '#8F97A3', grey: '#CDD2D9',
      c1: '#A4ABB5', c1s: '#9AA2AD', c2: '#949CA8', c2s: '#8B939F', c3: '#ADB4BE', c3s: '#A3AAB5', c4: '#C2C8D0', c4s: '#B8BEC7',
      shoe: '#8B939F', paper: '#F2F4F7', ink: '#8B939F', frame: '#8F97A3',
    },
  },
};

const at = (ms: number) => ({ '--d': `${Math.round(ms)}ms` }) as CSSProperties;

function Limb({ d, w = 7.2, c }: { d: string; w?: number; c: string }) {
  return <path d={d} fill="none" stroke={c} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" />;
}

/* Shared parts of a standing figure, facing the viewer, feet at (0, 0), about 112 units tall. */

const TORSO = 'M-14-76C-14-82-10.5-84.5-6-84.5H6C10.5-84.5 14-82 14-76L12.6-49H-12.6Z';
const TUNIC = 'M-14-76C-14-82-10.5-84.5-6-84.5H6C10.5-84.5 14-82 14-76L16.4-31H-16.4Z';
const LEFT_ARM = 'M-12.4-80C-15.6-71-17-61-16.6-52';
const RIGHT_ARM = 'M12.4-80C15.6-71 17-61 16.6-52';
const RIGHT_ARM_FRONT = 'M12.4-80C15.8-70 15-61 7.8-57';
const LEFT_ARM_FRONT = 'M-12.4-80C-15.8-70-15-61-7.8-57';
const LEFT_HAND = [-16.6, -49.4] as const;
const RIGHT_HAND = [16.6, -49.4] as const;
const FRONT_HAND = [6.4, -56.6] as const;

function Face({ p, y = -100 }: { p: Palette; y?: number }) {
  return (
    <>
      <rect x="-3.2" y={y + 8} width="6.4" height="9" fill={p.skin2} />
      <ellipse cy={y} rx="9" ry="10" fill={p.skin} />
    </>
  );
}

function Hand({ at: [x, y], p }: { at: readonly [number, number]; p: Palette }) {
  return <circle cx={x} cy={y} r="3.7" fill={p.skin} />;
}

function Legs({ p, colour, rolled }: { p: Palette; colour: string; rolled?: boolean }) {
  return (
    <>
      <Limb d="M-5.6-50L-6.2-7" w={10.4} c={colour} />
      <Limb d="M5.6-50L6.2-7" w={10.4} c={colour} />
      {rolled && (
        <>
          <rect x="-11.4" y="-17" width="10.4" height="4" rx="1" fill={colour} />
          <rect x="1" y="-17" width="10.4" height="4" rx="1" fill={colour} />
          <Limb d="M-6.2-12L-6.2-7" w={8} c={p.skin} />
          <Limb d="M6.2-12L6.2-7" w={8} c={p.skin} />
        </>
      )}
    </>
  );
}

function Shoes({ p }: { p: Palette }) {
  return (
    <>
      <rect x="-13" y="-7" width="11.6" height="7" rx="3.5" fill={p.shoe} />
      <rect x="1.4" y="-7" width="11.6" height="7" rx="3.5" fill={p.shoe} />
    </>
  );
}

const HAIR_SHORT = 'M-9.2-99C-9.8-107.5-5.2-111.2 0-111.2C5.2-111.2 9.8-107.5 9.2-99C8-102.6 5.2-104.4 1.4-104.8C-3.4-105.2-7.4-103-9.2-99Z';
const HAIR_RECEDING = 'M-9.3-99.5C-9.7-106-6.4-109.6 0-109.6C6.4-109.6 9.7-106 9.3-99.5C8.4-101.6 7.2-102.8 5.6-103.2C2-104-2-104-5.6-103.2C-7.2-102.8-8.4-101.6-9.3-99.5Z';
const HAIR_FULL = 'M-9.6-97C-10.6-107-5.6-111.6 0-111.6C5.6-111.6 10.6-107 9.6-97C9.2-100.6 7.8-103.4 4.6-104.6C1.4-105.8-3.6-105.6-6.4-103.8C-8.4-102.4-9.4-100-9.6-97Z';
const TUDUNG = 'M-11.4-98C-11.4-107.6-6.6-112.4 0-112.4C6.6-112.4 11.4-107.6 11.4-98C11.4-93 12.6-89.4 15.4-86C15.8-79.4 9.4-73.8 0-73.8C-9.4-73.8-15.8-79.4-15.4-86C-12.6-89.4-11.4-93-11.4-98Z';

function Glasses({ colour, y = -99.6 }: { colour: string; y?: number }) {
  return (
    <g fill="none" stroke={colour} strokeWidth="1.1">
      <circle cx="-3.8" cy={y} r="2.7" />
      <circle cx="3.8" cy={y} r="2.7" />
      <path d={`M-1.1 ${y}h2.2`} />
    </g>
  );
}

/* Props */

function Paper({ x, y, p, verdict, mark, rotate = -6 }: { x: number; y: number; p: Palette; verdict?: 'no' | 'yes'; mark: string; rotate?: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate})`}>
      <rect x="-7" y="-9.5" width="14" height="18" rx="1.2" fill={p.paper} />
      {[-6, -3, 0].map((line) => <path key={line} d={`M-4.4 ${line}h${line === 0 ? 5.4 : 8.8}`} stroke={p.ink} strokeOpacity=".45" strokeWidth="1.1" />)}
      {verdict && (
        <g transform="translate(3.4 4.6)">
          <circle r="3.6" fill={mark} />
          {verdict === 'no'
            ? <path d="M-1.4-1.4L1.4 1.4M1.4-1.4L-1.4 1.4" stroke={p.paper} strokeWidth="1.2" strokeLinecap="round" />
            : <path d="M-1.7.1L-.5 1.3L1.8-1.2" fill="none" stroke="#123F69" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />}
        </g>
      )}
    </g>
  );
}

function Phone({ x, y, p }: { x: number; y: number; p: Palette }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(-8)`}>
      <rect x="-3.6" y="-6.4" width="7.2" height="12.4" rx="1.6" fill={p.frame} />
      <rect x="-2.5" y="-5" width="5" height="9" rx=".6" fill={p.c4} />
    </g>
  );
}

function Cane({ hand, colour, toward = -1 }: { hand: readonly [number, number]; colour: string; toward?: 1 | -1 }) {
  const [x, y] = hand;
  return <path d={`M${x + toward * 4.6} ${y - 2.4}C${x + toward * 4.6} ${y - 6.6} ${x - toward * .2} ${y - 6.8} ${x - toward * .6} ${y - 3}L${x + toward * 3.2} 0`} fill="none" stroke={colour} strokeWidth="2.4" strokeLinecap="round" />;
}

/* The nine people and two children. */

interface FigureProps { p: Palette; side: Side; mark: string }

function ElderWoman({ p, side, mark }: FigureProps) {
  return (
    <g>
      <path d="M-13-33L-14.4-5H14.4L13-33Z" fill={p.c1} />
      <Shoes p={p} />
      <Limb d={LEFT_ARM} c={p.c3s} />
      <Hand at={LEFT_HAND} p={p} />
      <Cane hand={LEFT_HAND} colour={p.frame} />
      <Face p={p} />
      <path d={TUNIC} fill={p.c3} />
      <path d="M-16.4-31H16.4" stroke={p.c3s} strokeWidth="1.2" />
      <path d={TUDUNG} fill={p.c4} />
      <ellipse cy="-99" rx="6.6" ry="8" fill={p.skin} />
      <Limb d={RIGHT_ARM_FRONT} c={p.c3s} />
      <Hand at={FRONT_HAND} p={p} />
      {side === 'before'
        ? <Phone x={FRONT_HAND[0] - 1} y={FRONT_HAND[1] - 7} p={p} />
        : <Paper x={FRONT_HAND[0] - 2} y={FRONT_HAND[1] - 8} p={p} verdict="yes" mark={mark} />}
    </g>
  );
}

function Worker({ p }: FigureProps) {
  return (
    <g>
      <Legs p={p} colour={p.c2} />
      <rect x="-13.6" y="-8" width="12.4" height="8" rx="3" fill={p.shoe} />
      <rect x="1.2" y="-8" width="12.4" height="8" rx="3" fill={p.shoe} />
      <Limb d={LEFT_ARM} c={p.c1s} />
      <Limb d={RIGHT_ARM} c={p.c1s} />
      <Hand at={LEFT_HAND} p={p} />
      <Hand at={RIGHT_HAND} p={p} />
      <Face p={p} />
      <path d={TORSO} fill={p.c1} />
      <path d="M-6-84.6L-1-84L-3.8-79.4ZM6-84.6L1-84L3.8-79.4Z" fill={p.c1s} />
      <path d="M0-84V-74" stroke={p.c1s} strokeWidth="1.2" />
      <rect x="-13.4" y="-64" width="26.8" height="4.2" fill={p.c4} />
      <path d="M-13.2-50.6H13.2" stroke={p.c2} strokeWidth="2.6" />
      <path d={HAIR_SHORT} fill={p.hair} />
      <path d="M-9.4-102C-9.4-110.5-5-113 0-113C5-113 9.4-110.5 9.4-102Z" fill={p.c2} />
      <path d="M-9.8-102.6Q0-99.4 9.8-102.6L10.8-100.2Q0-96.8-10.8-100.2Z" fill={p.c2s} />
    </g>
  );
}

function Farmer({ p }: FigureProps) {
  return (
    <g>
      <Legs p={p} colour={p.c2} rolled />
      <Shoes p={p} />
      <Limb d="M-12.4-80C-15.6-71-17-61-16.6-52" c={p.skin2} />
      <Limb d="M12.4-80C15.6-71 17-61 16.6-52" c={p.skin2} />
      <Limb d="M-12.4-80C-14-75.6-14.8-72-15.4-68" w={9} c={p.c3} />
      <Limb d="M12.4-80C14-75.6 14.8-72 15.4-68" w={9} c={p.c3} />
      <Hand at={LEFT_HAND} p={p} />
      <Hand at={RIGHT_HAND} p={p} />
      <Face p={p} />
      <path d={TORSO} fill={p.c3} />
      <path d="M-3.4-84.5L0-78.6L3.4-84.5Z" fill={p.skin2} />
      <path d="M-6.8-85.4Q0-81.4 6.8-85.4M-6.8-85.4C-7.6-79-7.8-74-7-68.6M6.8-85.4C7.6-79 7.8-74 7-68.6" fill="none" stroke={p.c4} strokeWidth="3.6" strokeLinecap="round" />
      <path d={HAIR_SHORT} fill={p.hair} />
      <ellipse cy="-106" rx="17.4" ry="3.4" fill={p.c4s} />
      <path d="M-8-106.4C-7.6-114.6 7.6-114.6 8-106.4Z" fill={p.c4s} />
      <path d="M-8-107.6Q0-105.6 8-107.6" fill="none" stroke={p.c2} strokeWidth="1.4" />
    </g>
  );
}

function Child({ p, backpack }: { p: Palette; backpack: boolean }) {
  return (
    <g transform="scale(.6)">
      {backpack && <rect x="-14" y="-90" width="28" height="30" rx="7" fill={p.c1s} />}
      <Limb d="M-5.2-50L-5.6-7" w={9.6} c={p.skin} />
      <Limb d="M5.2-50L5.6-7" w={9.6} c={p.skin} />
      <path d="M-13-58L-13.8-38H13.8L13-58Z" fill={p.c2} />
      <Shoes p={p} />
      <Limb d="M12.4-80C15.6-71 17-61 16.6-52" w={8} c={p.c4s} />
      <Limb d="M-12.4-80C-15.4-81.6-18.6-83.2-21.6-84.6" w={8} c={p.c4s} />
      <Hand at={RIGHT_HAND} p={p} />
      <Face p={p} y={-98} />
      <path d="M-14-76C-14-82-10.5-84.5-6-84.5H6C10.5-84.5 14-82 14-76L13.4-56H-13.4Z" fill={p.c4} />
      <path d="M-3.6-84.5L0-79.2L3.6-84.5" fill="none" stroke={p.c4s} strokeWidth="1.8" />
      {backpack && <path d="M-9-84V-62M9-84V-62" stroke={p.c1s} strokeWidth="3.4" strokeLinecap="round" />}
      <path d="M-9.4-95.6C-10.4-105.6-5.4-110.2 0-110.2C5.4-110.2 10.4-105.6 9.4-95.6C8.6-99.6 6-102.4 1.6-102.8C-3.4-103.4-7.8-101-9.4-95.6Z" fill={p.hair} />
    </g>
  );
}

function Mother({ p, side, mark }: FigureProps) {
  return (
    <g>
      <g transform="translate(34 0)"><Child p={p} backpack={side === 'after'} /></g>
      <Legs p={p} colour={p.c2} />
      <Shoes p={p} />
      <circle cy="-111.6" r="4.8" fill={p.hair} />
      <Limb d={LEFT_ARM} c={p.c3s} />
      <Hand at={LEFT_HAND} p={p} />
      <Limb d="M12.4-80C15.6-71 18.6-60 20.6-53" c={p.c3s} />
      <circle cx="21" cy="-51.2" r="3.7" fill={p.skin} />
      <Face p={p} />
      <path d="M-14-76C-14-82-10.5-84.5-6-84.5H6C10.5-84.5 14-82 14-76L13.4-46H-13.4Z" fill={p.c3} />
      <path d="M-5-84.6L0-79.8L5-84.6" fill="none" stroke={p.c3s} strokeWidth="1.6" />
      <path d={HAIR_FULL} fill={p.hair} />
      <Limb d={LEFT_ARM_FRONT} c={p.c3s} />
      <Hand at={[-FRONT_HAND[0], FRONT_HAND[1]]} p={p} />
      <Paper x={-FRONT_HAND[0] + 1} y={FRONT_HAND[1] - 8} p={p} verdict={side === 'before' ? 'no' : 'yes'} mark={mark} rotate={6} />
    </g>
  );
}

function YoungWoman({ p }: FigureProps) {
  return (
    <g>
      <Legs p={p} colour={p.c2} />
      <Shoes p={p} />
      <Limb d={LEFT_ARM} c={p.c1s} />
      <Limb d={RIGHT_ARM} c={p.c1s} />
      <Hand at={LEFT_HAND} p={p} />
      <Hand at={RIGHT_HAND} p={p} />
      <Face p={p} />
      <path d="M-14-76C-14-82-10.5-84.5-6-84.5H6C10.5-84.5 14-82 14-76L15.8-36H-15.8Z" fill={p.c1} />
      <path d="M-3.2-84.5Q0-80.6 3.2-84.5" fill="none" stroke={p.c1s} strokeWidth="1.4" />
      <path d="M-14.2-79C-6-73 4-63 13.6-51.6L14.6-46.6C3.6-57.6-7-66.6-14.8-71.6Z" fill={p.c4} />
      <path d={HAIR_FULL} fill={p.hair} />
      {[-90, -84, -78, -72].map((y, index) => <ellipse key={y} cx={8.6 + index * .9} cy={y} rx="2.6" ry="3.6" fill={p.hair} />)}
      <circle cx="12" cy="-67.6" r="1.6" fill={p.c4s} />
    </g>
  );
}

function Father({ p }: FigureProps) {
  return (
    <g>
      <Legs p={p} colour={p.c2} />
      <Shoes p={p} />
      <Limb d={RIGHT_ARM} c={p.c1s} />
      <Hand at={RIGHT_HAND} p={p} />
      <Face p={p} />
      <path d={TORSO} fill={p.c1} />
      <path d="M-3.4-84.5L0-78.6L3.4-84.5Z" fill={p.skin2} />
      <path d="M-8-75c1.6-1.8 3.4-1.8 5 0M3-75c1.6-1.8 3.4-1.8 5 0M-2.6-67c1.6-1.8 3.4-1.8 5 0M-9.4-59c1.6-1.8 3.4-1.8 5 0M4.4-59c1.6-1.8 3.4-1.8 5 0" fill="none" stroke={p.c1s} strokeWidth="1.3" strokeLinecap="round" />
      <path d={HAIR_SHORT} fill={p.hair} />
      <Glasses colour={p.frame} />
      {/* A toddler on his arm. */}
      <g transform="translate(-17 -66)">
        <Limb d="M-2-1L-3 9M3-1L3.6 9" w={4.4} c={p.skin} />
        <path d="M-7-14C-7-18-4.6-19.6-1.6-19.6H1.6C4.6-19.6 7-18 7-14L6.4 1H-6.4Z" fill={p.c4} />
        <rect x="-1.6" y="-23" width="3.2" height="4" fill={p.skin2} />
        <circle cy="-27.2" r="6" fill={p.skin} />
        <path d="M-6-28C-6.4-33.6-3-35.6 0-35.6C3-35.6 6.4-33.6 6-28C5-30.6 2.6-31.4 0-31.4C-2.6-31.4-5-30.6-6-28Z" fill={p.hair} />
        <Limb d="M5-14L10.6-6" w={4} c={p.c4s} />
      </g>
      <Limb d="M-12.4-80C-15.6-71-16.4-64-14.4-60.6C-12.4-57.4-7-58-1.6-60" c={p.c1s} />
      <circle cx="-1" cy="-60.2" r="3.7" fill={p.skin} />
    </g>
  );
}

function Wheelchair({ p, side, step, stepEdge }: FigureProps & { step: string; stepEdge: string }) {
  const spokes = [0, 30, 60, 90, 120, 150];
  return (
    <g>
      {/* The way in: stairs before, a ramp after. */}
      {side === 'before' ? (
        <g>
          <rect x="44" y="-20" width="20" height="20" fill={step} />
          <rect x="34" y="-13.4" width="10" height="13.4" fill={step} />
          <rect x="24" y="-6.7" width="10" height="6.7" fill={step} />
          <path d="M24-6.7H34V-13.4H44V-20H64" fill="none" stroke={stepEdge} strokeWidth="1.4" />
        </g>
      ) : (
        <g>
          <rect x="44" y="-20" width="20" height="20" fill={step} />
          <path d="M14 0L44-20V0Z" fill={step} />
          <path d="M14 0L44-20H64" fill="none" stroke={stepEdge} strokeWidth="1.4" />
          <path d="M17-14L44-32" stroke={stepEdge} strokeWidth="1.6" strokeLinecap="round" />
          <path d="M26-20V-7M38-28V-15" stroke={stepEdge} strokeWidth="1.2" />
        </g>
      )}
      {/* Chair frame behind the body. */}
      <Limb d="M-14-39L-17.4-69L-25-70" w={3.4} c={p.frame} />
      <Limb d="M15-41L22.6-20L33-20" w={3} c={p.frame} />
      <Limb d="M24.6-11.6L22.8-18" w={2.4} c={p.frame} />
      <circle cx="24.8" cy="-5.6" r="5.4" fill="none" stroke={p.frame} strokeWidth="2.6" />
      {/* The person, seated, facing right. */}
      <Limb d="M-6-44H16.4" w={11.6} c={p.c2} />
      <Limb d="M17-44L23.4-25" w={10} c={p.c2} />
      <rect x="20.6" y="-28.4" width="14.6" height="7.2" rx="3.6" fill={p.shoe} />
      <rect x="-3.2" y="-87" width="6.6" height="9" fill={p.skin2} />
      <path d="M-14-71C-14-79.6-10-81.4-4-81.4H3C10-81.4 13-79 12.6-71L10.8-43H-12.6Z" fill={p.c1} />
      <path d="M-4-81.4L-.4-76.4L3-81.4" fill="none" stroke={p.c1s} strokeWidth="1.4" />
      <ellipse cx="-1" cy="-91.4" rx="9" ry="10" fill={p.skin} />
      <path d="M-10.2-91C-11-100.2-6-102.4-1-102.4C4-102.4 8.4-100.6 8.4-95.4C5.6-97.6 1.6-97.6-1.8-96.6C-5.4-95.6-7.6-93.6-10.2-91Z" fill={p.hair} />
      <Limb d="M7.6-76C13-64 12.6-55 8.4-46" c={p.c1s} />
      <circle cx="8" cy="-44.4" r="3.7" fill={p.skin} />
      {/* The near wheel, in front of the body. */}
      <g transform="translate(-2 -22)">
        <circle r="21.6" fill="none" stroke={p.frame} strokeWidth="3.2" />
        <circle r="17.4" fill="none" stroke={p.frame} strokeWidth="1.1" strokeOpacity=".7" />
        {spokes.map((angle) => <path key={angle} d="M-16.6 0H16.6" stroke={p.frame} strokeWidth=".9" strokeOpacity=".55" transform={`rotate(${angle})`} />)}
        <circle r="3" fill={p.frame} />
      </g>
    </g>
  );
}

function ElderMan({ p }: FigureProps) {
  return (
    <g>
      <Legs p={p} colour={p.c3} />
      <Shoes p={p} />
      <Limb d={LEFT_ARM} c={p.c3s} />
      <Limb d={RIGHT_ARM} c={p.c3s} />
      <Hand at={LEFT_HAND} p={p} />
      <Hand at={RIGHT_HAND} p={p} />
      <Cane hand={RIGHT_HAND} colour={p.frame} toward={1} />
      <Face p={p} />
      <path d="M-14-76C-14-82-10.5-84.5-6-84.5H6C10.5-84.5 14-82 14-76L14.4-40H-14.4Z" fill={p.c3} />
      <path d="M-13.4-58H13.4L14.8-39H-14.8Z" fill={p.c1} />
      <path d="M-6-58L-4-39M2-58L4.6-39" stroke={p.c1s} strokeWidth="1.2" />
      <path d="M-2.6-84.5V-76.6M2.6-84.5V-76.6" stroke={p.c3s} strokeWidth="1.2" />
      <path d={HAIR_RECEDING} fill={p.grey} />
      <path d="M-8.8-104.8L-8.2-113.6H8.2L8.8-104.8Z" fill={p.c2} />
      <Glasses colour={p.frame} />
    </g>
  );
}

function CaneUser({ p }: FigureProps) {
  return (
    <g>
      <Legs p={p} colour={p.c2} />
      <Shoes p={p} />
      <Limb d={LEFT_ARM} c={p.c4s} />
      <Hand at={LEFT_HAND} p={p} />
      <path d="M17.6-50.6L33.6-1" stroke={p.paper} strokeWidth="2.4" strokeLinecap="round" />
      <path d="M31-9L33.6-1" stroke={p.c2} strokeWidth="2.6" strokeLinecap="round" />
      <Limb d={RIGHT_ARM} c={p.c4s} />
      <Hand at={RIGHT_HAND} p={p} />
      <Face p={p} />
      <path d={TORSO} fill={p.c4} />
      <path d="M-5.4-84.6L-1-83.6L-3.6-79Z M5.4-84.6L1-83.6L3.6-79Z" fill={p.c4s} />
      <path d="M0-83.6V-50" stroke={p.c4s} strokeWidth="1.2" />
      {[-76, -68, -60].map((y) => <circle key={y} cx="1.8" cy={y} r=".9" fill={p.c4s} />)}
      <path d={HAIR_SHORT} fill={p.hair} />
    </g>
  );
}

const figures: Record<PersonKind, (props: FigureProps & { step: string; stepEdge: string }) => ReactNode> = {
  elderWoman: ElderWoman,
  worker: Worker,
  farmer: Farmer,
  mother: Mother,
  youngWoman: YoungWoman,
  father: Father,
  wheelchair: Wheelchair,
  elderMan: ElderMan,
  caneUser: CaneUser,
};

function Person({ person, world, side }: { person: Placed; world: World; side: Side }) {
  const Figure = figures[person.kind];
  const p = side === 'before' && person.barrier ? world.unseen : world.people;
  const reveal = 1850 + Math.abs(person.index - 4) * 70;
  return (
    <g className="ht-reveal" style={at(reveal)}>
      <ellipse cx={person.x + (person.kind === 'wheelchair' ? 8 : 0)} cy={person.y} rx={person.kind === 'wheelchair' ? 30 : 18} ry="2.8" fill={world.shadow} opacity=".55" />
      <g transform={`translate(${person.x} ${person.y}) scale(${person.scale})`}>
        <Figure p={p} side={side} mark={world.mark} step={world.step} stepEdge={world.stepEdge} />
      </g>
    </g>
  );
}

function Marker({ person, world, index }: { person: Placed; world: World; index: number }) {
  const marker = person.marker;
  if (!marker) return null;
  const solid = world.ring === 'solid';
  return (
    <g>
      <circle
        cx={person.head.x} cy={person.head.y} r={marker.ring} fill="none" stroke={world.mark} strokeWidth="1.3"
        strokeDasharray={solid ? undefined : '3 3'} className="ht-pop" style={at(2280 + index * 80)}
      />
      <path d={marker.path} fill="none" stroke={world.mark} strokeWidth="1.2" pathLength={1} className="ht-draw" style={at(2340 + index * 80)} />
    </g>
  );
}

/* Page 01's particles and Page 02's nodes, as they sit in the land. */

function Particles({ scene, world }: { scene: Scene; world: World }) {
  return (
    <g>
      {scene.particles.map((particle) => (
        <g key={particle.id} className="ht-travel" style={{ '--ax': `${particle.ax}px`, '--ay': `${particle.ay}px`, '--bx': `${particle.bx}px`, '--by': `${particle.by}px` } as CSSProperties}>
          <circle cx={particle.x} cy={particle.y} r={particle.r} fill={world.dot} opacity={particle.opacity} className="ht-emerge" style={at(particle.delay)} />
        </g>
      ))}
    </g>
  );
}

function Network({ scene, world, side, entering }: { scene: Scene; world: World; side: Side; entering: boolean }) {
  const after = side === 'after';
  const { nodes, links } = scene;
  return (
    <g>
      {after && links.map(([from, to]) => {
        const a = nodes[from]!;
        const b = nodes[to]!;
        return <path key={`${from}-${to}`} d={`M${a.x} ${a.y}L${b.x} ${b.y}`} pathLength={1} className="ht-link ht-draw" stroke={world.link} style={at(2150 + from * 30)} />;
      })}
      {nodes.map((node) => (
        <g key={node.id} className="ht-travel" style={{ '--ax': `${node.ax}px`, '--ay': `${node.ay}px`, '--bx': `${node.bx}px`, '--by': `${node.by}px` } as CSSProperties}>
          {entering && (
            <>
              <path d={`M${node.x} ${node.y}l${node.spoke.dx} ${node.spoke.dy}`} pathLength={1} className="ht-spoke" stroke={world.link} style={at(660 + node.id * 22)} />
              <path d={`M${node.x} ${node.y}l${node.chord.dx} ${node.chord.dy}`} pathLength={1} className="ht-spoke" stroke={world.link} style={at(720 + node.id * 22)} />
            </>
          )}
          <g className="ht-emerge" style={at(node.delay)}>
            {node.barrier ? (
              after ? (
                <>
                  <circle cx={node.x} cy={node.y} r="4.2" fill={world.sky} stroke={world.mark} strokeWidth="1.3" />
                  <circle cx={node.x} cy={node.y} r="1.8" fill={world.mark} />
                </>
              ) : <circle cx={node.x} cy={node.y} r="2.4" fill={world.mark} />
            ) : (
              after ? (
                <>
                  <circle cx={node.x} cy={node.y} r="3.2" fill={world.sky} stroke={world.node} strokeOpacity=".8" strokeWidth="1.1" />
                  <circle cx={node.x} cy={node.y} r="1.2" fill={world.node} />
                </>
              ) : <circle cx={node.x} cy={node.y} r="2.6" fill="none" stroke={world.node} strokeOpacity=".5" strokeWidth="1" strokeDasharray="1.4 2" />
            )}
          </g>
        </g>
      ))}
    </g>
  );
}

/** One side of the landscape. Memoised: dragging the divider never redraws it. */
export const Landscape = memo(function Landscape({ side, scene, entering }: { side: Side; scene: Scene; entering: boolean }) {
  const world = worlds[side];
  const id = useId().replaceAll(':', '');
  const { width, height } = scene;
  return (
    <svg aria-hidden="true" focusable="false" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="xMidYMax slice" className="absolute inset-0 size-full">
      <defs>
        <radialGradient id={`${id}-light`} cx=".5" cy=".62" r=".6">
          <stop offset="0" stopColor={side === 'after' ? '#1F5687' : '#ECEEF2'} stopOpacity=".9" />
          <stop offset="1" stopColor={world.sky} stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width={width} height={height} fill={world.sky} />
      <rect width={width} height={height} fill={`url(#${id}-light)`} />
      <g className="ht-reveal-fade" style={at(1760)}>
        <path d={scene.farHill} fill={world.far} />
      </g>
      <Particles scene={scene} world={world} />
      <Network scene={scene} world={world} side={side} entering={entering} />
      <g className="ht-reveal-fade" style={at(1800)}>
        <path d={scene.nearHill} fill={world.near} />
      </g>
      {scene.people.map((person) => <Person key={person.index} person={person} world={world} side={side} />)}
      {scene.people.filter((person) => person.marker).map((person, index) => <Marker key={person.index} person={person} world={world} index={index} />)}
    </svg>
  );
});
