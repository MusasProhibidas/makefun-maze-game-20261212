// Building a level: carve the maze, find the exit and the solution route,
// then scatter gems worth detouring for, locked doors with their keys,
// and spikes that only punish a wrong turn.

import { LEVELS, seedForLevel } from './config.js';
import { bfsDistances, bfsPath, carveMaze, cellKey, farthestCell } from './maze.js';
import { mulberry32, randomInt, shuffled } from './random.js';

/**
 * Build one level from its fixed seed. The returned world is plain data:
 * the grid, start and exit, the solution route, and Sets/Maps keyed by
 * "x,y" for gems, spikes, keys and doors (a door's value says whether it
 * is still locked). Placement rules that keep every level fair:
 *  - gems alternate between the solution route and the side passages, so
 *    some reward the direct run and some reward exploring;
 *  - each door blocks a cell of the solution route, about 45% of the way
 *    along it (later doors further), and its key waits in a cell nearer
 *    the start than the door, so the key is always reachable first;
 *  - spikes sit only off the solution route: a wrong turn hurts, the
 *    right one never does.
 */
export function buildLevel(index) {
  const spec = LEVELS[index];
  const rng = mulberry32(seedForLevel(index));
  const grid = carveMaze(spec.cols, spec.rows, rng);
  const start = { x: 0, y: 0 };
  const exit = farthestCell(grid, start);
  const solution = [start, ...bfsPath(grid, start, exit)];
  const onSolution = new Set(solution.map((c) => cellKey(c.x, c.y)));
  const distance = bfsDistances(grid, start);
  const used = new Set([cellKey(start.x, start.y), cellKey(exit.x, exit.y)]);

  // Candidate cells split by whether the solution route passes through.
  const candidatePools = () => {
    const route = [];
    const side = [];
    for (let y = 0; y < spec.rows; y++) {
      for (let x = 0; x < spec.cols; x++) {
        const key = cellKey(x, y);
        if (used.has(key) || (distance.get(key) ?? 0) <= 2) continue;
        (onSolution.has(key) ? route : side).push({ x, y });
      }
    }
    return { route, side };
  };

  const gems = new Set();
  {
    const { route, side } = candidatePools();
    const routeGems = shuffled(rng, route);
    const sideGems = shuffled(rng, side);
    for (let i = 0; i < spec.gems; i++) {
      const pool = i % 2 === 0 ? routeGems : sideGems;
      const fallback = i % 2 === 0 ? sideGems : routeGems;
      const cell = pool.pop() ?? fallback.pop();
      if (!cell) break;
      gems.add(cellKey(cell.x, cell.y));
      used.add(cellKey(cell.x, cell.y));
    }
  }

  const doors = new Map();
  const keys = new Set();
  for (let i = 0; i < spec.doors; i++) {
    const at = Math.min(
      solution.length - 2,
      Math.max(2, Math.floor(solution.length * (0.45 + 0.2 * i))),
    );
    let doorCell = solution[at];
    let probe = at;
    while (used.has(cellKey(doorCell.x, doorCell.y)) && probe < solution.length - 2) {
      probe++;
      doorCell = solution[probe];
    }
    doors.set(cellKey(doorCell.x, doorCell.y), true);
    used.add(cellKey(doorCell.x, doorCell.y));

    // The key waits nearer the start than its door: in a perfect maze
    // that guarantees a route to it that never crosses the locked door.
    const doorDistance = distance.get(cellKey(doorCell.x, doorCell.y));
    const keySpots = [];
    for (let y = 0; y < spec.rows; y++) {
      for (let x = 0; x < spec.cols; x++) {
        const key = cellKey(x, y);
        const steps = distance.get(key) ?? Infinity;
        if (!used.has(key) && steps > 2 && steps < doorDistance) {
          keySpots.push({ x, y });
        }
      }
    }
    const keySpotKeys = new Set(keySpots.map((c) => cellKey(c.x, c.y)));
    let keyCell = null;
    for (let attempt = 0; attempt < 10000 && !keyCell; attempt++) {
      const candidate = {
        x: randomInt(rng, spec.cols),
        y: randomInt(rng, spec.rows),
      };
      if (keySpotKeys.has(cellKey(candidate.x, candidate.y))) keyCell = candidate;
    }
    if (keyCell) {
      keys.add(cellKey(keyCell.x, keyCell.y));
      used.add(cellKey(keyCell.x, keyCell.y));
    }
  }

  const spikes = new Set();
  {
    const { side } = candidatePools();
    const spikeSpots = shuffled(rng, side);
    for (let i = 0; i < spec.spikes; i++) {
      const cell = spikeSpots.pop();
      if (!cell) break;
      spikes.add(cellKey(cell.x, cell.y));
      used.add(cellKey(cell.x, cell.y));
    }
  }

  return {
    index,
    spec,
    grid,
    start,
    exit,
    solution,
    onSolution,
    doors,
    keys,
    gems,
    spikes,
    totalGems: gems.size,
    totalCells: spec.cols * spec.rows,
  };
}

/** True when a locked door still bars this cell. */
export function isLockedDoor(world, x, y) {
  return world.doors.get(cellKey(x, y)) === true;
}

/**
 * Shortest route for click-to-walk and the autopilot. A locked door is
 * passable only while the bearer carries a key (stepping in spends it);
 * with no key the route simply does not exist through the door.
 */
export function routeTo(world, from, goal, keysHeld) {
  return bfsPath(world.grid, from, goal, (x, y) => !isLockedDoor(world, x, y) || keysHeld > 0);
}

/**
 * Cells the lantern has revealed: the bearer's cell and its four
 * neighbours, clipped to the maze so the explored count on the minimap
 * is always a count of real cells.
 */
export function revealAround(world, explored, x, y) {
  const spots = [
    [x, y],
    [x + 1, y],
    [x - 1, y],
    [x, y + 1],
    [x, y - 1],
  ];
  for (const [cx, cy] of spots) {
    if (cx >= 0 && cy >= 0 && cx < world.spec.cols && cy < world.spec.rows) {
      explored.add(cellKey(cx, cy));
    }
  }
}
