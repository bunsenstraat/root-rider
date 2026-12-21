// Run: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Song } from '../js/song.js';
import { STAGES } from '../js/stages.js';
import { planRootless, ROOTLESS, planPositions, PROGRESSIONS, CHORD_TONES, pc } from '../js/theory.js';

function seeded(seed) { return () => ((seed = (seed * 16807) % 2147483647) / 2147483647); }

test('gates sit on downbeats, in order, with calls before them', () => {
  for (let st = 0; st < STAGES.length; st++) {
    const s = new Song({ startStage: st, rng: seeded(7 + st) });
    s.ensure(400);
    let prev = -Infinity;
    for (const g of s.gates) {
      assert.ok(g.beat > prev, 'gates increase');
      assert.equal(g.beat % 4, 0, `gate on a downbeat (stage ${st}, beat ${g.beat})`);
      assert.ok(g.call <= g.beat);
      if (g.end !== null) assert.ok(g.end > g.beat, 'bass gets some time');
      assert.ok(g.lanes.includes(g.deg), 'root is a lane');
      prev = g.beat;
    }
    assert.ok(s.gates[0].free && s.gates[0].deg === 0, 'starts at home');
  }
});

test('comp and bass events are time-ordered and never overlap a chord change', () => {
  const s = new Song({ startStage: 0, rng: seeded(3) });
  s.ensure(600);
  for (const arr of [s.comp, s.bass]) for (let i = 1; i < arr.length; i++) assert.ok(arr[i].beat >= arr[i - 1].beat);
  for (const b of s.bass) {
    assert.equal(b.beat % 2, 0, 'bass on beats 1 and 3');
    assert.ok(b.beat + b.dur <= b.owner.nextBeat + 1e-9, 'bass stops by the next gate');
  }
  // Never silent: from the first gate on, a bass note on every 1 and 3
  const beats = new Set(s.bass.map(b => b.beat));
  for (let b = 4; b < 500; b += 2) assert.ok(beats.has(b), `bass on beat ${b}`);
});

test('stages advance after their gate count, starting with a home chord in a new key', () => {
  const s = new Song({ startStage: 0, rng: seeded(11) });
  s.ensure(2000);
  const starts = s.gates.filter(g => g.stageStart);
  assert.deepEqual(starts.map(g => g.stage), [0, 1, 2, 3, 4]);
  for (const g of starts) assert.ok(g.free);
  const stage0 = s.gates.filter(g => g.stage === 0 && !g.free).length;
  assert.ok(stage0 >= STAGES[0].gates && stage0 < STAGES[0].gates + 5);
});

test('tempo map round-trips and ramps', () => {
  const s = new Song({ startStage: 4, rng: seeded(5) });
  s.ensure(500);
  for (const b of [0, 3.5, 17, 64, 123.25, 400]) assert.ok(Math.abs(s.beatAt(s.timeOf(b)) - b) < 1e-9);
  assert.ok(s.spbAt(400) < s.spbAt(10), 'speeds up');
  assert.ok(60 / s.spbAt(1e6) <= STAGES[4].maxBpm + 1e-9);
});

test('rootless hard mode: no root, in range, smooth, ii-V-I guide tones resolve', () => {
  for (let key = 0; key < 12; key++) {
    const ch = PROGRESSIONS['ii-V-I'].map(([d, q]) => ({ pc: pc(key + d), quality: q }));
    const v = planRootless(ch);
    v.forEach((x, i) => {
      assert.equal(x.upper.length, 4);
      assert.ok(x.upper[0] >= 50 && x.upper[3] <= 79);
      assert.ok(!x.upper.some(n => pc(n) === ch[i].pc), 'no root in the piano');
      if (i) {
        assert.notEqual(x.form, v[i - 1].form, 'alternate on a 4th');
        const moved = x.upper.reduce((s, n, k) => s + Math.abs(n - v[i - 1].upper[k]), 0);
        assert.ok(moved <= 12, `smooth: moved ${moved}`);
        const k = v[i - 1].upper.findIndex(n => pc(n) === pc(ch[i - 1].pc + 10));
        const d = x.upper[k] - v[i - 1].upper[k];
        assert.ok(d === -1 || d === -2, `key ${key}: ♭7 resolves down (${d})`);
      }
    });
  }
  assert.ok(Object.keys(ROOTLESS).length >= 4);
});

test('later stages play each progression twice, in the same key', () => {
  const s = new Song({ startStage: 3, rng: seeded(21) });
  s.ensure(400);
  const ph = s.phrases;
  for (let i = 0; i + 1 < ph.length; i += 2) {
    assert.ok(!ph[i].repeat && ph[i].willRepeat, `phrase ${i} is a first pass`);
    assert.ok(ph[i + 1].repeat && ph[i + 1].name === ph[i].name && ph[i + 1].key === ph[i].key);
  }
});

test('a progression heard for the first time is called at least two beats early', () => {
  const s = new Song({ startStage: 4, rng: seeded(9) });
  s.ensure(400);
  for (const p of s.phrases) {
    const first = p.gates.find(g => !g.free);
    const lead = first.beat - first.call;
    if (p.repeat) assert.ok(Math.abs(lead - 1 / 3) < 1e-9);
    else assert.ok(lead >= 2, `fresh progression lead ${lead}`);
    for (const g of p.gates.filter(x => !x.free && x !== first)) assert.ok(Math.abs(g.beat - g.call - 1 / 3) < 1e-9);
  }
});

test('the tutorial script plays as written, in C, then ends', async () => {
  const { TUTORIAL_STAGE, tutorialScript } = await import('../js/tutorial.js');
  const s = new Song({ stages: [TUTORIAL_STAGE], script: tutorialScript('') });
  s.ensure(200);
  const g = s.gates;
  assert.deepEqual(g.slice(0, 4).map(x => [x.deg, x.tut]), [[0, 'auto'], [5, 'auto'], [7, 'wrong'], [0, 'auto']]);
  assert.ok(g.slice(0, 14).every(x => x.key === 0), 'all in C');
  assert.equal(g.filter(x => x.tutEnd).length, 1);
  assert.equal(g.findIndex(x => x.tutEnd), 14, 'ends after 1 home + 14 chords');
  assert.ok(g[0].caption && g[4].tut === 'guided' && g[4].caption);
});

test('piano comps in swing time: hits on beats or swung eighths only', () => {
  for (let st = 0; st < STAGES.length; st++) {
    const s = new Song({ startStage: st, rng: seeded(31 + st) });
    s.ensure(300);
    for (const c of s.comp) {
      const frac = ((c.beat % 1) + 1) % 1;
      assert.ok(frac < 1e-9 || Math.abs(frac - 2 / 3) < 1e-9, `stage ${st}: hit at ${c.beat}`);
    }
  }
});

test('A/B/C positions: in range, alternate on 4ths, ii-V-I guide tones resolve', () => {
  for (const [name, prog] of Object.entries(PROGRESSIONS)) {
    for (let key = 0; key < 12; key++) {
      const ch = prog.map(([d, q]) => ({ pc: pc(key + d), quality: q }));
      const v = planPositions(ch);
      v.forEach((x, i) => {
        assert.ok(x.root >= 38 && x.root <= 56 && x.upper[0] >= 48 && x.upper[2] <= 79, `${name} in ${key}: range`);
        assert.equal(pc(x.root), ch[i].pc, 'root is the root');
        if (i && [5, 7].includes(pc(ch[i].pc - ch[i - 1].pc))) assert.notEqual(x.form, v[i - 1].form, `${name}: alternate on a 4th`);
      });
    }
  }
  for (let key = 0; key < 12; key++) {
    const ch = PROGRESSIONS['ii-V-I'].map(([d, q]) => ({ pc: pc(key + d), quality: q }));
    const v = planPositions(ch);
    for (let i = 1; i < 3; i++) {
      const t7 = pc(ch[i - 1].pc + 10);
      const k = v[i - 1].upper.findIndex(n => pc(n) === t7);
      const d = v[i].upper[k] - v[i - 1].upper[k];
      assert.ok(d === -1 || d === -2, `ii-V-I in ${key}: ♭7 resolves down (${d})`);
    }
  }
});

test('hard mode: the piano never plays the root', () => {
  for (let st = 0; st < STAGES.length; st++) {
    const s = new Song({ startStage: st, rng: seeded(50 + st), rootless: true });
    s.ensure(300);
    for (const g of s.gates) {
      assert.equal(g.notes.length, 4);
      assert.ok(!g.notes.some(n => pc(n) === pc(g.key + g.deg)), `stage ${st}: ${g.symbol} has no root`);
    }
  }
  const normal = new Song({ startStage: 1, rng: seeded(3) });
  normal.ensure(100);
  assert.ok(normal.gates.every(g => pc(g.notes[0]) === pc(g.key + g.deg)), 'positions: root in the left hand');
});
