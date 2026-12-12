// Lumen Labyrinth — shared constants: the five levels, the palette, scoring
// and timing. Every other module reads its numbers from here so the whole
// game can be retuned in one place.

export const GAME_TITLE = 'Lumen Labyrinth';

// Wall bits stored on every cell of the maze grid.
export const WALL = { NORTH: 1, EAST: 2, SOUTH: 4, WEST: 8 };

// The four ways the lantern-bearer can step, with the wall each one crosses
// and the opposite wall on the neighbouring cell.
export const DIRECTIONS = [
  { name: 'north', dx: 0, dy: -1, wall: WALL.NORTH, opposite: WALL.SOUTH },
  { name: 'east', dx: 1, dy: 0, wall: WALL.EAST, opposite: WALL.WEST },
  { name: 'south', dx: 0, dy: 1, wall: WALL.SOUTH, opposite: WALL.NORTH },
  { name: 'west', dx: -1, dy: 0, wall: WALL.WEST, opposite: WALL.EAST },
];

export const directionNamed = (name) => DIRECTIONS.find((d) => d.name === name);

// Five hand-tuned labyrinths. Each seed is fixed (1200 + index * 77) so a
// level always grows the same maze: the screenshots in the repository are
// real states of these exact layouts, and a returning player can learn a
// route the way they would learn a real place.
export const LEVELS = [
  { name: 'First Light', cols: 15, rows: 11, gems: 3, spikes: 2, doors: 0, parSeconds: 60 },
  { name: 'The Long Hall', cols: 17, rows: 13, gems: 4, spikes: 4, doors: 1, parSeconds: 90 },
  { name: 'Twin Keys', cols: 19, rows: 15, gems: 5, spikes: 6, doors: 1, parSeconds: 120 },
  { name: 'The Deep Dark', cols: 21, rows: 17, gems: 6, spikes: 8, doors: 2, parSeconds: 150 },
  { name: 'Heart of the Maze', cols: 23, rows: 19, gems: 8, spikes: 10, doors: 2, parSeconds: 180 },
];

export const seedForLevel = (index) => 1200 + index * 77;

// Scoring: gems reward the detour, keys and doors reward the errand, and
// finishing under par pays ten points for every second saved.
export const POINTS = { gem: 100, key: 50, door: 50 };
export const SPIKE_PENALTY_MS = 5000;

export function timeBonus(parSeconds, levelMs) {
  return Math.max(0, Math.round((parSeconds * 1000 - levelMs) / 100));
}

// Feel: a step glides for 150 ms, a bump shakes for 120 ms, and at most two
// queued steps wait behind the one in flight so input never feels laggy.
export const TIMING = {
  stepMs: 150,
  bumpMs: 120,
  maxQueuedSteps: 2,
  spikeFlashMs: 1100,
};

// The night palette. Indigo stone, warm lantern gold, and one saturated
// colour per thing worth noticing, so the exit is findable at a glance.
export const COLORS = {
  page: '#0b0e1a',
  floorDark: '#171c36',
  floorLight: '#1b2140',
  exploredDark: '#20264a',
  exploredLight: '#232a4d',
  unexplored: '#0d1024',
  wall: '#4a5aa8',
  wallEdge: '#6d7fd6',
  wallDim: '#2a3160',
  player: '#ffd166',
  playerCore: '#fff3d6',
  exit: '#3ddc97',
  gem: '#7ee7ff',
  key: '#ffb703',
  door: '#c77dff',
  doorPanel: '#8e4ec6',
  spike: '#ef476f',
  text: '#eef1ff',
  muted: '#9aa5d6',
  hudLine: '#39437e',
  minimapFill: '#3d4c9e',
  panel: 'rgba(13, 16, 36, 0.92)',
  dim: 'rgba(5, 6, 16, 0.72)',
};

export const HUD_HEIGHT = 64;
export const MINIMAP = { width: 210, height: 150, margin: 16 };
