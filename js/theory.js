// Root Rider — music theory: keys, degrees, progressions, voicings.
//
// Pure functions and data only (no DOM, no audio), so it can be tested in
// Node. The voicing tables and the voice-leading planner are ported from
// NoteChaser's Progressions by Ear mode.

export const KEY_NAMES = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];
// Minor keys are named the usual way: C♯ minor, not D♭ minor
export const MINOR_KEY_NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'B♭', 'B'];
export const keyName = (key, minor = false) => (minor ? `${MINOR_KEY_NAMES[pc(key)]} minor` : KEY_NAMES[pc(key)]);

// Lane labels: one numeral per degree (semitones above the key's tonic).
// Case follows the diatonic chord on that degree in a major key.
export const NUMERALS = ['I', '♭II', 'ii', '♭III', 'iii', 'IV', '♯IV', 'V', '♭VI', 'vi', '♭VII', 'vii'];

// Lane keys: a root degree (0–11), or a colour lane — the same root in
// another colour, so you learn to tell them apart: 12 = I6 (next to I),
// 19 = V7sus4 (next to V). The bass a lane plays is its root: key mod 12.
export const COLOUR_LANES = { 12: 'I6', 19: 'Vsus' };
export const COLOUR_QUALITY = { 12: '6', 19: '7sus4' };
export const laneRoot = lane => lane % 12;
// The one note that tells a chord from its twin on the same root: I and I6,
// V and Vsus. [semitones above the root, its name]
export const TELLTALE = { Maj7: [11, '7th'], '6': [9, '6th'], '7': [4, '3rd'], '7sus4': [5, '4th'] };
export const hasTwin = (lane, lanes) => lanes.some(l => l !== lane && laneRoot(l) === laneRoot(lane));
export const laneName = lane => COLOUR_LANES[lane] || NUMERALS[lane];

// The major scale, for the 1–7 keyboard shortcuts.
export const SCALE_DEGREES = [0, 2, 4, 5, 7, 9, 11];

const QUALITY_SUFFIX = { m7: '-7', '7': '7', Maj7: '△7', m7b5: 'ø7', '7alt': '7alt', m6: '-6', '6': '6', '7sus4': '7sus4' };

// Progressions: [degree, quality] per chord.
export const PROGRESSIONS = {
  // Stage 1 — home and away
  'I-IV-I-V':   [[0, 'Maj7'], [5, 'Maj7'], [0, 'Maj7'], [7, '7']],
  'I-V-I-IV':   [[0, 'Maj7'], [7, '7'], [0, 'Maj7'], [5, 'Maj7']],
  'I-IV-V-I':   [[0, 'Maj7'], [5, 'Maj7'], [7, '7'], [0, 'Maj7']],
  'IV-V-I':     [[5, 'Maj7'], [7, '7'], [0, 'Maj7']],
  'IV-I-V-I':   [[5, 'Maj7'], [0, 'Maj7'], [7, '7'], [0, 'Maj7']],
  // The jazz staples
  'ii-V-I':     [[2, 'm7'], [7, '7'], [0, 'Maj7']],
  'ii-V':       [[2, 'm7'], [7, '7']],
  'Turnaround (I-vi-ii-V)': [[0, 'Maj7'], [9, 'm7'], [2, 'm7'], [7, '7']],
  'vi-ii-V-I':  [[9, 'm7'], [2, 'm7'], [7, '7'], [0, 'Maj7']],
  'Plagal (I-IV-I)': [[0, 'Maj7'], [5, 'Maj7'], [0, 'Maj7']],
  'I-vi-IV-V':  [[0, 'Maj7'], [9, 'm7'], [5, 'Maj7'], [7, '7']],
  'ii-V-I-vi':  [[2, 'm7'], [7, '7'], [0, 'Maj7'], [9, 'm7']],
  'iii-vi-ii-V': [[4, 'm7'], [9, 'm7'], [2, 'm7'], [7, '7']],
  'I-iii-IV-V': [[0, 'Maj7'], [4, 'm7'], [5, 'Maj7'], [7, '7']],

  // Minor keys (the tonic is a -6, the dominant altered)
  'i-V-i':           [[0, 'm6'], [7, '7alt'], [0, 'm6']],
  'i-iv-i':          [[0, 'm6'], [5, 'm7'], [0, 'm6']],
  'Minor ii-V-i':    [[2, 'm7b5'], [7, '7alt'], [0, 'm6']],
  'i-iv-V-i':        [[0, 'm6'], [5, 'm7'], [7, '7alt'], [0, 'm6']],
  'iiø-V-i-iv':      [[2, 'm7b5'], [7, '7alt'], [0, 'm6'], [5, 'm7']],
  'i-♭VI-iiø-V':     [[0, 'm6'], [8, 'Maj7'], [2, 'm7b5'], [7, '7alt']],
  'i-♭VII-♭VI-V':    [[0, 'm7'], [10, '7'], [8, 'Maj7'], [7, '7alt']],
  'i-iv-♭VII-♭III':  [[0, 'm7'], [5, 'm7'], [10, '7'], [3, 'Maj7']],
  'iiø-V-i-♭VI':     [[2, 'm7b5'], [7, '7alt'], [0, 'm6'], [8, 'Maj7']],

  // Borrowed from the parallel minor, in a major key
  'Minor plagal (I-iv-I)':       [[0, 'Maj7'], [5, 'm6'], [0, 'Maj7']],
  'Backdoor ii-V (iv-♭VII-I)':   [[5, 'm7'], [10, '7'], [0, 'Maj7']],
  'I-♭VI-♭VII-I':                [[0, 'Maj7'], [8, 'Maj7'], [10, '7'], [0, 'Maj7']],
  'I-♭VII-IV-I':                 [[0, 'Maj7'], [10, 'Maj7'], [5, 'Maj7'], [0, 'Maj7']],
  'Minor ii-V to major (iiø-V-I)': [[2, 'm7b5'], [7, '7alt'], [0, 'Maj7']],
  'I-vi-iv-♭VII':                [[0, 'Maj7'], [9, 'm7'], [5, 'm7'], [10, '7']],

  // ii-V-I next to I-IV-V from the start
  'I-ii-V-I':                    [[0, 'Maj7'], [2, 'm7'], [7, '7'], [0, 'Maj7']],
  'I-IV-ii-V':                   [[0, 'Maj7'], [5, 'Maj7'], [2, 'm7'], [7, '7']],

  // Secondary dominants: the V7 of another chord in the key
  'I-VI7-ii-V':                  [[0, 'Maj7'], [9, '7'], [2, 'm7'], [7, '7']],
  'II7-V7-I (V of V)':           [[2, '7'], [7, '7'], [0, 'Maj7']],
  'I-III7-vi-ii-V':              [[0, 'Maj7'], [4, '7'], [9, 'm7'], [2, 'm7'], [7, '7']],
  'I-I7-IV-iv':                  [[0, 'Maj7'], [0, '7'], [5, 'Maj7'], [5, 'm6']],
  'Dominant turnaround (I-VI7-II7-V7)': [[0, 'Maj7'], [9, '7'], [2, '7'], [7, '7']],
  'Rhythm bridge (III7-VI7-II7-V7)': [[4, '7'], [9, '7'], [2, '7'], [7, '7']],
  // Secondary ii-Vs: a ii-V into a chord other than I
  'ii-V to ii (iii-VI7-ii-V)':   [[4, 'm7'], [9, '7'], [2, 'm7'], [7, '7']],
  'ii-V to IV (v-I7-IV)':        [[7, 'm7'], [0, '7'], [5, 'Maj7']],
  'ii-V to V (vi-II7-V-I)':      [[9, 'm7'], [2, '7'], [7, '7'], [0, 'Maj7']],
  'ii-V to vi (viiø-III7-vi)':   [[11, 'm7b5'], [4, '7alt'], [9, 'm7']],

  // Tritone substitutes: ♭II7 for V7 (and ♭III7 for VI7)
  'ii-♭II7-I (tritone sub)':     [[2, 'm7'], [1, '7'], [0, 'Maj7']],
  'Turnaround with a sub (I-vi-ii-♭II7)': [[0, 'Maj7'], [9, 'm7'], [2, 'm7'], [1, '7']],
  'iii-♭III7-ii-♭II7-I':         [[4, 'm7'], [3, '7'], [2, 'm7'], [1, '7'], [0, 'Maj7']],
  'Subbed turnaround (I-♭III7-ii-♭II7)': [[0, 'Maj7'], [3, '7'], [2, 'm7'], [1, '7']],
  'ii-V-I, then subbed (ii-♭II7-I)': [[2, 'm7'], [7, '7'], [0, 'Maj7'], [2, 'm7'], [1, '7'], [0, 'Maj7']],
};

// Progressions in a minor key (the rest are in major)
export const MINOR_PROGS = new Set(['i-V-i', 'i-iv-i', 'Minor ii-V-i', 'i-iv-V-i', 'iiø-V-i-iv', 'i-♭VI-iiø-V', 'i-♭VII-♭VI-V', 'i-iv-♭VII-♭III', 'iiø-V-i-♭VI']);

// Colours: the tonic sometimes as I6, the dominant sometimes as V7sus4 —
// same roots, so same lanes, but C6 shares its notes with Am7 and G7sus4
// sounds like F over G: the ear has to find the real root. Only where they
// have a lane; `rng` decides, against chance(lane).
export function colourChord(degree, quality, rng, lanes, chance = () => 0.35) {
  if (degree === 0 && quality === 'Maj7' && lanes.includes(12) && rng() < chance(12)) return '6';
  if (degree === 7 && quality === '7' && lanes.includes(19) && rng() < chance(19)) return '7sus4';
  return quality;
}

// The chord name on a lane. `qualities` are all the chords the lane can host
// in this section: the full name only when there is just one. With several, a
// name that followed the chord being played would give the answer away, so it
// says no more than they have in common (D- for D-7/D-6, else just D).
const LANE_SUFFIX = { m7: '-7', '7': '7', Maj7: '△', m7b5: 'ø', '7alt': '7alt', m6: '-6', '6': '6', '7sus4': '7sus' };
export function laneChordName(key, degree, qualities, minor = false) {
  // Several chords: the root as the key spells it
  const root = spellDegree(key, degree, minor, qualities.length === 1 ? qualities[0] : null);
  if (qualities.length === 1) return root + LANE_SUFFIX[qualities[0]];
  if (qualities.length && qualities.every(q => ['m7', 'm6'].includes(q))) return root + '-';
  if (qualities.length && qualities.every(q => ['7', '7alt'].includes(q))) return root + '7';
  return root;
}

// What a dominant chord on a degree other than V does, in a major key:
// VI7 is V/ii, II7 is V/V, III7 is V/vi, I7 is V/IV, VII7 is V/iii.
const SECONDARY_TARGET = { 0: 'IV', 2: 'V', 4: 'vi', 9: 'ii', 11: 'iii' };
export function secondaryOf(degree, quality, minor = false) {
  if (minor || !['7', '7alt'].includes(quality)) return null;
  const t = SECONDARY_TARGET[degree];
  return t ? `V/${t}` : null;
}

// A chord's Roman numeral: case and ø from its quality, ♭/♯ from its degree
const ROMAN = ['I', 'II', 'II', 'III', 'III', 'IV', 'IV', 'V', 'VI', 'VI', 'VII', 'VII'];
const ROMAN_ACC = { 1: '♭', 3: '♭', 6: '♯', 8: '♭', 10: '♭' };
export function romanFor(degree, quality) {
  const minorish = ['m7', 'm6', 'm7b5'].includes(quality);
  const r = minorish ? ROMAN[degree].toLowerCase() : ROMAN[degree];
  const suffix = { m7b5: 'ø', '6': '6', '7sus4': 'sus' }[quality] || '';
  return (ROMAN_ACC[degree] || '') + r + suffix;
}

export const pc = n => ((n % 12) + 12) % 12;

// ── SPELLING ──
// Notes are named by letter from the key and their role in the chord, so
// in E major vi is C♯-7 (C♯ E G♯ B), not D♭-7 with an "A♭". Letters are
// 0–6 for C D E F G A B.
const LETTERS = 'CDEFGAB';
const LETTER_PC = [0, 2, 4, 5, 7, 9, 11];
const ACC = { '-2': '𝄫', '-1': '♭', 0: '', 1: '♯', 2: '𝄪' };
export function spell(notePc, letter) {
  const L = ((letter % 7) + 7) % 7;
  const d = pc(notePc - LETTER_PC[L] + 6) - 6;
  return Math.abs(d) <= 2 ? LETTERS[L] + ACC[d] : KEY_NAMES[pc(notePc)];
}
const keyLetter = (key, minor) => LETTERS.indexOf((minor ? MINOR_KEY_NAMES : KEY_NAMES)[pc(key)][0]);
// Scale step (letter) of each degree: ♭II on the 2nd letter, ♭VI on the
// 6th, ♯IV on the 4th…
const STEP = { 0: 0, 1: 1, 2: 1, 3: 2, 4: 2, 5: 3, 6: 3, 7: 4, 8: 5, 9: 5, 10: 6, 11: 6 };
// Letter offset above the root for each interval: 3rds, 5ths, 7ths, and
// 9ths/13ths in the rootless voicings (a 6 on a -6 chord)
const TONE_LETTER = { 0: 0, 1: 1, 2: 1, 3: 2, 4: 2, 5: 3, 6: 4, 7: 4, 8: 4, 9: 5, 10: 6, 11: 6 };

// Letter offset for one chord tone. On an altered dominant the ♯5 is
// written as a ♭13 (G7alt: G B E♭ F, not D♯).
const toneLetter = (interval, quality) => ((quality === '7alt' || quality === '7') && interval === 8 ? 5 : TONE_LETTER[interval]);

// The letter a chord's root is spelled on: from the key, unless that would
// put double accidentals in the chord (♭VII7 of G♭ would be F♭7 with an
// E𝄫) — then its plainer enharmonic name (E7) wins.
export function rootLetter(key, degree, minor = false, quality = null) {
  const rootPc = pc(key + degree);
  const L = keyLetter(key, minor) + STEP[degree];
  const tones = [0, ...(quality ? CHORD_TONES[quality] : [])];
  const clean = letter => tones.every(iv => !/[𝄫𝄪]/.test(spell(pc(rootPc + iv), letter + toneLetter(iv, quality))));
  if (clean(L)) return L;
  const alt = LETTERS.indexOf(KEY_NAMES[rootPc][0]);
  return clean(alt) ? alt : LETTERS.indexOf(MINOR_KEY_NAMES[rootPc][0]);
}
export function spellDegree(key, degree, minor = false, quality = null) {
  return spell(pc(key + degree), rootLetter(key, degree, minor, quality));
}
// Name of any chord note, by its interval above the chord's root
export function spellChordNote(key, degree, midi, minor = false, quality = null) {
  const iv = pc(midi - key - degree);
  return spell(pc(midi), rootLetter(key, degree, minor, quality) + toneLetter(iv, quality));
}

export function chordSymbol(keyRoot, degree, quality, minor = false) {
  return spellDegree(keyRoot, degree, minor, quality) + QUALITY_SUFFIX[quality];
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
  // Colours of I and V: the major 6 (C6 — the same notes as Am7, but on C)
  // and the 7sus4 (G7sus4 — F/G, the 4th in place of the 3rd)
  '6': [4, 7, 9], '7sus4': [5, 7, 10],
};
export const POSITIONS = {
  A: ([t3, t5, t7]) => [t3, t5, t7],
  B: ([t3, t5, t7]) => [t7, t3 + 12, t5 + 12],
  C: ([t3, t5, t7]) => [t5, t7, t3 + 12],
};

// Ranges: the left-hand root sits around the bass (D2–A♭3); the upper voices
// stay between C3 and G5. Chosen by sweeping all progressions in all 12 keys
// (tools/voicings.mjs): wide enough that the ♭7ths can resolve.
// What a move costs besides the plain distance (tuned over every level):
//   leap  a voice moving more than a minor 3rd, squared beyond that
//   left  the left hand leaping more than a 5th, per semitone
//   edge  sitting far from the middle, where there's nowhere near to go next
//   wide  the left hand an octave lower than the position's own
//   next  a ♭7th whose resolution is played by the voice next to it
//   top   the same, but it's the top note: that's the one you hear as a tune
//   lost  a ♭7th that doesn't resolve at all
export const COST = { leap: 1, left: 2.5, edge: 0.4, wide: 0.5, next: 4, top: 7, lost: 10 };
const ROOT_LO = 38, ROOT_HI = 56, UPPER_LO = 48, UPPER_HI = 79;

// ── 9THS AND 13THS (a gem) ──
// The classic two-position voicings over the left-hand root, four voices:
// A = 3 5 7 9, B = 7 9 3 5, and on a dominant the 13 goes where the 5 was.
// From ii to V only one note moves (C→B). Where a 9 would be out of the key
// (iii, iiø) it's the 11, tucked in
// between: A = 3 11 5 7, B = 5 7 3 11.
export const COLOURS = {
  Maj7: { A: [4, 7, 11, 14], B: [11, 14, 16, 19] }, '6': { A: [4, 7, 9, 14], B: [9, 14, 16, 19] },
  m7: { A: [3, 7, 10, 14], B: [10, 14, 15, 19] }, m6: { A: [3, 7, 9, 14], B: [9, 14, 15, 19] },
  m11: { A: [3, 5, 7, 10], B: [7, 10, 15, 17] }, m7b5: { A: [3, 5, 6, 10], B: [6, 10, 15, 17] },
  '7': { A: [4, 9, 10, 14], B: [10, 14, 16, 21] }, '7sus4': { A: [5, 9, 10, 14], B: [10, 14, 17, 21] },
  '7alt': { A: [4, 8, 10, 13], B: [10, 13, 16, 20] },
};
// Which of those a chord takes. A dominant on its way to a minor chord takes
// the ♭9 and ♭13 (A7 → Dm7)
export function coloursFor(deg, quality, next = null) {
  if (quality === 'm7' && deg === 4) return 'm11';
  if (quality === '7' && next && pc(next.deg - deg) === 5 && next.q[0] === 'm') return '7alt';
  return quality;
}
// The names of the notes above the 7th in a voicing
export function tensionsOf(notes, rootPc, quality) {
  const name = { 1: '♭9', 2: '9', 5: quality === '7sus4' ? null : '11', 8: '♭13', 9: quality[0] === '7' ? '13' : null };
  return notes.map(n => name[pc(n - rootPc)] || null);
}

// chord: { pc, quality, colours? }: with colours, a key of COLOURS
function positionCandidates({ pc: rootPc, quality, colours = null }) {
  const out = [];
  for (const form of colours ? ['A', 'B'] : ['A', 'B', 'C']) {
    const iv = colours ? COLOURS[colours][form] : POSITIONS[form](CHORD_TONES[quality]);
    for (let r = rootPc; r <= ROOT_HI + 12; r += 12) {
      if (r < ROOT_LO) continue;
      const upper = iv.map(x => r + x);
      if (upper[0] < UPPER_LO + (colours ? 3 : 0) || upper[upper.length - 1] > UPPER_HI) continue;
      if (r <= ROOT_HI) out.push({ form, root: r, upper });
      // The same position with the left hand an octave lower, if it's there
      if (r - 12 >= ROOT_LO) out.push({ form, root: r - 12, upper, wide: true });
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
//    I→IV, B→C). Or the voice next to it takes the resolution over, as in
//    A C F → B D F. Insisting on its own voice every time makes the hand
//    sink with each chord, until it has to jump back up.
//  - no leaps, in either hand
function stepCost(prev, prevChord, next, nextChord) {
  let cost = motion(prev.upper, next.upper);
  if (next.upper.length === prev.upper.length) next.upper.forEach((n, i) => { cost += COST.leap * Math.max(0, Math.abs(n - prev.upper[i]) - 3) ** 2; });
  cost += COST.left * Math.max(0, Math.abs(next.root - prev.root) - 7);
  if (isFourth(prevChord.pc, nextChord.pc)) {
    const t7iv = CHORD_TONES[prevChord.quality][2];
    if (t7iv === 10) {
      const t7 = pc(prevChord.pc + t7iv);
      const i = prev.upper.findIndex(n => pc(n) === t7);
      const d = next.upper[i] - prev.upper[i];
      // …or holds, when the next chord is a sus4: ii's 7th becomes V7sus4's 4th
      const ok = d === -1 || d === -2 || (d === 0 && nextChord.quality === '7sus4');
      // Its resolution is there, in the voice next to it: nearly as good, and
      // without it the hand would sink with every chord until it has to jump
      const near = next.upper.some(n => n - prev.upper[i] === -1 || n - prev.upper[i] === -2);
      if (!ok) cost += !near ? COST.lost : i === prev.upper.length - 1 ? COST.top : COST.next;
    }
    // With 9ths and 13ths there are only two forms, so there it may give way
    // when the alternative is a jump
    if (prev.form === next.form) cost += prevChord.colours && nextChord.colours ? 25 : Infinity;
  }
  return cost;
}

// Plan a whole run of chords at once (a small dynamic programme over every
// placement of every form), so the progression is voice-led as a whole.
// `prev` ({ v, chord }) is the voicing just before the run, so phrases join
// smoothly. Same rules for both voicing systems (see stepCost).
// Out at the edges there's nowhere near to go next
const edge = c => COST.edge * Math.max(0, Math.abs(centre(c.upper) - 62) - 5) + (c.wide ? COST.wide : 0);
function plan(chords, prev, candidatesOf, middle) {
  const stages = chords.map(c => candidatesOf(c));
  let layer = stages[0].map(c => ({
    c,
    cost: (prev ? stepCost(prev.v, prev.chord, c, chords[0]) : Math.abs(centre(c.upper) - middle) * 0.5) + edge(c),
    path: [c],
  }));
  for (let i = 1; i < stages.length; i++) {
    layer = stages[i].map(c => {
      let best = null;
      for (const p of layer) {
        // A light pull back to the middle, so long runs don't drift
        const cost = p.cost + stepCost(p.c, chords[i - 1], c, chords[i]) + Math.abs(centre(c.upper) - middle) * 0.08 + edge(c);
        if (!best || cost < best.cost) best = { c, cost, path: p.path.concat([c]) };
      }
      return best;
    });
  }
  return layer.reduce((a, b) => (b.cost < a.cost ? b : a)).path;
}

// A/B/C positions; chords: [{ pc, quality, colours? }] → [{ form, root, upper }]
export const planPositions = (chords, prev = null) => plan(chords, prev, positionCandidates, 62);

// ── ROOTLESS (hard mode) ──
// The same A/B/C position voicings as normal play, minus the left-hand
// root: the piano plays the three upper voices (3-5-7 in some order) and
// the root is only implied — you supply it. 9ths and 13ths are a gem of
// their own (COLOURS).
export const planRootless = (chords, prev = null) =>
  planPositions(chords, prev).map(v => ({ ...v, root: null }));
