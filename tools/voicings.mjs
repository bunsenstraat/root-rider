// Print the planned A/B/C voicings for every progression (in C), with total
// upper-voice motion and any ♭7th that fails to resolve down by step.
//   node tools/voicings.mjs
import { planPositions, PROGRESSIONS, KEY_NAMES, CHORD_TONES, pc } from '../js/theory.js';

const nm = n => KEY_NAMES[n % 12] + (Math.floor(n / 12) - 1);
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
      if (d !== -1 && d !== -2) { notes.push(`♭7 ${nm(v[i - 1].upper[k])}→${nm(v[i].upper[k])}`); bad++; }
    }
  }
  console.log(name.padEnd(24), v.map(x => `${x.form} ${nm(x.root)}|${x.upper.map(nm).join(' ')}`).join(' → '), ` motion ${m}`, notes.join(' '));
}
console.log(`\nunresolved ♭7ths: ${bad}`);
