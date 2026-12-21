// Root Rider — music theory: keys, degrees, progressions, voicings.
//
// Pure functions and data only (no DOM, no audio), so it can be tested in
// Node. The voicing tables and the voice-leading planner are ported from
// NoteChaser's Progressions by Ear mode.

export const KEY_NAMES = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];

// Lane labels: one numeral per degree (semitones above the key's tonic).
// Case follows the diatonic chord on that degree in a major key.
export const NUMERALS = ['I', '♭II', 'ii', '♭III', 'iii', 'IV', '♯IV', 'V', '♭VI', 'vi', '♭VII', 'vii'];

// The major scale, for the 1–7 keyboard shortcuts.
export const SCALE_DEGREES = [0, 2, 4, 5, 7, 9, 11];

// Rootless left-hand voicings (A and B forms), intervals above the root.
// Same table as NoteChaser's naming drills (Maj7 A is 3 5 7 9).
export const ROOTLESS = {
  m7:   { A: [3, 7, 10, 14], B: [10, 14, 15, 19] },
  '7':  { A: [4, 9, 10, 14], B: [10, 14, 16, 21] },
  Maj7: { A: [4, 7, 11, 14], B: [11, 14, 16, 19] },
  m7b5: { A: [3, 6, 10, 14], B: [10, 14, 15, 18] },
  '7alt': { A: [4, 8, 10, 13], B: [10, 13, 16, 20] },
  m6:   { A: [3, 7, 9, 14],  B: [9, 14, 15, 19] },
};

const QUALITY_SUFFIX = { m7: '-7', '7': '7', Maj7: '△7', m7b5: 'ø7', '7alt': '7alt', m6: '-6' };

// Progressions: [degree, quality] per chord.
export const PROGRESSIONS = {
  // Stage 1 — home and away
  'I-IV-I-V':   [[0, 'Maj7'], [5, 'Maj7'], [0, 'Maj7'], [7, '7']],
  'I-V-I-IV':   [[0, 'Maj7'], [7, '7'], [0, 'Maj7'], [5, 'Maj7']],
  'I-IV-V-I':   [[0, 'Maj7'], [5, 'Maj7'], [7, '7'], [0, 'Maj7']],
  'IV-V-I':     [[5, 'Maj7'], [7, '7'], [0, 'Maj7']],
  'IV-I-V-I':   [[5, 'Maj7'], [0, 'Maj7'], [7, '7'], [0, 'Maj7']],
  // Stage 2 on — the jazz staples
  'ii-V-I':     [[2, 'm7'], [7, '7'], [0, 'Maj7']],
  'ii-V':       [[2, 'm7'], [7, '7']],
  'Turnaround (I-vi-ii-V)': [[0, 'Maj7'], [9, 'm7'], [2, 'm7'], [7, '7']],
  'vi-ii-V-I':  [[9, 'm7'], [2, 'm7'], [7, '7'], [0, 'Maj7']],
  'Plagal (I-IV-I)': [[0, 'Maj7'], [5, 'Maj7'], [0, 'Maj7']],
  'I-vi-IV-V':  [[0, 'Maj7'], [9, 'm7'], [5, 'Maj7'], [7, '7']],
  'ii-V-I-vi':  [[2, 'm7'], [7, '7'], [0, 'Maj7'], [9, 'm7']],
  'iii-vi-ii-V': [[4, 'm7'], [9, 'm7'], [2, 'm7'], [7, '7']],
  'I-iii-IV-V': [[0, 'Maj7'], [4, 'm7'], [5, 'Maj7'], [7, '7']],
};

export const pc = n => ((n % 12) + 12) % 12;

export function chordSymbol(keyRoot, degree, quality) {
  return KEY_NAMES[pc(keyRoot + degree)] + QUALITY_SUFFIX[quality];
}

// Bass note for a degree: always in the octave C2–B2 (MIDI 36–47).
export function bassMidi(keyRoot, degree) {
  return 36 + pc(keyRoot + degree);
}

const centre = arr => arr.reduce((a, b) => a + b, 0) / arr.length;

function motion(a, b) {
  if (a.length === b.length) return a.reduce((s, n, i) => s + Math.abs(n - b[i]), 0);
  return Math.abs(centre(a) - centre(b)) * Math.max(a.length, b.length);
}

// ── A/B/C POSITIONS ──
// Root in the left hand, three upper voices in close position above it —
// the same system as NoteChaser:
//   A = 1 3 5 7    B = 1 7 3 5    C = 1 5 7 3
// (each degree stacked above the one before). Tones per quality: 3rd, 5th,
// 7th (a 6 standing in for the 7th on a -6 chord).
export const CHORD_TONES = {
  m7: [3, 7, 10], '7': [4, 7, 10], Maj7: [4, 7, 11], m7b5: [3, 6, 10], '7alt': [4, 8, 10], m6: [3, 7, 9],
};
export const POSITIONS = {
  A: ([t3, t5, t7]) => [t3, t5, t7],
  B: ([t3, t5, t7]) => [t7, t3 + 12, t5 + 12],
  C: ([t3, t5, t7]) => [t5, t7, t3 + 12],
};

// Ranges: the left-hand root sits around the bass (D2–A♭3); the upper voices
// stay between C3 and G5. Chosen by sweeping all progressions in all 12 keys
// (tools/voicings.mjs): wide enough that the ♭7ths can resolve (4 misses in
// 168, none in a ii-V-I), no extra hand motion.
const ROOT_LO = 38, ROOT_HI = 56, UPPER_LO = 48, UPPER_HI = 79;

function positionCandidates(rootPc, quality) {
  const out = [];
  for (const form of ['A', 'B', 'C']) {
    const iv = POSITIONS[form](CHORD_TONES[quality]);
    for (let r = rootPc; r <= ROOT_HI; r += 12) {
      if (r < ROOT_LO) continue;
      const upper = iv.map(x => r + x);
      if (upper[0] >= UPPER_LO && upper[2] <= UPPER_HI) out.push({ form, root: r, upper });
    }
  }
  return out;
}

const isFourth = (a, b) => [5, 7].includes(pc(b - a));

// The cost of moving from one voicing to the next. Voices don't cross, so
// voice i goes to voice i. On top of plain hand motion:
//  - on a root motion by a 4th/5th the position must change (A↔B, or C), as
//    in NoteChaser's A/B system
//  - and a ♭7th resolves down by step — the guide-tone line (vi→ii: G→F,
//    ii→V: C→B, V→I: F→E). A major 7th may rise (it's a leading tone:
//    I→IV, B→C). Strongly preferred; three close voices occasionally
//    can't, and then the smoothest alternative wins.
function stepCost(prev, prevChord, next, nextChord) {
  let cost = motion(prev.upper, next.upper);
  if (isFourth(prevChord.pc, nextChord.pc)) {
    const t7iv = CHORD_TONES[prevChord.quality][2];
    if (t7iv === 10) {
      const t7 = pc(prevChord.pc + t7iv);
      const i = prev.upper.findIndex(n => pc(n) === t7);
      const d = next.upper[i] - prev.upper[i];
      if (d !== -1 && d !== -2) cost += 8;
    }
    if (prev.form === next.form) cost = Infinity;
  }
  return cost;
}

// Plan a whole run of chords at once (a small dynamic programme over every
// placement of every position), so the progression is voice-led as a whole.
// `prev` is the voicing just before the run, so phrases join smoothly.
// chords: [{ pc, quality }]; returns [{ form, root, upper }].
export function planPositions(chords, prev = null) {
  const stages = chords.map(c => positionCandidates(c.pc, c.quality));
  let layer = stages[0].map(c => ({
    c,
    cost: prev ? stepCost(prev.v, prev.chord, c, chords[0]) : Math.abs(centre(c.upper) - 62) * 0.5,
    path: [c],
  }));
  for (let i = 1; i < stages.length; i++) {
    layer = stages[i].map(c => {
      let best = null;
      for (const p of layer) {
        // A light pull back to the middle, so long runs don't drift
        const cost = p.cost + stepCost(p.c, chords[i - 1], c, chords[i]) + Math.abs(centre(c.upper) - 62) * 0.08;
        if (!best || cost < best.cost) best = { c, cost, path: p.path.concat([c]) };
      }
      return best;
    });
  }
  return layer.reduce((a, b) => (b.cost < a.cost ? b : a)).path;
}

// ── ROOTLESS (kept for a possible "no root in the piano" hard mode) ──

// Every placement of a chord's A and B forms that fits the comping range.
function candidates(rootPc, quality, lo, hi) {
  const out = [];
  for (const form of ['A', 'B']) {
    const iv = ROOTLESS[quality][form];
    for (let r = rootPc; r <= hi; r += 12) {
      const upper = iv.map(x => r + x);
      if (upper[0] >= lo && upper[upper.length - 1] <= hi) out.push({ form, upper });
    }
  }
  return out;
}

// Voice-lead a run of chords: the cheapest total hand motion through the
// whole run (a small dynamic programme). `prev` is the voicing just before
// the run, so phrases join smoothly. chords: [{ pc, quality }].
export function planVoicings(chords, prev = null, { lo = 50, hi = 79 } = {}) {
  const stages = chords.map(c => candidates(c.pc, c.quality, lo, hi));
  let layer = stages[0].map(c => ({
    c,
    cost: prev ? motion(prev, c.upper) : Math.abs(centre(c.upper) - 64) * 0.5,
    path: [c],
  }));
  for (let i = 1; i < stages.length; i++) {
    layer = stages[i].map(c => {
      let best = null;
      for (const p of layer) {
        // A tiny nudge to alternate A/B forms, as a pianist would on fourths
        const cost = p.cost + motion(p.c.upper, c.upper) + (p.c.form === c.form ? 0.25 : 0);
        if (!best || cost < best.cost) best = { c, cost, path: p.path.concat([c]) };
      }
      return best;
    });
  }
  return layer.reduce((a, b) => (b.cost < a.cost ? b : a)).path.map(x => x.upper);
}
