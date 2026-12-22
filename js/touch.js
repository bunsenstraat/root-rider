// Root Rider — the pianist's hands: how hard, and how evenly, each note of a
// chord is struck. Pure numbers (no audio), so it can be tested.
//
// Velocity is about tone as much as volume: a softly played piano is rounder,
// not just quieter. So every note gets a velocity (which sample layer, how
// bright) and a gain (how loud), and the two go together.

// How firmly a comping hit lands (0–1, from the chart) → MIDI velocity. A
// new chord comes at about 78, clear but not hammered; an off-beat at 57.
export const touchToVelocity = t => 34 + 46 * t;

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

// notes: low to high. bassed: the lowest is a left-hand root. feel: the
// player's touch setting, −1 (velvet) to 1 (firm).
export function playChord(notes, touch, { bassed = false, feel = 0, rng = Math.random } = {}) {
  const base = touchToVelocity(touch);
  const n = notes.length;
  const lean = (rng() - 0.5) * 4;      // this chord a touch firmer or softer
  const late = rng() * 0.005;
  const spread = 0.004 + rng() * 0.005; // seconds between fingers
  let at = late;
  return notes.map((midi, i) => {
    // The top voice sings, the inner ones sit back, the root is just there
    const voice = i === n - 1 ? 5 : bassed && i === 0 ? -3 : -6;
    const v = base + voice + lean + (rng() - 0.5) * 5;
    const out = {
      midi,
      velocity: Math.round(clamp(v + feel * 20, 18, 118)),
      gain: 0.8 * Math.pow(clamp(v, 18, 110) / 78, 1.7) * (1 + 0.15 * feel) / Math.sqrt(n) * 0.84,
      delay: at,
    };
    at += spread * (0.6 + rng() * 0.8);
    return out;
  });
}

// Where a note's tone is rolled off: soft hammers don't excite the high
// partials. High notes keep theirs. layered: the samples already have the
// touch in them, so only take the edge off.
export function brightness(velocity, midi, layered = false) {
  const f = 2100 * Math.pow(2, (velocity - 78) / 20) * (layered ? 2.6 : 1);
  const f0 = 440 * Math.pow(2, (midi - 69) / 12);
  return clamp(Math.max(f, f0 * 2), 700, 18000);
}
// A soft hammer also takes a moment longer
export const attackTime = velocity => 0.001 + 0.007 * (1 - clamp(velocity, 1, 127) / 127);
