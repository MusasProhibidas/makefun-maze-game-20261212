// Lumen Labyrinth — game state and rules. A lantern-bearer crosses five
// seeded labyrinths in fog: gems reward detours, keys open the doors that
// bar the solution route, spikes tax a wrong turn five seconds, and the
// clock plus a par-time bonus keep every run honest.

import { SoundBank } from './audio.js';
import { DIRECTIONS, LEVELS, POINTS, SPIKE_PENALTY_MS, TIMING, directionNamed, timeBonus } from './config.js';
import { attachInput } from './input.js';
import { cellKey, isOpen } from './maze.js';
import { Renderer } from './render.js';
import { applyShot } from './shots.js';
import { buildLevel, isLockedDoor, revealAround, routeTo } from './world.js';

export class Game {
  constructor(canvas) {
    this.renderer = new Renderer(canvas);
    this.sound = new SoundBank();
    this.muted = false;
    this.resetRun();
    this.screen = 'title';

    attachInput(canvas, {
      onAnyGesture: () => this.sound.wake(),
      onDirection: (name) => this.queueDirection(name),
      onAdvance: () => this.advance(),
      onRestart: () => this.restart(),
      onMute: () => {
        this.muted = this.sound.toggleMute();
      },
      onClick: (x, y) => this.handleClick(x, y),
    });

    const frame = (now) => {
      this.update(now);
      this.renderer.draw(this, now);
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  /** A fresh run: score and totals cleared, back to the first labyrinth. */
  resetRun({ simulated = false } = {}) {
    this.score = 0;
    this.totalMoves = 0;
    this.totalGems = 0;
    this.totalMs = 0;
    this.simulated = simulated;
    this.loadLevel(0);
  }

  /** Load a level and stand the bearer at its start, lantern lit. */
  loadLevel(index) {
    this.levelIndex = index;
    this.world = buildLevel(index);
    this.player = { ...this.world.start };
    this.renderPos = { ...this.world.start };
    this.explored = new Set();
    revealAround(this.world, this.explored, this.player.x, this.player.y);
    this.keysHeld = 0;
    this.gemsThisLevel = 0;
    this.movesThisLevel = 0;
    this.moving = null;
    this.queuedSteps = [];
    this.pathQueue = [];
    this.bump = null;
    this.spikeFlashUntil = 0;
    this.penaltyMs = 0;
    this.levelMs = 0;
    this.lastBonus = 0;
    this.lastLevelMs = 0;
    this.clockBaseMs = 0;
    this.clockStartedAt = null;
    if (this.simulated) this.simulatedMs = 0;
  }

  startClock(now = performance.now()) {
    this.clockBaseMs = 0;
    this.clockStartedAt = now;
  }

  /** The level clock: real time plus spike penalties, or simulated time. */
  currentLevelMs(now = performance.now()) {
    if (this.simulated) return this.simulatedMs + this.penaltyMs;
    if (this.clockStartedAt === null) return this.clockBaseMs + this.penaltyMs;
    return this.clockBaseMs + (now - this.clockStartedAt) + this.penaltyMs;
  }

  /** Enter / Space / click on a card: play, next level, or play again. */
  advance() {
    if (this.screen === 'title') {
      this.screen = 'playing';
      this.startClock();
    } else if (this.screen === 'levelComplete') {
      this.loadLevel(this.levelIndex + 1);
      this.screen = 'playing';
      this.startClock();
    } else if (this.screen === 'won') {
      this.resetRun();
      this.screen = 'playing';
      this.startClock();
    }
  }

  restart() {
    if (this.screen === 'title') return;
    this.resetRun();
    this.screen = 'playing';
    this.startClock();
  }

  handleClick(px, py) {
    if (this.screen !== 'playing') {
      this.advance();
      return;
    }
    const cell = this.renderer.cellAtPixel(px, py);
    if (!cell) return;
    const route = routeTo(this.world, this.player, cell, this.keysHeld);
    if (route && route.length > 0) this.pathQueue = route;
  }

  /** A direction key: walk that way, queueing behind a step in flight. */
  queueDirection(name) {
    if (this.screen !== 'playing') return;
    this.pathQueue = [];
    if (this.moving) {
      if (this.queuedSteps.length < TIMING.maxQueuedSteps) {
        this.queuedSteps.push(name);
      }
      return;
    }
    this.beginStep(directionNamed(name), performance.now());
  }

  /**
   * Start one step, or bump: walls and locked doors without a key shake
   * the bearer and thud, and never count as a move.
   */
  beginStep(direction, now) {
    const target = {
      x: this.player.x + direction.dx,
      y: this.player.y + direction.dy,
    };
    const blockedByWall = !isOpen(this.world.grid, this.player.x, this.player.y, direction);
    const blockedByDoor = isLockedDoor(this.world, target.x, target.y) && this.keysHeld === 0;
    if (blockedByWall || blockedByDoor) {
      this.bump = {
        dx: direction.dx,
        dy: direction.dy,
        until: now + TIMING.bumpMs,
        duration: TIMING.bumpMs,
      };
      if (blockedByDoor && !blockedByWall) this.sound.locked();
      else this.sound.bump();
      this.pathQueue = [];
      return false;
    }
    this.movesThisLevel++;
    this.moving = {
      from: { ...this.player },
      to: target,
      startedAt: now,
    };
    this.sound.step();
    return true;
  }

  /**
   * Everything that happens on entering a cell: doors spend a key, gems
   * and keys are gathered, spikes tax five seconds once, and the exit
   * ends the level. Returns true when the level just ended.
   */
  arriveAt(cell, now) {
    this.player = { ...cell };
    this.renderPos = { ...cell };
    revealAround(this.world, this.explored, cell.x, cell.y);
    const key = cellKey(cell.x, cell.y);

    if (isLockedDoor(this.world, cell.x, cell.y) && this.keysHeld > 0) {
      this.keysHeld--;
      this.world.doors.set(key, false);
      this.score += POINTS.door;
      this.sound.door();
    }
    if (this.world.gems.delete(key)) {
      this.gemsThisLevel++;
      this.score += POINTS.gem;
      this.sound.gem();
    }
    if (this.world.keys.delete(key)) {
      this.keysHeld++;
      this.score += POINTS.key;
      this.sound.key();
    }
    if (this.world.spikes.delete(key)) {
      this.penaltyMs += SPIKE_PENALTY_MS;
      this.spikeFlashUntil = now + TIMING.spikeFlashMs;
      this.sound.spike();
    }
    if (cell.x === this.world.exit.x && cell.y === this.world.exit.y) {
      this.finishLevel(now);
      return true;
    }
    return false;
  }

  /** Bank the level: par bonus, totals, and the right card or victory. */
  finishLevel(now) {
    this.levelMs = this.currentLevelMs(now);
    this.lastLevelMs = this.levelMs;
    this.lastBonus = timeBonus(this.world.spec.parSeconds, this.levelMs);
    this.score += this.lastBonus;
    this.totalMs += this.levelMs;
    this.totalMoves += this.movesThisLevel;
    this.totalGems += this.gemsThisLevel;
    this.moving = null;
    this.queuedSteps = [];
    this.pathQueue = [];
    this.clockBaseMs = this.levelMs - this.penaltyMs;
    this.clockStartedAt = null;
    if (this.levelIndex === LEVELS.length - 1) {
      this.screen = 'won';
      this.sound.victory();
    } else {
      this.screen = 'levelComplete';
      this.sound.levelClear();
    }
  }

  update(now) {
    if (this.screen === 'playing') this.levelMs = this.currentLevelMs(now);

    if (this.moving) {
      const t = Math.min(1, (now - this.moving.startedAt) / TIMING.stepMs);
      const eased = t * t * (3 - 2 * t);
      this.renderPos = {
        x: this.moving.from.x + (this.moving.to.x - this.moving.from.x) * eased,
        y: this.moving.from.y + (this.moving.to.y - this.moving.from.y) * eased,
      };
      if (t >= 1) {
        const destination = this.moving.to;
        this.moving = null;
        const ended = this.arriveAt(destination, now);
        if (!ended && this.screen === 'playing') this.takeNextStep(now);
      }
    } else if (this.screen === 'playing') {
      this.takeNextStep(now);
    }
  }

  /** Feed the next queued key step or click-to-walk cell into motion. */
  takeNextStep(now) {
    if (this.moving || this.screen !== 'playing') return;
    if (this.queuedSteps.length > 0) {
      this.beginStep(directionNamed(this.queuedSteps.shift()), now);
      return;
    }
    if (this.pathQueue.length > 0) {
      const next = this.pathQueue[0];
      const direction = DIRECTIONS.find(
        (d) => this.player.x + d.dx === next.x && this.player.y + d.dy === next.y,
      );
      if (!direction) {
        this.pathQueue = [];
        return;
      }
      this.pathQueue.shift();
      this.beginStep(direction, now);
    }
  }

  /**
   * One instant step for the screenshot autopilot: same rules and scoring
   * as a walked step, with simulated time advancing half a second a step
   * so the captured clock and bonuses are the run's real numbers.
   */
  stepInstantTo(cell) {
    const direction = DIRECTIONS.find(
      (d) => this.player.x + d.dx === cell.x && this.player.y + d.dy === cell.y,
    );
    if (!direction) return false;
    if (!isOpen(this.world.grid, this.player.x, this.player.y, direction)) return false;
    if (isLockedDoor(this.world, cell.x, cell.y) && this.keysHeld === 0) return false;
    this.movesThisLevel++;
    this.simulatedMs += 500;
    this.levelMs = this.currentLevelMs();
    const ended = this.arriveAt(cell, performance.now());
    this.levelMs = ended ? this.lastLevelMs : this.currentLevelMs();
    return true;
  }
}

const canvas = document.getElementById('game');
const game = new Game(canvas);

// Screenshot scenes (?shot=title|play|door|win) pose real game states.
const shot = new URLSearchParams(window.location.search).get('shot');
if (shot) applyShot(game, shot);
