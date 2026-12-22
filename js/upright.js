// Root Rider — an upright bass, plucked with a finger. Pure DSP, no Web Audio,
// so it can be measured in Node.
//
// The string is a sum of partials, each with its own level and decay:
//  - where and how hard it's plucked sets their levels (a finger is wide and
//    soft: hardly anything above 1 kHz, unlike a pick or a noise burst)
//  - a string swings two ways at once, one dying fast, one slowly: a clear
//    front, then a long ring
//  - "mwah": the string blooms against the fingerboard, a band of overtones
//    that opens after the pluck and slides down
//  - the pluck stretches the string, so the pitch starts a hair sharp
// Around it a body: wood and air that ring at their own pitches whatever the
// note, and knock when the finger lets go.
// Tuned against a sampled acoustic bass: overtone levels, attack and decay.

const TAU = Math.PI * 2;
const db = x => Math.pow(10, x / 20);

// The body's resonances: [Hz, width in octaves, dB]
const BODY = [[62, 0.35, 2.5], [108, 0.3, 3.5], [185, 0.3, 2.5], [330, 0.35, 2], [560, 0.4, 3], [900, 0.45, 2]];
function body(f) {
  let g = 0;
  for (const [f0, w, a] of BODY) { const x = Math.log2(f / f0) / w; g += a * Math.exp(-x * x); }
  return db(g);
}

// firm: 0 (soft) … 1 (dug in). Returns samples, even in loudness across notes.
export function renderUpright({ freq, sr, firm = 0.6, rng = Math.random, dur = 2.2 }) {
  const n = Math.floor(sr * dur), out = new Float32Array(n);
  const vary = x => (rng() * 2 - 1) * x;
  const pluck = 0.27 + vary(0.035);              // along the string: over the end of the fingerboard
  const reach = (260 + 330 * firm) * (1 + vary(0.12)); // how far up a finger excites it, Hz
  const ring = 1.5 * Math.pow(55 / freq, 0.35) * (1 + vary(0.08));
  const mwah = (0.7 + 0.8 * firm) * (1 + vary(0.25)), mwahAt = 0.07 + rng() * 0.03;
  const soft = 0.011 - 0.005 * firm;             // the finger rolling off, s
  const BLOCK = 32, blocks = Math.ceil(n / BLOCK);

  for (let k = 1; k <= 28; k++) {
    const f = k * freq * Math.sqrt(1 + 0.00009 * k * k);
    if (f > 3200 || f > sr * 0.45) break;
    const level = Math.max(0.12, Math.abs(Math.sin(k * Math.PI * pluck))) / Math.pow(k, 0.9)
      * Math.exp(-f / reach * 0.62) * body(f) * db(vary(k === 1 ? 0.5 : 2));
    // High partials die sooner
    const slow = ring / (1 + 0.32 * (k - 1)), fast = slow * 0.22, split = 0.45 + vary(0.1);
    let phase = k === 1 ? 0 : vary(0.5), s = Math.sin(phase), c = Math.cos(phase), a0 = 0;
    for (let b = 0; b < blocks; b++) {
      const t = ((b + 1) * BLOCK) / sr;
      const lift = (1 - Math.exp(-t / mwahAt)) * Math.exp(-t / 0.55);
      const centre = 260 + 520 * Math.exp(-t / 0.16);
      const x = Math.log2(f / centre) / 0.7;
      const a1 = level * (1 - Math.exp(-Math.pow(t / soft, 1.5)))
        * (split * Math.exp(-t / fast) + (1 - split) * Math.exp(-t / slow))
        * (1 + (k > 1 ? 2.2 * mwah * lift * Math.exp(-x * x) : 0));
      if (t > 0.1 && a1 < 5e-5) break;
      const w = TAU * f * (1 + 0.006 * firm * Math.exp(-t / 0.035)) / sr, cw = Math.cos(w), sw = Math.sin(w);
      for (let i = 0, at = b * BLOCK; i < BLOCK && at < n; i++, at++) {
        out[at] += s * (a0 + (a1 - a0) * i / BLOCK);
        const s1 = s * cw + c * sw; c = c * cw - s * sw; s = s1;
      }
      a0 = a1;
    }
  }

  knock(out, sr, 0.10 + 0.12 * firm, rng);
  finger(out, sr, 0.012 + 0.03 * firm, rng);
  return even(out, sr);
}

// A ghost note: the string stopped by the left hand. Knock and skin, no pitch
export function renderGhost({ sr, rng = Math.random }) {
  const out = new Float32Array(Math.floor(sr * 0.16));
  knock(out, sr, 0.5, rng, 0.7);
  finger(out, sr, 0.1, rng);
  let peak = 0;
  for (const x of out) peak = Math.max(peak, Math.abs(x));
  return out.map((x, i) => (x / peak) * 0.6 * Math.min(1, (out.length - i) / (sr * 0.02)));
}

// The body, knocked by the pluck
function knock(out, sr, level, rng, short = 1) {
  for (const [f, tau, a] of [[96, 0.05, 1], [171, 0.035, 0.7], [283, 0.022, 0.45], [455, 0.014, 0.25]]) {
    const w = TAU * f * (1 + (rng() - 0.5) * 0.06) / sr, len = Math.min(out.length, Math.floor(sr * tau * 7));
    for (let i = 0; i < len; i++) { const t = i / sr; out[i] += level * a * Math.sin(w * i) * Math.min(1, t / 0.003) * Math.exp(-t / (tau * short)); }
  }
}

// Skin leaving the string: a breath of dark noise
function finger(out, sr, level, rng) {
  const k = 1 - Math.exp(-TAU * 1100 / sr), h = 1 - Math.exp(-TAU * 250 / sr);
  let a = 0, b = 0, l = 0;
  const len = Math.min(out.length, Math.floor(sr * 0.05));
  for (let i = 0; i < len; i++) {
    const t = i / sr;
    a += k * (rng() * 2 - 1 - a); b += k * (a - b); l += h * (b - l);
    out[i] += level * 3 * (b - l) * Math.min(1, t / 0.004) * Math.exp(-t / 0.011);
  }
}

// Every note equally loud, as an ear (and a small speaker) hears it: by its
// level above ~120 Hz as much as by all of it
function even(out, sr) {
  const k = 1 - Math.exp(-TAU * 120 / sr), len = Math.min(out.length, Math.floor(sr * 0.5));
  let l = 0, all = 0, upper = 0, peak = 0;
  for (let i = 0; i < len; i++) { const x = out[i]; l += k * (x - l); all += x * x; upper += (x - l) * (x - l); }
  for (const x of out) peak = Math.max(peak, Math.abs(x));
  const g = Math.min(0.25 / Math.sqrt((0.5 * all + 0.5 * upper) / len), 0.98 / peak);
  const fade = Math.floor(sr * 0.05);
  for (let i = 0; i < out.length; i++) out[i] *= g * Math.min(1, (out.length - i) / fade);
  return out;
}
