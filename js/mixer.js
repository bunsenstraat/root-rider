// Root Rider — the mixer's little band: a ii-V-I over four bars, round and
// round, so you can hear what the faders do. It plays through a second set
// of channels (audio.twin()), so a paused ride stays exactly where it was.
import { planPositions, coloursFor, bassMidi, pc, CHORD_TONES } from './theory.js';
import { GROOVES } from './grooves.js';

export const CHANNELS = ['bass', 'piano', 'drums', 'extras'];
export const BPM = 104;
const CHORDS = [[2, 'm7'], [7, '7'], [0, 'Maj7'], [0, 'Maj7']];
const BARS = CHORDS.length;

export class LoopBand {
  constructor(out, { colours = false } = {}) {
    this.out = out;
    this.beat = 0;
    this.t0 = 0;
    this.timer = null;
    const list = CHORDS.map(([deg, q], i) => ({
      pc: deg, quality: q, colours: colours ? coloursFor(deg, q, CHORDS[i + 1] && { deg: CHORDS[i + 1][0], q: CHORDS[i + 1][1] }) : null,
    }));
    this.voicings = planPositions(list).map(v => [v.root, ...v.upper]);
  }

  start() {
    this.t0 = this.out.now + 0.15;
    this.beat = 0;
    this.tick();
    this.timer = setInterval(() => this.tick(), 25);
  }
  stop() { clearInterval(this.timer); this.timer = null; }

  tick() {
    const spb = 60 / BPM;
    while (this.t0 + this.beat * spb < this.out.now + 0.2) { this.play(this.beat, this.t0 + this.beat * spb, spb); this.beat++; }
  }

  // Everything that starts within beat n
  play(n, at, spb) {
    const { out } = this, groove = GROOVES.swing, bar = Math.floor(n / 4) % BARS, b = n % 4;
    const [deg, q] = CHORDS[bar];
    groove.drums(n, (name, x, level, pan) => out.drum(name, at + x * spb, level, pan), { pocket: false, rng: Math.random, bpm: BPM });
    if (b === 0) {
      const hits = groove.comp(bar);
      hits.forEach(([x, vel], i) => out.chord(this.voicings[bar], at + x * spb, ((hits[i + 1] ? hits[i + 1][0] : 4) - x - 0.05) * spb, vel, true));
    }
    if (b % 2 === 0) out.bass(bassMidi(0, deg), at, 1.9 * spb, b ? 0.8 : 0.95, b ? 0.6 : 0.9);
    // Chimes on the 3rd, the 5th and the 7th
    if (b === 1 || b === 2) CHORD_TONES[q].slice(b === 1 ? 0 : 2, b === 1 ? 2 : 3)
      .forEach((t, i) => out.vibe(72 + pc(deg + t), at + i * groove.eighth * spb, 0.2));
  }
}
