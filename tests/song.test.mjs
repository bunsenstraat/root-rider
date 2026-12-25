// Run: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Song } from '../js/song.js';
import { STAGES, LEVELS, describeStep, fromV4, fromV5, fromV6 } from '../js/stages.js';
const firstRung = pred => LEVELS.findIndex(pred);
import { planRootless, planPositions, PROGRESSIONS, CHORD_TONES, pc, chordSymbol, spellChordNote } from '../js/theory.js';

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
      assert.ok(g.lanes.includes(g.lane), 'its lane is on the road');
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
    if (!b.walkOnly) assert.equal(b.beat % 2, 0, 'the relaxed bass on beats 1 and 3');
    assert.ok(b.beat + b.dur <= b.owner.nextBeat + 1e-9, 'bass stops by the next gate');
  }
  // Never silent: from the first gate on, a bass note on every 1 and 3
  const beats = new Set(s.bass.map(b => b.beat));
  for (let b = 4; b < 500; b += 2) assert.ok(beats.has(b), `bass on beat ${b}`);
});



test('rootless hard mode: the A/B/C upper voices, without the root', () => {
  for (const [name, prog] of Object.entries(PROGRESSIONS)) for (let key = 0; key < 12; key++) {
    const ch = prog.map(([d, q]) => ({ pc: pc(key + d), quality: q }));
    const withRoot = planPositions(ch), rootless = planRootless(ch);
    rootless.forEach((x, i) => {
      assert.equal(x.root, null);
      assert.deepEqual(x.upper, withRoot[i].upper, `${name}: same upper voices as normal mode`);
      assert.ok(!x.upper.some(n => pc(n) === ch[i].pc), `${name}: no root`);
      // 3rd, 5th and 7th (or 6th) only — no 9ths or 13ths
      const tones = new Set(CHORD_TONES[ch[i].quality].map(t => pc(t)));
      assert.ok(x.upper.every(n => tones.has(pc(n - ch[i].pc))), `${name}: chord tones only`);
    });
  }
});

test('later stages play each progression twice, in the same key', () => {
  const s = new Song({ startStage: firstRung(l => l.repeats === 2), rng: seeded(21) });
  s.ensure(400);
  const ph = s.phrases;
  for (let i = 0; i + 1 < ph.length; i += 2) {
    assert.ok(!ph[i].repeat && ph[i].willRepeat, `phrase ${i} is a first pass`);
    assert.ok(ph[i + 1].repeat && ph[i + 1].name === ph[i].name && ph[i + 1].key === ph[i].key);
  }
});

test('a progression heard for the first time is called at least two beats early', () => {
  const s = new Song({ startStage: firstRung(l => l.lead < 1), rng: seeded(9) });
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
      const k = v[i - 1].upper.findIndex(n => pc(n) === t7), from = v[i - 1].upper[k];
      const down = n => n - from === -1 || n - from === -2;
      assert.ok(v[i].upper.some(down), `ii-V-I in ${key}: ♭7 resolves down`);
      if (k === 2) assert.ok(down(v[i].upper[2]), `ii-V-I in ${key}: on top, in its own voice`);
      assert.ok(v[i].upper.every((n, j) => Math.abs(n - v[i - 1].upper[j]) <= 4), `ii-V-I in ${key}: no leaps`);
    }
  }
});

test('hard mode: the piano never plays the root', () => {
  for (let st = 0; st < STAGES.length; st++) {
    const s = new Song({ startStage: st, rng: seeded(50 + st), rootless: true });
    s.ensure(300);
    for (const g of s.gates) {
      assert.equal(g.notes.length, 3);
      assert.ok(!g.notes.some(n => pc(n) === pc(g.key + g.deg)), `stage ${st}: ${g.symbol} has no root`);
    }
  }
  const normal = new Song({ startStage: 1, rng: seeded(3) });
  normal.ensure(100);
  assert.ok(normal.gates.every(g => pc(g.notes[0]) === pc(g.key + g.deg)), 'positions: root in the left hand');
});

test('the ladder: small steps, one thing at a time', () => {
  for (let i = 1; i < LEVELS.length; i++) {
    const a = LEVELS[i - 1], b = LEVELS[i];
    const changed = ['barsPerChord', 'lead', 'section'].filter(k => a[k] !== b[k]);
    if (a.lanes.join() !== b.lanes.join()) changed.push('lanes');
    if (a.labelMode !== b.labelMode) changed.push('labelMode');
    if (b.news && a.group !== b.group) changed.push('chords');
    if (!changed.length) assert.ok(b.bpm > a.bpm && b.bpm - a.bpm <= 8, `rung ${i}: tempo step ${a.bpm}→${b.bpm}`);
    else assert.ok(b.bpm <= a.bpm, `rung ${i}: harder structure comes with the tempo eased back (${a.bpm}→${b.bpm})`);
    assert.ok(describeStep(i - 1, i).length > 5 && describeStep(i, i - 1).length > 5);
  }
});

test('changing level mid-ride: up and down, tempo follows, chords never swallowed', () => {
  const s = new Song({ startStage: 0, rng: seeded(77) });
  const path = [0, 3, 6, 10, 5, 12, 8, 2, 20, 30, 18];
  let beat = 0;
  for (const lv of path) {
    s.setLevel(lv);
    beat += 40;
    s.ensure(beat);
  }
  s.ensure(beat + 60);
  for (const g of s.gates) {
    if (g.end !== null) assert.ok(g.end - g.beat >= 2 - 1e-9, `chord at ${g.beat} keeps two beats (end ${g.end})`);
    assert.ok(g.lanes.includes(g.lane));
  }
  for (let i = 1; i < s.gates.length; i++) assert.ok(s.gates[i].beat > s.gates[i - 1].beat);
  for (let i = 1; i < s.gates.length; i++) {
    const g = s.gates[i];
    if (g.end !== null) assert.ok(s.comp.some(c => c.beat >= g.call - 1e-9 && c.beat < g.end), `chord ${i} is comped`);
  }
  // tempo map follows the rungs and round-trips
  for (const b of [0, 13.5, 99, 250, 420]) assert.ok(Math.abs(s.beatAt(s.timeOf(b)) - b) < 1e-9);
  const lastStage = s.gates[s.gates.length - 1].stage;
  assert.ok(Math.abs(60 / s.spbAt(s.gates[s.gates.length - 1].beat) - LEVELS[lastStage].bpm) < 1e-6);
  // a change of lanes starts a new key with HOME
  for (let i = 1; i < s.gates.length; i++) {
    const a = s.gates[i - 1], b = s.gates[i];
    if (a.lanes.join() !== b.lanes.join()) assert.ok(b.free && b.keyStart, `new lanes at gate ${i} start with HOME`);
  }
});

test('the coach is the bar: roots fill it, misses drain it, full is a level up', async () => {
  const { Game } = await import('../js/game.js');
  const start = firstRung(l => l.barsPerChord === 1);
  const song = new Song({ startStage: start, rng: seeded(4) }), events = [];
  const game = new Game({ song, conductor: { heardBeat: () => 0, onLaneChange() {} }, adaptive: true, onEvent: (t, d) => t === 'levelDecision' && events.push([d.from, d.to]) });
  const feed = (stage, ...results) => results.forEach(r => game.coach({ stage, deg: 0 }, r));
  const hits = n => Array(n).fill('hit');
  assert.equal(game.bar, 0);
  feed(start, ...hits(4));
  assert.equal(game.bar, 0.5, 'half full, half way');
  feed(start, 'miss');
  assert.equal(game.bar, 1 / 8);
  feed(start, 'late', 'near');
  assert.equal(game.bar, 2 / 8);
  feed(start, ...hits(5));
  assert.equal(game.target, start);
  feed(start, 'hit');
  assert.equal(game.target, start + 1);
  assert.equal(game.bar, 1, 'full until the new level arrives');
  feed(start, ...Array(8).fill('miss'));
  assert.equal(game.target, start + 1, 'chords from the old level don\'t count');
  game.stage = start + 1;
  assert.equal(game.bar, 0, 'and a fresh one');
  feed(start + 1, 'hit', 'miss', 'hit', 'miss', 'miss');
  assert.equal(game.target, start, '3 misses in 5: a level down');
  game.stage = start;
  assert.ok(game.bar > 0.2, 'not all the way back');
  feed(start, 'near', 'near', 'miss', 'near', 'near', 'near', 'near', 'near');
  assert.equal(game.target, start - 1, 'under 65 % over 8: a level down');
  assert.deepEqual(events, [[start, start + 1], [start + 1, start], [start, start - 1]]);
  // Two bars per chord: a shorter bar
  game.stage = start - 1; game.steps = 0;
  feed(start - 1, ...hits(6));
  assert.equal(game.target, start);
});

test('rewind: a level change replans only the unscheduled future', () => {
  const s = new Song({ startStage: 9, rng: seeded(12) });
  s.ensure(120);
  // pretend audio has been scheduled up to beat 40
  const compIdx = s.comp.findIndex(c => c.beat >= 40), bassIdx = s.bass.findIndex(b => b.beat >= 40);
  const keptComp = s.comp.slice(0, compIdx).map(c => c.beat + ':' + c.notes.join());
  const keptBass = s.bass.slice(0, bassIdx).map(b => b.beat);
  const dropped = s.rewind(41, compIdx, bassIdx);
  assert.ok(dropped > 0, 'something was replanned');
  s.setLevel(14);
  s.ensure(200);
  assert.deepEqual(s.comp.slice(0, compIdx).map(c => c.beat + ':' + c.notes.join()), keptComp, 'scheduled piano untouched');
  assert.deepEqual(s.bass.slice(0, bassIdx).map(b => b.beat), keptBass, 'scheduled bass untouched');
  const firstNew = s.gates.find(g => g.stage === 14);
  assert.ok(firstNew && firstNew.call >= 40, `new level starts soon after the scheduled part (gate ${firstNew && firstNew.beat})`);
  assert.ok(firstNew.beat <= 80, 'and not after a long wait');
  for (let i = 1; i < s.gates.length; i++) assert.ok(s.gates[i].beat > s.gates[i - 1].beat);
  for (const g of s.gates) if (g.end !== null) assert.ok(g.end - g.beat >= 2 - 1e-9);
  for (let b = 4; b < 190; b += 2) assert.ok(s.bass.some(x => x.beat === b), `bass on ${b}`);
  for (const b of [0, 50, 130]) assert.ok(Math.abs(s.beatAt(s.timeOf(b)) - b) < 1e-9);
});

test('notes are spelled by key and chord role', () => {
  const sp = (key, deg, notes) => notes.map(n => spellChordNote(key, deg, n)).join(' ');
  assert.equal(chordSymbol(4, 9, 'm7'), 'C♯-7');        // vi in E, not D♭-7
  assert.equal(sp(4, 9, [61, 64, 68, 71]), 'C♯ E G♯ B');
  assert.equal(sp(4, 7, [71, 69, 75, 78]), 'B A D♯ F♯'); // B7 in E
  assert.equal(chordSymbol(6, 5, 'Maj7'), 'C♭△7');     // IV in G♭
  assert.equal(sp(1, 7, [60, 65, 66, 70]), 'C F G♭ B♭'); // A♭13 rootless: 3rd, 13th, 7th, 9th
  assert.equal(chordSymbol(0, 2, 'm7'), 'D-7');
  // Every progression in every key: each note's letter is a chord-tone step
  for (const prog of Object.values(PROGRESSIONS)) for (let key = 0; key < 12; key++) {
    for (const [d, q] of prog) {
      const name = chordSymbol(key, d, q);
      assert.ok(!name.includes('𝄫') && !name.includes('𝄪'), `${name}: no double accidentals on roots`);
    }
  }
});

test('new sections: minor keys, borrowed chords, tritone subs', () => {
  const at = name => LEVELS.findIndex(l => l.section === name);
  for (const [section, check] of [
    ['Minor Avenue', g => g.minor && (g.free ? g.quality === 'm6' : true)],
    ['Side Streets', g => !g.minor],
    ['Tritone Tunnel', g => !g.minor],
    ['Detour Drive', g => !g.minor],
  ]) {
    const start = at(section);
    assert.ok(start > 0, section);
    for (let r = start; LEVELS[r] && LEVELS[r].section === section; r++) {
      const s = new Song({ startStage: r, rng: seeded(90 + r) });
      s.ensure(200);
      for (const g of s.gates) {
        assert.ok(g.lanes.includes(g.lane), `${section} rung ${r}: ${g.numeral} has a lane`);
        assert.ok(check(g), `${section}: ${g.symbol}`);
        assert.equal(g.laneLabels.length, g.lanes.length);
      }
    }
  }
  // Numerals and names
  const s = new Song({ startStage: at('Minor Avenue'), rng: seeded(5) });
  s.ensure(100);
  assert.equal(s.gates[0].numeral, 'i');
  assert.ok(/ minor$/.test(s.phrases[0].keyName));
  const t = new Song({ startStage: at('Tritone Tunnel'), rng: seeded(8) });
  t.ensure(400);
  assert.ok(t.gates.some(g => g.numeral === '♭II' && g.quality === '7'), 'a ♭II7 appears');
  assert.equal(chordSymbol(0, 1, '7'), 'D♭7');
  assert.equal(chordSymbol(7, 3, '7'), 'B♭7');            // ♭III7 in G
  assert.equal(chordSymbol(6, 10, '7'), 'E7');            // ♭VII7 in G♭, not F♭7
  assert.equal(chordSymbol(1, 2, 'm7b5', true), 'D♯ø7');  // iiø in C♯ minor
});

test('secondary dominants: named by function, before the tritone subs', async () => {
  const { secondaryOf } = await import('../js/theory.js');
  assert.equal(secondaryOf(9, '7'), 'V/ii');
  assert.equal(secondaryOf(2, '7'), 'V/V');
  assert.equal(secondaryOf(4, '7alt'), 'V/vi');
  assert.equal(secondaryOf(0, '7'), 'V/IV');
  assert.equal(secondaryOf(7, '7'), null, 'V7 is just V');
  assert.equal(secondaryOf(2, 'm7'), null);
  assert.equal(secondaryOf(1, '7'), null, '♭II7 is a tritone sub, not a secondary');
  const at = n => LEVELS.findIndex(l => l.section === n);
  assert.ok(at('Detour Drive') < at('Tritone Tunnel'));
  const s = new Song({ startStage: firstRung(l => l.news && l.news.startsWith('VI7')), rng: seeded(3) });
  s.ensure(500);
  assert.ok(s.gates.some(g => g.func === 'V/ii' && g.symbol === chordSymbol(g.key, 9, '7')), 'a V/ii shows up');
});

test('colours: first I6, later Vsus, each in its own lane beside its twin', () => {
  const firstColour = LEVELS.findIndex(l => l.colours);
  assert.equal(LEVELS[firstColour].section, 'Home Lights');
  assert.ok(LEVELS[firstColour].lanes.includes(2), 'ii is on the road when the colours start');
  assert.deepEqual(LEVELS[firstColour].lanes, [0, 12, 2, 5, 7], 'I6 beside I');
  const firstSus = LEVELS.findIndex(l => l.lanes.includes(19));
  assert.deepEqual(LEVELS[firstSus].lanes, [0, 12, 2, 5, 7, 19, 9], 'Vsus beside V');
  assert.ok(firstSus - firstColour >= 10, 'well after I6');
  const only6 = new Song({ startStage: firstColour, rng: seeded(4) });
  only6.ensure(900);
  assert.ok(only6.gates.some(g => g.quality === '6') && !only6.gates.some(g => g.quality === '7sus4'));
  for (let r = 0; r < firstColour; r++) {
    const s = new Song({ startStage: r, rng: seeded(30 + r) });
    s.ensure(200);
    assert.ok(s.gates.every(g => !['6', '7sus4'].includes(g.quality)), 'plain chords first');
  }
  const s = new Song({ startStage: firstSus, rng: seeded(7) });
  s.ensure(1200);
  const six = s.gates.filter(g => g.quality === '6'), sus = s.gates.filter(g => g.quality === '7sus4');
  assert.ok(six.length > 3 && sus.length > 3, `colours show up (${six.length} I6, ${sus.length} Vsus)`);
  assert.ok(six.every(g => g.deg === 0 && g.lane === 12 && g.numeral === 'I6') && sus.every(g => g.deg === 7 && g.lane === 19 && g.numeral === 'Vsus'));
  assert.ok(s.gates.filter(g => g.quality === 'Maj7' && g.deg === 0).every(g => g.lane === 0), 'plain I keeps its own lane');
  // minor keys keep their own chords
  const m = new Song({ startStage: LEVELS.findIndex(l => l.section === 'Minor Avenue'), rng: seeded(9) });
  m.ensure(400);
  assert.ok(m.gates.every(g => !['6', '7sus4'].includes(g.quality)));
  // sus voice leading: ii's 7th holds into the sus4, the sus chord's ♭7 falls into I
  for (let key = 0; key < 12; key++) {
    const ch = [[2, 'm7'], [7, '7sus4'], [0, '6']].map(([d, q]) => ({ pc: pc(key + d), quality: q }));
    const v = planPositions(ch);
    const k1 = v[0].upper.findIndex(n => pc(n) === pc(ch[0].pc + 10));
    assert.equal(v[1].upper[k1], v[0].upper[k1], `key ${key}: ii's 7th holds as the 4th`);
    const k2 = v[1].upper.findIndex(n => pc(n) === pc(ch[1].pc + 10));
    assert.ok(v[2].upper.some(n => [-1, -2].includes(n - v[1].upper[k2])), `key ${key}: sus ♭7 resolves down`);
  }
});

test('chord names: one per lane, and never the answer', () => {
  for (const labelMode of ['names', 'shuffled']) for (let r = 0; r < LEVELS.length; r += 3) {
    const s = new Song({ startStage: r, rng: seeded(300 + r), labelMode });
    s.ensure(400);
    const byKey = new Map();
    for (const g of s.gates) {
      assert.equal(new Set(g.laneLabels).size, g.lanes.length, `rung ${r}: labels differ: ${g.laneLabels}`);
      // a lane keeps one label for as long as the key lasts, whatever is played
      assert.equal(g.lanes[0], 0, 'home is always first');
      const id = `${g.key}|${g.minor}`;
      const map = JSON.stringify(g.lanes.map((l, i) => [l, g.laneLabels[i]]).sort((a, b) => a[0] - b[0]));
      if (!byKey.has(id)) byKey.set(id, map);
      assert.equal(byKey.get(id), map, `rung ${r}: labels don't follow the chord`);
      // and it names the chord's root (now and then enharmonically: B-6 on
      // the C♭ lane of G♭, whose IV is C♭△7)
      if (!g.free) {
        const at = n => { const m = n.match(/^([A-G])([♭♯]?)/); return pc('C D EF G A B'.indexOf(m[1]) + (m[2] === '♭' ? -1 : m[2] ? 1 : 0)); };
        const label = g.laneLabels[g.lanes.indexOf(g.lane)];
        assert.equal(at(label), at(g.symbol), `${g.symbol} on ${label}`);
      }
    }
  }
  const m = new Song({ startStage: firstRung(l => l.news && l.news.startsWith('iiø')), rng: () => 0, labelMode: 'names' });
  m.ensure(20);
  assert.deepEqual(m.gates[0].laneLabels, ['C-6', 'Dø', 'F-7', 'G7alt']); // C minor
});

test('shuffled lanes: a new order with every key, and only then', () => {
  const start = LEVELS.findIndex(l => l.labelMode === 'shuffled');
  const s = new Song({ startStage: start, rng: seeded(12) });
  s.ensure(1500);
  let deals = 0;
  for (let i = 0; i < s.gates.length; i++) {
    const g = s.gates[i], prev = s.gates[i - 1];
    assert.deepEqual([...g.lanes].sort((a, b) => a - b), [...LEVELS[start].lanes].sort((a, b) => a - b), 'same lanes, other order');
    if (g.keyStart) {
      deals++;
      assert.ok(g.free, 'a HOME chord to read it on');
      assert.equal(g.lanes[0], 0, 'home stays on the left');
      assert.notEqual(g.lanes.join(), LEVELS[start].lanes.join());
      if (prev) assert.notEqual(g.lanes.join(), prev.lanes.join());
    } else assert.equal(g.lanes.join(), prev.lanes.join());
  }
  assert.ok(deals > 3);
  // Stepping onto the first shuffled rung, or off it, starts a new key too
  const t = new Song({ startStage: start - 1, rng: seeded(5) });
  t.ensure(60); t.setLevel(start); t.ensure(160); t.setLevel(start - 1); t.ensure(300);
  for (let i = 1; i < t.gates.length; i++) if (t.gates[i].road !== t.gates[i - 1].road) assert.ok(t.gates[i].keyStart);
  // Tempo steps inside the shuffled rungs keep the order until the next key
  const u = new Song({ startStage: start + 1, rng: seeded(6) });
  u.ensure(30); u.setLevel(start + 2); u.ensure(60);
  for (let i = 1; i < u.gates.length; i++) if (!u.gates[i].keyStart) assert.equal(u.gates[i].lanes, u.gates[i - 1].lanes);
});

// Ride with the coach changing levels as it does in play: replanning
// whatever isn't scheduled yet
function bumpyRide(seed, from = 0, to = LEVELS.length - 1, steps = 20) {
  const rng = seeded(seed * 7919), s = new Song({ startStage: from + Math.floor(rng() * (to - from + 1)), rng });
  let beat = 0;
  for (let i = 0; i < steps; i++) {
    beat += 4 + Math.floor(rng() * 30);
    s.ensure(beat + 32);
    const at = list => { const k = list.findIndex(e => e.beat >= beat); return k < 0 ? list.length : k; };
    s.rewind(beat + 1, at(s.comp), at(s.bass));
    s.setLevel(Math.max(from, Math.min(to, s.stageIdx + (rng() < 0.5 ? -1 : 1))));
  }
  s.ensure(beat + 40);
  return s;
}

test('level changes never put another progression\'s chords in a repeat', () => {
  // Night Shift: progressions repeat, and tempo steps don't start a new key
  const from = LEVELS.findIndex(l => l.section === 'Night Shift');
  for (let seed = 1; seed <= 150; seed++) for (const p of bumpyRide(seed, from, from + 5).phrases) {
    const played = p.gates.filter(g => !g.free);
    PROGRESSIONS[p.name].forEach(([deg, q], i) => {
      const ok = [q, ...(q === 'Maj7' && deg === 0 ? ['6'] : []), ...(q === '7' && deg === 7 ? ['7sus4'] : [])];
      assert.equal(played[i].deg, deg);
      assert.ok(ok.includes(played[i].quality), `${p.name}: chord ${i + 1} is ${played[i].symbol}, wanted ${q}`);
    });
  }
});

test('the piano never plays two hits less than a beat apart', () => {
  const check = (s, what) => {
    for (let i = 1; i < s.comp.length; i++) {
      const gap = s.comp[i].beat - s.comp[i - 1].beat;
      assert.ok(gap > 0.98, `${what}: ${gap.toFixed(2)} beats between hits at ${s.comp[i].beat.toFixed(2)}`);
    }
  };
  LEVELS.forEach((l, r) => { const s = new Song({ startStage: r, rng: seeded(40 + r) }); s.ensure(200); check(s, `level ${r + 1}`); });
  for (let seed = 1; seed <= 20; seed++) check(bumpyRide(seed), `bumpy ride ${seed}`);
});

test('when the harmony speeds up, the tempo really comes down', () => {
  const perChord = l => l.barsPerChord * 4 * 60 / l.bpm, warning = l => l.lead * 60 / l.bpm;
  for (let i = 1; i < LEVELS.length; i++) {
    const a = LEVELS[i - 1], b = LEVELS[i];
    if (b.barsPerChord < a.barsPerChord) assert.ok(perChord(b) >= 0.7 * perChord(a), `level ${i + 1}: a chord every ${perChord(b).toFixed(1)} s, was ${perChord(a).toFixed(1)}`);
    if (b.lead < a.lead && b.lead >= 1) assert.ok(warning(b) >= 0.6 * warning(a), `level ${i + 1}: ${warning(b).toFixed(2)} s warning, was ${warning(a).toFixed(2)}`);
  }
  // and you hear the new tempo on a HOME chord first
  const i = LEVELS.findIndex(l => l.barsPerChord === 1);
  const s = new Song({ startStage: i - 1, rng: seeded(2) });
  s.ensure(60); s.setLevel(i); s.ensure(140);
  const first = s.gates.find(g => g.stage === i);
  assert.ok(first.free && first.keyStart);
  assert.ok(Math.abs(60 / s.spbAt(first.beat) - LEVELS[i].bpm) < 1e-9, 'HOME is already at the new tempo');
});

test('saved levels land in the same place on the slower ladder', () => {
  const now = i => fromV6(fromV5(i));
  assert.equal(now(0), 0);
  for (const [old, section, bars, lead, bpm] of [[6, 'Home Lights', 1, 2, 76], [26, 'Night Shift', 1, 2, 96], [27, 'Night Shift', 1, 1, 88], [108, 'Ahead of the Band', 1, 1, 104]]) {
    const l = LEVELS[now(old)];
    assert.deepEqual([l.section, l.barsPerChord, l.lead, l.bpm], [section, bars, lead, bpm]);
  }
  assert.equal(fromV5(fromV4(24)), fromV5(26));
  for (let i = 1; i < 109; i++) assert.ok(now(i) >= now(i - 1));
  for (let i = 1; i < 166; i++) assert.ok(fromV6(i) >= fromV6(i - 1));
  assert.equal(fromV6(165), LEVELS.length - 1);
  assert.ok(LEVELS[fromV6(3)].news.startsWith('ii') && !LEVELS[fromV6(3)].lanes.includes(12), 'old level 4: ii only');
});

// Ride a song in simulated time with the real game and bonuses
async function arcadeRide(level, seed, beats, { steer = true, seen = { sparks: 9, beam: 9, 'gem:bossa': 9, 'gem:walk': 9, 'gem:parade': 9, 'gem:disco': 9, 'gem:samba': 9, 'gem:lofi': 9, 'gem:double': 9, 'gem:rootless': 9, 'gem:colours': 9, 'gem:plain': 9, 'gem:guide': 9 }, bot = 'perfect', colours = false, watch = () => {} } = {}) {
  const { Game } = await import('../js/game.js');
  const { Extras } = await import('../js/extras.js');
  const song = new Song({ startStage: level, rng: seeded(seed), colours });
  let now = 0;
  const log = [];
  const conductor = { heardBeat: () => now, onLaneChange() {}, due: b => b - now < 0.05, chime(m) { log.push(['chime', now, m]); }, crack() { log.push(['crack', now]); },
    applyEffect(k) { const at = l => { const i = l.findIndex(e => e.beat >= now + 1); return i < 0 ? l.length : i; }; song.rewind(now + 2, at(song.comp), at(song.bass)); song.grant(k); song.ensure(now + 32); } };
  const game = new Game({ song, conductor, bot: steer ? 'perfect' : null });
  game.extras = new Extras({ song, game, conductor, rng: seeded(seed + 1), seen: { ...seen }, bot, onEvent: (t, d) => log.push([t, now, d]) });
  const starts = [];
  for (; now < beats; now += 0.02) {
    song.ensure(now + 32);
    const was = game.extras.active;
    game.update();
    if (game.extras.active && game.extras.active !== was) starts.push(game.extras.active);
    watch(game, now);
  }
  return { song, game, log, starts, stats: game.extras.stats };
}

test('bonuses stay in the gaps: on a beat, after a root, over before the next call', async () => {
  const kinds = new Set();
  for (const [level, seed] of [[4, 3], [8, 5], [22, 7], [36, 9], [60, 11], [90, 13], [140, 15]]) {
    const { starts, game } = await arcadeRide(level, seed, 260);
    assert.ok(starts.length >= 8, `level ${level + 1}: ${starts.length} bonuses`);
    for (const a of starts) {
      kinds.add(a.kind);
      assert.ok(['hit', 'ahead', 'free'].includes(a.gate.result));
      assert.ok(!(a.gate.free && a.gate.labelMode === 'shuffled'), 'a shuffled HOME is for reading');
      for (const it of a.items) {
        assert.equal(it.beat % 1, 0);
        assert.ok(it.beat > a.gate.beat && it.beat <= a.gate.end - 0.7, `level ${level + 1}: at ${it.beat}, call at ${a.gate.end}`);
        if (it.type === 'beam') assert.equal(it.beat % 2, 1, 'beams on 2 and 4');
        else assert.ok(a.gate.lanes.includes(it.lane));
      }
      const t = a.trail;
      for (let i = 1; i < t.length; i++) assert.ok(Math.abs(t[i].at - t[i - 1].at) <= 1, 'a lane at a time');
    }
    assert.equal(game.stats.miss, 0, `level ${level + 1}: every root still reachable after a bonus`);
    assert.equal(game.stats.ahead, 0, 'following a trail is not being ahead');
  }
  assert.deepEqual([...kinds].sort(), ['beam', 'gem', 'mix', 'sparks']);
});

test('bonuses: catching them pays and leads into the pocket, ignoring them costs nothing', async () => {
  const good = await arcadeRide(22, 21, 400);
  const s = good.stats;
  assert.ok(s.sparks > 10 && s.riffs > 3 && s.hops > 3 && s.gems > 0 && s.pockets > 0, JSON.stringify(s));
  const lazy = await arcadeRide(22, 21, 400, { bot: null });
  assert.equal(lazy.stats.riffs, 0);
  assert.equal(lazy.game.stats.miss, 0);
  // what you catch is a note of the chord you're in
  for (const a of good.starts) for (const it of a.trail) assert.ok(a.gate.notes.some(n => pc(n) === pc(it.midi)));
});

test('your bass holds the root while you chase sparks, and lets go when you move for the next chord', async () => {
  let held = 0;
  await arcadeRide(8, 33, 300, { watch: (game, now) => {
    const x = game.extras, a = x.active;
    if (!a || !a.roam || now >= a.gate.end - 0.1) return;
    assert.equal(x.bassLane({ first: false, owner: a.gate }), a.gate.lane);
    if (game.deg !== a.gate.lane) held++;
  } });
  assert.ok(held > 0, 'the bike really was elsewhere');
});

test('a new kind of bonus is introduced where there is time to take it in', async () => {
  const { starts } = await arcadeRide(4, 41, 400, { seen: {} });
  const met = new Set();
  for (const a of starts) {
    if (!met.has(a.kind) && a.kind !== 'gem') {
      assert.ok(a.gate.end - a.gate.beat >= 3.6);
      for (const it of a.items) assert.ok(it.beat - a.gate.beat >= 2, 'not straight away');
    }
    met.add(a.kind);
  }
  assert.ok(met.size >= 3);
  assert.equal((await arcadeRide(0, 5, 200)).starts.length, 0, 'none on level 1');
});

test('gems: the band changes for a progression or two, then goes back by itself', async () => {
  const { EFFECTS, STYLES } = await import('../js/song.js');
  const { GROOVES } = await import('../js/grooves.js');
  for (const kind of Object.keys(EFFECTS)) for (const level of [8, 24, 38, 150]) {
    const s = new Song({ startStage: level, rng: seeded(level + 3) }), st = LEVELS[level];
    s.ensure(60);
    const at = l => l.findIndex(e => e.beat >= 20);
    s.rewind(22, at(s.comp), at(s.bass));
    s.grant(kind);
    s.ensure(400);
    const on = s.phrases.filter(p => p.effect);
    assert.equal(on.length, EFFECTS[kind].phrases);
    assert.ok(on.every(p => p.effect === kind) && s.phrases[s.phrases.length - 1].effect === null);
    const last = s.phrases.indexOf(on[on.length - 1]), after = s.phrases[last + 1];
    const bpm = b => Math.round(60 / s.spbAt(b));
    assert.equal(bpm(on[0].from), kind === 'disco' ? Math.round(GROOVES.disco.tempo(st.bpm)) : st.bpm * (kind === 'double' ? 2 : 1));
    assert.equal(bpm(after.from), st.bpm, 'tempo comes back');
    for (const p of on) for (const g of p.gates) {
      assert.equal(g.beat % 4, 0);
      if (g.free) { assert.ok(g.notes.length === 4, 'HOME stays whole'); continue; }
      const heard = g.notes.map(n => pc(n - g.key - g.deg));
      if (kind === 'rootless') assert.ok(g.notes.length === 3 && !heard.includes(0));
      if (kind === 'guide') { const [t3, , t7] = CHORD_TONES[g.quality]; assert.deepEqual([...heard].sort((a, b) => a - b), [t3, t7].sort((a, b) => a - b)); }
      if (kind === 'double') assert.ok(g.beat - g.call >= 2);
      const bass = s.bass.filter(b => b.owner === g);
      assert.ok(bass[0].first && bass[0].iv === 0 && bass[0].beat === g.beat, 'every chord starts on its root');
      const tones = [0, ...CHORD_TONES[g.quality]];
      for (const b of bass) assert.ok(tones.includes(pc(b.iv)), 'only notes of the chord');
      if (kind === 'walk') assert.ok(bass.every((b, i) => b.beat === g.beat + i) && new Set(bass.map(b => b.iv)).size > 1, 'in four');
      if (kind === 'bossa') assert.ok(bass.some(b => (b.beat - g.beat) % 4 === 1.5), 'the bossa bass');
      if (kind === 'disco') assert.ok(bass.some(b => b.iv === 12) && bass.some(b => (b.beat - g.beat) % 1), 'octaves, off the beat');
      if (kind === 'parade') assert.ok(bass.some(b => Math.abs((b.beat - g.beat) % 4 - 1.6) < 1e-9) && bass.some(b => (b.beat - g.beat) % 4 === 3), 'the tresillo');
      if (kind === 'bossa' || kind === 'samba' || kind === 'disco') {
        for (const c of s.comp.filter(c => c.beat >= g.call && c.beat < g.end)) assert.equal(c.beat % 0.5, 0, 'straight eighths');
      } else if (!STYLES.includes(kind)) assert.ok(bass.every(b => b.walkOnly || (b.beat % 2 === 0 && b.iv === 0)));
    }
    for (let i = 1; i < s.comp.length; i++) assert.ok(s.comp[i].beat - s.comp[i - 1].beat > 0.98, `${kind}, level ${level + 1}: piano hits too close`);
    for (let i = 1; i < s.gates.length; i++) assert.ok(s.gates[i].beat > s.gates[i - 1].beat);
  }
});

test('gems are a choice, one at a time, and a level change in between does no harm', async () => {
  const offered = new Set(); let pairs = 0;
  for (const [level, seed] of [[12, 3], [24, 8], [38, 4], [60, 6]].map(([l, s]) => [fromV6(l), s])) {
    const { starts, game, song } = await arcadeRide(level, seed, 900);
    const gems = starts.filter(a => a.kind === 'gem');
    assert.ok(gems.length >= 3, `level ${level + 1}: ${gems.length} gems in 900 beats`);
    for (const a of gems) {
      assert.equal(a.gate.phrase.effect, null, 'none while one is working');
      if (a.items.length > 1) { pairs++; assert.notEqual(a.items[0].gem, a.items[1].gem); assert.equal(a.items.filter(i => i.state === 'caught').length, 1); }
      for (const it of a.items) { offered.add(it.gem); assert.notEqual(it.lane, a.gate.lane, 'never in your way'); }
    }
    assert.equal(game.stats.miss, 0);
    assert.ok(song.phrases.some(p => p.effect));
    // Left alone, nothing happens
    const lazy = await arcadeRide(level, seed, 500, { bot: null });
    assert.ok(lazy.starts.some(a => a.kind === 'gem'));
    assert.ok(lazy.song.phrases.every(p => !p.effect));
  }
  // A few more rides, so it doesn't hang on the luck of the draw
  for (const seed of [11, 12, 13, 14]) for (const a of (await arcadeRide(fromV6(24), seed, 900)).starts) for (const it of a.items) if (it.gem) offered.add(it.gem);
  assert.deepEqual([...offered].sort(), ['bossa', 'colours', 'disco', 'double', 'guide', 'lofi', 'parade', 'rootless', 'samba', 'walk']);
  assert.ok(pairs > 0, 'sometimes two to choose from');
  const s = new Song({ startStage: 24, rng: seeded(2) });
  s.ensure(60); s.rewind(20, s.comp.findIndex(c => c.beat >= 18), s.bass.findIndex(b => b.beat >= 18)); s.grant('bossa'); s.ensure(60);
  const at = l => l.findIndex(e => e.beat >= 24);
  s.rewind(26, at(s.comp), at(s.bass)); s.setLevel(25); s.ensure(300);
  assert.equal(s.phrases.filter(p => p.effect === 'bossa').length, 2, 'replanning keeps what the gem promised');
});

test('the coach ignores what you do on a dare', async () => {
  const { Game } = await import('../js/game.js');
  const game = new Game({ song: new Song({ startStage: 20, rng: seeded(4) }), conductor: { heardBeat: () => 0, onLaneChange() {} }, adaptive: true });
  for (let i = 0; i < 8; i++) game.coach({ stage: 20, mult: 2 }, 'miss');
  assert.equal(game.target, 20);
  for (let i = 0; i < 3; i++) game.coach({ stage: 20, mult: 1 }, 'miss');
  assert.equal(game.target, 19);
});

test('the pianist\'s touch: soft is rounder as well as quieter, the top voice sings', async () => {
  const { playChord, brightness, touchToVelocity } = await import('../js/touch.js');
  const rng = seeded(3), chord = [48, 59, 64, 67];
  const avg = (touch, pick, opts = {}) => { let s = 0; for (let i = 0; i < 300; i++) s += pick(playChord(chord, touch, { bassed: true, rng, ...opts })); return s / 300; };
  assert.ok(touchToVelocity(0.95) < 80 && touchToVelocity(0.5) > 50);
  const top = n => n[3], loud = 0.95, soft = 0.5;
  for (const t of [soft, loud]) for (const k of [1, 2]) assert.ok(avg(t, n => top(n).velocity - n[k].velocity) > 8, 'melody over the inner voices');
  assert.ok(avg(loud, n => top(n).gain) > 1.5 * avg(soft, n => top(n).gain));
  assert.ok(brightness(55, 64) < 0.6 * brightness(80, 64), 'soft is darker');
  assert.ok(brightness(55, 64, true) > brightness(55, 64), 'less so when the samples already are');
  assert.ok(avg(loud, n => top(n).velocity, { feel: -1 }) < avg(loud, n => top(n).velocity) - 15);
  for (let i = 0; i < 300; i++) {
    const n = playChord(chord, loud, { bassed: true, rng });
    assert.ok(n.every((x, k) => x.delay >= 0 && x.delay < 0.045 && (!k || x.delay > n[k - 1].delay)), 'together, bottom to top');
    assert.ok(n.every(x => x.velocity > 55 && x.velocity < 100), 'never a bang');
  }
  assert.notDeepEqual(playChord(chord, loud, { rng }), playChord(chord, loud, { rng }), 'no two alike');
});

test('grooves: every drum hit exists and stays in its beat, and the piano keeps a beat between hits', async () => {
  const { GROOVES } = await import('../js/grooves.js');
  const { readFileSync } = await import('node:fs');
  const kit = readFileSync(new URL('../js/audio.js', import.meta.url), 'utf8');
  for (const [name, g] of Object.entries(GROOVES)) {
    for (const pocket of [false, true]) for (const bpm of [60, 140]) for (let n = 4; n < 20; n++) {
      let hits = 0;
      g.drums(n, (drum, at, level) => {
        hits++;
        assert.ok(kit.includes(`      ${drum}: () =>`), `${name}: ${drum}`);
        assert.ok(at >= 0 && at < 1 && level > 0 && level < 0.8);
      }, { pocket, bpm, rng: () => 0 });
      assert.ok(hits > 0);
    }
    const hits = [0, 1, 2, 3].flatMap(bar => g.comp(bar).map(([at]) => bar * 4 + at));
    for (let i = 1; i < hits.length; i++) assert.ok(hits[i] - hits[i - 1] >= 1 - 1e-9, `${name}: ${hits[i]}`);
  }
});

test('the walking bass walks only in the right lane, and never gives the next chord away', async () => {
  const { Conductor } = await import('../js/conductor.js');
  const s = new Song({ startStage: 24, rng: seeded(5) });
  s.grant('walk'); s.ensure(80);
  const c = new Conductor(s, { getDegree: () => 0 });
  const evs = s.bass.filter(b => b.owner.phrase.effect === 'walk' && !b.gate.free && !b.owner.free);
  assert.ok(evs.length > 8);
  for (const ev of evs) {
    const right = c.bassNote(ev, ev.owner.lane), wrong = ev.owner.lanes.find(l => l % 12 !== ev.owner.lane % 12);
    assert.equal(pc(c.bassNote(ev, wrong)), pc(ev.gate.key + wrong), 'elsewhere: the root of that lane');
    assert.ok([0, ...CHORD_TONES[ev.owner.quality]].includes(pc(right - ev.gate.key - ev.owner.deg)));
    assert.ok(right >= 28 && right <= 60, 'in range of the bass');
  }
});

test('the upright: in tune, dark, ringing, never the same twice, and every note as loud', async () => {
  const { renderUpright, renderGhost } = await import('../js/upright.js');
  const sr = 24000, at = (d, f, t0, len) => { // level of one frequency
    let re = 0, im = 0; const n = Math.floor(len * sr), a = Math.floor(t0 * sr);
    for (let i = 0; i < n; i++) { const w = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / n); re += d[a + i] * w * Math.cos(2 * Math.PI * f * i / sr); im += d[a + i] * w * Math.sin(2 * Math.PI * f * i / sr); }
    return Math.hypot(re, im) / n;
  };
  const levels = [];
  for (const midi of [28, 36, 43, 52, 59]) for (const firm of [0.35, 0.85]) {
    const freq = 440 * 2 ** ((midi - 69) / 12), d = renderUpright({ freq, sr, firm, rng: seeded(midi) });
    assert.ok(d.every(x => Math.abs(x) <= 1));
    assert.ok(at(d, freq, 0.3, 1) > 2 * Math.max(at(d, freq * 2 ** (0.5 / 12), 0.3, 1), at(d, freq * 2 ** (-0.5 / 12), 0.3, 1)) || midi < 34, `${midi} in tune`);
    let hi = 0, all = 0, lp = 0;
    for (let i = 0; i < 0.03 * sr; i++) { lp += (1 - Math.exp(-2 * Math.PI * 2000 / sr)) * (d[i] - lp); hi += (d[i] - lp) ** 2; all += d[i] ** 2; }
    assert.ok(hi < 0.05 * all, 'no zing in the pluck');
    const rms = (a, b) => Math.sqrt(d.slice(a * sr, b * sr).reduce((s, x) => s + x * x, 0) / ((b - a) * sr));
    assert.ok(rms(0.8, 0.9) > 0.15 * rms(0, 0.1) && rms(2, 2.1) < 0.3 * rms(0, 0.1), 'rings, then dies');
    levels.push(rms(0, 0.5));
  }
  assert.ok(Math.max(...levels) / Math.min(...levels) < 1.6, levels.map(x => x.toFixed(2)).join(' '));
  assert.notDeepEqual(renderUpright({ freq: 65, sr, dur: 0.1 }), renderUpright({ freq: 65, sr, dur: 0.1 }));
  const g = renderGhost({ sr });
  assert.ok(g.length < 0.2 * sr && g.every(Number.isFinite));
});

test('energy: three roots and the bass walks, misses calm it down, no flicker', async () => {
  const { Energy, POCKET_BEATS } = await import('../js/energy.js');
  const e = new Energy();
  assert.equal(e.tier, 1);
  for (let i = 0; i < 3; i++) e.judged('hit');
  assert.equal(e.tier, 2);
  e.judged('miss');
  assert.equal(e.tier, 1, 'back to two');
  e.judged('miss'); e.judged('miss');
  assert.equal(e.tier, 0);
  for (let i = 0; i < 40; i++) e.judged('hit');
  assert.ok(e.tier === 4 && e.level === 1 && !e.pocket, 'without bonuses: full, but no pocket');
  e.judged('miss');
  assert.ok(e.tier >= 3, 'one slip at the top is not a disaster');

  let pockets = 0;
  const p = new Energy({ onPocket: () => pockets++ });
  for (let i = 0; i < 40 && !p.pocket; i++) p.judged('hit');
  assert.ok(p.pocket && pockets === 1);
  p.judged('miss');
  assert.equal(p.level, 1, 'safe in the pocket');
  p.update(POCKET_BEATS + 1);
  assert.ok(!p.pocket && p.level < 1 && p.tier >= 3);
  // Around a threshold it stays put
  const f = new Energy(); let changes = 0; f.onTier = () => changes++;
  for (let i = 0; i < 3; i++) f.judged('hit');
  for (let i = 0; i < 20; i++) { f.add(-0.04); f.add(0.04); }
  assert.equal(changes, 1);
});

test('the walking line lies under every swing chord, ready to be switched to', () => {
  const s = new Song({ startStage: 24, rng: seeded(9) });
  s.ensure(160);
  for (const g of s.gates.filter(g => g.end !== null)) {
    const four = s.bass.filter(b => b.owner === g), two = four.filter(b => !b.walkOnly);
    assert.deepEqual(four.map(b => b.beat - g.beat), four.map((_, i) => i), 'one on every beat');
    assert.ok(two.every(b => b.beat % 2 === 0 && b.iv === 0 && b.walk) && two.length === four.length / 2);
    assert.ok(four[0].first && four[0].walk.iv === 0);
  }
});

test('fills stay off the call, and more energy means more going on', async () => {
  const { energise } = await import('../js/grooves.js');
  const count = (tier, o = {}) => { const hits = []; for (let n = 4; n < 8; n++) energise(n, (d, at, l) => hits.push([d, n % 4 + at, l]), { tier, eighth: 2 / 3, rng: () => 0, ...o }); return hits; };
  for (const fill of [null, 'small', 'big']) for (let t = 1; t <= 4; t++) assert.ok(count(t, { fill }).length >= count(t - 1, { fill }).length);
  assert.equal(count(1, { fill: 'big' }).length, 0, 'the relaxed band is as it was');
  for (const fillBeat of [2, 3]) {
    const f = count(3, { fill: 'small', fillBeat }).filter(([d]) => d !== 'snap');
    assert.ok(f.length && f.every(([, at, l]) => at >= fillBeat && at < fillBeat + 1 && l < 0.4));
  }
});

test('at the lowest energy the piano plays as much, and as firmly, as at the start', async () => {
  const { Conductor } = await import('../js/conductor.js');
  const { audio } = await import('../js/audio.js');
  const play = tier => {
    const s = new Song({ startStage: 24, rng: seeded(6) }), c = new Conductor(s, { getDegree: () => 0 }), out = [];
    const saved = ['chord', 'drum', 'bass', 'bassGhost'].map(k => [k, Object.getOwnPropertyDescriptor(audio, k)]);
    let now = 0;
    Object.defineProperty(audio, 'now', { configurable: true, get: () => now });
    Object.assign(audio, { chord: (n, w, d, v) => out.push([n.join(), +w.toFixed(3), v]), drum() {}, bass: () => ({}), bassGhost() {} });
    c.energy = { tier };
    for (; now < 40; now += 0.05) c.tick();
    delete audio.now;
    for (const [k, d] of saved) { if (d) Object.defineProperty(audio, k, d); else delete audio[k]; }
    return out;
  };
  const low = play(0);
  assert.ok(low.length > 20);
  assert.deepEqual(low, play(1));
});

test('the right root in the other colour is half right, not a miss', async () => {
  const { Game } = await import('../js/game.js');
  const s = new Song({ startStage: firstRung(l => l.lanes.includes(19)), rng: seeded(3) });
  s.ensure(400);
  let now = 0;
  const seen = [], game = new Game({ song: s, conductor: { heardBeat: () => now, onLaneChange() {} }, onEvent: (t, d) => t === 'judge' && seen.push(d) });
  const twin = { 0: 12, 12: 0, 7: 19, 19: 7 };
  for (; now < 300; now += 0.05) {
    const g = s.gates[game.judgeIdx];
    if (g && !g.free && now > g.beat - 1 && now < g.beat) game.setDegree(twin[g.lane] ?? g.lane, false);
    const before = game.combo, n = seen.length;
    game.update();
    if (seen.length > n && seen[n].result === 'near') assert.equal(game.combo, before, 'the run holds');
  }
  const near = seen.filter(d => d.result === 'near');
  assert.ok(near.some(d => d.gate.lane === 12) && near.some(d => d.gate.lane === 19) && near.some(d => d.gate.lane === 0));
  assert.ok(near.every(d => d.points > 0 && twin[d.gate.lane] === d.got));
  assert.equal(game.stats.miss, 0);
  assert.equal(game.stats.near, near.length);
  assert.ok(game.energy.level >= 0.3, 'and it costs no energy');
});

test('new chords come one at a time, slowly, and among chords you know', () => {
  const seen = { major: new Set(), minor: new Set() };
  LEVELS.forEach((l, i) => {
    const minor = l.section === 'Minor Avenue', known = seen[minor ? 'minor' : 'major'];
    const fresh = l.lanes.filter(d => !known.has(d));
    if (fresh.length) {
      assert.ok(fresh.length === 1 || i === 0 || (minor && !known.size), `level ${i + 1}: new lanes ${fresh}`);
      assert.ok(l.barsPerChord === 2 && l.lead === 4 && l.bpm <= 88, `level ${i + 1}: a whole bar to listen`);
      if (i) assert.ok(l.news && l.fresh, `level ${i + 1} says what is new`);
    }
    for (const d of l.lanes) known.add(d);
    for (const f of l.fresh || []) assert.ok(l.progs.includes(f) || l.lanes.includes(f));
    if (i && l.news && l.group !== LEVELS[i - 1].group && l.section === LEVELS[i - 1].section) assert.ok(describeStep(i - 1, i).startsWith('New: '));
  });
});

test('the newcomer comes round more often, and so does what you find hard', () => {
  const share = (level, need, is) => {
    const s = new Song({ startStage: level, rng: seeded(11) }); s.need = need; s.ensure(8000);
    const g = s.gates.filter(x => !x.free); return g.filter(is).length / g.length;
  };
  const none = () => 0, six = g => g.lane === 12, vi = g => g.lane === 9;
  const at = lane => firstRung(l => l.lanes.includes(lane));
  assert.ok(share(at(12), none, six) > 1.2 * share(at(12) + 3, none, six), 'I6 when it is new');
  assert.ok(share(at(9) + 5, k => (k === '9:m7' ? 1 : 0), vi) > 1.1 * share(at(9) + 5, none, vi));
  const hard = share(at(12) + 3, k => (k === '12:6' ? 1 : 0), six);
  assert.ok(hard > 1.2 * share(at(12) + 3, none, six) && hard < 0.4, 'more, not only that');
});

test('no new chord while the last one is still shaky, but not forever', async () => {
  const { Game } = await import('../js/game.js');
  const before = firstRung(l => l.lanes.includes(9)) - 1, events = [], ears = {};
  const song = new Song({ startStage: before, rng: seeded(4) });
  const game = new Game({ song, ears, conductor: { heardBeat: () => 0, onLaneChange() {} }, adaptive: true, onEvent: (t, d) => events.push([t, d]) });
  const six = { lane: 12, quality: '6', minor: false }, clean = () => { for (let i = 0; i < 8; i++) game.coach({ stage: before }, 'hit'); };
  for (let i = 0; i < 5; i++) game.ears.heard(six, 'near');
  assert.ok(ears['12:6'][0] < 0.65 && song.need('12:6') > 0.3, 'remembered, and the band knows');
  clean();
  assert.equal(game.target, before);
  assert.deepEqual(events.pop()[1].shaky, [12, '6']);
  for (let i = 0; i < 3; i++) game.ears.heard(six, 'hit');
  clean();
  assert.equal(game.target, before + 1, 'it sits: on to vi');
  const stuck = new Game({ song: new Song({ startStage: before, rng: seeded(4) }), ears: { '12:6': [0.2, 50] }, conductor: { heardBeat: () => 0, onLaneChange() {} }, adaptive: true });
  for (let k = 0; k < 4; k++) for (let i = 0; i < 8; i++) stuck.coach({ stage: before }, 'hit');
  assert.equal(stuck.target, before + 1);
});

test('every section has its own save game', async () => {
  const { Progress, partOf } = await import('../js/progress.js');
  const first = name => LEVELS.findIndex(l => l.section === name);
  const night = first('Night Shift'), minor = first('Minor Avenue'), detour = first('Detour Drive');
  const saved = {}, p = new Progress(saved), ride = (...levels) => { p.start(); levels.forEach(l => p.played(l)); };
  assert.equal(p.resume, 0);
  ride(night, night + 1, night + 5, night + 4);
  assert.deepEqual([p.resume, p.part('Night Shift').reached], [night + 4, night + 5]);
  // Sneaking into another section leaves this one alone
  ride(detour, detour + 3);
  assert.equal(p.resume, detour + 3, 'Ride goes on with the last one');
  assert.equal(p.part('Night Shift').at, night + 4);
  assert.ok(!p.part('Night Shift').done && !p.part('Minor Avenue').started);
  // Just looking changes nothing
  p.start();
  assert.equal(p.part('Night Shift').at, night + 4);
  // Starting over: a new place to pick up, but the furthest stays
  ride(night, night + 1);
  assert.deepEqual([p.part('Night Shift').at, p.part('Night Shift').reached], [night + 1, night + 5]);
  // Riding out into the next: done, starts over
  ride(minor - 1, minor, minor + 1);
  const n = p.part('Night Shift');
  assert.ok(n.done && n.at === night && n.reached === minor - 1);
  assert.equal(p.resume, minor + 1);
  // Falling back into the one before is no finish
  ride(detour, detour - 1);
  assert.ok(!p.part('Detour Drive').done);
  assert.equal(partOf(p.resume), 'Side Streets');
  // It survives being stored, and the one level there used to be
  assert.equal(new Progress(JSON.parse(JSON.stringify(saved))).resume, p.resume);
  const old = new Progress(Progress.from(53, 66));
  assert.deepEqual([old.resume, old.part('Minor Avenue').at, old.part('Home Lights').started], [53, 66, false]);
  assert.equal(new Progress(Progress.from(0, 0)).resume, 0);
});

test('sparkles of harmony: the colour of the chord you found, never its root, over before the next call', async () => {
  const { Sparkle } = await import('../js/sparkle.js');
  let count = 0;
  for (const level of [0, 4, 20, 40, 70, 100, 140, 180, 207]) for (const effect of [null, 'guide', 'disco']) {
    const s = new Song({ startStage: level, rng: seeded(level + 3) }), sp = new Sparkle(seeded(level + 1));
    if (effect) s.grant(effect);
    s.ensure(200);
    for (const g of s.gates.filter(g => g.end !== null)) for (const tier of [0, 1, 4]) {
      const spb = s.spbAt(g.beat), out = sp.after(g, g.free ? 'free' : 'hit', { beat: g.beat + 0.02, spb, tier });
      if (!tier) { assert.equal(out.length, 0, 'the band holds back, so do they'); continue; }
      assert.ok(out.length <= sp.amount(tier, g.stage));
      count += out.length;
      const tones = CHORD_TONES[g.quality];
      for (const [i, x] of out.entries()) {
        const iv = pc(x.midi - g.key - g.deg);
        assert.ok(tones.includes(iv) && iv !== 0, 'only 3rd, 5th, 7th');
        if (!i || g.phrase.effect === 'guide') assert.ok([tones[0], tones[2]].includes(iv), 'the colour first');
        assert.ok(x.midi >= 74 && x.midi <= 95);
        assert.ok(x.beat >= g.beat + 0.5 && (g.end - x.beat) * spb >= 0.4 - 1e-9, 'gone before the next call');
        if (i) assert.ok(x.beat > out[i - 1].beat && x.midi !== out[i - 1].midi);
      }
    }
  }
  assert.ok(count > 500, `${count}`);
  // Headphones that lag: what can't be in time any more is left out
  { const s = new Song({ startStage: 33, rng: seeded(2) }), sp = new Sparkle(seeded(2)); s.ensure(100);
    for (const g of s.gates.filter(g => g.end !== null)) for (const x of sp.after(g, 'hit', { beat: g.beat, spb: s.spbAt(g.beat), lead: 0.4, tier: 4 })) assert.ok((x.beat - g.beat) * s.spbAt(g.beat) > 0.4); }
  const s = new Song({ startStage: 4, rng: seeded(1) }), sp = new Sparkle(seeded(1)); s.ensure(80);
  const g = s.gates.find(g => !g.free && g.end), o = { beat: g.beat + 0.02, spb: s.spbAt(g.beat), tier: 3 };
  assert.ok(sp.after(g, 'hit', o).length > sp.after(g, 'hit', { ...o, tier: 1 }).length, 'more as it goes better');
  for (const r of ['miss', 'late', 'near']) assert.equal(sp.after(g, r, o).length, 0);
  assert.equal(sp.after(g, 'hit', { ...o, busy: true }).length, 0, 'not over a trail of sparks');
});

test('disco brings its own tempo: always one you can dance to, never much faster than your level', async () => {
  const { GROOVES, TWO_IN_ONE } = await import('../js/grooves.js');
  for (const { bpm } of LEVELS) {
    const t = GROOVES.disco.tempo(bpm), felt = t < TWO_IN_ONE ? 2 * t : t;
    assert.ok(felt >= 98 && felt <= 128, `${bpm} → ${felt}`);
    assert.ok(t <= Math.max(57, bpm * 1.12) + 1e-9);
  }
});

test('your bass can rest once the next chord is called: until you steer, or until the gate', async () => {
  const { Conductor } = await import('../js/conductor.js');
  const { audio } = await import('../js/audio.js');
  const stubs = ['bass', 'bassGhost', 'chord', 'drum', 'guitar', 'vibe', 'heardTime'], ctx = audio.ctx;
  for (const level of [4, 33, 60, 150, 200]) for (const tier of [1, 3]) for (const effect of [null, 'disco', 'bossa']) for (const rest of ['on', 'move', 'gate']) for (const steers of [true, false]) {
    const s = new Song({ startStage: level, rng: seeded(level) }), notes = [];
    if (effect) s.grant(effect);
    let deg = 0;
    const c = new Conductor(s, { getDegree: () => deg });
    c.energy = { tier }; c.tier = tier; c.rest = rest; s.ensure(80);
    audio.ctx = { currentTime: 0 };
    for (const k of stubs) audio[k] = () => {};
    audio.heardTime = () => audio.ctx.currentTime;
    audio.bass = (midi, at, dur) => { const n = { midi, at, to: at + dur }; notes.push(n); return { cancel() { n.off = true; }, stop(t) { n.to = Math.min(n.to, t); } }; };
    const steered = new Map(), end = s.timeOf(64);
    for (let t = 0; t < end; t += 0.01) {
      audio.ctx.currentTime = t;
      const b = s.beatAt(t), i = s.gates.findLastIndex(g => g.beat <= b), g = s.gates[i], next = s.gates[i + 1];
      // Steers half a beat after the call
      if (steers && g && next && g.end !== null && b > g.end + 0.4 && !steered.has(g) && !next.free) { steered.set(g, t); if (deg !== next.lane) { deg = next.lane; c.onLaneChange(deg); } }
      c.tick();
    }
    const seen = notes.filter(n => !n.off && n.to > n.at);
    for (const [i, g] of s.gates.entries()) {
      const next = s.gates[i + 1];
      if (!next || next.beat > 60) break;
      const call = s.timeOf(g.end), gate = s.timeOf(next.beat), rests = seen.filter(n => n.to > call + 0.002 && n.at < gate - 0.002);
      assert.ok(seen.some(n => Math.abs(n.at - gate) < 1e-6), 'always there on the gate');
      const what = `level ${level + 1} ${effect} ${rest} ${steers}`;
      if (g.end >= next.beat) continue; // HOME isn't called ahead
      if (rest === 'on') assert.ok(rests.length, `${what}: plays on`);
      else if (rest === 'gate' || !steers || next.free || next.lane === g.lane) assert.equal(rests.length, 0, `${what}: quiet`);
      else for (const n of rests) {
        assert.ok(n.at >= steered.get(g), `${what}: only after you steer`);
        assert.equal(pc(n.midi), pc(next.key + next.deg), `${what}: the lane you picked`);
      }
    }
    if (rest === 'move' && steers && level === 4) assert.ok(seen.some(n => ![...s.bass].some(e => Math.abs(s.timeOf(e.beat) - n.at) < 1e-6)), 'heard right when you steer');
  }
  for (const k of stubs) delete audio[k];
  audio.ctx = ctx;
});

test('voice leading over whole rides: small moves, no jumps between progressions, 7ths resolve', () => {
  let n = 0, leaps = 0, left = 0, sevenths = 0, lost = 0;
  for (const rootless of [false, true]) for (let l = 0; l < LEVELS.length; l += 6) {
    const s = new Song({ startStage: l, rng: seeded(l + 5), rootless });
    s.ensure(400);
    s.gates.forEach((g, i) => {
      const p = s.gates[i - 1];
      if (!p || g.keyStart) return;
      const [a, b] = [p, g].map(x => (rootless ? x.notes : x.notes.slice(1)));
      const far = Math.max(...a.map((x, k) => Math.abs(b[k] - x)));
      n++;
      assert.ok(far <= 6, `level ${l + 1}: ${p.symbol} [${a}] → ${g.symbol} [${b}]`);
      if (far >= 5) leaps++;
      if (!rootless && Math.abs(g.notes[0] - p.notes[0]) > 7) left++;
      if (pc(g.key + g.deg - p.key - p.deg) !== 5 || CHORD_TONES[p.quality][2] !== 10) return;
      if (g.quality === '7sus4') return; // there it's held
      const t7 = a.find(x => pc(x) === pc(p.key + p.deg + 10));
      sevenths++;
      if (!b.some(x => t7 - x === 1 || t7 - x === 2)) lost++;
    });
  }
  assert.ok(leaps / n < 0.015 && left / n < 0.02, `leaps ${leaps}, left hand ${left} of ${n}`);
  assert.ok(lost / sevenths < 0.05, `${lost} of ${sevenths} 7ths go nowhere`);
});

test('the 9 + 13 gem: real voicings, spelled right, only one note moves from ii to V', async () => {
  const { COLOURS } = await import('../js/theory.js');
  for (const rootless of [false, true]) for (let l = 10; l < LEVELS.length; l += 7) {
    const s = new Song({ startStage: l, rng: seeded(l), rootless });
    for (let k = 0; k < 6; k++) { s.grant('colours'); s.ensure(100 + 90 * k); }
    const on = s.gates.filter(g => g.phrase.effect === 'colours');
    assert.ok(on.length);
    for (const g of on) {
      const upper = rootless ? g.notes : g.notes.slice(1);
      if (!rootless) assert.equal(pc(g.notes[0]), pc(g.key + g.deg));
      if (g.free) { assert.equal(upper.length, 3, 'HOME stays plain'); assert.equal(g.tensions, null); continue; }
      const heard = upper.map(n => pc(n - g.key - g.deg)), [t3, , t7] = CHORD_TONES[g.quality];
      assert.equal(upper.length, 4);
      assert.ok(heard.includes(t3) && heard.includes(t7) && !heard.includes(0), `${g.symbol}: ${heard}`);
      assert.ok(g.tensions.some(Boolean), `${g.symbol} has no colour`);
      assert.ok(upper.every((n, i) => !i || n > upper[i - 1]) && upper[0] >= 51 && upper[3] <= 79);
      for (const n of g.notes) assert.ok(!/𝄪/.test(spellChordNote(g.key, g.deg, n, g.minor, g.quality)));
    }
    s.gates.forEach((g, i) => {
      const p = s.gates[i - 1];
      if (!p || !p.tensions || !g.tensions) return;
      const [a, b] = [p, g].map(x => (rootless ? x.notes : x.notes.slice(1)));
      const far = a.map((x, k) => Math.abs(b[k] - x));
      if (!g.keyStart) assert.ok(Math.max(...far) <= 7, `${p.symbol} [${a}] → ${g.symbol} [${b}]`);
      if (p.phrase === g.phrase && p.deg === 2 && p.quality === 'm7' && g.deg === 7 && g.quality === '7') assert.deepEqual(far.filter(Boolean), [1], 'only C→B');
    });
  }
  // Never a semitone clash on top
  for (const forms of Object.values(COLOURS)) for (const v of Object.values(forms)) assert.ok(v[3] - v[2] > 1);
});

test('9ths and 13ths as a setting: the whole ride, and the gem turns into plain', async () => {
  for (const rootless of [false, true]) for (let l = 0; l < LEVELS.length; l += 7) {
    const s = new Song({ startStage: l, rng: seeded(l + 3), rootless, colours: true });
    s.ensure(300);
    s.gates.forEach((g, i) => {
      const upper = rootless ? g.notes : g.notes.slice(1);
      assert.equal(upper.length, 4);
      assert.ok(g.tensions.some(Boolean), `level ${l + 1}: ${g.symbol} has no colour`);
      const p = s.gates[i - 1];
      if (p && !g.keyStart) assert.ok(upper.every((n, k) => Math.abs(n - p.notes[k + !rootless]) <= 7), `level ${l + 1}: ${p.symbol} [${p.notes}] → ${g.symbol} [${g.notes}]`);
    });
    // The gem: plain, but HOME stays as you know it; and only the 3rd and 7th is still that
    for (const kind of ['plain', 'guide']) {
      s.grant(kind); s.ensure(s.nextGate + 200);
    }
    for (const g of s.gates.filter(x => x.phrase.effect === 'plain')) assert.equal(!!g.tensions, g.free);
    for (const g of s.gates.filter(x => x.phrase.effect === 'guide' && !x.free)) { assert.equal(g.notes.length, 2); assert.equal(g.tensions, null); }
    assert.ok(s.phrases.some(x => x.effect === 'plain'));
  }
  // Switched halfway: from the next progression that isn't planned to be heard yet
  const s = new Song({ startStage: 60, rng: seeded(4) }), at = l => l.findIndex(e => e.beat >= 40);
  s.ensure(100); s.rewind(42, at(s.comp), at(s.bass)); s.colours = true; const from = s.nextGate; s.ensure(200);
  for (const g of s.gates) assert.equal(!!g.tensions, g.beat >= from);
  const gems = async on => { const out = new Set(); for (const seed of [11, 12, 13]) for (const a of (await arcadeRide(fromV6(24), seed, 900, { colours: on })).starts) for (const it of a.items) if (it.gem) out.add(it.gem); return out; };
  const [off, on] = [await gems(false), await gems(true)];
  assert.ok(!off.has('plain') && !on.has('colours') && on.has('plain'));
});

test('the mixer: its band uses every channel, in time, with the chords you ride with', async () => {
  const { LoopBand, BPM } = await import('../js/mixer.js');
  for (const colours of [false, true]) {
    const log = [], out = { now: 0 };
    for (const k of ['drum', 'chord', 'bass', 'vibe']) out[k] = (what, at) => log.push({ k, what, at });
    const band = new LoopBand(out, { colours }), spb = 60 / BPM;
    for (let n = 0; n < 16; n++) band.play(n, n * spb, spb);
    for (const k of ['drum', 'chord', 'bass', 'vibe']) assert.ok(log.some(e => e.k === k), k);
    assert.ok(log.every(e => e.at >= 0 && e.at < 16 * spb && !Number.isNaN(e.at)));
    const chords = log.filter(e => e.k === 'chord');
    assert.equal(chords[0].what.length, colours ? 5 : 4);
    assert.deepEqual([...new Set(chords.map(e => pc(e.what[0])))], [2, 7, 0], 'ii-V-I');
    for (const e of log.filter(x => x.k === 'bass')) { const c = chords.filter(x => x.at <= e.at + 1e-9).pop(); assert.equal(pc(e.what), pc(c.what[0])); }
  }
});
