// Root Rider — the song: an endless chart generated a few phrases ahead.
//
// Everything here is in beats; a tempo map turns beats into seconds. Pure
// logic (no audio, no DOM), so it runs in Node for tests.
//
// A chord ("gate") has:
//   call  the beat the piano first plays it
//   beat  the downbeat where your bass must be on its root (the gate)
//   end   the beat the next chord is called; your bass plays from `beat`
//         to `end`, the piano from `call` to `end`
//
// Each key starts with a free "home" chord: the tonic, with the bass on it
// whatever lane you're in, so you know where I is before the band moves.

import { PROGRESSIONS, NUMERALS, planVoicings, pc, chordSymbol, KEY_NAMES } from './theory.js';
import { STAGES } from './stages.js';

export class Song {
  constructor({ startStage = 0, rng = Math.random, stages = STAGES } = {}) {
    this.rng = rng;
    this.stages = stages;
    this.stageIdx = startStage;
    this.stageGates = 0;
    this.stagePhrases = 0;
    const st = stages[startStage];
    this.tempo = [{ beat: 0, time: 0, spb: 60 / st.bpm }];
    this.gates = [];
    this.comp = [];   // { beat, dur, notes, vel }
    this.bass = [];   // { beat, dur, gate, first }
    this.phrases = [];
    this.key = Math.floor(rng() * 12);
    this.phrasesInKey = 0;
    this.nextGate = 4;          // one bar of count-in first
    this.prevVoicing = null;
    this.lastProg = null;
    this.open = null;           // newest chord: its end isn't known yet
    this.forceKeyChange = true; // every stage starts with a home chord
    this.firstPhrase = true;
  }

  // ── TEMPO MAP ──
  seg(beat) {
    const t = this.tempo;
    let i = t.length - 1;
    while (i > 0 && t[i].beat > beat) i--;
    return t[i];
  }
  timeOf(beat) {
    const s = this.seg(beat);
    return s.time + (beat - s.beat) * s.spb;
  }
  spbAt(beat) { return this.seg(beat).spb; }
  beatAt(time) {
    const t = this.tempo;
    let i = t.length - 1;
    while (i > 0 && t[i].time > time) i--;
    return t[i].beat + (time - t[i].time) / t[i].spb;
  }
  setTempo(beat, bpm) {
    const spb = 60 / bpm;
    const last = this.tempo[this.tempo.length - 1];
    if (Math.abs(last.spb - spb) < 1e-9) return;
    if (beat <= last.beat) { last.spb = spb; return; }
    this.tempo.push({ beat, time: this.timeOf(beat), spb });
  }

  // Make sure everything up to `beat` exists
  ensure(beat) {
    while (!this.open || this.open.call < beat) this.appendPhrase();
  }

  pick(arr) { return arr[Math.floor(this.rng() * arr.length)]; }

  appendPhrase() {
    const st = this.stages[this.stageIdx];
    const keyChange = this.forceKeyChange || this.phrasesInKey >= st.keyEvery;
    if (keyChange) {
      if (!this.firstPhrase) this.key = pc(this.key + 1 + Math.floor(this.rng() * 11));
      this.phrasesInKey = 0;
      this.forceKeyChange = false;
    }
    const newStage = this.stagePhrases === 0;
    this.firstPhrase = false;

    const pool = st.progs.length > 1 ? st.progs.filter(p => p !== this.lastProg) : st.progs;
    const progName = this.pick(pool);
    this.lastProg = progName;

    const chords = [];
    if (keyChange) chords.push({ deg: 0, q: 'Maj7', free: true });
    for (const [deg, q] of PROGRESSIONS[progName]) chords.push({ deg, q, free: false });

    // Tempo for this phrase, from the bar its first chord is called in
    const bpm = Math.min(st.maxBpm || 999, st.bpm + st.ramp * this.stagePhrases);
    const firstCall = chords[0].free ? this.nextGate : this.nextGate - st.lead;
    this.setTempo(Math.floor(firstCall / 4) * 4, bpm);

    const voicings = planVoicings(
      chords.map(c => ({ pc: pc(this.key + c.deg), quality: c.q })),
      this.prevVoicing,
    );
    this.prevVoicing = voicings[voicings.length - 1];

    const L = st.barsPerChord * 4;
    const phrase = { name: progName, key: this.key, keyName: KEY_NAMES[this.key], gates: [] };
    let g = this.nextGate;
    chords.forEach((c, i) => {
      if (i > 0) {
        const prev = chords[i - 1];
        g += prev.free ? 4 * Math.ceil((4 + st.lead) / 4) : L;
      }
      const call = c.free ? g : g - st.lead;
      const notes = voicings[i].slice();
      if (st.rootInComp) notes.unshift(48 + pc(this.key + c.deg));
      const gate = {
        idx: this.gates.length,
        beat: g, call, end: null,
        deg: c.deg, quality: c.q, free: c.free,
        key: this.key,
        numeral: NUMERALS[c.deg],
        symbol: chordSymbol(this.key, c.deg, c.q),
        lanes: st.lanes,
        stage: this.stageIdx,
        stageStart: newStage && i === 0,
        keyStart: keyChange && i === 0,
        notes,
        phrase,
        phraseEnd: i === chords.length - 1,
        result: null,
      };
      if (this.open) this.close(this.open, call);
      this.open = gate;
      this.gates.push(gate);
      phrase.gates.push(gate);
      if (!c.free) this.stageGates++;
    });
    this.phrases.push(phrase);
    this.nextGate = g + L;

    this.phrasesInKey++;
    this.stagePhrases++;
    if (st.gates && this.stageGates >= st.gates && this.stageIdx < this.stages.length - 1) {
      this.stageIdx++;
      this.stageGates = 0;
      this.stagePhrases = 0;
      this.forceKeyChange = true;
    }
  }

  // A chord's successor has been called: now its comping and bass can be
  // written out.
  close(gate, end) {
    gate.end = end;
    const { call, beat } = gate;

    // Comping: the call, the answer on the downbeat (when the call came
    // early enough to be a separate hit), and a lighter push later on.
    const hits = [{ b: call, vel: 0.95 }];
    if (beat - call >= 1) hits.push({ b: beat, vel: 0.7 });
    else if (end - beat > 2.2) hits.push({ b: beat + 1.5, vel: 0.55 });
    if (end - beat > 3.2) hits.push({ b: beat + 2.5, vel: 0.5 });
    const ok = hits.filter(h => h.b < end - 0.3).sort((a, b) => a.b - b.b);
    ok.forEach((h, i) => {
      const next = i + 1 < ok.length ? ok[i + 1].b : end;
      this.comp.push({ beat: h.b, dur: Math.max(0.3, next - h.b - 0.05), notes: gate.notes, vel: h.vel });
    });

    // Bass: half notes from the gate until the next chord is called
    for (let b = beat; b < end - 0.25; b += 2) {
      this.bass.push({ beat: b, dur: Math.min(2, end - b) - 0.05, gate, first: b === beat });
    }
  }
}
