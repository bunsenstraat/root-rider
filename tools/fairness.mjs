// How fair is each stage? Simulates a player with a good ear and no
// foresight: they move to the right lane R seconds after the piano calls a
// chord. Prints, per stage, how many chords that player gets on time,
// late (inside the grace window) or misses, for a few reaction times.
//
//   node tools/fairness.mjs
import { Song } from '../js/song.js';
import { STAGES } from '../js/stages.js';

let seed = 42;
const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

console.log('stage                 bpm      R=0.30s           R=0.45s           R=0.60s');
STAGES.forEach((st, i) => {
  const song = new Song({ startStage: i, rng, stages: STAGES.map((s, j) => (j === i ? { ...s, gates: null } : s)) });
  song.ensure(64 * 4);
  const gates = song.gates.filter(g => !g.free && g.beat < 60 * 4);
  const cols = [0.3, 0.45, 0.6].map(R => {
    let hit = 0, late = 0, miss = 0;
    for (const g of gates) {
      const move = song.timeOf(g.call) + R, at = song.timeOf(g.beat);
      const grace = Math.min(0.75 * song.spbAt(g.beat), st.grace || 0.2);
      if (move <= at) hit++; else if (move <= at + grace) late++; else miss++;
    }
    const n = gates.length, p = x => String(Math.round(100 * x / n)).padStart(3);
    return `${p(hit)}/${p(late)}/${p(miss)} %`;
  });
  const bpms = `${st.bpm}${st.ramp ? '+' : ''}`;
  console.log(`${(i + 1 + ' ' + st.name).padEnd(22)}${bpms.padEnd(9)}${cols.join('   ')}`);
});
console.log('\n(on time / late / miss, for a player who only reacts)');
