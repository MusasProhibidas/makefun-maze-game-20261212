// Maze geometry: carving a perfect maze with a recursive backtracker,
// and the breadth-first searches the game leans on for the exit, the
// solution route, click-to-walk and the screenshot autopilot.

import { DIRECTIONS, WALL } from './config.js';
import { shuffled } from './random.js';

export const cellKey = (x, y) => `${x},${y}`;

export function inside(grid, x, y) {
  return x >= 0 && y >= 0 && x < grid.cols && y < grid.rows;
}

/** The wall mask of one cell (bits from WALL). */
export function wallsAt(grid, x, y) {
  return grid.cells[y * grid.cols + x];
}

/** True when no wall blocks a step from (x, y) along `direction`. */
export function isOpen(grid, x, y, direction) {
  return (wallsAt(grid, x, y) & direction.wall) === 0;
}

/** Every neighbour reachable in one step, as {x, y, direction}. */
export function openNeighbours(grid, x, y) {
  const found = [];
  for (const direction of DIRECTIONS) {
    const nx = x + direction.dx;
    const ny = y + direction.dy;
    if (inside(grid, nx, ny) && isOpen(grid, x, y, direction)) {
      found.push({ x: nx, y: ny, direction });
    }
  }
  return found;
}

/**
 * Carve a perfect maze (exactly one route between any two cells) with an
 * iterative recursive backtracker: walk, knock down a wall into a random
 * unvisited neighbour, backtrack out of dead ends. The seeded generator
 * makes the carving identical on every run.
 */
export function carveMaze(cols, rows, rng) {
  const cells = new Array(cols * rows).fill(
    WALL.NORTH | WALL.EAST | WALL.SOUTH | WALL.WEST,
  );
  const grid = { cols, rows, cells };
  const visited = new Set([cellKey(0, 0)]);
  const stack = [{ x: 0, y: 0 }];

  while (stack.length > 0) {
    const current = stack[stack.length - 1];
    const options = [];
    for (const direction of DIRECTIONS) {
      const nx = current.x + direction.dx;
      const ny = current.y + direction.dy;
      if (inside(grid, nx, ny) && !visited.has(cellKey(nx, ny))) {
        options.push({ x: nx, y: ny, direction });
      }
    }
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const chosen = shuffled(rng, options)[0];
    cells[current.y * cols + current.x] &= ~chosen.direction.wall;
    cells[chosen.y * cols + chosen.x] &= ~chosen.direction.opposite;
    visited.add(cellKey(chosen.x, chosen.y));
    stack.push({ x: chosen.x, y: chosen.y });
  }
  return grid;
}

/**
 * Breadth-first distances from a start cell. `passable(x, y)` may veto
 * entering a cell (a locked door, say); the start cell is always allowed.
 * Returns a Map from cellKey to step count.
 */
export function bfsDistances(grid, start, passable = () => true) {
  const distance = new Map([[cellKey(start.x, start.y), 0]]);
  const queue = [{ x: start.x, y: start.y }];
  for (let head = 0; head < queue.length; head++) {
    const current = queue[head];
    const steps = distance.get(cellKey(current.x, current.y));
    for (const next of openNeighbours(grid, current.x, current.y)) {
      const key = cellKey(next.x, next.y);
      if (!distance.has(key) && passable(next.x, next.y)) {
        distance.set(key, steps + 1);
        queue.push(next);
      }
    }
  }
  return distance;
}

/**
 * The shortest route from start to goal as a list of cells (goal last,
 * start excluded), or null when the goal cannot be reached. Doors are
 * handled by the caller's `passable` veto.
 */
export function bfsPath(grid, start, goal, passable = () => true) {
  if (start.x === goal.x && start.y === goal.y) return [];
  const cameFrom = new Map([[cellKey(start.x, start.y), null]]);
  const queue = [{ x: start.x, y: start.y }];
  for (let head = 0; head < queue.length; head++) {
    const current = queue[head];
    for (const next of openNeighbours(grid, current.x, current.y)) {
      const key = cellKey(next.x, next.y);
      if (cameFrom.has(key) || !passable(next.x, next.y)) continue;
      cameFrom.set(key, current);
      if (next.x === goal.x && next.y === goal.y) {
        const path = [];
        let at = next;
        while (at && !(at.x === start.x && at.y === start.y)) {
          path.push({ x: at.x, y: at.y });
          at = cameFrom.get(cellKey(at.x, at.y));
        }
        return path.reverse();
      }
      queue.push(next);
    }
  }
  return null;
}

/**
 * The exit: the cell farthest from the start by walking distance, so the
 * route is as long as the maze can make it. Ties break toward the
 * bottom-right, away from the start corner.
 */
export function farthestCell(grid, start) {
  const distance = bfsDistances(grid, start);
  let best = { x: start.x, y: start.y };
  let bestScore = -1;
  for (let y = 0; y < grid.rows; y++) {
    for (let x = 0; x < grid.cols; x++) {
      const steps = distance.get(cellKey(x, y)) ?? 0;
      const score = steps * 10000 + (x + y) * 10 + y;
      if (score > bestScore) {
        bestScore = score;
        best = { x, y };
      }
    }
  }
  return best;
}
