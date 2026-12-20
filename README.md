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

- **Lanes are degrees.** `I` is home. Each new key opens with a free **HOME**
  chord: the tonic, with the bass on it, so you can hear where I is.
- **Listen in the shimmer.** The glowing stretch of road before a gate is
  where the piano plays the next chord. Your bass plays from the gate on.
- **Labels fade** as you master each degree (stored per degree across
  sessions) and come back when you start missing it.
- **Misses teach.** The right lane lights amber, yours red, and the pop-up
  names the chord (`it was ii · D-7`). After each phrase a sign names what
  you just played (`That was ii-V-I in E♭`).
- Combo multiplier up to ×4; three shields; every 12 in a row (and every
  new stage) gives one back.

### Stages

| # | Stage | Lanes | What changes |
|---|-------|-------|--------------|
| 1 | Home Lights | I IV V | Call-and-answer: a whole bar to listen; piano plays the root too |
| 2 | Two-Five Junction | I ii IV V vi | Rootless voicings — the root is only implied. ii-V-I, turnarounds… |
| 3 | Night Shift | + iii | One chord per bar, called two beats early |
| 4 | Pushed | same | Called one beat early |
| 5 | Ahead of the Band | same | Half-beat anticipation, like a real comper: you can only make it if you know where the changes go. Endless, speeding up |

### Controls

- **Phone:** swipe left/right (one lane per swipe step), or tap a lane.
- **Keyboard:** ← → or A D; 1–7 jumps straight to that scale degree; P / Esc pauses.
- **Calibrate** (title screen) once per device/headphones: tap along to clicks.
  It measures how late you actually hear audio (Bluetooth!) and shifts the
  judging and the visuals to match.

iPhone tip: Web Audio follows the ringer switch — if it's silent, flip it.

## Running it

No build step. Serve the folder and open it:

```bash
python3 -m http.server 8080
```

Then visit http://localhost:8080. (Opening `index.html` from disk won't work:
ES modules need http.)

Test hooks: `?stage=3` starts on a stage; `?bot=perfect|sloppy|wrong` lets a
bot steer (for checking timing and the results screen).

Tests (pure logic: chart generation, tempo map, voicings):

```bash
npm test
```

## How it's built

- `js/song.js` — the chart, generated a few phrases ahead, all in beats with a
  tempo map. Each chord has a *call* (piano first plays it), a *gate*
  (downbeat where the bass must be on the root) and an *end*.
- `js/conductor.js` — lookahead scheduler on the audio clock. The bass is
  decided ~35 ms before each hit, from your lane; a lane change just after a
  hit slides the note.
- `js/audio.js` — instruments rendered once into buffers (NoteChaser's piano
  recipe; Karplus-Strong bass; synthesised drum kit), small reverb, limiter.
  Judging and visuals follow the *heard* time (`getOutputTimestamp`), so
  output latency doesn't count against you.
- `js/game.js` — lanes, judging (with a ~200 ms grace for late fixes), score,
  per-degree mastery.
- `js/scene.js` — Three.js. The world is laid out in beats (z = −beat × 7),
  so bar lines are bars and faster tempos really do rush at you. Road and
  ground are one shader-drawn plane.
- `js/theory.js`, `js/stages.js` — progressions, rootless A/B voicings with a
  voice-leading planner (ported from NoteChaser), stage definitions.
- `vendor/three.module.min.js` — Three.js r187, bundled and minified (MIT,
  see `vendor/three.LICENSE`).

## Ideas for next

- Sing to steer (NoteChaser's pitch worklet/worker): you're the bass, so sing the roots.
- Minor-key world (iiø-V-i), then side streets: ♭II (tritone sub), ♭VII
  (backdoor), secondary dominants; a Coltrane overpass where the road swings
  to a key a major third away.
- Comping in A/B/C positions; walking bass in 4 at higher stages.
- Exit signs you pick by progression name.
- Load a user's .sf2 piano (NoteChaser's `soundfont.js`).
