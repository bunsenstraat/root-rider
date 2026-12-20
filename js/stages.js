// Root Rider — the stages. Each one changes how you have to listen, not
// just how fast things go:
//
//   lanes        which degrees exist on the road
//   progs        which progressions the band plays
//   barsPerChord 2 = call-and-answer (the band plays a bar, then you play
//                with it); 1 = one chord per bar
//   lead         beats between the piano first sounding a chord and the
//                downbeat where your bass must be on its root. 4 is a whole
//                bar to think; 0.5 is a real pianist's anticipation, and
//                from there you're steering by knowing the progression.
//   rootInComp   the piano plays the root too (training wheels)
//   gates        chords to ride before the next stage (null = endless)
//   ramp         bpm added per phrase within the stage

const S1 = ['I-IV-I-V', 'I-V-I-IV', 'I-IV-V-I', 'IV-V-I', 'IV-I-V-I'];
const S2 = ['ii-V-I', 'ii-V', 'Turnaround (I-vi-ii-V)', 'vi-ii-V-I', 'Plagal (I-IV-I)', 'I-vi-IV-V', 'ii-V-I-vi'];
const S3 = [...S2, 'iii-vi-ii-V', 'I-iii-IV-V'];

export const STAGES = [
  {
    name: 'Home Lights', blurb: 'Three lanes: home (I), away (IV), tension (V). The piano gives you a whole bar to listen.',
    lanes: [0, 5, 7], progs: S1, barsPerChord: 2, lead: 4, rootInComp: true,
    bpm: 80, ramp: 1, gates: 10, keyEvery: 2,
  },
  {
    name: 'Two-Five Junction', blurb: 'Five lanes, and the piano drops the root: rootless voicings, like a real comper. You are the bass.',
    lanes: [0, 2, 5, 7, 9], progs: S2, barsPerChord: 2, lead: 4, rootInComp: false,
    bpm: 86, ramp: 1, gates: 14, keyEvery: 2,
  },
  {
    name: 'Night Shift', blurb: 'One chord per bar, called two beats early. iii joins the road.',
    lanes: [0, 2, 4, 5, 7, 9], progs: S3, barsPerChord: 1, lead: 2, rootInComp: false,
    bpm: 92, ramp: 1, gates: 16, keyEvery: 2,
  },
  {
    name: 'Pushed', blurb: 'The chord lands one beat early. Start hearing where the progression is going.',
    lanes: [0, 2, 4, 5, 7, 9], progs: S3, barsPerChord: 1, lead: 1, rootInComp: false,
    bpm: 100, ramp: 1, gates: 18, keyEvery: 2,
  },
  {
    name: 'Ahead of the Band', blurb: 'Real anticipation: half a beat. You can only make it if you know the changes. Endless, and it speeds up.',
    lanes: [0, 2, 4, 5, 7, 9], progs: S3, barsPerChord: 1, lead: 0.5, rootInComp: false,
    bpm: 108, ramp: 2, maxBpm: 160, gates: null, keyEvery: 2,
  },
];
