// Root Rider — ears: how well you know each chord, by itself. The band plays
// the shaky ones more often (song.js), and the coach waits for them before
// it brings in something new (game.js). Kept between rides. Logic only.

import { PROGRESSIONS, MINOR_PROGS, COLOUR_QUALITY } from './theory.js';
import { chordKey } from './song.js';

const START = 0.75, RATE = 0.25;  // each time counts for a quarter
const SHAKY = 0.65, ENOUGH = 3;   // below this, once heard often enough to say
const CREDIT = { ahead: 1, hit: 1, late: 0.7, near: 0.4, miss: 0 };

export class Ears {
  constructor(saved = {}) { this.known = saved; } // chord key → [0–1, times heard]; written to in place

  heard(gate, result) {
    if (!(result in CREDIT)) return;
    const key = chordKey(gate.lane, gate.quality, gate.minor), [level, n] = this.known[key] || [START, 0];
    this.known[key] = [+(level + RATE * (CREDIT[result] - level)).toFixed(3), Math.min(99, n + 1)];
  }

  // 0 (fine, or not met yet) to 1
  need(key) {
    const k = this.known[key];
    return k ? Math.max(0, Math.min(1, (0.85 - k[0]) / 0.5)) : 0;
  }

  // The shakiest chord of a rung, as [lane, quality], or null
  shaky(stage) {
    const chords = stage.progs.flatMap(p => PROGRESSIONS[p].map(([d, q]) => [d, q, MINOR_PROGS.has(p)]));
    for (const lane of stage.lanes) if (COLOUR_QUALITY[lane]) chords.push([lane, COLOUR_QUALITY[lane], false]);
    let worst = null, low = SHAKY;
    for (const [lane, q, minor] of chords) {
      const k = this.known[chordKey(lane, q, minor)];
      if (k && k[1] >= ENOUGH && k[0] < low) { low = k[0]; worst = [lane, q]; }
    }
    return worst;
  }
}
