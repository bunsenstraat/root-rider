// Root Rider — the arcade bits: small bonuses in the gaps of the music.
//
// The rules that keep them from fighting the ear training:
//  - they appear only after you've hit a root (or on a HOME chord), and are
//    over before the piano calls the next chord: listen, play, switch, back
//  - everything sits on a beat, and what you catch plays the chord you're in
//  - they can't cost you anything that counts: the coach never sees them,
//    and while you're off chasing notes your bass holds the root for you
//  - a trail of notes says nothing about the next chord, and ending up in
//    its lane by following one doesn't count as being ahead
//
// Kinds: a trail of sparks to fly through (later with clams — wrong notes —
// to dodge), beams to hop on the backbeat, and gems. Sparks, beams and roots
// charge the sun; when it's full you're in the pocket: 16 beats of double
// points. A gem is a dare: take it and the band changes for a progression or
// two (EFFECTS in song.js), then goes back by itself; leave it and nothing
// happens. Now and then there are two, to choose from. Styles (bossa, walking,
// samba, lo-fi) take turns as one kind, so they don't crowd out the dares. Logic only: no DOM, no audio, no Three.js.

import { STYLES } from './song.js';

export const POCKET_BEATS = 16;
const GEM_REST = 40; // beats between gems, so the band gets to be itself
const GRACE = 0.14;  // seconds either side for a spark
const HOP = 0.2;     // and for a hop
// The level (0-based) each one can first turn up at
const FROM = { sparks: 1, gem: 2, beam: 3, clam: 8, mix: 14 };
const KINDS = ['sparks', 'beam', 'gem', 'mix'];
export const GEMS = { bossa: 2, double: 4, walk: 5, rootless: 7, lofi: 9, guide: 11, samba: 13 };

export class Extras {
  // seen: how often the player has met each kind (kept between rides); a new
  // one is introduced only where there's time to take it in
  constructor({ song, game, conductor, onEvent = () => {}, rng = Math.random, seen = {}, bot = null }) {
    Object.assign(this, { song, game, conductor, onEvent, rng, seen, bot });
    this.active = null;     // { kind, gate, items, trail, roam }
    this.since = 0;         // roots since the last bonus
    this.last = null;
    this.meter = 0;         // 0–1: how charged the sun is
    this.pocketFrom = -Infinity;
    this.beat = 0;
    this.armed = null;      // a gem taken, its phrase still to come
    this.lastStyle = null;
    this.gemRest = 0;       // no gems before this beat
    this.hopBeat = -Infinity;
    this.stats = { sparks: 0, riffs: 0, hops: 0, gems: 0, pockets: 0, points: 0 };
  }

  get pocket() { return this.beat < this.pocketFrom + POCKET_BEATS && this.beat >= this.pocketFrom; }

  // ── WHEN AND WHAT ──
  // Whole beats after a gate that are free: until just before the next call
  freeBeats(g) {
    const out = [];
    if (g.end === null) return out;
    for (let b = g.beat + 1; b <= g.end - 0.7; b++) out.push(b);
    return out;
  }

  // A gate has been judged
  onGate(g, result) {
    this.active = null;
    const effect = g.phrase.effect;
    if (effect) { this.armed = null; this.gemRest = g.beat + GEM_REST; }
    if (result === 'miss') { this.charge(-0.1); return; }
    if (result !== 'free') this.charge(result === 'ahead' ? 0.08 : 0.05);
    if (result === 'late' || effect === 'double') return; // you're busy enough
    // A shuffled road needs its HOME chord for reading
    if (g.free && g.labelMode === 'shuffled') return;
    const free = this.freeBeats(g).filter(b => b > this.beat + 0.45);
    if (!free.length) return;
    this.since++;
    if (this.rng() > (g.free ? 0.8 : 0.15 + 0.2 * this.since)) return;

    const level = g.stage;
    const gems = this.gemsFor(level);
    const back = free.filter(b => b % 2 === 1); // 2 and 4
    const roomy = free.length >= 3;
    const can = {
      sparks: free.length >= 1, beam: back.length >= 1, 
      gem: free.length >= 2 && gems.length > 0,
      mix: roomy && back.includes(free[free.length - 1]) && this.seen.sparks && this.seen.beam,
    };
    let kinds = KINDS.filter(k => can[k] && level >= FROM[k] && (roomy || k === 'mix' || this.seen[k] || (k === 'gem' && this.seen[`gem:${gems[0]}`])));
    if (kinds.length > 1) kinds = kinds.filter(k => k !== this.last);
    if (!kinds.length) return;
    // Something new goes first
    const kind = kinds.find(k => !['mix', 'gem'].includes(k) && !this.seen[k]) || kinds[Math.floor(this.rng() * kinds.length)];
    this.start(kind, g, free, back);
  }

  start(kind, g, free, back) {
    const isNew = kind !== 'mix' && !this.seen[kind];
    const items = [];
    if (kind === 'sparks') this.trail(items, g, isNew ? free.slice(-2) : free.slice(0, 4), !isNew);
    if (kind === 'beam') items.push({ type: 'beam', beat: isNew ? back[back.length - 1] : back[Math.floor(this.rng() * back.length)] });
    if (kind === 'mix') {
      this.trail(items, g, free.slice(0, -1), true);
      items.push({ type: 'beam', beat: free[free.length - 1] });
    }
    if (kind === 'gem') this.offer(items, g, free);
    for (const it of items) it.state = 'coming';
    const trail = items.filter(it => it.type === 'spark');
    // You're off your lane for these, on purpose
    const roam = items.filter(it => it.lane !== undefined);
    if (roam.length) g.extraEnd = roam[roam.length - 1].beat;
    this.active = { kind, gate: g, items, trail, roam: roam.length > 0 };
    this.since = 0;
    this.last = kind;
    const offered = items.filter(it => it.type === 'gem').map(it => it.gem);
    const kindsMet = kind === 'mix' ? ['sparks', 'beam'] : kind === 'gem' ? offered.map(o => `gem:${o}`) : [kind];
    this.onEvent('start', { kind, isNew, gems: offered, seen: Math.min(...kindsMet.map(k => this.seen[k] || 0)), clam: items.some(i => i.type === 'clam') });
    for (const k of kindsMet) this.seen[k] = (this.seen[k] || 0) + 1;
  }

  // The gems that could turn up now: none while one's working or resting
  gemsFor(level) {
    if (this.armed || this.song.effect || this.beat < this.gemRest) return [];
    const can = Object.keys(GEMS).filter(k => level >= GEMS[k] && !(k === 'rootless' && this.song.rootless)
      && !(k === 'double' && !this.song.canDouble()) && !(STYLES.includes(k) && !this.song.suits(k)));
    // A new one goes first, and alone
    const fresh = can.find(k => !this.seen[`gem:${k}`]);
    if (fresh) return [fresh];
    for (let i = can.length - 1; i > 0; i--) { const j = Math.floor(this.rng() * (i + 1)); [can[i], can[j]] = [can[j], can[i]]; }
    const dares = can.filter(k => !STYLES.includes(k));
    const styles = can.filter(k => STYLES.includes(k) && k !== this.lastStyle);
    // A style or a dare first, evenly; beside it, if there's room, either
    const [a, b] = this.rng() < 0.5 ? [styles, dares] : [dares, styles];
    if (!a.length || !b.length) return a.concat(b);
    return this.rng() < 0.5 ? [a[0], b[0]] : [a[0], a[1] || b[0]];
  }

  // One gem beside your lane, or one on each side: steer into it to take it.
  // Never on the chord's own lane, where you might be heading anyway.
  offer(items, g, free) {
    const gems = this.gemsFor(g.stage), lanes = g.lanes;
    const i = Math.max(0, lanes.indexOf(this.game.deg));
    const sides = [i - 1, i + 1].filter(k => k >= 0 && k < lanes.length && lanes[k] !== g.lane);
    if (this.rng() < 0.5) sides.reverse();
    // Time to read it and make up your mind
    const beat = free[Math.min(free.length - 1, 2)];
    const two = sides.length > 1 && gems.length > 1 && free.length >= 3 && this.rng() < 0.45;
    sides.slice(0, two ? 2 : 1).forEach((k, n) => items.push({ type: 'gem', gem: gems[n], beat, lane: lanes[k], at: k, n: lanes.length }));
  }

  take(it) {
    it.state = 'caught';
    for (const other of this.active.items) if (other !== it && other.type === 'gem') other.state = 'gone';
    this.stats.gems++;
    this.armed = it.gem;
    if (STYLES.includes(it.gem)) this.lastStyle = it.gem;
    this.gemRest = this.beat + GEM_REST;
    [0, 1, 2].forEach(k => this.conductor.chime(this.chime(this.active.gate, k), this.beat + k / 6));
    this.onEvent('gem', { item: it, gem: it.gem });
    this.conductor.applyEffect(it.gem);
  }

  // Sparks wander off from the lane you're in, a lane at a time. A clam may
  // sit where you'd end up by not moving.
  trail(items, g, beats, clams) {
    const lanes = g.lanes;
    let i = Math.max(0, lanes.indexOf(this.game.deg));
    let dir = this.rng() < 0.5 ? 1 : -1;
    beats.forEach((beat, k) => {
      const was = i;
      const tight = k === 0 && beats.length > 1 && this.song.spbAt(beat) * (beat - this.beat) < 0.8;
      if (!tight) {
        if (this.rng() < 0.25) dir = -dir;
        if (i + dir < 0 || i + dir >= lanes.length) dir = -dir;
        i += dir;
      }
      items.push({ type: 'spark', beat, lane: lanes[i], at: i, n: lanes.length, k, midi: this.chime(g, k) });
      if (clams && i !== was && g.stage >= FROM.clam && this.rng() < 0.5) items.push({ type: 'clam', beat, lane: lanes[was], at: was, n: lanes.length });
    });
  }

  // The k-th note of the chord you're in, up where it sparkles
  chime(g, k) {
    const up = g.notes.slice(-3), n = up.length;
    return up[k % n] + 12 * (1 + Math.floor(k / n));
  }

  // ── PLAYING ──
  update(beat) {
    this.beat = beat;
    const a = this.active;
    if (!a) return;
    const sec = this.song.spbAt(beat);
    if (this.bot === 'perfect') this.botPlay(beat);
    for (const it of a.items) {
      if (it.state !== 'coming') continue;
      if (it.type === 'spark') {
        // Heard on the beat: by the audio clock, a moment before it's seen
        if (!it.sounded && this.game.deg === it.lane && this.conductor.due(it.beat)) { it.sounded = true; this.conductor.chime(it.midi, it.beat); }
        if (beat < it.beat) continue;
        if (this.game.laneAt(it.beat) === it.lane || (this.game.deg === it.lane && beat <= it.beat + GRACE / sec)) this.spark(it);
        else if (beat > it.beat + GRACE / sec) it.state = 'missed';
      } else if (it.type === 'gem') {
        if (beat < it.beat) continue;
        if (this.game.laneAt(it.beat) === it.lane) this.take(it);
        else if (beat > it.beat + GRACE / sec) it.state = 'missed';
        else if (this.game.deg === it.lane) this.take(it);
      } else if (it.type === 'clam') {
        if (beat < it.beat) continue;
        const hit = this.game.laneAt(it.beat) === it.lane;
        it.state = hit ? 'caught' : 'missed';
        if (hit) { this.charge(-0.08); this.conductor.clam(); this.onEvent('clam', { item: it }); }
      } else if (it.type === 'beam') {
        if (Math.abs(this.hopBeat - it.beat) * sec <= HOP) {
          if (!it.sounded) { it.sounded = true; this.conductor.crack(it.beat); }
          if (beat >= it.beat) {
            it.state = 'caught';
            this.stats.hops++;
            this.pay(Math.abs(this.hopBeat - it.beat) * sec < 0.08 ? 100 : 60, 0.1, 'beam', { item: it });
          }
        } else if (beat > it.beat + HOP / sec) it.state = 'missed';
      }
    }
    if (!a.riff && a.trail.length > 1 && a.trail.every(it => it.state === 'caught') && !a.items.some(it => it.type === 'clam' && it.state === 'caught')) {
      a.riff = true;
      this.stats.riffs++;
      this.pay(25 * a.trail.length, 0.08, 'riff', { item: a.trail[a.trail.length - 1] });
    }
  }

  spark(it) {
    it.state = 'caught';
    this.stats.sparks++;
    if (!it.sounded) { it.sounded = true; this.conductor.chime(it.midi); }
    this.pay(20, 0.04, 'spark', { item: it });
  }

  hop() {
    this.hopBeat = this.beat;
    this.onEvent('hop', {});
  }

  pay(points, charge, what, data) {
    const p = Math.round(points * (this.pocket ? 2 : 1) * this.game.scoreMult);
    this.game.score += p;
    this.stats.points += p;
    this.onEvent(what, { ...data, points: p });
    this.charge(charge);
  }

  charge(x) {
    if (this.pocket) return;
    this.meter = Math.max(0, Math.min(1, this.meter + x));
    if (this.meter < 1) return;
    this.meter = 0;
    this.pocketFrom = this.beat;
    this.stats.pockets++;
    this.onEvent('pocket', {});
  }

  // ── YOUR BASS, MEANWHILE ──
  // Chasing sparks (or a gem) isn't playing other notes: the root you hit rings on
  // until the next chord is called and you move for it.
  roaming() {
    const a = this.active;
    return !!(a && a.roam && a.gate.end !== null && this.beat < a.gate.end - 0.05);
  }
  bassLane(ev) {
    const a = this.active, deg = this.game.deg;
    if (!a || !a.roam || ev.first || ev.owner !== a.gate) return deg;
    const h = this.game.history;
    return h[h.length - 1].beat < a.gate.end - 0.05 ? a.gate.lane : deg;
  }

  botPlay(beat) {
    const a = this.active;
    const next = a.items.find(it => it.type !== 'clam' && it.state === 'coming' && it.beat > beat - 0.02);
    if (next && next.type !== 'beam' && beat > next.beat - 0.45) this.game.setDegree(next.lane, false);
    const beam = a.items.find(it => it.type === 'beam' && it.state === 'coming');
    if (beam && beat > beam.beat - 0.06 && Math.abs(this.hopBeat - beam.beat) > 0.3) this.hop();
  }
}
