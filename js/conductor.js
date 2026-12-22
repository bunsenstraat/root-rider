// Root Rider — the conductor: turns the song chart into scheduled audio.
//
// A short-lookahead scheduler (the "two clocks" pattern): a timer wakes
// every ~20 ms and hands anything due in the next window to the audio clock
// at its exact time. The bass is decided as late as possible, from the lane
// you're in, because the bass is you.

import { audio } from './audio.js';
import { bassMidi, laneRoot } from './theory.js';

// Everything, the bass included, is handed to the audio clock this far
// ahead. A busy phone can wake the timer late; with a short lookahead that
// made the bass drag behind the band. Steering after a bass note has been
// scheduled re-aims it (see onLaneChange), so it can still follow you.
const LOOKAHEAD = 0.15;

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
    this.liveBass = null; // { voice, ev, midi, at }
    this.beatHits = [];   // heard times of beats, for visuals
    this.bassLog = [];    // bass notes as scheduled, for the visuals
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
      audio.chord(ev.notes, this.at(ev.beat), ev.dur * spb, ev.vel, ev.bassed);
    }

    // Bass — you
    while (this.bassIdx < song.bass.length && this.at(song.bass[this.bassIdx].beat) < horizon) {
      const ev = song.bass[this.bassIdx++];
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
  clam() { audio.clam(audio.now); }

  playBass(ev, deg, when) {
    const midi = bassMidi(ev.gate.key, laneRoot(deg));
    const dur = ev.dur * this.song.spbAt(ev.beat);
    const voice = audio.bass(midi, when, dur, ev.first ? 0.95 : 0.8);
    this.liveBass = { voice, ev, midi, at: when, deg };
    this.bassLog.push({ at: when, deg, gate: ev.gate, beat: ev.beat });
  }

  // You changed lane. A bass note that's scheduled but hasn't sounded is
  // re-aimed to the new lane, on the same beat. One that has only just
  // started slides: a late fix should sound like a late fix, not like the
  // wrong note ringing on.
  onLaneChange(deg) {
    const lb = this.liveBass;
    if (!lb || lb.ev.gate.free || lb.deg === deg) return;
    // A colour lane of the same root (I ↔ I6): the bass note doesn't change
    if (laneRoot(lb.deg) === laneRoot(deg)) { lb.deg = deg; return; }
    const now = audio.now;
    const total = lb.ev.dur * this.song.spbAt(lb.ev.beat);
    const midi = bassMidi(lb.ev.gate.key, laneRoot(deg));
    const level = lb.ev.first ? 0.95 : 0.8;
    if (lb.at > now + 0.003) {
      lb.voice.cancel();
      const voice = audio.bass(midi, lb.at, total, level);
      this.liveBass = { voice, ev: lb.ev, midi, at: lb.at, deg };
      const logged = this.bassLog.find(x => x.at === lb.at);
      if (logged) logged.deg = deg;
      return;
    }
    if (now - lb.at > 0.22) return;
    lb.voice.stop(now);
    const remaining = total - (now - lb.at);
    if (remaining < 0.15) return;
    const voice = audio.bass(midi, now, remaining, level);
    this.liveBass = { voice, ev: lb.ev, midi, at: now, deg };
    this.bassLog.push({ at: now, deg, gate: lb.ev.gate, beat: lb.ev.beat, slide: true });
  }

  // A light jazz groove: ride on every beat with the swung skip on 2 and 4,
  // hi-hat foot on 2 and 4, a feathered kick, the odd snare comment.
  scheduleDrums(n) {
    const song = this.song;
    const t = this.at(n);
    const spb = song.spbAt(n);
    const b = n % 4;
    if (n < 4) { // count-in: sticks
      audio.drum(b === 0 ? 'clickHi' : 'click', t, 0.6);
      audio.drum('chick', t, 0.5, 0.3);
      return;
    }
    const gate = this.gateStartingAt(n);
    if (gate && gate.stageStart && n > 4) audio.drum('crash', t, 0.35, -0.3);
    const phrase = song.phraseAt(n);
    if (phrase && phrase.effect === 'bossa') { this.bossa(n, t, spb); return; }
    audio.drum(b === 0 && gate && gate.keyStart ? 'rideBell' : 'ride', t, b % 2 ? 0.5 : 0.38, 0.25);
    if (b % 2) {
      audio.drum('ride', t + spb * 2 / 3, 0.28, 0.25);
      audio.drum('chick', t, 0.45, 0.3);
    }
    audio.drum('kick', t, b === 0 ? 0.55 : 0.3);
    // In the pocket: the kit digs in
    if (this.pocket) {
      audio.drum('chick', t + spb * 2 / 3, 0.22, -0.3);
      if (b % 2) audio.drum('snare', t, 0.16, 0.1);
    }
    if (b === 3 && Math.random() < 0.3) audio.drum('snare', t + spb * 2 / 3, 0.18, -0.15);
    if (b === 1 && Math.random() < 0.12) audio.drum('snare', t + spb * 2 / 3, 0.14, -0.15);
    this.beatHits.push({ beat: n });
    if (this.beatHits.length > 16) this.beatHits.shift();
  }

  // Bossa: straight eighths on a shaker, the kick with the bass (1, "and" of
  // 2, 3, "and" of 4), the two-bar clave on the rim
  bossa(n, t, spb) {
    const b = n % 4;
    audio.drum('shaker', t, b % 2 ? 0.42 : 0.3, 0.3);
    audio.drum('shaker', t + spb / 2, 0.2, 0.3);
    if (b % 2 === 0) audio.drum('kick', t, 0.5);
    else audio.drum('kick', t + spb / 2, 0.34);
    const clave = [0, 1.5, 3, 5, 6.5], at = n % 8;
    for (const c of clave) if (Math.floor(c) === at) audio.drum('rim', t + (c - at) * spb, 0.42, -0.25);
    if (this.pocket && b === 3) audio.drum('rideBell', t, 0.2, 0.3);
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
