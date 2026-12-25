// Root Rider — boot, screens, input and the frame loop.

import { LoopBand, CHANNELS } from './mixer.js';
import { audio } from './audio.js';
import { Song } from './song.js';
import { Conductor } from './conductor.js';
import { Game } from './game.js';
import { Extras } from './extras.js';
import { Sparkle } from './sparkle.js';
import { World } from './scene.js';
import { LEVELS, SECTIONS, describeStep, fromV4, fromV5, fromV6 } from './stages.js';
import { Progress, partNames, partOf } from './progress.js';
import { NUMERALS, KEY_NAMES, PROGRESSIONS, pc, planPositions, spellChordNote, spellDegree, keyName, laneName, laneRoot, TELLTALE, hasTwin, romanFor } from './theory.js';
import { TUTORIAL_STAGE, tutorialScript } from './tutorial.js';
import { sf2Active, sf2Voice, sf2Install, sf2Uninstall, sf2Store, sf2Load, sf2Forget, sf2SelectPreset, sf2Info, sf2Layers, SF2_PRESET_STORAGE_KEY } from './soundfont.js';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const BOT = params.get('bot'); // 'perfect' | 'react' | 'sloppy' | 'wrong' — test driver

// ── SETTINGS ──
const SETTINGS_KEY = 'rootrider_settings';
const settings = Object.assign(
  { calib: 0, best: 0, level: 0, peakLevel: 0 },
  (() => { try { return JSON.parse(localStorage.getItem(SETTINGS_KEY)) || {}; } catch (e) { return {}; } })(),
);
const saveSettings = () => { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch (e) {} };
const clampLevel = i => Math.max(0, Math.min(LEVELS.length - 1, i));
// From the old five-stage version: start roughly where that stage was
if (settings.unlocked !== undefined) {
  if (!settings.level) settings.level = settings.peakLevel = [0, 9, 21, 25, 28][settings.unlocked] || 0;
  delete settings.unlocked;
  delete settings.stage;
  saveSettings();
}
// Ladder v2 added three sections before Ahead of the Band (old rungs 29+):
// move a saved level up there along with them
if ((settings.ladder || 1) < 7) {
  // Saved levels follow the ladder as sections go in:
  // v2: three sections before Ahead of the Band (old rung 29)
  // v3: Detour Drive (9 rungs) before the Tritone Tunnel (rung 47)
  // v4: Home Lights got a rung (ii joins), so everything from rung 6 moves 1
  // v5: chord-name and shuffled rungs at the end of the sections
  // v6: slower starts (and more rungs) wherever the harmony speeds up
  // v7: new chords one at a time
  const shift = (from, by) => {
    if (settings.level >= from) settings.level += by;
    if (settings.peakLevel >= from) settings.peakLevel += by;
  };
  const v = settings.ladder || 1;
  if (v < 2) shift(28, 26);
  if (v < 3) shift(46, 9);
  if (v < 4) shift(5, 1);
  const move = i => fromV6(v > 5 ? i : fromV5(v < 5 ? fromV4(i) : i));
  settings.level = move(settings.level || 0);
  settings.peakLevel = Math.max(settings.level, move(settings.peakLevel || 0));
  settings.ladder = 7;
  saveSettings();
}
// Then every section got its own save game (progress.js)
if (!settings.progress) {
  settings.progress = Progress.from(clampLevel(settings.level || 0), clampLevel(settings.peakLevel || 0));
  delete settings.level;
  delete settings.peakLevel;
  saveSettings();
}
const progress = new Progress(settings.progress);
// Test hook: ?level=12 (or the old ?stage=) starts on that rung
const forcedLevel = params.has('level') || params.has('stage') ? clampLevel((parseInt(params.get('level') || params.get('stage')) || 1) - 1) : null;
// Where a ride starts: where you left off
const startLevel = () => (forcedLevel !== null ? forcedLevel : progress.resume);

// ── STATE ──
const world = new World($('view'));
let sparkle = null;
let state = 'title'; // title | loading | playing | paused | over | calib | mixer
let song = null, conductor = null, game = null;
let shownKey = null;
let tutorial = false;   // this ride is the guided first ride
let captionIdx = -1;
let tutChords = 0;      // chords to play in the tutorial (progress bar)
let choosing = null;    // the section on the title screen you're choosing a start for

// The title screen rides along to a silent chart
const attract = new Song({ startStage: LEVELS.findIndex(l => l.lanes.length === 5) });
let attractBeat = 0, attractDeg = 0;

const show = id => {
  for (const s of document.querySelectorAll('.screen')) s.classList.toggle('hidden', s.id !== id);
};
const hideScreens = () => document.querySelectorAll('.screen').forEach(s => s.classList.add('hidden'));

// ── TITLE ──
function renderTitle() {
  const lv = progress.resume, part = progress.part(partOf(lv));
  $('levelLine').innerHTML = part.started
    ? `<b>${LEVELS[lv].section}</b>, levels ${part.first + 1}–${part.last + 1} · ${LEVELS[lv].bpm} bpm`
    : `${LEVELS.length} levels. The ride moves you up and down them as you play.`;
  choosing = null;
  renderSectionPicker();
  $('playBtn').textContent = part.started ? `Ride · level ${startLevel() + 1}` : 'Ride';
  $('bestLine').textContent = settings.best ? `Best score: ${settings.best.toLocaleString()}` : '';
}
renderTitle();

// ── MIXER ──
// Four faders and the pianist's touch, from the title or the pause screen, with
// a little band to hear them by. AirPods and phone speakers differ a lot.
const mix = { from: null, band: null };
const FADER_KEY = { bass: 'bassVolume', piano: 'pianoVolume', drums: 'drumVolume', extras: 'extrasVolume' };
const MIX_SETTINGS = [
  ...CHANNELS.map(c => ({ el: `mix-${c}`, key: FADER_KEY[c], initial: 100, apply: v => audio.setVolume(c, v / 100), show: v => (v ? `${v}` : 'off') })),
  { el: 'mix-touch', key: 'pianoTouch', initial: 0, apply: v => { audio.pianoTouch = v / 100; }, show: v => (v < -60 ? 'velvet' : v < -15 ? 'soft' : v <= 15 ? 'normal' : 'firm') },
];
function setMix({ el, key, initial, apply, show: text }, v = settings[key] ?? initial) {
  apply(v);
  $(el).value = v;
  $(el).style.setProperty('--at', `${(100 * (v - $(el).min)) / ($(el).max - $(el).min)}%`);
  $(el).closest('label').querySelector('.volVal').textContent = text(v);
}
for (const m of MIX_SETTINGS) {
  setMix(m);
  $(m.el).oninput = () => { settings[m.key] = +$(m.el).value; setMix(m); saveSettings(); };
}
$('mixReset').onclick = () => { for (const m of MIX_SETTINGS) { delete settings[m.key]; setMix(m); } saveSettings(); };

async function openMixer() {
  if (state !== 'title' && state !== 'paused') return;
  mix.from = state;
  state = 'mixer';
  show('mixer');
  if (!audio.ctx) audio.init();
  const out = audio.twin();
  out.ctx.resume().catch(() => {}); // while it's still a tap: iOS insists
  $('mixNote').textContent = 'Tuning the band…';
  await audio.ready;
  if (state !== 'mixer' || mix.band) return; // closed again already
  $('mixNote').textContent = 'Slide while the band plays.';
  mix.band = new LoopBand(out, { colours: !!settings.colours });
  mix.band.start();
}
function closeMixer() {
  if (state !== 'mixer') return;
  if (mix.band) mix.band.stop();
  mix.band = null;
  audio.twin().ctx.suspend();
  state = mix.from;
  show(state === 'paused' ? 'pause' : 'title');
}
$('mixBtn').onclick = $('mixBtn2').onclick = openMixer;
$('mixDone').onclick = closeMixer;
document.addEventListener('visibilitychange', () => { if (document.hidden) closeMixer(); });

// ── SOUNDFONT PIANO ──
audio.pianoOverride = (midi, when, dur, level, velocity, out) => sf2Active() && sf2Voice(midi, when, dur, level, velocity, out);
const fmtSize = b => (b > 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${Math.round(b / 1e3)} KB`);

// What the font brings along for soft and loud playing
const touchLevels = () => { const n = sf2Layers(); return n > 1 ? `Sampled at ${n} touches, soft to loud.` : 'Sampled at one touch only: soft notes are mellowed by a filter.'; };

function sf2Refresh(note, warn) {
  const info = sf2Active() ? sf2Info() : null;
  $('sf2Status').textContent = info ? info.name : 'Built-in piano';
  $('sf2Status').title = info ? info.name : '';
  $('sf2RemoveBtn').classList.toggle('hidden', !info);
  const sel = $('sf2Preset');
  sel.classList.toggle('hidden', !info || info.presets.length < 2);
  if (info && info.presets.length > 1) {
    sel.innerHTML = '';
    for (const p of info.presets) sel.add(new Option(`${String(p.bank).padStart(3, '0')}:${String(p.program).padStart(3, '0')} ${p.name}`, String(p.index)));
    sel.value = String(info.presetIdx);
  }
  if (note !== undefined) {
    $('sf2Note').textContent = note;
    $('sf2Note').classList.toggle('warn', !!warn);
  }
}

// What you just loaded, playing a voice-led ii-V-I in A/B/C positions
async function sf2Audition() {
  await audio.init();
  await audio.ready;
  const chords = [[2, 'm7'], [7, '7'], [0, 'Maj7']].map(([d, q]) => ({ pc: d, quality: q }));
  const t = audio.now + 0.1;
  planPositions(chords).forEach((v, i) => audio.chord([v.root, ...v.upper], t + i * 0.9, i === 2 ? 2.2 : 0.85, [0.95, 0.75, 0.5][i], true));
}

$('sf2LoadBtn').onclick = () => $('sf2File').click();
$('sf2File').onchange = async () => {
  const input = $('sf2File');
  const file = input.files && input.files[0];
  input.value = '';
  if (!file) return;
  sf2Refresh(`Loading ${file.name} (${fmtSize(file.size)})…`);
  try {
    sf2Install(await file.arrayBuffer(), file.name);
  } catch (e) {
    sf2Refresh(e.message || 'Couldn’t read that file.', true);
    return;
  }
  let stored = true;
  try { await sf2Store(file); } catch (e) { stored = false; }
  sf2Refresh(stored
    ? `Loaded (${fmtSize(file.size)}). ${touchLevels()} Kept in this browser only, never uploaded — NoteChaser on this site uses it too.`
    : 'Loaded for this visit; the browser wouldn’t store a file this size.', !stored);
  sf2Audition();
};
$('sf2Preset').onchange = () => {
  const ok = sf2SelectPreset(+$('sf2Preset').value);
  sf2Refresh(ok ? touchLevels() : 'That preset has no playable notes — pick another.', !ok);
  if (ok) sf2Audition();
};
$('sf2RemoveBtn').onclick = async () => {
  sf2Uninstall();
  try { localStorage.removeItem(SF2_PRESET_STORAGE_KEY); } catch (e) {}
  try { await sf2Forget(); } catch (e) {}
  sf2Refresh('Back to the built-in piano (also removed for NoteChaser on this site).');
};
// A font saved earlier (here or in NoteChaser) comes back on load
(async () => {
  try {
    const rec = await sf2Load();
    if (rec && rec.blob) { sf2Install(await rec.blob.arrayBuffer(), rec.name); sf2Refresh(touchLevels()); }
  } catch (e) {
    sf2Refresh('The saved SoundFont couldn’t be loaded — using the built-in piano.', true);
  }
})();

// Your bass once the next chord is called (conductor.js). Also on the pause
// screen, to compare during a ride
for (const id of ['bassRest', 'bassRest2']) {
  $(id).value = settings.bassRest || 'on';
  $(id).onchange = () => {
    settings.bassRest = $('bassRest').value = $('bassRest2').value = $(id).value;
    saveSettings();
    if (conductor && !tutorial) conductor.rest = settings.bassRest;
  };
}
// What the piano plays: plain 7th chords, or with 9ths and 13ths. Also on the
// pause screen: there it changes from the next progression
for (const id of ['pianoChords', 'pianoChords2']) {
  $(id).value = settings.colours ? 'colours' : 'plain';
  $(id).onchange = () => {
    $('pianoChords').value = $('pianoChords2').value = $(id).value;
    settings.colours = $(id).value === 'colours';
    saveSettings();
    if (state === 'paused' && !tutorial) conductor.setColours(settings.colours);
  };
}
// Hard mode: rootless piano
$('rootlessToggle').checked = !!settings.rootless;
$('rootlessToggle').onchange = () => { settings.rootless = $('rootlessToggle').checked; saveSettings(); };

// The arcade bits
$('bonusToggle').checked = settings.bonuses !== false;
$('bonusToggle').onchange = () => { settings.bonuses = $('bonusToggle').checked; saveSettings(); };

// What the lanes say: follow the ladder, or always the same
$('labelMode').value = settings.labelMode || '';
$('labelMode').onchange = () => { settings.labelMode = $('labelMode').value; saveSettings(); };

$('howBtn').onclick = () => $('how').classList.toggle('hidden');
// First time: Ride starts the guided first ride
$('playBtn').onclick = () => (settings.tutorialDone ? startRide(startLevel()) : startTutorial());
// ── SECTION PICKER ──
// Every section has its own save game (progress.js). Tap one you've been in
// to pick it up again, or to start over.
function renderSectionPicker() {
  const el = $('sectionPick');
  el.innerHTML = '';
  const here = partOf(progress.resume);
  for (const name of partNames) {
    const p = progress.part(name), b = document.createElement('button');
    b.className = 'small-btn' + (choosing ? (choosing === name ? ' here' : '') : here === name ? ' here' : '');
    b.style.setProperty('--done', `${p.done ? 100 : (p.reached - p.first) / (p.last - p.first) * 100}%`);
    b.innerHTML = `${name} <span>${p.done ? '✓' : p.at + 1}</span>`;
    b.title = SECTIONS[name];
    b.onclick = () => {
      if (!settings.tutorialDone) return startTutorial();
      if (p.reached === p.first) return startRide(p.first); // nothing to pick up yet
      choosing = choosing === name ? null : name;
      renderSectionPicker();
    };
    el.appendChild(b);
  }
  const box = $('sectionStart');
  box.classList.toggle('hidden', !choosing);
  box.innerHTML = '';
  if (!choosing) return;
  const { first, at, reached } = progress.part(choosing);
  const option = (text, level) => {
    const b = document.createElement('button');
    b.innerHTML = `${text} <span>level ${level + 1}</span>`;
    b.onclick = () => startRide(level);
    box.appendChild(b);
  };
  if (at > first) option('Pick up where I left off', at);
  if (reached > at) option('The furthest I got', reached);
  option('From the start', first);
}
$('tutBtn').onclick = () => startTutorial();
$('skipBtn').onclick = () => { finishTutorial(); startRide(0); };
$('tutRideBtn').onclick = () => startRide(0);
$('tutAgainBtn').onclick = () => startTutorial();
$('againBtn').onclick = () => startRide(startLevel());
$('menuBtn').onclick = () => toTitle();
$('endBtn').onclick = () => {
  audio.unpause();
  if (tutorial) { endRide(); toTitle(); return; }
  endRide();
  showResults();
};
$('resumeBtn').onclick = () => resume();
$('calBtn').onclick = () => openCalib();

function toTitle() {
  state = 'title';
  $('hud').classList.add('hidden');
  $('hint').classList.add('hidden');
  $('caption').classList.add('hidden');
  $('chordCard').classList.add('hidden');
  renderTitle();
  show('title');
}

// ── RIDE ──
const touchy = () => matchMedia('(pointer: coarse)').matches;

function startTutorial() { return startRide(0, { tutorial: true }); }

function finishTutorial() {
  settings.tutorialDone = true;
  saveSettings();
  if (conductor) conductor.stop();
}

async function startRide(stageIdx, { tutorial: tut = false } = {}) {
  progress.start();
  if (conductor) conductor.stop();
  tutorial = tut;
  captionIdx = -1;
  state = 'loading';
  show('loading');
  await audio.init();
  await audio.ready;
  if (audio.ctx.state !== 'running') await audio.ctx.resume().catch(() => {});
  audio.master.gain.cancelScheduledValues(audio.now);
  audio.master.gain.setValueAtTime(0.9, audio.now);

  const script = tutorialScript(touchy() ? '(Swipe, or tap the lane.)' : '(← → keys.)');
  tutChords = script.reduce((n, p) => n + PROGRESSIONS[p.prog].length, 0);
  song = tutorial
    ? new Song({ stages: [TUTORIAL_STAGE], script })
    : new Song({ startStage: stageIdx, rootless: !!settings.rootless, colours: !!settings.colours, labelMode: settings.labelMode || null });
  conductor = new Conductor(song, { getDegree: ev => (game.extras ? game.extras.bassLane(ev) : game.deg), calib: settings.calib });
  game = new Game({ song, conductor, bot: BOT, adaptive: !tutorial && forcedLevel === null || params.has('adaptive'), scoreMult: !tutorial && settings.rootless ? 1.5 : 1, ears: BOT ? {} : (settings.ears = settings.ears || {}), onEvent });
  if (!tutorial && settings.bonuses !== false) {
    settings.met = settings.met || {};
    game.extras = new Extras({ song, game, conductor, onEvent: onExtra, seen: settings.met, bot: BOT });
  }
  if (tutorial) game.energy = null;
  else game.energy.onTier = onTier;
  conductor.energy = game.energy;
  conductor.rest = (!tutorial && settings.bassRest) || 'on'; // the first ride is about hearing the clash
  sparkle = new Sparkle();
  song.ensure(16);
  shownKey = null;
  ccPrev = null;
  $('chordCard').classList.add('hidden');
  hideScreens();
  $('hud').classList.remove('hidden');
  $('hud').classList.toggle('tutorial', tutorial);
  $('app').classList.toggle('tutorial', tutorial);
  $('caption').classList.toggle('hidden', !tutorial);
  $('caption').innerHTML = tutorial ? 'Listen…' : '';
  updateHud();
  if (!tutorial) {
    const L = LEVELS[stageIdx];
    showBanner(`LEVEL ${stageIdx + 1}`, stageIdx > progress.part(L.section).first
      ? `${L.section}, ${L.bpm} bpm. The ride climbs as you play well.`
      : `${L.section} — ${SECTIONS[L.section]}`);
  }
  $('hint').classList.add('hidden');
  if (!tutorial && (stageIdx === 0 || !settings.rides)) {
    $('hint').textContent = touchy()
      ? 'Swipe left / right, or tap a lane'
      : '← →  or  A D  to steer  ·  1–7 jumps to a degree';
    $('hint').classList.remove('hidden');
  }
  settings.rides = (settings.rides || 0) + 1;
  saveSettings();
  conductor.start();
  state = 'playing';
}

function endRide() {
  if (conductor) conductor.stop();
  if (game) game.end();
  state = 'over';
}

function pause() {
  if (state !== 'playing') return;
  state = 'paused';
  audio.pause();
  $('pauseInfo').innerHTML = pauseInfo();
  show('pause');
}
function resume() {
  if (state !== 'paused') return;
  hideScreens();
  audio.unpause();
  state = 'playing';
}
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

// ── GAME EVENTS ──
function onEvent(type, data) {
  if (type === 'judged') { // after the bonuses have had their say
    const beat = conductor.heardBeat();
    conductor.sparkles = game.energy ? sparkle.after(data.gate, data.result, {
      beat, spb: song.spbAt(beat), lead: conductor.lead, tier: conductor.pocket ? 4 : game.energy.tier,
      eighth: conductor.groove(data.gate.phrase).eighth, busy: !!(game.extras && game.extras.riffing),
    }) : [];
    return;
  }
  if (type === 'judge') {
    const g = data.gate;
    world.judged(g, data.result, data.got);
    showChordCard(g, data.result);
    if (data.result === 'free') {
      if (data.home) popJudge('HOME', '#ffd27a', `key of ${keyName(g.key, g.minor)}`);
    } else {
      // The chord itself, big; its colour says how you did (green root,
      // gold ahead, lime late, red miss). Words only for information: on a
      // miss, what you played instead.
      const name = `${g.func || g.numeral} · ${g.symbol} <span class="pos">${voicingName(g)}</span>`;
      const colour = { ahead: '#ffd27a', hit: '#6bffb0', late: '#c8ff6b', near: '#c8ff6b', miss: '#ff3b5c' }[data.result];
      const tell = telltale(g);
      const at = g.lanes.indexOf(data.got);
      const gotName = (g.laneNumerals[at] || laneName(data.got)) + (g.labelMode === 'numerals' ? '' : ` · ${g.laneLabels[at]}`);
      popJudge(name, colour, data.result === 'miss' ? `you played ${gotName}`
        : data.result === 'near' ? `right root! listen for the ${TELLTALE[g.quality][1]}${tell === null ? '' : `: ${spellChordNote(g.key, g.deg, tell, g.minor, g.quality)}`}` : '');
      if (game.stats.hit + game.stats.late + game.stats.near + game.stats.miss >= 3) $('hint').classList.add('hidden');
    }
    updateHud();
  } else if (type === 'key') {
    if (data.gate.labelMode === 'shuffled') showSign(`<b>${keyName(data.gate.key, data.gate.minor)}</b> — new order, read the lanes`);
  } else if (type === 'stage') {
    // A new rung has arrived (the band is playing it now)
    if (tutorial) return;
    const i = data.gate.stage, from = data.from;
    if (from !== i && data.gate.beat > 4) showBanner(i > from ? `LEVEL ${i + 1} ↑` : `LEVEL ${i + 1}`, describeStep(from, i));
    updateHud();
  } else if (type === 'levelDecision' || type === 'steady') {
    if (data.top && forcedLevel === null) { progress.topped(); saveSettings(); }
  }
  if (type === 'levelDecision') {
    showSign(data.to > data.from ? 'Sounding good — <b>a step up</b> is coming' : 'Let’s take it <b>a bit easier</b> for a while');
    updateHud();
  } else if (type === 'steady') {
    if (data.shaky) showSign(`Sounding good! A bit more <b>${romanFor(laneRoot(data.shaky[0]), data.shaky[1])}${data.shaky[1] === '7' && data.shaky[0] !== 7 ? '7' : ''}</b> first, then <b>something new</b>`);
    if (data.top) showSign('<b>Top of the ladder.</b> Keep riding!');
    updateHud();
  } else if (type === 'phrase') {
    if (!tutorial && forcedLevel === null) progress.played(data.gate.stage);
    if (!tutorial) saveSettings(); // your place, and what your ears know by now
    const p = data.gate.phrase;
    showSign(p.willRepeat
      ? `That was <b>${p.name}</b> — once more, ride ahead of it`
      : `That was <b>${p.name}</b> in ${p.keyName}`);
  } else if (type === 'tutorialDone') {
    $('caption').innerHTML = 'That\'s it — <b>you\'re the bass.</b>';
    setTimeout(() => {
      if (!tutorial || state !== 'playing') return;
      finishTutorial();
      state = 'over';
      $('hud').classList.add('hidden');
      $('caption').classList.add('hidden');
      // Only the chords you steered yourself (not the bike's demo)
      const mine = song.gates.filter(g => ['guided', 'late', 'solo'].includes(g.tut) && g.result);
      const got = mine.filter(g => g.result !== 'miss').length;
      $('tutScore').textContent = `You found ${got} of ${mine.length} roots${got === mine.length ? ' — every one!' : '.'}`;
      $('chordCard').classList.add('hidden');
      show('tutDone');
    }, 2600);
  }
}

// ── ARCADE BITS ──
const HOW = {
  sparks: () => 'Fly through the sparks!',
  beam: () => (touchy() ? 'Swipe up to hop, right on the beat!' : 'Space or ↑ to hop, right on the beat!'),
  gem: () => 'Steer into the gem, if you dare!',
  mix: () => 'Sparks, then hop!',
};
const GEM = {
  double: { chip: '⏩ Double time', dare: 'Double time: twice the tempo, double points. Dare to take it?' },
  bossa: { chip: '🌴 Bossa', dare: 'Bossa: take it and the band stops swinging!' },
  walk: { chip: '🚶 Walking', dare: 'Walking bass: find the root and your bass goes for a walk!' },
  parade: { chip: '🎺 Second line', dare: 'Second line: New Orleans is coming down the street. Join the parade!' },
  disco: { chip: '🪩 Disco', dare: 'Disco: funky guitar, dancing bass. Get on the dance floor!' },
  samba: { chip: '🎉 Samba', dare: 'Samba: same tempo, twice the party!' },
  lofi: { chip: '🎧 Lo-fi', dare: 'Lo-fi: a lazy, dusty beat. Take it easy!' },
  rootless: { chip: '👻 Rootless', dare: 'Rootless: the piano drops the root. Dare to take it?' },
  colours: { chip: '🎨 9 + 13', dare: 'Colours: the piano adds 9ths and 13ths. Can you still hear the root?' },
  plain: { chip: '🍞 Plain', dare: 'Plain chords: no 9ths, no 13ths. Can you still hear the root?' },
  guide: { chip: '🎯 3rd + 7th', dare: 'Guide tones: only the 3rd and 7th. Dare to take it?' },
};
let hintTimer = null;
function flashHint(text, ms = 2600) {
  $('hint').textContent = text;
  $('hint').classList.remove('hidden');
  clearTimeout(hintTimer);
  hintTimer = setTimeout(() => $('hint').classList.add('hidden'), ms);
}

// The energy went up or down a tier. Most of it you hear and see; a word only
// for the two big moments
function onTier(tier, from) {
  if (tier < from) return;
  world.arcade.event('tier', { tier });
  if (tier === 2) popBonus('🚶 Walking!');
  else if (tier === 4) popBonus('🔥 The band is cooking!', true);
}

function onExtra(type, data) {
  world.arcade.event(type, data);
  if (type === 'start') {
    // Say what to do the first few times, then trust the player
    if (data.seen < 3) flashHint(data.gems.length === 1 ? GEM[data.gems[0]].dare : HOW[data.kind](), data.gems.length ? 3200 : 2600);
    return;
  }
  if (type === 'pocket') { conductor.pocket = true; popBonus('In the pocket!', true); }
  else if (type === 'riff') popBonus('Riff!');
  else if (type === 'beam') popBonus('Backbeat!');
  else if (type === 'gem') popBonus(GEM[data.gem].chip, true);
  updateHud();
}

// What the band is up to: a gem at work, or taken and about to be
let chipShown = '';
function updateChip(effect) {
  const armed = !effect && game.extras && game.extras.armed;
  const kind = effect || armed;
  const text = kind ? (armed ? `next: ${GEM[kind].chip}` : GEM[kind].chip) : '';
  if (text === chipShown) return;
  chipShown = text;
  $('effect').textContent = text;
  $('effect').className = kind ? `on ${kind}${armed ? ' armed' : ''}` : '';
}

function popBonus(text, big = false) {
  const el = $('bonus');
  el.textContent = text;
  el.className = '';
  void el.offsetWidth;
  el.className = big ? 'show big' : 'show';
}

function showSign(html) {
  const el = $('sign');
  el.innerHTML = html;
  el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
}

// Tutorial captions: each one appears a little before its chord is called
function updateCaption(beat) {
  for (const g of song.gates) {
    if (g.idx <= captionIdx || !g.caption) continue;
    if (beat < (g.free ? g.beat - 4 : g.call - 0.5)) break;
    captionIdx = g.idx;
    const el = $('caption');
    el.innerHTML = g.caption;
    el.classList.remove('fresh'); void el.offsetWidth; el.classList.add('fresh');
  }
}

// Each bass note you play, as you hear it: a ring from the bike and a
// readout, green on the root, lime on the root in
// the other colour (I for I6), red off it, gold for a HOME chord.
function showBassNote(b) {
  // Before the gate the chord has only just been called: holding the old
  // root there is fine (neutral), not wrong
  const early = b.beat < b.gate.beat - 0.01;
  const kind = b.gate.free ? 'home' : b.deg === b.gate.lane ? 'root' : early ? 'hold' : laneRoot(b.deg) === laneRoot(b.gate.lane) ? 'near' : 'wrong';
  world.bassPulse(kind);
  const el = $('bassNote');
  const lab = b.gate.laneNumerals[b.gate.lanes.indexOf(b.deg)];
  el.innerHTML = `your bass: <b>${spellDegree(b.gate.key, laneRoot(b.deg), b.gate.minor, b.deg === b.gate.lane ? b.gate.quality : null)}</b> <span>${lab || laneName(b.deg)}</span>`;
  el.className = '';
  void el.offsetWidth; // restart the fade
  el.className = 'show ' + kind;
}

// ── CHORD CARD ──
// The chord just played stays on screen until the next one: its name and
// position, its notes (left-hand root | upper voices), and a keyboard from
// C2 to C6 with them lit — the previous chord ghosted underneath, so you
// see which voices held and which moved.
const KB_LO = 36, KB_HI = 84;
const isBlack = m => [1, 3, 6, 8, 10].includes(m % 12);
const kbKeys = new Map();
(function buildKeyboard() {
  const svg = document.querySelector('#chordCard .kb');
  const NS = 'http://www.w3.org/2000/svg';
  const whites = [];
  for (let m = KB_LO; m <= KB_HI; m++) if (!isBlack(m)) whites.push(m);
  const w = 280 / whites.length;
  const xOf = new Map();
  whites.forEach((m, i) => {
    const r = document.createElementNS(NS, 'rect');
    r.setAttribute('x', i * w); r.setAttribute('y', 0); r.setAttribute('width', w); r.setAttribute('height', 40);
    r.setAttribute('class', 'w');
    svg.appendChild(r);
    kbKeys.set(m, r);
    xOf.set(m, i * w);
    if (m % 12 === 0) {
      const t = document.createElementNS(NS, 'text');
      t.setAttribute('x', i * w + 1); t.setAttribute('y', 38); t.setAttribute('class', 'c-mark');
      t.textContent = 'C' + (m / 12 - 1);
      svg.appendChild(t);
    }
  });
  for (let m = KB_LO; m <= KB_HI; m++) {
    if (!isBlack(m)) continue;
    const r = document.createElementNS(NS, 'rect');
    r.setAttribute('x', xOf.get(m - 1) + w * 0.65); r.setAttribute('y', 0);
    r.setAttribute('width', w * 0.7); r.setAttribute('height', 24);
    r.setAttribute('class', 'b');
    svg.appendChild(r);
    kbKeys.set(m, r);
  }
})();
let ccPrev = null; // notes of the chord shown before, for the ghost

const tensionNames = g => (g.tensions || []).filter(Boolean).sort((a, b) => parseInt(a.replace('♭', '')) - parseInt(b.replace('♭', ''))).join(' ');
const voicingName = g => (g.tensions ? `${g.rootless ? 'rootless ' : ''}${g.form} · ${tensionNames(g)}` : g.guide ? '3rd + 7th' : g.rootless ? `rootless ${g.form}` : g.form);
// The piano keyboard folds away, with the button next to pause
function foldKeys(folded) {
  $('chordCard').classList.toggle('folded', folded);
  $('keysBtn').classList.toggle('off', folded);
  $('keysBtn').setAttribute('aria-label', folded ? 'Show the piano keyboard' : 'Hide the piano keyboard');
  $('keysBtn').setAttribute('aria-pressed', String(!folded));
}
function toggleKeys() {
  settings.keysFolded = !settings.keysFolded;
  saveSettings();
  foldKeys(settings.keysFolded);
  $('keysBtn').blur(); // or Space would press it again
}
foldKeys(!!settings.keysFolded);

// The note in this voicing that tells a chord from its twin (I6 from I, Vsus
// from V), if both are on the road
function telltale(g) {
  if (g.free || !TELLTALE[g.quality] || !hasTwin(g.lane, g.lanes)) return null;
  const semis = TELLTALE[g.quality][0];
  return g.notes.find(n => (((n - g.key - g.deg - semis) % 12) + 12) % 12 === 0) ?? null;
}

function showChordCard(g, result) {
  const card = $('chordCard');
  const hasRoot = !g.rootless && !g.guide;
  const name = n => spellChordNote(g.key, g.deg, n, g.minor, g.quality);
  const tell = telltale(g), isTension = n => !!(g.tensions && g.tensions[g.notes.indexOf(n)]);
  const show = n => (isTension(n) ? `<u>${name(n)}</u>` : n === tell ? `<em>${name(n)}</em>` : name(n));
  const upper = hasRoot ? g.notes.slice(1) : g.notes;
  const cls = result === 'free' ? 'home' : result === 'miss' ? 'bad' : 'ok';
  const pos = voicingName(g);
  const num = g.func ? `${g.func} <span class="dim">(${g.numeral}7)</span>` : g.numeral;
  card.querySelector('.cc-head').innerHTML = `<span class="${cls}">${num}</span> · ${g.symbol} <span class="pos">${pos}</span>`;
  card.querySelector('.cc-notes').innerHTML = hasRoot
    ? `<b>${name(g.notes[0])}</b> | ${upper.map(show).join(' ')}`
    : `(${spellDegree(g.key, g.deg, g.minor, g.quality)}) ${upper.map(show).join(' ')}`;
  for (const [m, el] of kbKeys) el.setAttribute('class', isBlack(m) ? 'b' : 'w');
  for (const n of ccPrev || []) { const el = kbKeys.get(n); if (el) el.classList.add('ghost'); }
  g.notes.forEach((n, i) => {
    const el = kbKeys.get(n);
    if (!el) return;
    el.classList.remove('ghost');
    el.classList.add(hasRoot && i === 0 ? 'root' : 'up');
    if (isTension(n)) el.classList.add('tension');
    else if (n === tell) el.classList.add('tell');
  });
  ccPrev = g.notes;
  card.classList.remove('hidden', 'fresh'); void card.offsetWidth; card.classList.add('fresh');
}

function popJudge(text, color, sub) {
  // They share the sky: a fresh banner goes first (the chord card still
  // names the chord), an older one makes room
  if (performance.now() - bannerAt < 2000) return;
  $('banner').classList.remove('show');
  const el = $('judge');
  el.style.color = color;
  el.innerHTML = sub ? `${text}<small>${sub}</small>` : text;
  el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
}

let bannerAt = -Infinity;
function showBanner(big, sub) {
  bannerAt = performance.now();
  $('judge').classList.remove('show');
  const el = $('banner');
  el.innerHTML = `<div class="big">${big}</div><div class="sub">${sub}</div>`;
  el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
}

// The one thing at the top: how close you are to the next level (in the
// tutorial: how far through it you are)
let barAt = 0;
function updateHud() {
  if (!game) return;
  const { hit, late, near, miss } = game.stats, el = $('levelBar');
  const to = tutorial ? Math.min(1, (hit + late + near + miss) / tutChords) : game.bar;
  el.firstElementChild.style.width = `${to * 100}%`;
  el.setAttribute('aria-valuenow', Math.round(to * 100));
  el.classList.toggle('full', to >= 1);
  if (to === barAt) return;
  el.classList.remove('up', 'down'); void el.offsetWidth;
  // Emptied by a new level is no loss
  if (to > barAt || barAt < 1) el.classList.add(to > barAt ? 'up' : 'down');
  setTimeout(() => el.classList.remove('up', 'down'), 500);
  barAt = to;
}

// Where you are, for who wants to know: on the pause screen
function pauseInfo() {
  if (tutorial) return 'First ride';
  const L = LEVELS[game.stage], g = song.gates.find(x => x.beat >= game.lastBeat) || song.gates[0];
  return `<b>${L.section}</b> · level ${game.stage + 1}<br>${keyName(g.key, g.minor)} · ${Math.round(60 / song.spbAt(g.beat))} bpm · ${game.score.toLocaleString()} points`;
}

function bonusLine() {
  if (!game.extras) return '';
  const b = game.extras.stats;
  const parts = [[b.sparks, 'spark'], [b.riffs, 'riff'], [b.hops, 'backbeat hop'], [b.gems, 'gem']].filter(p => p[0]).map(([n, w]) => `${n} ${w}${n > 1 ? 's' : ''}`);
  if (b.pockets) parts.push(`${b.pockets}× in the pocket`);
  return parts.length ? `<br>Bonus <b>${b.points.toLocaleString()}</b>: ${parts.join(' · ')}` : '';
}

function showResults() {
  const s = game.stats;
  const total = s.hit + s.late + s.near + s.miss;
  const best = game.score > settings.best;
  if (best) { settings.best = game.score; saveSettings(); }
  $('resTitle').textContent = best ? 'New best score!' : 'Nice ride';
  $('resScore').textContent = game.score.toLocaleString();
  const startedAt = song.gates.length ? song.gates[0].stage : game.stage;
  $('resLines').innerHTML = `Level <b>${startedAt + 1}</b> → peak <b>${game.peak + 1}</b> → ended on <b>${game.stage + 1}</b> · ${LEVELS[game.stage].section}, ${LEVELS[game.stage].bpm} bpm<br>`
    + `${total} chords · ${s.hit} on the root${s.ahead ? ` (${s.ahead} ahead of the band)` : ''} · ${s.late} late · ${s.near ? `${s.near} right root, other colour · ` : ''}${s.miss} missed · best run ${game.bestCombo}`
    + bonusLine();

  const degs = Object.keys(s.byDeg).map(Number).sort((a, b) => a - b);
  let html = '<h3>Your ears, by degree</h3>';
  for (const d of degs) {
    const r = s.byDeg[d];
    const n = r.hit + r.late + r.near + r.miss;
    const pct = n ? Math.round(((r.hit + (r.late + r.near) * 0.5) / n) * 100) : 0;
    html += `<div class="degRow"><span class="n">${laneName(d)}</span><span class="bar"><i style="width:${pct}%"></i></span><span class="p">${r.hit + r.late}/${n}</span></div>`;
  }
  const conf = Object.entries(s.confusions).sort((a, b) => b[1] - a[1]).slice(0, 3);
  if (conf.length) {
    html += '<h3 style="margin-top:10px">Mix-ups</h3>';
    for (const [k, c] of conf) {
      const [want, got] = k.split('>').map(Number);
      html += `<div>Chord on <b>${laneName(want)}</b>, you played <b>${laneName(got)}</b>${c > 1 ? ` (${c}×)` : ''}</div>`;
    }
  }
  $('resEars').innerHTML = html;
  $('hud').classList.add('hidden');
  $('chordCard').classList.add('hidden');
  renderTitle();
  show('results');
}

// ── INPUT ──
const SWIPE = 34;
let ptr = null;
const hop = () => { if (game && game.extras) game.extras.hop(); };
// The calibration screen lies on top of the road, so it listens for itself
$('calib').addEventListener('pointerdown', e => { if (state === 'calib' && !e.target.closest('button')) calTap(e); });
$('touch').addEventListener('pointerdown', e => {
  if (state !== 'playing' || !game) return;
  ptr = { id: e.pointerId, x0: e.clientX, y0: e.clientY, at: performance.now(), moved: false, hopped: false };
  $('touch').setPointerCapture(e.pointerId);
});
$('touch').addEventListener('pointermove', e => {
  if (!ptr || e.pointerId !== ptr.id || !game) return;
  let dx = e.clientX - ptr.x0;
  // Up: hop (once per swipe)
  const up = ptr.y0 - e.clientY;
  if (!ptr.hopped && up >= SWIPE && up > Math.abs(dx)) { ptr.hopped = ptr.moved = true; hop(); }
  while (Math.abs(dx) >= SWIPE) {
    const dir = Math.sign(dx);
    game.step(dir);
    ptr.x0 += dir * SWIPE;
    ptr.moved = true;
    dx = e.clientX - ptr.x0;
  }
});
$('touch').addEventListener('pointerup', e => {
  if (!ptr || e.pointerId !== ptr.id) return;
  // A short tap, on the road: a thumb that was resting there isn't one, and
  // up in the sky there's no lane to tap, only buttons to miss
  const tap = !ptr.moved && performance.now() - ptr.at < 400 && e.clientY > innerHeight * 0.3;
  if (tap && game && state === 'playing') {
    const xs = world.laneScreenXs();
    let best = 0;
    xs.forEach((x, i) => { if (Math.abs(x - e.clientX) < Math.abs(xs[best] - e.clientX)) best = i; });
    game.setDegree(game.lanes[best]);
  }
  ptr = null;
});
$('touch').addEventListener('pointercancel', () => { ptr = null; });

// Buttons you press while riding. With a thumb on the road, a second finger
// gets no click from the browser, so they go by the finger itself; and
// whatever the thumb was doing doesn't count as a tap any more.
function onPress(btn, fn) {
  let pressed = -Infinity;
  btn.addEventListener('pointerdown', () => { if (ptr) ptr.moved = true; });
  btn.addEventListener('pointerup', e => { if (e.button === 0) { pressed = performance.now(); fn(); } });
  // From a keyboard or a screen reader there's only the click
  btn.addEventListener('click', () => { if (performance.now() - pressed > 600) fn(); });
}
onPress($('pauseBtn'), pause);
onPress($('keysBtn'), toggleKeys);

document.addEventListener('keydown', e => {
  if (state === 'calib' && (e.code === 'Space' || e.code === 'Enter')) { if (e.target.tagName === 'BUTTON' && !cal.phase) return; e.preventDefault(); if (!e.repeat) calTap(e); return; }
  if (state === 'title' && (e.code === 'Space' || e.code === 'Enter') && document.activeElement === document.body) {
    e.preventDefault(); startRide(startLevel()); return;
  }
  if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') {
    if (state === 'mixer') closeMixer(); else if (state === 'playing') pause(); else if (state === 'paused') resume();
    return;
  }
  if (state !== 'playing' || !game || e.repeat) return;
  if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') { e.preventDefault(); game.step(-1); }
  else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') { e.preventDefault(); game.step(1); }
  else if (e.code === 'Space' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') { e.preventDefault(); hop(); }
  else if (e.key === 'k' || e.key === 'K') toggleKeys();
  else if (/^[1-7]$/.test(e.key)) game.jumpToScaleDegree(parseInt(e.key));
});

// ── CALIBRATION ──
// Clicks at 80 bpm; the first four are a count-in, then you tap along with
// twelve. The median gap between your taps and the clicks is how far behind
// the reported audio clock you actually hear (Bluetooth, slow outputs) plus
// your own habit. Afterwards the clicks go on with a light that uses the
// result, so you can see for yourself whether it's right.
const cal = { spb: 0.75, countIn: 4, taps: 12, check: 24, from: -0.2, to: 0.5, t0: 0, next: 0, offsets: [], phase: null, timer: null };
const offsetText = s => (Math.abs(s) < 0.02 ? 'You hear it right on time' : `You hear it about ${Math.round(Math.abs(s) * 1000)} ms ${s > 0 ? 'late' : 'early'}`);
function openCalib() {
  state = 'calib';
  calStop();
  $('calMsg').textContent = settings.calib ? `${offsetText(settings.calib)}: the game allows for that. Other headphones? Do it again.` : '';
  $('calDots').innerHTML = Array.from({ length: cal.taps }, () => '<i></i>').join('');
  show('calib');
}
function calStop() {
  clearInterval(cal.timer);
  cal.phase = null;
  $('calLight').classList.add('hidden');
  $('calStart').textContent = 'Start';
}
$('calStart').onclick = async e => {
  e.stopPropagation();
  $('calStart').blur(); // or Space would press it again
  openCalib();
  await audio.init();
  await audio.ready;
  if (state !== 'calib' || cal.phase) return;
  Object.assign(cal, { offsets: [], t0: audio.now + 0.5, next: 0, phase: 'tap' });
  cal.timer = setInterval(calTick, 25);
  $('calMsg').textContent = 'Listen for four, then tap along…';
  $('calStart').textContent = 'Start again';
};
$('calDone').onclick = e => { e.stopPropagation(); calStop(); toTitle(); };
function calTick() {
  const all = cal.countIn + cal.taps;
  // A little at a time, so it stops when you do
  while (cal.next < all + cal.check && cal.t0 + cal.next * cal.spb < audio.now + 0.2) {
    audio.drum(cal.next < cal.countIn ? 'clickHi' : 'click', cal.t0 + cal.next * cal.spb, 0.8, 0, audio.clickBus);
    cal.next++;
  }
  const heard = audio.heardTime() - cal.t0;
  if (cal.phase === 'tap' && heard > (all - 1) * cal.spb + cal.to) finishCalib();
  if (cal.phase === 'check') {
    const at = (heard - settings.calib) / cal.spb;
    $('calLight').classList.toggle('on', at - Math.floor(at) < 0.2);
    if (at > all + cal.check) { calStop(); $('calStart').textContent = 'Start again'; }
  }
}
function calTap(e) {
  if (cal.phase !== 'tap') return;
  // When the finger came down, not when we got round to it
  const waited = Math.max(0, Math.min(0.1, (performance.now() - e.timeStamp) / 1000));
  const heard = audio.heardTime() - waited - cal.t0;
  const k = Math.floor((heard - cal.from) / cal.spb), off = heard - k * cal.spb;
  if (k < cal.countIn || k >= cal.countIn + cal.taps || off > cal.to) return;
  cal.offsets[k - cal.countIn] = off;
  $('calDots').children[k - cal.countIn].classList.add('tap');
}
function finishCalib() {
  const mid = l => l.sort((a, b) => a - b)[Math.floor(l.length / 2)];
  const taps = cal.offsets.filter(x => x !== undefined), off = mid(taps.slice());
  const again = msg => { calStop(); $('calMsg').textContent = msg; $('calStart').textContent = 'Try again'; };
  if (taps.length < 7) return again('Not enough taps. Try again?');
  if (mid(taps.map(x => Math.abs(x - off))) > 0.06) return again('Your taps were a bit all over the place, so nothing was changed. Try again?');
  settings.calib = off;
  saveSettings();
  cal.phase = 'check';
  $('calLight').classList.remove('hidden');
  $('calMsg').textContent = `${offsetText(off)}. Saved! Now watch: does the light flash with the click? Then it's right.`;
}

// ── FRAME LOOP ──
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  let beat, gates, lanes, deg, effect = null;

  if (game && (state === 'playing' || state === 'paused' || state === 'over')) {
    if (state === 'playing') game.update();
    beat = conductor.heardBeat();
    gates = song.gates;
    lanes = game.lanes;
    deg = game.deg;
    for (const b of conductor.takeHeardBass()) showBassNote(b);
    for (const { midi } of conductor.takeHeardGlints()) world.arcade.event('glint', { midi });
    if (tutorial) updateCaption(beat);
    const up = gates.find(g => g.beat >= beat - 0.25);
    const phrase = song.phraseAt(beat);
    effect = phrase ? phrase.effect : null;
    updateChip(effect);
    if (up && `${up.key}:${up.stage}:${up.phrase.effect}` !== shownKey) {
      shownKey = `${up.key}:${up.stage}:${up.phrase.effect}`;
      world.setKey(up.key);
    }
  } else {
    // Attract mode: a silent ride at 96 bpm
    attractBeat += dt * 1.6;
    attract.ensure(attractBeat + 40);
    beat = attractBeat;
    gates = attract.gates;
    const next = gates.find(g => g.beat > beat && !g.free);
    if (next && next.beat - beat < 0.6) attractDeg = next.lane;
    const cur = gates.find(g => g.beat >= beat - 0.5);
    lanes = cur ? cur.lanes : LEVELS[0].lanes;
    deg = attractDeg;
    if (cur && cur.key !== shownKey) { shownKey = cur.key; world.setKey(cur.key); }
  }

  world.update(dt, { beat, gates, lanes, deg, extras: game && state !== 'title' ? game.extras : null, effect, energy: game && state !== 'title' ? game.energy : null });
  if (state === 'playing') updateHudLive();
  requestAnimationFrame(frame);
}
function updateHudLive() {
  conductor.pocket = !!(game.extras && game.extras.pocket);
  if (!tutorial && game.bar !== barAt) updateHud();
}
requestAnimationFrame(frame);

// For tests and debugging
window.__rr = { get tutorial() { return tutorial; }, startTutorial, get game() { return game; }, get song() { return song; }, get conductor() { return conductor; }, get state() { return state; }, audio, world, startRide };
