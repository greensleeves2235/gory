import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { G, mulberry32, range } from './utils.js';
import { softDotTexture } from './textures.js';

// 3D-диорама для «Контры в лесу». Игровая логика и координаты остались старыми
// (пиксели 480×270), а здесь они переводятся в тёплый низкополигональный мир Луговой:
// 1 старый пиксель = 5 см, весь лес — 150 метров сказочной тропы.
const S = 0.05;
const GROUND = 236;
const WORLD_W = 3000;
const WX = (x) => x * S;
const WY = (y) => (GROUND - y) * S;
const LEAF = ['#3f6d45', '#507f49', '#638c4c', '#7d9c50', '#c4964d'];

export const contra3dMethods = {
  _mat(color, opts = {}) {
    const key = `${color}|${opts.flat ? 'f' : ''}|${opts.rough ?? 0.9}|${opts.emissive ?? ''}|${opts.ei ?? 0}|${opts.opacity ?? 1}`;
    let m = this._matCache.get(key);
    if (!m) {
      m = new THREE.MeshStandardMaterial({
        color,
        roughness: opts.rough ?? 0.9,
        metalness: opts.metal ?? 0,
        flatShading: Boolean(opts.flat),
        emissive: opts.emissive ?? '#000000',
        emissiveIntensity: opts.ei ?? 0,
        transparent: (opts.opacity ?? 1) < 1,
        opacity: opts.opacity ?? 1,
      });
      this._matCache.set(key, m);
      this._ownMats.add(m);
    }
    return m;
  },

  _basic(color, opts = {}) {
    const key = `b|${color}|${opts.opacity ?? 1}|${opts.add ? 1 : 0}`;
    let m = this._matCache.get(key);
    if (!m) {
      m = new THREE.MeshBasicMaterial({
        color,
        transparent: (opts.opacity ?? 1) < 1,
        opacity: opts.opacity ?? 1,
        depthWrite: opts.depthWrite ?? (opts.opacity ?? 1) >= 1,
        blending: opts.add ? THREE.AdditiveBlending : THREE.NormalBlending,
        toneMapped: opts.toneMapped ?? true,
      });
      this._matCache.set(key, m);
      this._ownMats.add(m);
    }
    return m;
  },

  _rb(w, h, d, r = 0.06) {
    const key = `rb|${w}|${h}|${d}|${r}`;
    if (!this._geoCache) this._geoCache = new Map();
    if (!this._geoCache.has(key)) {
      const geo = new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w * 0.24, h * 0.24, d * 0.24));
      this._geoCache.set(key, geo);
      this._ownGeos.add(geo);
    }
    return this._geoCache.get(key);
  },

  _add(parent, geo, mat, x = 0, y = 0, z = 0, opts = {}) {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    if (opts.rx) mesh.rotation.x = opts.rx;
    if (opts.ry) mesh.rotation.y = opts.ry;
    if (opts.rz) mesh.rotation.z = opts.rz;
    if (opts.s) {
      if (Array.isArray(opts.s)) mesh.scale.set(opts.s[0], opts.s[1], opts.s[2]);
      else mesh.scale.setScalar(opts.s);
    }
    mesh.castShadow = opts.cast !== false;
    mesh.receiveShadow = Boolean(opts.receive);
    parent.add(mesh);
    return mesh;
  },

  // -------------------------------------------------------------------------
  // Stage construction
  // -------------------------------------------------------------------------
  buildStage() {
    const g = this.game;
    const lights = [g.world.sun, g.world.hemi, g.world.fill].filter(Boolean);
    this._savedStage = {
      worldVisible: g.world.group.visible,
      chars: g.characters.map((c) => c.root.visible),
      background: g.scene.background,
      fog: g.scene.fog,
      lights: lights.map((l) => ({ l, visible: l.visible })),
    };
    g.world.group.visible = false;
    g.characters.forEach((c) => { c.root.visible = false; });
    g.scene.background = new THREE.Color('#b5d0d6');
    g.scene.fog = null;
    for (const l of lights) l.visible = false;
    this._matCache = new Map();
    this._geoCache = new Map();
    this._ownMats = new Set();
    this._ownGeos = new Set();
    this._ownTex = new Set();
    this.stageRoot = new THREE.Group();
    this.stageRoot.name = 'contra-diorama';
    g.scene.add(this.stageRoot);

    const hemi = new THREE.HemisphereLight('#eef5ee', '#75824f', 1.55);
    this.stageRoot.add(hemi);
    this.stageHemi = hemi;
    const sun = new THREE.DirectionalLight('#ffe2b2', 2.15);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -11;
    sun.shadow.camera.right = 11;
    sun.shadow.camera.top = 11;
    sun.shadow.camera.bottom = -7;
    sun.shadow.camera.near = 0.5;
    sun.shadow.camera.far = 42;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.035;
    sun.position.set(-7, 15, 11);
    this.stageRoot.add(sun);
    this.stageRoot.add(sun.target);
    this.stageSun = sun;
    const rim = new THREE.DirectionalLight('#ffbf88', 0.55);
    rim.position.set(10, 7, -6);
    this.stageRoot.add(rim);
    this.stageRim = rim;

    this._buildBackdrop();
    this._buildGround();
    this._buildTrees();
    this._buildLogs();
    this._buildPickupViews();
    this._buildEnemyViews();
    this._buildHeroViews();
    this._buildBossView();
    this._pool = { bullets: [], ebullets: [], particles: [] };
    this._syncStage();
  },

  _buildBackdrop() {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 512;
    const x = c.getContext('2d');
    const sky = x.createLinearGradient(0, 0, 0, 512);
    sky.addColorStop(0, '#7ba9c7');
    sky.addColorStop(0.4, '#b6d2da');
    sky.addColorStop(0.68, '#f2ddb8');
    sky.addColorStop(1, '#d7bd8c');
    x.fillStyle = sky;
    x.fillRect(0, 0, 1024, 512);
    const glow = x.createRadialGradient(710, 305, 12, 710, 305, 230);
    glow.addColorStop(0, 'rgba(255, 240, 198, 0.96)');
    glow.addColorStop(0.28, 'rgba(255, 224, 169, 0.55)');
    glow.addColorStop(1, 'rgba(255, 224, 169, 0)');
    x.fillStyle = glow;
    x.fillRect(0, 0, 1024, 512);
    x.fillStyle = '#fff3d2';
    x.beginPath();
    x.arc(710, 300, 33, 0, Math.PI * 2);
    x.fill();
    const hill = (yy, color, amp, ph) => {
      x.fillStyle = color;
      x.beginPath();
      x.moveTo(0, 512);
      for (let px = 0; px <= 1024; px += 16) {
        const y = yy + Math.sin(px * 0.006 + ph) * amp + Math.sin(px * 0.013 + ph * 2) * amp * 0.4;
        x.lineTo(px, y);
      }
      x.lineTo(1024, 512);
      x.closePath();
      x.fill();
    };
    hill(355, '#aabb95', 16, 0.8);
    hill(390, '#89a38c', 13, 2.3);
    hill(423, '#6d8f80', 10, 4.1);
    const rng = mulberry32(555);
    for (let i = 0; i < 46; i++) {
      const px = rng() * 1024;
      const hh = 22 + rng() * 38;
      const ww = 22 + rng() * 28;
      x.fillStyle = i % 3 === 0 ? '#5c826f' : '#4c7464';
      x.beginPath();
      x.moveTo(px - ww / 2, 436);
      x.quadraticCurveTo(px - ww * 0.35, 436 - hh * 0.65, px, 436 - hh);
      x.quadraticCurveTo(px + ww * 0.35, 436 - hh * 0.65, px + ww / 2, 436);
      x.closePath();
      x.fill();
    }
    x.fillStyle = '#517a5c';
    x.fillRect(0, 434, 1024, 78);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    this._ownTex.add(tex);
    const mat = new THREE.MeshBasicMaterial({ map: tex, fog: false, depthWrite: false, toneMapped: false });
    this._ownMats.add(mat);
    this.backdrop = new THREE.Group();
    this.backdrop.position.set(0, 0, -22);
    const plane = new THREE.Mesh(G.plane(110, 46), mat);
    plane.position.set(0, 10, 0);
    plane.renderOrder = -10;
    this.backdrop.add(plane);
    this.stageRoot.add(this.backdrop);
  },

  _buildGround() {
    const root = this.stageRoot;
    const W0 = WX(WORLD_W);
    const W = W0 + 36;
    this._add(root, G.box(W, 2.6, 20), this._mat('#6d9752', { rough: 1 }), W0 / 2, -1.3, -5.4, { receive: true, cast: false });
    this._add(root, G.box(W, 0.06, 2.9), this._mat('#b99a6d', { rough: 1 }), W0 / 2, 0.015, 0.15, { receive: true, cast: false });
    this._add(root, G.box(W, 0.05, 2.15), this._mat('#c9ab7c', { rough: 1 }), W0 / 2, 0.025, 0.15, { receive: true, cast: false });
    const rng = mulberry32(991);
    for (let i = 0; i < 50; i++) {
      const px = range(rng, -17, W0 + 17);
      const pz = -0.74 + rng() * 1.78;
      const ww = 0.5 + rng() * 1.6;
      const tone = i % 3 === 0 ? '#d3b786' : i % 3 === 1 ? '#bd9e70' : '#c4a678';
      this._add(root, G.box(ww, 0.012, 0.22 + rng() * 0.35), this._mat(tone, { rough: 1 }), px, 0.055, pz, { receive: true, cast: false, ry: rng() * 0.4 - 0.2 });
    }
    // grass tufts along both edges of the trail and all over the glade
    const grass = new THREE.InstancedMesh(G.cone(0.085, 0.48, 5), this._mat('#7fa157', { rough: 1, flat: true }), 560);
    grass.castShadow = false;
    grass.receiveShadow = true;
    const d = new THREE.Object3D();
    const col = new THREE.Color();
    for (let i = 0; i < 560; i++) {
      const px = range(rng, -17, W0 + 17);
      const side = rng() < 0.5 ? -1 : 1;
      const pz = side * range(rng, 1.3, 5.5) + 0.15;
      const sc = range(rng, 0.65, 1.45);
      d.position.set(px, 0.22 * sc, pz);
      d.rotation.set(0, rng() * 6.28, (rng() - 0.5) * 0.26);
      d.scale.setScalar(sc);
      d.updateMatrix();
      grass.setMatrixAt(i, d.matrix);
      col.set(i % 3 === 0 ? '#8caf61' : i % 3 === 1 ? '#74984f' : '#86a95e');
      grass.setColorAt(i, col);
    }
    grass.instanceMatrix.needsUpdate = true;
    if (grass.instanceColor) grass.instanceColor.needsUpdate = true;
    root.add(grass);
    // flowers: two warm instanced clouds
    for (let k = 0; k < 2; k++) {
      const count = k === 0 ? 46 : 34;
      const im = new THREE.InstancedMesh(G.sphere(0.06, 7, 5), this._mat(k === 0 ? '#f5dd8a' : '#f8ede0', { rough: 0.8 }), count);
      im.castShadow = false;
      for (let i = 0; i < count; i++) {
        const px = range(rng, -17, W0 + 17);
        const pz = (rng() < 0.5 ? -1 : 1) * range(rng, 1.45, 4.6) + 0.15;
        d.position.set(px, 0.27 + rng() * 0.2, pz);
        d.rotation.set(0, 0, 0);
        d.scale.setScalar(range(rng, 0.8, 1.4));
        d.updateMatrix();
        im.setMatrixAt(i, d.matrix);
      }
      im.instanceMatrix.needsUpdate = true;
      root.add(im);
    }
    // a few round forest stones
    const stones = new THREE.InstancedMesh(G.ico(0.15, 0), this._mat('#a09a88', { rough: 1, flat: true }), 34);
    stones.castShadow = false;
    for (let i = 0; i < 34; i++) {
      d.position.set(range(rng, -17, W0 + 17), -0.03, range(rng, -3.2, 1.5));
      d.rotation.set(rng(), rng() * 6, rng());
      d.scale.set(range(rng, 0.5, 1.5), range(rng, 0.4, 0.8), range(rng, 0.6, 1.4));
      d.updateMatrix();
      stones.setMatrixAt(i, d.matrix);
    }
    stones.instanceMatrix.needsUpdate = true;
    root.add(stones);
  },

  _tree(px, pz, scale, poplar, rng) {
    const grp = new THREE.Group();
    grp.position.set(px, 0, pz);
    grp.scale.setScalar(scale);
    if (poplar) {
      const h = range(rng, 3.5, 4.6);
      this._add(grp, G.cyl(0.09, 0.17, h, 7), this._mat('#7c5b3d', { rough: 0.95, flat: true }), 0, h / 2, 0);
      for (let k = 0; k < 4; k++) {
        const r = 0.72 - k * 0.11;
        this._add(grp, G.cone(r, 1.55, 7), this._mat(LEAF[k % 4], { rough: 0.95, flat: true }), (k % 2 ? 0.08 : -0.06), h * 0.66 + k * 0.72, 0, { ry: k * 0.8 });
      }
    } else {
      const h = range(rng, 2.5, 3.8);
      const trunk = this._add(grp, G.cyl(0.18, 0.36, h, 8), this._mat('#75543a', { rough: 0.95, flat: true }), 0, h / 2, 0, { ry: rng() * 6 });
      const count = 4 + Math.floor(rng() * 3);
      for (let k = 0; k < count; k++) {
        const a = (k / count) * Math.PI * 2 + rng();
        const r = range(rng, 1.0, 1.55);
        const mat = this._mat(LEAF[Math.floor(rng() * 5)], { rough: 0.95, flat: true });
        this._add(grp, G.ico(r, 1), mat, Math.cos(a) * range(rng, 0.35, 1.0), h + 0.35 + Math.sin(a) * 0.35 + rng() * 0.35, Math.sin(a) * range(rng, 0.25, 0.75) - 0.25, { s: [1, 0.86, 1], ry: rng() * 6 });
      }
      trunk.castShadow = true;
    }
    this.stageRoot.add(grp);
  },

  _bush(px, pz, sc, rng) {
    const grp = new THREE.Group();
    grp.position.set(px, 0, pz);
    grp.scale.setScalar(sc);
    for (let i = 0; i < 3; i++) {
      this._add(grp, G.ico(0.42 + i * 0.07, 1), this._mat(LEAF[(i + Math.floor(rng() * 4)) % 4], { rough: 0.95, flat: true }), (i - 1) * 0.39, 0.32 + i * 0.08, (i % 2 ? 0.12 : -0.08), { s: [1.15, 0.82, 0.95], ry: rng() * 6 });
    }
    this.stageRoot.add(grp);
  },

  _fern(px, pz, sc, rng) {
    const grp = new THREE.Group();
    grp.position.set(px, 0, pz);
    grp.scale.setScalar(sc);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + rng() * 0.4;
      this._add(grp, G.cone(0.08, 0.68, 5), this._mat(i % 2 ? '#477b4c' : '#578c53', { rough: 0.95, flat: true }), Math.cos(a) * 0.22, 0.3, Math.sin(a) * 0.16, { rz: Math.cos(a) * 0.75, rx: Math.sin(a) * 0.4 });
    }
    this.stageRoot.add(grp);
  },

  _buildTrees() {
    const W0 = WX(WORLD_W);
    const rng = mulberry32(777);
    for (let i = 0; i < 58; i++) {
      const px = range(rng, -17, W0 + 17);
      const pz = -range(rng, 2.8, 9.0);
      const poplar = rng() < 0.28;
      this._tree(px, pz, range(rng, 0.8, 1.28), poplar, rng);
    }
    for (let i = 0; i < 30; i++) {
      const px = range(rng, -17, W0 + 17);
      const pz = (i % 2 ? 1 : -1) * range(rng, 1.65, 3.4) + 0.15;
      this._bush(px, pz, range(rng, 0.5, 0.95), rng);
    }
    for (let i = 0; i < 24; i++) {
      const px = range(rng, -17, W0 + 17);
      const pz = (i % 2 ? 1 : -1) * range(rng, 1.75, 2.6) + 0.15;
      this._fern(px, pz, range(rng, 0.65, 1.1), rng);
    }
  },

  _buildLogs() {
    for (const pl of this.platforms) {
      const len = WX(pl.w);
      const top = WY(pl.y);
      const cx = WX(pl.x + pl.w / 2);
      const grp = new THREE.Group();
      grp.position.set(cx, 0, 0.2);
      this.stageRoot.add(grp);
      this._add(grp, G.cyl(0.27, 0.3, len, 12), this._mat('#7c583b', { rough: 0.94, flat: true }), 0, top - 0.27, 0, { rz: Math.PI / 2 });
      for (const s of [-1, 1]) {
        this._add(grp, G.cyl(0.245, 0.245, 0.035, 12), this._mat('#dcbd86', { rough: 0.86 }), s * (len / 2 + 0.01), top - 0.27, 0, { rz: Math.PI / 2 });
        this._add(grp, G.cyl(0.1, 0.1, 0.045, 9), this._mat('#b08a5a', { rough: 0.9 }), s * (len / 2 + 0.03), top - 0.27, 0, { rz: Math.PI / 2 });
      }
      for (let k = 0; k < 4; k++) {
        this._add(grp, G.sphere(0.25, 8, 5), this._mat(k % 2 ? '#517d4d' : '#3f6d45', { rough: 0.98, flat: true }), -len / 2 + 0.45 + k * (len - 0.9) / 3, top - 0.02, -0.05 + (k % 2) * 0.1, { s: [1.45, 0.13, 0.62], ry: k * 0.6 });
      }
      for (let k = 0; k < 3; k++) {
        const mx = -len / 2 + 0.3 + k * 0.24;
        this._add(grp, G.cyl(0.018, 0.025, 0.11, 6), this._mat('#f2e2bd', { rough: 0.85 }), mx, top + 0.03, 0.16, { rz: -0.2 });
        this._add(grp, G.sphere(0.07, 7, 5), this._mat('#c75243', { rough: 0.8, flat: true }), mx - 0.01, top + 0.09, 0.16, { s: [1.15, 0.58, 1] });
      }
      this._add(grp, G.cyl(0.07, 0.11, 0.42, 6), this._mat('#6d5234', { rough: 0.95, flat: true }), len * 0.28, top - 0.43, 0.16, { rz: 0.46 });
      this._add(grp, G.sphere(0.18, 7, 5), this._mat('#5c8b50', { rough: 0.95, flat: true }), len * 0.28 + 0.13, top - 0.62, 0.18, { s: [1.4, 0.45, 0.8] });
    }
  },

  _buildPickupViews() {
    this.pickupViews = [];
    for (const c of this.pickups) {
      const grp = new THREE.Group();
      const core = this._add(grp, G.cyl(0.13, 0.17, 0.32, 9), this._mat('#d6a347', { rough: 0.5, metal: 0.3, emissive: '#5d3c15', ei: 0.35, flat: true }), 0, 0, 0);
      this._add(grp, G.sphere(0.15, 9, 6), this._mat('#f0c560', { rough: 0.52, metal: 0.25, emissive: '#674818', ei: 0.3 }), 0, 0.19, 0, { s: [1, 0.55, 1] });
      this._add(grp, G.torus(0.25, 0.035, 6, 18), this._basic('#ffd878', { add: true, opacity: 0.7 }), 0, 0, 0, { rx: Math.PI / 2, cast: false, ry: 0 });
      const glowMat = new THREE.SpriteMaterial({ map: softDotTexture(), color: '#ffd575', transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending });
      this._ownMats.add(glowMat);
      const glow = new THREE.Sprite(glowMat);
      glow.scale.set(1.25, 1.25, 1);
      grp.add(glow);
      this.stageRoot.add(grp);
      this.pickupViews.push({ group: grp, core });
      void core;
    }
  },

  _buildMushroomView() {
    const grp = new THREE.Group();
    this._add(grp, G.sphere(0.22, 9, 6), this._mat('#f0dfba', { rough: 0.85 }), 0, 0.28, 0, { s: [1, 0.14, 1], cast: false });
    this._add(grp, G.cyl(0.1, 0.15, 0.36, 9), this._mat('#f0e0bf', { rough: 0.85 }), 0, 0.34, 0);
    this._add(grp, G.sphere(0.21, 10, 8), this._mat('#c74639', { rough: 0.78, flat: true }), 0, 0.6, 0, { s: [1.28, 0.66, 1.1] });
    this._add(grp, G.sphere(0.075, 7, 5), this._mat('#f7e8c6', { rough: 0.8 }), 0.22, 0.69, 0.17);
    this._add(grp, G.sphere(0.065, 7, 5), this._mat('#f7e8c6', { rough: 0.8 }), -0.19, 0.7, 0.16);
    this._add(grp, G.sphere(0.055, 7, 5), this._mat('#f7e8c6', { rough: 0.8 }), -0.02, 0.76, 0.05);
    this._add(grp, G.sphere(0.06, 7, 5), this._mat('#f7e8c6', { rough: 0.8 }), 0.02, 0.71, -0.26);
    for (const s of [-1, 1]) {
      this._add(grp, G.sphere(0.04, 7, 5), this._mat('#2c2721', { rough: 0.5 }), s * 0.095, 0.43, 0.145);
      this._add(grp, G.box(0.11, 0.07, 0.16), this._mat('#d2b68b', { rough: 0.9 }), s * 0.105, 0.035, 0.045);
      this._add(grp, G.box(0.06, 0.15, 0.07), this._mat('#e7d3ae', { rough: 0.9 }), s * 0.24, 0.4, 0.02, { rz: s * 0.6 });
    }
    return grp;
  },

  _buildStumpView() {
    const grp = new THREE.Group();
    this._add(grp, G.cyl(0.39, 0.48, 0.82, 10), this._mat('#6e4a2e', { rough: 0.95, flat: true }), 0, 0.42, 0);
    this._add(grp, G.cyl(0.42, 0.42, 0.12, 11), this._mat('#8c5d38', { rough: 0.92, flat: true }), 0, 0.87, 0);
    this._add(grp, G.sphere(0.42, 10, 6), this._mat('#5f8d4c', { rough: 0.95, flat: true }), 0.02, 0.94, 0.03, { s: [1, 0.2, 1] });
    this._add(grp, G.cyl(0.14, 0.2, 0.2, 8), this._mat('#77512f', { rough: 0.95, flat: true }), -0.22, 0.62, 0.28, { rz: 0.5 });
    this._add(grp, G.cyl(0.13, 0.18, 0.16, 8), this._mat('#77512f', { rough: 0.95, flat: true }), 0.26, 0.55, 0.27, { rz: -0.6 });
    for (const s of [-1, 1]) {
      this._add(grp, G.sphere(0.13, 9, 6), this._mat('#f1d792', { rough: 0.7 }), s * 0.16, 0.68, 0.43);
      this._add(grp, G.sphere(0.065, 7, 5), this._mat('#241b16', { rough: 0.45 }), s * 0.16, 0.68, 0.53);
      this._add(grp, G.box(0.2, 0.05, 0.06), this._mat('#3d281d', { rough: 0.9 }), s * 0.16, 0.81, 0.44, { rz: -s * 0.28 });
      this._add(grp, G.box(0.18, 0.12, 0.24), this._mat('#4b3021', { rough: 0.95, flat: true }), s * 0.33, 0.06, 0.08, { rz: s * 0.35 });
    }
    this._add(grp, G.sphere(0.15, 8, 5), this._mat('#2d1e17', { rough: 0.8 }), 0, 0.43, 0.46, { s: [1, 0.35, 0.2] });
    for (let k = 0; k < 3; k++) {
      this._add(grp, G.cyl(0.018, 0.025, 0.12, 6), this._mat('#f1dfb8', { rough: 0.85 }), -0.1 + k * 0.14, 1.02, -0.06, { rz: (k - 1) * 0.25 });
      this._add(grp, G.sphere(0.07, 7, 5), this._mat(k === 1 ? '#d5a64c' : '#bc4437', { rough: 0.82, flat: true }), -0.1 + k * 0.14, 1.085, -0.06, { s: [1.1, 0.55, 1] });
    }
    return grp;
  },

  _buildNettleView() {
    const grp = new THREE.Group();
    this._add(grp, G.cyl(0.035, 0.07, 2.0, 7), this._mat('#3d7a44', { rough: 0.9, flat: true }), 0, 1.0, 0);
    for (let k = 0; k < 6; k++) {
      const y = 0.32 + k * 0.27;
      for (const s of [-1, 1]) {
        this._add(grp, G.sphere(0.2, 8, 5), this._mat(s < 0 ? '#4c9452' : '#66b260', { rough: 0.88, flat: true }), s * 0.24, y, 0.02, { s: [1.3, 0.26, 0.62], rz: s * 0.45, ry: (k % 2 ? 0.25 : -0.25) });
      }
    }
    this._add(grp, G.sphere(0.14, 8, 6), this._mat('#c95855', { rough: 0.8, flat: true }), 0, 2.06, 0, { s: [1.1, 0.8, 1.1] });
    this._add(grp, G.sphere(0.065, 7, 5), this._mat('#f4d882', { rough: 0.7 }), 0, 2.07, 0.12);
    for (const s of [-1, 1]) {
      this._add(grp, G.sphere(0.04, 7, 5), this._mat('#f7edc4', { rough: 0.5, emissive: '#9b8a50', ei: 0.12 }), s * 0.075, 1.64, 0.07);
      this._add(grp, G.sphere(0.02, 6, 4), this._mat('#1e2a1b', { rough: 0.5 }), s * 0.075, 1.64, 0.105);
    }
    return grp;
  },

  _buildEnemyViews() {
    this.enemyViews = this.enemies.map((e) => {
      let group;
      if (e.type === 'mush') group = this._buildMushroomView();
      else if (e.type === 'stump') group = this._buildStumpView();
      else group = this._buildNettleView();
      group.visible = false;
      this.stageRoot.add(group);
      return { group, type: e.type };
    });
  },

  _buildHeroView(hero) {
    const grp = new THREE.Group();
    const body = new THREE.Group();
    grp.add(body);
    const skin = this._mat(hero.skin, { rough: 0.82 });
    const hair = this._mat(hero.hair, { rough: 0.9 });
    const shirt = this._mat(hero.shirt, { rough: 0.86 });
    const shirt2 = this._mat(hero.shirt2, { rough: 0.86 });
    const pants = this._mat(hero.pants || '#39485a', { rough: 0.88 });
    const boot = this._mat('#eee6d3', { rough: 0.8 });
    const sole = this._mat('#5b5147', { rough: 0.95 });
    const band = this._mat(hero.bandana, { rough: 0.84 });
    const dark = this._mat('#27231f', { rough: 0.7 });
    const legL = new THREE.Group();
    const legR = new THREE.Group();
    legL.position.set(-0.11, 0.56, 0);
    legR.position.set(0.11, 0.56, 0);
    body.add(legL, legR);
    for (const lg of [legL, legR]) {
      this._add(lg, this._rb(0.16, 0.46, 0.2, 0.055), pants, 0, -0.23, 0);
      this._add(lg, this._rb(0.18, 0.11, 0.32, 0.045), boot, 0, -0.485, 0.065);
      this._add(lg, G.box(0.185, 0.035, 0.32), sole, 0, -0.545, 0.065, { cast: false });
    }
    this._add(body, this._rb(0.46, 0.5, 0.3, 0.095), shirt, 0, 0.86, 0);
    if (hero.stripe) {
      for (const yy of [0.72, 0.86, 1.0]) this._add(body, this._rb(0.475, 0.07, 0.31, 0.02), shirt2, 0, yy, 0);
    } else {
      this._add(body, G.box(0.47, 0.055, 0.31), shirt2, 0, 0.64, 0, { cast: false });
    }
    this._add(body, this._rb(0.17, 0.06, 0.285, 0.02), dark, 0, 0.605, 0.01);
    const armL = new THREE.Group();
    armL.position.set(-0.3, 1.06, 0);
    body.add(armL);
    this._add(armL, this._rb(0.14, 0.36, 0.16, 0.055), hero.stripe ? shirt2 : shirt, 0, -0.16, 0);
    this._add(armL, G.sphere(0.075, 9, 6), skin, 0, -0.36, 0);
    const armR = new THREE.Group();
    armR.position.set(0.3, 1.06, 0);
    body.add(armR);
    this._add(armR, this._rb(0.14, 0.32, 0.16, 0.055), hero.stripe ? shirt2 : shirt, 0, -0.14, 0);
    this._add(armR, G.sphere(0.075, 9, 6), skin, 0, -0.31, 0);
    this._add(armR, this._rb(0.46, 0.09, 0.11, 0.027), this._mat('#343936', { rough: 0.6, metal: 0.25 }), 0.25, -0.3, 0.06);
    this._add(armR, this._rb(0.12, 0.13, 0.13, 0.025), this._mat('#d4a64d', { rough: 0.55, metal: 0.25 }), 0.42, -0.3, 0.06);
    this._add(armR, G.cyl(0.04, 0.045, 0.08, 8), dark, 0.5, -0.3, 0.06, { rz: Math.PI / 2 });
    const head = new THREE.Group();
    head.position.set(0, 1.28, 0);
    body.add(head);
    this._add(head, this._rb(0.42, 0.42, 0.4, 0.15), skin, 0, 0, 0);
    this._add(head, G.sphere(0.235, 11, 8), hair, 0, 0.105, -0.035, { s: [1, 0.76, 1.0] });
    this._add(head, G.torus(0.213, 0.038, 6, 18), band, 0, 0.06, 0, { rx: Math.PI / 2 });
    this._add(head, this._rb(0.19, 0.075, 0.035, 0.012), band, -0.24, 0.05, -0.04, { rz: 0.2 });
    for (const s of [-1, 1]) {
      this._add(head, G.sphere(0.028, 7, 5), dark, s * 0.08, 0, 0.2);
      this._add(head, G.sphere(0.062, 8, 6), skin, s * 0.21, 0, 0);
    }
    this._add(head, G.sphere(0.035, 7, 5), skin, 0, -0.045, 0.215);
    this.stageRoot.add(grp);
    return { group: grp, body, legL, legR, armL, armR, head, hero };
  },

  _buildHeroViews() {
    this.heroViews = this.squadOrder.map((h) => this._buildHeroView(h));
    this.heroViews.forEach((v) => { v.group.visible = false; });
  },

  _buildBossView() {
    const grp = new THREE.Group();
    const body = new THREE.Group();
    grp.add(body);
    const bark = this._mat('#674329', { rough: 0.95, flat: true });
    const barkLight = this._mat('#91623c', { rough: 0.92, flat: true });
    const barkDark = this._mat('#3b271d', { rough: 0.95, flat: true });
    const moss = this._mat('#618d4e', { rough: 0.96, flat: true });
    const mossLight = this._mat('#88aa55', { rough: 0.94, flat: true });
    const cream = this._mat('#f2dca2', { rough: 0.78 });
    this._add(body, G.cyl(1.32, 1.65, 2.85, 12), bark, 0, 1.44, 0);
    this._add(body, G.cyl(1.1, 1.28, 1.0, 10), barkLight, 0, 2.38, 0.2, { rx: 0.08 });
    for (const s of [-1, 1]) {
      this._add(body, G.sphere(0.55, 8, 6), bark, s * 1.42, 1.26, 0.15, { s: [1.1, 1.4, 0.9] });
      this._add(body, G.sphere(0.58, 8, 6), bark, s * 1.78, 0.55, 0.2, { s: [1.1, 0.72, 1.25] });
      this._add(body, G.cone(0.35, 0.9, 7), barkDark, s * 1.55, 0.25, 0.75, { rz: s * 0.8 });
      this._add(body, G.cyl(0.19, 0.26, 1.1, 7), bark, s * 2.08, 1.96, 0.1, { rz: s * 0.5, ry: s * 0.2 });
      this._add(body, G.sphere(0.26, 8, 6), moss, s * 2.34, 2.36, 0.12, { s: [1.15, 0.72, 1] });
      this._add(body, G.sphere(0.12, 7, 5), this._mat('#c34a3c', { rough: 0.8, flat: true }), s * 2.33, 2.57, 0.16, { s: [1.1, 0.6, 1] });
    }
    for (let i = 0; i < 4; i++) {
      this._add(body, G.cone(0.45 - i * 0.06, 1.25, 8), bark, -1.7 + i * 1.15, 0.28, 0.95, { rx: 0.5, rz: (i - 1.5) * 0.28 });
    }
    this._add(body, G.sphere(1.48, 12, 7), moss, 0, 2.94, 0.02, { s: [1.22, 0.26, 1.08] });
    this._add(body, G.sphere(0.7, 10, 6), mossLight, -0.75, 3.03, 0.15, { s: [1.3, 0.3, 1] });
    this._add(body, G.sphere(0.55, 10, 6), mossLight, 0.8, 3.02, 0.08, { s: [1.4, 0.3, 1] });
    // huge mushroom cap
    this._add(body, G.sphere(2.25, 14, 9), this._mat('#a83633', { rough: 0.78, flat: true }), 0, 3.78, 0, { s: [1.17, 0.4, 0.9] });
    this._add(body, G.sphere(0.42, 9, 6), cream, -1.3, 4.28, 0.92, { s: [1.1, 0.55, 1], rx: -0.25 });
    this._add(body, G.sphere(0.5, 9, 6), cream, 0.55, 4.42, 0.9, { s: [1.15, 0.48, 1], rx: -0.25 });
    this._add(body, G.sphere(0.33, 9, 6), cream, 1.55, 4.0, 0.52, { s: [1, 0.55, 1] });
    this._add(body, G.sphere(0.36, 9, 6), cream, -0.45, 4.3, -0.65, { s: [1.2, 0.5, 1], rx: 0.4 });
    this._add(body, G.sphere(0.36, 9, 6), cream, 0.95, 4.16, -0.55, { s: [1.05, 0.5, 1], rx: 0.35 });
    // face
    for (const s of [-1, 1]) {
      this._add(body, G.sphere(0.29, 10, 7), this._mat('#f3d56f', { rough: 0.5, emissive: '#e6a529', ei: 0.85 }), s * 0.53, 2.02, 1.24);
      this._add(body, G.sphere(0.1, 8, 6), this._mat('#352019', { rough: 0.5 }), s * 0.5, 1.99, 1.49);
      this._add(body, G.box(0.68, 0.15, 0.22), barkDark, s * 0.55, 2.39, 1.17, { rz: s * 0.24 });
      this._add(body, G.box(0.22, 1.1, 0.24), barkDark, s * 1.05, 1.75, 1.16, { rz: s * -0.12 });
    }
    this._add(body, G.sphere(0.12, 7, 5), barkDark, 0, 1.65, 1.4, { s: [1, 1.2, 0.7] });
    this._add(body, G.box(1.15, 0.48, 0.25), barkDark, 0, 1.22, 1.19);
    for (let i = 0; i < 4; i++) {
      this._add(body, G.box(0.15, 0.21, 0.2), cream, -0.4 + i * 0.27, 1.37, 1.33);
      this._add(body, G.cone(0.09, 0.22, 5), cream, -0.4 + i * 0.27, 1.37, 1.33, { rx: Math.PI });
    }
    this._add(body, G.torus(0.29, 0.08, 6, 14), this._mat('#8a603a', { rough: 0.9 }), 0.17, 1.8, 1.26);
    // little mushrooms growing on the patriarch
    for (const [mx, my, mz, ss] of [[-1.2, 3.15, 0.4, 0.34], [1.25, 3.1, 0.35, 0.28], [-0.55, 3.38, 0.5, 0.22]]) {
      this._add(body, G.cyl(0.05, 0.075, 0.25, 7), cream, mx, my, mz, { s: ss * 2.2 });
      this._add(body, G.sphere(0.27, 8, 6), this._mat('#b84437', { rough: 0.8, flat: true }), mx, my + 0.28, mz, { s: [ss * 3.1, ss * 1.5, ss * 2.7] });
    }
    for (let i = 0; i < 5; i++) {
      this._add(body, G.sphere(0.34, 8, 5), i % 2 ? moss : mossLight, -1.3 + i * 0.65, 1.9 + (i % 2) * 0.33, 1.04, { s: [1.25, 0.27, 0.55] });
    }
    grp.visible = false;
    this.stageRoot.add(grp);
    this.bossView = { group: grp, body };
  },

  // -------------------------------------------------------------------------
  // Per-frame sync from logical game state into the 3D diorama
  // -------------------------------------------------------------------------
  render() {
    if (!this.stageRoot) return;
    this._syncStage();
  },

  _syncStage() {
    if (!this.stageRoot) return;
    const t = this.elapsed;
    const cx = WX(this.cameraX + this.viewW / 2);
    this.stageSun.position.set(cx - 7, 15.5, 11);
    this.stageSun.target.position.set(cx + 1, 2.0, 0);
    this.stageRim.position.set(cx + 10, 7, -6);
    // follow the actual (still smoothly moving) camera, so the sky never opens a gap at the edge
    this.backdrop.position.x = this.game.camera.position.x;
    this._syncHeroes(t);
    this._syncPickups(t);
    this._syncEnemies(t);
    this._syncBoss(t);
    this._syncProjectiles(t);
    this._syncParticles();
  },

  _syncHeroes(t) {
    const p = this.player;
    this.heroViews.forEach((h, i) => {
      const show = i === this.heroIdx && this.phase !== 'done';
      if (!show) { h.group.visible = false; return; }
      h.group.visible = !(this.invincible > 0 && Math.floor(t * 24) % 2 === 0);
      h.group.position.set(WX(p.x), WY(p.y), 0.46);
      h.group.scale.set(p.facing * (p.crouch ? 1.06 : 1), p.crouch ? 0.8 : 1, 1);
      const moving = Math.abs(p.vx) > 1 && p.onGround;
      const airborne = !p.onGround;
      const swing = moving ? Math.sin(p.walkT) : 0;
      h.legL.rotation.x = airborne ? 0.42 : swing * 0.72;
      h.legR.rotation.x = airborne ? -0.3 : -swing * 0.72;
      h.armL.rotation.x = airborne ? -1.05 : -swing * 0.6;
      h.armR.rotation.x = airborne ? -0.25 : swing * 0.08;
      const aimZ = p.aim === 'up' ? 1.28 : p.aim === 'diagUp' ? 0.74 : p.aim === 'down' ? -1.18 : p.aim === 'diagDown' ? -0.7 : 0;
      h.armR.rotation.z = aimZ;
      h.body.position.y = moving ? Math.abs(swing) * 0.035 : 0;
      h.head.rotation.z = moving ? swing * 0.035 : 0;
    });
  },

  _syncPickups(t) {
    this.pickupViews.forEach((v, i) => {
      const c = this.pickups[i];
      v.group.visible = Boolean(c && !c.taken);
      if (v.group.visible) {
        v.group.position.set(WX(c.x), WY(c.y) + Math.sin(t * 3 + i) * 0.08, 0.5);
        v.group.rotation.y = t * 1.4 + i;
        const s = 1 + Math.sin(t * 4 + i) * 0.045;
        v.group.scale.setScalar(s);
      }
    });
  },

  _syncEnemies(t) {
    this.enemies.forEach((e, i) => {
      const v = this.enemyViews[i];
      if (!v) return;
      const on = !e.dead && e.awake;
      v.group.visible = on;
      if (!on) return;
      let yy = WY(e.y);
      if (e.type === 'mush') yy += Math.sin(t * 4 + i) * 0.035;
      v.group.position.set(WX(e.x), yy + (e.flash > 0 ? Math.sin(t * 70) * 0.035 : 0), 0.3);
      if (e.type === 'mush') {
        v.group.rotation.z = e.charge > 0 ? Math.sin(t * 42) * 0.06 : 0;
        v.group.scale.setScalar(1 + (e.charge > 0 ? Math.sin(t * 48) * 0.04 : 0) + (e.flash > 0 ? 0.05 : 0));
      } else if (e.type === 'stump') {
        const wind = e.timer < 0.6 && !e.jumping;
        v.group.rotation.z = wind ? Math.sin(t * 38) * 0.035 : 0;
        v.group.scale.set(e.jumping ? 1.04 : 1, e.jumping ? 0.92 : 1 + (wind ? Math.abs(Math.sin(t * 27)) * 0.035 : 0), e.jumping ? 1.04 : 1);
      } else {
        v.group.rotation.z = Math.sin(t * 2.1 + i) * 0.035 + (e.charge > 0 ? Math.sin(t * 42) * 0.045 : 0);
        v.group.scale.setScalar(1 + (e.charge > 0 ? Math.sin(t * 44) * 0.03 : 0) + (e.flash > 0 ? 0.06 : 0));
      }
    });
  },

  _syncBoss(t) {
    const v = this.bossView;
    const b = this.boss;
    if (!v) return;
    if (!b || b.dead) { v.group.visible = false; return; }
    v.group.visible = true;
    v.group.position.set(WX(b.x), WY(b.y), 0.08);
    if (b.dying > 0) {
      v.group.rotation.z = Math.sin(t * 42) * 0.09 * (b.dying / 1.7);
      v.group.scale.setScalar(1 - Math.max(0, 1.7 - b.dying) * 0.08);
    } else {
      v.group.rotation.z = Math.sin(t * 1.7) * 0.014 + (b.charge > 0 ? Math.sin(t * 40) * 0.02 : 0);
      v.group.scale.setScalar(1 + (b.charge > 0 ? Math.sin(t * 34) * 0.025 : 0) + (b.flash > 0 ? 0.02 : 0));
    }
  },

  _syncProjectiles(t) {
    // player bullets
    const bp = this._pool.bullets;
    for (let i = 0; i < this.bullets.length; i++) {
      const b = this.bullets[i];
      if (!bp[i]) {
        const m = new THREE.Mesh(G.box(0.25, 0.055, 0.055), this._basic('#ffe888'));
        m.castShadow = false;
        this.stageRoot.add(m);
        bp[i] = m;
      }
      const m = bp[i];
      m.visible = true;
      m.position.set(WX(b.x), WY(b.y), 0.68);
      m.rotation.z = Math.atan2(b.vy, b.vx);
    }
    for (let i = this.bullets.length; i < bp.length; i++) bp[i].visible = false;
    // enemy projectiles
    const ep = this._pool.ebullets;
    for (let i = 0; i < this.ebullets.length; i++) {
      const b = this.ebullets[i];
      let m = ep[i];
      if (!m) {
        m = new THREE.Mesh(G.sphere(0.12, 8, 6), this._basic('#ffc14f'));
        m.castShadow = false;
        this.stageRoot.add(m);
        ep[i] = m;
      }
      if (m.userData.kind !== b.type) {
        m.userData.kind = b.type;
        if (b.type === 'spore') { m.geometry = G.sphere(0.13, 8, 6); m.material = this._basic('#f7bb4f'); m.scale.set(1, 1, 1); }
        else if (b.type === 'sting') { m.geometry = G.cone(0.11, 0.36, 6); m.material = this._basic('#a6dd7c'); }
        else { m.geometry = G.box(0.46, 0.24, 0.3); m.material = this._mat('#754a2a', { rough: 0.95, flat: true }); }
      }
      m.visible = true;
      m.position.set(WX(b.x), WY(b.y), 0.62);
      if (b.type === 'spore') {
        m.rotation.set(0, 0, 0);
        m.scale.setScalar(1 + Math.sin(t * 16 + i) * 0.1);
      } else if (b.type === 'sting') {
        m.rotation.set(0, 0, Math.atan2(b.vy, b.vx) - Math.PI / 2);
        m.scale.setScalar(1);
      } else {
        m.rotation.set(0, 0, Math.sin(t * 22 + i) * 0.14);
        m.scale.set(1, 0.8 + Math.abs(Math.sin(t * 19 + i)) * 0.3, 1);
      }
    }
    for (let i = this.ebullets.length; i < ep.length; i++) ep[i].visible = false;
  },

  _syncParticles() {
    const pp = this._pool.particles;
    for (let i = 0; i < this.particles.length; i++) {
      const q = this.particles[i];
      let m = pp[i];
      if (!m) {
        m = new THREE.Mesh(G.sphere(0.055, 6, 4), this._basic('#fff1b0'));
        m.castShadow = false;
        this.stageRoot.add(m);
        pp[i] = m;
      }
      m.material = this._basic(q.color);
      const life = Math.max(0, q.life / q.max);
      m.visible = true;
      m.position.set(WX(q.x), WY(q.y), 0.58);
      m.scale.setScalar(Math.max(0.05, (q.size || 1) * (0.45 + life * 0.8)));
    }
    for (let i = this.particles.length; i < pp.length; i++) pp[i].visible = false;
  },

  getCamera() {
    const cx = WX(this.cameraX + this.viewW / 2);
    const pos = new THREE.Vector3(cx, 6.8, 18.5);
    const target = new THREE.Vector3(cx, 4.8, 0);
    if (this.shake > 0.1) {
      pos.x += Math.sin(this.elapsed * 73) * this.shake * S * 0.45;
      pos.y += Math.cos(this.elapsed * 61) * this.shake * S * 0.3;
    }
    return { pos, target, fov: 40 };
  },

  afterCamera() {
    // re-center the sky once more after Game has finished smoothing the camera for this frame
    if (this.backdrop) this.backdrop.position.x = this.game.camera.position.x;
  },

  dispose() {
    const g = this.game;
    if (this.stageRoot) {
      g.scene.remove(this.stageRoot);
      this.stageRoot.traverse((o) => {
        if (o.isMesh || o.isInstancedMesh) {
          if (o.isInstancedMesh) o.dispose?.();
        }
      });
    }
    for (const m of this._ownMats || []) m.dispose?.();
    for (const geo of this._ownGeos || []) geo.dispose?.();
    for (const tex of this._ownTex || []) tex.dispose?.();
    this.stageRoot = null;
    if (this._savedStage) {
      g.world.group.visible = this._savedStage.worldVisible;
      g.characters.forEach((c, i) => { c.root.visible = this._savedStage.chars[i] ?? true; });
      g.scene.background = this._savedStage.background;
      g.scene.fog = this._savedStage.fog;
      for (const item of this._savedStage.lights) item.l.visible = item.visible;
      this._savedStage = null;
    }
    window.removeEventListener('resize', this.resizeHandler);
    super.dispose();
  },
};
