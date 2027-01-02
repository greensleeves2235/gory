import * as THREE from 'three';
import { makeCanvas, softDotTexture } from './textures.js';
import { clamp } from './utils.js';

// The reward for returning from the Beanstalk: a real starfall over Lugovaya.
// It is rendered inside the actual village scene (not in a cutaway mini-game),
// so the hero and neighbours can watch the shooting stars from their street.
export class StarfallShow {
  constructor(game, { duration = 20 } = {}) {
    this.game = game;
    this.camera = game.camera;
    this.duration = duration;
    this.t = 0;
    this.done = false;
    this._nextMeteor = 0.05;
    this._nextBig = 0.55;
    this._bigIndex = 0;
    this._materials = [];
    this._textures = [];
    this.meteors = [];
    this.dust = [];
    this._dustAcc = 0;
    this.root = new THREE.Group();
    this.root.name = 'starfall-show';
    game.scene.add(this.root);
    this.skyGroup = new THREE.Group();
    this.root.add(this.skyGroup);
    this._buildSky();
    const dot = softDotTexture();
    this.meteorMats = ['#ffe39a', '#fff9e8', '#b2e9ff', '#ffd0df'].map((color) => {
      const m = new THREE.SpriteMaterial({
        map: dot, color, transparent: true, opacity: 0.94, depthWrite: false, fog: false, blending: THREE.AdditiveBlending,
      });
      this._materials.push({ m, base: 0.94 });
      return m;
    });
    this.headMat = new THREE.SpriteMaterial({
      map: dot, color: '#fffdf2', transparent: true, opacity: 0.98, depthWrite: false, fog: false, blending: THREE.AdditiveBlending,
    });
    this._materials.push({ m: this.headMat, base: 0.98 });
    this.dustMat = new THREE.SpriteMaterial({
      map: dot, color: '#ffd98a', transparent: true, opacity: 0.82, depthWrite: false, fog: false, blending: THREE.AdditiveBlending,
    });
    this._materials.push({ m: this.dustMat, base: 0.82 });
    // a few stars are already flying at the moment we return
    for (let i = 0; i < 8; i++) this._spawnMeteor(false);
  }

  _buildSky() {
    const tex = new THREE.CanvasTexture(makeCanvas(1024, 512, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#04071a');
      g.addColorStop(0.5, '#0b163d');
      g.addColorStop(0.8, '#2b2350');
      g.addColorStop(1, '#633d4b');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      // soft violet milky band
      ctx.save();
      ctx.translate(w * 0.52, h * 0.38);
      ctx.rotate(-0.38);
      const band = ctx.createLinearGradient(0, -80, 0, 100);
      band.addColorStop(0, 'rgba(86,103,214,0)');
      band.addColorStop(0.45, 'rgba(110,118,224,.22)');
      band.addColorStop(0.55, 'rgba(180,160,244,.17)');
      band.addColorStop(1, 'rgba(94,112,200,0)');
      ctx.fillStyle = band;
      ctx.fillRect(-w, -80, w * 2, 190);
      ctx.restore();
      let seed = 9211;
      const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
      for (let i = 0; i < 1450; i++) {
        const x = rnd() * w;
        const y = rnd() * h * 0.88;
        const s = 0.6 + rnd() * rnd() * 3.2;
        ctx.globalAlpha = 0.32 + rnd() * 0.68;
        ctx.fillStyle = rnd() > 0.7 ? '#ffe8b2' : rnd() > 0.55 ? '#bcdfff' : '#ffffff';
        ctx.beginPath();
        ctx.arc(x, y, s, 0, Math.PI * 2);
        ctx.fill();
        if (s > 2.3) {
          ctx.strokeStyle = 'rgba(255,246,218,.43)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(x - s * 4, y);
          ctx.lineTo(x + s * 4, y);
          ctx.moveTo(x, y - s * 4);
          ctx.lineTo(x, y + s * 4);
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
    }));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    this._textures.push(tex);
    const mat = new THREE.MeshBasicMaterial({
      map: tex, side: THREE.BackSide, transparent: true, opacity: 0.93, depthWrite: false, fog: false, toneMapped: false,
    });
    this._materials.push({ m: mat, base: 0.93 });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(165, 32, 20), mat);
    this.sky.renderOrder = -10;
    this.sky.frustumCulled = false;
    this.skyGroup.add(this.sky);
    this._skyMat = mat;
  }

  _basis() {
    const cam = this.camera;
    cam.updateMatrixWorld();
    const f = new THREE.Vector3();
    cam.getWorldDirection(f);
    const r = new THREE.Vector3().crossVectors(f, cam.up).normalize();
    const u = new THREE.Vector3().crossVectors(r, f).normalize();
    return { f, r, u };
  }

  _spawnMeteor(big = false) {
    const { f, r, u } = this._basis();
    const depth = big ? 23 : 16 + Math.random() * 17;
    const xoff = (Math.random() - 0.5) * (big ? depth * 0.22 : depth * 0.62);
    const yoff = depth * (big ? 0.26 + Math.random() * 0.07 : 0.13 + Math.random() * 0.26);
    const pos = this.camera.position.clone()
      .addScaledVector(f, depth)
      .addScaledVector(r, xoff)
      .addScaledVector(u, yoff);
    const side = big ? 0.52 : (Math.random() < 0.5 ? -1 : 1) * (0.38 + Math.random() * 0.21);
    const dir = new THREE.Vector3()
      .addScaledVector(r, side)
      .addScaledVector(u, -(0.82 + Math.random() * 0.15))
      .addScaledVector(f, 0.035)
      .normalize();
    const speed = big ? 36 : 15 + Math.random() * 12;
    const vel = dir.clone().multiplyScalar(speed);
    const g = new THREE.Group();
    const mat = big ? this.meteorMats[0] : this.meteorMats[Math.floor(Math.random() * this.meteorMats.length)];
    const headScale = big ? 2.75 : 0.86 + Math.random() * 0.55;
    const head = new THREE.Sprite(this.headMat);
    head.scale.setScalar(headScale);
    g.add(head);
    // a soft wider halo behind the white-hot star head
    const halo = new THREE.Sprite(mat);
    halo.scale.setScalar(headScale * 2.15);
    halo.material = mat;
    g.add(halo);
    halo.position.z = -0.02;
    const count = big ? 30 : 13 + Math.floor(Math.random() * 5);
    const step = big ? 0.3 : 0.17 + Math.random() * 0.06;
    for (let i = 1; i <= count; i++) {
      const dot = new THREE.Sprite(mat);
      const k = Math.pow(1 - i / (count + 1), 1.25);
      dot.scale.setScalar(Math.max(0.06, headScale * k * 1.02));
      dot.position.copy(dir).multiplyScalar(-i * step);
      g.add(dot);
    }
    g.position.copy(pos);
    this.root.add(g);
    this.meteors.push({ g, vel, life: big ? 4.5 : 3.1 + Math.random() * 1.2, big });
    return g;
  }

  _spawnDust() {
    const { f, r, u } = this._basis();
    const depth = 5 + Math.random() * 13;
    const pos = this.camera.position.clone()
      .addScaledVector(f, depth)
      .addScaledVector(r, (Math.random() - 0.5) * depth * 0.95)
      .addScaledVector(u, depth * (0.03 + Math.random() * 0.22));
    const s = new THREE.Sprite(this.dustMat);
    const sz = 0.028 + Math.random() * 0.075;
    s.scale.setScalar(sz);
    s.position.copy(pos);
    this.root.add(s);
    this.dust.push({ s, sz, vx: (Math.random() - 0.5) * 0.42, vy: -0.1 - Math.random() * 0.42, vz: (Math.random() - 0.5) * 0.3, life: 2.6 + Math.random() * 2.6, max: 5.2, phase: Math.random() * 6.28 });
  }

  update(dt) {
    dt = Math.min(dt || 0, 0.05);
    this.t += dt;
    this.skyGroup.position.copy(this.camera.position);
    if (this._skyMat) this._skyMat.opacity = 0.93 + Math.sin(this.t * 1.1) * 0.008;
    // shooting stars
    for (let i = this.meteors.length - 1; i >= 0; i--) {
      const m = this.meteors[i];
      m.life -= dt;
      m.g.position.addScaledVector(m.vel, dt);
      if (m.life <= 0) {
        this.root.remove(m.g);
        this.meteors.splice(i, 1);
      }
    }
    for (let i = this.dust.length - 1; i >= 0; i--) {
      const d = this.dust[i];
      d.life -= dt;
      d.s.position.x += d.vx * dt;
      d.s.position.y += d.vy * dt;
      d.s.position.z += d.vz * dt;
      const k = clamp(d.life / 1.2, 0, 1);
      d.s.scale.setScalar(d.sz * (0.6 + 0.4 * k) * (0.86 + Math.sin(this.t * 5 + d.phase) * 0.16));
      if (d.life <= 0) {
        this.root.remove(d.s);
        this.dust.splice(i, 1);
      }
    }
    if (this.t < this.duration - 3.2) {
      this._dustAcc += dt;
      let dustGuard = 0;
      while (this._dustAcc > 0.035 && dustGuard++ < 3) {
        this._dustAcc -= 0.035;
        if (this.dust.length < 190) this._spawnDust();
      }
      this._nextMeteor -= dt;
      let guard = 0;
      while (this._nextMeteor <= 0 && guard++ < 6) {
        this._spawnMeteor(false);
        this._nextMeteor += 0.06 + Math.random() * 0.11;
      }
      if (this.t >= this._nextBig && this._bigIndex < 5) {
        this._spawnMeteor(true);
        this._bigIndex++;
        this._nextBig = [0.55, 2.8, 5.8, 8.8, 11.5][this._bigIndex] ?? 999;
      }
    }
    const fade = clamp((this.duration - this.t) / 2.5, 0, 1);
    for (const { m, base } of this._materials) {
      if (m === this._skyMat) continue;
      m.opacity = base * fade;
    }
    if (this.t >= this.duration) this.done = true;
  }

  dispose() {
    if (this.done && !this.root?.parent) return;
    this.root?.parent?.remove(this.root);
    if (this.sky) this.sky.geometry?.dispose?.();
    for (const { m } of this._materials) m.dispose?.();
    for (const t of this._textures) t.dispose?.();
    this._materials = [];
    this._textures = [];
    this.meteors = [];
    this.dust = [];
    this.done = true;
  }
}
