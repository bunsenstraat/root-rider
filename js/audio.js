// Root Rider — audio engine.
//
// The approach comes from NoteChaser: render each instrument once into
// AudioBuffers (offline, off the main thread), then play them back
// scheduled on the audio clock, never on timers. Piano: additive partials
// with string inharmonicity plus a hammer thump. Bass: a modelled
// upright (upright.js). Drums: synthesised kit.
//
// Mix: piano / bass / drums / extras buses, each with a fader → master → safety limiter.

const SAMPLE_ANCHORS = [36, 48, 60, 72, 84];
const BASS_ANCHORS = [28, 31, 34, 37, 40, 43, 46, 49, 52, 55, 58];
const BASS_RATE = 24000; // plenty: there's nothing above 3 kHz

import { playChord, brightness, attackTime } from './touch.js';
import { renderUpright, renderGhost } from './upright.js';

export const BASS_LEVEL = 0.185; // bus level at 100 %: ~6 dB under the piano by loudness (measured)

// What each of the player's faders moves: the buses and their level at 100 %.
// The calibration click has a bus of its own, so it's never muted.
const FADERS = {
  piano: [['pianoBus', 1]], bass: [['bassBus', BASS_LEVEL]], drums: [['drumBus', 0.6]],
  extras: [['chimeBus', 1], ['guitarBus', 1.5]], // guitar: short strokes, about 8 dB under the piano (measured)
};

export const midiToFreq = m => 440 * Math.pow(2, (m - 69) / 12);

class Audio {
  constructor() {
    this.ctx = null;
    this.piano = new Map();   // anchor -> buffer
    this.bassBank = new Map(); // anchor -> { soft: [takes], firm: [takes] }
    this.bassTake = 0;
    this.ghosts = [];
    this.drums = {};
    this.ready = null;
    this.pianoTouch = 0;   // the player's Piano touch slider: −1 soft … 1 firm
    this.volumes = { piano: 1, bass: 1, drums: 1, extras: 1 }; // the mixer's faders, 0–1.5
    this.other = null; // twin()
  }

  setVolume(channel, v) {
    this.volumes[channel] = v;
    for (const a of [this, this.other]) if (a && a.ctx) {
      for (const [bus, level] of FADERS[channel]) a[bus].gain.setTargetAtTime(level * v, a.ctx.currentTime, 0.03);
    }
  }

  // A second set of channels on a clock of its own, with the same instruments
  // and faders: for the mixer, while the ride is paused
  twin() {
    if (!this.other) {
      this.other = Object.create(this);
      this.other.paused = false;
      this.other.connect();
    }
    return this.other;
  }

  init() {
    if (this.ctx) { this.resume(); return this.ready; }
    this.connect();
    this.attachResumeGuards();
    this.ready = this.renderAll();
    return this.ready;
  }

  // The channels: buses → room → master → limiter
  connect() {
    const ctx = this.ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });

    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -3;
    limiter.knee.value = 2;
    limiter.ratio.value = 12;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.2;
    limiter.connect(ctx.destination);

    this.master = ctx.createGain();
    this.master.gain.value = 0.9;
    this.master.connect(limiter);

    const bus = level => { const g = ctx.createGain(); g.gain.value = level; g.connect(this.master); return g; };
    // The piano is the question, so it leads; the bass (you) sits under it,
    // the drums under both. (Measured with tools in the README.)
    for (const [channel, buses] of Object.entries(FADERS)) {
      for (const [name, level] of buses) this[name] = bus(level * this.volumes[channel]);
    }
    this.clickBus = bus(0.6);

    // A little room on the piano and drums: a short synthetic reverb
    this.verb = ctx.createConvolver();
    this.verb.buffer = this.makeImpulse(1.6);
    const verbOut = ctx.createGain();
    verbOut.gain.value = 0.22;
    this.verb.connect(verbOut);
    verbOut.connect(this.master);
    const send = (src, amt) => { const g = ctx.createGain(); g.gain.value = amt; src.connect(g); g.connect(this.verb); };
    send(this.guitarBus, 0.18);
    send(this.pianoBus, 0.5);
    send(this.chimeBus, 0.5);
    send(this.drumBus, 0.25);
    send(this.bassBus, 0.12); // the same room, no more: low end gets muddy
  }

  get now() { return this.ctx ? this.ctx.currentTime : 0; }

  resume() {
    if (this.ctx && this.ctx.state !== 'running' && !this.paused) this.ctx.resume().catch(() => {});
  }

  // iOS suspends or "interrupts" the context on a call, lock or tab switch
  // and never resumes it by itself.
  attachResumeGuards() {
    const resume = () => this.resume();
    document.addEventListener('visibilitychange', () => { if (!document.hidden) resume(); });
    window.addEventListener('focus', resume);
    document.addEventListener('pointerdown', resume, { passive: true });
    document.addEventListener('keydown', resume);
  }

  pause() { this.paused = true; if (this.ctx) return this.ctx.suspend(); }
  unpause() { this.paused = false; if (this.ctx) return this.ctx.resume(); }

  // The audio time being heard right now (output latency included), in the
  // context's own timeline. getOutputTimestamp is the precise way; the
  // fallback subtracts the reported latency.
  heardTime() {
    const ctx = this.ctx;
    if (!ctx) return 0;
    if (ctx.getOutputTimestamp) {
      const ts = ctx.getOutputTimestamp();
      if (ts.contextTime > 0 && ts.performanceTime > 0) {
        const t = ts.contextTime + (performance.now() - ts.performanceTime) / 1000;
        // Never run ahead of what's been rendered, never behind by > 0.5 s
        return Math.min(ctx.currentTime, Math.max(t, ctx.currentTime - 0.5));
      }
    }
    return ctx.currentTime - (ctx.outputLatency || 0) - (ctx.baseLatency || 0);
  }

  // ── RENDERING ──
  async renderAll() {
    const sr = this.ctx.sampleRate;
    for (const a of BASS_ANCHORS) {
      this.bassBank.set(a, { soft: [this.takeBass(a, 0.35)], firm: [this.takeBass(a, 0.85)] });
      if (this.bassBank.size % 4 === 0) await new Promise(done => setTimeout(done)); // let the page breathe
    }
    this.ghosts = [0, 1, 2].map(() => this.keepBass(renderGhost({ sr: BASS_RATE })));
    const drumJobs = {
      kick: () => this.renderKick(sr),
      ride: () => this.renderRide(sr, false),
      rideBell: () => this.renderRide(sr, true),
      chick: () => this.renderChick(sr),
      snare: () => this.renderSnare(sr),
      click: () => this.renderClick(sr, 1760),
      clickHi: () => this.renderClick(sr, 2640),
      crash: () => this.renderCrash(sr),
      rim: () => this.renderRim(sr),
      shaker: () => this.renderShaker(sr),
      surdo: () => this.renderTone(sr, 0.7, [[62, 1], [124, 0.35], [187, 0.12]], 0.6),
      tamborim: () => this.renderTone(sr, 0.1, [[640, 1], [1270, 0.7], [2210, 0.5]], 0.05),
      tambourine: () => this.renderTambourine(sr),
      hat: () => this.renderHiss(sr, 0.06, 'highpass', 7500, 0.045),
      dust: () => this.renderHiss(sr, 0.22, 'bandpass', 1500, 0.15),
      crackle: () => this.renderCrackle(sr),
      tomHi: () => this.renderTone(sr, 0.45, [[158, 1], [251, 0.4], [340, 0.15]], 0.32),
      tomLo: () => this.renderTone(sr, 0.55, [[104, 1], [166, 0.4], [229, 0.15]], 0.42),
      snap: () => this.renderSnap(sr),
      openHat: () => this.renderHiss(sr, 0.3, 'highpass', 6800, 0.24),
      clap: () => this.renderClap(sr),
      scratch: () => this.renderHiss(sr, 0.07, 'bandpass', 2300, 0.04),
    };
    for (const [k, f] of Object.entries(drumJobs)) this.drums[k] = await f();
    this.strings = [62, 66, 70].map(m => this.renderString(m, sr));
    const order = [...SAMPLE_ANCHORS].sort((a, b) => Math.abs(a - 60) - Math.abs(b - 60));
    for (const a of order) this.piano.set(a, await this.renderPiano(a, sr));
    this.moreTakes(); // not awaited: you can play already
  }

  keepBass(d) { const b = this.ctx.createBuffer(1, d.length, BASS_RATE); b.copyToChannel(d, 0); return b; }
  takeBass(midi, firm) { return this.keepBass(renderUpright({ freq: midiToFreq(midi), sr: BASS_RATE, firm })); }
  // Second takes of every bass note, a little at a time in the background
  async moreTakes() {
    for (const [a, takes] of this.bassBank) for (const [k, firm] of [['firm', 0.85], ['soft', 0.35]]) {
      await new Promise(done => setTimeout(done, 80));
      takes[k].push(this.takeBass(a, firm));
    }
  }

  // A vibraphone-ish chime for the bonuses: two partials, struck softly
  vibe(midi, when, level = 0.3) {
    const ctx = this.ctx, f = midiToFreq(midi);
    for (const [ratio, amp, ring] of [[1, 1, 1.1], [3.98, 0.22, 0.25]]) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = f * ratio;
      g.gain.setValueAtTime(0.0001, when);
      g.gain.linearRampToValueAtTime(level * amp * 0.35, when + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, when + ring);
      o.connect(g); g.connect(this.chimeBus);
      o.start(when); o.stop(when + ring + 0.02);
    }
  }

  // A clean electric guitar string (a plucked delay line), picked near the
  // bridge. Comes with the pitch it really has: a delay is whole samples
  renderString(midi, sr) {
    const n = Math.round(sr / midiToFreq(midi) + 0.5), len = Math.round(sr * 0.5), pick = Math.round(n * 0.13);
    const loop = new Float32Array(n), raw = Array.from({ length: n }, () => Math.random() * 2 - 1);
    for (let i = 0; i < n; i++) loop[i] = raw[i] - raw[(i - pick + n) % n];
    const buf = this.ctx.createBuffer(1, len, sr), d = buf.getChannelData(0);
    let low = 0;
    for (let i = 0; i < len; i++) {
      const x = loop[i % n];
      loop[i % n] = 0.996 * 0.5 * (x + loop[(i + 1) % n]);
      low += 0.035 * (x - low); // a single coil has little bottom
      d[i] = x - low;
    }
    return { buf: this.normalise(buf), freq: sr / (n - 0.5) };
  }

  // One stroke: notes low to high, or null for a muted scratch
  guitar(notes, when, { dur = 0.13, level = 1, cutoff = 6000 } = {}) {
    if (!notes) { this.playBuffer(this.drums.scratch, when, { level: 0.3 * level, bus: this.guitarBus, pan: -0.35, cutoff: Math.max(2500, cutoff) }); return; }
    notes.forEach((m, i) => {
      const f = midiToFreq(m), s = this.strings.reduce((a, b) => (Math.abs(b.freq - f) < Math.abs(a.freq - f) ? b : a));
      this.playBuffer(s.buf, when + i * 0.005, { rate: f / s.freq, dur, level: 0.34 * level, bus: this.guitarBus, pan: -0.35, cutoff });
    });
  }

  makeImpulse(seconds) {
    const sr = this.ctx.sampleRate;
    const n = Math.floor(sr * seconds);
    const buf = this.ctx.createBuffer(2, n, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < n; i++) {
        const t = i / n;
        lp += 0.35 * ((Math.random() * 2 - 1) - lp); // darken the tail
        d[i] = lp * Math.pow(1 - t, 2.6) * (i < sr * 0.012 ? i / (sr * 0.012) : 1);
      }
    }
    return buf;
  }

  normalise(buf, peakTo = 0.95) {
    for (let c = 0; c < buf.numberOfChannels; c++) {
      const d = buf.getChannelData(c);
      const n = d.length;
      const fade = Math.min(n, Math.round(0.03 * buf.sampleRate));
      for (let i = 0; i < fade; i++) d[n - 1 - i] *= i / fade;
    }
    let peak = 0;
    for (let c = 0; c < buf.numberOfChannels; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (a > peak) peak = a; }
    }
    if (peak > 0) {
      const g = peakTo / peak;
      for (let c = 0; c < buf.numberOfChannels; c++) {
        const d = buf.getChannelData(c);
        for (let i = 0; i < d.length; i++) d[i] *= g;
      }
    }
    return buf;
  }

  // Piano: partials stretched by inharmonicity, each decaying faster than
  // the one below, plus a band-passed noise hammer. (NoteChaser's recipe.)
  async renderPiano(midi, sr) {
    const f0 = midiToFreq(midi);
    const dur = Math.max(1.4, Math.min(4.0, 340 / f0 + 1.1));
    const oac = new OfflineAudioContext(1, Math.ceil(sr * dur), sr);
    const out = oac.createGain();
    out.connect(oac.destination);
    const B = 0.0004;
    for (let k = 1; k <= 16; k++) {
      const f = f0 * k * Math.sqrt(1 + B * k * k);
      if (f > sr * 0.45) break;
      const amp = Math.pow(k, -1.4) * (k % 2 === 0 ? 0.72 : 1);
      const decay = Math.min(dur, dur / (1 + 0.7 * (k - 1)));
      const osc = oac.createOscillator();
      osc.frequency.value = f;
      const g = oac.createGain();
      g.gain.setValueAtTime(0.0001, 0);
      g.gain.linearRampToValueAtTime(amp, 0.004);
      g.gain.exponentialRampToValueAtTime(amp * 0.0004, decay);
      osc.connect(g); g.connect(out);
      osc.start(0); osc.stop(dur);
    }
    const nlen = Math.ceil(sr * 0.05);
    const nb = oac.createBuffer(1, nlen, sr);
    const nd = nb.getChannelData(0);
    for (let i = 0; i < nlen; i++) nd[i] = Math.random() * 2 - 1;
    const ns = oac.createBufferSource();
    ns.buffer = nb;
    const bp = oac.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = Math.min(f0 * 3.5, sr * 0.35);
    bp.Q.value = 0.8;
    const ng = oac.createGain();
    ng.gain.setValueAtTime(0.6, 0);
    ng.gain.exponentialRampToValueAtTime(0.0005, 0.045);
    ns.connect(bp); bp.connect(ng); ng.connect(out);
    ns.start(0);
    return this.normalise(await oac.startRendering());
  }

  async offline(dur, sr, build, channels = 1) {
    const oac = new OfflineAudioContext(channels, Math.ceil(sr * dur), sr);
    build(oac);
    return this.normalise(await oac.startRendering());
  }

  noiseSource(oac, dur) {
    const n = Math.ceil(oac.sampleRate * dur);
    const b = oac.createBuffer(1, n, oac.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const s = oac.createBufferSource();
    s.buffer = b;
    return s;
  }

  renderKick(sr) {
    return this.offline(0.4, sr, oac => {
      const o = oac.createOscillator();
      o.frequency.setValueAtTime(120, 0);
      o.frequency.exponentialRampToValueAtTime(48, 0.12);
      const g = oac.createGain();
      g.gain.setValueAtTime(1, 0);
      g.gain.exponentialRampToValueAtTime(0.001, 0.38);
      o.connect(g); g.connect(oac.destination);
      o.start(0); o.stop(0.4);
    });
  }

  // Metallic partials (inharmonic square waves) through a high-pass: the
  // usual way to fake a cymbal. The bell variant rings a pitched ping on top.
  renderRide(sr, bell) {
    const dur = bell ? 1.6 : 1.3;
    return this.offline(dur, sr, oac => {
      const out = oac.createGain();
      out.gain.setValueAtTime(1, 0);
      out.gain.exponentialRampToValueAtTime(0.001, dur);
      const hp = oac.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 5200;
      hp.connect(out);
      out.connect(oac.destination);
      [1, 1.342, 1.2312, 1.6532, 1.9523, 2.1523].forEach(r => {
        const o = oac.createOscillator();
        o.type = 'square';
        o.frequency.value = 420 * r;
        const g = oac.createGain(); g.gain.value = 0.25;
        o.connect(g); g.connect(hp);
        o.start(0); o.stop(dur);
      });
      const nz = this.noiseSource(oac, dur);
      const nf = oac.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 9000; nf.Q.value = 0.6;
      const ng = oac.createGain();
      ng.gain.setValueAtTime(0.9, 0);
      ng.gain.exponentialRampToValueAtTime(0.02, 0.08);
      nz.connect(nf); nf.connect(ng); ng.connect(out);
      nz.start(0);
      if (bell) {
        const p = oac.createOscillator(); p.frequency.value = 2380;
        const pg = oac.createGain();
        pg.gain.setValueAtTime(0.25, 0);
        pg.gain.exponentialRampToValueAtTime(0.001, dur);
        p.connect(pg); pg.connect(oac.destination);
        p.start(0); p.stop(dur);
      }
    });
  }

  renderChick(sr) {
    return this.offline(0.12, sr, oac => {
      const nz = this.noiseSource(oac, 0.12);
      const f = oac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 7000; f.Q.value = 1.2;
      const g = oac.createGain();
      g.gain.setValueAtTime(0.001, 0);
      g.gain.linearRampToValueAtTime(1, 0.004);
      g.gain.exponentialRampToValueAtTime(0.001, 0.09);
      nz.connect(f); f.connect(g); g.connect(oac.destination);
      nz.start(0);
    });
  }

  renderSnare(sr) {
    return this.offline(0.25, sr, oac => {
      const nz = this.noiseSource(oac, 0.25);
      const f = oac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2600; f.Q.value = 0.7;
      const g = oac.createGain();
      g.gain.setValueAtTime(1, 0);
      g.gain.exponentialRampToValueAtTime(0.001, 0.2);
      nz.connect(f); f.connect(g); g.connect(oac.destination);
      nz.start(0);
      const o = oac.createOscillator(); o.frequency.value = 190;
      const og = oac.createGain();
      og.gain.setValueAtTime(0.5, 0);
      og.gain.exponentialRampToValueAtTime(0.001, 0.08);
      o.connect(og); og.connect(oac.destination);
      o.start(0); o.stop(0.1);
    });
  }

  renderCrash(sr) {
    return this.offline(2.2, sr, oac => {
      const nz = this.noiseSource(oac, 2.2);
      const f = oac.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 4000;
      const g = oac.createGain();
      g.gain.setValueAtTime(1, 0);
      g.gain.exponentialRampToValueAtTime(0.001, 2.1);
      nz.connect(f); f.connect(g); g.connect(oac.destination);
      nz.start(0);
    });
  }

  renderClick(sr, freq) {
    return this.offline(0.05, sr, oac => {
      const o = oac.createOscillator(); o.frequency.value = freq;
      const g = oac.createGain();
      g.gain.setValueAtTime(1, 0);
      g.gain.exponentialRampToValueAtTime(0.001, 0.045);
      o.connect(g); g.connect(oac.destination);
      o.start(0); o.stop(0.05);
    });
  }

  // Cross-stick: a short woody knock
  renderRim(sr) {
    return this.offline(0.09, sr, oac => {
      for (const [f, a] of [[820, 1], [1730, 0.6], [2950, 0.25]]) {
        const o = oac.createOscillator(); o.type = 'triangle'; o.frequency.value = f;
        const g = oac.createGain();
        g.gain.setValueAtTime(a, 0);
        g.gain.exponentialRampToValueAtTime(0.001, 0.055);
        o.connect(g); g.connect(oac.destination);
        o.start(0); o.stop(0.09);
      }
    });
  }

  renderShaker(sr) {
    return this.offline(0.1, sr, oac => {
      const n = this.noiseSource(oac, 0.1);
      const f = oac.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 6500;
      const g = oac.createGain();
      g.gain.setValueAtTime(0.001, 0);
      g.gain.linearRampToValueAtTime(1, 0.018);
      g.gain.exponentialRampToValueAtTime(0.001, 0.085);
      n.connect(f); f.connect(g); g.connect(oac.destination);
      n.start(0);
    });
  }

  // A few partials dying away together: skins
  renderTone(sr, dur, partials, decay) {
    return this.offline(dur, sr, oac => {
      for (const [f, a] of partials) {
        const o = oac.createOscillator(); o.frequency.setValueAtTime(f * 1.12, 0); o.frequency.exponentialRampToValueAtTime(f, 0.03);
        const g = oac.createGain();
        g.gain.setValueAtTime(0.0001, 0);
        g.gain.linearRampToValueAtTime(a, 0.002);
        g.gain.exponentialRampToValueAtTime(0.0005, decay);
        o.connect(g); g.connect(oac.destination);
        o.start(0); o.stop(dur);
      }
    });
  }

  // A burst of filtered noise: lo-fi hat and snare
  renderHiss(sr, dur, type, freq, decay) {
    return this.offline(dur, sr, oac => {
      const n = this.noiseSource(oac, dur);
      const f = oac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = 0.6;
      const g = oac.createGain();
      g.gain.setValueAtTime(1, 0);
      g.gain.exponentialRampToValueAtTime(0.001, decay);
      n.connect(f); f.connect(g); g.connect(oac.destination);
      n.start(0);
    });
  }

  // Little jingles, each with its own pitch, over a tap on the skin
  renderTambourine(sr) {
    return this.offline(0.22, sr, oac => {
      const n = this.noiseSource(oac, 0.2);
      for (const [f, a, d] of [[5200, 0.8, 0.16], [7400, 1, 0.13], [9300, 0.8, 0.1], [900, 0.35, 0.03]]) {
        const bp = oac.createBiquadFilter(), g = oac.createGain();
        bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = f > 1000 ? 9 : 1;
        g.gain.setValueAtTime(a, 0);
        g.gain.exponentialRampToValueAtTime(0.001, d);
        n.connect(bp); bp.connect(g); g.connect(oac.destination);
      }
      n.start(0);
    });
  }

  // Hands: three quick bursts, then the room
  renderClap(sr) {
    return this.offline(0.3, sr, oac => {
      for (const [at, a, len] of [[0, 0.8, 0.012], [0.011, 0.7, 0.012], [0.023, 1, 0.16]]) {
        const n = this.noiseSource(oac, 0.28), bp = oac.createBiquadFilter(), g = oac.createGain();
        bp.type = 'bandpass'; bp.frequency.value = 1250; bp.Q.value = 1.1;
        g.gain.setValueAtTime(0, 0);
        g.gain.setValueAtTime(a, at);
        g.gain.exponentialRampToValueAtTime(0.001, at + len);
        n.connect(bp); bp.connect(g); g.connect(oac.destination);
        n.start(0);
      }
    });
  }
  // A few people snapping their fingers, not quite together
  renderSnap(sr) {
    return this.offline(0.16, sr, oac => {
      for (const [at, f, a] of [[0, 1900, 1], [0.009, 2300, 0.7], [0.017, 1650, 0.6]]) {
        const n = this.noiseSource(oac, 0.12), bp = oac.createBiquadFilter(), g = oac.createGain();
        bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = 3.5;
        g.gain.setValueAtTime(0, 0);
        g.gain.setValueAtTime(a, at);
        g.gain.exponentialRampToValueAtTime(0.001, at + 0.07);
        n.connect(bp); bp.connect(g); g.connect(oac.destination);
        n.start(0);
      }
    });
  }

  // Dust on a record: a few ticks. One beat's worth, it overlaps the next
  renderCrackle(sr) {
    return this.offline(1, sr, oac => {
      const b = oac.createBuffer(1, sr, sr), d = b.getChannelData(0);
      for (let k = 0; k < 14; k++) {
        const at = Math.floor(Math.random() * sr * 0.95), a = 0.2 + 0.8 * Math.random() ** 3;
        for (let i = 0; i < 60; i++) d[at + i] += (Math.random() * 2 - 1) * a * Math.exp(-i / 12);
      }
      const s = oac.createBufferSource(); s.buffer = b;
      const f = oac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 5000;
      s.connect(f); f.connect(oac.destination); s.start(0);
    });
  }

  // ── PLAYBACK ──
  playBuffer(buf, when, { rate = 1, level = 1, dur = null, bus = this.drumBus, pan = 0, cutoff = 0, attack = 0 } = {}) {
    const ctx = this.ctx;
    const start = Math.max(when, ctx.currentTime);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    const g = ctx.createGain();
    if (attack) { g.gain.setValueAtTime(0.0001, start); g.gain.linearRampToValueAtTime(level, start + attack); }
    else g.gain.setValueAtTime(level, start);
    let node = g;
    if (pan && ctx.createStereoPanner) {
      const p = ctx.createStereoPanner(); p.pan.value = pan;
      g.connect(p); node = p;
    }
    if (cutoff) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.value = Math.min(cutoff, ctx.sampleRate * 0.45); f.Q.value = 0.4;
      src.connect(f); f.connect(g);
    } else src.connect(g);
    node.connect(bus);
    const natural = buf.duration / rate;
    const end = dur == null ? natural : Math.min(dur, natural);
    if (dur != null && dur < natural) {
      const fade = Math.min(0.08, end * 0.4);
      g.gain.setValueAtTime(level, start + end - fade);
      g.gain.exponentialRampToValueAtTime(0.0008, start + end);
    }
    src.start(start);
    src.stop(start + end + 0.02);
    return {
      start, src, gain: g,
      // Not started yet: make sure it never plays
      cancel() {
        try { g.gain.cancelScheduledValues(0); g.gain.value = 0; src.stop(ctx.currentTime); } catch (e) {}
      },
      stop(at) {
        const t = Math.max(at, ctx.currentTime);
        try {
          g.gain.cancelScheduledValues(t);
          g.gain.setValueAtTime(g.gain.value || level, t);
          g.gain.exponentialRampToValueAtTime(0.0008, t + 0.03);
          src.stop(t + 0.05);
        } catch (e) { /* already stopped */ }
      },
    };
  }

  drum(name, when, level = 1, pan = 0, bus = this.drumBus) {
    const b = this.drums[name];
    if (b) this.playBuffer(b, when, { level, pan, bus });
  }

  // A loaded SoundFont replaces the built-in piano (set by soundfont.js
  // users; returns falsy for keys the font doesn't cover)
  pianoNote(midi, when, dur, level, velocity) {
    if (this.pianoOverride && this.pianoOverride(midi, Math.max(when, this.ctx.currentTime), dur, level, velocity, this)) return;
    let best = null;
    for (const a of this.piano.keys()) if (best === null || Math.abs(midi - a) < Math.abs(midi - best)) best = a;
    if (best === null) return;
    this.playBuffer(this.piano.get(best), when, {
      rate: Math.pow(2, (midi - best) / 12), level, dur, bus: this.pianoBus,
      pan: Math.max(-0.4, Math.min(0.4, (midi - 64) / 40)),
      cutoff: brightness(velocity, midi), attack: attackTime(velocity),
    });
  }

  // touch: how firmly (0–1); bassed: the lowest note is a left-hand root
  chord(notes, when, dur, touch = 0.9, bassed = false) {
    for (const n of playChord(notes, touch, { bassed, feel: this.pianoTouch })) {
      this.pianoNote(n.midi, when + n.delay, dur, n.gain, n.velocity);
    }
  }

  // firm: how hard the finger digs in (0–1). Never the same take twice in a
  // row, never quite the same level or pitch: hands, not a machine
  bass(midi, when, dur, level = 0.9, firm = 0.8) {
    let best = BASS_ANCHORS[0];
    for (const a of BASS_ANCHORS) if (Math.abs(midi - a) < Math.abs(midi - best)) best = a;
    const takes = this.bassBank.get(best)[firm + (Math.random() - 0.5) * 0.3 > 0.6 ? 'firm' : 'soft'];
    const buf = takes[this.bassTake = (this.bassTake + 1) % takes.length];
    const rate = Math.pow(2, (midi - best + (Math.random() - 0.5) * 0.07) / 12);
    return this.playBuffer(buf, when, { rate, level: level * (0.94 + Math.random() * 0.12), dur, bus: this.bassBus });
  }
  bassGhost(when, level = 0.5) {
    this.playBuffer(this.ghosts[Math.floor(Math.random() * this.ghosts.length)], when, { level, bus: this.bassBus });
  }
}

export const audio = new Audio();
