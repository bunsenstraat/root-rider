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
// New chords come one at a time, with a whole bar to listen, among chords
// you know. Lookalikes keep their distance: I6 (the notes of vi7) settles
// before vi joins, and Vsus (IV over V) comes after that. The coach won't
// open the next one while something here is still shaky (game.js).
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
//   news, fresh  what's new here, in words, and the progressions (or the
//                colour lane) it's in: those come round more often
//   was          the same place on the previous ladder, for saved levels
//   repeats      times each progression is played (a chorus to learn, then
//                one to ride ahead of). The first chord of a new
//                progression is always called at least two beats early.

const S1 = ['I-IV-I-V', 'I-V-I-IV', 'I-IV-V-I', 'IV-V-I', 'IV-I-V-I'];
// ii-V-I is as basic as I-IV-V in jazz: it joins in Home Lights already
const S1b = [...S1, 'ii-V-I', 'ii-V', 'I-ii-V-I', 'I-IV-ii-V'];
const S2 = ['ii-V-I', 'ii-V', 'Turnaround (I-vi-ii-V)', 'vi-ii-V-I', 'Plagal (I-IV-I)', 'I-vi-IV-V', 'ii-V-I-vi'];
const S3 = [...S2, 'iii-vi-ii-V', 'I-iii-IV-V'];
const M0 = ['i-V-i', 'i-iv-i', 'i-iv-V-i'];
const M1 = ['Minor ii-V-i', 'i-iv-V-i', 'iiø-V-i-iv'];
const M_VI = ['i-♭VI-iiø-V', 'iiø-V-i-♭VI'], M_VII = ['i-♭VII-♭VI-V'], M_III = ['i-iv-♭VII-♭III'];
const M2 = [...M1, ...M_VI, ...M_VII, ...M_III];
const B_IV = ['Minor plagal (I-iv-I)'], B_TWO = ['Minor ii-V to major (iiø-V-I)'];
const B_VII = ['Backdoor ii-V (iv-♭VII-I)', 'I-♭VII-IV-I', 'I-vi-iv-♭VII'], B_VI = ['I-♭VI-♭VII-I'];
const B1 = [...B_IV, ...B_TWO, ...B_VII, ...B_VI, 'ii-V-I'];
const D_II = ['II7-V7-I (V of V)', 'ii-V to V (vi-II7-V-I)'], D_VI = ['I-VI7-ii-V', 'Dominant turnaround (I-VI7-II7-V7)'];
const D_III = ['I-III7-vi-ii-V', 'Rhythm bridge (III7-VI7-II7-V7)'], D_I = ['I-I7-IV-iv'];
const D_TWOS = ['ii-V to ii (iii-VI7-ii-V)', 'ii-V to IV (v-I7-IV)'], D_VII = ['ii-V to vi (viiø-III7-vi)'];
const D2 = [...D_II, ...D_VI, ...D_III, ...D_I, ...D_TWOS, ...D_VII, 'ii-V-I'];
const T1 = ['ii-♭II7-I (tritone sub)', 'Turnaround with a sub (I-vi-ii-♭II7)', 'ii-V-I', 'ii-V-I, then subbed (ii-♭II7-I)'];
const T_III = ['Subbed turnaround (I-♭III7-ii-♭II7)'], T_LINE = ['iii-♭III7-ii-♭II7-I'];
const T2 = [...T1, ...T_III, ...T_LINE];

// Lane labels where a section's chords differ from the major-key default
const MINOR_LABELS = { 0: 'i', 2: 'iiø', 3: '♭III', 5: 'iv', 7: 'V', 8: '♭VI', 10: '♭VII' };
const BORROWED_LABELS = { 5: 'IV·iv' };

export const SECTIONS = {
  'Home Lights': 'Home (I), away (IV), tension (V). Then ii for the ii-V-I, and later I6: same root as I, another colour.',
  'Two-Five Junction': 'vi joins the road: turnarounds and friends. Later Vsus, the floating twin of V.',
  'Night Shift': 'iii joins too. Then progressions play twice — the second time, ride ahead of them.',
  'Minor Avenue': 'The same three places in a minor key: i, iv, V. Then iiø, ♭VI, ♭VII and ♭III, one by one.',
  'Side Streets': 'Borrowed chords in a major key. First iv, then the minor ii-V, ♭VII and ♭VI.',
  'Detour Drive': 'Secondary dominants, one by one: II7 heads for V, VI7 for ii, III7 for vi, I7 for IV. Same lanes, new pull.',
  'Tritone Tunnel': '♭II7 stands in for V7, a half step above home. Later ♭III7 for VI7.',
  'Ahead of the Band': 'The piano anticipates by a swung eighth, like a real comper. Know the changes.',
};

import { laneName, laneRoot, PROGRESSIONS } from './theory.js';

const rungs = [];
let group = -1; // one per add(): the rungs that differ only in tempo
const add = (section, lanes, progs, shape, bpms, extra = {}) => {
  group++;
  for (const bpm of bpms) {
    rungs.push({
      section, lanes, progs, bpm, group, ...shape,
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
// was: the first of its three groups on the previous ladder
const byName = (section, lanes, progs, was, extra = {}, top = [56, 64, 72, 80, 88]) => {
  add(section, lanes, progs, ONE_BAR, [72, 80, 88], { ...extra, ...NAMES, was });
  add(section, lanes, progs, CALL_BAR, [80], { ...extra, ...SHUFFLED, repeats: 1, was: was + 1 });
  add(section, lanes, progs, ONE_BAR, top, { ...extra, ...SHUFFLED, was: was + 2 });
};
// The lanes a set of progressions needs, plus colour lanes: I6 beside I,
// Vsus beside V
const roadFor = (progs, ...colours) => [...new Set([...progs.flatMap(p => PROGRESSIONS[p].map(([d]) => d)), ...colours])]
  .sort((a, b) => laneRoot(a) - laneRoot(b) || a - b);
// Something new: slow, a whole bar to listen, among `known` progressions
const intro = (section, news, fresh, known, bpms, extra = {}) => {
  const progs = [...new Set([...known, ...fresh])];
  add(section, roadFor(progs), progs, CALL_BAR, bpms, { news, fresh, ...extra });
  return progs;
};

const HL = roadFor(S1b), HL6 = roadFor(S1b, 12), TF6 = roadFor(S2, 12), TF = roadFor(S2, 12, 19), NS = roadFor(S3, 12, 19);
add('Home Lights', roadFor(S1), S1, CALL_BAR, [76, 82, 88], { was: 0 });
add('Home Lights', HL, S1b, CALL_BAR, [80, 86, 92], { news: 'ii, and with it the ii-V-I', fresh: S1b.filter(p => !S1.includes(p)), was: 1 });
add('Home Lights', HL, S1b, ONE_BAR, [60, 68, 76, 84]);
add('Home Lights', HL6, S1b, CALL_BAR, [78, 86], { news: 'I6. Same root as I, but warm and settled: listen for the 6th', fresh: [12] });
add('Home Lights', HL6, S1b, ONE_BAR, [60, 68, 76, 84, 92], { was: 2 });
add('Two-Five Junction', TF6, S2, CALL_BAR, [80, 86, 92, 98], { news: 'vi', fresh: S2.filter(p => p.includes('vi')), was: 3 });
add('Two-Five Junction', TF6, S2, ONE_BAR, [60, 68, 76, 84]);
add('Two-Five Junction', TF, S2, CALL_BAR, [76, 84, 92], { news: 'Vsus. Same root as V, but it floats: listen for the 4th', fresh: [19] });
add('Two-Five Junction', TF, S2, TWO_BAR_HALF, [76, 84, 92, 100], { was: 4 });
add('Two-Five Junction', TF, S2, ONE_BAR, [60, 68, 76, 84, 92, 100], { was: 5 });
add('Two-Five Junction', TF, S2, ONE_BAR, [72, 80, 88], { ...NAMES, was: 6 });
add('Night Shift', NS, S3, CALL_BAR, [78, 86], { news: 'iii', fresh: S3.filter(p => !S2.includes(p)) });
add('Night Shift', NS, S3, ONE_BAR, [60, 68, 76, 84, 90, 96], { repeats: 2, was: 7 });
add('Night Shift', NS, S3, PUSHED, [72, 80, 88, 96, 104], { repeats: 2, was: 8 });
byName('Night Shift', NS, S3, 9, { repeats: 2 });

const MINOR = { labels: MINOR_LABELS }, MR = roadFor(M2);
intro('Minor Avenue', 'a minor key: i, iv and V, the same three places as in major', [], M0, [76, 84], MINOR);
intro('Minor Avenue', 'iiø, for the minor ii-V-i', ['Minor ii-V-i', 'iiø-V-i-iv'], M1, [78, 86], { ...MINOR, was: 12 });
add('Minor Avenue', roadFor(M1), M1, ONE_BAR, [60, 68, 76, 84], MINOR);
let known = intro('Minor Avenue', '♭VI', M_VI, M1, [76, 84], MINOR);
known = intro('Minor Avenue', '♭VII', M_VII, known, [76, 84], MINOR);
intro('Minor Avenue', '♭III', M_III, known, [78, 86], { ...MINOR, was: 13 });
add('Minor Avenue', MR, M2, ONE_BAR, [60, 68, 76, 84, 92, 100], { ...MINOR, repeats: 2, was: 14 });
add('Minor Avenue', MR, M2, PUSHED, [72, 80, 88, 96], { ...MINOR, repeats: 2, was: 15 });
byName('Minor Avenue', MR, M2, 16, { ...MINOR, repeats: 2 });

const BORROWED = { labels: BORROWED_LABELS }, BR = roadFor(B1);
known = intro('Side Streets', 'iv, the sad one, on the lane of IV', B_IV, ['Plagal (I-IV-I)', 'ii-V-I', 'I-IV-ii-V'], [78, 86], BORROWED);
known = intro('Side Streets', 'the minor ii-V, but it lands in major', B_TWO, known, [78, 86], BORROWED);
known = intro('Side Streets', '♭VII, the back door home', B_VII, known, [78, 86], BORROWED);
intro('Side Streets', '♭VI', B_VI, known, [78, 86], { ...BORROWED, was: 19 });
add('Side Streets', BR, B1, ONE_BAR, [60, 68, 76, 84, 92, 100, 104], { ...BORROWED, repeats: 2, was: 20 });
add('Side Streets', BR, B1, PUSHED, [72, 80, 88, 96, 104], { ...BORROWED, repeats: 2, was: 21 });
byName('Side Streets', BR, B1, 22, { ...BORROWED, repeats: 2 });

const VII = { labels: { 11: 'viiø' } }, DR = roadFor(D2);
known = intro('Detour Drive', 'II7. Same lane as ii, but it pulls to V', D_II, ['ii-V-I', 'Turnaround (I-vi-ii-V)'], [78, 86]);
known = intro('Detour Drive', 'VI7, pulling to ii', D_VI, known, [78, 86]);
known = intro('Detour Drive', 'III7, pulling to vi', D_III, known, [78, 86]);
known = intro('Detour Drive', 'I7, pulling to IV', D_I, known, [78, 86], { was: 25 });
known = intro('Detour Drive', 'little ii-Vs into ii and IV', D_TWOS, known, [78, 86]);
intro('Detour Drive', 'viiø, for a ii-V into vi', D_VII, known, [78, 86], { ...VII, was: 26 });
add('Detour Drive', DR, D2, ONE_BAR, [60, 68, 76, 84, 92, 100], { ...VII, repeats: 2, was: 27 });
add('Detour Drive', DR, D2, PUSHED, [72, 80, 88, 96, 104], { ...VII, repeats: 2, was: 28 });
byName('Detour Drive', DR, D2, 29, { ...VII, repeats: 2 });

const TR = roadFor(T2);
intro('Tritone Tunnel', '♭II7, standing in for V7', T1.filter(p => p !== 'ii-V-I'), T1, [80, 88], { was: 32 });
known = intro('Tritone Tunnel', '♭III7, standing in for VI7', T_III, T1, [78, 86]);
intro('Tritone Tunnel', 'the whole slide down: iii-♭III7-ii-♭II7-I', T_LINE, known, [78, 86], { was: 33 });
add('Tritone Tunnel', TR, T2, ONE_BAR, [60, 68, 76, 84, 92, 100], { repeats: 2, was: 34 });
add('Tritone Tunnel', TR, T2, PUSHED, [72, 80, 88, 96, 104], { repeats: 2, was: 35 });
byName('Tritone Tunnel', TR, T2, 36, { repeats: 2 }, [56, 64, 72, 80, 88, 96]);
add('Ahead of the Band', NS, S3, ANTICIPATED, [80, 88, 96, 104, 112, 120, 128, 136, 144], { repeats: 2, grace: 0.32, was: 39 });
byName('Ahead of the Band', NS, S3, 40, { repeats: 2 }, [56, 64, 72, 80, 88, 96]);
add('Ahead of the Band', NS, S3, PUSHED, [72, 80, 88, 96, 104], { repeats: 2, ...SHUFFLED, was: 43 });

export const LEVELS = rungs;

// Saved levels from the ladder before the big slow-downs (v5): its tempos,
// group by group ([shows chord names?, ...bpms]); the groups are the same.
const V5 = [[0,76,82,88], [0,80,86,92], [0,80,86,92,98], [0,80,86,92,98,104], [0,88,94,100], [0,84,90,96,102], [1,84,92], [0,90,96,102], [0,92,98,104,110], [1,84,92], [1,80], [1,80,88], [0,80,88,96], [0,84,92], [0,86,94,102], [0,92,100], [1,84,92], [1,80], [1,80,88], [0,84,92,100], [0,88,96,104], [0,94,102], [1,84,92], [1,80], [1,80,88], [0,84,92,100], [0,88], [0,88,96,104], [0,96,104], [1,84,92], [1,80], [1,80,88], [0,84,92], [0,88], [0,88,96,104], [0,96,104], [1,84,92], [1,80], [1,80,88,96], [0,96,102,108,114,120,128,136,144], [1,84,92], [1,80], [1,80,88,96], [1,92,100,108]];
const v5 = V5.flatMap(([names, ...bpms], group) => bpms.map(bpm => ({ names, bpm, group })));
// v4 had no chord-name rungs
export const fromV4 = i => v5.indexOf(v5.filter(l => !l.names)[i]);
// Where that was on the next one (v6): its group, at the tempo you had or
// just below
export function fromV5(i) {
  const at = v5[Math.max(0, Math.min(v5.length - 1, i))];
  return place(v6.map((l, k) => ({ ...l, k })).filter(l => l.group === at.group), at.bpm);
}
const place = (rungs, bpm) => (rungs.filter(l => l.bpm <= bpm).pop() || rungs[0]).k;

// The ladder before new chords came one at a time (v6): tempos by group
const V6 = [[76,82,88],[80,86,92],[60,68,76,84,92],[80,86,92,98,104],[76,84,92,100],[60,68,76,84,92,100],[72,80,88],[72,80,88,96],[72,80,88,96,104],[72,80,88],[80],[56,64,72,80,88],[80,88,96],[84,92],[60,68,76,84,92,100],[72,80,88,96],[72,80,88],[80],[56,64,72,80,88],[84,92,100],[64,72,80,88,96,104],[72,80,88,96,104],[72,80,88],[80],[56,64,72,80,88],[84,92,100],[88],[60,68,76,84,92,100],[72,80,88,96,104],[72,80,88],[80],[56,64,72,80,88],[84,92],[88],[60,68,76,84,92,100],[72,80,88,96,104],[72,80,88],[80],[56,64,72,80,88,96],[80,88,96,104,112,120,128,136,144],[72,80,88],[80],[56,64,72,80,88,96],[72,80,88,96,104]];
const v6 = V6.flatMap((bpms, group) => bpms.map(bpm => ({ bpm, group })));
export function fromV6(i) {
  const at = v6[Math.max(0, Math.min(v6.length - 1, i))];
  return place(LEVELS.map((l, k) => ({ ...l, k })).filter(l => l.was === at.group), at.bpm);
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
  if (up && b.news && a.group !== b.group) return `New: ${b.news}. The rest you know.`;
  if (a.lanes.join() !== b.lanes.join()) {
    const label = d => (b.labels && b.labels[d]) || laneName(d);
    const added = b.lanes.filter(d => !a.lanes.includes(d)).map(label);
    return up ? `New lanes: ${added.join(', ')} — more progressions. Tempo ${b.bpm}.` : `Fewer lanes for a bit · ${b.bpm} bpm`;
  }
  if (!up && a.news && a.group !== b.group) return `Without the newcomer for a bit · ${b.bpm} bpm`;
  if (a.barsPerChord !== b.barsPerChord) {
    return up ? `One chord per bar now — nice and slow, ${b.bpm} bpm.` : `Two bars per chord again · ${b.bpm} bpm`;
  }
  if (a.lead !== b.lead) {
    return up ? `The piano now plays each chord ${leadWords(b.lead)} — tempo eased back to ${b.bpm}.`
      : `More time to listen: chords come ${leadWords(b.lead)} · ${b.bpm} bpm`;
  }
  return up ? `A little faster: ${b.bpm} bpm` : `Easing off a little: ${b.bpm} bpm`;
}
