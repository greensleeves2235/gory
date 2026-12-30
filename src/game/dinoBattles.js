import * as THREE from 'three';
import { MiniBase } from './minigames.js';
import { DINO_DEFS, makeDino } from './items.js';
import { G } from './utils.js';
import { stdMat } from './characters.js';
import { makeCanvas, softDotTexture } from './textures.js';

// «Динозавровые бои» — a side-view toy fighting game in the spirit of the
// 90s tournament fighters. Two original dino figurines are gripped by two
// children's hands; the whole figure is the fighter, as if kids are playing.
const FIGHT_HALF = 2.45;
const MIN_GAP = 0.82;
const MOVES = {
  light: { dur: 0.34, hitAt: 0.15, dmg: 7, reach: 1.02, cd: 0.42, lunge: 0.46, knock: 0.34, stun: 0.22, rage: 12, blockFactor: 0.25, name: 'УКУС' },
  heavy: { dur: 0.63, hitAt: 0.3, dmg: 14, reach: 1.13, cd: 0.8, lunge: 0.86, knock: 0.72, stun: 0.4, rage: 20, blockFactor: 0.35, name: 'ХВОСТ' },
  special: { dur: 0.98, hitAt: 0.38, dmg: 30, reach: 1.55, cd: 1.15, lunge: 1.3, knock: 1.15, stun: 0.68, rage: 0, blockFactor: 0.45, name: 'ЯРОСТЬ ЮРСКОГО ПЕРИОДА' },
};
const RAGE_MAX = 100;

function add(parent, geo, mat, x = 0, y = 0, z = 0, o = {}) {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  if (o.rx) mesh.rotation.x = o.rx;
  if (o.ry) mesh.rotation.y = o.ry;
  if (o.rz) mesh.rotation.z = o.rz;
  if (o.scale) {
    if (Array.isArray(o.scale)) mesh.scale.set(o.scale[0], o.scale[1], o.scale[2]);
    else mesh.scale.setScalar(o.scale);
  }
  mesh.castShadow = o.cast ?? true;
  mesh.receiveShadow = o.receive ?? true;
  parent.add(mesh);
  return mesh;
}

function tubeBetween(parent, a, b, rTop, rBottom, mat) {
  const va = new THREE.Vector3(...a);
  const vb = new THREE.Vector3(...b);
  const dir = vb.clone().sub(va);
  const len = dir.length();
  const mesh = new THREE.Mesh(G.cyl(rTop, rBottom, len, 10), mat);
  mesh.position.copy(va).add(vb).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function canvasTex(w, h, draw) {
  const c = makeCanvas(w, h, draw);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function makeChildHand(side) {
  const hand = new THREE.Group();
  hand.name = side < 0 ? 'child-hand-left' : 'child-hand-right';
  hand.scale.x = side;
  const skin = stdMat('#efbf99', { rough: 0.64 });
  const skinDark = stdMat('#dba882', { rough: 0.72 });
  const nail = stdMat('#f9ddc5', { rough: 0.42 });
  const sleeve = stdMat(side < 0 ? '#d8a23c' : '#4a7898', { rough: 0.88 });
  const cuff = stdMat(side < 0 ? '#b9852d' : '#375d76', { rough: 0.85 });

  // back of the palm sits in front of the toy's base
  add(hand, G.sphere(0.235, 16, 11), skin, 0, 0.02, 0.32, { scale: [1.15, 0.86, 0.72] });
  add(hand, G.sphere(0.16, 14, 9), skinDark, 0, -0.04, 0.27, { scale: [1.05, 0.72, 0.65] });
  // four fingers wrapped around the front of the base
  for (let i = 0; i < 4; i++) {
    const x = -0.192 + i * 0.128;
    const lift = i === 1 || i === 2 ? 0.016 : 0;
    add(hand, G.sphere(0.071, 11, 8), skin, x, 0.115 + lift, 0.405, { scale: [0.74, 1.2, 0.72], rx: -0.45, rz: (i - 1.5) * -0.03 });
    add(hand, G.sphere(0.061, 10, 7), skin, x, 0.255 + lift, 0.372, { scale: [0.74, 0.96, 0.72], rx: -0.72 });
    add(hand, G.sphere(0.037, 9, 6), nail, x, 0.306 + lift, 0.395, { scale: [0.72, 0.44, 0.62], rx: -0.72 });
  }
  // thumb presses from the inner side
  add(hand, G.sphere(0.074, 11, 8), skin, -0.285, 0.066, 0.36, { scale: [0.7, 1.24, 0.74], rz: 0.56 });
  add(hand, G.sphere(0.055, 10, 7), skin, -0.315, 0.185, 0.4, { scale: [0.7, 0.85, 0.7], rz: 0.68 });
  add(hand, G.sphere(0.034, 8, 6), nail, -0.325, 0.235, 0.425, { scale: [0.68, 0.42, 0.6], rz: 0.68 });
  // wrist and forearm, with the sleeve of each kid
  tubeBetween(hand, [0, -0.09, 0.35], [0.17, -0.4, 0.44], 0.16, 0.13, skin);
  tubeBetween(hand, [0.13, -0.32, 0.425], [0.75, -1.38, 0.64], 0.2, 0.235, sleeve);
  add(hand, G.torus(0.18, 0.032, 7, 18), cuff, 0.15, -0.385, 0.432, { rx: Math.PI / 2, rz: 0.34 });
  return hand;
}

export class DinoBattlesMini extends MiniBase {
  constructor(game) {
    super(game, 'dino-battles');
    this.game = game;
    this.progress = game.progress;
    this.leftDef = DINO_DEFS.find((d) => d.id === 'rex') || DINO_DEFS[0];
    this.rightDef = DINO_DEFS.find((d) => d.id === 'spino') || DINO_DEFS[1];
    this.keys = new Set();
    this.touch = { left: false, right: false, block: false };
    this.jumpQueued = false;
    this.elapsed = 0;
    this.phase = 'announce';
    this.phaseT = 0;
    this.round = 1;
    this.wins = [0, 0];
    this.timer = 60;
    this.bannerT = 0;
    this.shake = 0;
    this.combo = 0;
    this.comboT = 0;
    this.jumpQueued = false;
    this.feedT = 0;
    this.bestCombo = 0;
    this.hitsLanded = 0;
    this.specialsLanded = 0;
    this.koMove = null;
    this.koLoser = null;
    this.matchReward = 0;
    this.summaryShown = false;
    this._particles = [];
    this._sparkMats = {};
    this._ownMats = new Set();
    this._textures = new Set();
    this._savedStage = null;
    this._setupStage();
    this.fighters = [this._buildFighter(0, this.leftDef), this._buildFighter(1, this.rightDef)];
    this._buildHud();
    this._bindControls();
    this._startRound(1);
    this.game.audio.sfx('bell');
  }

  _setupStage() {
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
    g.scene.background = new THREE.Color('#08040d');
    g.scene.fog = null;
    for (const l of lights) l.visible = false;

    this.stageRoot = new THREE.Group();
    this.stageRoot.name = 'dino-battles-stage';
    g.scene.add(this.stageRoot);
    this.fxGroup = new THREE.Group();
    this.stageRoot.add(this.fxGroup);
    this._buildArena();
  }

  _buildArena() {
    const root = this.stageRoot;
    const arenaShape = stdMat('#170c16', { rough: 0.92 });
    const gold = stdMat('#d6a548', { rough: 0.42, metal: 0.35 });
    const bronze = stdMat('#8d6637', { rough: 0.55, metal: 0.28 });
    const charcoal = stdMat('#2d1c25', { rough: 0.88 });
    const stone = stdMat('#392c33', { rough: 0.95 });
    const crimson = stdMat('#6c1c2c', { rough: 0.82 });
    const wood = stdMat('#3c2419', { rough: 0.88 });
    const woodDark = stdMat('#24130f', { rough: 0.9 });

    // --- dramatic painted back wall --------------------------------------
    const backTex = canvasTex(1024, 512, (ctx, w, h) => {
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#090511');
      sky.addColorStop(0.52, '#21101e');
      sky.addColorStop(1, '#140a10');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);
      const glow = ctx.createRadialGradient(w / 2, h * 0.52, 20, w / 2, h * 0.52, 430);
      glow.addColorStop(0, 'rgba(211, 75, 49, 0.5)');
      glow.addColorStop(0.45, 'rgba(126, 35, 70, 0.22)');
      glow.addColorStop(1, 'rgba(15, 6, 12, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);
      // a blood-red eclipse behind the arena
      ctx.fillStyle = 'rgba(6, 2, 8, 0.7)';
      ctx.beginPath();
      ctx.arc(w / 2, h * 0.49, 156, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(205, 113, 52, 0.5)';
      ctx.lineWidth = 18;
      ctx.beginPath();
      ctx.arc(w / 2, h * 0.49, 158, 0, Math.PI * 2);
      ctx.stroke();
      // ancient stone blocks
      for (let row = 0; row < 14; row++) {
        const yy = row * 36;
        for (let col = -1; col < 22; col++) {
          const xx = col * 52 + (row % 2 ? 26 : 0);
          ctx.fillStyle = `rgba(${18 + (row % 3) * 3}, ${11 + (col % 3) * 2}, ${16 + (row % 2) * 4}, ${0.24 + ((row + col) % 3) * 0.05})`;
          ctx.fillRect(xx + 1, yy + 1, 49, 33);
        }
      }
      // carved dino-claw marks either side of the eclipse
      ctx.strokeStyle = 'rgba(219, 161, 80, 0.23)';
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      for (const sx of [210, 814]) {
        for (let k = -2; k <= 2; k++) {
          ctx.beginPath();
          ctx.moveTo(sx + k * 28, 190);
          ctx.quadraticCurveTo(sx + k * 34, 290, sx + k * 44, 392);
          ctx.stroke();
        }
      }
    });
    this._textures.add(backTex);
    const backMat = new THREE.MeshBasicMaterial({ map: backTex, fog: false, toneMapped: false });
    this._ownMats.add(backMat);
    add(root, G.plane(18, 9), backMat, 0, 4.0, -5.2, { cast: false, receive: false });

    // --- stage / tabletop ------------------------------------------------
    add(root, G.box(15, 0.24, 3.4), wood, 0, -0.12, -1.4, { receive: true });
    add(root, G.box(15, 0.11, 0.18), woodDark, 0, -0.06, 0.21, { receive: true });
    add(root, G.box(15, 0.06, 0.06), gold, 0, 0.02, 0.13, { cast: false });
    // front legs of the table (only slightly visible below the stage edge)
    for (const s of [-1, 1]) add(root, G.cyl(0.16, 0.2, 1.5, 8), woodDark, s * 5.7, -0.85, 0.02);

    const matTex = canvasTex(1024, 384, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, '#521622');
      g.addColorStop(0.5, '#34101b');
      g.addColorStop(1, '#4c1420');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#d5a54a';
      ctx.lineWidth = 12;
      ctx.strokeRect(16, 14, w - 32, h - 28);
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(245, 211, 133, 0.7)';
      ctx.strokeRect(32, 28, w - 64, h - 56);
      ctx.save();
      ctx.translate(w / 2, h / 2);
      ctx.strokeStyle = 'rgba(243, 204, 120, 0.5)';
      ctx.lineWidth = 9;
      ctx.lineCap = 'round';
      for (let k = -2; k <= 2; k++) {
        ctx.beginPath();
        ctx.moveTo(-46 + k * 28, -78);
        ctx.quadraticCurveTo(-30 + k * 30, -5, -70 + k * 30, 80);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(243, 204, 120, 0.32)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, 0, 128, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    });
    this._textures.add(matTex);
    const matMat = new THREE.MeshStandardMaterial({ map: matTex, roughness: 0.82 });
    this._ownMats.add(matMat);
    add(root, G.plane(7.2, 2.35), matMat, 0, 0.006, -0.78, { rx: -Math.PI / 2, receive: true, cast: false });
    // gold edge strips of the mat
    for (const s of [-1, 1]) add(root, G.box(0.045, 0.015, 2.35), gold, s * 3.6, 0.018, -0.78, { cast: false });
    add(root, G.box(7.2, 0.015, 0.045), gold, 0, 0.018, 0.395, { cast: false });

    // --- pillars, banners, torches --------------------------------------
    this.torches = [];
    for (const s of [-1, 1]) {
      add(root, G.cyl(0.26, 0.34, 4.8, 10), stone, s * 3.42, 2.4, -3.02);
      add(root, G.box(0.78, 0.23, 0.78), charcoal, s * 3.42, 0.115, -3.02);
      add(root, G.box(0.9, 0.22, 0.84), gold, s * 3.42, 4.78, -3.02);
      add(root, G.box(0.84, 0.1, 0.8), charcoal, s * 3.42, 4.98, -3.02);
      // long crimson banner with a gold diamond
      add(root, G.box(0.46, 1.65, 0.055), crimson, s * 3.05, 3.7, -2.96, { rz: s * -0.035 });
      add(root, G.box(0.06, 1.5, 0.07), gold, s * 2.81, 3.7, -2.92);
      add(root, G.box(0.06, 1.5, 0.07), gold, s * 3.29, 3.7, -2.92);
      add(root, G.box(0.26, 0.26, 0.08), gold, s * 3.05, 3.78, -2.9, { rz: Math.PI / 4 });
      add(root, G.sphere(0.09, 8, 6), crimson, s * 3.05, 3.78, -2.84);
      // sconce & flame
      const bx = s * 2.62;
      add(root, G.cyl(0.12, 0.2, 0.11, 10), bronze, bx, 2.98, -2.66);
      add(root, G.cyl(0.045, 0.06, 0.4, 7), bronze, bx, 2.78, -2.68, { rx: -0.2 });
      add(root, G.sphere(0.22, 9, 7), new THREE.MeshBasicMaterial({ color: '#ff6b2b', toneMapped: false }), bx, 3.17, -2.62, { scale: [0.8, 1.5, 0.8], cast: false, receive: false });
      const flame = add(root, G.cone(0.14, 0.48, 7), new THREE.MeshBasicMaterial({ color: '#ffd05e', toneMapped: false }), bx, 3.39, -2.6, { cast: false, receive: false });
      const light = new THREE.PointLight('#ff7a3d', 9, 6.5, 2);
      light.position.set(bx, 3.3, -2.2);
      root.add(light);
      this.torches.push({ flame, light, phase: s * 1.7 });
    }
    // top beam + old tournament sign
    add(root, G.box(8.4, 0.26, 0.4), charcoal, 0, 4.84, -3.04);
    add(root, G.box(8.6, 0.07, 0.44), gold, 0, 4.66, -3.0);
    const signTex = canvasTex(1024, 256, (ctx, w, h) => {
      ctx.fillStyle = '#1b0a13';
      ctx.fillRect(0, 0, w, h);
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, 'rgba(101, 25, 35, 0.95)');
      grad.addColorStop(1, 'rgba(30, 8, 18, 0.92)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#d4a54c';
      ctx.lineWidth = 9;
      ctx.strokeRect(12, 12, w - 24, h - 24);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '900 78px "Arial Black", Impact, sans-serif';
      ctx.lineWidth = 10;
      ctx.strokeStyle = '#3d0e19';
      ctx.strokeText('ДИНОЗАВРОВЫЕ БОИ', w / 2, 96);
      ctx.fillStyle = '#f1c361';
      ctx.fillText('ДИНОЗАВРОВЫЕ БОИ', w / 2, 96);
      ctx.font = '800 28px Arial, sans-serif';
      ctx.fillStyle = '#d99366';
      ctx.fillText('ТУРНИР ИГРУШЕК  ·  DINO KOMBAT', w / 2, 180);
    });
    this._textures.add(signTex);
    const signMat = new THREE.MeshBasicMaterial({ map: signTex, toneMapped: false });
    this._ownMats.add(signMat);
    add(root, G.box(4.75, 1.28, 0.1), charcoal, 0, 3.98, -3.04);
    add(root, G.box(4.9, 1.42, 0.07), gold, 0, 3.98, -3.08);
    add(root, G.plane(4.65, 1.17), signMat, 0, 3.98, -2.97, { cast: false, receive: false });

    // small toy-box & juice carton props at the far edges of the tabletop
    add(root, G.box(0.48, 0.48, 0.48), stdMat('#3d7a62', { rough: 0.85 }), -4.2, 0.24, 0.02, { ry: 0.25 });
    add(root, G.box(0.36, 0.36, 0.36), stdMat('#b64c3c', { rough: 0.85 }), -4.05, 0.66, -0.12, { ry: -0.18 });
    add(root, G.box(0.22, 0.44, 0.22), stdMat('#f1e5c8', { rough: 0.82 }), 4.18, 0.22, 0.03, { ry: 0.15 });
    add(root, G.cyl(0.055, 0.055, 0.08, 8), stdMat('#60a878', { rough: 0.7 }), 4.18, 0.48, 0.03);

    // --- lights ---------------------------------------------------------
    const hemi = new THREE.HemisphereLight('#b7a0e0', '#2a1318', 0.82);
    root.add(hemi);
    this.arenaHemi = hemi;
    const key = new THREE.DirectionalLight('#ffe2b7', 2.1);
    key.position.set(1.5, 6, 5);
    key.target.position.set(0, 0.7, 0);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = -5;
    key.shadow.camera.right = 5;
    key.shadow.camera.top = 5;
    key.shadow.camera.bottom = -3;
    key.shadow.camera.near = 0.5;
    key.shadow.camera.far = 22;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.035;
    root.add(key);
    root.add(key.target);
    this.arenaKey = key;
    const rim = new THREE.DirectionalLight('#7567d9', 1.15);
    rim.position.set(-4, 3, -4);
    root.add(rim);
    this.arenaRim = rim;
  }

  _buildFighter(idx, def) {
    const side = idx === 0 ? -1 : 1;
    const actor = new THREE.Group();
    actor.name = `dn-fighter-${idx}`;
    this.stageRoot.add(actor);
    const model = makeDino(def.type, def.color, def.accent);
    model.scale.setScalar(1.55);
    if (idx === 1) model.rotation.y = Math.PI;
    model.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    actor.add(model);
    const hand = makeChildHand(side);
    actor.add(hand);
    return {
      idx,
      side,
      def,
      actor,
      model,
      hand,
      hp: 100,
      maxHp: 100,
      x: idx === 0 ? -1.42 : 1.42,
      y: 0,
      vy: 0,
      onGround: true,
      action: null,
      actionT: 0,
      actionDur: 0,
      actionHitAt: 0,
      actionHit: false,
      actionKind: null,
      cooldown: 0,
      stun: 0,
      hitT: 0,
      hitFlash: 0,
      blocking: false,
      rage: 0,
      aiTimer: 0.55,
      aiMove: 0,
      aiBlockT: 0,
    };
  }

  _buildHud() {
    this.el.innerHTML = [
      '<div class="dn-hud">',
      '  <div class="dn-top">',
      '    <div class="dn-fighter dn-fighter-left">',
      `      <div class="dn-name"><b>${this.leftDef.name.toUpperCase()}</b><small>игрок · ребёнок слева</small></div>`,
      '      <div class="dn-health"><i id="dn-hp-left"></i></div>',
      '      <div class="dn-pips" id="dn-pips-left"><i></i><i></i></div>',
      '    </div>',
      '    <div class="dn-clock"><div class="dn-timer" id="dn-timer">60</div><div class="dn-round" id="dn-round">РАУНД 1</div></div>',
      '    <div class="dn-fighter dn-fighter-right">',
      `      <div class="dn-name"><b>${this.rightDef.name.toUpperCase()}</b><small>соперник · ребёнок справа</small></div>`,
      '      <div class="dn-health dn-health-right"><i id="dn-hp-right"></i></div>',
      '      <div class="dn-pips" id="dn-pips-right"><i></i><i></i></div>',
      '    </div>',
      '  </div>',
      '  <div class="dn-banner" id="dn-banner" aria-live="polite"><b id="dn-banner-main">ROUND 1</b><span id="dn-banner-sub"></span></div>',
      '  <div class="dn-combo" id="dn-combo"></div>',
      '  <div class="dn-ragebar"><div class="dn-rage-head"><span>ЯРОСТЬ</span><small id="dn-rage-hint">L — ярость, когда шкала полна</small></div><div class="dn-rage-track"><i id="dn-rage-fill"></i></div></div>',
      '  <div class="dn-feed" id="dn-feed" aria-live="polite"></div>',
      '  <div class="dn-help">A / D — шаг · W — прыжок · S — блок · J — укус · K — удар хвостом · L — ярость</div>',
      '  <button class="dn-exit" type="button" data-dn-exit>выйти <kbd>Esc</kbd></button>',
      '  <div class="dn-touch">',
      '    <div class="dn-touch-move"><button type="button" data-dn-hold="left" aria-label="Влево">◀</button><button type="button" data-dn-hold="right" aria-label="Вправо">▶</button></div>',
      '    <div class="dn-touch-actions"><button type="button" data-dn-hold="block">БЛОК</button><button type="button" data-dn-hold="jump">ПРЫЖОК</button><button type="button" data-dn-act="light">УКУС</button><button type="button" data-dn-act="heavy">ХВОСТ</button><button type="button" data-dn-act="special">ЯРОСТЬ</button></div>',
      '  </div>',
      '  <div class="dn-summary" id="dn-summary" hidden></div>',
      '  <div class="dn-rotate"><div>📱↻</div><b>Разверни телефон горизонтально</b><span>«Динозавровые бои» — поединок для широкого экрана: так видно обе фигурки и обе детские руки.</span></div>',
      '</div>',
    ].join('\n');
    this.hpLeft = this.el.querySelector('#dn-hp-left');
    this.hpRight = this.el.querySelector('#dn-hp-right');
    this.timerEl = this.el.querySelector('#dn-timer');
    this.roundEl = this.el.querySelector('#dn-round');
    this.bannerEl = this.el.querySelector('#dn-banner');
    this.bannerMain = this.el.querySelector('#dn-banner-main');
    this.bannerSub = this.el.querySelector('#dn-banner-sub');
    this.pipsLeft = [...this.el.querySelectorAll('#dn-pips-left i')];
    this.pipsRight = [...this.el.querySelectorAll('#dn-pips-right i')];
    this.rageFill = this.el.querySelector('#dn-rage-fill');
    this.rageHint = this.el.querySelector('#dn-rage-hint');
    this.feedEl = this.el.querySelector('#dn-feed');
    this.comboEl = this.el.querySelector('#dn-combo');
    this.summaryEl = this.el.querySelector('#dn-summary');
    this.el.querySelector('[data-dn-exit]')?.addEventListener('click', () => this.close());
    this.el.querySelectorAll('[data-dn-hold]').forEach((btn) => {
      const key = btn.dataset.dnHold;
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        try { btn.setPointerCapture(e.pointerId); } catch { /* ignore */ }
        if (key === 'jump') this.jumpQueued = true;
        else this.touch[key] = true;
        btn.classList.add('held');
      });
      const release = (e) => {
        e.preventDefault();
        this.touch[key] = false;
        btn.classList.remove('held');
      };
      btn.addEventListener('pointerup', release);
      btn.addEventListener('pointercancel', release);
      btn.addEventListener('lostpointercapture', () => { this.touch[key] = false; btn.classList.remove('held'); });
    });
    this.el.querySelectorAll('[data-dn-act]').forEach((btn) => {
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this._playerAction(btn.dataset.dnAct);
      });
    });
  }

  _bindControls() {
    // DOM listeners live on this.el and disappear with the mini.
  }

  _startRound(n) {
    this.round = n;
    this.timer = 60;
    this.phase = 'announce';
    this.phaseT = 0;
    this.koMove = null;
    this.koLoser = null;
    this.combo = 0;
    this.comboT = 0;
    this.jumpQueued = false;
    this.bestCombo = this.bestCombo || 0;
    for (const f of this.fighters) {
      f.hp = f.maxHp;
      f.x = f.idx === 0 ? -1.42 : 1.42;
      f.y = 0;
      f.vy = 0;
      f.onGround = true;
      f.action = null;
      f.actionT = 0;
      f.actionDur = 0;
      f.actionHit = false;
      f.actionKind = null;
      f.cooldown = 0;
      f.stun = 0;
      f.hitT = 0;
      f.hitFlash = 0;
      f.blocking = false;
      f.rage = 0;
      f.aiTimer = 0.6;
      f.aiMove = 0;
      f.aiBlockT = 0;
    }
    this._setBanner(`ROUND ${n}`, n === 1 ? 'ДИНОЗАВРОВЫЕ БОИ · ТУРНИР ИГРУШЕК' : `СЧЁТ ${this.wins[0]} : ${this.wins[1]}`, 1.4);
    this.roundEl.textContent = `РАУНД ${n}`;
    this._updateHud();
  }

  _setBanner(main, sub, seconds) {
    this.bannerMain.textContent = main;
    this.bannerSub.textContent = sub || '';
    this.bannerEl.classList.add('show');
    this.bannerT = seconds;
  }

  _feed(text, kind = '') {
    this.feedEl.textContent = text;
    this.feedEl.className = 'dn-feed show ' + kind;
    this.feedT = 1.0;
  }

  onKeyDown(e) {
    if (this.phase === 'matchOver') {
      if (e.code === 'KeyR' || e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        this._restartMatch();
      }
      return;
    }
    if (['KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight', 'KeyW', 'ArrowUp', 'KeyS', 'ArrowDown'].includes(e.code)) {
      e.preventDefault();
      this.keys.add(e.code);
      if (!e.repeat && (e.code === 'KeyW' || e.code === 'ArrowUp')) this.jumpQueued = true;
      return;
    }
    if (e.repeat) return;
    if (e.code === 'KeyJ') { e.preventDefault(); this._playerAction('light'); }
    else if (e.code === 'KeyK') { e.preventDefault(); this._playerAction('heavy'); }
    else if (e.code === 'KeyL') { e.preventDefault(); this._playerAction('special'); }
  }

  onKeyUp(e) {
    this.keys.delete(e.code);
  }

  _playerAction(kind) {
    if (this.phase !== 'fight' || this.summaryShown) return;
    const f = this.fighters[0];
    this._startAction(f, kind);
  }

  _startAction(f, kind) {
    if (this.phase !== 'fight' || f.action || f.stun > 0 || f.blocking || !f.onGround || f.cooldown > 0) return false;
    const m = MOVES[kind];
    if (!m) return false;
    if (kind === 'special' && f.rage < RAGE_MAX) {
      if (f.idx === 0) {
        this.game.audio.sfx('tick');
        this._feed('Ярость ещё не полна — бей соперника, чтобы наполнить шкалу!', 'warn');
      }
      return false;
    }
    f.action = kind;
    f.actionKind = kind;
    f.actionT = 0;
    f.actionDur = m.dur;
    f.actionHitAt = m.hitAt;
    f.actionHit = false;
    f.cooldown = m.cd;
    if (kind === 'special') f.rage = 0;
    this.game.audio.sfx(kind === 'special' ? 'whistle' : 'whoosh');
    if (kind === 'special' && f.idx === 0) this._feed('ЯРОСТЬ ЮРСКОГО ПЕРИОДА!', 'rage');
    return true;
  }

  _updateFighter(f, other, dt) {
    f.cooldown = Math.max(0, f.cooldown - dt);
    f.stun = Math.max(0, f.stun - dt);
    f.hitT = Math.max(0, f.hitT - dt);
    f.hitFlash = Math.max(0, f.hitFlash - dt);
    f.rage = Math.min(RAGE_MAX, f.rage);
    if (f.action) {
      f.actionT += dt;
      const m = MOVES[f.actionKind];
      if (!f.actionHit && f.actionT >= f.actionHitAt) {
        f.actionHit = true;
        this._tryHit(f, other, m);
        if (this.phase !== 'fight') return;
      }
      if (f.actionT >= f.actionDur) {
        f.action = null;
        f.actionKind = null;
        f.actionT = 0;
      }
    }
    // jump physics
    if (!f.onGround || f.y > 0) {
      f.vy -= 15.5 * dt;
      f.y += f.vy * dt;
      if (f.y <= 0) {
        f.y = 0;
        f.vy = 0;
        f.onGround = true;
      }
    }
    if (this.phase !== 'fight' || this.summaryShown) return;

    let dir = 0;
    if (f.idx === 0) {
      const left = this.keys.has('KeyA') || this.keys.has('ArrowLeft') || this.touch.left;
      const right = this.keys.has('KeyD') || this.keys.has('ArrowRight') || this.touch.right;
      dir = (right ? 1 : 0) - (left ? 1 : 0);
      f.blocking = Boolean(this.keys.has('KeyS') || this.keys.has('ArrowDown') || this.touch.block) && !f.action && f.stun <= 0 && f.onGround;
      if (this.jumpQueued) {
        this.jumpQueued = false;
        if (f.onGround && !f.action && f.stun <= 0 && !f.blocking) {
          f.onGround = false;
          f.vy = 5.75;
          this.game.audio.sfx('jump');
        }
      }
    } else {
      this._updateAi(f, other, dt);
      dir = f.aiMove;
      f.blocking = f.aiBlockT > 0 && !f.action && f.stun <= 0 && f.onGround;
    }
    const canMove = !f.action && f.stun <= 0 && !f.blocking;
    if (canMove && dir !== 0) {
      const sp = f.idx === 0 ? 3.1 : 1.95;
      f.x += dir * sp * dt;
    }
    // keep the fighters from crossing and inside the arena
    if (f.idx === 0) {
      f.x = Math.min(FIGHT_HALF, Math.max(-FIGHT_HALF, f.x));
      f.x = Math.min(f.x, other.x - MIN_GAP);
    } else {
      f.x = Math.min(FIGHT_HALF, Math.max(-FIGHT_HALF, f.x));
      f.x = Math.max(f.x, other.x + MIN_GAP);
    }
  }

  _updateAi(f, target, dt) {
    f.aiTimer -= dt;
    f.aiBlockT = Math.max(0, f.aiBlockT - dt);
    if (f.action || f.stun > 0) { f.aiMove = 0; return; }
    const dist = Math.abs(target.x - f.x);
    if (f.aiBlockT > 0) { f.aiMove = 0; return; }
    // occasionally guard against an incoming swing
    if (target.action && dist < 1.25 && Math.random() < dt * 0.7) {
      f.aiBlockT = 0.28 + Math.random() * 0.2;
      f.aiMove = 0;
      return;
    }
    if (dist > 1.06) f.aiMove = target.x > f.x ? 1 : -1;
    else if (dist < 0.86) f.aiMove = target.x > f.x ? -1 : 1;
    else f.aiMove = 0;
    if (f.aiTimer <= 0 && dist < 1.2) {
      f.aiTimer = 0.55 + Math.random() * 0.55;
      const r = Math.random();
      if (f.rage >= RAGE_MAX && r < 0.42) this._startAction(f, 'special');
      else if (r < 0.38) this._startAction(f, 'heavy');
      else this._startAction(f, 'light');
    }
  }

  _tryHit(attacker, target, move) {
    const dist = Math.abs(target.x - attacker.x);
    if (dist > move.reach || target.y > 0.85) {
      if (attacker.idx === 0) this.game.audio.sfx('whoosh');
      return;
    }
    let dmg = move.dmg;
    const blocked = target.blocking;
    if (blocked) dmg = Math.max(1, Math.round(dmg * move.blockFactor));
    target.hp = Math.max(0, target.hp - dmg);
    target.hitT = 0.3;
    target.hitFlash = 0.18;
    target.action = null;
    target.actionKind = null;
    target.actionT = 0;
    target.stun = blocked ? 0.14 : move.stun;
    target.rage = Math.min(RAGE_MAX, target.rage + Math.round(move.rage * (blocked ? 0.35 : 0.7)));
    if (!blocked) {
      const pushDir = target.x >= attacker.x ? 1 : -1;
      target.x = Math.max(-FIGHT_HALF, Math.min(FIGHT_HALF, target.x + pushDir * move.knock));
    }
    if (attacker.idx === 0) {
      attacker.rage = Math.min(RAGE_MAX, attacker.rage + move.rage);
      if (!blocked) {
        this.combo += 1;
        this.comboT = 1.0;
        this.bestCombo = Math.max(this.bestCombo, this.combo);
        this.hitsLanded += 1;
        if (attacker.actionKind === 'special') this.specialsLanded += 1;
      }
    }
    this.shake = Math.max(this.shake, attacker.actionKind === 'special' ? 0.55 : attacker.actionKind === 'heavy' ? 0.32 : 0.18);
    this.game.audio.sfx(blocked ? 'thunk' : attacker.actionKind === 'special' ? 'whistle' : attacker.actionKind === 'heavy' ? 'kickHit' : 'punch');
    this._spawnImpact(attacker, target, attacker.actionKind, blocked);
    const comboText = this.combo >= 2 ? ` · ${this.combo} подряд!` : '';
    this._feed(
      blocked
        ? `БЛОК! ${attacker.actionKind === 'special' ? 'Ярость' : move.name} ослаблен — только ${dmg} урона`
        : attacker.idx === 0
          ? `${move.name}! −${dmg}${comboText}`
          : `${target.def.name} получает ${move.name === 'ХВОСТ' ? 'удар хвостом' : move.name === 'УКУС' ? 'укус' : 'ярость'} — ${dmg}!`,
      blocked ? 'block' : attacker.idx === 0 ? 'hit' : 'hurt',
    );
    if (target.hp <= 0) {
      this.koLoser = target.idx;
      this.koMove = attacker.actionKind;
      this._finishRound(attacker.idx, 'ko');
    }
  }

  _finishRound(winnerIdx, reason) {
    if (this.phase !== 'fight') return;
    this.wins[winnerIdx] += 1;
    this.phase = 'ko';
    this.phaseT = 0;
    this.combo = 0;
    this.comboT = 0;
    const winner = this.fighters[winnerIdx];
    const loser = this.fighters[1 - winnerIdx];
    const bySpecial = reason === 'ko' && this.koMove === 'special';
    const main = reason === 'time' ? 'ВРЕМЯ!' : bySpecial ? 'ДИНО-ФИНИШ!' : 'K.O.';
    const sub = reason === 'time' ? `${winner.def.name} побеждает по здоровью` : `${loser.def.name} выбывает — ${winner.def.name} забирает раунд`;
    this._setBanner(main, sub, 1.9);
    this.game.audio.sfx(winnerIdx === 0 ? 'win' : 'lose');
    this._spawnRoundEnd(loser, winnerIdx);
    if (reason === 'time') {
      loser.stun = 1.2;
      loser.hitT = 0.3;
    }
  }

  _spawnRoundEnd(loser, winnerIdx) {
    // colourful paper confetti when the player takes the round
    if (winnerIdx !== 0) return;
    for (let i = 0; i < 18; i++) {
      const mat = this._sparkMat(i % 3 === 0 ? '#ffd66e' : i % 3 === 1 ? '#d64d62' : '#6fbd7b');
      const sp = new THREE.Sprite(mat);
      sp.position.set((Math.random() - 0.5) * 3.6, 2.0 + Math.random() * 0.8, 0.2);
      sp.scale.setScalar(0.12 + Math.random() * 0.12);
      this.fxGroup.add(sp);
      this._particles.push({ sprite: sp, vx: (Math.random() - 0.5) * 1.8, vy: 0.8 + Math.random() * 1.5, vz: 0, life: 1.3, maxLife: 1.3, gravity: 1.8 });
    }
  }

  _sparkMat(color) {
    if (!this._sparkMats[color]) {
      const m = new THREE.SpriteMaterial({ map: softDotTexture(), color, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending });
      this._sparkMats[color] = m;
      this._ownMats.add(m);
    }
    return this._sparkMats[color];
  }

  _spawnImpact(attacker, target, kind, blocked) {
    const colors = blocked ? ['#9edff2', '#d6effa'] : kind === 'special' ? ['#ff7c54', '#ffd46b', '#ffecb0', '#b668ff'] : ['#ffe98f', '#ffc257', '#fff1c5'];
    const n = kind === 'special' ? 26 : kind === 'heavy' ? 14 : 9;
    const x = (attacker.x + target.x) * 0.5 + (attacker.idx === 0 ? 0.35 : -0.35);
    const y = 0.72 + target.y + 0.25;
    for (let i = 0; i < n; i++) {
      const mat = this._sparkMat(colors[i % colors.length]);
      const sp = new THREE.Sprite(mat);
      sp.position.set(x + (Math.random() - 0.5) * 0.18, y + (Math.random() - 0.5) * 0.2, 0.62);
      sp.scale.setScalar(0.06 + Math.random() * (kind === 'special' ? 0.2 : 0.1));
      this.fxGroup.add(sp);
      const ang = Math.random() * Math.PI * 2;
      const speed = 0.8 + Math.random() * (kind === 'special' ? 3.8 : 2.4);
      this._particles.push({
        sprite: sp,
        vx: Math.cos(ang) * speed + (attacker.idx === 0 ? 0.8 : -0.8),
        vy: 0.9 + Math.random() * 2.5,
        vz: 0,
        life: 0.32 + Math.random() * 0.2,
        maxLife: 0.5,
        gravity: 4.5,
      });
    }
    if (kind === 'special') {
      this.shake = Math.max(this.shake, 0.65);
    }
  }

  _updateParticles(dt) {
    for (let i = this._particles.length - 1; i >= 0; i--) {
      const p = this._particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.fxGroup.remove(p.sprite);
        this._particles.splice(i, 1);
        continue;
      }
      p.vy -= (p.gravity || 0) * dt;
      p.sprite.position.x += p.vx * dt;
      p.sprite.position.y += p.vy * dt;
      p.sprite.position.z += p.vz * dt;
      const k = Math.max(0, p.life / p.maxLife);
      p.sprite.material.opacity = 0.95; // shared materials are kept bright; sprites vanish by scale
      if (k < 0.35) p.sprite.scale.multiplyScalar(0.82);
    }
  }

  _finishMatch() {
    if (this.phase === 'matchOver') return;
    this.phase = 'matchOver';
    this.phaseT = 0;
    this.summaryShown = true;
    const playerWon = this.wins[0] > this.wins[1];
    this.bannerEl.classList.remove('show');
    if (playerWon) {
      this.matchReward = 150;
      this.game.addVibe(this.matchReward);
      this.game.save();
      this.game.audio.sfx('win');
    } else {
      this.matchReward = 0;
      this.game.audio.sfx('lose');
    }
    const flawless = playerWon && this.fighters[0].hp >= this.fighters[0].maxHp;
    this.summaryEl.hidden = false;
    this.summaryEl.innerHTML = [
      '<div class="dn-summary-back"></div>',
      '<div class="dn-summary-card">',
      '  <div class="dn-summary-kicker">ДИНОЗАВРОВЫЕ БОИ · ФИНАЛ ТУРНИРА</div>',
      `  <div class="dn-summary-emblem">${playerWon ? '🦖' : '🦕'}</div>`,
      `  <h2>${playerWon ? (flawless ? 'БЕЗУПРЕЧНАЯ ПОБЕДА!' : 'ПОБЕДА!') : 'ПОРАЖЕНИЕ'}</h2>`,
      `  <p class="dn-summary-lead">${playerWon ? `Две детские руки, две фигурки — и ${this.leftDef.name} разобрал ${this.rightDef.name === 'Спинозавр' ? 'Спинозавра' : this.rightDef.name} по косточкам! Счёт раундов ${this.wins[0]} : ${this.wins[1]}.` : `${this.rightDef.name} оказался крепче. Счёт раундов ${this.wins[0]} : ${this.wins[1]} — попробуй ещё раз, детские руки всё поправят!`}</p>`,
      '  <div class="dn-summary-stats">',
      `    <div><b>${this.wins[0]}</b><span>раундов взято</span></div>`,
      `    <div><b>${this.hitsLanded}</b><span>точных ударов</span></div>`,
      `    <div><b>${this.bestCombo}</b><span>лучшее комбо</span></div>`,
      `    <div><b>${this.matchReward ? '+' + this.matchReward : '0'}</b><span>вайба</span></div>`,
      '  </div>',
      '  <div class="dn-summary-actions">',
      '    <button type="button" class="dn-btn dn-btn-again" data-dn-again>ЕЩЁ РАЗ <kbd>R</kbd></button>',
      '    <button type="button" class="dn-btn dn-btn-exit" data-dn-exit-summary>НА ЛУГОВУЮ <kbd>Esc</kbd></button>',
      '  </div>',
      '</div>',
    ].join('\n');
    this.summaryEl.querySelector('[data-dn-again]')?.addEventListener('click', () => this._restartMatch());
    this.summaryEl.querySelector('[data-dn-exit-summary]')?.addEventListener('click', () => this.close());
    this._updateHud();
  }

  _restartMatch() {
    this.wins = [0, 0];
    this.round = 1;
    this.bestCombo = 0;
    this.hitsLanded = 0;
    this.specialsLanded = 0;
    this.matchReward = 0;
    this.summaryShown = false;
    this.summaryEl.hidden = true;
    this.summaryEl.innerHTML = '';
    this._startRound(1);
    this.game.audio.sfx('bell');
  }

  update(dt) {
    dt = Math.min(dt, 0.05);
    this.elapsed += dt;
    this.shake = Math.max(0, this.shake - dt * 2.4);
    if (this.bannerT > 0) {
      this.bannerT -= dt;
      if (this.bannerT <= 0) this.bannerEl.classList.remove('show');
    }
    if (this.feedT > 0) {
      this.feedT -= dt;
      if (this.feedT <= 0) this.feedEl.classList.remove('show');
    }
    if (this.comboT > 0) {
      this.comboT -= dt;
      if (this.comboT <= 0) this.combo = 0;
    }
    this._updateParticles(dt);
    this._updateTorches();
    if (!this.fighters) {
      // first update can arrive before the HUD; fighters are created below
    }

    if (this.phase === 'announce') {
      this.phaseT += dt;
      if (this.phaseT >= 1.25) {
        this.phase = 'fight';
        this.phaseT = 0;
        this._setBanner('FIGHT!', 'БЕЙ! УКЛОНЯЙСЯ! ДАВИ!', 0.7);
      }
    } else if (this.phase === 'fight') {
      this.timer = Math.max(0, this.timer - dt);
      const left = this.fighters[0];
      const right = this.fighters[1];
      this._updateFighter(left, right, dt);
      if (this.phase === 'fight') this._updateFighter(right, left, dt);
      if (this.phase !== 'fight') {
        // round ended inside an attack; HUD is already handled by finishRound
      } else if (this.timer <= 0) {
        const winner = left.hp >= right.hp ? 0 : 1;
        this.koLoser = 1 - winner;
        this.koMove = null;
        this._finishRound(winner, 'time');
      }
    } else if (this.phase === 'ko') {
      this.phaseT += dt;
      this._updateFighterPhysicsOnly(this.fighters[0], dt);
      this._updateFighterPhysicsOnly(this.fighters[1], dt);
      if (this.phaseT >= 1.95) {
        if (this.wins[0] >= 2 || this.wins[1] >= 2) this._finishMatch();
        else this._startRound(this.round + 1);
      }
    }
    this._syncFighters();
    this._updateHud();
  }

  _updateFighterPhysicsOnly(f, dt) {
    f.hitT = Math.max(0, f.hitT - dt);
    if (!f.onGround || f.y > 0) {
      f.vy -= 15.5 * dt;
      f.y += f.vy * dt;
      if (f.y <= 0) { f.y = 0; f.vy = 0; f.onGround = true; }
    }
  }

  _updateTorches() {
    if (!this.torches) return;
    for (const t of this.torches) {
      const flicker = 0.86 + Math.sin(this.elapsed * 9 + t.phase) * 0.1 + Math.sin(this.elapsed * 17 + t.phase * 2) * 0.05;
      t.flame.scale.set(0.85 + flicker * 0.15, flicker * 1.25, 0.85 + flicker * 0.15);
      t.flame.rotation.z = Math.sin(this.elapsed * 6 + t.phase) * 0.12;
      t.light.intensity = 8 + flicker * 3;
    }
  }

  _syncFighters() {
    if (!this.fighters) return;
    for (const f of this.fighters) {
      let lunge = 0;
      let lean = Math.sin(this.elapsed * 2.1 + f.idx) * 0.012;
      if (f.action) {
        const p = Math.min(1, f.actionT / f.actionDur);
        const m = MOVES[f.actionKind];
        lunge = Math.sin(Math.PI * p) * (m ? m.lunge : 0);
        lean += Math.sin(Math.PI * p) * 0.23;
      }
      if (f.stun > 0) lean -= 0.05;
      const bob = f.onGround ? Math.sin(this.elapsed * 3.1 + f.idx * 1.7) * 0.012 : 0;
      const dir = f.idx === 0 ? 1 : -1;
      f.actor.position.set(f.x + dir * lunge, f.y + bob, 0);
      let rx = f.side * lean;
      if (this.phase === 'ko' && this.koLoser === f.idx) {
        const fall = Math.min(1, this.phaseT / 0.45);
        rx = f.side * -0.62 * fall;
        f.actor.position.y = f.y + 0.03 + Math.sin(Math.PI * fall) * 0.1;
      }
      if (this.phase === 'matchOver') {
        f.actor.rotation.z = f.side * Math.sin(this.elapsed * 2 + f.idx) * 0.02;
      } else {
        f.actor.rotation.z = rx;
      }
      f.actor.rotation.x = 0;
      f.actor.rotation.y = 0;
      f.actor.scale.setScalar(1 + (f.hitFlash > 0 ? 0.045 : 0));
    }
  }

  _updateHud() {
    if (!this.hpLeft) return;
    const l = this.fighters[0];
    const r = this.fighters[1];
    if (!l || !r) return;
    this.hpLeft.style.width = `${Math.max(0, (l.hp / l.maxHp) * 100)}%`;
    this.hpRight.style.width = `${Math.max(0, (r.hp / r.maxHp) * 100)}%`;
    this.timerEl.textContent = String(Math.ceil(this.timer));
    this.rageFill.style.width = `${Math.min(100, l.rage)}%`;
    this.rageFill.classList.toggle('full', l.rage >= RAGE_MAX);
    this.rageHint.textContent = l.rage >= RAGE_MAX ? 'L — ЯРОСТЬ ГОТОВА! ЖМИ!' : 'L — ярость, когда шкала полна';
    this.pipsLeft.forEach((p, i) => p.classList.toggle('won', i < this.wins[0]));
    this.pipsRight.forEach((p, i) => p.classList.toggle('won', i < this.wins[1]));
    this.comboEl.textContent = this.combo >= 2 && this.phase === 'fight' ? `${this.combo} УДАРА ПОДРЯД!` : '';
    this.comboEl.classList.toggle('show', this.combo >= 2 && this.phase === 'fight');
  }

  getCamera() {
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    const portrait = aspect < 0.85;
    const pos = new THREE.Vector3(0, portrait ? 2.7 : 1.95, portrait ? 11.4 : 7.65);
    const target = new THREE.Vector3(0, portrait ? 1.0 : 0.95, 0);
    if (this.shake > 0) {
      pos.x += Math.sin(this.elapsed * 87) * this.shake * 0.17;
      pos.y += Math.cos(this.elapsed * 71) * this.shake * 0.11;
      target.x += Math.sin(this.elapsed * 87) * this.shake * 0.05;
    }
    return { pos, target, fov: portrait ? 44 : 38 };
  }

  dispose() {
    const g = this.game;
    if (this.stageRoot) g.scene.remove(this.stageRoot);
    for (const p of this._particles || []) this.fxGroup?.remove(p.sprite);
    for (const m of this._ownMats || []) m.dispose?.();
    for (const t of this._textures || []) t.dispose?.();
    this._particles = [];
    this._ownMats = new Set();
    this._textures = new Set();
    this.stageRoot = null;
    if (this._savedStage) {
      g.world.group.visible = this._savedStage.worldVisible;
      g.characters.forEach((c, i) => { c.root.visible = this._savedStage.chars[i] ?? true; });
      g.scene.background = this._savedStage.background;
      g.scene.fog = this._savedStage.fog;
      for (const item of this._savedStage.lights) item.l.visible = item.visible;
      this._savedStage = null;
    }
    super.dispose();
  }
}
