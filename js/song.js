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

import { GROOVES, grooveOf, stepOf } from './grooves.js';
import { coloursFor, tensionsOf, PROGRESSIONS, MINOR_PROGS, planPositions, pc, chordSymbol, romanFor, secondaryOf, keyName, colourChord, laneName, laneRoot, laneChordName, COLOUR_QUALITY, CHORD_TONES } from './theory.js';
import { STAGES } from './stages.js';

// Generator state that a rewind restores (the level itself is not: that's
// what the caller is changing)
// What a gem does to the band, for a couple of progressions (extras.js):
//   double    twice the tempo (once: it's a dash), called at least two beats
//             early because those beats are short
//   bossa, walk, parade, disco, samba, lofi   another groove (grooves.js), same
//             tempo, except disco
//   rootless  the piano leaves out the root
//   guide     only the guide tones: the 3rd and the 7th (or 6th, or the 4th
//             of a sus chord)
//   colours   the piano adds 9ths and 13ths (COLOURS in theory.js)
//   plain     and without them, when the whole ride has them (Song.colours)
// `mult`: what a root is worth meanwhile. HOME chords stay whole.
export const EFFECTS = {
  double: { phrases: 1, mult: 2 }, bossa: { phrases: 2, mult: 1 },
  walk: { phrases: 2, mult: 1 }, parade: { phrases: 2, mult: 1 }, disco: { phrases: 2, mult: 1 }, samba: { phrases: 2, mult: 1 }, lofi: { phrases: 2, mult: 1 },
  colours: { phrases: 2, mult: 1.5 }, plain: { phrases: 2, mult: 1.5 }, rootless: { phrases: 2, mult: 1.5 }, guide: { phrases: 2, mult: 2 },
};
// A chord as the ear knows it, whatever the key
export const chordKey = (lane, quality, minor) => `${minor ? 'm' : ''}${lane}:${quality}`;
export const STYLES = ['bossa', 'walk', 'parade', 'disco', 'samba', 'lofi'];
export const MAX_DOUBLE_BPM = 208;

const SNAP_FIELDS = ['stageGates', 'stagePhrases', 'key', 'phrasesInKey', 'nextGate', 'prevVoicing', 'lastProg',
  'open', 'forceKeyChange', 'firstPhrase', 'repeatLeft', 'scriptIdx', 'laneOrder', 'lastColours', 'effect'];

export class Song {
  // script: optional fixed phrases to play first (the tutorial); each is
  // { prog, home, key, mode | modes[], captions[], end }
  // rootless: hard mode — the piano leaves out the left-hand root, so it's
  // only implied (you supply it)
  // colours: 9ths and 13ths all the way, HOME too, instead of as a gem
  constructor({ startStage = 0, rng = Math.random, stages = STAGES, script = null, rootless = false, colours = false, labelMode = null } = {}) {
    this.labelMode = labelMode; // the player's choice; null follows the ladder
    this.effect = null;         // { kind, left }: a gem's effect on the phrases to come
    this.laneOrder = null;      // this key's lanes, left to right
    this.rng = rng;
    this.rootless = rootless;
    this.colours = colours;
    this.script = script;
    this.scriptIdx = 0;
    this.stages = stages;
    this.stageIdx = startStage;
    this.stageGates = 0;
    this.stagePhrases = 0;
    const st = stages[startStage];
    this.tempo = [{ beat: 0, time: 0, spb: 60 / st.bpm }];
    this.gates = [];
    this.comp = [];   // { beat, dur, notes, vel }
    this.bass = [];   // { beat, dur, gate, owner, first, iv, walk?, walkOnly? }
    this.phrases = [];
    this.key = Math.floor(rng() * 12);
    this.phrasesInKey = 0;
    this.nextGate = 4;          // one bar of count-in first
    this.prevVoicing = null;    // { v, chord }: the last voicing, so phrases join smoothly
    this.lastProg = null;
    this.need = () => 0; // (chord key) → 0–1: how much practice it could use (game.js)
    this.open = null;           // newest chord: its end isn't known yet
    this.forceKeyChange = true; // every stage starts with a home chord
    this.firstPhrase = true;
    this.repeatLeft = 0;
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

  // Move to another rung of the ladder. It takes effect from the next phrase
  // that's generated; new lanes start a new key with a HOME chord.
  setLevel(i) {
    i = Math.max(0, Math.min(this.stages.length - 1, i));
    if (i === this.stageIdx) return;
    const now = this.open ? this.open.road : this.roadOf(this.stages[this.stageIdx]);
    const lanesChange = this.roadOf(this.stages[i]) !== now;
    this.stageIdx = i;
    this.stageGates = 0;
    this.stagePhrases = 0;
    if (lanesChange) { this.forceKeyChange = true; this.repeatLeft = 0; }
  }

  // Pick up a gem: from the next phrase that's generated (rewind first)
  grant(kind) { this.effect = { kind, left: EFFECTS[kind].phrases }; }
  canDouble() { return this.stages[this.stageIdx].bpm * 2 <= MAX_DOUBLE_BPM; }

  // Does a style feel good at this level's tempo?
  suits(style) {
    const [lo, hi] = grooveOf(style).bpm || [0, Infinity], { bpm } = this.stages[this.stageIdx];
    return bpm >= lo && bpm <= hi;
  }

  // Any of them, but more often one with something new in it, or with a chord
  // that could use the practice
  pickProg(pool, st) {
    const weight = p => 1 + (st.fresh && st.fresh.includes(p) ? 1.5 : 0)
      + 1.5 * Math.max(...PROGRESSIONS[p].map(([d, q]) => this.need(chordKey(d, q, MINOR_PROGS.has(p)))));
    const w = pool.map(weight);
    let x = this.rng() * w.reduce((a, b) => a + b, 0);
    return pool[Math.max(0, w.findIndex(v => (x -= v) < 0))];
  }

  // The phrase the band is playing at a beat (its groove, its effect)
  phraseAt(beat) {
    for (let i = this.phrases.length - 1; i >= 0; i--) if (this.phrases[i].from <= beat) return this.phrases[i];
    return null;
  }

  // What the lanes say at a rung, and what the road is made of. A change of
  // it, or of how fast the harmony moves or gets called, starts a new key:
  // there's a HOME chord to read the lanes and feel the new tempo on.
  labelsAt(st) { return this.script ? 'numerals' : this.labelMode || st.labelMode || 'numerals'; }
  roadOf(st) { return [st.lanes.join(), this.labelsAt(st), st.barsPerChord, st.lead].join('|'); }

  // Deal the lanes for a new key: always an order you haven't just seen.
  // Home (I) stays first on the left, a fixed point to steer from.
  dealLanes(st) {
    if (this.labelsAt(st) !== 'shuffled') return st.lanes;
    const seen = [(this.laneOrder || st.lanes).join()];
    // Nor the usual order, if there are others left (three lanes with home
    // fixed have only two orders: those just take turns)
    if (st.lanes.length > 3) seen.push(st.lanes.join());
    if (st.lanes.length < 3) return st.lanes;
    let order;
    do {
      order = st.lanes.slice();
      for (let i = order.length - 1; i > 1; i--) {
        const j = 1 + Math.floor(this.rng() * i);
        [order[i], order[j]] = [order[j], order[i]];
      }
    } while (seen.includes(order.join()));
    return order;
  }

  // Every chord a lane can host at this rung, for its name
  laneQualities(st, lane) {
    if (COLOUR_QUALITY[lane]) return [COLOUR_QUALITY[lane]];
    const found = new Set();
    for (const p of st.progs) for (const [deg, q] of PROGRESSIONS[p]) if (deg === lane) found.add(q);
    return [...found];
  }

  // Throw away the phrases that haven't started yet, so a level change is
  // heard from the next phrase instead of after everything already planned.
  // Only phrases none of whose audio has been scheduled can go: the caller
  // says where scheduling has got to (next unscheduled beat and event
  // indices). Returns how many phrases were dropped.
  rewind(minBeat, compIdx = 0, bassIdx = 0) {
    let k = -1;
    for (let i = this.phrases.length - 1; i >= 0; i--) {
      const p = this.phrases[i], sn = p.snap, first = p.gates[0];
      const ok = sn.compLen >= compIdx && sn.bassLen >= bassIdx
        && Math.floor(first.call / 4) * 4 >= minBeat && !first.result
        && !(this.script && sn.scriptIdx < this.script.length);
      if (!ok) break;
      k = i;
    }
    if (k < 0) return 0;
    const sn = this.phrases[k].snap;
    const dropped = this.phrases.length - k;
    for (const f of SNAP_FIELDS) this[f] = sn[f];
    this.gates.length = sn.gatesLen;
    this.comp.length = sn.compLen;
    this.bass.length = sn.bassLen;
    this.phrases.length = sn.phrasesLen;
    this.tempo.length = sn.tempoLen;
    return dropped;
  }

  // Make sure everything up to `beat` exists
  ensure(beat) {
    while (!this.open || this.open.call < beat) this.appendPhrase();
  }

  pick(arr) { return arr[Math.floor(this.rng() * arr.length)]; }

  appendPhrase() {
    // Where things stood before this phrase, so rewind() can undo it
    const snap = { gatesLen: this.gates.length, compLen: this.comp.length, bassLen: this.bass.length, phrasesLen: this.phrases.length, tempoLen: this.tempo.length };
    for (const f of SNAP_FIELDS) snap[f] = this[f];
    const st = this.stages[this.stageIdx];
    const spec = this.script && this.scriptIdx < this.script.length ? this.script[this.scriptIdx++] : null;
    // Later stages play each progression twice, like a tune's chorus: the
    // first time you hear it, the second time you can know where it goes.
    const repeat = !spec && this.repeatLeft > 0;
    let keyChange = false;
    if (spec) {
      keyChange = !!spec.home;
      if (spec.key != null) this.key = spec.key;
      this.forceKeyChange = false;
    } else if (repeat) {
      this.repeatLeft--;
    } else {
      keyChange = this.forceKeyChange || this.phrasesInKey >= st.keyEvery;
      if (keyChange) {
        if (!this.firstPhrase) this.key = pc(this.key + 1 + Math.floor(this.rng() * 11));
        this.phrasesInKey = 0;
        this.forceKeyChange = false;
      }
      this.repeatLeft = (st.repeats || 1) - 1;
    }
    const effect = !spec && this.effect ? this.effect.kind : null;
    if (effect) this.effect = this.effect.left > 1 ? { kind: effect, left: this.effect.left - 1 } : null;
    const newStage = this.stagePhrases === 0;
    this.firstPhrase = false;

    let progName = this.lastProg;
    if (spec) {
      progName = spec.prog;
      this.lastProg = progName;
    } else if (!repeat) {
      const pool = st.progs.length > 1 ? st.progs.filter(p => p !== this.lastProg) : st.progs;
      progName = this.pickProg(pool, st);
      this.lastProg = progName;
    }

    const chords = [];
    // Minor-key progressions are heard against a minor tonic (HOME is i-6)
    const minor = MINOR_PROGS.has(progName);
    if (keyChange) chords.push({ deg: 0, q: minor ? 'm6' : 'Maj7', free: true });
    // In major keys from the colours rung on, the tonic is sometimes I6 and
    // the dominant V7sus4 (a repeat keeps its first pass's colours)
    const colours = st.colours && !minor && !spec;
    const chance = lane => (st.fresh && st.fresh.includes(lane) ? 0.5 : 0.33) + 0.15 * this.need(chordKey(lane, COLOUR_QUALITY[lane], false));
    PROGRESSIONS[progName].forEach(([deg, q], i) => {
      const quality = repeat && this.lastColours ? this.lastColours[i] : colours ? colourChord(deg, q, this.rng, st.lanes, chance) : q;
      chords.push({ deg, q: quality, free: false });
    });
    this.lastColours = chords.filter(c => !c.free).map(c => c.q);

    // How early the piano calls each chord. The first chord of a progression
    // you haven't heard yet can't be predicted, so it always gets at least
    // two beats; after that, knowing the progression is the point.
    // An anticipation is an eighth early: swung a third of a beat, straight a half
    const { eighth } = grooveOf(effect);
    const lead = effect === 'double' ? Math.max(st.lead, 2) : STYLES.includes(effect) && st.lead < 1 ? 1 - eighth : st.lead;
    const leads = chords.map((c, i) => {
      if (c.free) return 0;
      const first = i === 0 || chords[i - 1].free;
      return first && !repeat ? Math.max(lead, Math.min(2, st.barsPerChord * 4 - 2)) : lead;
    });

    // The previous chord keeps at least two beats before this phrase is
    // called (stepping down to a longer call would otherwise swallow it)
    while (this.open && this.nextGate - leads[0] < this.open.beat + 2) this.nextGate += 4;

    // Tempo for this phrase, from the bar its first chord is called in
    const level = Math.min(st.maxBpm || 999, st.bpm + st.ramp * this.stagePhrases), { tempo } = grooveOf(effect);
    const bpm = tempo ? tempo(level) : level * (effect === 'double' ? 2 : 1);
    const firstCall = this.nextGate - leads[0];
    const from = Math.floor(firstCall / 4) * 4;
    this.setTempo(from, bpm);

    // The piano voice-leads the whole phrase in A/B/C positions (in hard
    // mode without the left-hand root)
    const coloured = c => (this.colours ? effect !== 'plain' || c.free : effect === 'colours' && !c.free);
    const chordList = chords.map((c, i) => ({ pc: pc(this.key + c.deg), quality: c.q, colours: coloured(c) ? coloursFor(c.deg, c.q, chords[i + 1]) : null }));
    const voicings = planPositions(chordList, this.prevVoicing);
    this.prevVoicing = { v: voicings[voicings.length - 1], chord: chordList[chordList.length - 1] };

    if (keyChange || !this.laneOrder) this.laneOrder = this.dealLanes(st);
    const lanes = this.laneOrder;
    const labelMode = this.labelsAt(st);
    const laneNumerals = lanes.map(d => (st.labels && st.labels[d]) || laneName(d));
    const laneLabels = labelMode === 'numerals' ? laneNumerals
      : lanes.map(d => laneChordName(this.key, laneRoot(d), this.laneQualities(st, d), minor));

    const L = st.barsPerChord * 4;
    const phrase = {
      name: progName, key: this.key, minor, keyName: keyName(this.key, minor), gates: [], snap,
      repeat, willRepeat: this.repeatLeft > 0, effect, from,
    };
    let g = this.nextGate;
    chords.forEach((c, i) => {
      if (i > 0) {
        const prev = chords[i - 1];
        g += prev.free ? 4 * Math.ceil((4 + leads[i]) / 4) : L;
      }
      const call = g - leads[i];
      const v = voicings[i];
      const rootless = this.rootless || (effect === 'rootless' && !c.free);
      let notes = st.rootInComp && !rootless ? [v.root, ...v.upper] : v.upper.slice();
      const guide = effect === 'guide' && !c.free;
      if (guide) {
        const [third, , seventh] = CHORD_TONES[c.q];
        notes = v.upper.filter(n => [third, seventh].includes(pc(n - this.key - c.deg)));
      }
      const gate = {
        idx: this.gates.length,
        beat: g, call, end: null,
        deg: c.deg, quality: c.q, free: c.free,
        // the lane to be in: the root's, or its colour lane (I6, Vsus)
        lane: st.lanes.includes(c.deg + 12) && COLOUR_QUALITY[c.deg + 12] === c.q ? c.deg + 12 : c.deg,
        key: this.key,
        minor,
        numeral: romanFor(c.deg, c.q),
        func: secondaryOf(c.deg, c.q, minor),   // e.g. V/ii for A7 in C
        symbol: chordSymbol(this.key, c.deg, c.q, minor),
        lanes, laneLabels, laneNumerals, labelMode,
        road: this.roadOf(st),
        stage: this.stageIdx,
        stageStart: newStage && i === 0,
        keyStart: keyChange && i === 0,
        notes,
        form: v.form, rootless, guide,
        // per note: '9', '♭13'… or null
        tensions: chordList[i].colours && !guide ? tensionsOf(notes, chordList[i].pc, c.q) : null,
        mult: effect ? EFFECTS[effect].mult : 1,
        phrase,
        phraseEnd: i === chords.length - 1,
        tut: spec ? (spec.modes ? spec.modes[i] : spec.mode) : null,
        caption: spec && spec.captions ? spec.captions[i] || null : null,
        tutEnd: !!(spec && spec.end && i === chords.length - 1),
        prevDeg: i > 0 ? chords[i - 1].deg : (this.gates.length ? this.gates[this.gates.length - 1].deg : null),
        result: null,
      };
      if (this.open) this.close(this.open, gate);
      this.open = gate;
      this.gates.push(gate);
      phrase.gates.push(gate);
      if (!c.free) this.stageGates++;
    });
    this.phrases.push(phrase);
    this.nextGate = g + L;

    if (!repeat) this.phrasesInKey++;
    this.stagePhrases++;
    if (st.gates && this.stageGates >= st.gates && this.repeatLeft === 0 && this.stageIdx < this.stages.length - 1) {
      this.stageIdx++;
      this.stageGates = 0;
      this.stagePhrases = 0;
      this.forceKeyChange = true;
      this.repeatLeft = 0;
    }
  }

  // A chord's successor is known: now its comping and bass can be written.
  close(gate, next) {
    const end = next.call;
    gate.end = end;
    gate.nextBeat = next.beat;
    const { call, beat } = gate;

    // Comping: the call (on a beat, or pushed an eighth early), then the
    // groove's own hits — in swing each bar's downbeat and its "and of 2",
    // the Charleston rhythm
    const groove = grooveOf(gate.phrase.effect);
    const hits = [{ b: call, vel: 0.95 }];
    for (let bar = Math.floor(call / 4) * 4; bar < end; bar += 4) {
      for (const [at, vel] of groove.comp(bar / 4)) if (bar + at > call + 0.99) hits.push({ b: bar + at, vel });
    }
    // Leave a beat clear before the next chord is called: the "and of 2" and
    // a new chord right on 3 sound like two chords fired at once
    const ok = hits.filter(h => h.b === call || h.b < end - 0.99).sort((a, b) => a.b - b.b);
    ok.forEach((h, i) => {
      const nb = i + 1 < ok.length ? ok[i + 1].b : end;
      this.comp.push({ beat: h.b, dur: Math.max(0.3, nb - h.b - 0.05), notes: gate.notes, vel: h.vel * groove.touch, bassed: !gate.rootless && !gate.guide });
    });

    // Bass (you): the groove's line — in swing half notes on 1 and 3 — never
    // silent, from this gate to the next. Once the piano has called the next
    // chord the bass is still yours — hold the old chord like a real bassist
    // and move on the downbeat, or move early if you've heard it. `gate` on
    // each event is the chord sounding at that moment; `iv` how far above
    // the root the line goes, if you're on it.
    // In swing the walking line comes along too: which of the two you hear is
    // decided when it's played, by the energy (conductor.js).
    const tones = CHORD_TONES[gate.quality];
    const lineOf = g => {
      const line = [], bpm = 60 / this.spbAt(beat);
      for (let bar = beat; bar < next.beat - 0.01; bar += 4) {
        const n = (bar - beat) / 4;
        const now = g.bass(n, false, bpm), then = g.bass(n, true, bpm);
        now.forEach(([at], i) => {
          const b = bar + at, called = b >= next.call - 1e-9;
          if (b < next.beat - 0.01) line.push({ beat: b, called, iv: stepOf((called ? then : now)[i][1], tones) });
        });
      }
      line.forEach((x, i) => { x.dur = Math.min(2.6, (line[i + 1] ? line[i + 1].beat : next.beat) - x.beat) - 0.05; });
      return line;
    };
    const line = lineOf(groove);
    if (groove === GROOVES.swing) {
      for (const w of lineOf(GROOVES.walk)) {
        const two = line.find(x => x.beat === w.beat);
        if (two) two.walk = { iv: w.iv, dur: w.dur };
        else line.push({ ...w, walkOnly: true });
      }
      line.sort((a, b) => a.beat - b.beat);
    }
    for (const { called, ...x } of line) this.bass.push({ ...x, gate: called ? next : gate, owner: gate, first: x.beat === beat });
  }
}
