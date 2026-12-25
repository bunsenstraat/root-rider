// Root Rider — how the arcade bits look: sparks, beams, gems, and
// what the world does when you're in the pocket. Reads the state in
// extras.js; everything sits at its beat on the road, like the gates.

import * as THREE from '../vendor/three.module.min.js';

const GOLD = new THREE.Color(0xffd27a), CYAN = new THREE.Color(0x7de8ff);
export const GEM_LOOK = {
  double: { name: '2× TIME', color: 0xff8a3c, css: '#ffb27a' },
  bossa: { name: 'BOSSA', color: 0x3dff9a, css: '#8dffc2' },
  walk: { name: 'WALKING', color: 0xffc85a, css: '#ffdf9a' },
  parade: { name: '2nd LINE', color: 0xc05cff, css: '#e2b0ff' },
  disco: { name: 'DISCO', color: 0xff6be0, css: '#ffb8f0' },
  samba: { name: 'SAMBA', color: 0xff5fb8, css: '#ffa3d6' },
  lofi: { name: 'LO-FI', color: 0x7c9cff, css: '#b6c6ff' },
  rootless: { name: 'ROOTLESS', color: 0xa988ff, css: '#cdb8ff' },
  colours: { name: '9 + 13', color: 0x4dffe0, css: '#a8fff0' },
  plain: { name: 'PLAIN', color: 0xfff1d0, css: '#fff1d0' },
  guide: { name: '3rd + 7th', color: 0x49c8ff, css: '#a5e4ff' },
};
const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const glow = (color, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending });

export class Arcade {
  // world: the World it lives in; D, laneX: its units
  constructor(world, D, laneX) {
    Object.assign(this, { world, D, laneX });
    this.scene = world.scene;
    this.time = 0;
    this.pocket = 0; // eased 0–1
    this.energy = 0; // eased 0–1 (energy.js)
    this.live = new Map(); // item → its mesh
    this.pools = { spark: [], beam: [], gem: [] };
    this.mood = { bossa: 0, walk: 0, parade: 0, disco: 0, samba: 0, lofi: 0 }; // eased: the style's scenery
    this.rush = 0; // eased: double time
    this.halo = this.haloTexture();
    this.buildOrbiter();
    this.buildPalms();
    this.buildLamps();
    this.buildUmbrellas();
    this.buildNeon();
    this.buildWeather();
    this.buildCorona();
    this.buildStreaks();
    this.buildLights();
    this.buildSummer();
    this.buildBall();
    this.buildGlints();
  }

  haloTexture() {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.25, 'rgba(255,255,255,0.45)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  }
  haloSprite(color, size, fog = true) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.halo, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog }));
    s.scale.setScalar(size);
    return s;
  }

  // ── MODELS ──
  makeSpark() {
    const g = new THREE.Group();
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.34), new THREE.MeshBasicMaterial({ color: 0xfff3d0 }));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.045, 6, 28), glow(GOLD));
    const ring2 = new THREE.Mesh(ring.geometry, ring.material);
    g.add(core, ring, ring2, this.haloSprite(GOLD, 2.6));
    g.userData = { core, ring, ring2 };
    return g;
  }
  makeBeam() {
    const g = new THREE.Group();
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    const sheath = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 1, 8), glow(CYAN, 0.5));
    core.rotation.z = sheath.rotation.z = Math.PI / 2;
    const post = new THREE.BoxGeometry(0.4, 1.1, 0.4), pm = new THREE.MeshBasicMaterial({ color: CYAN });
    const l = new THREE.Mesh(post, pm), r = new THREE.Mesh(post, pm);
    // Chevrons over it: up!
    const arrows = [];
    const s = new THREE.Shape([[-0.8, 0], [0, 0.6], [0.8, 0], [0.8, 0.28], [0, 0.88], [-0.8, 0.28]].map(p => new THREE.Vector2(...p)));
    for (let i = 0; i < 2; i++) { const a = new THREE.Mesh(new THREE.ShapeGeometry(s), glow(CYAN)); arrows.push(a); g.add(a); }
    g.add(core, sheath, l, r);
    g.userData = { core, sheath, l, r, arrows };
    return g;
  }

  // A tall crystal with its name over it
  makeGem() {
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.15, metalness: 0.1, flatShading: true });
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.62), mat);
    crystal.scale.y = 1.55;
    const core = new THREE.Mesh(crystal.geometry, new THREE.MeshBasicMaterial({ color: 0xffffff }));
    core.scale.set(0.35, 0.6, 0.35);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.9, 9, 16, 1, true), glow(0xffffff, 0.12));
    shaft.position.y = 3.4;
    const halo = this.haloSprite(0xffffff, 4);
    const label = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false, depthTest: false, fog: false }));
    label.scale.set(4.2, 2.1, 1);
    label.position.y = 2.1;
    label.renderOrder = 5;
    g.add(crystal, core, shaft, halo, label);
    g.userData = { crystal, mat, shaft, halo, label };
    return g;
  }
  dressGem(m, kind) {
    const d = m.userData, look = GEM_LOOK[kind];
    d.mat.color.set(look.color);
    d.mat.emissive.set(look.color).multiplyScalar(0.45);
    d.shaft.material.color.set(look.color);
    d.halo.material.color.set(look.color);
    d.label.material.map = this.world.texture(look.name, { color: look.css, size: 54 });
    d.label.material.needsUpdate = true;
  }

  // While a gem works, a small one circles the bike
  buildOrbiter() {
    this.orbiter = new THREE.Group();
    this.orbMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.orbHalo = this.haloSprite(0xffffff, 1.6);
    const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.2), this.orbMat);
    c.scale.y = 1.5;
    this.orbiter.add(c, this.orbHalo);
    this.orbiter.visible = false;
    this.scene.add(this.orbiter);
  }

  // Bossa: the light posts along the road grow fronds
  buildPalms() {
    const pos = [], n = 8;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), len = 2.3 + (k % 2) * 0.5;
      const pt = (t, side) => { const r = len * t, w = 0.34 * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.1)) * side; return [c * r - s * w, 0.9 * t - 2.1 * t * t, s * r + c * w]; };
      for (let q = 0; q < 4; q++) {
        const A = pt(q / 4, -1), B = pt(q / 4, 1), C = pt((q + 1) / 4, -1), E = pt((q + 1) / 4, 1);
        pos.push(...A, ...B, ...C, ...B, ...E, ...C);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    this.frondMat = new THREE.MeshBasicMaterial({ color: 0x37e08a, side: THREE.DoubleSide });
    for (const p of this.world.pillars) {
      const f = new THREE.Mesh(geo, this.frondMat);
      f.rotation.y = Math.random() * 6;
      f.visible = false;
      p.add(f);
      p.userData.fronds = f;
    }
  }

  // Second line: parade umbrellas in purple, green and gold on the posts
  buildUmbrellas() {
    const top = new THREE.ConeGeometry(2, 0.95, 12, 1, true).toNonIndexed(), n = top.attributes.position.count, col = new Float32Array(n * 3);
    const colours = [0x9a3dff, 0xffc83d, 0x25c46a].map(c => new THREE.Color(c));
    for (let i = 0; i < n; i++) colours[Math.floor(i * 12 / n) % 3].toArray(col, i * 3); // panel by panel
    top.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.umbrellaMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
    for (const p of this.world.pillars) {
      const u = new THREE.Mesh(top, this.umbrellaMat);
      u.visible = false;
      p.add(u);
      p.userData.umbrella = u;
    }
  }

  // Walking: the posts are street lamps, lit left, right, left, right
  buildLamps() {
    const cone = new THREE.ConeGeometry(1.9, 1, 20, 1, true);
    cone.translate(0, -0.5, 0); // hangs from its tip
    this.lampMats = [glow(0xffc870, 0), glow(0xffc870, 0)];
    const shade = new THREE.ConeGeometry(0.75, 0.5, 12), shadeMat = new THREE.MeshBasicMaterial({ color: 0xffe2a8 });
    for (const p of this.world.pillars) {
      const g = new THREE.Group(), light = new THREE.Mesh(cone, this.lampMats[p.userData.side > 0 ? 1 : 0]);
      g.add(light, new THREE.Mesh(shade, shadeMat));
      g.visible = false;
      p.add(g);
      Object.assign(p.userData, { lamp: g, light });
    }
  }

  // Lo-fi: neon rings on the posts, in the rain
  buildNeon() {
    const ring = new THREE.TorusGeometry(0.85, 0.12, 8, 32);
    this.neonMats = [glow(0xff5fae, 0), glow(0x62d6ff, 0)];
    for (const [i, p] of this.world.pillars.entries()) {
      const m = new THREE.Mesh(ring, this.neonMats[(i >> 1) % 2]);
      m.visible = false;
      p.add(m);
      p.userData.neon = m;
    }
  }

  // Rain (lo-fi) and confetti (samba). They hang in the world, so you ride
  // through them; confetti stays off the road, where the lanes are read
  buildWeather() {
    const make = (n, geo, mat) => {
      const m = new THREE.InstancedMesh(geo, mat, Math.max(1, n));
      m.frustumCulled = false;
      m.visible = false;
      this.scene.add(m);
      return m;
    };
    const n = calm ? 0 : 150, R = Math.random;
    this.rain = make(n, new THREE.BoxGeometry(0.045, 1.6, 0.045), glow(0x9fbcff, 0));
    this.drops = Array.from({ length: n }, () => ({ x: (R() - 0.5) * 60, y: R() * 24, z: R() * 80, v: 22 + R() * 10 }));
    this.confetti = make(n, new THREE.PlaneGeometry(0.34, 0.2), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true }));
    this.bits = Array.from({ length: n }, () => ({ side: R() < 0.5 ? -1 : 1, x: 0.8 + R() * 16, y: R() * 14, z: R() * 80, v: 1.6 + R() * 1.8, spin: 2 + R() * 5 }));
    const colours = [0xff5fb8, 0xffd23c, 0x3dff9a, 0x49c8ff, 0xff8a3c].map(c => new THREE.Color(c));
    for (let i = 0; i < n; i++) this.confetti.setColorAt(i, colours[i % colours.length]);
  }

  // Summer: hills behind the fields, trees along the way that come up with
  // the sun, a few clouds
  buildSummer() {
    const R = Math.random, ball = new THREE.SphereGeometry(1, 24, 12);
    this.hills = [[-250, 150, 34], [-95, 120, 20], [40, 170, 24], [190, 130, 30], [320, 150, 38], [-400, 170, 42]].map(([x, w, h], i) => {
      const m = new THREE.Mesh(ball, new THREE.MeshBasicMaterial({ color: [0x7fbf6a, 0x93cc74, 0x86c56e][i % 3], fog: false }));
      m.scale.set(w, h, 40);
      this.scene.add(m);
      return { m, x, h, z: -350 - (i % 3) * 14 };
    });
    const n = 34, leaf = new THREE.IcosahedronGeometry(1, 1), stem = new THREE.CylinderGeometry(0.16, 0.24, 1, 6);
    this.crowns = new THREE.InstancedMesh(leaf, new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }), n);
    this.stems = new THREE.InstancedMesh(stem, new THREE.MeshLambertMaterial({ color: 0x8a5a3a }), n);
    this.crowns.frustumCulled = this.stems.frustumCulled = false;
    this.scene.add(this.crowns, this.stems);
    this.trees = Array.from({ length: n }, (_, i) => ({ side: i % 2 ? 1 : -1, x: 6 + R() * R() * 60, z: (i + R()) * 200 / n, r: 1.5 + R() * 1.6, h: 1.6 + R() * 2 }));
    const greens = [0x3f9a3a, 0x58b04a, 0x2f8547, 0x7cc04f].map(c => new THREE.Color(c));
    this.trees.forEach((t, i) => this.crowns.setColorAt(i, greens[i % greens.length]));
    this.clouds = [[-190, 150, 60], [-60, 205, 46], [150, 175, 66], [280, 130, 54], [-330, 200, 62]].map(([x, y, size]) => {
      const g = new THREE.Group();
      for (const [dx, dy, s] of [[-0.7, 0, 0.9], [0, 0.18, 1.25], [0.75, -0.02, 0.95]]) {
        const p = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.halo, color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, fog: false }));
        p.position.set(dx * size, dy * size, 0);
        p.scale.set(s * size * 1.7, s * size, 1);
        p.renderOrder = -8.5;
        g.add(p);
      }
      this.scene.add(g);
      return { g, x, y };
    });
  }
  updateSummer() {
    const w = this.world, d = w.day, on = d > 0.01, z0 = w.bike.position.z;
    this.crowns.visible = this.stems.visible = on;
    for (const { m, x, h, z } of this.hills) { m.visible = on; m.position.set(x, -h * 1.3 * (1 - d) - 2, z0 + z); }
    this.clouds.forEach(({ g, x, y }, i) => {
      g.visible = on;
      g.position.set(x + (calm ? 0 : Math.sin(this.time * 0.02 + i) * 40), y, z0 - 440);
      for (const p of g.children) p.material.opacity = d * 0.75;
    });
    if (!on) return;
    const m = this.treeMat || (this.treeMat = new THREE.Matrix4()), sway = calm ? 0 : 0.03 * w.pulse;
    this.trees.forEach((t, i) => {
      const z = z0 + 12 - 200 + (((t.z - z0) % 200) + 200) % 200, x = t.side * (w.roadHalf + t.x), r = t.r * d;
      this.stems.setMatrixAt(i, m.makeScale(d, t.h * d, d).setPosition(x, t.h * d / 2, z));
      this.crowns.setMatrixAt(i, m.makeScale(r * (1 + sway), r * (1.1 - sway), r * (1 + sway)).setPosition(x, t.h * d + r * 0.8, z));
    });
    this.crowns.instanceMatrix.needsUpdate = this.stems.instanceMatrix.needsUpdate = true;
  }

  // Disco: a mirror ball over the road, throwing spots of light around
  buildBall() {
    const geo = new THREE.SphereGeometry(3.1, 22, 14).toNonIndexed(), n = geo.attributes.position.count, col = new Float32Array(n * 3), c = new THREE.Color();
    for (let i = 0; i < n; i += 6) { // facet by facet
      const v = 0.25 + Math.random() * 0.75;
      c.setHSL(0.72 + Math.random() * 0.2, 0.35, v * 0.8);
      for (let k = 0; k < 6 && i + k < n; k++) c.toArray(col, (i + k) * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.ball = new THREE.Group();
    this.ballMesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }));
    const string = new THREE.Mesh(new THREE.BoxGeometry(0.08, 60, 0.08), new THREE.MeshBasicMaterial({ color: 0x9a8fc8, fog: false }));
    string.position.y = 33;
    this.ball.add(this.ballMesh, string);
    this.flares = Array.from({ length: 5 }, () => { const s = this.haloSprite(0xffffff, 1.6, false); this.ball.add(s); return s; });
    this.scene.add(this.ball);
    const spot = new THREE.CircleGeometry(1, 16);
    spot.rotateX(-Math.PI / 2);
    this.spots = new THREE.InstancedMesh(spot, glow(0xffffff, 0), 46);
    this.spots.frustumCulled = false;
    const colours = [0xff5fd0, 0x5fd0ff, 0xffd75f, 0x8f7bff, 0xffffff].map(x => new THREE.Color(x));
    for (let i = 0; i < 46; i++) this.spots.setColorAt(i, colours[i % 5]);
    this.scene.add(this.spots);
  }
  updateBall() {
    const on = this.mood.disco, w = this.world, z = w.bike.position.z, turn = calm ? 0 : this.time * 0.5;
    this.ball.visible = this.spots.visible = on > 0.02;
    if (!this.ball.visible) return;
    const tall = w.camera.aspect < 1;
    this.ball.position.set(w.camX + (tall ? 5.5 : 15), (tall ? 19.5 : 12) + 14 * (1 - on), z - 22);
    this.ballMesh.rotation.y = turn * 1.6;
    this.flares.forEach((s, i) => {
      const a = turn * 3 + i * 2.4, y = Math.sin(i * 1.9) * 2;
      s.position.set(Math.cos(a) * 2.4, y, 2.4);
      s.material.opacity = on * Math.max(0, Math.sin(a)) * (0.5 + 0.5 * w.pulse);
    });
    const m = this.spotMat || (this.spotMat = new THREE.Matrix4());
    for (let i = 0; i < 46; i++) { // in rings around you, turning with the ball
      const ring = i % 4, a = turn * (ring % 2 ? 0.8 : 0.6) + i * 2.39996, r = 8 + ring * 11, s = 0.5 + ring * 0.35;
      this.spots.setMatrixAt(i, m.makeScale(s, 1, s * 1.5).setPosition(Math.cos(a) * r, 0.05, z - 16 + Math.sin(a) * r));
    }
    this.spots.instanceMatrix.needsUpdate = true;
    this.spots.material.opacity = on * (0.22 + 0.3 * w.pulse);
  }

  // A sparkle of harmony: a star lights up over the road, higher for a higher note
  buildGlints() {
    this.glints = Array.from({ length: 8 }, () => {
      const g = new THREE.Group(), halo = this.haloSprite(GOLD, 3.4, false), ray = glow(0xfff3d0);
      ray.fog = false;
      const a = new THREE.Mesh(new THREE.OctahedronGeometry(1), ray), b = new THREE.Mesh(a.geometry, ray);
      a.scale.set(0.09, 1.3, 0.09);
      b.scale.set(1.3, 0.09, 0.09);
      g.add(halo, a, b);
      g.visible = false;
      this.scene.add(g);
      return { g, halo, ray, at: -9, x: 0, y: 0 };
    });
    this.nextGlint = 0;
  }
  glint(midi) {
    const s = this.glints[this.nextGlint++ % this.glints.length], side = this.nextGlint % 2 ? 1 : -1;
    Object.assign(s, { at: this.time, x: side * (this.world.roadHalf + 1.5 + Math.random() * 2.5), y: 2.5 + (midi - 74) * 0.32 });
  }
  updateGlints() {
    const w = this.world;
    for (const s of this.glints) {
      const t = (this.time - s.at) / 1.1;
      s.g.visible = t < 1;
      if (t >= 1) continue;
      s.g.position.set(s.x, s.y + t * 0.8, w.bike.position.z - 20);
      s.g.scale.setScalar(Math.min(1, t * 12) * (1 - t * 0.5));
      s.ray.opacity = s.halo.material.opacity = (1 - t) * (1 - t);
      if (!calm) s.g.rotation.z = t * 0.6;
    }
  }

  // Rays behind the sun: how charged it is, and the pocket
  buildCorona() {
    this.coronaMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending,
      uniforms: { uColor: { value: new THREE.Color() }, uCharge: { value: 0 }, uPocket: { value: 0 }, uTime: { value: 0 }, uPulse: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform vec3 uColor; uniform float uCharge, uPocket, uTime, uPulse; varying vec2 vUv;
        void main(){ vec2 p = (vUv * 2.0 - 1.0) * 3.4; float r = length(p); if (r > 3.4 || r < 0.9) discard;
          float a = atan(p.y, p.x);
          float halo = exp(-(r - 1.0) * (4.2 - uCharge * 2.2)) * (0.08 + uCharge * 0.75);
          float rays = pow(0.5 + 0.5 * sin(a * 16.0 + uTime * 0.7), 6.0) * 0.6 + pow(0.5 + 0.5 * sin(a * 10.0 - uTime * 0.45), 8.0);
          float reach = smoothstep(3.4, 1.0, r);
          float v = halo + uPocket * rays * reach * reach * (0.45 + uPulse * 0.4);
          vec3 c = mix(uColor, vec3(1.0, 0.85, 0.55), 0.35 + 0.3 * uCharge);
          gl_FragColor = vec4(c * v, v); }`,
    });
    this.corona = new THREE.Mesh(new THREE.PlaneGeometry(70 * 6.8, 70 * 6.8), this.coronaMat);
    this.corona.renderOrder = -9.5;
    this.scene.add(this.corona);
  }

  // Light streaks rushing past the road in the pocket
  buildStreaks() {
    const n = this.streakN = calm ? 0 : 90;
    this.streaks = new THREE.InstancedMesh(new THREE.BoxGeometry(0.07, 0.07, 9), glow(0xffffff, 0), Math.max(1, n));
    this.streaks.frustumCulled = false;
    this.streakAt = Array.from({ length: n }, () => ({
      side: Math.random() < 0.5 ? -1 : 1, x: 3 + Math.random() * 26, y: 0.6 + Math.random() * Math.random() * 20, z: Math.random() * 190, v: 0.6 + Math.random() * 1.5,
    }));
    this.streaks.visible = false;
    this.scene.add(this.streaks);
  }

  // Searchlights over the city once the place gets going, swaying in time
  buildLights() {
    const beam = new THREE.CylinderGeometry(5, 0.8, 300, 8, 1, true);
    beam.translate(0, 150, 0);
    this.lights = Array.from({ length: 8 }, (_, i) => {
      const mat = glow(0xffffff, 0);
      mat.fog = false;
      mat.side = THREE.DoubleSide;
      const m = new THREE.Mesh(beam, mat);
      m.renderOrder = -9;
      m.visible = false;
      this.scene.add(m);
      return { m, x: (i - 3.5) * 62, side: i < 4 ? -1 : 1 };
    });
  }
  updateLights(beat) {
    const w = this.world, on = this.above(0.55) * (1 - w.day), z = w.sunMesh.position.z + 20;
    this.lights.forEach(({ m, x, side }, i) => {
      m.visible = on > 0.01;
      if (!m.visible) return;
      const mine = Math.floor(beat) % 2 === i % 2; // they take turns
      m.position.set(x, 0, z);
      m.rotation.z = calm ? -side * 0.25 : Math.sin(beat * Math.PI / 8 + i * 0.8) * 0.5 - side * 0.1;
      m.material.color.copy(w.color).lerp(GOLD, i % 2 ? 0.6 : 0.1);
      m.material.opacity = on * (0.07 + (mine && !calm ? 0.2 * w.pulse : 0.03));
    });
  }

  // How far the energy is above x, 0–1
  above(x) { return Math.max(0, Math.min(1, (this.energy - x) / (1 - x))); }

  // ── EVENTS ──
  event(type, data = {}) {
    const w = this.world;
    const at = data.item ? new THREE.Vector3(data.item.type === 'beam' ? w.bikeX : this.x(data.item), 1.1, -data.item.beat * this.D) : null;
    if (type === 'spark') w.burst(at, GOLD, 16, 4);
    else if (type === 'glint') this.glint(data.midi);
    else if (type === 'riff') { w.burst(at, GOLD, 40, 8); w.bassPulse('home'); }
    else if (type === 'beam') { for (let k = -2; k <= 2; k++) w.burst(new THREE.Vector3(k * w.roadHalf / 2.5, 0.7, at.z), CYAN, 12, 5); }
    else if (type === 'hop') { this.hopAt = this.time; this.roll = this.pocket > 0.5 && !calm ? 1 : 0; }
    else if (type === 'gem') { const c = new THREE.Color(GEM_LOOK[data.gem].color); w.burst(at, c, 70, 9); w.burst(at, new THREE.Color(0xffffff), 20, 5); }
    else if (type === 'tier') { for (let k = -1; k <= 1; k += 2) w.burst(new THREE.Vector3(k * w.roadHalf, 0.8, w.bike.position.z - 8), w.color, 14 + 10 * data.tier, 5 + data.tier); }
    else if (type === 'pocket') { w.burst(new THREE.Vector3(w.bikeX, 1, w.bike.position.z), GOLD, 90, 12); }
  }

  x(it) { return this.laneX(it.at, it.n); }

  // Height and roll of the bike in a hop
  hop() {
    const t = (this.time - (this.hopAt ?? -9)) / 0.46;
    if (t < 0 || t > 1) return { y: 0, roll: 0 };
    return { y: 1.75 * Math.sin(Math.PI * t), roll: this.roll ? Math.PI * 2 * t * t * (3 - 2 * t) : 0 };
  }

  // ── FRAME ──
  // extras: the state, or null (title screen, tutorial, switched off)
  ease(a, b, dt, k) { return a + (b - a) * (1 - Math.exp(-dt * k)); }
  // effect: the gem the band is playing under, if any
  update(dt, beat, extras, effect = null, energy = null) {
    this.time += dt;
    const ease = (a, b, k) => this.ease(a, b, dt, k);
    const inPocket = !!(extras && extras.pocket);
    this.pocket = ease(this.pocket, inPocket ? 1 : 0, inPocket ? 5 : 1.6);
    this.energy = ease(this.energy, energy ? energy.level : 0, 2);
    const w = this.world;

    const u = this.coronaMat.uniforms;
    u.uColor.value.copy(w.color);
    u.uCharge.value = this.energy;
    u.uPocket.value = this.pocket;
    u.uTime.value = calm ? 0 : this.time;
    u.uPulse.value = w.pulse;
    this.corona.position.copy(w.sunMesh.position);
    this.corona.position.z -= 1;

    this.updateItems(dt, beat, extras ? extras.active : null);
    this.updateEffect(dt, beat, effect);
    this.updateStreaks(dt);
    this.updateLights(Math.max(0, beat));
    this.updateSummer();
    this.updateBall();
    this.updateGlints();
  }

  updateItems(dt, beat, active) {
    const items = active ? active.items : [];
    for (const [it, m] of this.live) {
      if (items.includes(it) && it.state !== 'caught' && it.beat > beat - 1.2) continue;
      m.visible = false;
      this.pools[it.type].push(m);
      this.live.delete(it);
    }
    for (const it of items) {
      if (it.state === 'caught' || it.beat < beat - 1) continue;
      let m = this.live.get(it);
      if (!m) {
        m = this.pools[it.type].pop();
        if (!m) { m = this[{ spark: 'makeSpark', beam: 'makeBeam', gem: 'makeGem' }[it.type]](); this.scene.add(m); }
        m.visible = true;
        if (it.type === 'gem') this.dressGem(m, it.gem);
        m.userData.born = this.time;
        this.live.set(it, m);
      }
      const d = m.userData, w = this.world;
      const age = (this.time - d.born) / 0.28;
      const pop = age >= 1 ? 1 : 1 + 2.4 * Math.pow(age - 1, 3) + 1.4 * Math.pow(age - 1, 2); // overshoots a little
      if (it.state === 'gone' && d.goneAt === undefined) d.goneAt = this.time;
      if (it.state === 'coming') d.goneAt = undefined;
      const fade = it.state === 'missed' ? Math.max(0, 1 - (beat - it.beat)) : it.state === 'gone' ? Math.max(0, 1 - (this.time - d.goneAt) * 4) : 1;
      m.position.set(it.type === 'beam' ? 0 : this.x(it), 0, -it.beat * this.D);
      if (it.type === 'spark') {
        m.position.y = 1.0 + Math.sin(this.time * 4 + it.k) * 0.12;
        m.scale.setScalar(Math.max(0.01, pop * fade * (1 + w.pulse * 0.18)));
        d.core.rotation.y = this.time * 3;
        d.ring.rotation.set(this.time * 2.1, this.time * 1.3, 0);
        d.ring2.rotation.set(-this.time * 1.4, this.time * 2.4, 0);
      } else if (it.type === 'gem') {
        m.position.y = 1.25 + Math.sin(this.time * 2.5) * 0.15;
        m.scale.setScalar(Math.max(0.01, pop * fade));
        d.crystal.rotation.y = this.time * 1.8;
        d.shaft.material.opacity = 0.08 + w.pulse * 0.12;
        d.label.material.opacity = fade;
      } else {
        const half = w.roadHalf * Math.max(0.01, Math.min(1, age));
        d.core.scale.y = d.sheath.scale.y = half * 2;
        d.core.position.y = d.sheath.position.y = 0.7;
        d.sheath.material.opacity = (0.35 + w.pulse * 0.4 + Math.random() * 0.08) * fade;
        d.core.visible = fade > 0.6;
        d.l.position.set(-half - 0.2, 0.55, 0);
        d.r.position.set(half + 0.2, 0.55, 0);
        d.arrows.forEach((a, i) => {
          const t = (this.time * 1.6 + i * 0.5) % 1;
          a.position.set(w.bikeX, 1.3 + t * 1.3, 0);
          a.material.opacity = Math.sin(Math.PI * t) * fade;
        });
      }
    }
  }

  updateEffect(dt, beat, effect) {
    const w = this.world, look = GEM_LOOK[effect];
    this.orbiter.visible = !!look;
    if (look) {
      const a = this.time * (effect === 'double' ? 9 : 3.5);
      this.orbMat.color.set(look.color);
      this.orbHalo.material.color.set(look.color);
      this.orbiter.position.set(w.bikeX + Math.cos(a) * 1.7, w.bike.position.y + 0.5 + Math.sin(a * 0.5) * 0.25, w.bike.position.z + Math.sin(a) * 1.3);
      this.orbiter.rotation.y = this.time * 4;
    }
    const mood = this.mood;
    for (const k in mood) mood[k] = this.ease(mood[k], effect === k ? 1 : 0, dt, 2.5);
    this.rush = this.ease(this.rush, effect === 'double' ? 1 : 0, dt, 4);
    const step = Math.floor(beat) % 2;
    this.lampMats.forEach((m, i) => { m.opacity = mood.walk * (i === step ? 0.12 + 0.26 * w.pulse : 0.05); });
    this.neonMats.forEach((m, i) => { m.opacity = mood.lofi * (0.8 + 0.2 * Math.sin(this.time * 0.9 + i * 2)); });
    for (const p of w.pillars) {
      const { fronds, lamp, light, neon, umbrella, cap } = p.userData, top = cap.position.y;
      fronds.visible = mood.bossa > 0.02;
      lamp.visible = mood.walk > 0.02;
      neon.visible = mood.lofi > 0.02;
      umbrella.visible = mood.parade > 0.02;
      if (fronds.visible) {
        fronds.position.y = top;
        fronds.scale.setScalar(mood.bossa * (1 + w.pulse * 0.06));
        fronds.rotation.z = Math.sin(this.time * 1.3 + p.position.z) * 0.06; // a breeze
      }
      if (lamp.visible) {
        lamp.position.y = top;
        lamp.scale.set(mood.walk, 1, mood.walk);
        light.scale.y = top;
      }
      if (umbrella.visible) { // up and down with the beat, left and right in turn
        umbrella.position.y = top + 0.45 + (calm ? 0 : 0.5 * w.pulse);
        umbrella.scale.setScalar(mood.parade);
        umbrella.rotation.set(0, calm ? 0 : this.time * 1.6, calm ? 0 : 0.2 * Math.sin(beat * Math.PI / 2) * p.userData.side);
      }
      if (neon.visible) neon.position.y = top + 0.75;
    }
    this.frondMat.color.setHex(0x37e08a).multiplyScalar(0.55 + w.pulse * 0.35);
    this.umbrellaMat.color.setScalar(0.6 + w.pulse * 0.4);
    this.updateWeather(dt);
  }

  updateWeather(dt) {
    const { samba, lofi } = this.mood, w = this.world, z0 = w.bike.position.z, m = this.mat4 || (this.mat4 = new THREE.Matrix4());
    const near = s => z0 + 8 - 80 + (((s.z - z0) % 80) + 80) % 80; // fixed in the world, wrapped around you
    this.rain.visible = lofi > 0.02 && this.drops.length > 0;
    if (this.rain.visible) {
      this.rain.material.opacity = lofi * 0.6;
      this.drops.forEach((s, i) => {
        s.y = s.y < 0 ? 24 : s.y - s.v * dt;
        this.rain.setMatrixAt(i, m.makeTranslation(s.x, s.y, near(s)));
      });
      this.rain.instanceMatrix.needsUpdate = true;
    }
    this.confetti.visible = samba > 0.02 && this.bits.length > 0;
    if (this.confetti.visible) {
      const e = this.euler || (this.euler = new THREE.Euler());
      this.confetti.material.opacity = samba;
      this.bits.forEach((s, i) => {
        s.y = s.y < 0 ? 14 : s.y - s.v * dt;
        const a = this.time * s.spin + i;
        m.makeRotationFromEuler(e.set(a, a * 0.7, i));
        m.setPosition(s.side * (w.roadHalf + s.x) + Math.sin(a * 0.5) * 0.4, s.y, near(s));
        this.confetti.setMatrixAt(i, m);
      });
      this.confetti.instanceMatrix.needsUpdate = true;
    }
  }

  updateStreaks(dt) {
    const amount = Math.max(this.pocket, this.rush, 0.5 * this.above(0.6));
    const on = amount > 0.02 && this.streakN > 0;
    this.streaks.visible = on;
    if (!on) return;
    const w = this.world, m = new THREE.Matrix4(), z = w.bike.position.z;
    this.streaks.material.color.copy(w.color).lerp(new THREE.Color(0xffffff), 0.4);
    this.streaks.material.opacity = amount * (0.35 + w.pulse * 0.35);
    this.streakAt.forEach((s, i) => {
      s.z = (s.z + dt * 70 * (1 + this.rush) * s.v) % 190;
      m.makeTranslation(s.side * (w.roadHalf + s.x), s.y, z - 170 + s.z);
      this.streaks.setMatrixAt(i, m);
    });
    this.streaks.instanceMatrix.needsUpdate = true;
  }
}
