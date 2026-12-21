# Root Rider

An ear-training arcade game. A trio is playing — drums and a piano — but
there's no bass player. **You are the bass.** Your hoverbike rides a road
whose lanes are scale degrees; at every glowing gate (a downbeat) your bass
note sounds from the lane you're in. Be on the chord's root and you lock in
with the band. Be anywhere else and you'll *hear* it.

You think you're steering. You're actually learning to hear functional
harmony — roots as degrees, and then whole progressions — in time, over a
groove.

## How it plays

New players get a **guided first ride** (about 90 seconds; also on the title
screen as *First ride*): the bike plays the bass by itself, then plays a wrong
note on purpose so you hear the clash, then hands over — first with the right
lane glowing, then glowing only at the last moment, then on your own. No
shields, nothing saved to your mastery.

- **Lanes are degrees.** `I` is home. Each new key opens with a free **HOME**
  chord: the tonic, with the bass on it, so you can hear where I is.
- **Listen in the shimmer.** The glowing stretch of road before a gate is
  where the piano plays the next chord *early* (the "call") so you have time
  to hear it. Your bass never stops: half notes on 1 and 3 of every bar. Hold
  the old root through the call like a real bassist and move by the
  downbeat — or move as soon as you've heard it.
- **That note is you.** Each time your bass note plays, a ring pulses out
  from the bike and the corner readout shows it (`your bass: D ii`):
  green on the root, red off it, gold on a HOME chord, lilac while you're
  still holding the old root under a chord that's just been called.
- **Labels fade** as you master each degree (stored per degree across
  sessions) and come back when you start missing it.
- **Misses teach.** The right lane lights amber, yours red, and the pop-up
  names the chord (`it was ii · D-7`). After each phrase a sign names what
  you just played (`That was ii-V-I in E♭`).
- **Ride ahead of the band.** From stage 3 each progression plays twice,
  like a chorus. Be in the right lane *before* the piano plays the chord
  (having been on the previous root) and you score **AHEAD!** (150 vs 100).
  A progression you haven't heard yet is always called at least two beats
  early: you can't be expected to predict a coin flip.
- Combo multiplier up to ×4; three shields; every 12 in a row (and every
  new stage) gives one back. LATE (fixed within the grace window) keeps
  your combo at half points.

### Stages

| # | Stage | Lanes | What changes |
|---|-------|-------|--------------|
| 1 | Home Lights | I IV V | Call-and-answer: a whole bar to listen. 88 bpm |
| 2 | Two-Five Junction | I ii IV V vi | ii-V-I, turnarounds and friends, voice-led in A/B/C positions |
| 3 | Night Shift | + iii | One chord per bar, called two beats early; progressions repeat |
| 4 | Pushed | same | Called one beat early (new progressions still get two) |
| 5 | Ahead of the Band | same | A swung-eighth anticipation, like a real comper, with a wider late window. A quick ear survives on LATE; knowing the changes scores AHEAD. Endless, speeding up |

### The piano

- **A/B/C positions, voice-led.** The piano comps in your A/B/C system
  (root in the left hand; A = 1 3 5 7, B = 1 7 3 5, C = 1 5 7 3). Each
  phrase is planned as a whole: the upper voices move as little as possible,
  the position alternates when the root moves by a 4th, and ♭7ths resolve
  down by step (vi→ii G→F, ii→V C→B, V→I F→E). `node tools/voicings.mjs`
  prints every progression's voicings. The pop-up after each chord shows its
  position.
- **Rootless hard mode** (checkbox on the title screen): the piano plays
  NoteChaser's rootless A/B voicings (A = 3 5 7 9, B = 7 9 3 5) and never
  the root — you only hear it implied, like a real bassist does. Same
  voice-leading rules (ii-V-I comes out Dm9 B → G13 A → Cmaj9 B). Points
  ×1.5. The first ride always uses positions.
- **Your own SoundFont.** *Load .sf2…* on the title screen. Parsed in the
  browser, never uploaded, kept in this browser — shared with NoteChaser,
  which lives on the same site, so a piano loaded in either app is in both.

### Controls

- **Phone:** swipe left/right (one lane per swipe step), or tap a lane.
- **Keyboard:** ← → or A D; 1–7 jumps straight to that scale degree; P / Esc pauses.
- **Calibrate** (title screen) once per device/headphones: tap along to clicks.
  It measures how late you actually hear audio (Bluetooth!) and shifts the
  judging and the visuals to match.

iPhone tip: Web Audio follows the ringer switch — if it's silent, flip it.

## Running it

Play it at **https://bunsenstraat.github.io/root-rider/** (deployed by
GitHub Actions on every push to `main`).

Or locally:

No build step: serve the folder and open it.

```bash
python3 -m http.server 8080
```

Then visit http://localhost:8080. (Opening `index.html` from disk won't work:
ES modules need http.)

Test hooks: `?stage=3` starts on a stage; `?bot=perfect|react|sloppy|wrong`
lets a bot steer (for checking timing and the results screen).

Difficulty check — how a player who only *reacts* (no foresight) fares on
each stage, for a few reaction times:

```bash
node tools/fairness.mjs
```

Tests (pure logic: chart generation, tempo map, voicings):

```bash
npm test
```

## How it's built

- `js/song.js` — the chart, generated a few phrases ahead, all in beats with a
  tempo map. Each chord has a *call* (piano first plays it), a *gate*
  (downbeat where the bass must be on the root) and an *end*.
- `js/conductor.js` — lookahead scheduler on the audio clock: everything,
  the bass included, is scheduled 150 ms ahead, so a busy phone can't make
  the bass drag. Steering after a bass note was scheduled re-aims it on the
  same beat; steering just after it started slides it.
- `js/audio.js` — instruments rendered once into buffers (NoteChaser's piano
  recipe; Karplus-Strong bass; synthesised drum kit), small reverb, limiter.
  Mix: the piano leads (it's the question), the bass sits ~6 dB under it by
  loudness (and a *Bass volume* slider on the title and pause screens lets
  you set it for headphones vs. phone speaker), drums under both; bass notes
  ring out in ~1.3 s like a plucked upright; the bass carries a 2nd harmonic so phone speakers can
  render its pitch.
  Judging and visuals follow the *heard* time (`getOutputTimestamp`), so
  output latency doesn't count against you.
- `js/game.js` — lanes, judging (with a ~200 ms grace for late fixes), score,
  per-degree mastery.
- `js/scene.js` — Three.js. The world is laid out in beats (z = −beat × 7),
  so bar lines are bars and faster tempos really do rush at you. Road and
  ground are one shader-drawn plane.
- `js/tutorial.js` — the first ride's script (phrases, captions, per-chord
  modes: auto / wrong / guided / late / solo).
- `js/theory.js`, `js/stages.js` — progressions, the A/B/C position
  voice-leading planner, stage definitions.
- `js/soundfont.js` — NoteChaser's .sf2 player, as a module.
- `vendor/three.module.min.js` — Three.js r187, bundled and minified (MIT,
  see `vendor/three.LICENSE`).

## Ideas for next

- Sing to steer (NoteChaser's pitch worklet/worker): you're the bass, so sing the roots.
- Minor-key world (iiø-V-i), then side streets: ♭II (tritone sub), ♭VII
  (backdoor), secondary dominants; a Coltrane overpass where the road swings
  to a key a major third away.
- Walking bass in 4 at higher stages.
- Exit signs you pick by progression name.
