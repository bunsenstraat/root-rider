// Root Rider — the guided first ride.
//
// Four short phrases in C on the stage-1 road (I, IV, V; the piano plays
// the root too; a whole bar to listen):
//   1. watch   the bike drives itself onto each root — then stays put on
//              purpose, so you hear what a wrong bass note sounds like
//   2. guided  your turn; the right lane glows before the gate
//   3. late    the glow only comes at the last moment: listen first
//   4. solo    no glow
// No shields are lost and nothing is saved to your mastery.

export const TUTORIAL_STAGE = {
  name: 'Tutorial', blurb: '',
  lanes: [0, 5, 7], progs: ['I-IV-I-V'], barsPerChord: 2, lead: 4, rootInComp: true,
  bpm: 84, ramp: 0, gates: null, keyEvery: 99,
};

export function tutorialScript(steerHint) {
  return [
    {
      prog: 'IV-V-I', home: true, key: 0,
      modes: ['auto', 'auto', 'wrong', 'auto'],
      captions: [
        'Drums and piano are playing. There\'s no bass player — <b>you</b> are the bass. Lanes are notes; the gold one is <b>home</b> (I).',
        'The piano plays a new chord… the bike steers to its <b>root</b>. At the gate, your bass note plays — watch the <b>ring</b>. It fits.',
        'Now the bike stays in the <b>wrong</b> lane on purpose. Listen at the gate: hear the bass <b>clash</b> with the chord?',
        'Back on the root — hear how it <b>fits</b> again? That\'s the whole game.',
      ],
    },
    {
      prog: 'IV-V-I', mode: 'guided',
      captions: [`Your turn! Steer into the <b>glowing</b> lane before the gate. ${steerHint}`],
    },
    {
      prog: 'I-IV-I-V', mode: 'late',
      captions: ['Now <b>listen first</b>: when the piano changes chord, guess the lane. The glow only comes at the last moment.'],
    },
    {
      prog: 'I-IV-V-I', mode: 'solo', end: true,
      captions: ['On your own. Listen to the chord, steer to its root, and hear your bass lock in.'],
    },
  ];
}
