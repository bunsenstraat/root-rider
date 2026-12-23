// Root Rider — progress: every section has its own save game. `at` is where
// you left off, `reached` the furthest you got (starting over doesn't touch
// that), `done` that you rode it out to the next section. All counted from
// the section's first level, so a trip elsewhere never moves them.
// Logic only.

import { LEVELS } from './stages.js';

const PARTS = new Map(); // name → { first, last }
LEVELS.forEach((l, i) => {
  if (!PARTS.has(l.section)) PARTS.set(l.section, { first: i, last: i });
  PARTS.get(l.section).last = i;
});
export const partOf = level => LEVELS[level].section;
export const partNames = [...PARTS.keys()];

export class Progress {
  // saved: { last: name, parts: { name: { at, reached, done } } }, written to in place
  constructor(saved) {
    this.saved = saved;
    saved.parts = saved.parts || {};
    this.riding = null;
  }

  // From the one saved level there used to be
  static from(level, peak) {
    const p = new Progress({});
    if (peak > 0) p.put(peak);
    if (level > 0) p.put(level);
    return p.saved;
  }

  put(level) {
    const name = partOf(level), step = level - PARTS.get(name).first;
    const s = this.saved.parts[name] || (this.saved.parts[name] = { at: 0, reached: 0, done: false });
    s.at = step;
    s.reached = Math.max(s.reached, step);
    this.saved.last = name;
    return s;
  }

  start() { this.riding = null; } // a new ride: nothing is saved until you've played something

  // You played a progression at this level
  played(level) {
    const name = partOf(level), from = this.riding;
    if (from && PARTS.get(from).first < PARTS.get(name).first) this.finish(from);
    this.riding = name;
    this.put(level);
  }

  // Ridden out: next time it starts over
  finish(name) {
    const { first, last } = PARTS.get(name);
    Object.assign(this.saved.parts[name], { at: 0, reached: last - first, done: true });
  }
  topped() { this.saved.parts[partNames[partNames.length - 1]].done = true; }

  // As levels: { first, last, at, reached, done, started }
  part(name) {
    const { first, last } = PARTS.get(name), s = this.saved.parts[name];
    const level = n => Math.min(last, first + n);
    return { first, last, at: level(s ? s.at : 0), reached: level(s ? s.reached : 0), done: !!(s && s.done), started: !!s };
  }

  // Where the big Ride button takes you
  get resume() { return PARTS.has(this.saved.last) ? this.part(this.saved.last).at : 0; }
}
