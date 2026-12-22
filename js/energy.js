// Root Rider — energy: how well it's going, from 0 to 1. Roots and bonuses
// raise it, misses take it down, and the whole place follows: the band
// (conductor.js, grooves.js), the sun, the city, the lights (arcade.js).
//
//   tier 0  the drums hold back; the piano doesn't, so the chords get clearer
//   tier 1  a relaxed two-feel; every ride starts here
//   tier 2  the bass walks
//   tier 3  finger snaps, drum fills
//   tier 4  crashes, bigger fills, everybody digs in
//   full    in the pocket: a few bars of double points (extras.js)
//
// It follows your playing, never the other way round: the coach and the
// levels don't look at it. Logic only.

export const POCKET_BEATS = 16;
const START = 0.3, AFTER_POCKET = 0.8;
const TIERS = [0.18, 0.42, 0.64, 0.84]; // up at these…
const SLACK = 0.08;                     // …down this far below, so it doesn't flicker
const GAIN = { hit: 0.05, ahead: 0.08, late: -0.03, near: 0.02 };
const MISS = 0.16, MISS_AGAIN = 0.24, MISS_DARE = 0.08;

export class Energy {
  constructor({ onTier = () => {}, onPocket = null } = {}) {
    this.level = START;
    this.tier = 1;
    this.peak = 1;
    this.beat = 0;
    this.misses = 0; // in a row
    this.pocketFrom = -Infinity;
    this.onTier = onTier;
    this.onPocket = onPocket; // set by extras.js: without bonuses there's no pocket
  }

  update(beat) {
    this.beat = beat;
    if (this.pocketFrom > -Infinity && !this.pocket) {
      this.pocketFrom = -Infinity;
      this.level = AFTER_POCKET;
      this.settle();
    }
  }
  get pocket() { return this.beat >= this.pocketFrom && this.beat < this.pocketFrom + POCKET_BEATS; }

  // A chord was judged. weight: long chords come less often, so count more;
  // dare: missed under a gem that makes it harder
  judged(result, { weight = 1, dare = false } = {}) {
    if (result === 'miss') {
      this.add(-(dare ? MISS_DARE : this.misses ? MISS_AGAIN : MISS));
      this.misses++;
      return;
    }
    if (!(result in GAIN)) return; // HOME
    this.misses = 0;
    this.add(GAIN[result] * (GAIN[result] > 0 ? weight : 1));
  }

  add(x) {
    if (this.pocket) return; // four bars that nobody takes away
    // The last stretch is earned
    if (x > 0 && this.level > 0.7) x /= 2;
    this.level = Math.max(0, Math.min(1, this.level + x));
    if (this.level >= 1 && this.onPocket) {
      this.pocketFrom = this.beat;
      this.settle();
      this.onPocket();
      return;
    }
    this.settle();
  }

  settle() {
    const from = this.tier;
    while (this.tier < TIERS.length && this.level >= TIERS[this.tier] - 1e-9) this.tier++;
    while (this.tier > 0 && this.level < TIERS[this.tier - 1] - SLACK - 1e-9) this.tier--;
    this.peak = Math.max(this.peak, this.tier);
    if (this.tier !== from) this.onTier(this.tier, from);
  }
}
