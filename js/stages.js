// Root Rider — the difficulty ladder.
//
// Not a few big stages but many small rungs, each changing ONE thing. Within
// a section the tempo climbs first; only then does the warning get shorter
// or the harmony move faster — and when the structure gets harder the tempo
// drops back a long way, the way you'd practise a hard passage slower: a
// chord per bar at 60 bpm comes hardly faster than one per two bars at 92. The game
// moves you up or down a rung from how you're actually doing (game.js), so
// the ride grows with you.
//
// Each rung:
//   section      name of the part of the journey it belongs to
//   lanes        which degrees exist on the road
//   progs        which progressions the band plays
//   barsPerChord 2 = each chord lasts two bars; 1 = one chord per bar
//   lead         beats between the piano first playing a chord and the
//                downbeat where your bass must be on its root. 4 is a whole
//                bar to listen; 1/3 — a swung eighth — is a real pianist's
//                anticipation, and from there you're steering by knowing
//                the progression.
//   bpm          tempo
//   rootInComp   the piano's left hand plays the root (A/B/C positions are
//                root + three upper voices)
//   labelMode    what the lanes say: numerals (default), 'names' (the chords
//                in this key) or 'shuffled' (chord names, and every new key
//                deals the lanes in a new order, home always first)
//   grace        seconds after the downbeat a late fix still counts (0.2)
//   colours      the tonic is sometimes I6 and the dominant V7sus4, each
//                with its own lane next to I and V (lane keys 12 and 19)
//   repeats      times each progression is played (a chorus to learn, then
//                one to ride ahead of). The first chord of a new
//                progression is always called at least two beats early.

const S1 = ['I-IV-I-V', 'I-V-I-IV', 'I-IV-V-I', 'IV-V-I', 'IV-I-V-I'];
// ii-V-I is as basic as I-IV-V in jazz: it joins in Home Lights already
const S1b = [...S1, 'ii-V-I', 'ii-V', 'I-ii-V-I', 'I-IV-ii-V'];
const S2 = ['ii-V-I', 'ii-V', 'Turnaround (I-vi-ii-V)', 'vi-ii-V-I', 'Plagal (I-IV-I)', 'I-vi-IV-V', 'ii-V-I-vi'];
const S3 = [...S2, 'iii-vi-ii-V', 'I-iii-IV-V'];
const M1 = ['Minor ii-V-i', 'i-iv-V-i', 'iiø-V-i-iv'];
const M2 = [...M1, 'i-♭VI-iiø-V', 'i-♭VII-♭VI-V', 'i-iv-♭VII-♭III', 'iiø-V-i-♭VI'];
const B1 = ['Minor plagal (I-iv-I)', 'Backdoor ii-V (iv-♭VII-I)', 'I-♭VI-♭VII-I', 'I-♭VII-IV-I', 'Minor ii-V to major (iiø-V-I)', 'I-vi-iv-♭VII', 'ii-V-I'];
const D1 = ['I-VI7-ii-V', 'II7-V7-I (V of V)', 'I-III7-vi-ii-V', 'I-I7-IV-iv', 'Dominant turnaround (I-VI7-II7-V7)', 'Rhythm bridge (III7-VI7-II7-V7)', 'ii-V-I'];
const D2 = [...D1, 'ii-V to ii (iii-VI7-ii-V)', 'ii-V to IV (v-I7-IV)', 'ii-V to V (vi-II7-V-I)', 'ii-V to vi (viiø-III7-vi)'];
const T1 = ['ii-♭II7-I (tritone sub)', 'Turnaround with a sub (I-vi-ii-♭II7)', 'ii-V-I', 'ii-V-I, then subbed (ii-♭II7-I)'];
const T2 = [...T1, 'iii-♭III7-ii-♭II7-I', 'Subbed turnaround (I-♭III7-ii-♭II7)'];

// Lane labels where a section's chords differ from the major-key default
const MINOR_LABELS = { 0: 'i', 2: 'iiø', 3: '♭III', 5: 'iv', 7: 'V', 8: '♭VI', 10: '♭VII' };
const BORROWED_LABELS = { 5: 'IV·iv' };

export const SECTIONS = {
  'Home Lights': 'Home (I), away (IV), tension (V) — then ii joins for the ii-V-I, and I6 and Vsus get lanes next to I and V: same bass, another colour.',
  'Two-Five Junction': 'vi joins the road: turnarounds and friends.',
  'Night Shift': 'iii joins too, and progressions now play twice — the second time, ride ahead of them.',
  'Minor Avenue': 'Minor keys: i, iiø, iv and an altered V — then ♭III, ♭VI and ♭VII.',
  'Side Streets': 'Borrowed chords in a major key: iv, ♭VI, ♭VII, the backdoor ii-V.',
  'Detour Drive': 'Secondary dominants: II7 heads for V, VI7 for ii, III7 for vi. Same lanes, new pull. Then secondary ii-Vs.',
  'Tritone Tunnel': '♭II7 stands in for V7, a half step above home. Later ♭III7 for VI7.',
  'Ahead of the Band': 'The piano anticipates by a swung eighth, like a real comper. Know the changes.',
};

import { laneName } from './theory.js';

const rungs = [];
let group = -1; // one per add(): the rungs that differ only in tempo
const add = (section, lanes, progs, shape, bpms, extra = {}) => {
  group++;
  for (const bpm of bpms) {
    rungs.push({
      section, lanes, progs, bpm, group, ...shape,
      // colours (I6, V7sus4) everywhere after the first Home Lights rungs
      rootInComp: true, ramp: 0, gates: null, keyEvery: 2, colours: lanes.includes(12), ...extra,
    });
  }
};
const CALL_BAR = { barsPerChord: 2, lead: 4 };   // a whole bar to listen
const TWO_BAR_HALF = { barsPerChord: 2, lead: 2 }; // chords still last 2 bars, 2 beats' warning
const ONE_BAR = { barsPerChord: 1, lead: 2 };     // a chord per bar, 2 beats' warning
const PUSHED = { barsPerChord: 1, lead: 1 };      // one beat's warning
const ANTICIPATED = { barsPerChord: 1, lead: 1 / 3 };

// The end of a section: the same chords, but you have to know what they're
// called in this key. First chord names in the usual order, then shuffled,
// starting over with a whole bar to listen (and to find the lane).
const NAMES = { labelMode: 'names' }, SHUFFLED = { labelMode: 'shuffled' };
const byName = (section, lanes, progs, extra = {}, top = [56, 64, 72, 80, 88]) => {
  add(section, lanes, progs, ONE_BAR, [72, 80, 88], { ...extra, ...NAMES });
  add(section, lanes, progs, CALL_BAR, [80], { ...extra, ...SHUFFLED, repeats: 1 });
  add(section, lanes, progs, ONE_BAR, top, { ...extra, ...SHUFFLED });
};

add('Home Lights', [0, 5, 7], S1, CALL_BAR, [76, 82, 88]);
// Colour lanes from here: I6 beside I, Vsus beside V
const HL = [0, 12, 2, 5, 7, 19], TF = [0, 12, 2, 5, 7, 19, 9], NS = [0, 12, 2, 4, 5, 7, 19, 9];
add('Home Lights', HL, S1b, CALL_BAR, [80, 86, 92]);
add('Home Lights', HL, S1b, ONE_BAR, [60, 68, 76, 84, 92]);
add('Two-Five Junction', TF, S2, CALL_BAR, [80, 86, 92, 98, 104]);
add('Two-Five Junction', TF, S2, TWO_BAR_HALF, [76, 84, 92, 100]);
add('Two-Five Junction', TF, S2, ONE_BAR, [60, 68, 76, 84, 92, 100]);
add('Two-Five Junction', TF, S2, ONE_BAR, [72, 80, 88], NAMES);
add('Night Shift', NS, S3, ONE_BAR, [72, 80, 88, 96], { repeats: 2 });
add('Night Shift', NS, S3, PUSHED, [72, 80, 88, 96, 104], { repeats: 2 });
byName('Night Shift', NS, S3, { repeats: 2 });
add('Minor Avenue', [0, 2, 5, 7], M1, CALL_BAR, [80, 88, 96], { labels: MINOR_LABELS });
add('Minor Avenue', [0, 2, 3, 5, 7, 8, 10], M2, CALL_BAR, [84, 92], { labels: MINOR_LABELS });
add('Minor Avenue', [0, 2, 3, 5, 7, 8, 10], M2, ONE_BAR, [60, 68, 76, 84, 92, 100], { labels: MINOR_LABELS, repeats: 2 });
add('Minor Avenue', [0, 2, 3, 5, 7, 8, 10], M2, PUSHED, [72, 80, 88, 96], { labels: MINOR_LABELS, repeats: 2 });
byName('Minor Avenue', [0, 2, 3, 5, 7, 8, 10], M2, { labels: MINOR_LABELS, repeats: 2 });
add('Side Streets', [0, 2, 5, 7, 8, 9, 10], B1, CALL_BAR, [84, 92, 100], { labels: BORROWED_LABELS });
add('Side Streets', [0, 2, 5, 7, 8, 9, 10], B1, ONE_BAR, [64, 72, 80, 88, 96, 104], { labels: BORROWED_LABELS, repeats: 2 });
add('Side Streets', [0, 2, 5, 7, 8, 9, 10], B1, PUSHED, [72, 80, 88, 96, 104], { labels: BORROWED_LABELS, repeats: 2 });
byName('Side Streets', [0, 2, 5, 7, 8, 9, 10], B1, { labels: BORROWED_LABELS, repeats: 2 });
add('Detour Drive', [0, 2, 4, 5, 7, 9], D1, CALL_BAR, [84, 92, 100]);
add('Detour Drive', [0, 2, 4, 5, 7, 9, 11], D2, CALL_BAR, [88], { labels: { 11: 'viiø' } });
add('Detour Drive', [0, 2, 4, 5, 7, 9, 11], D2, ONE_BAR, [60, 68, 76, 84, 92, 100], { labels: { 11: 'viiø' }, repeats: 2 });
add('Detour Drive', [0, 2, 4, 5, 7, 9, 11], D2, PUSHED, [72, 80, 88, 96, 104], { labels: { 11: 'viiø' }, repeats: 2 });
byName('Detour Drive', [0, 2, 4, 5, 7, 9, 11], D2, { labels: { 11: 'viiø' }, repeats: 2 });
add('Tritone Tunnel', [0, 1, 2, 7, 9], T1, CALL_BAR, [84, 92]);
add('Tritone Tunnel', [0, 1, 2, 3, 4, 5, 7, 9], T2, CALL_BAR, [88]);
add('Tritone Tunnel', [0, 1, 2, 3, 4, 5, 7, 9], T2, ONE_BAR, [60, 68, 76, 84, 92, 100], { repeats: 2 });
add('Tritone Tunnel', [0, 1, 2, 3, 4, 5, 7, 9], T2, PUSHED, [72, 80, 88, 96, 104], { repeats: 2 });
byName('Tritone Tunnel', [0, 1, 2, 3, 4, 5, 7, 9], T2, { repeats: 2 }, [56, 64, 72, 80, 88, 96]);
add('Ahead of the Band', NS, S3, ANTICIPATED, [80, 88, 96, 104, 112, 120, 128, 136, 144], { repeats: 2, grace: 0.32 });
byName('Ahead of the Band', NS, S3, { repeats: 2 }, [56, 64, 72, 80, 88, 96]);
add('Ahead of the Band', NS, S3, PUSHED, [72, 80, 88, 96, 104], { repeats: 2, ...SHUFFLED });

export const LEVELS = rungs;

// Saved levels from the ladder before the big slow-downs (v5): its tempos,
// group by group ([shows chord names?, ...bpms]); the groups are the same.
const V5 = [[0,76,82,88], [0,80,86,92], [0,80,86,92,98], [0,80,86,92,98,104], [0,88,94,100], [0,84,90,96,102], [1,84,92], [0,90,96,102], [0,92,98,104,110], [1,84,92], [1,80], [1,80,88], [0,80,88,96], [0,84,92], [0,86,94,102], [0,92,100], [1,84,92], [1,80], [1,80,88], [0,84,92,100], [0,88,96,104], [0,94,102], [1,84,92], [1,80], [1,80,88], [0,84,92,100], [0,88], [0,88,96,104], [0,96,104], [1,84,92], [1,80], [1,80,88], [0,84,92], [0,88], [0,88,96,104], [0,96,104], [1,84,92], [1,80], [1,80,88,96], [0,96,102,108,114,120,128,136,144], [1,84,92], [1,80], [1,80,88,96], [1,92,100,108]];
const v5 = V5.flatMap(([names, ...bpms], group) => bpms.map(bpm => ({ names, bpm, group })));
// v4 had no chord-name rungs
export const fromV4 = i => v5.indexOf(v5.filter(l => !l.names)[i]);
// The same place now: that group, at the tempo you had or just below
export function fromV5(i) {
  const at = v5[Math.max(0, Math.min(v5.length - 1, i))];
  const same = LEVELS.map((l, k) => ({ ...l, k })).filter(l => l.group === at.group);
  return (same.filter(l => l.bpm <= at.bpm).pop() || same[0]).k;
}

export const STAGES = LEVELS; // older name, used by the song generator

const leadWords = lead => (lead >= 4 ? 'a whole bar early' : lead >= 2 ? 'two beats early' : lead >= 1 ? 'one beat early' : 'a swung eighth early');

// What changed between two rungs, in words, for the banner
export function describeStep(from, to) {
  const a = LEVELS[from], b = LEVELS[to];
  const up = to > from;
  if (!a) return `${b.section} · ${b.bpm} bpm`;
  if (a.section !== b.section) {
    return up ? `${b.section}: ${SECTIONS[b.section]} Tempo back to ${b.bpm}.` : `Back to ${b.section} for a bit · ${b.bpm} bpm`;
  }
  const la = a.labelMode || 'numerals', lb = b.labelMode || 'numerals';
  if (la !== lb) {
    if (lb === 'shuffled') return `Every new key now shuffles the lanes around home. Read them on the HOME chord — a whole bar to listen, ${b.bpm} bpm.`;
    if (lb === 'names') return up ? `The lanes now show chord names instead of numerals — tempo eased back to ${b.bpm}.` : `Chord names in their usual order again · ${b.bpm} bpm`;
    return `Back to Roman numerals for a bit · ${b.bpm} bpm`;
  }
  if (a.lanes.join() !== b.lanes.join()) {
    const label = d => (b.labels && b.labels[d]) || laneName(d);
    const added = b.lanes.filter(d => !a.lanes.includes(d)).map(label);
    return up ? `New lanes: ${added.join(', ')} — more progressions. Tempo ${b.bpm}.` : `Fewer lanes for a bit · ${b.bpm} bpm`;
  }
  if (a.barsPerChord !== b.barsPerChord) {
    return up ? `One chord per bar now — nice and slow, ${b.bpm} bpm.` : `Two bars per chord again · ${b.bpm} bpm`;
  }
  if (a.lead !== b.lead) {
    return up ? `The piano now plays each chord ${leadWords(b.lead)} — tempo eased back to ${b.bpm}.`
      : `More time to listen: chords come ${leadWords(b.lead)} · ${b.bpm} bpm`;
  }
  return up ? `A little faster: ${b.bpm} bpm` : `Easing off a little: ${b.bpm} bpm`;
}
