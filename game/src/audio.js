// Synthesised sound: every effect is a short WebAudio oscillator blip,
// so the game ships no audio files and makes no network request. The
// context is created lazily on the first user gesture, as browsers ask.

export class SoundBank {
  constructor() {
    this.context = null;
    this.muted = false;
  }

  /** Create or resume the context; call from a key press or a click. */
  wake() {
    if (!this.context) {
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtor) return;
      this.context = new AudioCtor();
    }
    if (this.context.state === 'suspended') this.context.resume();
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  /** One enveloped tone: frequency glides to `endFrequency` if given. */
  tone(frequency, { type = 'sine', seconds = 0.12, delay = 0, volume = 0.16, endFrequency = null } = {}) {
    if (this.muted || !this.context) return;
    const start = this.context.currentTime + delay;
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    if (endFrequency !== null) {
      oscillator.frequency.exponentialRampToValueAtTime(Math.max(30, endFrequency), start + seconds);
    }
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    oscillator.connect(gain).connect(this.context.destination);
    oscillator.start(start);
    oscillator.stop(start + seconds + 0.02);
  }

  /** A soft tick under each step, quiet enough to walk to. */
  step() {
    this.tone(210, { type: 'triangle', seconds: 0.05, volume: 0.045, endFrequency: 160 });
  }

  /** Bumping a wall: a low square thud you feel in the shake. */
  bump() {
    this.tone(95, { type: 'square', seconds: 0.11, volume: 0.12, endFrequency: 62 });
  }

  /** A locked door with no key: two dull knocks. */
  locked() {
    this.tone(140, { type: 'square', seconds: 0.08, volume: 0.1 });
    this.tone(118, { type: 'square', seconds: 0.1, delay: 0.1, volume: 0.1 });
  }

  /** Gem: a bright two-note chime, up a fifth. */
  gem() {
    this.tone(1046, { seconds: 0.1, volume: 0.14 });
    this.tone(1568, { seconds: 0.16, delay: 0.07, volume: 0.14 });
  }

  /** Key: a metallic pair, lower than the gem so the ear tells them apart. */
  key() {
    this.tone(740, { type: 'triangle', seconds: 0.09, volume: 0.16 });
    this.tone(1108, { type: 'triangle', seconds: 0.15, delay: 0.08, volume: 0.16 });
  }

  /** Door opening: a deep swing down, then the latch clicks high. */
  door() {
    this.tone(330, { type: 'sawtooth', seconds: 0.28, volume: 0.07, endFrequency: 110 });
    this.tone(1320, { seconds: 0.07, delay: 0.24, volume: 0.1 });
  }

  /** Spike: a harsh falling buzz — the +5 seconds should sting. */
  spike() {
    this.tone(620, { type: 'sawtooth', seconds: 0.22, volume: 0.14, endFrequency: 130 });
    this.tone(311, { type: 'square', seconds: 0.18, delay: 0.03, volume: 0.08, endFrequency: 98 });
  }

  /** Level cleared: a rising four-note arpeggio. */
  levelClear() {
    [523, 659, 784, 1046].forEach((note, i) => {
      this.tone(note, { type: 'triangle', seconds: 0.22, delay: i * 0.11, volume: 0.15 });
    });
  }

  /** The whole labyrinth cleared: six notes and a held top. */
  victory() {
    [523, 659, 784, 1046, 784, 1046].forEach((note, i) => {
      this.tone(note, { type: 'triangle', seconds: 0.3, delay: i * 0.14, volume: 0.16 });
    });
    this.tone(1568, { seconds: 0.6, delay: 0.88, volume: 0.12 });
  }
}
