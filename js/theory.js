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
