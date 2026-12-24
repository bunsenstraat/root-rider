// Root Rider — grooves: what the drums, the bass and the piano's rhythm do in
// each style. A style gem (EFFECTS in song.js) switches between them; the
// chords and the tempo stay. Data and pure functions, no audio.
//
//   eighth  where the "and" of a beat falls: 2/3 swung, 1/2 straight
//   touch   how firmly the piano plays, against swing
//   ghost   how often the bass skips a muted note in before the next one
//   comp    (bar number) → the piano's hits in a bar [beat, touch], at least
//           a beat apart; a new chord's own hit comes on top
//   bass    (bar of this chord, called, bpm) → [beat, step] in a bar. Steps are
//           played only while you're in the chord's own lane; in any other
//           you hear that lane's root, so you can always tell. `called`: the
//           piano is already on the next chord. They never lead to the next
//           root: that would give it away.
//   drums   (beat number, hit, { pocket, rng, bpm }); hit(name, offset in
//           beats, level, pan)
//   guitar  sixteenths over a bar, if there's one (conductor.js)
//   tempo   (level's bpm) → its own, if it can't do without
//   bpm     [slowest, fastest] it feels good at

const SWUNG = 2 / 3, LAZY = 0.58, STREET = 0.6;
export const TWO_IN_ONE = 88; // disco: below this tempo the band feels two beats in each one

export const GROOVES = {
  // A light two-feel: ride with the swung skip, hi-hat foot on 2 and 4, a
  // feathered kick, the odd snare comment
  swing: {
    eighth: SWUNG, touch: 1, ghost: 0.12,
    comp: () => [[0, 0.62], [1 + SWUNG, 0.5]],
    bass: () => [[0, 'root'], [2, 'root']],
    drums(n, hit, { pocket, rng }) {
      const b = n % 4;
      hit('ride', 0, b % 2 ? 0.5 : 0.38, 0.25);
      if (b % 2) { hit('ride', SWUNG, 0.28, 0.25); hit('chick', 0, 0.45, 0.3); }
      hit('kick', 0, b === 0 ? 0.55 : 0.3);
      if (pocket) { hit('chick', SWUNG, 0.22, -0.3); if (b % 2) hit('snare', 0, 0.16, 0.1); }
      if (b === 3 && rng() < 0.3) hit('snare', SWUNG, 0.18, -0.15);
      if (b === 1 && rng() < 0.12) hit('snare', SWUNG, 0.14, -0.15);
    },
  },

  // In four: the bass walks up the chord and back down, the ride digs in
  walk: {
    eighth: SWUNG, touch: 0.95, ghost: 0.22,
    comp: () => [[0, 0.55], [1 + SWUNG, 0.5]],
    bass: (bar, called) => (called ? [[0, 'root'], [1, 'low5'], [2, 'root'], [3, 'low5']]
      : bar % 2 ? [[0, 'octave'], [1, 'seventh'], [2, 'fifth'], [3, 'third']]
        : [[0, 'root'], [1, 'third'], [2, 'fifth'], [3, 'seventh']]),
    drums(n, hit, { pocket, rng }) {
      const b = n % 4;
      hit('ride', 0, b % 2 ? 0.58 : 0.46, 0.25);
      if (b % 2) { hit('ride', SWUNG, 0.36, 0.25); hit('chick', 0, 0.55, 0.3); }
      hit('kick', 0, b === 0 ? 0.36 : 0.27);
      if (b === 0 && rng() < 0.35) hit('snare', SWUNG, 0.15, -0.15);
      if (b === 3 && rng() < 0.4) hit('snare', SWUNG, 0.22, -0.15);
      if (pocket) { if (b % 2) hit('rim', 0, 0.26, -0.2); else hit('ride', SWUNG, 0.2, 0.25); }
    },
  },

  // Straight eighths on a shaker, the kick with the bass, the two-bar clave
  // on the rim
  bossa: {
    eighth: 1 / 2, touch: 1,
    comp: () => [[0, 0.62], [1.5, 0.5], [3, 0.45]],
    bass: () => [[0, 'root'], [1.5, 'root'], [2, 'root'], [3.5, 'root']],
    drums(n, hit, { pocket }) {
      const b = n % 4;
      hit('shaker', 0, b % 2 ? 0.42 : 0.3, 0.3);
      hit('shaker', 1 / 2, 0.2, 0.3);
      if (b % 2 === 0) hit('kick', 0, 0.5); else hit('kick', 1 / 2, 0.34);
      for (const c of [0, 1.5, 3, 5, 6.5]) if (Math.floor(c) === n % 8) hit('rim', c % 1, 0.42, -0.25);
      if (pocket && b === 3) hit('rideBell', 0, 0.2, 0.3);
    },
  },

  // Everything at twice the speed of the beat: sixteenths on the shaker, the
  // big drum answering on 2 and 4, a chattering tamborim
  samba: {
    eighth: 1 / 2, touch: 1, bpm: [66, 112],
    comp: bar => (bar % 2 ? [[0.5, 0.55], [1.5, 0.5], [3, 0.5]] : [[0, 0.62], [1.5, 0.5], [2.5, 0.55]]),
    bass: () => [[0, 'root'], [0.75, 'root'], [2, 'low5'], [2.75, 'low5']],
    drums(n, hit, { pocket }) {
      const b = n % 4;
      [0.34, 0.15, 0.2, 0.3].forEach((v, k) => hit('shaker', k / 4, v, 0.3));
      if (b % 2) hit('surdo', 0, 0.44); else { hit('kick', 0, 0.36); hit('surdo', 3 / 4, 0.2); }
      const TAMBORIM = 'x.x.xx.x.x.xx.x.';
      for (let k = 0; k < 4; k++) if (TAMBORIM[b * 4 + k] === 'x') hit('tamborim', k / 4, k ? 0.17 : 0.24, -0.35);
      if (pocket) { hit('chick', 1 / 2, 0.3, 0.15); if (b === 0) hit('rideBell', 0, 0.2, 0.3); }
    },
  },

  // New Orleans second line: a street parade, somewhere between straight and
  // swung. The snare chatters with its accents on the clave (3, then 2), and
  // the bass drum lands on the last beat of every other bar: the big four.
  parade: {
    eighth: STREET, touch: 1.02, ghost: 0.15, bpm: [72, 144],
    comp: bar => (bar % 2 ? [[1, 0.55], [2, 0.55]] : [[0, 0.62], [1 + STREET, 0.52], [3, 0.55]]),
    bass: (bar, called) => (called ? [[0, 'root'], [1 + STREET, 'root'], [3, 'low5']]
      : [[0, 'root'], [1 + STREET, 'third'], [3, 'fifth']]),
    drums(n, hit, { pocket, rng }) {
      const b = n % 8, big = b === 7;
      if (b % 4 === 0) hit('kick', 0, 0.46);
      if (b % 4 === 1) hit('kick', STREET, 0.36);
      if (b === 3) hit('kick', 0, 0.36);
      if (big) { hit('surdo', 0, 0.5); hit('kick', 0, 0.5); }
      const clave = [0, 3, 5, 6].includes(b);
      hit('snare', 0, clave ? 0.27 : 0.11, 0.1);
      hit('snare', STREET, b === 1 ? 0.25 : 0.09, 0.1);
      if (b === 2 || b === 6 || rng() < 0.2) hit('snare', 0.82, 0.08, 0.1); // the drag
      if (b % 2) hit('tambourine', 0, 0.26, -0.3);
      hit('tambourine', STREET, 0.1, -0.3);
      if (pocket) { hit('rideBell', b % 2 ? STREET : 0, 0.17, 0.3); if (big) hit('crash', 0, 0.12, 0.3); }
    },
  },

  // Disco, seventies style: four on the floor, open hats in between, claps,
  // a bass that dances around the beat and a scratching guitar. It only works
  // around 110 to 130, so it brings its own tempo. Most levels are slower than
  // that: there the band feels two beats in each of yours, and the chords
  // come a little slower, not faster.
  disco: {
    eighth: 1 / 2, touch: 0.95, bpm: [50, 148],
    tempo: bpm => (bpm < TWO_IN_ONE ? Math.max(57, Math.min(64, bpm)) : Math.max(Math.min(bpm, 124), Math.min(bpm * 1.12, 114))),
    comp: () => [[0, 0.62], [2.5, 0.5]],
    bass(bar, called, bpm) {
      const line = called ? [[0, 'root'], [0.75, 'root'], [1.5, 'octave'], [2, 'root'], [2.75, 'root'], [3.5, 'octave']]
        : [[0, 'root'], [0.75, 'root'], [1.5, 'octave'], [2, 'root'], [2.75, 'fifth'], [3.5, 'octave']];
      if (bpm >= TWO_IN_ONE) return line;
      const answer = called ? line : [[0, 'root'], [0.75, 'octave'], [1.5, 'seventh'], [2, 'fifth'], [2.75, 'third'], [3.5, 'octave']];
      return [...line, ...answer.map(([at, x]) => [at + 4, x])].map(([at, x]) => [at / 2, x]);
    },
    // Sixteenths over a bar of the dance: X the chord, x a muted scratch
    guitar: 'x.XxX.xXx.XxXxX.',
    drums(n, hit, { pocket, bpm }) {
      const k = bpm < TWO_IN_ONE ? 2 : 1;
      for (let i = 0; i < k; i++) {
        const b = (n * k + i) % 4, at = x => (i + x) / k;
        hit('kick', at(0), 0.56);
        if (b % 2) { hit('clap', at(0), 0.3, -0.1); hit('snare', at(0), 0.14); }
        hit('hat', at(0), 0.1, 0.25); hit('hat', at(1 / 4), 0.08, 0.25); hit('hat', at(3 / 4), 0.11, 0.25);
        hit('openHat', at(1 / 2), 0.2, 0.25);
        if (pocket) { hit('tambourine', at(1 / 2), 0.18, -0.3); if (b === 3) hit('tomHi', at(3 / 4), 0.22, -0.2); }
      }
    },
  },

  // A dusty, lazy beat. Above 104 the backbeat goes to half time, or it
  // stops being lazy
  lofi: {
    eighth: LAZY, touch: 0.8,
    comp: () => [[0, 0.6], [2 + LAZY, 0.5]],
    bass: () => [[0, 'root'], [2 + LAZY, 'root']],
    drums(n, hit, { pocket, bpm }) {
      const b = n % 4;
      hit('crackle', 0, 0.07);
      hit('hat', 0, b % 2 ? 0.2 : 0.26, 0.2);
      hit('hat', LAZY, 0.13, 0.2);
      if (b === 0) hit('kick', 0, 0.7);
      if (b === 2) hit('kick', LAZY, 0.5);
      if (bpm > 104 ? b === 2 : b % 2) hit('dust', 0.03, 0.4); // a hair late
      if (pocket) { if (b === 1) hit('kick', LAZY, 0.36); if (b === 3) hit('hat', 0.8, 0.12, 0.2); }
    },
  },
};
export const grooveOf = effect => GROOVES[effect] || GROOVES.swing;

// What the energy (energy.js) adds on top of any groove.
//   fill     null, 'small' (a new progression is coming) or 'big' (a new key:
//            HOME comes next, nothing to listen for)
//   fillBeat the beat of the bar a small fill goes on: never the one where
//            the piano calls the chord
//   landing  this beat is the first of a new 'phrase' or 'key'
//   up       the energy has just gone up a tier
export function energise(n, hit, { tier, eighth, fill = null, fillBeat = 3, landing = null, up = false, rng }) {
  const b = n % 4;
  if (tier >= 3 && b % 2) hit('snap', 0, 0.3, -0.3);
  if (tier >= 4 && b % 2 === 0) hit('chick', eighth, 0.24, 0.3);
  if (landing === 'key' && tier >= 3) hit('crash', 0, 0.3, -0.3);
  else if (landing === 'phrase' && tier >= 4) hit('crash', 0, 0.2, 0.35);
  else if (up) hit('crash', 0, 0.2, -0.3);

  // Fills: triplets in swing, sixteenths when it's straight
  const grid = eighth > 0.6 ? [0, 1 / 3, 2 / 3] : [0, 1 / 4, 1 / 2, 3 / 4];
  const loud = tier >= 4 ? 1 : 0.8;
  const roll = drums => grid.forEach((at, k) => { const d = drums[k % drums.length]; if (d) hit(d, at, (0.2 + 0.05 * k) * loud, k % 2 ? 0.2 : -0.2); });
  if (fill === 'big' && tier >= 2) {
    if (b === 2 && tier >= 3) roll(['snare', 'snare', 'tomHi', 'tomHi']);
    if (b === 3) roll(['tomHi', 'tomLo', 'tomLo', 'snare']);
  } else if (fill === 'small' && tier >= 3 && b === fillBeat) {
    roll([['snare', 'tomHi', 'tomLo', 'tomLo'], ['snare', null, 'snare', 'snare'], [null, 'tomHi', 'tomLo', 'snare']][Math.floor(rng() * 3)]);
  }
}

// A step of the bass line, in semitones above the chord's root
export function stepOf(name, [t3, t5, t7]) {
  return { root: 0, third: t3, fifth: t5, seventh: t7, octave: 12, low5: t5 - 12 }[name];
}
