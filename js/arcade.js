// Root Rider — how the arcade bits look: sparks, clams, beams, the comet, and
// what the world does when you're in the pocket. Reads the state in
// extras.js; everything sits at its beat on the road, like the gates.

import * as THREE from '../vendor/three.module.min.js';

const GOLD = new THREE.Color(0xffd27a), RED = new THREE.Color(0xff3b5c), CYAN = new THREE.Color(0x7de8ff);
const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const glow = (color, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending });

export class Arcade {
  // world: the World it lives in; D, laneX: its units
  constructor(world, D, laneX) {
    Object.assign(this, { world, D, laneX });
    this.scene = world.scene;
    this.time = 0;
    this.pocket = 0; // eased 0–1
    this.meter = 0;
    this.live = new Map(); // item → its mesh
    this.pools = { spark: [], clam: [], beam: [] };
    this.halo = this.haloTexture();
    this.buildComet();
    this.buildCorona();
    this.buildStreaks();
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
  // An actual clam: two shells that snap on the beat, a pearl inside
  makeClam() {
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: 0xff4f6e, emissive: 0x7a1026, roughness: 0.4, metalness: 0.2, side: THREE.DoubleSide, flatShading: true });
    const shell = new THREE.SphereGeometry(0.72, 9, 5, 0, Math.PI * 2, 0, Math.PI / 2);
    const top = new THREE.Group(), bottom = new THREE.Mesh(shell, mat), lid = new THREE.Mesh(shell, mat);
    bottom.scale.set(1, -0.5, 0.85);
    lid.scale.set(1, 0.55, 0.85);
    top.position.z = -0.55;
    lid.position.z = 0.55;
    top.add(lid);
    const pearl = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffe6ec }));
    g.add(bottom, top, pearl, this.haloSprite(RED, 2.8));
    g.userData = { top };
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

  buildComet() {
    this.comet = new THREE.Group();
    this.cometHead = new THREE.Mesh(new THREE.IcosahedronGeometry(1.5), new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false }));
    this.comet.add(this.cometHead, this.haloSprite(0xbfe9ff, 15, false));
    this.cometTail = [];
    for (let i = 0; i < 12; i++) {
      const s = this.haloSprite(new THREE.Color().setHSL(0.55 + i * 0.02, 0.9, 0.7), 13 - i * 0.8, false);
      s.material.opacity = 0.7 * (1 - i / 12);
      this.cometTail.push(s);
      this.scene.add(s);
      s.visible = false;
    }
    this.comet.visible = false;
    this.scene.add(this.comet);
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

  // ── EVENTS ──
  event(type, data = {}) {
    const w = this.world;
    const at = data.item ? new THREE.Vector3(data.item.type === 'beam' ? w.bikeX : this.x(data.item), 1.1, -data.item.beat * this.D) : null;
    if (type === 'spark') w.burst(at, GOLD, 16, 4);
    else if (type === 'riff') { w.burst(at, GOLD, 40, 8); w.bassPulse('home'); }
    else if (type === 'beam') { for (let k = -2; k <= 2; k++) w.burst(new THREE.Vector3(k * w.roadHalf / 2.5, 0.7, at.z), CYAN, 12, 5); }
    else if (type === 'clam') { w.burst(at, RED, 22, 4); w.shake = Math.max(w.shake, 0.35); }
    else if (type === 'hop') { this.hopAt = this.time; this.roll = this.pocket > 0.5 && !calm ? 1 : 0; }
    else if (type === 'comet') { this.cometGone = this.time; }
    else if (type === 'pocket') { w.burst(new THREE.Vector3(w.bikeX, 1, w.bike.position.z), GOLD, 90, 12); }
  }

  x(it) { return this.laneX(it.at, it.n); }

  // Height and roll of the bike in a hop
  hop() {
    const t = (this.time - (this.hopAt ?? -9)) / 0.46;
    if (t < 0 || t > 1) return { y: 0, roll: 0 };
    return { y: 1.75 * Math.sin(Math.PI * t), roll: this.roll ? Math.PI * 2 * t * t * (3 - 2 * t) : 0 };
  }

  // Where the comet is on screen (CSS px), for taps
  cometScreen() {
    if (!this.comet.visible || !this.flying) return null;
    const r = this.world.canvas.getBoundingClientRect(), p = this.comet.position.clone().project(this.world.camera);
    return { x: r.left + (p.x + 1) / 2 * r.width, y: r.top + (1 - p.y) / 2 * r.height };
  }

  // ── FRAME ──
  // extras: the state, or null (title screen, tutorial, switched off)
  update(dt, beat, extras) {
    this.time += dt;
    const ease = (a, b, k) => a + (b - a) * (1 - Math.exp(-dt * k));
    const inPocket = !!(extras && extras.pocket);
    this.pocket = ease(this.pocket, inPocket ? 1 : 0, inPocket ? 5 : 1.6);
    this.meter = ease(this.meter, extras ? (inPocket ? 1 : extras.meter) : 0, 3);
    const w = this.world;

    const u = this.coronaMat.uniforms;
    u.uColor.value.copy(w.color);
    u.uCharge.value = this.meter;
    u.uPocket.value = this.pocket;
    u.uTime.value = calm ? 0 : this.time;
    u.uPulse.value = w.pulse;
    this.corona.position.copy(w.sunMesh.position);
    this.corona.position.z -= 1;

    this.updateItems(dt, beat, extras ? extras.active : null);
    this.updateComet(beat, extras);
    this.updateStreaks(dt);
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
        if (!m) { m = this[{ spark: 'makeSpark', clam: 'makeClam', beam: 'makeBeam' }[it.type]](); this.scene.add(m); }
        m.visible = true;
        m.userData.born = this.time;
        this.live.set(it, m);
      }
      const d = m.userData, w = this.world;
      const age = (this.time - d.born) / 0.28;
      const pop = age >= 1 ? 1 : 1 + 2.4 * Math.pow(age - 1, 3) + 1.4 * Math.pow(age - 1, 2); // overshoots a little
      const fade = it.state === 'missed' ? Math.max(0, 1 - (beat - it.beat)) : 1;
      m.position.set(it.type === 'beam' ? 0 : this.x(it), 0, -it.beat * this.D);
      if (it.type === 'spark') {
        m.position.y = 1.0 + Math.sin(this.time * 4 + it.k) * 0.12;
        m.scale.setScalar(Math.max(0.01, pop * fade * (1 + w.pulse * 0.18)));
        d.core.rotation.y = this.time * 3;
        d.ring.rotation.set(this.time * 2.1, this.time * 1.3, 0);
        d.ring2.rotation.set(-this.time * 1.4, this.time * 2.4, 0);
      } else if (it.type === 'clam') {
        m.position.y = 0.75;
        m.scale.setScalar(Math.max(0.01, pop * fade * 1.1));
        d.top.rotation.x = -0.15 - 0.75 * (1 - w.pulse); // snaps shut on the beat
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

  updateComet(beat, extras) {
    const c = extras && extras.active && extras.active.comet;
    const flying = this.flying = !!(c && !c.caught && beat <= c.to);
    const camera = this.world.camera;
    camera.updateMatrixWorld();
    if (flying) {
      const t = (beat - c.from) / (c.to - c.from);
      const wide = camera.aspect > 1;
      const x = c.dir * (-1.08 + 2.16 * t), y = (wide ? 0.43 : 0.39) - 0.05 * Math.pow(2 * t - 1, 2); // under the pop-up, over the skyline
      this.comet.position.set(x, y, 0.5).unproject(camera).sub(camera.position).normalize().multiplyScalar(150).add(camera.position);
      this.comet.visible = true;
      this.comet.scale.setScalar(1.7 + this.world.pulse * 0.4);
      this.cometHead.rotation.set(this.time * 3, this.time * 2, 0);
      if (this.trailFor !== c) { this.trailFor = c; this.path = []; }
      this.path.unshift(this.comet.position.clone().sub(camera.position));
      this.path.length = Math.min(this.path.length, 60);
    } else if (this.comet.visible) {
      this.comet.visible = false;
    }
    const popped = c && c.caught ? (this.time - this.cometGone) / 0.7 : null;
    this.cometTail.forEach((s, i) => {
      const p = this.path && this.path[Math.min(this.path.length - 1, popped === null ? 1 + i * 2 : 0)];
      s.visible = !!p && (flying || (popped !== null && popped < 1));
      if (!s.visible) return;
      s.position.copy(p).add(camera.position);
      if (popped !== null) {
        const a = i / 12 * Math.PI * 2, r = 34 * Math.sqrt(popped);
        s.position.x += Math.cos(a) * r;
        s.position.y += Math.sin(a) * r;
        s.material.opacity = 1 - popped;
      } else s.material.opacity = 0.7 * (1 - i / 12);
    });
  }

  updateStreaks(dt) {
    const on = this.pocket > 0.02 && this.streakN > 0;
    this.streaks.visible = on;
    if (!on) return;
    const w = this.world, m = new THREE.Matrix4(), z = w.bike.position.z;
    this.streaks.material.color.copy(w.color).lerp(new THREE.Color(0xffffff), 0.4);
    this.streaks.material.opacity = this.pocket * (0.35 + w.pulse * 0.35);
    this.streakAt.forEach((s, i) => {
      s.z = (s.z + dt * 70 * s.v) % 190;
      m.makeTranslation(s.side * (w.roadHalf + s.x), s.y, z - 170 + s.z);
      this.streaks.setMatrixAt(i, m);
    });
    this.streaks.instanceMatrix.needsUpdate = true;
  }
}
