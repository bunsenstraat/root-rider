// Root Rider — the conductor: turns the song chart into scheduled audio.
//
// A short-lookahead scheduler (the "two clocks" pattern): a timer wakes
// every ~20 ms and hands anything due in the next window to the audio clock
// at its exact time. The bass is decided as late as possible, from the lane
// you're in, because the bass is you.

import { audio } from './audio.js';
import { bassMidi, laneRoot, CHORD_TONES } from './theory.js';
import { GROOVES, TWO_IN_ONE, grooveOf, energise } from './grooves.js';

// Everything, the bass included, is handed to the audio clock this far
// ahead. A busy phone can wake the timer late; with a short lookahead that
// made the bass drag behind the band. Steering after a bass note has been
// scheduled re-aims it (see onLaneChange), so it can still follow you.
const LOOKAHEAD = 0.15;

// Three strings up high: the chord's 3rd, 5th and 7th
const guitarNotes = g => CHORD_TONES[g.quality].map(t => { const m = g.key + g.deg + t; return 62 + (((m - 62) % 12) + 12) % 12; }).sort((a, b) => a - b);

export class Conductor {
  constructor(song, { getDegree, calib = 0 }) {
    this.song = song;
    this.getDegree = getDegree; // () => degree of the lane you're in
    this.calib = calib;
    this.t0 = 0;
    this.drumBeat = 0;  // next beat whose drums aren't scheduled
    this.compIdx = 0;
    this.bassIdx = 0;
    this.timer = null;
    this.energy = null; // energy.js; without one the band stays relaxed
    this.tier = 1;      // the energy the band plays at: changes on a bar line
    // What your bass does once the piano has called the next chord:
    //   on     plays on, against the new chord if you haven't moved
    //   move   rests, until you steer: then you hear the lane you picked
    //   gate   rests until the gate
    this.rest = 'on';
    this.movedOn = null;  // the gate you've steered away from since the call
    this.liveBass = null; // { voice, ev, midi, at }
    this.bassLog = [];    // bass notes as scheduled, for the visuals
    this.sparkles = [];   // chimes still to play (sparkle.js)
    this.glints = [];     // …and as scheduled, for the visuals
  }

  start() {
    this.t0 = audio.now + 0.25;
    this.timer = setInterval(() => this.tick(), 20);
    this.tick();
  }

  stop() {
    clearInterval(this.timer);
    this.timer = null;
    if (audio.master && audio.ctx) {
      const t = audio.now;
      audio.master.gain.cancelScheduledValues(t);
      audio.master.gain.setValueAtTime(audio.master.gain.value, t);
      audio.master.gain.linearRampToValueAtTime(0, t + 0.6);
      audio.master.gain.setValueAtTime(0.9, t + 0.9);
    }
  }

  // Change level: drop the not-yet-scheduled future and plan it again at the
  // new level, so the change is heard from the next phrase
  changeLevel(i) {
    this.song.rewind(this.drumBeat + 1, this.compIdx, this.bassIdx);
    this.song.setLevel(i);
    this.tick();
  }

  // A gem was picked up: the band changes from the next phrase
  applyEffect(kind) {
    this.song.rewind(this.drumBeat + 1, this.compIdx, this.bassIdx);
    this.song.grant(kind);
    this.tick();
  }

  // 9ths and 13ths on or off for the ride, from the next phrase
  setColours(on) {
    if (this.song.colours === on) return;
    this.song.rewind(this.drumBeat + 1, this.compIdx, this.bassIdx);
    this.song.colours = on;
    this.tick();
  }

  // Song time (seconds) of what the player is hearing now
  heardSongTime() {
    return audio.heardTime() - this.t0 - this.calib;
  }
  heardBeat() { return this.song.beatAt(this.heardSongTime()); }

  // Bass notes that have reached the player's ears since the last call
  takeHeardBass() {
    const heard = this.heardSongTime() + this.t0;
    const out = [];
    while (this.bassLog.length && this.bassLog[0].at <= heard) out.push(this.bassLog.shift());
    return out;
  }

  // How long before something new can be heard: the headphones' delay, and
  // a moment to schedule it
  get lead() { return audio.now - audio.heardTime() + this.calib + 0.04; }

  // Chimes that have reached the player's ears since the last call
  takeHeardGlints() {
    const heard = this.heardSongTime() + this.t0;
    const out = [];
    while (this.glints.length && this.glints[0].at <= heard) out.push(this.glints.shift());
    return out;
  }

  at(beat) { return this.t0 + this.song.timeOf(beat); }

  tick() {
    const song = this.song;
    const now = audio.now;
    const horizon = now + LOOKAHEAD;
    song.ensure(song.beatAt(horizon - this.t0) + 32);

    // Drums
    while (this.at(this.drumBeat) < horizon) {
      this.scheduleDrums(this.drumBeat);
      this.drumBeat++;
    }

    // Piano
    while (this.compIdx < song.comp.length && this.at(song.comp[this.compIdx].beat) < horizon) {
      const ev = song.comp[this.compIdx++];
      const spb = song.spbAt(ev.beat);
      // Never less piano at low energy: that's when you need to hear it most
      audio.chord(ev.notes, this.at(ev.beat), ev.dur * spb, ev.vel * [1, 1, 1, 1.05, 1.1][this.tier], ev.bassed);
    }

    // Sparkles of harmony. One that's too late to be in time stays out
    while (this.sparkles.length && this.at(this.sparkles[0].beat) < horizon) {
      const { beat, midi, level } = this.sparkles.shift(), at = this.at(beat);
      if (at < now) continue;
      audio.vibe(midi, at, level);
      this.glints.push({ at, midi });
    }

    // Bass — you
    while (this.bassIdx < song.bass.length && this.at(song.bass[this.bassIdx].beat) < horizon) {
      let ev = song.bass[this.bassIdx++];
      if (this.tier >= 2 && ev.walk) ev = { ...ev, ...ev.walk };
      else if (this.tier < 2 && ev.walkOnly) continue;
      const { end } = ev.owner;
      if (this.rest !== 'on' && end !== null) {
        if (ev.gate !== ev.owner) { // called: it's the next chord by now
          if (this.rest === 'gate' || this.movedOn !== ev.owner) continue;
        } else if (ev.beat + ev.dur > end) ev = { ...ev, dur: end - ev.beat, cut: true };
      }
      const deg = ev.gate.free ? 0 : this.getDegree(ev);
      this.playBass(ev, deg, this.at(ev.beat));
    }
  }

  // ── Sounds of the arcade bits (extras.js) ──
  // Is this beat about to sound? (Then what happens on it can be on time.)
  due(beat) { return this.at(beat) - audio.now < 0.05; }
  // A chime on a beat, or right now
  chime(midi, beat = null) { audio.vibe(midi, beat === null ? audio.now : Math.max(audio.now, this.at(beat)), 0.3); }
  crack(beat) { audio.drum('snare', Math.max(audio.now, this.at(beat)), 0.5, 0); }

  // In the chord's own lane you play the groove's line; anywhere else (or
  // already on your way to the next) the root of the lane you're in
  bassNote(ev, deg) {
    const on = ev.gate.free || deg === ev.owner.lane;
    return bassMidi(ev.gate.key, laneRoot(deg)) + (on ? ev.iv : 0);
  }

  playBass(ev, deg, when) {
    const midi = this.bassNote(ev, deg);
    const spb = this.song.spbAt(ev.beat);
    let len = ev.dur;
    // Now and then a ghost note skips in before the next one, as players do
    const { ghost, eighth } = this.groove(ev.owner.phrase);
    if (ghost && !ev.cut && !this.song.script && Math.random() < ghost) {
      len = Math.ceil(ev.dur) - 1 + eighth;
      audio.bassGhost(when + len * spb, 0.4);
    }
    const dur = len * spb;
    const voice = audio.bass(midi, when, dur, ev.first ? 0.95 : 0.8, ev.first ? 0.9 : 0.6);
    this.liveBass = { voice, ev, midi, at: when, deg };
    this.bassLog.push({ at: when, deg, gate: ev.gate, beat: ev.beat });
  }

  // Your bass was resting and you've picked a lane for the new chord: hear it
  // now, up to the next note of the line. Steering on across more lanes only
  // sounds the last one. False if it's not that moment.
  answer(deg) {
    const { gates, bass } = this.song, beat = this.heardBeat(), lb = this.liveBass;
    let i = gates.length - 1;
    while (i >= 0 && gates[i].beat > beat) i--;
    const owner = gates[i], next = gates[i + 1];
    if (!owner || !next || next.free || owner.end === null || beat < owner.end) return false;
    if (lb && lb.ev.owner === next) return false; // the gate's own note is on its way: that one follows you
    this.movedOn = owner;
    const now = audio.now, at = now + 0.05;
    if (lb && lb.at > now) { lb.voice.cancel(); this.bassLog = this.bassLog.filter(x => x.at !== lb.at); }
    else if (lb) lb.voice.stop(now);
    const until = bass[this.bassIdx] ? this.at(bass[this.bassIdx].beat) : this.at(next.beat);
    if (until - at < 0.12) { this.liveBass = null; return true; } // about to sound anyway
    const from = this.song.beatAt(at - this.t0), spb = this.song.spbAt(from);
    const ev = { beat: from, dur: (until - at) / spb - 0.03, iv: 0, first: false, gate: next, owner };
    const midi = this.bassNote(ev, deg);
    this.liveBass = { voice: audio.bass(midi, at, ev.dur * spb, 0.8, 0.6), ev, midi, at, deg };
    this.bassLog.push({ at, deg, gate: next, beat: from });
    return true;
  }

  // You changed lane. A bass note that's scheduled but hasn't sounded is
  // re-aimed to the new lane, on the same beat. One that has only just
  // started slides: a late fix should sound like a late fix, not like the
  // wrong note ringing on.
  onLaneChange(deg) {
    if (this.rest === 'move' && this.answer(deg)) return;
    const lb = this.liveBass;
    if (!lb || lb.ev.gate.free || lb.deg === deg) return;
    // A colour lane of the same root (I ↔ I6): the bass note doesn't change
    const midi = this.bassNote(lb.ev, deg);
    if (midi === lb.midi) { lb.deg = deg; return; }
    const now = audio.now;
    const total = lb.ev.dur * this.song.spbAt(lb.ev.beat);
    const level = lb.ev.first ? 0.95 : 0.8;
    if (lb.at > now + 0.003) {
      lb.voice.cancel();
      const voice = audio.bass(midi, lb.at, total, level, lb.ev.first ? 0.9 : 0.6);
      this.liveBass = { voice, ev: lb.ev, midi, at: lb.at, deg };
      const logged = this.bassLog.find(x => x.at === lb.at);
      if (logged) logged.deg = deg;
      return;
    }
    if (now - lb.at > 0.22) return;
    lb.voice.stop(now);
    const remaining = total - (now - lb.at);
    if (remaining < 0.15) return;
    const voice = audio.bass(midi, now, remaining, level, 0.4);
    this.liveBass = { voice, ev: lb.ev, midi, at: now, deg };
    this.bassLog.push({ at: now, deg, gate: lb.ev.gate, beat: lb.ev.beat, slide: true });
  }

  // The drums of beat n, in the groove of the moment (grooves.js)
  scheduleDrums(n) {
    const song = this.song;
    const t = this.at(n);
    const spb = song.spbAt(n);
    if (n < 4) { // count-in: sticks
      audio.drum(n === 0 ? 'clickHi' : 'click', t, 0.6);
      audio.drum('chick', t, 0.5, 0.3);
      return;
    }
    const gate = this.gateStartingAt(n);
    if (gate && gate.stageStart && n > 4) audio.drum('crash', t, 0.35, -0.3);
    if (gate && gate.keyStart) audio.drum('rideBell', t, 0.3, 0.25);
    const b = n % 4, was = this.tier;
    if (b === 0) this.tier = this.energy ? this.energy.tier : 1;
    const groove = this.groove(song.phraseAt(n)), drive = [0.7, 1, 1.25, 1.35, 1.45][this.tier];
    const hit = (name, at, level, pan) => audio.drum(name, t + at * spb, level * drive, pan);
    groove.drums(n, hit, { pocket: this.pocket, rng: Math.random, bpm: 60 / spb });

    if (groove.guitar) this.scheduleGuitar(n, groove.guitar, spb);

    if (!this.energy) return;
    const coming = this.gateStartingAt(n - b + 4);
    const start = g => (!g || g.phrase.gates[0] !== g ? null : g.free ? 'key' : 'phrase');
    energise(n, hit, {
      tier: this.tier, eighth: groove.eighth, rng: Math.random,
      fill: { key: 'big', phrase: 'small' }[start(coming)] || null,
      // Before the call if that comes late in the bar, else after it
      fillBeat: coming && coming.call - (n - b) > 2.5 ? 2 : 3,
      landing: gate && gate.stageStart ? null : start(gate), // that one has its crash
      up: this.tier > was,
    });
  }

  // The disco guitar: sixteenths, partly muted. Like the bass it stays on the
  // chord you're in; once the piano has called the next one it only scratches,
  // so it gives nothing away. A filter slowly opens and closes on it.
  scheduleGuitar(n, pattern, spb) {
    const k = 60 / spb < TWO_IN_ONE ? 2 : 1, from = this.song.phraseAt(n).gates[0].beat;
    const cutoff = 700 * Math.pow(2, 1.8 * (1 - Math.cos((n - from) * Math.PI * k / 32)));
    for (let i = 0; i < 4 * k; i++) {
      const c = pattern[(n * 4 * k + i) % pattern.length];
      if (c === '.') continue;
      const beat = n + i / (4 * k), g = this.song.gates.filter(g => g.beat <= beat).pop();
      const open = c === 'X' && g && g.end !== null && beat < g.end - 0.01;
      const notes = open ? guitarNotes(g) : null;
      audio.guitar(notes, this.at(beat), { dur: spb / k * 0.3, level: i % 4 === 2 ? 1 : 0.8, cutoff });
    }
  }

  // The groove of a phrase; swing walks once the energy is there
  groove(phrase) {
    const g = grooveOf(phrase && phrase.effect);
    return g === GROOVES.swing && this.tier >= 2 ? GROOVES.walk : g;
  }

  gateStartingAt(n) {
    const g = this.song.gates;
    for (let i = g.length - 1; i >= 0; i--) {
      if (g[i].beat === n) return g[i];
      if (g[i].beat < n) return null;
    }
    return null;
  }
}
