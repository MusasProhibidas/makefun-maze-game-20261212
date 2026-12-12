// Deterministic randomness. A level seed always produces the same maze,
// the same gems and the same traps, on every machine and every visit.

/**
 * mulberry32: a tiny, fast 32-bit seeded generator with good enough
 * distribution for shuffling corridors and scattering treasure.
 * Returns a function yielding floats in [0, 1).
 */
export function mulberry32(seed) {
  let state = seed >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A whole number in [0, bound), drawn from the seeded generator. */
export function randomInt(rng, bound) {
  return Math.floor(rng() * bound);
}

/** Fisher–Yates shuffle in place, driven by the seeded generator. */
export function shuffle(rng, items) {
  for (let i = items.length - 1; i > 0; i--) {
    const j = randomInt(rng, i + 1);
    const held = items[i];
    items[i] = items[j];
    items[j] = held;
  }
  return items;
}

/** A shuffled copy, leaving the caller's list untouched. */
export function shuffled(rng, items) {
  return shuffle(rng, [...items]);
}
