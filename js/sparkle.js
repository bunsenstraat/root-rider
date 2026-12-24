// Root Rider — sparkles of harmony: once you've found a chord's root, a few
// chimes pick out what makes that chord sound the way it does.
//
//  - only its 3rd, 5th and 7th (or 6th, or the 4th of a sus chord), the 3rd
//    and 7th first. Never the root: that one's yours
//  - always the chord you've already answered, and over before the piano calls
//    the next one, so they never give anything away or get in the way
//  - the same little figure on every chord of a progression, so it moves with
//    the harmony like a line, not like loose notes
//  - the better it goes (energy.js), and the further up the ladder, the more
//    notes. After a miss: none
//
// Data only: conductor.js plays them, arcade.js makes them twinkle.

import { CHORD_TONES } from './theory.js';

const LOW = 74, HIGH = 95; // above the piano
const MOST = 5;

export class Sparkle {
  constructor(rng = Math.random) {
    this.rng = rng;
    this.phrase = null;
    this.last = null; // the last note, so the next figure starts near it
  }

  // How many notes: 0 when the band holds back
  amount(tier, stage) { return tier ? Math.min(MOST, tier + (stage >= 60) + (stage >= 130)) : 0; }

  // The chimes for a gate that was just judged: [{ beat, midi, level }].
  // beat: now, as heard; spb: seconds per beat; lead: seconds before a new
  // note can be heard; eighth: where the "and" falls; busy:
  // you're chasing sparks, which play the chord themselves
  after(g, result, { beat, spb, lead = 0.1, tier = 1, eighth = 2 / 3, busy = false }) {
    const effect = g.phrase.effect;
    if (g.phrase !== this.phrase) {
      this.phrase = g.phrase;
      this.figure = { from: this.rng() < 0.5 ? 1 : 1 + eighth, up: this.rng() < 0.6, tone: this.rng() < 0.6 ? 0 : 2 };
    }
    const n = this.amount(tier, g.stage);
    if (!n || busy || g.tut || g.end === null || effect === 'double' || !['hit', 'ahead', 'free'].includes(result)) return [];

    // The eighths between your root and the next call. Is there little room,
    // then a quick flourish: straight after the root, in triplets (sixteenths
    // when it's straight) unless that's a scramble
    const last = g.end - Math.max(0.6, 0.4 / spb), short = g.end - g.beat < 3, slots = [];
    const from = g.beat + (short ? eighth : this.figure.from);
    const grid = !short || spb < 0.55 ? [0, eighth] : eighth > 0.55 ? [0, 1 / 3, 2 / 3] : [0, 1 / 4, 1 / 2, 3 / 4];
    for (let b = g.beat; b <= last; b++) for (const x of grid) {
      const at = b + x;
      if (at >= from - 1e-9 && at > beat + lead / spb && at <= last) slots.push(at);
    }
    const tones = CHORD_TONES[g.quality], root = g.key + g.deg;
    const guides = [tones[0], tones[2]], use = effect === 'guide' ? guides : tones;
    const pool = [];
    for (let m = LOW; m <= HIGH; m++) if (use.some(t => (m - root - t) % 12 === 0)) pool.push(m);
    // Start on the 3rd or the 7th, as near as possible to where the last figure ended
    const goal = this.figure.tone === 0 ? guides[0] : guides[1], near = this.last ?? (this.figure.up ? LOW + 3 : HIGH - 5);
    let i = pool.reduce((best, m, k) => ((m - root - goal) % 12 === 0 && (best < 0 || Math.abs(m - near) < Math.abs(pool[best] - near)) ? k : best), -1);
    let dir = this.figure.up ? 1 : -1;
    const out = slots.slice(0, n).map((at, k) => {
      if (k) { if (!pool[i + dir]) dir = -dir; i += dir; }
      return { beat: at, midi: pool[i], level: (k ? 0.15 : 0.19) + 0.015 * tier };
    });
    if (out.length) this.last = out[out.length - 1].midi;
    return out;
  }
}
