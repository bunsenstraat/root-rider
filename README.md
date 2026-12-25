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
stakes, nothing saved to your mastery.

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
- **What the lanes say** grows with you: Roman numerals first (function),
  then the chord names in the current key (`D-7`, `G7alt`…), then chord
  names **shuffled**: every new key deals the lanes in a new order around
  home, which stays on the left; you read it on the HOME chord. A lane shows a full chord name only if that's
  the one chord it can host in the section; otherwise just what its chords
  have in common (`D` for D-7 or D7), so a label never gives the answer
  away. The title screen can fix one kind of label for the whole ladder.
- **Colour, not words.** After each gate the chord you just heard appears up
  in the sky (`ii · D-7 [C]`), coloured by how you did: green on the root,
  gold ahead, lime late, red missed (then it adds what you played). On a
  miss the right lane lights amber on the road and yours red. After each phrase a sign names what
  you just played (`That was ii-V-I in E♭`).
- **Ride ahead of the band.** From stage 3 each progression plays twice,
  like a chorus. Be in the right lane *before* the piano plays the chord
  (having been on the previous root) and you're **ahead of the band**: 150 points instead of 100, shown in gold.
  A progression you haven't heard yet is always called at least two beats
  early: you can't be expected to predict a coin flip.
- Combo multiplier up to ×4. LATE (fixed within the grace window) keeps
  your combo at half points. I for I6, or V for Vsus (or the other way
  round): the root was right, so that's lime and half points too, and it
  says which note to listen for. That note is pink on the keyboard.

### Bonuses

Little arcade moments in the gaps of the music, to make you switch and
switch back (`js/extras.js`, looks in `js/arcade.js`):

- **Sparks:** a trail to fly through; each one plays a note of the chord
  you're in, the whole trail is a *riff*.
- **Beams** on beats 2 and 4: hop them in time and you hit the snare.
- **Gems** are a dare: steer into one and the band changes from the next
  progression, then goes back by itself. *Double time*: one progression at
  twice the tempo (×2). A style, at the same tempo, for two: *bossa*,
  *walking* (in four; your bass walks the chord while you're in its lane,
  in any other lane you hear that lane's root), *second line*
  (a New Orleans street parade), *disco* (seventies style: four on the floor,
  a scratching guitar, a bass in octaves, a mirror ball; it brings its own tempo), *samba* or *lo-fi*. *Rootless* (×1.5), *9 + 13*
  (×1.5: the piano plays A = 3 5 7 9, B = 7 9 3 13 over the root) and *guide tones only*,
  just the 3rd and 7th (×2), for two. Sometimes there are two to choose
  from. The coach ignores the hard ones.

They appear only after a root you got right, are over before the piano
calls the next chord, never count for the coach, and while you chase
sparks your bass holds the root. A trail says nothing about the next chord.
The title screen can switch them off.

### The place follows you

Energy (`js/energy.js`) rises with roots and bonuses and drops with misses,
and the band and the city go along: after a few misses the drums hold back (never the piano: that's when you
need to hear it);
you start in a relaxed two-feel; then **the bass walks**; then finger snaps
and drum fills before new progressions; then crashes and searchlights. At
full energy you're **in the pocket**: four bars of double points. Changes
come on the bar line, fills stay clear of the piano's call, and the coach
doesn't look at any of it.

The scene goes along too: night at first, dawn when it goes well, and in the
end a summer's day with green fields and a blue sky. Lo-fi and disco keep it
dark.

**Sparkles of harmony** (`js/sparkle.js`): after a root you got right, a few
chimes pick out the colour of that chord: its 3rd and 7th first, then the 5th,
never the root (that's yours) and never a note from outside the chord. The
same little figure moves through a progression, always over before the piano
calls the next chord. More notes as it goes better and further up the ladder.

### It grows with you

No game over, no shields. It's practice, not a reflex test: ride as long
as you like and end the ride from the pause menu to see your results.

Difficulty is a ladder of **208 small rungs** (`js/stages.js`), each changing
one thing. Within a section the tempo climbs first, 6–8 bpm at a time; only
then does the warning get shorter or the harmony move faster. When it does,
the tempo drops a long way, so chords come hardly faster than before (one
per two bars at 92 bpm → one per bar at 60), and a HOME chord at the new
tempo lets you settle in.

New chords come **one at a time**, slowly, with a whole bar to listen, among
chords you know, and the newcomer comes round more often at first.
Lookalikes keep their distance: I6 has the notes of vi7, and Vsus sounds
like IV over V.

| Section | New, in this order |
|---------|--------------------|
| Home Lights | I IV V · ii (ii-V-I) · I6 |
| Two-Five Junction | vi (turnarounds) · Vsus |
| Night Shift | iii · progressions play twice, then one beat's warning |
| Minor Avenue | i iv V · iiø (minor ii-V-i) · ♭VI · ♭VII · ♭III |
| Side Streets | iv (minor plagal) · the minor ii-V landing in major · ♭VII (backdoor) · ♭VI |
| Detour Drive | II7 · VI7 · III7 (rhythm bridge) · I7 · ii-Vs into ii and IV · viiø (ii-V into vi). Shown by function: V/ii, V/V… |
| Tritone Tunnel | ♭II7 for V7 · ♭III7 for VI7 · iii-♭III7-ii-♭II7-I |
| Ahead of the Band | nothing new: the piano anticipates by a swung eighth, like a real comper (80→144) |

From Two-Five Junction on, sections end with **chord-name** rungs, and from
Night Shift on with **shuffled** ones, starting over with a whole bar to
listen.

**Colours get their own lanes:** in the major-key sections without borrowed
chords the tonic is sometimes **I6** (from the end of Home Lights) and the
dominant **V7sus4** (from halfway Two-Five Junction), each with a lane right next
to I and V: `I · I6 · ii · IV · V · Vsus`. Your bass note is the same
either way, so the other colour is half right, and you
learn to tell Imaj7 from I6 (which has the notes of vi7) and V7 from
V7sus4 (which sounds like IV over V). (ii's 7th holds into the sus4; the sus chord's ♭7 falls into I.)

**The coach** (`js/game.js`) is the bar at the top, the only thing up there
while you ride: how close you are to the next level.
- every root fills it one step of 8 (6 where chords last two bars); LATE or
  the root's other colour half a step; a miss takes 3 back
- full → a level up
- 3 misses in the last 5, or under 65 % over the last 8 → a level down, with
  the bar a third full
- before a rung with a new chord: if one you already have is still shaky, you
  stay a little longer (three times at most)

Level, key, tempo and points are on the pause screen; points are added up
at the end of a ride.

**Your ears** (`js/ears.js`): the game remembers how well you know each chord,
also between rides, and the band plays the shaky ones more often.

A change is heard from the next phrase: the song re-plans its unplayed
future (anything already scheduled to play is left alone). A banner says
what changed, in words. 

**Every section has its own save game** (`js/progress.js`): where you left
off and the furthest you got, saved after each progression. Ride picks up
the section you were in last. Tap a section to pick it up, go to your
furthest level, or start over; a trip to one section never moves another.
Ride one out into the next and it gets a ✓ and starts over next time.
`node tools/fairness.mjs` shows how a player who
only *reacts* fares on each rung: fine up to Night Shift; to stay in
*Ahead of the Band* you need to know where the changes go.

### The piano

- **A/B/C positions, voice-led.** The piano comps in your A/B/C system
  (root in the left hand; A = 1 3 5 7, B = 1 7 3 5, C = 1 5 7 3). Each
  phrase is planned as a whole: the upper voices move as little as possible,
  the position alternates when the root moves by a 4th, neither hand leaps
  if it can be helped, also from one progression into the next, and ♭7ths
  resolve down by step (vi→ii G→F, ii→V C→B, V→I F→E; in minor G7alt→Cm6
  F→E♭), in their own voice or the one next to it (A C F → B D F),
  on top preferably in their own. `node tools/voicings.mjs`
  prints every progression's voicings.
- **The chord card** shows the chord just played until the next one: its
  name and position, its notes (`D | A C F`: left-hand root, then the upper
  voices) and a little keyboard with them lit, the previous chord ghosted
  underneath so you can see which voices held and which moved. The 🎹
  button next to pause (or K) hides and shows it. Notes are
  spelled by key and chord role (in E major vi is C♯-7: C♯ E G♯ B; an
  altered dominant's ♯5 is written as ♭13; ♭VII7 in G♭ is E7, not F♭7).
  Numerals follow the chord (iv vs IV, iiø, ♭II7), and minor keys are named
  the usual way (C♯ minor). Lane labels follow the section (i, iiø, ♭VI…).
- **Rootless hard mode** (checkbox on the title screen): the same A/B/C
  position voicings, minus the left-hand root — the piano plays only the
  upper 3-5-7, so the root is implied and you supply it, like a real
  bassist. 9ths and 13ths come with their gem or setting. Points ×1.5. The
  first ride always plays the root.
- **Your own SoundFont.** *Load .sf2…* on the title screen. Parsed in the
  browser, never uploaded, kept in this browser — shared with NoteChaser,
  which lives on the same site, so a piano loaded in either app is in both.

### Controls

- **Bonuses:** swipe up (Space or ↑) hops a beam; steer into a gem to take it.
- **Phone:** swipe left/right (one lane per swipe step), or tap a lane.
- **Keyboard:** ← → or A D; 1–7 jumps straight to that scale step (press
  again to toggle neighbours: 1 = I ↔ I6, 5 = V ↔ Vsus, 2 = ii ↔ ♭II);
  P / Esc pauses.
- **Mixer** (title and pause screen): a fader each for bass, piano, drums and
  chimes (with the disco guitar), and the pianist's touch. A little band plays
  along so you hear what you're doing; a paused ride waits meanwhile.
- **Piano chords** (title and pause screen): *plain 7th chords*, or *with 9ths
  and 13ths* for the whole ride, home chord included (a I6 is then a 6/9).
  The *9 + 13* gem then turns into *plain*. For ears that grew up on jazz.
- **Bass at a new chord** (title and pause screen): your bass *plays on*
  against it, *rests until you steer* (then you hear the lane you
  picked) or *rests until the gate*. Try which one helps you hear.
- **Calibrate** (title screen) once per device/headphones: tap along to clicks.
  It measures how late you actually hear audio (Bluetooth!) and shifts the
  judging and the visuals to match. Afterwards a light flashes with the click
  as the game now thinks you hear it, so you can see whether it's right.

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

Test hooks: `?level=12` starts on a rung (coach off; add `&adaptive` to keep it on); `?bot=perfect|react|sloppy|wrong`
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
- `js/sparkle.js` — which chimes follow a root you got right.
- `js/grooves.js` — each style's drums, bass line and piano rhythm.
- `js/conductor.js` — lookahead scheduler on the audio clock: everything,
  the bass included, is scheduled 150 ms ahead, so a busy phone can't make
  the bass drag. Steering after a bass note was scheduled re-aims it on the
  same beat; steering just after it started slides it.
- `js/audio.js` — instruments rendered once into buffers (NoteChaser's piano
  recipe; synthesised drum kit), small reverb, limiter.
  Mix: the piano leads (it's the question), the bass sits ~6 dB under it by
  loudness (the mixer lets you set it for
  headphones vs. phone speaker), drums under both; the bass has
  enough overtones for a phone speaker to render its pitch.
  Judging and visuals follow the *heard* time (`getOutputTimestamp`), so
  output latency doesn't count against you.
- `js/mixer.js` — the mixer's band, on a second set of channels
  (`audio.twin()`): same instruments and faders, its own clock.
- `js/game.js` — lanes, judging (with a ~200 ms grace for late fixes), score,
  the coach.
- `js/scene.js` — Three.js. The world is laid out in beats (z = −beat × 7),
  so bar lines are bars and faster tempos really do rush at you. Road and
  ground are one shader-drawn plane.
- `js/tutorial.js` — the first ride's script (phrases, captions, per-chord
  modes: auto / wrong / guided / late / solo).
- `js/theory.js`, `js/stages.js` — progressions, the A/B/C position
  voice-leading planner, stage definitions.
- `js/upright.js` — the bass: a modelled double bass (finger, string, wooden
  body), several takes of every note, soft and firm. Tuned against a
  sampled one: overtones, attack and decay.
- `js/touch.js` — the pianist's hands: velocity, tone and timing of each note
  of a chord. New chords land around velocity 78, off-beats around 57; the
  top note sings, the inner ones sit back, no two hits are quite alike. The
  *Piano touch* slider shifts it all softer or firmer. A SoundFont with
  velocity layers plays its soft samples; with one layer, a filter mellows
  the soft notes.
- `js/soundfont.js` — NoteChaser's .sf2 player, as a module. Plays the
  layer that fits the touch, each levelled by loudness.
- `vendor/three.module.min.js` — Three.js r187, bundled and minified (MIT,
  see `vendor/three.LICENSE`).

## Ideas for next

- Sing to steer (NoteChaser's pitch worklet/worker): you're the bass, so sing the roots.
- Tritone subs of secondary dominants; a Coltrane overpass where the road
  swings to a key a major third away; minor and borrowed chords mixed in
  Ahead of the Band.
- Walking bass in 4 at higher stages.
- Exit signs you pick by progression name.
