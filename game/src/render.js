// Drawing the labyrinth on a 2D canvas: indigo stone corridors, a warm
// lantern glow, fog over the unexplored, the HUD, the filling minimap and
// the title / level-complete / victory cards. Pure presentation — this
// module reads game state and never changes it.

import { COLORS, GAME_TITLE, HUD_HEIGHT, LEVELS, MINIMAP, WALL } from './config.js';
import { cellKey, wallsAt } from './maze.js';

/** Milliseconds as MM:SS.d, the clock format used everywhere. */
export function formatTime(ms) {
  const totalTenths = Math.max(0, Math.floor(ms / 100));
  const minutes = Math.floor(totalTenths / 600);
  const seconds = Math.floor((totalTenths % 600) / 10);
  const tenth = totalTenths % 10;
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(minutes)}:${pad(seconds)}.${tenth}`;
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.width = 0;
    this.height = 0;
    this.layout = null;
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  /** Fit the canvas to the window, capped at devicePixelRatio 2. */
  resize() {
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.canvas.width = Math.round(this.width * ratio);
    this.canvas.height = Math.round(this.height * ratio);
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;
    this.ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  }

  /**
   * Where the maze sits: centred in the space left of the minimap, below
   * the HUD, with square cells as large as the level allows.
   */
  computeLayout(world) {
    const { cols, rows } = world.spec;
    const regionWidth = this.width - MINIMAP.width - 64;
    const regionHeight = this.height - HUD_HEIGHT - 40;
    const cell = Math.max(14, Math.floor(Math.min(regionWidth / cols, regionHeight / rows)));
    const mazeWidth = cell * cols;
    const mazeHeight = cell * rows;
    this.layout = {
      cell,
      originX: Math.round(28 + Math.max(0, (regionWidth - mazeWidth) / 2)),
      originY: Math.round(HUD_HEIGHT + 14 + Math.max(0, (regionHeight - mazeHeight) / 2)),
      mazeWidth,
      mazeHeight,
      minimap: {
        x: this.width - MINIMAP.width - MINIMAP.margin,
        y: this.height - MINIMAP.height - MINIMAP.margin,
        width: MINIMAP.width,
        height: MINIMAP.height,
      },
    };
    return this.layout;
  }

  /** The maze cell under a canvas pixel, or null outside the maze. */
  cellAtPixel(px, py) {
    if (!this.layout) return null;
    const { cell, originX, originY, mazeWidth, mazeHeight } = this.layout;
    if (px < originX || py < originY || px >= originX + mazeWidth || py >= originY + mazeHeight) {
      return null;
    }
    return {
      x: Math.floor((px - originX) / cell),
      y: Math.floor((py - originY) / cell),
    };
  }

  draw(state, now) {
    const { ctx } = this;
    const layout = this.computeLayout(state.world);
    ctx.fillStyle = COLORS.page;
    ctx.fillRect(0, 0, this.width, this.height);
    this.drawMaze(state, layout, now);
    this.drawHud(state);
    this.drawMinimap(state, layout);
    this.drawHelpLine(state);
    if (now < state.spikeFlashUntil) this.drawSpikeFlash(state, layout, now);
    if (state.screen === 'title') this.drawTitleCard();
    if (state.screen === 'levelComplete') this.drawLevelCard(state);
    if (state.screen === 'won') this.drawVictoryCard(state);
  }

  cellCentre(layout, x, y) {
    return {
      cx: layout.originX + (x + 0.5) * layout.cell,
      cy: layout.originY + (y + 0.5) * layout.cell,
    };
  }

  drawMaze(state, layout, now) {
    const { ctx } = this;
    const { world, explored } = state;
    const { cell, originX, originY } = layout;

    // Floors: a quiet checkerboard, lifted where the lantern has been,
    // near-black where it has not.
    for (let y = 0; y < world.spec.rows; y++) {
      for (let x = 0; x < world.spec.cols; x++) {
        const seen = explored.has(cellKey(x, y));
        const light = (x + y) % 2 === 0;
        ctx.fillStyle = seen
          ? (light ? COLORS.exploredLight : COLORS.exploredDark)
          : (light ? COLORS.floorDark : COLORS.unexplored);
        ctx.fillRect(originX + x * cell, originY + y * cell, cell, cell);
      }
    }

    this.drawExit(state, layout, now);
    for (const key of world.gems) {
      const [x, y] = key.split(',').map(Number);
      if (explored.has(key)) this.drawGem(layout, x, y, now);
    }
    for (const key of world.keys) {
      const [x, y] = key.split(',').map(Number);
      if (explored.has(key)) this.drawKey(layout, x, y);
    }
    for (const [key, locked] of world.doors) {
      const [x, y] = key.split(',').map(Number);
      if (locked && explored.has(key)) this.drawDoor(layout, x, y);
    }
    for (const key of world.spikes) {
      const [x, y] = key.split(',').map(Number);
      if (explored.has(key)) this.drawSpike(layout, x, y);
    }

    this.drawWalls(state, layout);
    this.drawPlayer(state, layout, now);
  }

  /**
   * Thick stone walls with a lit edge, so corridors read instantly.
   * Walls beside explored cells burn bright; the rest are faint hints
   * in the dark, enough to plan by, not enough to spoil the fog.
   */
  drawWalls(state, layout) {
    const { ctx } = this;
    const { world, explored } = state;
    const { cell, originX, originY } = layout;
    const segments = [];
    for (let y = 0; y < world.spec.rows; y++) {
      for (let x = 0; x < world.spec.cols; x++) {
        const walls = wallsAt(world.grid, x, y);
        const left = originX + x * cell;
        const top = originY + y * cell;
        const seenHere = explored.has(cellKey(x, y));
        if (walls & WALL.NORTH) {
          segments.push({ x1: left, y1: top, x2: left + cell, y2: top, bright: seenHere || explored.has(cellKey(x, y - 1)) });
        }
        if (walls & WALL.WEST) {
          segments.push({ x1: left, y1: top, x2: left, y2: top + cell, bright: seenHere || explored.has(cellKey(x - 1, y)) });
        }
        if (x === world.spec.cols - 1 && (walls & WALL.EAST)) {
          segments.push({ x1: left + cell, y1: top, x2: left + cell, y2: top + cell, bright: seenHere });
        }
        if (y === world.spec.rows - 1 && (walls & WALL.SOUTH)) {
          segments.push({ x1: left, y1: top + cell, x2: left + cell, y2: top + cell, bright: seenHere });
        }
      }
    }
    ctx.lineCap = 'square';
    for (const pass of ['dim', 'bright', 'edge']) {
      for (const s of segments) {
        if (pass === 'dim' && s.bright) continue;
        if (pass !== 'dim' && !s.bright) continue;
        if (pass === 'dim') {
          ctx.strokeStyle = COLORS.wallDim;
          ctx.globalAlpha = 0.55;
          ctx.lineWidth = Math.max(2, cell * 0.07);
        } else if (pass === 'bright') {
          ctx.strokeStyle = COLORS.wall;
          ctx.globalAlpha = 1;
          ctx.lineWidth = Math.max(3, cell * 0.11);
        } else {
          ctx.strokeStyle = COLORS.wallEdge;
          ctx.globalAlpha = 0.85;
          ctx.lineWidth = Math.max(1, cell * 0.035);
        }
        ctx.beginPath();
        ctx.moveTo(s.x1, s.y1);
        ctx.lineTo(s.x2, s.y2);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  /** The exit portal: a pulsing green ring, visible even through fog. */
  drawExit(state, layout, now) {
    const { ctx } = this;
    const { cx, cy } = this.cellCentre(layout, state.world.exit.x, state.world.exit.y);
    const seen = state.explored.has(cellKey(state.world.exit.x, state.world.exit.y));
    const pulse = 1 + Math.sin(now / 320) * 0.08;
    ctx.save();
    ctx.globalAlpha = seen ? 1 : 0.45;
    const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, layout.cell * 0.85);
    glow.addColorStop(0, 'rgba(61, 220, 151, 0.5)');
    glow.addColorStop(1, 'rgba(61, 220, 151, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, layout.cell * 0.85, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = COLORS.exit;
    ctx.lineWidth = Math.max(3, layout.cell * 0.12);
    ctx.beginPath();
    ctx.arc(cx, cy, layout.cell * 0.3 * pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = COLORS.exit;
    ctx.beginPath();
    ctx.arc(cx, cy, layout.cell * 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  /** A floating cyan diamond, bobbing gently. */
  drawGem(layout, x, y, now) {
    const { ctx } = this;
    const { cx, cy } = this.cellCentre(layout, x, y);
    const bob = Math.sin(now / 380 + x * 1.7 + y) * layout.cell * 0.05;
    const r = layout.cell * 0.26;
    ctx.save();
    ctx.shadowColor = COLORS.gem;
    ctx.shadowBlur = layout.cell * 0.35;
    ctx.fillStyle = COLORS.gem;
    ctx.beginPath();
    ctx.moveTo(cx, cy - r + bob);
    ctx.lineTo(cx + r * 0.72, cy + bob);
    ctx.lineTo(cx, cy + r + bob);
    ctx.lineTo(cx - r * 0.72, cy + bob);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath();
    ctx.moveTo(cx, cy - r * 0.55 + bob);
    ctx.lineTo(cx + r * 0.34, cy + bob);
    ctx.lineTo(cx, cy + r * 0.2 + bob);
    ctx.lineTo(cx - r * 0.34, cy + bob);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  /** An amber key: bow, shaft and two teeth, drawn at a jaunty angle. */
  drawKey(layout, x, y) {
    const { ctx } = this;
    const { cx, cy } = this.cellCentre(layout, x, y);
    const s = layout.cell;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-0.6);
    ctx.strokeStyle = COLORS.key;
    ctx.fillStyle = COLORS.key;
    ctx.lineWidth = Math.max(2.5, s * 0.08);
    ctx.shadowColor = COLORS.key;
    ctx.shadowBlur = s * 0.3;
    ctx.beginPath();
    ctx.arc(-s * 0.16, 0, s * 0.15, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-s * 0.02, 0);
    ctx.lineTo(s * 0.3, 0);
    ctx.stroke();
    ctx.fillRect(s * 0.16, 0, s * 0.07, s * 0.16);
    ctx.fillRect(s * 0.27, 0, s * 0.07, s * 0.2);
    ctx.restore();
  }

  /** A violet locked door filling its cell, padlock front and centre. */
  drawDoor(layout, x, y) {
    const { ctx } = this;
    const left = layout.originX + x * layout.cell;
    const top = layout.originY + y * layout.cell;
    const s = layout.cell;
    const inset = s * 0.06;
    ctx.save();
    ctx.fillStyle = COLORS.door;
    ctx.shadowColor = COLORS.door;
    ctx.shadowBlur = s * 0.3;
    ctx.beginPath();
    ctx.roundRect(left + inset, top + inset, s - inset * 2, s - inset * 2, s * 0.1);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = COLORS.doorPanel;
    ctx.beginPath();
    ctx.roundRect(left + s * 0.18, top + s * 0.14, s * 0.64, s * 0.72, s * 0.08);
    ctx.fill();
    const { cx, cy } = this.cellCentre(layout, x, y);
    ctx.strokeStyle = COLORS.key;
    ctx.lineWidth = Math.max(2.5, s * 0.07);
    ctx.beginPath();
    ctx.arc(cx, cy - s * 0.08, s * 0.13, Math.PI, 0);
    ctx.stroke();
    ctx.fillStyle = COLORS.key;
    ctx.beginPath();
    ctx.roundRect(cx - s * 0.16, cy - s * 0.08, s * 0.32, s * 0.28, s * 0.05);
    ctx.fill();
    ctx.fillStyle = '#5b3a00';
    ctx.beginPath();
    ctx.arc(cx, cy + s * 0.04, s * 0.045, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  /** A pink warning triangle: spikes ahead, five seconds if you step in. */
  drawSpike(layout, x, y) {
    const { ctx } = this;
    const { cx, cy } = this.cellCentre(layout, x, y);
    const r = layout.cell * 0.34;
    ctx.save();
    ctx.fillStyle = COLORS.spike;
    ctx.shadowColor = COLORS.spike;
    ctx.shadowBlur = layout.cell * 0.25;
    ctx.beginPath();
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx + r * 0.92, cy + r * 0.78);
    ctx.lineTo(cx - r * 0.92, cy + r * 0.78);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 ${Math.round(layout.cell * 0.42)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('!', cx, cy + r * 0.28);
    ctx.restore();
  }

  /** The lantern-bearer: a warm orb, its halo, and a flickering flame. */
  drawPlayer(state, layout, now) {
    const { ctx } = this;
    let px = layout.originX + (state.renderPos.x + 0.5) * layout.cell;
    let py = layout.originY + (state.renderPos.y + 0.5) * layout.cell;
    if (state.bump && now < state.bump.until) {
      const t = 1 - (state.bump.until - now) / state.bump.duration;
      const shove = Math.sin(t * Math.PI) * layout.cell * 0.16;
      px += state.bump.dx * shove;
      py += state.bump.dy * shove;
    }
    const halo = ctx.createRadialGradient(px, py, 2, px, py, layout.cell * 2.7);
    halo.addColorStop(0, 'rgba(255, 209, 102, 0.34)');
    halo.addColorStop(0.45, 'rgba(255, 180, 84, 0.14)');
    halo.addColorStop(1, 'rgba(255, 180, 84, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(px, py, layout.cell * 2.7, 0, Math.PI * 2);
    ctx.fill();

    const flicker = 1 + Math.sin(now / 90) * 0.12 + Math.sin(now / 37) * 0.06;
    ctx.fillStyle = '#ff9f43';
    ctx.beginPath();
    ctx.ellipse(px, py - layout.cell * 0.42, layout.cell * 0.09, layout.cell * 0.16 * flicker, 0, 0, Math.PI * 2);
    ctx.fill();

    const orb = ctx.createRadialGradient(
      px - layout.cell * 0.1, py - layout.cell * 0.12, 2,
      px, py, layout.cell * 0.32,
    );
    orb.addColorStop(0, COLORS.playerCore);
    orb.addColorStop(0.55, COLORS.player);
    orb.addColorStop(1, '#e8a33d');
    ctx.fillStyle = orb;
    ctx.beginPath();
    ctx.arc(px, py, layout.cell * 0.3, 0, Math.PI * 2);
    ctx.fill();
  }

  drawHud(state) {
    const { ctx } = this;
    ctx.fillStyle = COLORS.page;
    ctx.fillRect(0, 0, this.width, HUD_HEIGHT);
    ctx.fillStyle = COLORS.hudLine;
    ctx.fillRect(0, HUD_HEIGHT - 2, this.width, 2);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = COLORS.player;
    ctx.font = '700 24px system-ui, sans-serif';
    ctx.fillText(`◆ ${GAME_TITLE}`, 20, 30);
    ctx.fillStyle = COLORS.muted;
    ctx.font = '400 14px system-ui, sans-serif';
    ctx.fillText(
      `Level ${state.levelIndex + 1}/${LEVELS.length} · ${state.world.spec.name}`,
      20,
      52,
    );

    const stats = [
      ['SCORE', String(state.score)],
      ['KEYS', `🗝 ${state.keysHeld}`],
      ['GEMS', `${state.gemsThisLevel}/${state.world.totalGems}`],
      ['MOVES', String(state.movesThisLevel)],
      ['TIME', formatTime(state.levelMs)],
    ];
    let right = this.width - 20;
    ctx.textAlign = 'right';
    for (let i = stats.length - 1; i >= 0; i--) {
      const [label, value] = stats[i];
      ctx.fillStyle = COLORS.muted;
      ctx.font = '600 11px system-ui, sans-serif';
      ctx.fillText(label, right, 20);
      ctx.fillStyle = COLORS.text;
      ctx.font = '700 20px system-ui, sans-serif';
      ctx.fillText(value, right, 46);
      right -= Math.max(76, ctx.measureText(value).width + 34);
    }
  }

  /** The map that fills as you go: explored cells, exit, bearer. */
  drawMinimap(state, layout) {
    const { ctx } = this;
    const box = layout.minimap;
    ctx.save();
    ctx.fillStyle = 'rgba(16, 20, 44, 0.9)';
    ctx.strokeStyle = COLORS.hudLine;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(box.x, box.y, box.width, box.height, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = COLORS.text;
    ctx.font = '700 12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(
      `MAP  ${state.explored.size}/${state.world.totalCells} explored`,
      box.x + 10,
      box.y + 18,
    );

    const { cols, rows } = state.world.spec;
    const scale = Math.min((box.width - 20) / cols, (box.height - 34) / rows);
    const mapX = box.x + (box.width - scale * cols) / 2;
    const mapY = box.y + 26 + (box.height - 34 - scale * rows) / 2;
    ctx.fillStyle = COLORS.minimapFill;
    for (const key of state.explored) {
      const [x, y] = key.split(',').map(Number);
      ctx.fillRect(mapX + x * scale, mapY + y * scale, Math.ceil(scale), Math.ceil(scale));
    }
    // Remembered landmarks make the map worth planning with: a violet
    // square for a locked door you have seen, a cyan speck per gem left.
    for (const [key, locked] of state.world.doors) {
      if (!locked || !state.explored.has(key)) continue;
      const [x, y] = key.split(',').map(Number);
      ctx.fillStyle = COLORS.door;
      ctx.fillRect(mapX + x * scale - 1, mapY + y * scale - 1, scale + 2, scale + 2);
    }
    ctx.fillStyle = COLORS.gem;
    for (const key of state.world.gems) {
      if (!state.explored.has(key)) continue;
      const [x, y] = key.split(',').map(Number);
      ctx.fillRect(
        mapX + (x + 0.3) * scale,
        mapY + (y + 0.3) * scale,
        Math.max(2, scale * 0.4),
        Math.max(2, scale * 0.4),
      );
    }
    const exitKey = cellKey(state.world.exit.x, state.world.exit.y);
    if (state.explored.has(exitKey)) {
      ctx.fillStyle = COLORS.exit;
      ctx.fillRect(
        mapX + state.world.exit.x * scale - 1,
        mapY + state.world.exit.y * scale - 1,
        scale + 2,
        scale + 2,
      );
    }
    ctx.fillStyle = COLORS.player;
    ctx.beginPath();
    ctx.arc(
      mapX + (state.player.x + 0.5) * scale,
      mapY + (state.player.y + 0.5) * scale,
      Math.max(3.5, scale * 0.55),
      0,
      Math.PI * 2,
    );
    ctx.fill();
    ctx.restore();
  }

  drawHelpLine(state) {
    const { ctx } = this;
    ctx.fillStyle = COLORS.muted;
    ctx.font = '400 12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    const muteNote = state.muted ? ' · sound off' : '';
    ctx.fillText(
      `Arrows / WASD to move · Click a cell to walk there · M mute · R restart${muteNote}`,
      20,
      this.height - 10,
    );
  }

  drawSpikeFlash(state, layout, now) {
    const { ctx } = this;
    const remaining = state.spikeFlashUntil - now;
    ctx.save();
    ctx.globalAlpha = Math.min(1, remaining / 350);
    ctx.fillStyle = COLORS.spike;
    ctx.font = '800 30px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.shadowColor = COLORS.spike;
    ctx.shadowBlur = 16;
    ctx.fillText(
      '+5s — SPIKE!',
      layout.originX + layout.mazeWidth / 2,
      layout.originY + 42,
    );
    ctx.restore();
  }

  /** A dimmed screen with a gold-bordered card in the middle. */
  card(width, height) {
    const { ctx } = this;
    ctx.fillStyle = COLORS.dim;
    ctx.fillRect(0, 0, this.width, this.height);
    const x = (this.width - width) / 2;
    const y = (this.height - height) / 2;
    ctx.fillStyle = COLORS.panel;
    ctx.strokeStyle = COLORS.player;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, 10);
    ctx.fill();
    ctx.stroke();
    return { x, y, width, height, centreX: this.width / 2 };
  }

  cardLine(text, y, { size = 18, color = COLORS.text, weight = 400 } = {}) {
    const { ctx } = this;
    ctx.fillStyle = color;
    ctx.font = `${weight} ${size}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(text, this.width / 2, y);
  }

  drawTitleCard() {
    const box = this.card(Math.min(680, this.width - 60), 280);
    const top = box.y;
    this.cardLine(GAME_TITLE, top + 84, { size: 56, color: COLORS.player, weight: 800 });
    this.cardLine('Find the glowing exit. Every wrong turn costs you time.', top + 132, { size: 19 });
    this.cardLine('5 levels · Keys open locked doors · Spikes cost +5 seconds', top + 172, {
      size: 16,
      color: COLORS.muted,
    });
    this.cardLine('Gems are worth 100 · Finish under par time for a bonus', top + 200, {
      size: 16,
      color: COLORS.muted,
    });
    this.cardLine('Press ENTER or click to play — Arrows / WASD / mouse', top + 246, {
      size: 19,
      color: COLORS.exit,
      weight: 700,
    });
  }

  drawLevelCard(state) {
    const box = this.card(Math.min(620, this.width - 60), 250);
    const top = box.y;
    this.cardLine(
      `Level ${state.levelIndex + 1} complete — ${state.world.spec.name}`,
      top + 70,
      { size: 34, color: COLORS.player, weight: 800 },
    );
    this.cardLine(
      `${formatTime(state.lastLevelMs)} · ${state.movesThisLevel} moves · ${state.gemsThisLevel}/${state.world.totalGems} gems`,
      top + 118,
      { size: 19 },
    );
    this.cardLine(`Time bonus +${state.lastBonus} · Score ${state.score}`, top + 152, {
      size: 19,
      color: COLORS.gem,
      weight: 700,
    });
    this.cardLine('Press ENTER for the next level', top + 206, {
      size: 17,
      color: COLORS.muted,
    });
  }

  drawVictoryCard(state) {
    const box = this.card(Math.min(680, this.width - 60), 270);
    const top = box.y;
    this.cardLine('THE LABYRINTH IS YOURS', top + 82, {
      size: 44,
      color: COLORS.player,
      weight: 800,
    });
    this.cardLine(`All 5 levels cleared in ${formatTime(state.totalMs)}`, top + 134, { size: 21 });
    this.cardLine(
      `${state.totalMoves} moves · ${state.totalGems} gems · Final score ${state.score}`,
      top + 176,
      { size: 19, color: COLORS.player, weight: 700 },
    );
    this.cardLine('Press ENTER to play again', top + 224, { size: 17, color: COLORS.muted });
  }
}
