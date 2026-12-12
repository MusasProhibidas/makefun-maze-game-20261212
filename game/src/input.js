// Keyboard and mouse input. This module only translates events into
// intentions — move north, advance, restart, mute, walk to this pixel —
// and lets the game decide what each intention means on its screen.

const KEY_DIRECTIONS = {
  ArrowUp: 'north',
  ArrowRight: 'east',
  ArrowDown: 'south',
  ArrowLeft: 'west',
  w: 'north',
  d: 'east',
  s: 'south',
  a: 'west',
  W: 'north',
  D: 'east',
  S: 'south',
  A: 'west',
};

/**
 * Wire the canvas and window to the game's handlers:
 *   onDirection(name)  an arrow key or WASD was pressed
 *   onAdvance()        Enter or Space (start, next level, play again)
 *   onRestart()        R
 *   onMute()           M
 *   onClick(x, y)      a click at canvas pixel coordinates
 *   onAnyGesture()     any of the above, for waking the audio context
 */
export function attachInput(canvas, handlers) {
  window.addEventListener('keydown', (event) => {
    const direction = KEY_DIRECTIONS[event.key];
    if (direction) {
      event.preventDefault();
      handlers.onAnyGesture();
      handlers.onDirection(direction);
      return;
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      handlers.onAnyGesture();
      handlers.onAdvance();
      return;
    }
    if (event.key === 'r' || event.key === 'R') {
      handlers.onAnyGesture();
      handlers.onRestart();
      return;
    }
    if (event.key === 'm' || event.key === 'M') {
      handlers.onAnyGesture();
      handlers.onMute();
    }
  });

  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    handlers.onAnyGesture();
    handlers.onClick(event.clientX - rect.left, event.clientY - rect.top);
  });
}
