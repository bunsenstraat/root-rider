// Print the planned A/B/C voicings for every progression (in C), with total
// upper-voice motion and any ♭7th that fails to resolve down by step.
//   node tools/voicings.mjs
import { planPositions, PROGRESSIONS, MINOR_PROGS, CHORD_TONES, pc, spellChordNote, romanFor } from '../js/theory.js';

// Octave of a spelled note (C♭4 is the B below C4's neighbour, B♯3 is C4)
const oct = (n, name) => Math.floor(n / 12) - 1 + (name.startsWith('C♭') ? 1 : name.startsWith('B♯') ? -1 : 0);
let bad = 0;
for (const name of Object.keys(PROGRESSIONS)) {
  const ch = PROGRESSIONS[name].map(([d, q]) => ({ pc: d, quality: q }));
  const v = planPositions(ch);
  let m = 0;
  const notes = [];
  for (let i = 1; i < v.length; i++) {
    m += v[i].upper.reduce((s, n, k) => s + Math.abs(n - v[i - 1].upper[k]), 0);
    if ([5, 7].includes(pc(ch[i].pc - ch[i - 1].pc)) && CHORD_TONES[ch[i - 1].quality][2] === 10) {
      const t7 = pc(ch[i - 1].pc + 10);
      const k = v[i - 1].upper.findIndex(n => pc(n) === t7);
      const d = v[i].upper[k] - v[i - 1].upper[k];
      if (d !== -1 && d !== -2 && !v[i].upper.some(n => [1, 2].includes(v[i - 1].upper[k] - n))) { notes.push(`♭7 unresolved (${d > 0 ? '+' : ''}${d})`); bad++; }
    }
  }
  const minor = MINOR_PROGS.has(name);
  const nm = (n, i) => { const s = spellChordNote(0, PROGRESSIONS[name][i][0], n, minor, PROGRESSIONS[name][i][1]); return s + oct(n, s); };
  console.log((name + (minor ? ' (C minor)' : '')).padEnd(40), v.map((x, i) => `${romanFor(...PROGRESSIONS[name][i])} ${x.form} ${nm(x.root, i)}|${x.upper.map(n => nm(n, i)).join(' ')}`).join(' → '), ` motion ${m}`, notes.join(' '));
}
console.log(`\nunresolved ♭7ths: ${bad}`);
