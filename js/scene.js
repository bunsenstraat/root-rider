// Root Rider — the 3D world.
//
// The world is laid out in beats: z = -beat * D. The camera rides along at
// the beat you're hearing, so the road's spacing *is* the music's spacing —
// bar lines are bars, gates sit on downbeats, and faster tempos really do
// rush at you.

import * as THREE from '../vendor/three.module.min.js';
import { NUMERALS, laneName } from './theory.js';
import { Arcade } from './arcade.js';

const D = 7;          // world units per beat
const W = 2.4;        // lane width
const AHEAD = 28;     // beats of road with gates on it
const FOG = new THREE.Color(0x1a0b33);

export const keyColor = key => new THREE.Color().setHSL(((key * 7) % 12) / 12, 0.85, 0.6);
// Shaders here write the screen's own colours: no conversion
const raw = hex => new THREE.Color().setHex(hex, THREE.LinearSRGBColorSpace);
// Night and a summer's day. The better it goes, the further it is (this.day)
const NIGHT = { top: new THREE.Color(0x03020a), horizon: FOG, glow: new THREE.Color(0x6a1f6e), fog: FOG, city: new THREE.Color(0x07040f), up: new THREE.Color(0x8a7bff), down: new THREE.Color(0x220a33) };
const DAY = { top: raw(0x1f7fe0), horizon: raw(0xaedcf7), glow: raw(0x000000), fog: new THREE.Color(0xaedcf7), city: new THREE.Color(0x7fa3cc), up: new THREE.Color(0xe6f4ff), down: new THREE.Color(0x5a8a3a) };
const DAWN = raw(0xff7a3c);
const laneX = (i, n) => (i - (n - 1) / 2) * W;

export class World {
  constructor(canvas) {
    this.canvas = canvas;
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    r.setClearColor(FOG);
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(FOG, 50, 175);
    this.camera = new THREE.PerspectiveCamera(62, 1, 0.1, 900);
    this.color = keyColor(0);
    this.targetColor = this.color.clone();
    this.roadHalf = 3 * W / 2;
    this.lanes = [0, 5, 7];
    this.bikeX = 0;
    this.bikeVX = 0;
    this.shake = 0;
    this.pulse = 0;
    this.beat = 0;
    this.camDist = 9;
    this.day = 0; // 0 night, 1 a summer's day

    this.buildLights();
    this.buildSky();
    this.buildRoad();
    this.buildPillars();
    this.buildBike();
    this.buildParticles();
    this.buildRings();
    this.arcade = new Arcade(this, D, laneX);
    this.gateVisuals = [];
    this.gatePool = [];
    this.textures = new Map();
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  // ── BUILD ──
  buildLights() {
    this.scene.add(this.hemi = new THREE.HemisphereLight(0x8a7bff, 0x220a33, 1.1));
    const d = new THREE.DirectionalLight(0xffffff, 1.6);
    d.position.set(3, 8, 6);
    this.scene.add(d);
    this.sun = d;
  }

  buildSky() {
    // Gradient dome that rides with the camera
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(600, 24, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide, depthWrite: false, fog: false,
        uniforms: { uTop: { value: new THREE.Color(0x03020a) }, uHorizon: { value: FOG.clone() }, uGlow: { value: new THREE.Color(0x6a1f6e) } },
        vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: `uniform vec3 uTop; uniform vec3 uHorizon; uniform vec3 uGlow; varying vec3 vP;
          void main(){ float y = vP.y; vec3 c = mix(uHorizon, uTop, smoothstep(0.0, 0.45, y));
          c += uGlow * exp(-abs(y) * 14.0) * 0.6; gl_FragColor = vec4(c, 1.0); }`,
      }),
    );
    sky.renderOrder = -10;
    this.sky = sky;
    this.scene.add(sky);

    // A big striped sun low on the horizon, in the key's colour
    this.sunMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false,
      uniforms: { uColor: { value: this.color.clone() }, uPulse: { value: 0 }, uDay: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform vec3 uColor; uniform float uPulse, uDay; varying vec2 vUv;
        void main(){ vec2 p = vUv * 2.0 - 1.0; float r = length(p); if (r > 1.0) discard;
          float y = vUv.y; float band = step(0.5, fract(y * 9.0 + 0.25)) + step(0.55, y);
          if (y < 0.55 && band < 0.5 && fract(y * 9.0) > 0.3 + y * 0.6 + uDay * 1.2) discard;
          vec3 hot = vec3(1.0, 0.85, 0.5);
          vec3 c = mix(uColor * 1.1, hot, smoothstep(0.1, 1.0, y));
          c = mix(c, vec3(1.0, 0.93, 0.6), uDay * 0.9);
          float a = smoothstep(1.0, 0.96, r);
          gl_FragColor = vec4(c * (0.9 + uPulse * 0.25), a); }`,
    });
    this.sunMesh = new THREE.Mesh(new THREE.CircleGeometry(70, 48), this.sunMat);
    this.sunMesh.renderOrder = -9;
    this.scene.add(this.sunMesh);

    // Skyline silhouettes in front of the sun
    const n = 90;
    const city = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshBasicMaterial({ color: 0x07040f, fog: false }),
      n,
    );
    this.towers = [];
    for (let i = 0; i < n; i++) {
      const x = (i / n - 0.5) * 900 + (Math.random() - 0.5) * 8;
      const h = 8 + Math.pow(Math.random(), 2.2) * 70;
      const w = 6 + Math.random() * 14;
      this.towers.push({ x, h, w, z: -420 - Math.random() * 40, phase: Math.random() });
    }
    city.renderOrder = -8;
    this.city = city;
    this.poseCity(0, 0);
    this.scene.add(city);

    // Stars
    const sg = new THREE.BufferGeometry();
    const sp = new Float32Array(600 * 3);
    for (let i = 0; i < 600; i++) {
      const th = Math.random() * Math.PI * 2, ph = Math.random() * 0.45 + 0.08;
      sp[i * 3] = Math.cos(th) * Math.cos(ph) * 500;
      sp[i * 3 + 1] = Math.sin(ph) * 500;
      sp[i * 3 + 2] = Math.sin(th) * Math.cos(ph) * 500;
    }
    sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xbfb8ff, size: 1.4, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.8 }));
    this.scene.add(this.stars);
  }

  // The better it goes, the further the sun is up: night, dawn, summer. It
  // takes its time, both ways. Lo-fi's rain and the disco keep the lights off
  updateDay(dt) {
    const { mood, energy } = this.arcade, x = Math.max(0, Math.min(1, (energy - 0.42) / 0.5));
    const want = x * x * (3 - 2 * x) * (1 - Math.max(mood.lofi, mood.disco));
    this.day += (want - this.day) * (1 - Math.exp(-dt * (want > this.day ? 0.5 : 0.9)));
    const d = this.day < 0.002 ? 0 : this.day, dawn = 4 * d * (1 - d);
    const mix = (to, key) => to.lerpColors(NIGHT[key], DAY[key], d);
    const sky = this.sky.material.uniforms, road = this.roadMat.uniforms;
    mix(sky.uTop.value, 'top');
    mix(sky.uHorizon.value, 'horizon').lerp(DAWN, dawn * 0.3);
    mix(sky.uGlow.value, 'glow').lerp(DAWN, dawn * 0.5);
    road.uFog.value.copy(sky.uHorizon.value);
    road.uDay.value = this.sunMat.uniforms.uDay.value = d;
    road.uFogFar.value = 175 + 200 * d;
    mix(this.scene.fog.color, 'fog');
    this.scene.fog.far = 175 + 35 * d;
    mix(this.hemi.color, 'up');
    mix(this.hemi.groundColor, 'down');
    this.hemi.intensity = 1.1 + 0.9 * d;
  }

  // The skyline breathes with the beat, and in the pocket it's an equaliser
  poseCity(beat, pocket) {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion();
    this.towers.forEach((t, i) => {
      const ph = beat * (i % 3 === 0 ? 1 : i % 3 === 1 ? 0.5 : 2) + (i % 3) * 0.25;
      const kick = Math.exp(-(ph - Math.floor(ph)) * 3.5);
      const h = t.h * (1 + 0.035 * kick) + pocket * (6 + 26 * t.phase) * kick;
      m.compose(new THREE.Vector3(t.x, h / 2 - 4, t.z), q, new THREE.Vector3(t.w, h, t.w));
      this.city.setMatrixAt(i, m);
    });
    this.city.instanceMatrix.needsUpdate = true;
  }

  // The road and the ground are one big plane drawn by a shader: lanes,
  // dashed dividers, beat lines and bar lines all come from world position,
  // so the plane just follows the camera.
  buildRoad() {
    this.roadMat = new THREE.ShaderMaterial({
      uniforms: {
        uHalf: { value: this.roadHalf }, uW: { value: W }, uD: { value: D },
        uColor: { value: this.color.clone() }, uPulse: { value: 0 }, uBarPulse: { value: 0 },
        uFog: { value: FOG.clone() }, uFogNear: { value: 50 }, uFogFar: { value: 175 },
        uBikeX: { value: 0 }, uBikeZ: { value: 0 }, uPocket: { value: 0 },
        uDay: { value: 0 }, uDisco: { value: 0 }, uBeat: { value: 0 },
      },
      vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `
        uniform float uHalf, uW, uD, uPulse, uBarPulse, uFogNear, uFogFar, uBikeX, uBikeZ;
        uniform float uPocket, uDay, uDisco, uBeat; uniform vec3 uColor, uFog; varying vec3 vW;
        float hash(vec2 p){ p = mod(p, 289.0); return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        vec3 party(float h){ return 0.5 + 0.5 * cos(6.2832 * (h + vec3(0.0, 0.33, 0.67))); }
        // Meadows, mown in strips a bar long, with flowers near the road
        vec3 meadow(vec2 p, float far){
          float strip = step(0.5, fract(-p.y / uD / 8.0));
          float roll = sin(p.x * 0.11 + p.y * 0.05) * sin(p.y * 0.023);
          vec3 g = mix(vec3(0.27, 0.56, 0.18), vec3(0.36, 0.67, 0.24), strip * 0.55 + roll * 0.3 + 0.2);
          vec2 cell = floor(p / 1.7), at = fract(p / 1.7) - 0.5;
          float h = hash(cell);
          float d = length(at - (vec2(hash(cell + 7.0), hash(cell + 13.0)) - 0.5) * 0.6);
          vec3 petal = h < 0.12 ? vec3(1.0, 0.36, 0.3) : h < 0.24 ? vec3(1.0, 0.95, 0.9) : vec3(1.0, 0.83, 0.25);
          return mix(g, petal, step(h, 0.36) * (1.0 - smoothstep(0.1, 0.14, d)) * (1.0 - smoothstep(20.0, 60.0, far)));
        }
        float line(float d, float w){ return 1.0 - smoothstep(w * 0.5, w, d); }
        void main(){
          float x = vW.x; float beat = -vW.z / uD; float ax = abs(x);
          vec3 c;
          float dist = length(vW - cameraPosition);
          if (ax > uHalf + 0.35) {
            // Ground: a dim grid, brighter on the beat
            vec2 g = abs(fract(vec2(x, vW.z) / 6.0 + 0.5) - 0.5) * 6.0;
            float gl = max(line(g.x, 0.12), line(g.y, 0.12));
            c = vec3(0.03, 0.015, 0.07) + uColor * gl * (0.18 + uPulse * 0.12);
            if (uDay > 0.001) c = mix(c, meadow(vec2(x, vW.z), dist), uDay);
          } else {
            c = mix(vec3(0.05, 0.03, 0.11), vec3(0.17, 0.16, 0.27), uDay);
            // Lane dividers, dashed
            float p = (x + uHalf) / uW;
            float dv = abs(p - floor(p + 0.5)) * uW;
            float dash = step(0.45, fract(beat * 2.0));
            // A dance floor: every tile its own colour, all change on the beat
            if (uDisco > 0.001) {
              vec2 tile = vec2(floor(p), floor(beat * 2.0));
              vec2 in2 = abs(vec2(fract(p), fract(beat * 2.0)) - 0.5);
              float lit = step(0.45, hash(tile + uBeat * 3.0)) * step(max(in2.x, in2.y), 0.46);
              c += party(hash(tile + 5.0 + uBeat)) * lit * uDisco * (0.13 + 0.2 * uPulse);
            }
            if (ax < uHalf - 0.2) c += uColor * line(dv, 0.09) * dash * 0.55;
            // Beat and bar lines
            float fb = abs(fract(beat + 0.5) - 0.5) * uD;
            float fbar = abs(fract(beat / 4.0 + 0.125) - 0.125) * 4.0 * uD;
            c += vec3(0.55, 0.5, 0.9) * line(fb, 0.12) * 0.16;
            c += uColor * line(fbar, 0.3) * (0.55 + uBarPulse * 0.6);
            // Glow under the bike
            float bd = length(vec2(x - uBikeX, (vW.z - uBikeZ) * 0.6));
            c += uColor * exp(-bd * bd * 0.5) * 0.35;
          }
          // Edges
          float e = abs(ax - uHalf);
          // In the pocket a rainbow runs down them, in time
          vec3 rainbow = 0.55 + 0.45 * cos(6.2832 * (beat * 0.125 + vec3(0.0, 0.33, 0.67)));
          c += mix(uColor, rainbow, uPocket * 0.85) * (line(e, 0.22) * 1.4 + exp(-e * 2.5) * 0.25) * (1.0 + uPulse * 0.5);
          float f = smoothstep(uFogNear, uFogFar, dist);
          gl_FragColor = vec4(mix(c, uFog, f), 1.0);
        }`,
    });
    this.road = new THREE.Mesh(new THREE.PlaneGeometry(420, 520), this.roadMat);
    this.road.rotation.x = -Math.PI / 2;
    this.scene.add(this.road);
  }

  // Light pylons on every bar, both sides, pulsing with the ride cymbal
  buildPillars() {
    this.pillarMat = new THREE.MeshBasicMaterial({ color: this.color.clone() });
    this.pillarCapMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const geo = new THREE.BoxGeometry(0.35, 1, 0.35);
    this.pillars = [];
    for (let i = 0; i < 2 * 12; i++) {
      const p = new THREE.Mesh(geo, this.pillarMat);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.18, 0.7), this.pillarCapMat);
      const g = new THREE.Group();
      g.add(p); g.add(cap);
      g.userData = { p, cap, side: i % 2 ? 1 : -1, h: 2 + Math.random() * 3 };
      this.pillars.push(g);
      this.scene.add(g);
    }
  }

  buildBike() {
    const g = new THREE.Group();
    const bodyMat = this.bodyMat = new THREE.MeshStandardMaterial({ color: 0xf2f0ff, metalness: 0.35, roughness: 0.3, emissive: 0x2a1a55 });
    const body = new THREE.Mesh(new THREE.ConeGeometry(0.55, 2.2, 4), bodyMat);
    body.rotation.x = -Math.PI / 2;
    body.rotation.y = Math.PI / 4;
    body.scale.set(1, 1, 0.45);
    g.add(body);
    const wingGeo = new THREE.BoxGeometry(2.0, 0.06, 0.55);
    const wing = new THREE.Mesh(wingGeo, bodyMat);
    wing.position.set(0, -0.05, 0.45);
    g.add(wing);
    this.finMat = new THREE.MeshBasicMaterial({ color: this.color.clone() });
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.4, 0.8), this.finMat);
    fin.position.set(0, 0.22, 0.65);
    g.add(fin);
    for (const x of [-1.0, 1.0]) {
      const tip = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.6), this.finMat);
      tip.position.set(x, -0.05, 0.45);
      g.add(tip);
    }
    const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 10), new THREE.MeshStandardMaterial({ color: 0x223355, metalness: 0.9, roughness: 0.1, emissive: 0x0a1030 }));
    canopy.scale.set(1, 0.6, 1.6);
    canopy.position.set(0, 0.18, 0.05);
    g.add(canopy);
    this.engineMat = new THREE.MeshBasicMaterial({ color: this.color.clone() });
    for (const x of [-0.3, 0.3]) {
      const e = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 8), this.engineMat);
      e.position.set(x, 0, 1.05);
      g.add(e);
    }
    // Light trail: a fading ribbon behind each engine
    const trailMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uColor: { value: this.color.clone() } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 uColor; varying vec2 vUv; void main(){ float a = (1.0 - vUv.y) * (1.0 - abs(vUv.x - 0.5) * 2.0); gl_FragColor = vec4(uColor * 1.4, a * 0.8); }',
    });
    this.trailMat = trailMat;
    for (const x of [-0.3, 0.3]) {
      const t = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 5), trailMat);
      t.rotation.x = -Math.PI / 2;
      t.position.set(x, -0.02, 3.6);
      g.add(t);
    }
    this.bike = g;
    this.scene.add(g);
  }

  buildParticles() {
    const n = 240;
    const geo = new THREE.BufferGeometry();
    this.pPos = new Float32Array(n * 3);
    this.pVel = new Float32Array(n * 3);
    this.pLife = new Float32Array(n);
    this.pCol = new Float32Array(n * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(this.pPos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.pCol, 3));
    this.particles = new THREE.Points(geo, new THREE.PointsMaterial({
      size: 0.28, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    this.particles.frustumCulled = false;
    this.pNext = 0;
    this.scene.add(this.particles);
  }

  // A ring that pulses out from the bike each time your bass note sounds:
  // this is the note you are playing.
  buildRings() {
    this.rings = [];
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(
        new THREE.RingGeometry(0.75, 0.95, 48),
        new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }),
      );
      m.rotation.x = -Math.PI / 2;
      m.userData.life = 0;
      this.rings.push(m);
      this.scene.add(m);
    }
    this.ringNext = 0;
  }

  bassPulse(kind) {
    const r = this.rings[this.ringNext];
    this.ringNext = (this.ringNext + 1) % this.rings.length;
    r.material.color.set({ root: 0x6bffb0, near: 0xc8ff6b, wrong: 0xff3b5c, home: 0xffd27a, hold: 0xb8b0e8 }[kind]);
    r.userData.life = 1;
  }

  updateRings(dt) {
    for (const r of this.rings) {
      const u = r.userData;
      if (u.life <= 0) { r.visible = false; continue; }
      u.life = Math.max(0, u.life - dt / 0.5);
      r.visible = true;
      const k = 1 - u.life;
      r.scale.setScalar(1 + k * 2.6);
      r.material.opacity = u.life * 0.9;
      r.position.set(this.bikeX, 0.06, this.bike.position.z);
    }
  }

  burst(pos, color, count = 40, speed = 7) {
    for (let k = 0; k < count; k++) {
      const i = this.pNext;
      this.pNext = (this.pNext + 1) % this.pLife.length;
      this.pPos[i * 3] = pos.x; this.pPos[i * 3 + 1] = pos.y; this.pPos[i * 3 + 2] = pos.z;
      const th = Math.random() * Math.PI * 2, up = Math.random();
      this.pVel[i * 3] = Math.cos(th) * speed * (0.4 + Math.random());
      this.pVel[i * 3 + 1] = up * speed;
      this.pVel[i * 3 + 2] = Math.sin(th) * speed * (0.4 + Math.random()) - 6;
      this.pLife[i] = 0.5 + Math.random() * 0.5;
      this.pCol[i * 3] = color.r; this.pCol[i * 3 + 1] = color.g; this.pCol[i * 3 + 2] = color.b;
    }
  }

  // ── LABELS ──
  texture(text, { color = '#ffffff', bg = null, w = 256, h = 128, size = 84 } = {}) {
    const k = text + color + bg + size;
    if (this.textures.has(k)) return this.textures.get(k);
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const x = c.getContext('2d');
    if (bg) {
      x.fillStyle = bg;
      x.beginPath();
      x.roundRect ? x.roundRect(8, 8, w - 16, h - 16, 28) : x.rect(8, 8, w - 16, h - 16);
      x.fill();
    }
    const font = px => `800 ${px}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
    x.font = font(size);
    // Long chord names shrink to fit their lane
    const fit = (w - 44) / x.measureText(text).width;
    if (fit < 1) x.font = font(Math.floor(size * fit));
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.shadowColor = 'rgba(160,140,255,0.9)';
    x.shadowBlur = 18;
    x.fillStyle = color;
    x.fillText(text, w / 2, h / 2 + 4);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    this.textures.set(k, t);
    return t;
  }

  // ── GATES ──
  makeGateVisual() {
    const g = new THREE.Group();
    const tiles = [], labels = [];
    for (let i = 0; i < 12; i++) { // up to a fully chromatic road
      const tm = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.12, depthWrite: false, blending: THREE.AdditiveBlending });
      const tile = new THREE.Mesh(new THREE.PlaneGeometry(W * 0.84, D * 0.42), tm);
      tile.rotation.x = -Math.PI / 2;
      tile.position.y = 0.03;
      g.add(tile);
      tiles.push(tile);
      const lm = new THREE.SpriteMaterial({ transparent: true, depthWrite: false });
      const label = new THREE.Sprite(lm);
      label.scale.set(2.5, 1.25, 1);
      label.position.y = 1.9;
      g.add(label);
      labels.push(label);
    }
    // The arch over the road
    const archMat = new THREE.MeshBasicMaterial({ color: this.color.clone(), transparent: true, opacity: 0.9 });
    const postGeo = new THREE.BoxGeometry(0.16, 3.4, 0.16);
    const left = new THREE.Mesh(postGeo, archMat), right = new THREE.Mesh(postGeo, archMat);
    left.position.y = right.position.y = 1.7;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1, 0.16, 0.16), archMat);
    bar.position.y = 3.4;
    g.add(left, right, bar);
    // The listening zone: where the piano has called this chord
    const zoneMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.05, depthWrite: false, blending: THREE.AdditiveBlending });
    const zone = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), zoneMat);
    zone.rotation.x = -Math.PI / 2;
    zone.position.y = 0.015;
    g.add(zone);
    // Tutorial: an arrow over the lane to take
    const arrow = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.texture('▼', { color: '#ffd27a', size: 96 }), transparent: true, depthWrite: false }));
    arrow.scale.set(1.6, 0.8, 1);
    arrow.position.y = 3.0;
    arrow.visible = false;
    g.add(arrow);
    g.userData = { tiles, labels, left, right, bar, archMat, zone, arrow, gate: null };
    this.scene.add(g);
    return g;
  }

  assignGate(v, gate) {
    const u = v.userData;
    u.gate = gate;
    u.flash = 0;
    u.arrow.visible = false;
    u.guideShown = false;
    const n = gate.lanes.length;
    const half = n * W / 2;
    v.position.z = -gate.beat * D;
    u.tiles.forEach((t, i) => {
      t.visible = u.labels[i].visible = i < n;
      if (i >= n) return;
      const deg = gate.lanes[i];
      const x = laneX(i, n);
      t.position.x = u.labels[i].position.x = x;
      t.material.color.set(0xffffff);
      t.material.opacity = 0.1;
      const lm = u.labels[i].material;
      if (gate.free) {
        const home = deg === 0;
        if (gate.labelMode === 'names' || gate.labelMode === 'shuffled') {
          // Time to read the new key's lanes: all of them, home in gold
          lm.map = this.texture(gate.laneLabels[i], { color: home ? '#ffd27a' : '#ffffff' });
          lm.opacity = 1;
        } else {
          lm.map = this.texture(home ? 'HOME' : '·', { color: home ? '#ffe9a8' : '#776d99', size: home ? 64 : 84 });
          lm.opacity = home ? 1 : 0.35;
        }
        if (home) { t.material.color.set(0xffd27a); t.material.opacity = 0.35; }
      } else {
        lm.map = this.texture(gate.laneLabels ? gate.laneLabels[i] : laneName(deg));
        lm.opacity = 1;
      }
      lm.needsUpdate = true;
      u.labels[i].userData.baseOpacity = lm.opacity;
    });
    u.left.position.x = -half - 0.2;
    u.right.position.x = half + 0.2;
    u.bar.scale.x = 2 * half + 0.56;
    u.archMat.color.copy(keyColor(gate.key));
    u.archMat.opacity = gate.free ? 0.5 : 0.9;
    const len = (gate.beat - gate.call) * D;
    u.zone.visible = len > 0.5;
    if (u.zone.visible) {
      u.zone.scale.set(2 * half, len, 1);
      u.zone.position.z = len / 2 + D * 0.21;
    }
    v.visible = true;
  }

  // A gate was judged: light the tiles. On a miss the right lane shows its
  // label again (amber), and yours goes red: you see what you should have
  // heard.
  judged(gate, result, got) {
    const v = this.gateVisuals.find(x => x.userData.gate === gate);
    const bikePos = new THREE.Vector3(this.bikeX, 0.6, -gate.beat * D);
    if (result === 'free') {
      if (v) v.userData.flash = 1;
      return;
    }
    if (!v) return;
    const u = v.userData;
    const i = gate.lanes.indexOf(gate.lane);
    const tile = u.tiles[i];
    const label = u.labels[i];
    u.flash = 1;
    if (result === 'hit' || result === 'late' || result === 'ahead' || result === 'near') {
      const col = { hit: 0x6bffb0, late: 0xc8ff6b, ahead: 0xffd27a, near: 0xc8ff6b }[result];
      tile.material.color.set(col);
      tile.material.opacity = 0.75;
      label.material.opacity = Math.max(label.material.opacity, 0.9);
      this.burst(bikePos, new THREE.Color(col), result === 'late' || result === 'near' ? 28 : result === 'ahead' ? 70 : 46, result === 'ahead' ? 9 : 7);
      this.burst(bikePos, this.color, 20, 5);
    } else {
      tile.material.color.set(0xffb347);
      tile.material.opacity = 0.7;
      label.material.opacity = 1;
      const j = gate.lanes.indexOf(got);
      if (j >= 0) { u.tiles[j].material.color.set(0xff3b5c); u.tiles[j].material.opacity = 0.75; }
      this.shake = 0.6;
      this.burst(bikePos, new THREE.Color(0xff3b5c), 24, 4);
    }
  }

  setKey(key) { this.targetColor = keyColor(key); }

  // ── FRAME ──
  resize() {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  // Screen x (CSS px) of each lane's centre just ahead of the bike — for taps
  laneScreenXs() {
    const n = this.lanes.length;
    const rect = this.canvas.getBoundingClientRect();
    return this.lanes.map((_, i) => {
      const p = new THREE.Vector3(laneX(i, n), 0, this.bike.position.z - D * 0.6).project(this.camera);
      return rect.left + (p.x + 1) / 2 * rect.width;
    });
  }

  update(dt, { beat, gates, lanes, deg, extras = null, effect = null, energy = null }) {
    this.beat = beat;
    this.lanes = lanes;
    const n = lanes.length;
    const z = -beat * D;

    // Colour drifts to the new key's
    this.color.lerp(this.targetColor, 1 - Math.exp(-dt * 3));
    for (const m of [this.roadMat.uniforms.uColor, this.sunMat.uniforms.uColor, this.trailMat.uniforms.uColor]) m.value.copy(this.color);
    this.pillarMat.color.copy(this.color);
    this.engineMat.color.copy(this.color);
    this.finMat.color.copy(this.color);
    this.bodyMat.emissive.copy(this.color).multiplyScalar(0.12 + this.pulse * 0.1);

    // Beat pulse
    const ph = beat - Math.floor(beat);
    this.pulse = beat >= 0 ? Math.exp(-ph * 5) : 0;
    const barPh = (beat / 4) - Math.floor(beat / 4);
    const barPulse = beat >= 0 ? Math.exp(-barPh * 4 * 3) : 0;

    // Road width eases to the lane count
    this.roadHalf += (n * W / 2 - this.roadHalf) * (1 - Math.exp(-dt * 4));
    const ru = this.roadMat.uniforms;
    ru.uHalf.value = this.roadHalf;
    ru.uPulse.value = this.pulse * (0.7 + 0.7 * this.arcade.energy);
    ru.uBarPulse.value = barPulse;

    // Bike: spring to its lane, bank into the turn, bob on the beat
    const i = Math.max(0, lanes.indexOf(deg));
    const tx = laneX(i, n);
    const prevX = this.bikeX;
    this.bikeX += (tx - this.bikeX) * (1 - Math.exp(-dt * 16));
    this.bikeVX = (this.bikeX - prevX) / Math.max(dt, 1e-3);
    const hop = this.arcade.hop();
    this.bike.position.set(this.bikeX, 0.5 + this.pulse * 0.08 + hop.y, z);
    this.bike.rotation.z = Math.max(-0.6, Math.min(0.6, -this.bikeVX * 0.045)) + hop.roll;
    this.bike.rotation.x = hop.y * 0.12;
    this.bike.rotation.y = Math.max(-0.25, Math.min(0.25, -this.bikeVX * 0.012));
    ru.uBikeX.value = this.bikeX;
    ru.uBikeZ.value = z;

    // Camera: far enough back that the whole road fits, in portrait too
    const aspect = this.camera.aspect;
    const vfov = aspect < 1 ? 70 : 60;
    this.camera.fov = vfov + this.arcade.rush * 9; // double time: the view stretches
    const halfNeeded = this.roadHalf + 1.0;
    const tanH = Math.tan(THREE.MathUtils.degToRad(vfov / 2)) * aspect;
    const want = Math.min(44, Math.max(8.5, halfNeeded / tanH));
    this.camDist += (want - this.camDist) * (1 - Math.exp(-dt * 3));
    const d = this.camDist;
    this.shake *= Math.exp(-dt * 6);
    const sx = (Math.random() - 0.5) * this.shake, sy = (Math.random() - 0.5) * this.shake;
    // Follow the bike sideways a little — less on wide roads, so the far
    // lanes stay on screen
    const follow = n > 6 ? 0.1 : n > 5 ? 0.22 : 0.35;
    this.camX = (this.camX ?? 0) + (this.bikeX * follow - (this.camX ?? 0)) * (1 - Math.exp(-dt * 6));
    this.camera.position.set(this.camX + sx, 2.6 + d * 0.36 + sy, z + d);
    this.camera.lookAt(this.camX, 0.4, z - 12 - d * 0.4);
    this.camera.updateProjectionMatrix();

    this.road.position.set(0, 0, z - 150);
    this.sky.position.copy(this.camera.position);
    this.stars.position.copy(this.camera.position);
    this.sunMesh.position.set(0, 28 + 44 * this.day, z - 470);
    this.sunMat.uniforms.uPulse.value = barPulse;
    this.city.position.set(0, 0, z);
    const lively = Math.max(this.arcade.pocket, 0.45 * this.arcade.above(0.42));
    this.poseCity(Math.max(0, beat), lively);
    this.updateDay(dt);
    this.stars.material.opacity = (0.5 + 0.5 * this.arcade.energy) * (1 - this.day);
    this.city.material.color.lerpColors(NIGHT.city, DAY.city, this.day).lerp(this.color, lively * 0.035);
    ru.uDisco.value = this.arcade.mood.disco;
    ru.uBeat.value = Math.max(0, Math.floor(beat));
    ru.uPocket.value = this.arcade.pocket;

    // Pillars: one pair per bar, from just behind you to far ahead
    const firstBar = Math.floor(beat / 4) * 4;
    this.pillars.forEach((pg, k) => {
      const bar = firstBar + Math.floor(k / 2) * 4;
      const u = pg.userData;
      const x = u.side * (this.roadHalf + 2.2 + (bar % 8 === 0 ? 0.6 : 0));
      const h = u.h * (1 + ((bar * 37) % 5) * 0.25);
      pg.position.set(x, 0, -bar * D);
      u.p.scale.y = h;
      u.p.position.y = h / 2;
      u.cap.position.y = h + 0.1;
    });
    const glow = 0.55 + this.pulse * 0.7;
    this.pillarMat.color.copy(this.color).multiplyScalar(glow);

    this.updateGates(dt, beat, gates);
    this.arcade.update(dt, beat, extras, effect, energy);
    this.updateParticles(dt);
    this.updateRings(dt);
    this.renderer.render(this.scene, this.camera);
  }

  updateGates(dt, beat, gates) {
    // A different chart (title ride → game): drop every gate on the road
    if (gates !== this.gatesSrc) {
      for (const v of this.gateVisuals) { v.visible = false; this.gatePool.push(v); }
      this.gateVisuals = [];
      this.gatesSrc = gates;
    }
    // Release gates well behind us, and any the song has re-planned away
    this.gateVisuals = this.gateVisuals.filter(v => {
      const g = v.userData.gate;
      if (g.beat < beat - 3 || gates[g.idx] !== g) { v.visible = false; this.gatePool.push(v); return false; }
      return true;
    });
    const shown = new Set(this.gateVisuals.map(v => v.userData.gate));
    for (let i = gates.length - 1; i >= 0; i--) {
      const g = gates[i];
      if (g.beat < beat - 3) break;
      if (g.beat > beat + AHEAD || shown.has(g)) continue;
      const v = this.gatePool.pop() || this.makeGateVisual();
      this.assignGate(v, g);
      this.gateVisuals.push(v);
    }
    for (const v of this.gateVisuals) {
      const u = v.userData;
      u.flash *= Math.exp(-dt * 3);
      u.archMat.opacity = (u.gate.free ? 0.5 : 0.85) + u.flash * 0.15;
      u.bar.position.y = 3.4 + this.pulse * 0.06;
      this.updateGuide(u, beat);
      // The listening zone glows while the chord is being called
      if (u.zone.visible) {
        const inZone = beat >= u.gate.call && beat < u.gate.beat;
        u.zone.material.opacity = inZone ? 0.07 + this.pulse * 0.08 : 0.035;
      }
    }
  }

  // Tutorial glow on the right lane: 'guided' from just before the call,
  // 'late' only in the last beat and a half.
  updateGuide(u, beat) {
    const g = u.gate;
    if (g.tut !== 'guided' && g.tut !== 'late') return;
    const i = g.lanes.indexOf(g.lane);
    const tile = u.tiles[i];
    if (g.result) { u.arrow.visible = false; return; }
    const from = g.tut === 'guided' ? g.call - 1 : g.beat - 1.5;
    const on = beat >= from;
    u.arrow.visible = on;
    if (!on) return;
    const wave = 0.5 + 0.5 * Math.sin(beat * Math.PI * 2);
    tile.material.color.set(0xffd27a);
    tile.material.opacity = 0.3 + 0.4 * wave;
    u.arrow.position.x = tile.position.x;
    u.arrow.position.y = 3.0 + wave * 0.3;
    u.labels[i].material.opacity = 1;
  }

  updateParticles(dt) {
    const n = this.pLife.length;
    for (let i = 0; i < n; i++) {
      if (this.pLife[i] <= 0) { this.pPos[i * 3 + 1] = -100; continue; }
      this.pLife[i] -= dt;
      this.pVel[i * 3 + 1] -= 14 * dt;
      for (let k = 0; k < 3; k++) this.pPos[i * 3 + k] += this.pVel[i * 3 + k] * dt;
      const f = Math.max(0, this.pLife[i]);
      this.pCol[i * 3] *= 0.985; this.pCol[i * 3 + 1] *= 0.985; this.pCol[i * 3 + 2] *= 0.985;
      if (f <= 0) this.pPos[i * 3 + 1] = -100;
    }
    this.particles.geometry.attributes.position.needsUpdate = true;
    this.particles.geometry.attributes.color.needsUpdate = true;
  }
}
