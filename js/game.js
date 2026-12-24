// Root Rider — gameplay: where you are, judging, score, the coach.
//
// Your lane is a scale degree. At each gate (a downbeat) the lane you were
// in when you *heard* that downbeat is judged against the chord's root.
// Inputs are timed on the heard clock (output latency and the calibration
// offset taken out), so a phone's slow audio output doesn't count against
// you.

import { SCALE_DEGREES, laneRoot } from './theory.js';
import { Energy } from './energy.js';
import { Ears } from './ears.js';

const GRACE_SEC = 0.2;

// The coach is the bar at the top of the screen: every root fills it a step,
// the root's other colour or a late one half a step, a miss takes MISS steps
// back. Full (FILL steps, or FILL_SLOW where chords last two bars): a level
// up. Three misses in the last five, or under DOWN of the credit over the
// last WINDOW, and it's a level down: no waiting to be rescued.
const FILL = 8, FILL_SLOW = 6, MISS = 3, WINDOW = 8, DOWN = 0.65;

export class Game {
  // adaptive: the coach moves you up and down the ladder
  // scoreMult: hard mode pays more
  // ears: how well you know each chord, kept between rides (ears.js)
  constructor({ song, conductor, bot = null, adaptive = false, scoreMult = 1, ears = {}, onEvent = () => {} }) {
    this.song = song;
    this.adaptive = adaptive;
    this.target = song.stageIdx; // the rung the coach has asked for
    this.peak = song.stageIdx;   // highest rung reached this ride
    this.form = [];              // credit for the last chords at this level
    this.steps = 0;              // how full the bar is
    this.scoreMult = scoreMult;
    this.locked = false; // the tutorial is driving
    this.conductor = conductor;
    this.bot = bot; // null | 'perfect' | 'sloppy' | 'wrong' | 'react'
    this.onEvent = onEvent;
    this.deg = 0;
    this.lanes = song.stages[song.stageIdx].lanes;
    this.history = [{ beat: -Infinity, deg: 0 }];
    this.judgeIdx = 0;
    this.score = 0;
    this.combo = 0;
    this.bestCombo = 0;
    this.over = false;
    this.stage = song.stageIdx;
    this.stats = { hit: 0, ahead: 0, late: 0, near: 0, miss: 0, byDeg: {}, confusions: {} };
    this.lastBeat = 0;
    this.ears = new Ears(ears);
    song.need = key => this.ears.need(key);
    this.holds = 0; // times in a row that a new chord had to wait
    this.energy = new Energy(); // null in the tutorial
    this.extras = null; // the arcade bits, if they're on (extras.js)
  }

  get mult() { return Math.min(4, 1 + Math.floor(this.combo / 4)); }

  setDegree(deg, byUser = true) {
    if (deg === this.deg || this.over || (byUser && this.locked)) return;
    this.deg = deg;
    this.history.push({ beat: this.conductor.heardBeat(), deg });
    if (this.history.length > 64) this.history.splice(1, this.history.length - 64);
    if (!(this.extras && this.extras.roaming())) this.conductor.onLaneChange(deg);
    this.onEvent('move', { deg });
  }

  step(dir) {
    const lanes = this.lanes;
    let i = lanes.indexOf(this.deg);
    if (i < 0) i = 0;
    const j = Math.max(0, Math.min(lanes.length - 1, i + dir));
    this.setDegree(lanes[j]);
  }

  // 1–7 on the keyboard: jump straight to that scale degree, if it's a lane
  // With chromatic lanes a number can mean two (2 = ii or ♭II): the first
  // press takes the one in the key's scale, pressing again toggles.
  jumpToScaleDegree(n) {
    const options = [[0, 12], [1, 2], [3, 4], [5, 6], [7, 19], [8, 9], [10, 11]][n - 1];
    if (!options) return;
    const here = options.filter(d => this.lanes.includes(d));
    if (!here.length) return;
    if (here.includes(this.deg) && here.length > 1) return this.setDegree(here.find(d => d !== this.deg));
    const scale = this.minor ? [0, 2, 3, 5, 7, 8, 10] : SCALE_DEGREES;
    this.setDegree(here.find(d => scale.includes(d)) ?? here[0]);
  }

  laneAt(beat) {
    for (let i = this.history.length - 1; i >= 0; i--) {
      if (this.history[i].beat <= beat) return this.history[i].deg;
    }
    return this.history[0].deg;
  }

  update() {
    if (this.over) return;
    const song = this.song;
    const pb = this.conductor.heardBeat();
    this.lastBeat = pb;

    // The road's lanes are those of the chord coming up
    const upcoming = song.gates.find(g => g.beat >= pb - 0.5);
    if (upcoming) this.minor = !!upcoming.minor;
    if (upcoming && upcoming.lanes !== this.lanes) {
      this.lanes = upcoming.lanes;
      if (!this.lanes.includes(this.deg)) this.setDegree(0, false);
    }

    // Tutorial: on 'auto' chords the bike steers itself (a beat after the
    // call, as if it heard it); on 'wrong' it stays where it is.
    const next = song.gates.slice(this.judgeIdx).find(x => x.beat >= pb - 0.05);
    this.locked = !!(next && (next.tut === 'auto' || next.tut === 'wrong'));
    if (next && next.tut === 'auto' && !next.tutDone && pb >= (next.free ? next.beat - 2 : next.call + 1.2)) {
      next.tutDone = true;
      this.setDegree(next.lane, false);
    }

    if (this.energy) this.energy.update(pb);
    if (this.extras) this.extras.update(pb);
    if (this.bot) this.botSteer(pb);

    while (this.judgeIdx < song.gates.length) {
      const g = song.gates[this.judgeIdx];
      if (pb < g.beat) break;
      const graceBeats = Math.min(0.75, (song.stages[g.stage].grace || GRACE_SEC) / song.spbAt(g.beat));

      if (g.stageStart) {
        const from = this.stage;
        this.stage = g.stage;
        this.peak = Math.max(this.peak, g.stage);
        this.onEvent('stage', { gate: g, from });
      }
      if (g.keyStart) this.onEvent('key', { gate: g });

      if (g.free) {
        const home = this.laneAt(g.beat) === 0;
        g.result = 'free';
        if (home) this.score += 25;
        this.onEvent('judge', { gate: g, result: 'free', home });
        this.judgeIdx++;
        if (this.extras && !g.tut) this.extras.onGate(g, 'free');
        this.onEvent('judged', { gate: g, result: 'free' });
        continue;
      }

      const atGate = this.laneAt(g.beat);
      let result = null;
      if (atGate === g.lane) result = this.wasAhead(g) ? 'ahead' : 'hit';
      else if (this.deg === g.lane && pb <= g.beat + graceBeats) result = 'late';
      else if (pb > g.beat + graceBeats) result = laneRoot(atGate) === laneRoot(g.lane) ? 'near' : 'miss'; // near: I for I6, V for Vsus: the root was right
      if (!result) break; // still inside the grace window

      g.result = result;
      g.got = atGate;
      this.record(g, result, atGate);
      if (this.energy) this.energy.judged(result, { weight: song.stages[g.stage].barsPerChord > 1 ? 1.5 : 1, dare: g.mult > 1 });
      if (this.extras) this.extras.onGate(g, result);
      this.onEvent('judged', { gate: g, result });
      this.judgeIdx++;
      if (g.phraseEnd) this.onEvent('phrase', { gate: g });
      if (g.tutEnd) this.onEvent('tutorialDone', {});
      if (this.over) return;
    }
  }

  // You were already in the lane before the piano played the chord — you
  // knew where the progression was going. Only counts if you'd been on the
  // previous chord's root (no parking in a lane and waiting).
  wasAhead(g) {
    const prev = this.song.gates[g.idx - 1];
    if (!prev || prev.lane === g.lane) return false;
    if (this.laneAt(prev.beat + 0.01) !== prev.lane) return false;
    if (this.laneAt(g.call - 0.02) !== g.lane) return false;
    // Carried there by a trail of sparks? Then you have to have moved since
    const last = this.history.filter(h => h.beat <= g.call - 0.02).pop();
    return !prev.extraEnd || last.beat > prev.extraEnd + 0.05;
  }

  record(g, result, got) {
    const s = this.stats;
    const d = s.byDeg[g.lane] || (s.byDeg[g.lane] = { hit: 0, late: 0, near: 0, miss: 0 });
    d[result === 'ahead' ? 'hit' : result]++;
    s[result]++;
    if (result === 'ahead') s.hit++;
    let points = 0;
    if (result === 'miss' || result === 'near') {
      const k = g.lane + '>' + got;
      s.confusions[k] = (s.confusions[k] || 0) + 1;
    }
    if (result === 'miss') this.combo = 0;
    else {
      points = Math.round({ ahead: 150, hit: 100, late: 50, near: 50 }[result] * this.mult * this.scoreMult * g.mult * (this.extras && this.extras.pocket ? 2 : 1));
      this.score += points;
      if (result !== 'near') this.combo++; // the run holds, but doesn't grow
      this.bestCombo = Math.max(this.bestCombo, this.combo);
    }
    if (!g.tut && g.mult === 1) this.ears.heard(g, result);
    this.onEvent('judge', { gate: g, result, got, points });
    if (this.adaptive) this.coach(g, result);
  }

  // Only chords at the rung being judged count, so a step up is decided on
  // how you do at the new level, not on what came before it.
  coach(g, result) {
    if (g.stage !== this.target) return;
    // A gem that makes it harder was your dare, not your level
    if (g.mult > 1) return;
    const credit = { ahead: 1, hit: 1, late: 0.5, near: 0.5, miss: 0 }[result], { form } = this;
    this.steps = Math.max(0, this.steps + (credit || -MISS));
    form.push(credit);
    if (form.length > WINDOW) form.shift();
    const poor = form.length === WINDOW && form.reduce((a, b) => a + b, 0) / WINDOW < DOWN;
    if (poor || form.slice(-5).filter(x => x === 0).length >= 3) this.moveLevel(-1);
    else if (this.steps >= this.fill) this.moveLevel(1);
  }

  get fill() { return this.song.stages[this.target].barsPerChord > 1 ? FILL_SLOW : FILL; }

  // How close to the next level, 0–1. Full while that one is on its way
  get bar() { return this.target > this.stage ? 1 : Math.min(1, this.steps / this.fill); }

  moveLevel(dir) {
    this.form = [];
    this.steps = dir > 0 ? 0 : Math.floor(this.fill / 3); // eased down: not all the way back
    const to = Math.max(0, Math.min(this.song.stages.length - 1, this.target + dir));
    if (to === this.target) { if (dir > 0) this.steps = this.fill; this.onEvent('steady', { top: dir > 0 }); return; }
    const from = this.target;
    // Something new has to wait until what's here sits — but not forever
    if (dir > 0) {
      const next = this.song.stages[to], shaky = next.news && next.group !== this.song.stages[from].group && this.ears.shaky(this.song.stages[from]);
      if (shaky && this.holds < 3) { this.holds++; this.steps = this.fill / 2; this.onEvent('steady', { shaky }); return; }
    }
    this.holds = 0;
    this.target = to;
    if (this.conductor.changeLevel) this.conductor.changeLevel(to);
    else this.song.setLevel(to);
    this.onEvent('levelDecision', { from, to });
  }

  // The player ends the ride
  end() {
    this.over = true;
  }

  // Test driver: steers to the right lane shortly before each gate
  botSteer(pb) {
    if (this.locked) return;
    const g = this.song.gates.slice(this.judgeIdx).find(x => !x.free && x.beat > pb - 0.6);
    if (!g) return;
    // 'react': a good ear with no foresight: moves 350 ms after the call
    if (this.bot === 'react') {
      const reactBeats = 0.35 / this.song.spbAt(g.call);
      if (pb >= g.call + reactBeats && !g.botDone) { g.botDone = true; this.setDegree(g.lane, false); }
      return;
    }
    if (g.beat <= pb) return;
    if (pb >= g.beat - 0.6 && this.deg !== g.lane && !g.botDone) {
      g.botDone = true;
      if (this.bot === 'wrong' || (this.bot === 'sloppy' && Math.random() < 0.3)) {
        const wrong = this.lanes.filter(d => d !== g.lane);
        this.setDegree(wrong[Math.floor(Math.random() * wrong.length)], false);
      } else {
        this.setDegree(g.lane, false);
      }
    }
  }
}
