// Root Rider — the stages. Each one changes how you have to listen, not
// just how fast things go:
//
//   lanes        which degrees exist on the road
//   progs        which progressions the band plays
//   barsPerChord 2 = call-and-answer (the band plays a bar, then you play
//                with it); 1 = one chord per bar
//   lead         beats between the piano first sounding a chord and the
//                downbeat where your bass must be on its root. 4 is a whole
//                bar to think; 1/3 — a swung eighth — is a real pianist's
//                anticipation, and
//                from there you're steering by knowing the progression.
//   rootInComp   the piano's left hand plays the root (A/B/C positions are
//                root + three upper voices); false would leave only the
//                upper structure — kept for a possible hard mode
//   gates        chords to ride before the next stage (null = endless)
//   ramp         bpm added per phrase within the stage
//   grace        seconds after the downbeat a late fix still counts (0.2)
//   repeats      times each progression is played (a chorus to learn, then
//                one to ride ahead of). The first chord of a new
//                progression is always called at least two beats early.

const S1 = ['I-IV-I-V', 'I-V-I-IV', 'I-IV-V-I', 'IV-V-I', 'IV-I-V-I'];
const S2 = ['ii-V-I', 'ii-V', 'Turnaround (I-vi-ii-V)', 'vi-ii-V-I', 'Plagal (I-IV-I)', 'I-vi-IV-V', 'ii-V-I-vi'];
const S3 = [...S2, 'iii-vi-ii-V', 'I-iii-IV-V'];

export const STAGES = [
  {
    name: 'Home Lights', blurb: 'Three lanes: home (I), away (IV), tension (V). The piano plays each chord a whole bar before you need to be there.',
    lanes: [0, 5, 7], progs: S1, barsPerChord: 2, lead: 4, rootInComp: true,
    bpm: 88, ramp: 1, gates: 8, keyEvery: 2,
  },
  {
    name: 'Two-Five Junction', blurb: 'Five lanes: ii-V-I, turnarounds and friends. Listen to how the piano’s A/B/C positions move from chord to chord.',
    lanes: [0, 2, 5, 7, 9], progs: S2, barsPerChord: 2, lead: 4, rootInComp: true,
    bpm: 88, ramp: 1, gates: 12, keyEvery: 2,
  },
  {
    name: 'Night Shift', blurb: 'One chord per bar, called two beats early. iii joins the road. Each progression now plays twice — the second time, be in the lane before the piano plays it.',
    lanes: [0, 2, 4, 5, 7, 9], progs: S3, barsPerChord: 1, lead: 2, rootInComp: true,
    bpm: 96, ramp: 1, gates: 16, keyEvery: 2, repeats: 2,
  },
  {
    name: 'Pushed', blurb: 'Called one beat early. A new progression still gets two beats; on the repeat, ride ahead of it.',
    lanes: [0, 2, 4, 5, 7, 9], progs: S3, barsPerChord: 1, lead: 1, rootInComp: true,
    bpm: 100, ramp: 1, gates: 18, keyEvery: 2, repeats: 2,
  },
  {
    name: 'Ahead of the Band', blurb: 'Anticipation, like a real comper: the chord comes a swung eighth early. React and you’ll be late; know the changes and you’ll be ahead. Endless, and it speeds up.',
    lanes: [0, 2, 4, 5, 7, 9], progs: S3, barsPerChord: 1, lead: 1 / 3, rootInComp: true,
    bpm: 104, ramp: 2, maxBpm: 160, gates: null, keyEvery: 2, repeats: 2, grace: 0.32,
  },
];
