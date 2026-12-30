import * as THREE from 'three';
import { MiniBase } from './minigames.js';
import { DINO_DEFS, makeDino } from './items.js';
import { G } from './utils.js';
import { stdMat } from './characters.js';
import { makeCanvas, softDotTexture } from './textures.js';

// «Динозавровые бои» — a side-view toy fighting game in the spirit of the
// 90s tournament fighters. Two original dino figurines are gripped by two
// children's hands; the whole figure is the fighter, as if kids are playing.
const FIGHT_HALF = 2.15;
const MIN_GAP = 0.82;
const STAGE_SCALE = 0.36;
const VIEW_WIDTH = 1.95;
// The bench near the start of Lugovaya, on the right side of the street (house #3 side).
const BENCH = { x: 8.85, z: 70.3, ry: -Math.PI / 2, seatY: 0.51 };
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
  // A child's hand only: palm, fingers, thumb and a short wrist — no forearm or sleeve.
  // The hand enters from the outer edge of its fighter, grips the dinosaur around the
  // torso, and is mirrored for the left side. Local +X is the outer (screen) side.
  const hand = new THREE.Group();
  hand.name = side < 0 ? 'child-hand-left' : 'child-hand-right';
  hand.scale.x = side;
  hand.userData = { holds: 'torso', pose: 'palm-to-wrist', side };
  const skin = stdMat('#efc19a', { rough: 0.56 });
  const skinWarm = stdMat('#dfad86', { rough: 0.64 });
  const skinCrease = stdMat('#c99370', { rough: 0.72 });
  const nail = stdMat('#f8ddc6', { rough: 0.38 });

  // short wrist ending just before the screen edge — no forearm, no sleeve
  tubeBetween(hand, [0.42, 0.665, 0.045], [0.93, 0.685, 0.022], 0.083, 0.105, skin);
  add(hand, G.sphere(0.105, 18, 12), skin, 0.93, 0.685, 0.022, { scale: [0.7, 0.9, 0.96] });
  // back of the palm with a soft heel pad and a rounded knuckle ridge
  add(hand, G.sphere(0.215, 22, 16), skin, 0.35, 0.66, 0.04, { scale: [0.82, 1.12, 0.72] });
  add(hand, G.sphere(0.14, 18, 12), skinWarm, 0.39, 0.55, 0.095, { scale: [0.7, 0.82, 0.63] });
  add(hand, G.sphere(0.12, 16, 11), skinWarm, 0.35, 0.785, 0.078, { scale: [0.84, 0.6, 0.62] });

  const addFinger = (points, radii) => {
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i], b = points[i + 1];
      tubeBetween(hand, a, b, radii[i + 1], radii[i], skin);
      add(hand, G.sphere(radii[i + 1] * 1.06, 14, 10), skin, b[0], b[1], b[2]);
    }
    const tip = points[points.length - 1];
    const prev = points[points.length - 2];
    const dir = new THREE.Vector3(tip[0] - prev[0], tip[1] - prev[1], tip[2] - prev[2]).normalize();
    add(hand, G.sphere(0.034, 12, 8), nail, tip[0] + dir.x * 0.018, tip[1] + dir.y * 0.018, tip[2] + 0.034, { scale: [1.05, 0.76, 0.32] });
    add(hand, G.sphere(0.037, 10, 7), skinCrease, prev[0] + 0.012, prev[1] - 0.028, prev[2] + 0.022, { scale: [1.25, 0.35, 0.55] });
  };
  // index → little finger, each curling from the side around the front of the torso
  const fingers = [0.825, 0.737, 0.649, 0.561];
  fingers.forEach((y, i) => {
    const x = 0.37 - Math.abs(i - 1.3) * 0.012;
    addFinger([
      [x, y, 0.07],
      [x - 0.11, y + 0.005, 0.17],
      [x - 0.29, y - 0.004, 0.245],
      [x - 0.43, y - 0.022, 0.17],
    ], [0.051, 0.046, 0.041, 0.035]);
    add(hand, G.sphere(0.055, 14, 10), skinWarm, x - 0.02, y + 0.015, 0.115, { scale: [0.86, 0.78, 0.72] });
  });
  // thumb wraps over the top of the torso and locks the grip
  addFinger([
    [0.34, 0.795, 0.13],
    [0.225, 0.865, 0.21],
    [0.075, 0.845, 0.25],
    [-0.025, 0.795, 0.185],
  ], [0.06, 0.055, 0.046, 0.038]);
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
    // Snap straight to the bench view so the very first ROUND 1 frame is already composed.
    const cam = this.getCamera();
    this.game.camera.position.copy(cam.pos);
    this.game.camera.fov = cam.fov;
    this.game.camera.updateProjectionMatrix();
    this.game.camera.lookAt(cam.target);
    this.game.cam.look.copy(cam.target);
    this.game.cam.fov = cam.fov;
    this._bindControls();
    this._startRound(1);
    this.game.audio.sfx('bell');
  }

  _setupStage() {
    const g = this.game;
    // The real Lugovaya street stays visible — the bout takes place on a street bench.
    this._savedStage = { chars: g.characters.map((c) => c.root.visible) };
    g.characters.forEach((c) => { c.root.visible = false; });
    this.stageRoot = new THREE.Group();
    this.stageRoot.name = 'dino-battles-stage';
    this.stageRoot.position.set(BENCH.x, BENCH.seatY, BENCH.z);
    this.stageRoot.rotation.y = BENCH.ry;
    this.stageRoot.scale.setScalar(STAGE_SCALE);
    g.scene.add(this.stageRoot);
    this.stageRoot.updateMatrixWorld(true);
    this.fxGroup = new THREE.Group();
    this.stageRoot.add(this.fxGroup);
    this.torches = [];
    this._buildArena();
  }

  _buildArena() {
    // Everything around the bench (street, houses, fence, sky) is the actual village.
    // We only chalk a little tournament ring onto the bench seat and add tiny toy blocks.
    const root = this.stageRoot;
    const ringTex = canvasTex(512, 256, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(255, 237, 190, 0.9)';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.ellipse(w / 2, h / 2, w / 2 - 24, h / 2 - 22, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(254, 212, 130, 0.55)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(w / 2, h / 2, w / 2 - 47, h / 2 - 45, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 247, 219, 0.7)';
      ctx.font = '700 25px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('ДИНО · БОИ', w / 2, h / 2 + 9);
    });
    this._textures.add(ringTex);
    const ringMat = new THREE.MeshBasicMaterial({ map: ringTex, transparent: true, depthWrite: false, toneMapped: false, opacity: 0.82 });
    this._ownMats.add(ringMat);
    add(root, G.plane(4.8, 1.0), ringMat, 0, 0.012, 0.02, { rx: -Math.PI / 2, cast: false, receive: false });
    // a couple of toy blocks lying at the ends of the bench
    add(root, G.box(0.36, 0.36, 0.36), stdMat('#3d7a62', { rough: 0.85 }), -2.52, 0.18, 0.01, { ry: 0.2 });
    add(root, G.box(0.28, 0.28, 0.28), stdMat('#b64c3c', { rough: 0.85 }), -2.45, 0.5, -0.09, { ry: -0.2 });
    add(root, G.box(0.22, 0.22, 0.22), stdMat('#d9ac4e', { rough: 0.8 }), 2.5, 0.11, 0.04, { ry: 0.1 });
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
      x: idx === 0 ? -1.85 : 1.85,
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
      f.x = f.idx === 0 ? -1.85 : 1.85;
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
    const fov = 38;
    const halfTan = Math.tan((fov * Math.PI) / 360);
    // Keep the same world-space view width on any screen: the bench fills the frame,
    // the street and houses stay behind it, and the wrists reach the screen edges.
    const worldDist = VIEW_WIDTH / 2 / (halfTan * Math.max(0.35, aspect));
    const localDist = worldDist / STAGE_SCALE;
    const camLocal = new THREE.Vector3(0, 1.42, localDist);
    const targetLocal = new THREE.Vector3(0, 0.89, 0.02);
    if (this.shake > 0) {
      camLocal.x += Math.sin(this.elapsed * 87) * this.shake * 0.55;
      camLocal.y += Math.cos(this.elapsed * 71) * this.shake * 0.35;
      targetLocal.x += Math.sin(this.elapsed * 87) * this.shake * 0.12;
    }
    const pos = this.stageRoot.localToWorld(camLocal);
    const target = this.stageRoot.localToWorld(targetLocal);
    return { pos, target, fov };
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
      g.characters.forEach((c, i) => { c.root.visible = this._savedStage.chars[i] ?? true; });
      this._savedStage = null;
    }
    super.dispose();
  }
}
