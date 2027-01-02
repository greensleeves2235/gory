import * as THREE from 'three';
import { MiniBase } from './minigames.js';
import { clamp, G } from './utils.js';
import { DERBY } from './derbyData.js';
import { softDotTexture } from './textures.js';

// Village GT: all four Lugovaya boys wear the same green jersey with white hoops,
// green shorts and light socks (even goalkeeper Колян — he keeps only his cap).
const GORY_KIT = { shirt: '#2d9554', shirt2: '#f6f3e7', shorts: '#286342', socks: '#ede7d6', striped: true };
// Baburino: everyone in a red jersey and white shorts, red socks.
const BAB_KIT = { shirt: '#b5222b', shirt2: '#f4efe2', shorts: '#f4efe2', socks: '#b5222b' };
const GORY_DEFS = [
  { name: 'Колян', role: 'gk', skin: '#e8b892', hair: '#b9603a', scale: 0.96, hat: 'cap', ...GORY_KIT },
  { name: 'Тоха', role: 'def', skin: '#dca982', hair: '#2d2722', scale: 1.09, ...GORY_KIT },
  { name: 'Юрец', role: 'mid', skin: '#e7b38d', hair: '#dcc185', scale: 0.95, ...GORY_KIT },
  { name: 'Вантей', role: 'fwd', skin: '#e6b48e', hair: '#d6b276', scale: 1.0, ...GORY_KIT },
];
const BAB_DEFS = [
  { name: 'Семён', role: 'gk', skin: '#d8a67e', hair: '#5b4330', scale: 1.06, hat: 'cap', ...BAB_KIT },
  { name: 'Прохор', role: 'def', skin: '#c9956e', hair: '#8e7b63', scale: 1.1, hat: 'flat', ...BAB_KIT },
  { name: 'Дёма', role: 'mid', skin: '#e0b18c', hair: '#3a2a20', scale: 0.93, hat: 'cap', ...BAB_KIT },
  { name: 'Кузя', role: 'fwd', skin: '#d2a07a', hair: '#b0723f', scale: 1.0, ...BAB_KIT },
];
const GORY_HOME = [[-9.05, 0], [-6.1, 1.9], [-3.5, -1.5], [-1.3, 0.8]];
const BAB_HOME = [[9.05, 0], [6.1, -1.9], [3.5, 1.5], [1.3, -0.8]];

function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function makeNameSprite(name, team) {
  const gory = team === 0;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');
  // Team-coloured name pill: green-white for Gory, red-white for Baburino.
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,.45)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 4;
  ctx.fillStyle = gory ? 'rgba(18, 68, 39, .96)' : 'rgba(148, 23, 29, .97)';
  roundRectPath(ctx, 7, 11, 498, 106, 31);
  ctx.fill();
  ctx.restore();
  ctx.lineWidth = 7;
  ctx.strokeStyle = gory ? '#f8f5e9' : '#fff4e8';
  roundRectPath(ctx, 7, 11, 498, 106, 31);
  ctx.stroke();
  ctx.lineWidth = 2;
  ctx.strokeStyle = gory ? 'rgba(137, 224, 157, .85)' : 'rgba(255, 201, 185, .85)';
  roundRectPath(ctx, 18, 23, 476, 82, 21);
  ctx.stroke();
  ctx.fillStyle = gory ? '#8edc9d' : '#ffd7c9';
  for (const x of [45, 467]) {
    ctx.beginPath();
    ctx.arc(x, 64, 7, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.font = '900 58px "Arial", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 8;
  ctx.strokeStyle = gory ? 'rgba(7, 36, 20, .8)' : 'rgba(60, 5, 8, .75)';
  ctx.strokeText(name, 256, 67);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(name, 256, 67);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.5, 0.375, 1);
  return { sprite, tex, mat };
}

function makeDerbyPlayer(def, team, idx) {
  const g = new THREE.Group();
  g.name = `derby-${team}-${idx}`;
  const rig = new THREE.Group();
  g.add(rig);
  const mats = [];
  const M = (color, rough = 0.86, metal = 0) => {
    const m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
    mats.push(m);
    return m;
  };
  const shirt = M(def.shirt);
  const shirt2 = M(def.shirt2);
  const shorts = M(def.shorts, 0.88);
  const socks = M(def.socks, 0.86);
  const skin = M(def.skin, 0.8);
  const hair = M(def.hair, 0.94);
  const boot = M('#211f1c', 0.72);
  const white = M('#f4eedf', 0.7);
  const dark = M('#1c1e20', 0.7);
  const part = (geo, mat, x, y, z, op = {}) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    if (op.scale) m.scale.set(op.scale[0], op.scale[1], op.scale[2]);
    if (op.rx) m.rotation.x = op.rx;
    if (op.ry) m.rotation.y = op.ry;
    if (op.rz) m.rotation.z = op.rz;
    m.castShadow = true;
    m.receiveShadow = false;
    rig.add(m);
    return m;
  };
  // shorts, legs, boots
  part(G.box(0.46, 0.22, 0.33), shorts, 0, 0.67, 0);
  part(G.box(0.48, 0.055, 0.35), shirt2, 0, 0.76, 0);
  for (const s of [-1, 1]) {
    part(G.cyl(0.085, 0.105, 0.38, 8), socks, s * 0.135, 0.42, 0);
    part(G.box(0.16, 0.1, 0.3), boot, s * 0.135, 0.09, 0.055);
    part(G.box(0.145, 0.045, 0.11), white, s * 0.135, 0.135, 0.185);
  }
  // torso, optional stripes, hem and shoulders
  part(G.cyl(0.255, 0.3, 0.5, 14), shirt, 0, 0.98, 0);
  if (def.striped) {
    for (const y of [0.84, 0.98, 1.12]) part(G.cyl(0.27, 0.305, 0.066, 14), shirt2, 0, y, 0);
  }
  part(G.torus(0.287, 0.035, 6, 16), shirt2, 0, 0.79, 0, { rx: Math.PI / 2 });
  for (const s of [-1, 1]) {
    part(G.sphere(0.16, 10, 8), shirt, s * 0.29, 1.16, 0, { scale: [1.05, 0.82, 1.05] });
    part(G.cyl(0.065, 0.085, 0.34, 8), shirt, s * 0.43, 1.0, 0, { rz: s * 0.14 });
    part(G.sphere(0.067, 8, 6), skin, s * 0.47, 0.8, 0);
  }
  part(G.cyl(0.1, 0.11, 0.1, 10), skin, 0, 1.24, 0);
  part(G.sphere(0.17, 14, 10), skin, 0, 1.43, 0, { scale: [0.95, 1.03, 1] });
  part(G.sphere(0.178, 14, 8), hair, 0, 1.5, -0.03, { scale: [1, 0.68, 1.03] });
  for (const s of [-1, 1]) part(G.sphere(0.02, 6, 5), dark, s * 0.06, 1.44, 0.148);
  part(G.sphere(0.03, 7, 5), skin, 0, 1.4, 0.17);
  if (def.hat === 'cap') {
    part(G.sphere(0.18, 12, 6), shirt2, 0, 1.53, 0, { scale: [1, 0.62, 1.03] });
    part(G.box(0.24, 0.035, 0.18), shirt2, 0, 1.515, 0.16, { rx: -0.08 });
  } else if (def.hat === 'flat') {
    part(G.cyl(0.2, 0.2, 0.08, 14), shirt2, 0, 1.55, 0);
    part(G.box(0.33, 0.035, 0.2), shirt2, 0, 1.53, 0.16);
  }
  if (def.name === 'Вантей') part(G.torus(0.09, 0.025, 5, 12), shirt2, 0.43, 1.11, 0);
  rig.scale.setScalar(def.scale || 1);
  const { sprite, tex, mat } = makeNameSprite(def.name, team);
  sprite.position.set(0, 2.3, 0);
  g.add(sprite);
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.56, 0.055, 6, 26),
    new THREE.MeshBasicMaterial({ color: '#ffe17a', transparent: true, opacity: 0.95, depthWrite: false }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.035;
  ring.visible = false;
  g.add(ring);
  mats.push(ring.material);
  g.userData = { rig, mats, sprite, tex, mat, ring, kit: { team, shirt, shirt2, shorts, socks, striped: Boolean(def.striped), role: def.role } };
  return g;
}

export class DerbyMini extends MiniBase {
  constructor(game) {
    super(game, 'derby');
    this.game = game;
    this.progress = game.progress;
    this.halfL = DERBY.halfL;
    this.halfW = DERBY.halfW;
    this.goalHalf = DERBY.goalHalf;
    this.players = [];
    this.scores = [0, 0];
    this.stats = { shots: 0, passes: 0, lobs: 0, hardTackles: 0, standingTackles: 0, knockOns: 0, saves: 0 };
    this.elapsed = 0;
    this.freeze = 0;
    this.celebration = 0;
    this.conceded = 0;
    this.phase = 'play';
    this.finished = false;
    this.won = false;
    this.flashT = 0;
    this.shake = 0;
    this.activeIdx = 3;
    this.keys = new Set();
    this.touchDir = { up: false, down: false, left: false, right: false };
    this.touchSprint = false;
    this.sprintRest = false;
    this.portrait = false;
    this.lastInput = { wx: 0, wz: 0 };
    this.fx = [];
    this._nameMats = [];
    this._nameTextures = [];
    this._savedVisible = game.characters.map((c) => c.root.visible);
    game.characters.forEach((c) => {
      c.root.visible = false;
    });
    // the eight players
    [GORY_DEFS, BAB_DEFS].forEach((defs, team) => {
      defs.forEach((def, idx) => {
        const group = makeDerbyPlayer(def, team, idx);
        game.scene.add(group);
        this._nameMats.push(group.userData.mat);
        this._nameTextures.push(group.userData.tex);
        const home = (team === 0 ? GORY_HOME : BAB_HOME)[idx];
        this.players.push({
          id: team * 10 + idx,
          team,
          idx,
          name: def.name,
          role: def.role,
          isGK: def.role === 'gk',
          group,
          rig: group.userData.rig,
          ring: group.userData.ring,
          homeX: home[0],
          homeZ: home[1],
          x: home[0],
          z: home[1],
          vx: 0,
          vy: 0,
          vz: 0,
          yaw: team === 0 ? Math.PI / 2 : -Math.PI / 2,
          down: 0,
          slide: null,
          tackleCd: 0,
          kickCd: 0,
          aiTimer: 0,
          kickAnim: 0,
          defendCd: 0,
          defendAnim: 0,
          stamina: 100,
        });
      });
    });
    // the ball
    this.ballGroup = new THREE.Group();
    const ballMat = new THREE.MeshStandardMaterial({ color: '#f3f0e6', roughness: 0.55 });
    const darkMat = new THREE.MeshStandardMaterial({ color: '#232425', roughness: 0.6 });
    const ballMesh = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), ballMat);
    ballMesh.castShadow = true;
    this.ballGroup.add(ballMesh);
    for (const p of [[0.02, 0.13, 0.09], [-0.09, 0.12, -0.02], [0.09, 0.12, -0.04], [0, 0.11, -0.13]]) {
      const spot = new THREE.Mesh(new THREE.SphereGeometry(0.045, 7, 5), darkMat);
      spot.position.set(p[0], p[1], p[2]);
      spot.scale.set(1, 0.55, 1);
      this.ballGroup.add(spot);
    }
    this.ballShadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.16, 16),
      new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.24, depthWrite: false }),
    );
    this.ballShadow.rotation.x = -Math.PI / 2;
    this.ballShadow.position.y = -0.15;
    this.ballGroup.add(this.ballShadow);
    game.scene.add(this.ballGroup);
    this.ballMats = [ballMat, darkMat, this.ballShadow.material];
    this.ball = { x: 0, z: 0, h: 0, vx: 0, vz: 0, owner: null, pickupLock: 0, lastKicker: null, loftT: 0, loftDur: 0, loftH: 1.2 };
    this.el.innerHTML = [
      '<div class="db-hud">',
      '  <div class="db-top">',
      '    <div class="db-team db-gory"><span class="db-crest">ГО</span><div><small>село</small><b>ГОРЫ</b></div></div>',
      '    <div class="db-score"><b id="db-sg">0</b><i>:</i><b id="db-sb">0</b><small>до 5 голов</small></div>',
      '    <div class="db-team db-bab"><div><small>деревня</small><b>БАБУРИНО</b></div><span class="db-crest">БУ</span></div>',
      '  </div>',
      '  <div class="db-sub"><span id="db-clock">0:00</span><em>•</em><span>ДЕРБИ ЛУГОВОЙ</span><span class="db-stamina" title="Запас сил на ускорение"><b>БЕГ</b><i><em id="db-stamina"></em></i></span><em>•</em><span class="db-judge">судья, не свисти!</span></div>',
      '  <div class="db-flash" id="db-flash" aria-live="polite"></div>',
      '  <div class="db-feed" id="db-feed">Дерби Луговой! Село ГорЫ против деревни Бабурино — до пяти голов!</div>',
      '  <div class="db-help"><b>← ↑ ↓ →</b> — бег · <b>W</b> — ускорение · <b>S</b> — пас / смена игрока · <b>D</b> — удар / отбор · <b>A</b> — навес / подкат · <b>Q</b> — проброс · <b>Esc</b> — уйти</div>',
      '  <div class="db-touch">',
      '    <div class="db-dpad">',
      '      <button type="button" data-db-dir="up" class="db-up" aria-label="Вверх">▲</button>',
      '      <button type="button" data-db-dir="left" class="db-left" aria-label="Влево">◀</button>',
      '      <button type="button" data-db-dir="down" class="db-down" aria-label="Вниз">▼</button>',
      '      <button type="button" data-db-dir="right" class="db-right" aria-label="Вправо">▶</button>',
      '    </div>',
      '    <div class="db-btns">',
      '      <button type="button" data-db-act="pass" class="db-pass">ПАС</button>',
      '      <button type="button" data-db-act="sprint" class="db-sprint">БЕГ</button>',
      '      <button type="button" data-db-act="a" class="db-slide">ПОДКАТ</button>',
      '      <button type="button" data-db-act="d" class="db-kick">УДАР</button>',
      '    </div>',
      '  </div>',
      '  <button class="db-close" type="button" data-db-close>выйти <kbd>Esc</kbd></button>',
      '  <div class="fb-summary db-summary" id="db-summary" hidden></div>',
      '</div>',
    ].join('\n');
    this.sgEl = this.el.querySelector('#db-sg');
    this.sbEl = this.el.querySelector('#db-sb');
    this.clockEl = this.el.querySelector('#db-clock');
    this.flashEl = this.el.querySelector('#db-flash');
    this.feedEl = this.el.querySelector('#db-feed');
    this.summaryEl = this.el.querySelector('#db-summary');
    this.staminaEl = this.el.querySelector('#db-stamina');
    this.aBtn = this.el.querySelector('[data-db-act="a"]');
    this.dBtn = this.el.querySelector('[data-db-act="d"]');
    this._buttonMode = '';
    this._staminaShown = -1;
    this.el.querySelector('[data-db-close]')?.addEventListener('click', () => this.close());
    this.summaryEl.addEventListener('click', (e) => {
      if (e.target.closest('[data-db-again]')) this.restart();
      else if (e.target.closest('[data-db-done]')) this.close();
    });
    this.bindTouchControls();
    this.setupMatch();
  }

  bindTouchControls() {
    this.el.querySelectorAll('[data-db-dir]').forEach((btn) => {
      const dir = btn.dataset.dbDir;
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        try { btn.setPointerCapture(e.pointerId); } catch {}
        this.touchDir[dir] = true;
        btn.classList.add('held');
      });
      const release = () => {
        this.touchDir[dir] = false;
        btn.classList.remove('held');
      };
      btn.addEventListener('pointerup', release);
      btn.addEventListener('pointercancel', release);
      btn.addEventListener('lostpointercapture', release);
      btn.addEventListener('contextmenu', (e) => e.preventDefault());
    });
    this.el.querySelectorAll('[data-db-act]').forEach((btn) => {
      const act = btn.dataset.dbAct;
      const release = () => {
        btn.classList.remove('held');
        if (act === 'sprint') this.touchSprint = false;
      };
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        try { btn.setPointerCapture(e.pointerId); } catch {}
        btn.classList.add('held');
        if (act === 'sprint') this.touchSprint = true;
        else if (act === 'pass') this.tryPass();
        else if (act === 'd') this.tryD();
        else if (act === 'a') this.tryA();
      });
      btn.addEventListener('pointerup', release);
      btn.addEventListener('pointercancel', release);
      btn.addEventListener('pointerleave', release);
      btn.addEventListener('lostpointercapture', release);
      btn.addEventListener('contextmenu', (e) => e.preventDefault());
    });
  }

  setupMatch() {
    this.scores = [0, 0];
    this.stats = { shots: 0, passes: 0, lobs: 0, hardTackles: 0, standingTackles: 0, knockOns: 0, saves: 0 };
    this.elapsed = 0;
    this.conceded = 0;
    this.phase = 'play';
    this.finished = false;
    this.won = false;
    this.flashT = 0;
    this.shake = 0;
    this.keys.clear();
    this.touchDir = { up: false, down: false, left: false, right: false };
    this.touchSprint = false;
    this.sprintRest = false;
    this.el.classList.remove('done');
    this.flashEl.classList.remove('show');
    this.summaryEl.hidden = true;
    this.summaryEl.innerHTML = '';
    this.clearFx();
    this.resetKickoff(0);
    this.updateHud();
    this.game.audio.sfx('whistle');
    this.game.audio.sfx('crowd');
    this.showFlash('ДЕРБИ ЛУГОВОЙ!', 'derby');
    this.setFeed('Дерби Луговой! Село ГорЫ против деревни Бабурино — до пяти голов!');
  }

  resetKickoff(kickTeam = 0) {
    this.celebration = 0;
    this.freeze = 0.6;
    this.ball.owner = null;
    this.ball.vx = 0;
    this.ball.vz = 0;
    this.ball.pickupLock = 0;
    this.ball.lastKicker = null;
    this.ball.h = 0;
    this.ball.loftT = 0;
    this.ball.loftDur = 0;
    for (const p of this.players) {
      p.x = p.homeX;
      p.z = p.homeZ;
      p.vx = 0;
      p.vz = 0;
      p.down = 0;
      p.slide = null;
      p.tackleCd = 2.0;
      p.kickCd = 0;
      p.aiTimer = 0;
      p.kickAnim = 0;
      p.defendCd = 0;
      p.defendAnim = 0;
      p.stamina = 100;
      p.yaw = p.team === 0 ? Math.PI / 2 : -Math.PI / 2;
    }
    const kicker = this.players.find((p) => p.team === kickTeam && p.role === 'fwd');
    kicker.x = kickTeam === 0 ? -0.55 : 0.55;
    kicker.z = kickTeam === 0 ? 0.3 : -0.3;
    kicker.yaw = kickTeam === 0 ? Math.PI / 2 : -Math.PI / 2;
    this.ball.owner = kicker;
    const b = this.ball;
    b.x = kicker.x + Math.sin(kicker.yaw) * 0.43;
    b.z = kicker.z + Math.cos(kicker.yaw) * 0.43;
    this.pickActive(true);
    this.animatePlayers(0);
    this.placeBall();
  }

  readInput() {
    const k = this.keys;
    let ix = (k.has('ArrowRight') || this.touchDir.right ? 1 : 0) - (k.has('ArrowLeft') || this.touchDir.left ? 1 : 0);
    let iz = (k.has('ArrowUp') || this.touchDir.up ? 1 : 0) - (k.has('ArrowDown') || this.touchDir.down ? 1 : 0);
    const l = Math.hypot(ix, iz);
    if (l > 1) { ix /= l; iz /= l; }
    if (this.portrait) return { ix, iz, wx: iz, wz: ix };
    return { ix, iz, wx: ix, wz: -iz };
  }

  readSprint() {
    return this.keys.has('KeyW') || this.touchSprint;
  }

  nearestGoryToBall() {
    const b = this.ball;
    let pick = null, bd = 1e9;
    for (const p of this.players) {
      if (p.team !== 0 || p.down > 0) continue;
      let d = Math.hypot(p.x - b.x, p.z - b.z);
      if (p.isGK && !(b.x < -6.8 && Math.abs(b.z) < 2.7 && d < 1.6)) d += 2.2;
      if (d < bd) { bd = d; pick = p; }
    }
    return pick || this.players[this.activeIdx];
  }

  pickActive(force = false) {
    const current = this.players[this.activeIdx];
    if (current && current.team === 0 && current.slide && !current.down) return;
    const b = this.ball;
    if (b.owner && b.owner.team === 0 && !b.owner.down) {
      this.activeIdx = b.owner.idx;
      return;
    }
    // FIFA-style control: after a shot, pass or defensive stand we keep our player.
    // The game switches only when the ball changes hands, the player is down, or S was pressed.
    if (!force && current && current.team === 0 && current.down <= 0) return;
    const pick = this.nearestGoryToBall();
    if (pick && pick.team === 0) this.activeIdx = pick.idx;
  }

  switchPlayer() {
    if (this.phase !== 'play' || this.freeze > 0 || this.celebration > 0) return;
    const current = this.players[this.activeIdx];
    if (current && (current.slide || current.down > 0)) return;
    const b = this.ball;
    const cands = this.players
      .filter((p) => p.team === 0 && p !== current && p.down <= 0)
      .sort((a, c) => {
        const da = Math.hypot(a.x - b.x, a.z - b.z) + (a.isGK ? 2.2 : 0);
        const dc = Math.hypot(c.x - b.x, c.z - b.z) + (c.isGK ? 2.2 : 0);
        return da - dc;
      });
    if (!cands.length) return;
    this.activeIdx = cands[0].idx;
    this.game.audio.sfx('tick');
    this.setFeed(`Смена игрока: под контролем ${cands[0].name}.`);
  }

  steer(p, tx, tz, speed, dt) {
    if (p.down > 0 || p.slide) return;
    const dx = tx - p.x, dz = tz - p.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.06) { p.vx = 0; p.vz = 0; return; }
    p.vx = (dx / d) * speed;
    p.vz = (dz / d) * speed;
    if (speed > 0.2) p.yaw = Math.atan2(dx, dz);
  }

  isNearestOnTeam(p, team, x, z) {
    let best = null, bd = 1e9;
    for (const q of this.players) {
      if (q.team !== team || q.isGK || q.down > 0) continue;
      const d = Math.hypot(q.x - x, q.z - z);
      if (d < bd) { bd = d; best = q; }
    }
    return best === p;
  }

  nearestOpponent(p, maxD = 99) {
    let best = null, bd = maxD;
    for (const q of this.players) {
      if (q.team === p.team || q.down > 0) continue;
      const d = Math.hypot(q.x - p.x, q.z - p.z);
      if (d < bd) { bd = d; best = q; }
    }
    return best ? { p: best, d: bd } : null;
  }

  bestPassTarget(p, forwardOnly = false, input = null) {
    let best = null, bs = -1e9;
    const dir = p.team === 0 ? 1 : -1;
    const aim = input && Math.hypot(input.wx, input.wz) > 0.2 ? input : null;
    for (const q of this.players) {
      if (q.team !== p.team || q === p || q.down > 0) continue;
      const dx = q.x - p.x, dz = q.z - p.z;
      const d = Math.hypot(dx, dz);
      if (d < 1.0 || d > 11.5) continue;
      const forward = dx * dir;
      if (forwardOnly && forward < -0.3) continue;
      let score = forward * 0.85 - Math.abs(dz) * 0.24 - d * 0.06;
      if (aim) {
        const dot = (dx / d) * aim.wx + (dz / d) * aim.wz;
        score += dot * 4.2;
      }
      if (q.isGK) score -= 3.5;
      if (q.role === 'fwd') score += 0.8;
      if (score > bs) { bs = score; best = q; }
    }
    return best;
  }

  bestLoftTarget(p, input) {
    const aim = input && Math.hypot(input.wx, input.wz) > 0.2 ? input : null;
    let best = null, bs = -1e9;
    for (const q of this.players) {
      if (q.team !== 0 || q === p || q.down > 0) continue;
      const dx = q.x - p.x, dz = q.z - p.z;
      const d = Math.hypot(dx, dz);
      if (d < 2.2 || d > 12.5) continue;
      let score = dx * 0.55 - Math.abs(dz) * 0.18 - d * 0.035;
      if (aim) score += ((dx / d) * aim.wx + (dz / d) * aim.wz) * 3.4;
      if (q.isGK) score -= 4.5;
      if (q.role === 'fwd') score += 0.7;
      if (score > bs) { bs = score; best = q; }
    }
    return best;
  }

  aiKeeperDistribute(p) {
    const mate = this.bestPassTarget(p, false);
    if (mate) this.passTo(p, mate);
    else this.kickBall(p, p.team === 0 ? 3.5 : -3.5, clamp((Math.random() - 0.5) * 3, -2, 2), 10.5, 0.3, false);
    p.kickCd = 0.55;
  }

  aiUpdate(p, dt) {
    if (p.down > 0 || p.slide) return;
    const active = this.players[this.activeIdx];
    if (p.team === 0 && p === active) return;
    const b = this.ball;
    const team = p.team;
    const dir = team === 0 ? 1 : -1;
    const owner = b.owner;
    const oppHas = owner && owner.team !== team;
    if (p.isGK) {
      if (owner === p) {
        p.aiTimer -= dt;
        p.vx = 0; p.vz = 0;
        if (p.aiTimer <= 0) this.aiKeeperDistribute(p);
        return;
      }
      const ownX = team === 0 ? -10 : 10;
      let tx = team === 0 ? -9.05 : 9.05;
      let tz = clamp(b.z * 0.6, -1.2, 1.2);
      const dxB = b.x - p.x, dzB = b.z - p.z;
      const dB = Math.hypot(dxB, dzB);
      if (Math.abs(b.x - ownX) < 4.6 && dB < 3.2 && owner && owner.team !== team) {
        tx = p.x + clamp(dxB, -0.95, 0.95);
        tz = p.z + clamp(dzB, -1.45, 1.45);
      } else if (!owner && dB < 1.4) {
        tx = b.x; tz = b.z;
      }
      this.steer(p, tx, tz, team === 1 ? 2.85 : 2.7, dt);
      return;
    }
    if (owner === p) {
      const goalX = dir > 0 ? 10 : -10;
      const dGoal = Math.abs(goalX - p.x);
      const pressure = this.nearestOpponent(p, 1.5);
      if (p.kickCd <= 0 && dGoal < 7.6) {
        const gk = this.players.find((q) => q.team !== team && q.isGK && q.down <= 0);
        let zAim = (gk ? (gk.z > 0 ? -1.02 : 1.02) : (Math.random() < 0.5 ? -1 : 1)) + (Math.random() - 0.5) * (team === 1 ? 0.55 : 0.4);
        zAim = clamp(zAim, -1.22, 1.22);
        this.kickBall(p, goalX + 1.0, zAim, team === 1 ? 12.2 : 14.0, 0.26, true);
        p.kickCd = 0.95;
        this.stats.shots++;
        if (team === 1) this.setFeed(`${p.name} из Бабурино пробил по нашим воротам!`);
        return;
      }
      if (p.kickCd <= 0 && pressure && pressure.d < 1.25 && Math.random() < dt * 2.6) {
        const mate = this.bestPassTarget(p, true);
        if (mate) { this.passTo(p, mate); return; }
      }
      let tx = goalX - dir * 1.2;
      let tz = clamp(p.z * 0.78 + (pressure ? -Math.sign((pressure.p.z - p.z) || 1) * 0.9 : 0), -2.8, 2.8);
      this.steer(p, tx, tz, (team === 1 ? 2.85 : 3.0) + (p.role === 'fwd' ? 0.16 : 0), dt);
      return;
    }
    if (oppHas && !owner.down) {
      const chaser = this.isNearestOnTeam(p, team, b.x, b.z) || (p.role === 'def' && Math.hypot(owner.x - p.x, owner.z - p.z) < 4.6);
      if (chaser) {
        const d = Math.hypot(owner.x - p.x, owner.z - p.z);
        if (p.tackleCd <= 0 && d < 1.45 && d > 0.42 && Math.random() < dt * 1.9) {
          this.startSlide(p, owner.x - p.x, owner.z - p.z);
          return;
        }
        this.steer(p, owner.x + owner.vx * 0.12, owner.z + owner.vz * 0.12, team === 1 ? 3.14 : 3.12, dt);
        return;
      }
    } else if (!owner) {
      if (this.isNearestOnTeam(p, team, b.x, b.z)) {
        this.steer(p, b.x + b.vx * 0.1, b.z + b.vz * 0.1, 3.25, dt);
        return;
      }
    }
    const attack = owner && owner.team === team;
    const tx = p.homeX + clamp(b.x * 0.26, -1.9, 1.9) + (attack ? dir * 1.8 : -dir * 0.25);
    const tz = clamp(p.homeZ * 0.82 + b.z * 0.32 + Math.sin(this.elapsed * 0.8 + p.id * 1.9) * 0.28, -3.15, 3.15);
    this.steer(p, tx, tz, p.role === 'fwd' ? 3.05 : 2.95, dt);
  }

  kickBall(p, tx, tz, power, pickLock = 0.25, isShot = false) {
    if (this.ball.owner !== p) return;
    const dx = tx - p.x, dz = tz - p.z;
    const len = Math.hypot(dx, dz) || 1;
    const b = this.ball;
    b.owner = null;
    b.vx = (dx / len) * power;
    b.vz = (dz / len) * power;
    b.pickupLock = pickLock;
    b.lastKicker = p;
    b.h = 0;
    b.loftT = 0;
    b.loftDur = 0;
    p.kickAnim = 0.22;
    this.game.audio.sfx('kick');
  }

  loftBall(p, tx, tz) {
    if (this.ball.owner !== p) return;
    const dx = tx - p.x, dz = tz - p.z;
    const d = Math.max(3, Math.hypot(dx, dz));
    const dur = clamp(d / 6.8, 0.55, 1.55);
    const power = clamp((d * 0.52) / (1 - Math.exp(-0.52 * dur)), 5.5, 12.5);
    this.kickBall(p, tx, tz, power, 0.05, false);
    const b = this.ball;
    b.loftT = 0.0001;
    b.loftDur = dur;
    b.loftH = clamp(0.55 + d * 0.06, 0.75, 1.5);
    p.kickCd = 0.32;
  }

  passTo(p, mate) {
    const tx = mate.x + mate.vx * 0.24;
    const tz = mate.z + mate.vz * 0.24;
    const d = Math.hypot(tx - p.x, tz - p.z);
    this.kickBall(p, tx, tz, clamp(d * 1.35 + 3.2, 6.8, 12.2), 0.22, false);
    p.kickCd = 0.24;
    this.stats.passes++;
    this.setFeed(`Пас: ${p.name} → ${mate.name}`);
  }

  tryKick() {
    if (this.phase !== 'play' || this.freeze > 0 || this.celebration > 0) return;
    const p = this.players[this.activeIdx];
    if (!p || p.team !== 0 || p.down > 0 || p.slide) return;
    if (this.ball.owner !== p) return;
    const dGoal = 10 - p.x;
    let aimZ;
    if (dGoal < 9.2) {
      const gk = this.players.find((q) => q.team === 1 && q.isGK && q.down <= 0);
      aimZ = clamp((gk ? (gk.z > 0 ? -1.08 : 1.08) : 0) + (Math.random() - 0.5) * 0.32, -1.22, 1.22);
    } else {
      aimZ = clamp(p.z + (Math.random() - 0.5) * 1.5, -2.2, 2.2);
    }
    this.kickBall(p, 10.8, aimZ, dGoal < 9.2 ? 14.6 : 12.8, 0.24, true);
    p.kickCd = 0.3;
    this.stats.shots++;
    this.setFeed(`${p.name} бьёт по воротам Бабурино!`);
  }

  tryPass() {
    if (this.phase !== 'play' || this.freeze > 0 || this.celebration > 0) return;
    const p = this.players[this.activeIdx];
    if (!p || p.team !== 0 || p.down > 0 || p.slide) return;
    if (this.ball.owner !== p) {
      this.switchPlayer();
      return;
    }
    const input = this.readInput();
    const mate = this.bestPassTarget(p, false, input);
    if (mate) this.passTo(p, mate);
    else {
      const hasDir = Math.hypot(input?.wx || 0, input?.wz || 0) > 0.2;
      const dx = hasDir ? input.wx : 1;
      const dz = hasDir ? input.wz : 0;
      this.kickBall(p, p.x + dx * 8, p.z + dz * 8, 9.5, 0.25, false);
      p.kickCd = 0.2;
      this.setFeed(`${p.name} выбивает мяч вперёд!`);
    }
  }

  // D: shot with the ball, standing tackle without it (FIFA 98 scheme)
  tryD() {
    if (this.phase !== 'play' || this.freeze > 0 || this.celebration > 0) return;
    const p = this.players[this.activeIdx];
    if (!p || p.team !== 0 || p.down > 0 || p.slide) return;
    if (this.ball.owner === p) this.tryKick();
    else this.tryStandTackle(p);
  }

  tryStandTackle(p) {
    if (p.defendCd > 0) return;
    const b = this.ball;
    const inp = this.readInput();
    let dx = inp.wx, dz = inp.wz;
    if (Math.hypot(dx, dz) < 0.2) { dx = b.x - p.x; dz = b.z - p.z; }
    const l = Math.hypot(dx, dz) || 1;
    dx /= l;
    dz /= l;
    p.x = clamp(p.x + dx * 0.38, -9.45, 9.45);
    p.z = clamp(p.z + dz * 0.38, -3.52, 3.52);
    p.yaw = Math.atan2(dx, dz);
    p.defendAnim = 0.18;
    p.defendCd = 0.46;
    const owner = b.owner;
    if (owner && owner.team === 1) {
      const dist = Math.hypot(owner.x - p.x, owner.z - p.z);
      if (dist < 1.05) {
        b.owner = null;
        b.vx = dx * 4.8 + (Math.random() - 0.5) * 0.8;
        b.vz = dz * 3.2 + (Math.random() < 0.5 ? -1 : 1) * 0.7;
        b.pickupLock = 0.28;
        owner.down = Math.max(owner.down, 0.26);
        owner.vx = 0;
        owner.vz = 0;
        this.stats.standingTackles++;
        this.spawnDust(owner.x, owner.z, 4, '#d9caa6');
        this.shake = 0.12;
        this.game.audio.sfx('kickHit');
        this.setFeed('Отбор мяча! Чисто и без подката.');
        return;
      }
    } else if (!owner && b.h < 0.3) {
      const dist = Math.hypot(b.x - p.x, b.z - p.z);
      if (dist < 0.95) {
        b.vx = dx * 4.2;
        b.vz = dz * 3.6;
        b.pickupLock = 0.1;
        this.spawnDust(b.x, b.z, 2, '#d9caa6');
        this.game.audio.sfx('kickHit');
        this.setFeed('Мяч под контроль — бежим за ним!');
        return;
      }
    }
    this.setFeed(`${p.name} пошёл в отбор — мимо!`);
  }

  // A: lofted pass with the ball, hard slide tackle without it (FIFA 98 scheme)
  tryA() {
    if (this.phase !== 'play' || this.freeze > 0 || this.celebration > 0) return;
    const p = this.players[this.activeIdx];
    if (!p || p.team !== 0 || p.down > 0 || p.slide) return;
    if (this.ball.owner === p) this.tryLob(p);
    else this.trySlide();
  }

  tryLob(p) {
    if (this.ball.owner !== p) return;
    const aim = this.readInput();
    const mate = this.bestLoftTarget(p, aim);
    let tx, tz;
    if (mate) {
      tx = mate.x + mate.vx * 0.32;
      tz = mate.z + mate.vz * 0.32;
    } else if (p.x > 4.2) {
      tx = 8.7;
      tz = clamp(-Math.sign(p.z || 1) * 1.25, -1.3, 1.3);
    } else {
      const hasDir = Math.hypot(aim?.wx || 0, aim?.wz || 0) > 0.2;
      const dx = hasDir ? aim.wx : 1;
      const dz = hasDir ? aim.wz : 0;
      const l = Math.hypot(dx, dz) || 1;
      tx = clamp(p.x + (dx / l) * 7, -9.2, 9.2);
      tz = clamp(p.z + (dz / l) * 7, -3.2, 3.2);
    }
    this.loftBall(p, tx, tz);
    this.stats.lobs++;
    this.setFeed(`Навес: ${p.name} → ${mate ? mate.name : 'в штрафную'}!`);
  }

  // Q: push the ball into space and run onto it (classic knock-on)
  tryQ() {
    if (this.phase !== 'play' || this.freeze > 0 || this.celebration > 0) return;
    const p = this.players[this.activeIdx];
    if (!p || p.team !== 0 || p.down > 0 || p.slide) return;
    if (this.ball.owner !== p) return;
    const inp = this.readInput();
    let dx = inp.wx, dz = inp.wz;
    if (Math.hypot(dx, dz) < 0.2) { dx = Math.sin(p.yaw); dz = Math.cos(p.yaw); }
    const l = Math.hypot(dx, dz) || 1;
    this.kickBall(p, p.x + (dx / l) * 6, p.z + (dz / l) * 6, 6.2, 0.1, false);
    p.kickCd = 0.1;
    this.stats.knockOns++;
    this.setFeed(`${p.name} прокинул мяч вперёд — догоняй!`);
  }

  trySlide() {
    if (this.phase !== 'play' || this.freeze > 0 || this.celebration > 0) return;
    const p = this.players[this.activeIdx];
    if (!p || p.team !== 0 || p.down > 0 || p.slide || p.tackleCd > 0) return;
    const inp = this.readInput();
    let dx = inp.wx, dz = inp.wz;
    if (Math.hypot(dx, dz) < 0.2) { dx = this.ball.x - p.x; dz = this.ball.z - p.z; }
    if (Math.hypot(dx, dz) < 0.05) { dx = 1; dz = 0; }
    this.startSlide(p, dx, dz);
  }

  startSlide(p, dx, dz) {
    if (p.down > 0 || p.slide || p.tackleCd > 0) return;
    const l = Math.hypot(dx, dz) || 1;
    p.slide = { t: 0, dur: p.team === 0 ? 0.42 : 0.44, dx: dx / l, dz: dz / l, hit: false };
    p.tackleCd = p.team === 0 ? 1.05 : 1.55;
    p.yaw = Math.atan2(dx, dz);
    p.vx = 0; p.vz = 0;
    this.spawnDust(p.x, p.z, p.team === 0 ? 3 : 2);
    if (p.team === 0) this.game.audio.sfx('whoosh');
  }

  updateSlide(p, dt) {
    const s = p.slide;
    s.t += dt;
    const u = clamp(s.t / s.dur, 0, 1);
    const sp = 7.4 * (1 - u * 0.7);
    p.x += s.dx * sp * dt;
    p.z += s.dz * sp * dt;
    p.vx = s.dx * sp;
    p.vz = s.dz * sp;
    if (!s.hit) this.checkTackle(p);
    if (s.t >= s.dur) {
      p.slide = null;
      p.vx = 0;
      p.vz = 0;
      p.tackleCd = Math.max(p.tackleCd, 0.35);
    }
  }

  checkTackle(p) {
    const s = p.slide;
    if (!s || s.hit) return;
    const b = this.ball;
    if (b.h > 0.45) return;
    const owner = b.owner;
    if (Math.hypot(b.x - p.x, b.z - p.z) > 1.0 && (!owner || Math.hypot(owner.x - p.x, owner.z - p.z) > 0.82)) return;
    if (owner && owner.team === p.team) return;
    s.hit = true;
    if (owner) {
      owner.down = 1.12;
      owner.slide = null;
      owner.vx = 0;
      owner.vz = 0;
      owner.aiTimer = 0;
      b.owner = null;
      b.vx = s.dx * (p.team === 0 ? 8.2 : 7.6) + (Math.random() - 0.5) * 1.5;
      b.vz = s.dz * 6.5 + (Math.random() < 0.5 ? -1 : 1) * 1.1;
      b.pickupLock = 0.24;
      this.stats.hardTackles++;
      this.spawnDust(owner.x, owner.z, 7, '#d9caa6');
      this.shake = 0.35;
      this.game.audio.sfx('tackle');
      this.game.audio.sfx('crowd');
      if (p.team === 0) {
        this.showFlash('ЖЁСТКИЙ ПОДКАТ!', 'tackle');
        this.setFeed('Жёсткий подкат! Судья молчит — это дерби!');
      } else {
        this.showFlash('ПОДКАТ БАБУРИНО!', 'bab');
        this.setFeed('Бабурино снесло нашего — поднимайся и отвечай!');
      }
    } else {
      b.vx = s.dx * 6.2;
      b.vz = s.dz * 6.2;
      b.pickupLock = 0.14;
      this.spawnDust(b.x, b.z, 4, '#d9caa6');
    }
  }

  resolvePokes(dt) {
    const b = this.ball;
    if (!b.owner || b.owner.slide) return;
    const owner = b.owner;
    for (const p of this.players) {
      if (p === owner || p.team === owner.team || p.down > 0 || p.slide) continue;
      if (Math.hypot(p.x - owner.x, p.z - owner.z) > 0.58) continue;
      if (Math.random() < dt * (p.team === 0 ? 1.6 : 0.85)) {
        const dx = b.x - p.x || 0.01;
        const dz = b.z - p.z || 0.01;
        b.owner = null;
        b.vx = dx * 4.4;
        b.vz = dz * 4.4;
        b.pickupLock = 0.25;
        owner.vx = 0;
        owner.vz = 0;
        this.spawnDust(b.x, b.z, 3);
        this.setFeed(p.team === 0 ? 'Мяч отобран! Наши наступают.' : 'Бабурино отобрало мяч — не зевай!');
        break;
      }
    }
  }

  separatePlayers() {
    for (let i = 0; i < this.players.length; i++) {
      for (let j = i + 1; j < this.players.length; j++) {
        const a = this.players[i], c = this.players[j];
        if (a.down > 0 || c.down > 0 || a.slide || c.slide) continue;
        let dx = c.x - a.x, dz = c.z - a.z;
        let d = Math.hypot(dx, dz);
        const minD = 0.64;
        if (d < minD) {
          if (d < 0.0001) { dx = 1; dz = 0; d = 1; }
          const push = (minD - d) * 0.5;
          const ux = dx / d, uz = dz / d;
          a.x = clamp(a.x - ux * push, -9.45, 9.45);
          a.z = clamp(a.z - uz * push, -3.52, 3.52);
          c.x = clamp(c.x + ux * push, -9.45, 9.45);
          c.z = clamp(c.z + uz * push, -3.52, 3.52);
        }
      }
    }
  }

  tryPickup() {
    const b = this.ball;
    if (b.pickupLock > 0 || b.owner) return;
    if (b.h > 0.42) return;
    let best = null, bd = 1e9;
    for (const p of this.players) {
      if (p.down > 0 || p.slide) continue;
      const d = Math.hypot(p.x - b.x, p.z - b.z);
      const reach = p.isGK ? 0.64 : 0.5;
      if (d <= reach && d < bd) { bd = d; best = p; }
    }
    if (!best) return;
    b.owner = best;
    b.vx = 0;
    b.vz = 0;
    b.h = 0;
    b.loftT = 0;
    b.loftDur = 0;
    best.kickCd = Math.max(best.kickCd, 0.12);
    if (best.isGK) best.aiTimer = 0.55;
    if (best.team === 1) this.pickActive(true);
  }

  updateBall(dt) {
    const b = this.ball;
    if (b.owner) {
      const o = b.owner;
      b.h = 0;
      b.loftT = 0;
      b.loftDur = 0;
      b.x = clamp(o.x + Math.sin(o.yaw) * 0.43, -9.75, 9.75);
      b.z = clamp(o.z + Math.cos(o.yaw) * 0.43, -3.82, 3.82);
      b.vx = o.vx;
      b.vz = o.vz;
      this.placeBall();
      return;
    }
    b.pickupLock = Math.max(0, b.pickupLock - dt);
    if (b.loftDur > 0) {
      b.loftT = Math.min(b.loftDur, b.loftT + dt);
      b.h = Math.sin(Math.PI * (b.loftT / b.loftDur)) * b.loftH;
      if (b.loftT >= b.loftDur) { b.h = 0; b.loftDur = 0; b.loftT = 0; }
    }
    b.x += b.vx * dt;
    b.z += b.vz * dt;
    const decay = Math.exp(-0.52 * dt);
    b.vx *= decay;
    b.vz *= decay;
    if (Math.hypot(b.vx, b.vz) < 0.035) { b.vx = 0; b.vz = 0; }
    if (b.z < -3.84) { b.z = -3.84; b.vz = Math.abs(b.vz) * 0.62; }
    else if (b.z > 3.84) { b.z = 3.84; b.vz = -Math.abs(b.vz) * 0.62; }
    const ax = Math.abs(b.x);
    if (Math.abs(b.z) < 1.42) {
      if (ax > 10.22) {
        if (!this.celebration) this.goalScored(b.x > 0 ? 0 : 1);
        return;
      }
      if (ax > 10.95) { b.x = Math.sign(b.x) * 10.95; b.vx *= -0.2; b.vz *= 0.4; }
    } else if (ax > 9.84) {
      b.x = Math.sign(b.x) * 9.84;
      b.vx = -b.vx * 0.62;
      if (Math.abs(b.z) > 1.3 && Math.abs(b.z) < 1.7) { this.game.audio.sfx('thunk'); }
    }
    this.placeBall();
  }

  placeBall() {
    const b = this.ball;
    const h = b.h || 0;
    this.ballGroup.position.set(DERBY.centerX + b.x, 0.2 + h * 0.62, DERBY.centerZ + b.z);
    this.ballGroup.scale.setScalar(1 + h * 0.28);
    this.ballShadow.position.y = -0.15 - h * 0.62;
    this.ballShadow.scale.setScalar(1 / (1 + h * 0.55));
    this.ballGroup.rotation.y = this.elapsed * 2.5;
  }

  goalScored(team) {
    if (this.celebration) return;
    this.scores[team]++;
    this.conceded = 1 - team;
    this.celebration = 1.9;
    this.shake = 0.4;
    const b = this.ball;
    b.vx = 0;
    b.vz = 0;
    b.owner = null;
    b.h = 0;
    b.loftT = 0;
    b.loftDur = 0;
    b.x = team === 0 ? Math.max(b.x, 10.35) : Math.min(b.x, -10.35);
    this.updateHud();
    this.game.audio.sfx('goal');
    this.game.audio.sfx('crowd');
    if (team === 0) {
      this.showFlash('ГОЛ! ГОРЫ!', 'gory');
      this.setFeed(`ГОЛ! ${b.lastKicker?.name || 'Наши'} — село ГорЫ вперёд!`);
    } else {
      this.showFlash('ГОЛ БАБУРИНО!', 'bab');
      this.setFeed('Бабурино отвечает! Дерби продолжается.');
    }
  }

  showFlash(text, cls = '') {
    this.flashEl.textContent = text;
    this.flashEl.className = `db-flash show ${cls}`;
    void this.flashEl.offsetWidth;
    this.flashT = 1.15;
  }

  setFeed(text) {
    this.feedEl.textContent = text;
    this.feedEl.classList.remove('pulse');
    void this.feedEl.offsetWidth;
    this.feedEl.classList.add('pulse');
  }

  spawnDust(x, z, count = 4, color = '#d9caa6') {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.SpriteMaterial({ map: softDotTexture(), color, transparent: true, opacity: 0.62, depthWrite: false });
      const sprite = new THREE.Sprite(mat);
      sprite.position.set(DERBY.centerX + x + (Math.random() - 0.5) * 0.4, 0.25 + Math.random() * 0.2, DERBY.centerZ + z + (Math.random() - 0.5) * 0.4);
      const s = 0.18 + Math.random() * 0.16;
      sprite.scale.set(s, s, 1);
      this.game.scene.add(sprite);
      this.fx.push({ sprite, t: 0, dur: 0.42 + Math.random() * 0.22, vx: (Math.random() - 0.5) * 1.2, vy: 0.25 + Math.random() * 0.35, vz: (Math.random() - 0.5) * 1.2, grow: 1.2 });
    }
  }

  updateDust(dt) {
    for (let i = this.fx.length - 1; i >= 0; i--) {
      const f = this.fx[i];
      f.t += dt;
      const u = f.t / f.dur;
      f.sprite.position.x += f.vx * dt;
      f.sprite.position.y += f.vy * dt;
      f.sprite.position.z += f.vz * dt;
      const sc = f.sprite.scale.x + f.grow * dt;
      f.sprite.scale.set(sc, sc, 1);
      f.sprite.material.opacity = Math.max(0, 0.62 * (1 - u));
      if (u >= 1) {
        this.game.scene.remove(f.sprite);
        f.sprite.material.dispose();
        this.fx.splice(i, 1);
      }
    }
  }

  clearFx() {
    for (const f of this.fx) {
      this.game.scene.remove(f.sprite);
      f.sprite.material.dispose();
    }
    this.fx = [];
  }

  animatePlayers(dt) {
    for (const p of this.players) {
      p.group.position.set(DERBY.centerX + p.x, 0.075, DERBY.centerZ + p.z);
      if (p.down > 0) {
        p.rig.rotation.z = 1.26;
        p.rig.rotation.x = 0;
        p.rig.position.y = -0.02;
        p.ring.visible = false;
      } else if (p.slide) {
        p.rig.rotation.z = 0;
        p.rig.rotation.x = 0.44;
        p.rig.position.y = -0.02;
      } else {
        p.rig.rotation.z = 0;
        p.rig.rotation.x = p.defendAnim > 0 ? 0.22 : 0;
        p.rig.position.y = 0;
      }
      p.group.rotation.y = p.yaw;
      p.ring.visible = p.team === 0 && p.idx === this.activeIdx && p.down <= 0 && this.phase === 'play';
      if (p.ring.visible) {
        const sc = 1 + Math.sin(this.elapsed * 6) * 0.07;
        p.ring.scale.set(sc, sc, 1);
      }
    }
  }

  updateHud() {
    this.sgEl.textContent = String(this.scores[0]);
    this.sbEl.textContent = String(this.scores[1]);
    const t = Math.max(0, Math.floor(this.elapsed));
    const text = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
    if (this.clockEl.textContent !== text) this.clockEl.textContent = text;
    const active = this.players[this.activeIdx];
    const st = Math.round(active?.stamina ?? 100);
    if (st !== this._staminaShown) {
      this._staminaShown = st;
      if (this.staminaEl) {
        this.staminaEl.style.width = `${st}%`;
        this.staminaEl.parentElement.classList.toggle('low', st < 20);
      }
    }
    const mode = this.ball.owner && this.ball.owner.team === 0 ? 'gory' : 'other';
    if (mode !== this._buttonMode) {
      this._buttonMode = mode;
      if (this.aBtn) {
        this.aBtn.textContent = mode === 'gory' ? 'НАВЕС' : 'ПОДКАТ';
        this.aBtn.classList.toggle('db-lob', mode === 'gory');
      }
      if (this.dBtn) {
        this.dBtn.textContent = mode === 'gory' ? 'УДАР' : 'ОТБОР';
        this.dBtn.classList.toggle('db-tackle-mode', mode !== 'gory');
      }
    }
  }

  update(dt) {
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    this.portrait = aspect < 0.85;
    this.flashT = Math.max(0, this.flashT - dt);
    if (this.flashT === 0 && this.flashEl.classList.contains('show')) this.flashEl.classList.remove('show');
    this.shake = Math.max(0, this.shake - dt * 1.7);
    this.updateDust(dt);
    if (this.phase === 'done') return;
    this.elapsed += dt;
    for (const p of this.players) {
      if (p.tackleCd > 0) p.tackleCd = Math.max(0, p.tackleCd - dt);
      if (p.kickCd > 0) p.kickCd = Math.max(0, p.kickCd - dt);
      if (p.kickAnim > 0) p.kickAnim = Math.max(0, p.kickAnim - dt);
      if (p.defendCd > 0) p.defendCd = Math.max(0, p.defendCd - dt);
      if (p.defendAnim > 0) p.defendAnim = Math.max(0, p.defendAnim - dt);
    }
    if (this.celebration > 0) {
      this.celebration -= dt;
      this.animatePlayers(dt);
      this.updateHud();
      if (this.celebration <= 0) {
        if (this.scores[0] >= 5) this.finish(true);
        else if (this.scores[1] >= 5) this.finish(false);
        else this.resetKickoff(this.conceded);
      }
      return;
    }
    if (this.freeze > 0) {
      this.freeze -= dt;
      this.pickActive();
      this.animatePlayers(dt);
      this.updateBall(0);
      this.updateHud();
      return;
    }
    this.lastInput = this.readInput();
    this.pickActive();
    const active = this.players[this.activeIdx];
    // human-controlled player
    let sprinting = false;
    if (active && active.team === 0) {
      if (active.down > 0 || active.slide) { active.vx = 0; active.vz = 0; }
      else {
        const l = Math.hypot(this.lastInput.wx, this.lastInput.wz);
        if (l > 0.01) {
          let speed = this.ball.owner === active ? 3.65 : 4.05;
          if (this.readSprint() && active.stamina > (this.sprintRest ? 16 : 0.5)) {
            sprinting = true;
            speed *= 1.26;
          }
          active.vx = (this.lastInput.wx / Math.max(1, l)) * speed;
          active.vz = (this.lastInput.wz / Math.max(1, l)) * speed;
          active.yaw = Math.atan2(active.vx, active.vz);
        } else {
          active.vx = 0;
          active.vz = 0;
        }
      }
      if (sprinting) {
        active.stamina = Math.max(0, active.stamina - 20 * dt);
        if (active.stamina <= 0.5) this.sprintRest = true;
      } else {
        active.stamina = Math.min(100, active.stamina + 12 * dt);
        if (this.sprintRest && active.stamina >= 16) this.sprintRest = false;
      }
    }
    // AI for everyone else
    for (const p of this.players) {
      if (p.team === 0 && p === active) continue;
      this.aiUpdate(p, dt);
    }
    // movement, slides and knockdown timers
    for (const p of this.players) {
      if (p.down > 0) {
        p.down = Math.max(0, p.down - dt);
        p.vx = 0;
        p.vz = 0;
      } else if (p.slide) {
        this.updateSlide(p, dt);
      } else {
        p.x += p.vx * dt;
        p.z += p.vz * dt;
        if (Math.hypot(p.vx, p.vz) > 0.2) p.yaw = Math.atan2(p.vx, p.vz);
      }
      p.x = clamp(p.x, -9.45, 9.45);
      p.z = clamp(p.z, -3.52, 3.52);
    }
    this.resolvePokes(dt);
    this.separatePlayers();
    this.animatePlayers(dt);
    this.updateBall(dt);
    this.tryPickup();
    this.pickActive();
    this.animatePlayers(dt);
    this.updateHud();
  }

  finish(win) {
    if (this.phase === 'done') return;
    this.phase = 'done';
    this.finished = true;
    this.won = win;
    this.el.classList.add('done');
    this.keys.clear();
    this.touchDir = { up: false, down: false, left: false, right: false };
    this.touchSprint = false;
    for (const p of this.players) p.ring.visible = false;
    const p = this.progress.derby;
    const first = win && !p.done;
    if (win) {
      p.done = true;
      p.wins = (p.wins || 0) + 1;
      this.game.addVibe(first ? 250 : 70);
      this.game.audio.sfx('win');
      if (first) {
        this.game.ui.toast({ icon: '🏆', title: 'Дерби за нами!', text: '+250 вайба · ГорЫ обыграли Бабурино в жёстком матче до пяти голов.' });
      }
    } else {
      this.game.audio.sfx('lose');
    }
    const g = this.scores[0], b = this.scores[1];
    this.summaryEl.hidden = false;
    this.summaryEl.innerHTML = [
      '<div class="fb-summary-card db-summary-card">',
      `  <div class="fb-summary-icon">${win ? '🏆' : '🥺'}</div>`,
      '  <div class="mini-kicker">дерби Луговой · 4 на 4 · село ГорЫ — деревня Бабурино</div>',
      `  <h3>${win ? 'ДЕРБИ ЗА НАМИ!' : 'БАБУРИНО ОКАЗАЛОСЬ КРЕПЧЕ'}</h3>`,
      `  <div class="db-summary-score"><span class="db-ms-g">ГОРЫ</span><b>${g}</b><i>:</i><b>${b}</b><span class="db-ms-b">БАБУРИНО</span></div>`,
      `  <p class="fb-summary-note">${win ? 'Село ГорЫ выстояло в жёстком дерби: подкаты летели, трава дымилась, судья только улыбался. Бабурино уехало домой ни с чем!' : 'Бабурино оказалось крепче: наши парни лежали, вставали и снова шли в отбор. Ничего, реванш будет ещё злее!'}</p>`,
      '  <div class="fb-summary-actions">',
      '    <button class="btn ghost" type="button" data-db-again>Ещё раз <kbd>R</kbd></button>',
      '    <button class="btn primary" type="button" data-db-done>На Луговую <kbd>Пробел</kbd></button>',
      '  </div>',
      '</div>',
    ].join('\n');
    this.game.progressChanged();
    this.updateHud();
  }

  restart() {
    if (this.phase !== 'done') return;
    this.setupMatch();
  }

  onKeyDown(e) {
    if (this.phase === 'done') {
      if (e.code === 'Space' || e.code === 'Enter' || e.code === 'NumpadEnter') {
        e.preventDefault();
        this.close();
      } else if (e.code === 'KeyR') {
        e.preventDefault();
        this.restart();
      }
      return;
    }
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW'].includes(e.code)) {
      e.preventDefault();
      this.keys.add(e.code);
      return;
    }
    if (['KeyA', 'KeyS', 'KeyD', 'KeyQ'].includes(e.code)) {
      e.preventDefault();
      if (e.repeat) return;
      if (e.code === 'KeyA') this.tryA();
      else if (e.code === 'KeyS') this.tryPass();
      else if (e.code === 'KeyD') this.tryD();
      else this.tryQ();
      return;
    }
    if (e.repeat) return;
    if (e.code === 'Space') e.preventDefault();
  }

  onKeyUp(e) {
    this.keys.delete(e.code);
  }

  getCamera() {
    const cx = DERBY.centerX, cz = DERBY.centerZ;
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    let pos, target, fov, roll = 0;
    if (aspect < 0.85) {
      pos = new THREE.Vector3(cx - 1.8, 41, cz + 0.15);
      target = new THREE.Vector3(cx - 1.8, 0.1, cz);
      fov = 42;
      roll = -Math.PI / 2;
    } else if (aspect < 1.35) {
      pos = new THREE.Vector3(cx, 25.5, cz + 2.1);
      target = new THREE.Vector3(cx, 0.2, cz);
      fov = 43;
    } else {
      pos = new THREE.Vector3(cx, 22, cz + 1.8);
      target = new THREE.Vector3(cx, 0.2, cz);
      fov = 40;
    }
    if (this.shake > 0) {
      const s = this.shake * 0.18;
      pos.x += Math.sin(this.elapsed * 71) * s;
      pos.z += Math.cos(this.elapsed * 63) * s;
    }
    return { pos, target, fov, roll };
  }

  dispose() {
    this.clearFx();
    for (const p of this.players) {
      this.game.scene.remove(p.group);
      for (const m of p.group.userData.mats) m.dispose?.();
    }
    for (const m of this._nameMats) m.dispose?.();
    for (const t of this._nameTextures) t.dispose?.();
    this.game.scene.remove(this.ballGroup);
    for (const m of this.ballMats) m.dispose?.();
    this.ballGroup.traverse((o) => {
      if (o.isMesh) o.geometry?.dispose?.();
    });
    for (const p of this.players) {
      p.ring.geometry?.dispose?.();
    }
    if (this._savedVisible) {
      this.game.characters.forEach((c, i) => {
        c.root.visible = this._savedVisible[i] ?? true;
      });
      this._savedVisible = null;
    }
    super.dispose();
  }
}
