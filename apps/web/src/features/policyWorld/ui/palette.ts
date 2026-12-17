// The Policy World palette: the colours the engine paints the town with, and the status colours its markers use.
// A friendly Malaysian town on a sunny afternoon: lawns and padang, shophouse fronts in soft paint, clay-tile roofs,
// kampung timber, rain trees and hibiscus, with asphalt roads in white and yellow lines. The aid office wears
// Signboard blue so the one civic building ties back to Civic Zero.
//
// Status is never colour alone. Every status marker floats above a citizen on a white sign plate with a 2 px Ink
// edge, so the plate reads at 3:1 or more against any ground (Ink on grass 8.6:1, white on asphalt 6.1:1). Inside
// the plate each status keeps the Civic Zero sign shape: circle with a tick, stop octagon with a cross, dashed circle
// with "?", square with a dash, and the warning diamond for "newly blocked". The ratios below were measured.
//
// Phaser takes numbers (0xRRGGBB); CSS and SVG take strings. Both are exported so the engine and the HUD never drift.

/** A colour as a CSS string and as the number Phaser expects. */
export interface WorldColour {
  css: string;
  hex: number;
}

/** Builds a colour from its CSS hex string. */
function colour(css: string): WorldColour {
  return { css, hex: Number.parseInt(css.slice(1), 16) };
}

/** The ground, streets, buildings, plants and people of the town. */
export const worldPalette = {
  // Ground
  grass: colour('#9CC87A'),          // sunny lawn and padang
  grassShade: colour('#7FB35E'),     // lawn under trees, field edges
  laterite: colour('#D9A877'),       // red-earth kampung path
  plaza: colour('#EDE4D0'),          // town square tiles
  pavement: colour('#E4DCCB'),       // pavements and the five-foot way
  kerb: colour('#C9C2B3'),
  water: colour('#62B0D0'),          // river and monsoon drain
  waterDeep: colour('#3F8FB3'),

  // Roads: white centre dashes and yellow edge lines, as on Malaysian town roads
  road: colour('#5B636E'),
  roadLine: colour('#F4F4F0'),       // 5.5:1 on road
  roadEdge: colour('#F2C230'),       // 3.6:1 on road
  parking: colour('#6A727D'),

  // Shophouse fronts, roofs and arcade shadow
  shopButter: colour('#F3D9A4'),
  shopMint: colour('#A9D8C6'),
  shopCoral: colour('#F2B8A8'),
  shopSky: colour('#B7D3EE'),
  shopCream: colour('#F4EBDD'),
  shopLilac: colour('#E7C1DC'),
  roofClay: colour('#B8553A'),
  roofClayDark: colour('#9E4630'),
  arcadeShadow: colour('#CBBFA8'),
  windowGlass: colour('#3F5468'),
  shutter: colour('#6F8F7A'),

  // Kampung houses
  timber: colour('#A8744C'),
  timberDark: colour('#7A4F31'),
  zincRoof: colour('#A3ADB7'),

  // The aid office: the one civic building, in Signboard blue with a white board
  civicRoof: colour('#0C4A8C'),
  civicWall: colour('#F4F6F9'),
  civicSign: colour('#FFFFFF'),      // white lettering on civicRoof measures 8.9:1

  // Plants
  canopy: colour('#3E8A4F'),
  canopyLight: colour('#5FA65A'),
  palmFrond: colour('#4C9A45'),
  trunk: colour('#7B5A3C'),
  hibiscus: colour('#D8433A'),
  bougainvillea: colour('#D94F9C'),
  frangipani: colour('#FFF4D6'),

  // Cars: friendly paint, never a police or emergency livery
  carMustard: colour('#E9B949'),
  carBlue: colour('#3B82C4'),
  carCoral: colour('#E36B5B'),
  carWhite: colour('#F4F1EA'),
  carGlass: colour('#2E3E50'),
  tyre: colour('#2A2F36'),

  // People: the player is the officer in Signboard blue with a yellow lanyard
  officerShirt: colour('#0C4A8C'),
  officerLanyard: colour('#FFD34D'),
  skin: ['#6B4129', '#8D5A3B', '#B57A55', '#D7A07A', '#F0C9A5'].map(colour),
  hair: ['#1E1A17', '#3B2A20', '#5A4334'].map(colour),
  clothing: ['#F2B8A8', '#B7D3EE', '#A9D8C6', '#F3D9A4', '#E36B5B', '#3B82C4', '#E9B949', '#F4EBDD', '#6F8F7A'].map(colour),

  // Light and shade
  ink: colour('#15202E'),
  shadow: colour('#15202E'),         // draw at 18% alpha under people, cars and buildings
  white: colour('#FFFFFF'),
} as const;

/** Alpha for soft shadows under people, cars and buildings. */
export const worldShadowAlpha = 0.18;

/**
 * Status colours for markers, celebrations and the minimap. Each sits on the white sign plate (statusPlate) and keeps
 * its Civic Zero shape. Measured on white: helped 5.0:1, blocked 5.5:1, not covered 6.1:1; unclear is an amber fill
 * whose "?" and edge are Ink (8.7:1 on the amber), so the shape never depends on the amber.
 */
export const statusPalette = {
  helped: colour('#1B7F45'),         // eligible, and newly helped: solid circle with a white tick
  blocked: colour('#C62E24'),        // blocked: stop octagon with a white cross
  newlyBlocked: colour('#C62E24'),   // newly blocked by the amendment: warning diamond with "!", same red
  unclear: colour('#F2B227'),        // unclear: amber dashed circle with an Ink "?"
  notCovered: colour('#5C636E'),     // not covered: grey square with a dash
  plate: colour('#FFFFFF'),          // the sign plate behind every marker
  plateEdge: colour('#15202E'),      // 2 px edge round the plate
  glyph: colour('#FFFFFF'),          // tick and cross on helped and blocked
  glyphOnAmber: colour('#15202E'),   // the "?" on unclear
} as const;

/** The talk ring round the citizen in reach: an Ink ring outside a yellow ring, like the app's focus ring on the rail. */
export const talkRing = {
  outer: colour('#15202E'),          // 8.6:1 on grass
  inner: colour('#FFD34D'),          // 4.3:1 on asphalt
} as const;

/** Confetti for a newly helped citizen, and the cloud over a newly blocked one. */
export const reactionPalette = {
  celebrate: ['#FFD34D', '#1B7F45', '#FFFFFF', '#B7D3EE', '#F2B8A8'].map(colour),
  distressCloud: colour('#8E99A6'),
  distressRain: colour('#62B0D0'),
} as const;

/** Minimap fills, shared by the HUD's map frame so the small map matches the town. */
export const minimapPalette = {
  ground: worldPalette.grass,
  road: worldPalette.road,
  water: worldPalette.water,
  block: worldPalette.shopCream,
  district: worldPalette.ink,        // district outlines at 25% alpha
  player: colour('#0C4A8C'),
  playerRing: colour('#FFFFFF'),
  aidOffice: worldPalette.civicRoof,
} as const;
