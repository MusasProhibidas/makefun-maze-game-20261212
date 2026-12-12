// Screenshot scenes. Each ?shot= value poses a real state of the game by
// actually playing it with a shortest-route autopilot — same rules, same
// scoring, simulated clock — so the four repository screenshots are honest
// renders of this code, never mock-ups:
//   title  level 1 fresh behind the title card
//   play   thirty steps in, chasing gems, minimap half filled
//   door   level 2, key in hand, standing before the locked door
//   win    a complete winning run through all five levels

import { LEVELS } from './config.js';
import { routeTo } from './world.js';

const parseCell = (key) => {
  const [x, y] = key.split(',').map(Number);
  return { x, y };
};

/** The shortest route to any of a set of cells, or null if none reach. */
function routeToNearest(game, cellKeys) {
  let best = null;
  for (const key of cellKeys) {
    const route = routeTo(game.world, game.player, parseCell(key), game.keysHeld);
    if (route && (best === null || route.length < best.length)) best = route;
  }
  return best;
}

/** Walk a whole route instantly, stopping if the level ends on the way. */
function walkRoute(game, route) {
  if (!route) return 0;
  let steps = 0;
  for (const cell of route) {
    if (!game.stepInstantTo(cell)) break;
    steps++;
    if (game.screen !== 'playing') break;
  }
  return steps;
}

function shotTitle(game) {
  game.resetRun({ simulated: true });
  game.screen = 'title';
}

function shotPlay(game) {
  game.resetRun({ simulated: true });
  game.screen = 'playing';
  // Chase the nearest gem, again and again, for thirty steps: the fog
  // lifts along the way and the minimap fills exactly as in real play.
  for (let step = 0; step < 30 && game.screen === 'playing'; step++) {
    const route =
      routeToNearest(game, game.world.gems) ??
      routeTo(game.world, game.player, game.world.exit, game.keysHeld);
    if (!route || route.length === 0) break;
    if (!game.stepInstantTo(route[0])) break;
  }
}

function shotDoor(game) {
  game.resetRun({ simulated: true });
  game.loadLevel(1);
  game.screen = 'playing';
  // Fetch the key first, then walk to the door and stop on its threshold,
  // key in hand — the moment the locked-door rule matters most.
  walkRoute(game, routeToNearest(game, game.world.keys));
  const doorKeys = [...game.world.doors.keys()];
  if (doorKeys.length > 0) {
    const route = routeTo(game.world, game.player, parseCell(doorKeys[0]), game.keysHeld);
    if (route && route.length > 1) walkRoute(game, route.slice(0, -1));
  }
}

function shotWin(game) {
  game.resetRun({ simulated: true });
  game.screen = 'playing';
  // A full winning run: head for the exit, detouring for a key whenever a
  // locked door bars the way, gathering whatever gems the route crosses.
  for (let level = 0; level < LEVELS.length; level++) {
    let guard = 0;
    while (game.screen === 'playing' && guard++ < 4000) {
      const toExit = routeTo(game.world, game.player, game.world.exit, game.keysHeld);
      const route = toExit ?? routeToNearest(game, game.world.keys);
      if (!route || route.length === 0) break;
      if (!game.stepInstantTo(route[0])) break;
    }
    if (game.screen === 'levelComplete') {
      game.loadLevel(game.levelIndex + 1);
      game.screen = 'playing';
    }
  }
}

const SCENES = {
  title: shotTitle,
  play: shotPlay,
  door: shotDoor,
  win: shotWin,
};

/** Pose the named scene, if it is one of ours. */
export function applyShot(game, name) {
  const scene = SCENES[name];
  if (scene) scene(game);
}
