import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { MiniBase } from './minigames.js';
import { CHARACTER_DEFS } from './characters.js';
import { clamp, G, mulberry32, range } from './utils.js';
import { softDotTexture } from './textures.js';
import { contra3dMethods } from './contra3d.js';

// «Контра в лесу» — трёхмерный run-and-gun в стиле «Луговой», но с идеей Contra:
// отряд бежит слева направо, стреляет, прыгает, а вместо солдат — грибы, пни и крапива.
const S = 0.05; // metres per old logical pixel: 3000 px = a 150-metre forest trail
const WX = (x) => x * S;
const WY = (y) => (GROUND - y) * S;
const VIEW_H = 270;
const GROUND = 236;
const WORLD_W = 3000;
const GRAVITY = 820;
const JUMP_V = -258;
const BOSS_X = 2820;
const BOSS_TRIGGER = 2435;

const PALETTE = {
  vantey: { shirt: '#2d5f8f', shirt2: '#e2b24b', pants: '#2b3443', boot: '#e8dfcf', bandana: '#3e83ba', hair: '#d6b276', skin: '#e6b48e', stripe: false },
  yurets: { shirt: '#e8ddc9', shirt2: '#b84a3c', pants: '#596676', boot: '#e8dfcf', bandana: '#b84a3c', hair: '#dcc185', skin: '#e7b38d', stripe: true },
  tokha: { shirt: '#d46a2c', shirt2: '#9e431a', pants: '#323c36', boot: '#e8dfcf', bandana: '#df8835', hair: '#2d2722', skin: '#dca982', stripe: false },
  kolyan: { shirt: '#6f4b9d', shirt2: '#4c336e', pants: '#454a55', boot: '#e8dfcf', bandana: '#7e5aae', hair: '#b9603a', skin: '#e8b892', stripe: false },
};

const PLATFORMS = [
  { x: 580, y: 188, w: 92 },
  { x: 1295, y: 188, w: 96 },
  { x: 2030, y: 188, w: 96 },
];

const PICKUP_SPECS = [
  { x: 626, y: 170, kind: 'spread' },
  { x: 1343, y: 170, kind: 'spread' },
  { x: 2078, y: 170, kind: 'spread' },
];

const ENEMY_SPECS = [
  { type: 'mush', x: 330, lo: 280, hi: 430 },
  { type: 'nettle', x: 470 },
  { type: 'mush', x: 610, lo: 540, hi: 690 },
  { type: 'stump', x: 790 },
  { type: 'mush', x: 920, lo: 860, hi: 1010 },
  { type: 'nettle', x: 1060 },
  { type: 'mush', x: 1200, lo: 1140, hi: 1250 },
  { type: 'stump', x: 1390 },
  { type: 'nettle', x: 1510 },
  { type: 'mush', x: 1640, lo: 1570, hi: 1700 },
  { type: 'nettle', x: 1770 },
  { type: 'stump', x: 1900 },
  { type: 'mush', x: 2045, lo: 1970, hi: 2120 },
  { type: 'nettle', x: 2140 },
  { type: 'mush', x: 2260, lo: 2180, hi: 2330 },
  { type: 'stump', x: 2340 },
];

const ENEMY_DIM = {
  mush: { w: 22, h: 22 },
  stump: { w: 32, h: 32 },
  nettle: { w: 16, h: 46 },
};

function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export class ContraMini extends MiniBase {
  constructor(game) {
    super(game, 'contra');
    this.game = game;
    this.progress = game.progress;
    this.viewW = 480;
    this.el.innerHTML = [
      '<div class="ct-hud">',
      '  <div class="ct-top">',
      '    <div class="ct-squad-wrap"><span class="ct-label">ОТРЯД «ЛУГОВАЯ»</span><div class="ct-squad" id="ct-squad"></div></div>',
      '    <div class="ct-center"><div class="ct-kicker">лесная тропа · в самом начале деревни</div><div class="ct-title">КОНТРА В ЛЕСУ</div><div class="ct-progress"><i id="ct-fill"></i></div><div class="ct-progress-label" id="ct-progress-text">ЧАЩА · 0%</div></div>',
      '    <div class="ct-right"><div class="ct-weapon" id="ct-weapon">САМОПАЛ</div><div class="ct-time" id="ct-time">0:00</div></div>',
      '  </div>',
      '  <div class="ct-banner" id="ct-banner"></div>',
      '  <div class="ct-feed" id="ct-feed">Отряд «Луговая» заходит в чащу. Грибы, пни и крапива уже ждут!</div>',
      '  <div class="ct-bossbar" id="ct-bossbar" hidden><div class="ct-bossname"><span>ПЕНЬ-ПАТРИАРХ</span><small>хозяин чащи</small></div><i><em id="ct-bossfill"></em></i></div>',
      '  <div class="ct-hint"><b>A / D</b> или <b>← / →</b> — бег · <b>W / ↑</b> — цель вверх · <b>S / ↓</b> — присесть · <b>Пробел</b> — прыжок · <b>J</b> / <b>X</b> — огонь · <b>Esc</b> — выйти</div>',
      '  <div class="ct-touch">',
      '    <div class="ct-dpad">',
      '      <button type="button" data-ct-dir="up" class="ct-up" aria-label="Цель вверх">▲</button>',
      '      <button type="button" data-ct-dir="left" class="ct-left" aria-label="Влево">◀</button>',
      '      <button type="button" data-ct-dir="down" class="ct-down" aria-label="Присесть">▼</button>',
      '      <button type="button" data-ct-dir="right" class="ct-right" aria-label="Вправо">▶</button>',
      '    </div>',
      '    <div class="ct-actionbtns">',
      '      <button type="button" data-ct-act="jump" class="ct-jump">ПРЫЖОК</button>',
      '      <button type="button" data-ct-act="fire" class="ct-fire">ОГОНЬ</button>',
      '    </div>',
      '  </div>',
      '  <button class="ct-close" type="button" data-ct-close>выйти <kbd>Esc</kbd></button>',
      '  <div class="fb-summary ct-summary" id="ct-summary" hidden></div>',
      '  <div class="ct-rotate"><div class="ct-rotate-icon">📱↻</div><b>Разверни телефон горизонтально</b><span>«Контра» в лесу — приключение для широкого экрана: так видно грибы, пни и всю чащу.</span></div>',
      '</div>',
    ].join('\n');
    this.squadEl = this.el.querySelector('#ct-squad');
    this.weaponEl = this.el.querySelector('#ct-weapon');
    this.timeEl = this.el.querySelector('#ct-time');
    this.progressFill = this.el.querySelector('#ct-fill');
    this.progressText = this.el.querySelector('#ct-progress-text');
    this.feedEl = this.el.querySelector('#ct-feed');
    this.bannerEl = this.el.querySelector('#ct-banner');
    this.bossbarEl = this.el.querySelector('#ct-bossbar');
    this.bossfillEl = this.el.querySelector('#ct-bossfill');
    this.summaryEl = this.el.querySelector('#ct-summary');
    this.closeBtn = this.el.querySelector('[data-ct-close]');
    this.squadOrder = this.buildSquadOrder();
    this.squadEl.innerHTML = this.squadOrder.map((h, i) => (
      `<span class="ct-chip" data-hero="${i}"><i style="background:${h.bandana}"></i>${h.name}</span>`
    )).join('');
    this.chipEls = [...this.squadEl.querySelectorAll('.ct-chip')];
    this.resizeHandler = () => this.resizeView();
    window.addEventListener('resize', this.resizeHandler);
    this.bindControls();
    this.closeBtn.addEventListener('click', () => this.close());
    this.summaryEl.addEventListener('click', (e) => {
      if (e.target.closest('[data-ct-again]')) this.restart();
      else if (e.target.closest('[data-ct-done]')) this.close();
    });
    this.platforms = PLATFORMS;
    this.resizeView();
    this.resetLevel();
    this.buildStage();
    this.render();
  }

  buildSquadOrder() {
    const active = clamp(Number(this.game.active) || 0, 0, CHARACTER_DEFS.length - 1);
    const order = [];
    for (let i = 0; i < CHARACTER_DEFS.length; i++) order.push((active + i) % CHARACTER_DEFS.length);
    return order.map((idx) => {
      const d = CHARACTER_DEFS[idx];
      const pal = PALETTE[d.id] || PALETTE.vantey;
      return { ...d, ...pal };
    });
  }

  bindControls() {
    this.el.querySelectorAll('[data-ct-dir]').forEach((btn) => {
      const dir = btn.dataset.ctDir;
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
    this.el.querySelectorAll('[data-ct-act]').forEach((btn) => {
      const act = btn.dataset.ctAct;
      const release = () => {
        btn.classList.remove('held');
        if (act === 'fire') this.touchFire = false;
      };
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        try { btn.setPointerCapture(e.pointerId); } catch {}
        btn.classList.add('held');
        if (act === 'fire') this.touchFire = true;
        else this.jumpBuffer = 0.14;
      });
      btn.addEventListener('pointerup', release);
      btn.addEventListener('pointercancel', release);
      btn.addEventListener('lostpointercapture', release);
      btn.addEventListener('pointerleave', release);
      btn.addEventListener('contextmenu', (e) => e.preventDefault());
    });
  }

  resizeView() {
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    this.viewW = clamp(Math.round(VIEW_H * aspect), 120, 760);
    this.portrait = aspect < 0.85;
  }

  resetLevel() {
    this.phase = 'play';
    this.won = false;
    this.elapsed = 0;
    this.lives = this.squadOrder.length;
    this.heroIdx = 0;
    this.weapon = 'single';
    this.defeated = 0;
    this.shotsFired = 0;
    this.keys = new Set();
    this.touchDir = { up: false, down: false, left: false, right: false };
    this.touchFire = false;
    this.jumpBuffer = 0;
    this.fireCd = 0;
    this.invincible = 0;
    this.cameraX = 0;
    this.shake = 0;
    this.flashScreen = 0;
    this.bannerT = 0;
    this.boss = null;
    this.bossTriggered = false;
    this.el.classList.remove('done');
    this.summaryEl.hidden = true;
    this.summaryEl.innerHTML = '';
    this.bossbarEl.hidden = true;
    // on wide/touch windows keep the hero clear of the on-screen D-pad in the left corner
    this.player = { x: this.viewW >= 500 ? 150 : 34, y: GROUND, vx: 0, vy: 0, onGround: true, facing: 1, crouch: false, aim: 'side', walkT: 0, h: 28 };
    this.bullets = [];
    this.ebullets = [];
    this.particles = [];
    this.enemies = ENEMY_SPECS.map((s, i) => this.makeEnemy(s, i));
    this.pickups = PICKUP_SPECS.map((s) => ({ ...s, taken: false, t: 0 }));
    this.startT = 0;
    this.updateSquadUi();
    this.updateHud();
    this.showBanner('ЛЕСНАЯ ТРОПА', 'старт');
    this.setFeed('Отряд «Луговая» заходит в чащу. Грибы, пни и крапива уже ждут!');
    this.render();
  }

  makeEnemy(s, i) {
    const dim = ENEMY_DIM[s.type];
    return {
      ...s, id: i, w: dim.w, h: dim.h, baseX: s.x, baseY: GROUND, y: GROUND,
      hp: s.type === 'stump' ? 5 : s.type === 'nettle' ? 3 : 2,
      maxHp: s.type === 'stump' ? 5 : s.type === 'nettle' ? 3 : 2,
      dir: i % 2 ? 1 : -1, speed: 22,
      timer: 0.9 + (i % 4) * 0.32, charge: 0, flash: 0, jumping: false, vy: 0, dead: false, awake: false,
    };
  }

  makeBackground() {
    const rng = makeRng(0xc0ffee);
    const far = [];
    const mid = [];
    for (let i = 0; i < 18; i++) far.push({ x: i * 85 + rng() * 35, w: 10 + rng() * 16, h: 120 + rng() * 80, kind: rng() > 0.5 ? 0 : 1 });
    for (let i = 0; i < 12; i++) mid.push({ x: i * 133 + rng() * 45, w: 17 + rng() * 13, h: 140 + rng() * 80, vine: rng() > 0.45 });
    const ground = [];
    for (let i = 0; i < 150; i++) ground.push({ x: rng() * WORLD_W, y: 3 + rng() * 22, kind: Math.floor(rng() * 4), s: 1 + Math.floor(rng() * 3) });
    const ferns = [];
    for (let i = 0; i < 90; i++) ferns.push({ x: rng() * WORLD_W, s: 0.6 + rng() * 0.9, sway: rng() * 6.28 });
    return { far, mid, ground, ferns };
  }

  setFeed(text) {
    if (!this.feedEl) return;
    this.feedEl.textContent = text;
    this.feedEl.classList.remove('pulse');
    void this.feedEl.offsetWidth;
    this.feedEl.classList.add('pulse');
  }

  showBanner(text, sub = '') {
    this.bannerEl.innerHTML = `<b>${text}</b>${sub ? `<span>${sub}</span>` : ''}`;
    this.bannerEl.classList.add('show');
    this.bannerT = 1.65;
  }

  update(dt) {
    dt = Math.min(dt, 0.05);
    this.lastDt = dt;
    this.bannerT = Math.max(0, this.bannerT - dt);
    if (this.bannerT === 0) this.bannerEl.classList.remove('show');
    if (this.phase !== 'play') return;
    this.elapsed += dt;
    this.invincible = Math.max(0, this.invincible - dt);
    this.shake = Math.max(0, this.shake - dt * 24);
    this.flashScreen = Math.max(0, this.flashScreen - dt * 3.2);
    this.fireCd -= dt;
    this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);
    this.updatePlayer(dt);
    this.updateCamera(dt);
    this.updateBullets(dt);
    this.updateEnemies(dt);
    this.updateBoss(dt);
    if (this.phase !== 'play') return;
    this.updateEnemyBullets(dt);
    this.updatePickups(dt);
    this.updateParticles(dt);
    this.updateHud();
    this.render();
  }

  readDir() {
    const k = this.keys;
    return {
      left: k.has('KeyA') || k.has('ArrowLeft') || this.touchDir.left,
      right: k.has('KeyD') || k.has('ArrowRight') || this.touchDir.right,
      up: k.has('KeyW') || k.has('ArrowUp') || this.touchDir.up,
      down: k.has('KeyS') || k.has('ArrowDown') || this.touchDir.down,
      fire: k.has('KeyJ') || k.has('KeyX') || this.touchFire,
    };
  }

  updatePlayer(dt) {
    const p = this.player;
    const inp = this.readDir();
    const dir = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
    p.crouch = inp.down && p.onGround;
    if (dir !== 0 && !p.crouch) p.facing = dir;
    p.vx = p.crouch ? 0 : dir * 118;
    if (p.onGround && this.jumpBuffer > 0 && !p.crouch) {
      p.vy = JUMP_V;
      p.onGround = false;
      this.jumpBuffer = 0;
      this.game.audio.sfx('jump');
      this.spawnDust(p.x, p.y, 5);
    }
    if (inp.up) p.aim = dir !== 0 ? 'diagUp' : 'up';
    else if (inp.down && !p.onGround) p.aim = dir !== 0 ? 'diagDown' : 'down';
    else p.aim = 'side';
    p.h = p.crouch ? 19 : 28;
    const prevY = p.y;
    p.x = clamp(p.x + p.vx * dt, 18, WORLD_W - 20);
    p.vy += GRAVITY * dt;
    p.y += p.vy * dt;
    p.onGround = false;
    // the forest floor is continuous, with three old logs to jump onto
    if (p.vy >= 0 && p.y >= GROUND) {
      p.y = GROUND; p.vy = 0; p.onGround = true;
    }
    for (const plat of PLATFORMS) {
      if (p.vy >= 0 && prevY <= plat.y + 1 && p.y >= plat.y && p.x + 8 > plat.x && p.x - 8 < plat.x + plat.w) {
        p.y = plat.y; p.vy = 0; p.onGround = true;
      }
    }
    if (p.onGround) p.walkT += Math.abs(p.vx) * dt * 0.08;
    // fire
    if (inp.fire && this.fireCd <= 0) this.shoot();
    // pick up spread capsules by touching them
    // (handled in updatePickups)
  }

  shoot() {
    const p = this.player;
    this.fireCd = 0.125;
    let angle = 0;
    if (p.aim === 'up') angle = -Math.PI / 2;
    else if (p.aim === 'down') angle = Math.PI / 2;
    else if (p.aim === 'diagUp') angle = p.facing > 0 ? -Math.PI / 4 : -Math.PI * 3 / 4;
    else if (p.aim === 'diagDown') angle = p.facing > 0 ? Math.PI / 4 : Math.PI * 3 / 4;
    else angle = p.facing > 0 ? 0 : Math.PI;
    const crouchOffset = p.crouch ? 8 : 0;
    const mx = p.x + Math.cos(angle) * 13;
    const my = p.y - 21 + crouchOffset + Math.sin(angle) * (p.aim === 'down' ? 12 : 4);
    const spread = this.weapon === 'spread' ? [-0.24, 0, 0.24] : [0];
    for (const off of spread) {
      const a = angle + off;
      this.bullets.push({ x: mx, y: my, vx: Math.cos(a) * 640, vy: Math.sin(a) * 640, life: 1.25, r: 2 });
    }
    this.shotsFired++;
    this.game.audio.sfx('ctShot');
  }

  updateBullets(dt) {
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.life -= dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      let hit = false;
      if (this.boss && !this.boss.dead && this.boss.dying <= 0) {
        const r = this.bossRect();
        if (b.x > r.x && b.x < r.x + r.w && b.y > r.y && b.y < r.y + r.h) {
          this.damageBoss(1);
          hit = true;
        }
      }
      if (!hit) {
        for (const e of this.enemies) {
          if (e.dead || !e.awake) continue;
          if (b.x > e.x - e.w / 2 - 3 && b.x < e.x + e.w / 2 + 3 && b.y > e.y - e.h - 3 && b.y < e.y + 3) {
            this.damageEnemy(e, 1);
            hit = true;
            break;
          }
        }
      }
      if (hit || b.life <= 0 || b.x < this.cameraX - 20 || b.x > this.cameraX + this.viewW + 20 || b.y < 0 || b.y > VIEW_H) {
        this.bullets.splice(i, 1);
      }
    }
  }

  damageEnemy(e, dmg) {
    if (e.dead) return;
    e.hp -= dmg;
    e.flash = 0.12;
    this.spawnParticles(e.x, e.y - e.h * 0.5, e.type === 'nettle' ? 3 : 5, e.type === 'mush' ? '#f4cf7a' : e.type === 'nettle' ? '#8fd76f' : '#c58d57');
    this.game.audio.sfx('ctHit');
    if (e.hp <= 0) {
      e.dead = true;
      this.defeated++;
      this.spawnParticles(e.x, e.y - e.h * 0.5, 12, e.type === 'mush' ? '#e45f4a' : e.type === 'nettle' ? '#8fd76f' : '#b37443');
      this.game.audio.sfx('thunk');
      this.shake = Math.max(this.shake, 2);
    }
  }

  damageBoss(dmg) {
    const b = this.boss;
    if (!b || b.dead || b.dying > 0) return;
    b.hp -= dmg;
    b.flash = 0.1;
    this.spawnParticles(b.x - 24 + Math.random() * 40, b.y - 30 - Math.random() * 50, 3, '#ffd66a');
    this.game.audio.sfx('ctHit');
    if (b.hp <= 0) {
      b.hp = 0;
      b.dying = 1.7;
      b.charge = 0;
      this.ebullets.length = 0;
      this.shake = 9;
      this.showBanner('ПЕНЬ-ПАТРИАРХ ПОВЕРЖЕН!', 'чаща свободна');
      this.setFeed('Пень-Патриарх рухнул! Дорога сквозь чащу свободна — отряд «Луговая» прошёл лес!');
    }
  }

  updateEnemies(dt) {
    const p = this.player;
    for (const e of this.enemies) {
      if (e.dead) continue;
      if (!e.awake) {
        if (e.x > this.cameraX + this.viewW + 60) continue;
        e.awake = true;
      }
      if (e.x < this.cameraX - 100) continue;
      e.flash = Math.max(0, e.flash - dt);
      if (e.type === 'mush') this.updateMushroom(e, dt);
      else if (e.type === 'stump') this.updateStump(e, dt);
      else this.updateNettle(e, dt);
      if (this.phase !== 'play') return;
      this.checkContact(e);
    }
  }

  updateMushroom(e, dt) {
    const p = this.player;
    e.x += e.dir * e.speed * dt;
    if (e.x < e.lo) { e.x = e.lo; e.dir = 1; }
    if (e.x > e.hi) { e.x = e.hi; e.dir = -1; }
    if (e.charge > 0) {
      e.charge -= dt;
      if (e.charge <= 0) {
        const sx = e.x, sy = e.y - 12;
        const dx = p.x - sx, dy = p.y - 14 - sy;
        const d = Math.hypot(dx, dy) || 1;
        this.spawnEnemyBullet(sx, sy, (dx / d) * 92, (dy / d) * 92, 'spore');
        e.timer = 1.85 + (e.id % 3) * 0.3;
        this.game.audio.sfx('plop');
      }
    } else {
      e.timer -= dt;
      if (e.timer <= 0 && Math.abs(p.x - e.x) < 330 && p.x > e.x - 40) {
        e.charge = 0.36;
      } else if (e.timer <= 0) {
        e.timer = 0.35;
      }
    }
  }

  updateStump(e, dt) {
    const p = this.player;
    if (e.jumping) {
      e.vy += GRAVITY * dt;
      e.y += e.vy * dt;
      e.x += (e.hopVx || 0) * dt;
      if (e.y >= GROUND) {
        e.y = GROUND; e.vy = 0; e.jumping = false; e.hopVx = 0;
        this.shake = Math.max(this.shake, 5);
        this.spawnBarkWave(e.x - 8, -1);
        this.spawnBarkWave(e.x + 8, 1);
        this.spawnDust(e.x, e.y, 8);
        this.game.audio.sfx('thunk');
        e.timer = 2.7;
      }
    } else {
      e.timer -= dt;
      if (e.timer <= 0 && Math.abs(p.x - e.x) < 330) {
        e.timer = 0.55;
        e.charge = e.charge > 0 ? 0.55 : Math.max(0, e.charge - dt);
        if (e.timer <= 0.55) e.timer = 0.55;
        e.jumpStart = (e.jumpStart || 0) + dt;
        if (e.jumpStart > 0.5) {
          e.jumpStart = 0;
          e.jumping = true;
          e.vy = -252;
          e.hopVx = Math.sign(p.x - e.x) * 34;
          e.x = clamp(e.x, 30, WORLD_W - 30);
        }
      } else if (e.timer <= 0) e.timer = 0.4;
    }
  }

  updateNettle(e, dt) {
    const p = this.player;
    if (e.charge > 0) {
      e.charge -= dt;
      if (e.charge <= 0) {
        const sx = e.x, sy = e.y - 28;
        const dx = p.x - sx, dy = p.y - 14 - sy;
        const d = Math.hypot(dx, dy) || 1;
        const base = Math.atan2(dy, dx);
        for (const off of [-0.14, 0.14]) {
          this.spawnEnemyBullet(sx, sy, Math.cos(base + off) * 110, Math.sin(base + off) * 110, 'sting');
        }
        e.timer = 2.15 + (e.id % 3) * 0.22;
        this.game.audio.sfx('whoosh');
      }
    } else {
      e.timer -= dt;
      if (e.timer <= 0 && Math.abs(p.x - e.x) < 350) e.charge = 0.42;
      else if (e.timer <= 0) e.timer = 0.4;
    }
  }

  spawnEnemyBullet(x, y, vx, vy, type) {
    this.ebullets.push({ x, y, vx, vy, type, life: 5, r: type === 'sting' ? 3 : 4, t: Math.random() * 6 });
  }

  spawnBarkWave(x, dir) {
    this.ebullets.push({ x, y: GROUND - 5, vx: dir * 140, vy: 0, type: 'bark', life: 4.2, r: 7, t: 0 });
  }

  updateEnemyBullets(dt) {
    const p = this.player;
    const px1 = p.x - 7, px2 = p.x + 7, py2 = p.y, py1 = p.y - p.h;
    for (let i = this.ebullets.length - 1; i >= 0; i--) {
      const b = this.ebullets[i];
      b.life -= dt;
      b.t += dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.type === 'sting' && !b.grounded) b.y += Math.sin(b.t * 14) * 34 * dt;
      if (b.type === 'bark') b.y = GROUND - 6;
      if (b.type === 'spore') b.y += Math.sin(b.t * 5) * 10 * dt;
      let hit = false;
      if (px2 > b.x - b.r && px1 < b.x + b.r && py2 > b.y - b.r && py1 < b.y + b.r) {
        this.hurtPlayer();
        hit = true;
      }
      if (hit || b.life <= 0 || b.x < this.cameraX - 30 || b.x > this.cameraX + this.viewW + 30) {
        this.ebullets.splice(i, 1);
      }
      if (this.phase !== 'play') return;
    }
  }

  checkContact(e) {
    const p = this.player;
    if (p.x + 7 > e.x - e.w / 2 && p.x - 7 < e.x + e.w / 2 && p.y > e.y - e.h && p.y - p.h < e.y) {
      this.hurtPlayer();
    }
  }

  hurtPlayer() {
    if (this.invincible > 0 || this.phase !== 'play') return;
    this.flashScreen = 0.3;
    this.shake = 6;
    this.spawnParticles(this.player.x, this.player.y - 16, 14, '#ffd66a');
    this.game.audio.sfx('hurt');
    this.lives--;
    this.weapon = 'single';
    this.player.vy = Math.min(this.player.vy, -130);
    this.player.onGround = false;
    if (this.lives <= 0) {
      this.gameOver();
      return;
    }
    this.heroIdx++;
    this.invincible = 1.6;
    const next = this.squadOrder[this.heroIdx];
    this.showBanner(`${next.name} в бою!`, 'отряд не сдаётся');
    this.setFeed(`${this.squadOrder[this.heroIdx - 1].name} выбыл из строя — в чащу вступает ${next.name}!`);
    this.updateSquadUi();
  }

  updateSquadUi() {
    if (!this.chipEls) return;
    this.chipEls.forEach((el, i) => {
      el.classList.toggle('active', i === this.heroIdx);
      el.classList.toggle('lost', i < this.heroIdx);
    });
  }

  updatePickups(dt) {
    const p = this.player;
    for (const c of this.pickups) {
      if (c.taken) continue;
      c.t += dt;
      if (Math.abs(p.x - c.x) < 13 && p.y > c.y - 4 && p.y - p.h < c.y + 14) {
        c.taken = true;
        this.weapon = 'spread';
        this.game.audio.sfx('unlock');
        this.setFeed('Капсула с шишками! Оружие — ВЕЕР ×3. Теперь палим веером!');
        this.showBanner('ВЕЕР ×3!', 'капсула подобрана');
        this.spawnParticles(c.x, c.y, 10, '#ffd66a');
      }
    }
  }

  updateCamera(dt) {
    const p = this.player;
    const target = clamp(p.x - this.viewW * 0.33, 0, WORLD_W - this.viewW);
    this.cameraX += (target - this.cameraX) * (1 - Math.exp(-6 * dt));
    this.cameraX = clamp(this.cameraX, 0, WORLD_W - this.viewW);
    if (!this.bossTriggered && p.x > BOSS_TRIGGER) {
      this.bossTriggered = true;
      this.createBoss();
    }
  }

  createBoss() {
    this.boss = { x: BOSS_X, y: GROUND, w: 82, h: 96, hp: 52, maxHp: 52, timer: 1.7, charge: 0, pattern: 0, next: 'fan', flash: 0, dying: 0, dead: false, t: 0 };
    this.bossbarEl.hidden = false;
    this.showBanner('ПЕНЬ-ПАТРИАРХ', 'хозяин чащи');
    this.setFeed('Чаща кончается. Навстречу — ПЕНЬ-ПАТРИАРХ. Вали его, отряд!');
    this.game.audio.sfx('whistle');
  }

  bossRect() {
    const b = this.boss;
    return { x: b.x - b.w / 2, y: b.y - b.h, w: b.w, h: b.h };
  }

  updateBoss(dt) {
    const b = this.boss;
    if (!b) return;
    b.t += dt;
    b.flash = Math.max(0, b.flash - dt);
    if (b.dying > 0) {
      b.dying -= dt;
      if (Math.random() < dt * 30) this.spawnParticles(b.x - 30 + Math.random() * 60, b.y - 20 - Math.random() * 60, 2, '#ffd66a');
      if (b.dying <= 0) {
        b.dead = true;
        this.bossbarEl.hidden = true;
        this.win();
      }
      return;
    }
    if (b.dead) return;
    const p = this.player;
    if (p.x + 7 > b.x - b.w / 2 && p.x - 7 < b.x + b.w / 2 && p.y > b.y - b.h && p.y - p.h < b.y) this.hurtPlayer();
    if (this.phase !== 'play') return;
    const enraged = b.hp < b.maxHp * 0.5;
    if (b.charge > 0) {
      b.charge -= dt;
      if (b.charge <= 0) this.bossAttack(b.next, enraged);
    } else {
      b.timer -= dt;
      if (b.timer <= 0) {
        b.pattern = 1 - b.pattern;
        b.next = b.pattern === 0 ? 'fan' : 'slam';
        b.charge = enraged ? 0.4 : 0.55;
        b.timer = (b.pattern === 0 ? 1.9 : 2.8) * (enraged ? 0.72 : 1);
      }
    }
  }

  bossAttack(kind, enraged) {
    const b = this.boss;
    const p = this.player;
    if (kind === 'fan') {
      const sx = b.x - 18, sy = b.y - 72;
      const base = Math.atan2((p.y - 16) - sy, p.x - sx);
      const n = enraged ? 7 : 5;
      for (let i = 0; i < n; i++) {
        const a = base + (i - (n - 1) / 2) * 0.16;
        this.spawnEnemyBullet(sx, sy, Math.cos(a) * 112, Math.sin(a) * 112, 'spore');
      }
      this.game.audio.sfx('plop');
    } else {
      this.spawnBarkWave(b.x - 30, -1);
      this.spawnBarkWave(b.x + 30, 1);
      this.spawnBarkWave(b.x - 30, -1.45);
      this.spawnBarkWave(b.x + 30, 1.45);
      this.shake = Math.max(this.shake, 8);
      this.game.audio.sfx('thunk');
    }
  }

  spawnParticles(x, y, count, color) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 25 + Math.random() * 95;
      this.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 25, life: 0.45 + Math.random() * 0.35, max: 0.8, size: 1 + Math.floor(Math.random() * 3), color });
    }
  }

  spawnDust(x, y, count) {
    for (let i = 0; i < count; i++) {
      this.particles.push({ x: x + (Math.random() - 0.5) * 14, y: y - 1, vx: (Math.random() - 0.5) * 30, vy: -8 - Math.random() * 24, life: 0.32 + Math.random() * 0.2, max: 0.52, size: 1 + Math.floor(Math.random() * 2), color: '#c9c08e' });
    }
  }

  updateParticles(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const q = this.particles[i];
      q.life -= dt;
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      q.vy += 260 * dt;
      if (q.life <= 0) this.particles.splice(i, 1);
    }
  }

  updateHud() {
    const pct = Math.round(clamp((this.boss && this.boss.dead ? 1 : Math.min(1, this.player.x / BOSS_X)), 0, 1) * 100);
    if (this.progressFill) this.progressFill.style.width = `${pct}%`;
    if (this.progressText) this.progressText.textContent = `ЧАЩА · ${pct}%`;
    if (this.weaponEl) this.weaponEl.textContent = this.weapon === 'spread' ? 'ВЕЕР ×3' : 'САМОПАЛ';
    if (this.timeEl) {
      const t = Math.floor(this.elapsed);
      const text = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
      if (this.timeEl.textContent !== text) this.timeEl.textContent = text;
    }
    if (this.boss && !this.boss.dead) {
      this.bossbarEl.hidden = false;
      this.bossfillEl.style.width = `${Math.max(0, Math.round((this.boss.hp / this.boss.maxHp) * 100))}%`;
    }
  }

  win() {
    if (this.phase !== 'play') return;
    this.phase = 'done';
    this.won = true;
    this.el.classList.add('done');
    this.keys.clear();
    this.touchDir = { up: false, down: false, left: false, right: false };
    this.touchFire = false;
    const prog = this.progress.contra;
    const first = !prog.done;
    prog.done = true;
    prog.wins = (prog.wins || 0) + 1;
    const secs = Math.round(this.elapsed * 10) / 10;
    if (!prog.best || secs < prog.best) prog.best = secs;
    this.game.addVibe(first ? 300 : 80);
    this.game.audio.sfx('win');
    if (first) {
      this.game.ui.toast({ icon: '🌲', title: 'Чаща пройдена!', text: '+300 вайба · отряд «Луговая» пробился сквозь грибы, пни и крапиву.' });
    }
    this.showSummary(true);
    this.game.progressChanged();
  }

  gameOver() {
    if (this.phase !== 'play') return;
    this.phase = 'done';
    this.won = false;
    this.el.classList.add('done');
    this.keys.clear();
    this.touchDir = { up: false, down: false, left: false, right: false };
    this.touchFire = false;
    this.game.audio.sfx('lose');
    this.showSummary(false);
  }

  showSummary(win) {
    const t = Math.floor(this.elapsed);
    const time = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
    this.summaryEl.hidden = false;
    this.bossbarEl.hidden = true;
    this.summaryEl.innerHTML = [
      '<div class="fb-summary-card ct-summary-card">',
      `  <div class="fb-summary-icon">${win ? '🌲' : '🥀'}</div>`,
      '  <div class="mini-kicker">лесная тропа · отряд «Луговая» · contra в лесу</div>',
      `  <h3>${win ? 'ЧАЩА ПОКОРЕНА!' : 'ЧАЩА НЕ ПУСТИЛА'}</h3>`,
      '  <div class="ct-summary-stats">',
      `    <div><b>${win ? this.lives : 0}</b><span>бойцов в строю</span></div>`,
      `    <div><b>${time}</b><span>в чаще</span></div>`,
      `    <div><b>${this.defeated}</b><span>грибов, пней и крапивы</span></div>`,
      '  </div>',
      `  <p class="fb-summary-note">${win ? 'Отряд «Луговая» пробился сквозь чащу: мухоморы рассыпались спорами, пни перестали топать, крапива полегла, а сам Пень-Патриарх рухнул. Дорога в лес открыта!' : 'Лес оказался сильнее: грибы заплевали спорами, пни оттоптали ноги, крапива обожгла. Собери отряд, переведи дух — и снова на тропу!'}</p>`,
      '  <div class="fb-summary-actions">',
      '    <button class="btn ghost" type="button" data-ct-again>Ещё раз <kbd>R</kbd></button>',
      '    <button class="btn primary" type="button" data-ct-done>На Луговую <kbd>Пробел</kbd></button>',
      '  </div>',
      '</div>',
    ].join('\n');
  }

  restart() {
    if (this.phase !== 'done') return;
    this.resetLevel();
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
    if (['KeyA', 'KeyD', 'KeyW', 'KeyS', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyJ', 'KeyX'].includes(e.code)) {
      e.preventDefault();
      this.keys.add(e.code);
      return;
    }
    if (e.code === 'Space') {
      e.preventDefault();
      if (!e.repeat) this.jumpBuffer = 0.14;
    }
  }

  onKeyUp(e) {
    this.keys.delete(e.code);
  }

  dispose() {
    window.removeEventListener('resize', this.resizeHandler);
    super.dispose();
  }

  // --- rendering -----------------------------------------------------------
  render() {
    const ctx = this.ctx;
    if (!ctx) return;
    const w = this.viewW, cam = this.cameraX;
    const t = this.elapsed;
    ctx.save();
    if (this.shake > 0.1) ctx.translate(Math.round((Math.random() - 0.5) * this.shake), Math.round((Math.random() - 0.5) * this.shake * 0.7));
    this.drawBackground(ctx, cam, t);
    this.drawGround(ctx, cam, t);
    this.drawForeground(ctx, cam, t, w);
    this.drawPlatforms(ctx, cam);
    this.drawPickups(ctx, cam, t);
    for (const e of this.enemies) if (!e.dead && e.awake && e.x > cam - 60 && e.x < cam + w + 60) this.drawEnemy(ctx, e, cam, t);
    if (this.boss && !this.boss.dead) this.drawBoss(ctx, this.boss, cam, t);
    this.drawHero(ctx, cam, t);
    this.drawBullets(ctx, cam, t);
    this.drawParticles(ctx, cam);
    ctx.restore();
    if (this.flashScreen > 0) {
      ctx.fillStyle = `rgba(255, 221, 150, ${Math.min(0.65, this.flashScreen * 2)})`;
      ctx.fillRect(0, 0, w, VIEW_H);
    }
    // subtle scanlines make the canvas read as a retro cartridge
    ctx.fillStyle = 'rgba(0, 0, 0, 0.055)';
    for (let y = 0; y < VIEW_H; y += 4) ctx.fillRect(0, y, w, 1);
  }

  drawBackground(ctx, cam, t) {
    const w = this.viewW;
    // deep forest sky
    const g = ctx.createLinearGradient(0, 0, 0, VIEW_H);
    g.addColorStop(0, '#0b2521');
    g.addColorStop(0.38, '#1c4335');
    g.addColorStop(0.75, '#4f744c');
    g.addColorStop(1, '#79935c');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, VIEW_H);
    // light shafts from the canopy
    ctx.save();
    ctx.globalAlpha = 0.08;
    for (let i = 0; i < 4; i++) {
      const sx = ((i * 181 - cam * 0.12) % (w + 170) + w + 170) % (w + 170) - 70;
      ctx.fillStyle = i % 2 ? '#f5e6a8' : '#cfe6b3';
      ctx.beginPath();
      ctx.moveTo(sx, 0); ctx.lineTo(sx + 42 + i * 8, 0); ctx.lineTo(sx + 118, 240); ctx.lineTo(sx + 38, 240);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    // far tree silhouettes
    for (const tr of this.bg.far) {
      let sx = tr.x - cam * 0.22;
      sx = ((sx % 1340) + 1340) % 1340 - 60;
      if (sx < -100 || sx > w + 100) continue;
      ctx.fillStyle = '#163a30';
      ctx.fillRect(Math.round(sx), 60, Math.round(tr.w), 180);
      ctx.fillStyle = '#1d4638';
      for (let k = 0; k < 5; k++) {
        const cx = sx + tr.w / 2 + (k - 2) * 11 + (tr.kind ? 5 : 0);
        const cy = 48 + (k % 2) * 7 - (k === 2 ? 11 : 0);
        ctx.beginPath();
        ctx.ellipse(Math.round(cx), cy, 17 + (k % 2) * 7, 14 + (k % 2) * 4, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // mist band
    ctx.fillStyle = 'rgba(156, 188, 142, 0.16)';
    ctx.fillRect(0, 152, w, 38);
    // mid trunks and hanging vines
    for (const tr of this.bg.mid) {
      let sx = tr.x - cam * 0.52;
      sx = ((sx % 1500) + 1500) % 1500 - 80;
      if (sx < -110 || sx > w + 110) continue;
      ctx.fillStyle = '#112c26';
      ctx.fillRect(Math.round(sx - tr.w / 2 - 3), 0, Math.round(tr.w + 6), 214);
      ctx.fillStyle = '#2a4d3b';
      ctx.fillRect(Math.round(sx - tr.w / 2), 0, Math.round(tr.w), 214);
      ctx.fillStyle = '#3d6145';
      ctx.fillRect(Math.round(sx - tr.w / 2 + 3), 0, 3, 214);
      const crown = [[-29, 30], [0, 26], [27, 32], [-18, 13], [10, 11], [31, 15], [-33, 48], [1, 44], [28, 47]];
      for (let k = 0; k < crown.length; k++) {
        ctx.fillStyle = k % 3 === 0 ? '#1d4635' : k % 3 === 1 ? '#163d2f' : '#123528';
        const cx = sx + crown[k][0] * (tr.w / 22);
        ctx.beginPath();
        ctx.ellipse(Math.round(cx), crown[k][1], 21 + (k % 3) * 4, 13 + (k % 2) * 3, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      if (tr.vine) {
        ctx.fillStyle = '#446b4a';
        const vx = Math.round(sx + tr.w / 2 + 6);
        for (let y = 0; y < 118; y += 5) ctx.fillRect(vx + (y % 15 < 7 ? 0 : 1), y, 2, 5);
        for (let y = 24; y < 110; y += 36) { ctx.fillRect(vx - 2, y, 6, 2); ctx.fillRect(vx + 2, y + 2, 4, 2); }
      }
    }
    // fireflies
    for (const f of this.flies) {
      let sx = f.x - cam * 0.9;
      sx = ((sx % WORLD_W) + WORLD_W) % WORLD_W;
      if (sx < -4 || sx > w + 4) continue;
      const a = 0.25 + 0.45 * (0.5 + 0.5 * Math.sin(t * 1.9 + f.phase));
      ctx.fillStyle = `rgba(255, 226, 119, ${a})`;
      const fy = f.y + Math.sin(t * f.speed * 0.3 + f.phase) * 6;
      ctx.fillRect(Math.round(sx), Math.round(fy), 2, 2);
    }
  }

  drawGround(ctx, cam, t) {
    const w = this.viewW;
    // trail floor
    ctx.fillStyle = '#13271f';
    ctx.fillRect(0, GROUND, w, VIEW_H - GROUND);
    ctx.fillStyle = '#263f2e';
    ctx.fillRect(0, GROUND, w, 7);
    ctx.fillStyle = '#3f6442';
    ctx.fillRect(0, GROUND, w, 2);
    ctx.fillStyle = '#1b3025';
    for (let yy = GROUND + 12; yy < VIEW_H; yy += 7) ctx.fillRect(0, yy, w, 1);
    // ground details in world coordinates
    for (const d of this.bg.ground) {
      const sx = d.x - cam;
      if (sx < -8 || sx > w + 8) continue;
      if (d.kind === 0) {
        ctx.fillStyle = '#596c42';
        ctx.fillRect(Math.round(sx), GROUND - 1, d.s, 3);
        ctx.fillRect(Math.round(sx + 1), GROUND - 3, 1, 3);
      } else if (d.kind === 1) {
        ctx.fillStyle = '#8b9878';
        ctx.fillRect(Math.round(sx), GROUND + d.y, d.s + 1, 2);
        ctx.fillStyle = '#6a795d';
        ctx.fillRect(Math.round(sx + 1), GROUND + d.y, Math.max(1, d.s - 1), 1);
      } else if (d.kind === 2) {
        ctx.fillStyle = '#6d593a';
        ctx.fillRect(Math.round(sx), GROUND + d.y, d.s + 2, 1);
      } else {
        ctx.fillStyle = '#76503c';
        ctx.fillRect(Math.round(sx), GROUND + d.y, d.s, 1);
      }
    }
    // grass tufts (foreground path edge like a strip of wild forest)
    for (const f of this.bg.ferns) {
      const sx = f.x - cam;
      if (sx < -14 || sx > w + 14) continue;
      const h = 6 * f.s;
      const sway = Math.sin(t * 1.6 + f.sway) * 1.5;
      ctx.fillStyle = '#2d5139';
      ctx.fillRect(Math.round(sx), GROUND - h, 1, h);
      ctx.fillRect(Math.round(sx - 3 + sway), GROUND - h + 2, 3, 1);
      ctx.fillRect(Math.round(sx + 1 + sway), GROUND - h + 4, 3, 1);
    }
  }

  drawPlatforms(ctx, cam) {
    for (const pl of PLATFORMS) {
      const sx = pl.x - cam;
      if (sx > this.viewW + 20 || sx + pl.w < -20) continue;
      ctx.fillStyle = '#402b20';
      ctx.fillRect(Math.round(sx), pl.y, pl.w, 15);
      ctx.fillStyle = '#6e4a30';
      ctx.fillRect(Math.round(sx), pl.y, pl.w, 4);
      ctx.fillStyle = '#8a603b';
      ctx.fillRect(Math.round(sx + 4), pl.y + 2, pl.w - 8, 1);
      ctx.fillStyle = '#2f4731';
      ctx.fillRect(Math.round(sx + 4), pl.y - 2, pl.w - 12, 3);
      ctx.fillStyle = '#486f4c';
      ctx.fillRect(Math.round(sx + 12), pl.y - 3, 14, 2);
      ctx.fillStyle = '#26351f';
      for (let k = 0; k < 4; k++) ctx.fillRect(Math.round(sx + 12 + k * 19), pl.y + 5, 2, 8);
      // stub branches
      ctx.fillStyle = '#543a27';
      ctx.fillRect(Math.round(sx + pl.w - 8), pl.y + 9, 9, 3);
      ctx.fillRect(Math.round(sx + 5), pl.y - 2, 2, 7);
    }
  }

  drawPickups(ctx, cam, t) {
    for (const c of this.pickups) {
      if (c.taken) continue;
      const sx = c.x - cam;
      if (sx < -20 || sx > this.viewW + 20) continue;
      const bob = Math.sin(t * 3 + c.x) * 2;
      const y = c.y + bob;
      ctx.fillStyle = 'rgba(255, 220, 116, 0.14)';
      ctx.beginPath(); ctx.arc(Math.round(sx), Math.round(y + 5), 12, 0, Math.PI * 2); ctx.fill();
      // a little pinecone cartridge
      ctx.fillStyle = '#5a3d29';
      ctx.fillRect(Math.round(sx - 5), Math.round(y), 10, 12);
      ctx.fillStyle = '#b77b42';
      ctx.fillRect(Math.round(sx - 4), Math.round(y + 1), 8, 3);
      ctx.fillRect(Math.round(sx - 3), Math.round(y + 5), 6, 2);
      ctx.fillRect(Math.round(sx - 2), Math.round(y + 9), 4, 2);
      ctx.fillStyle = '#ffe27a';
      ctx.fillRect(Math.round(sx - 2), Math.round(y + 2), 4, 1);
      ctx.fillStyle = '#f6e9c0';
      ctx.fillRect(Math.round(sx - 1), Math.round(y - 4), 2, 3);
    }
  }

  drawEnemy(ctx, e, cam, t) {
    const sx = e.x - cam;
    if (e.flash > 0) ctx.globalAlpha = 0.55 + 0.45 * Math.sin(e.flash * 140);
    if (e.type === 'mush') this.drawMushroom(ctx, e, sx, t);
    else if (e.type === 'stump') this.drawStump(ctx, e, sx, t);
    else this.drawNettle(ctx, e, sx, t);
    ctx.globalAlpha = 1;
  }

  drawMushroom(ctx, e, sx, t) {
    const x = Math.round(sx), y = Math.round(e.y);
    const bob = e.charge > 0 ? Math.sin(t * 50) * 1.5 : Math.sin(t * 4 + e.id) * 0.8;
    // shadow
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fillRect(x - 9, y - 1, 18, 3);
    // feet
    ctx.fillStyle = '#d6c29b';
    ctx.fillRect(x - 6, y - 4, 4, 4);
    ctx.fillRect(x + 2, y - 4, 4, 4);
    // stem
    ctx.fillStyle = '#f0e1bc';
    ctx.fillRect(x - 4, y - 15 + bob, 8, 11);
    ctx.fillStyle = '#cfbb92';
    ctx.fillRect(x - 1, y - 13 + bob, 2, 7);
    // eyes
    ctx.fillStyle = '#2b2320';
    ctx.fillRect(x - 3, y - 12 + bob, 2, 2);
    ctx.fillRect(x + 1, y - 12 + bob, 2, 2);
    // cap
    ctx.fillStyle = '#b5322c';
    ctx.fillRect(x - 9, y - 22 + bob, 18, 6);
    ctx.fillRect(x - 12, y - 19 + bob, 24, 5);
    ctx.fillStyle = '#d94a3a';
    ctx.fillRect(x - 8, y - 23 + bob, 13, 2);
    ctx.fillStyle = '#ffe9c8';
    ctx.fillRect(x - 7, y - 22 + bob, 4, 4);
    ctx.fillRect(x + 3, y - 20 + bob, 5, 4);
    ctx.fillRect(x - 1, y - 17 + bob, 3, 2);
    if (e.charge > 0) {
      ctx.fillStyle = 'rgba(255, 245, 185, 0.55)';
      ctx.fillRect(x - 11, y - 23 + bob, 22, 12);
    }
    if (e.hp < e.maxHp) { this.drawEnemyHp(ctx, x, y - 28, e.hp / e.maxHp); }
  }

  drawStump(ctx, e, sx, t) {
    const x = Math.round(sx), y = Math.round(e.y);
    const jumping = e.jumping;
    const wind = e.timer < 0.6 && !jumping ? 1 : 0;
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.fillRect(x - 15, GROUND - 1, 30, 4);
    const top = y - 31 + (wind ? Math.sin(t * 60) : 0) * 0.8;
    ctx.fillStyle = '#4c2f22';
    ctx.fillRect(x - 15, y - 29, 30, 24);
    ctx.fillRect(x - 12, y - 34, 24, 6);
    ctx.fillStyle = '#855431';
    ctx.fillRect(x - 12, y - 28, 24, 17);
    ctx.fillStyle = '#a66a3c';
    ctx.fillRect(x - 8, y - 26, 4, 14);
    ctx.fillRect(x + 7, y - 17, 4, 5);
    // mossy top
    ctx.fillStyle = '#507c4d';
    ctx.fillRect(x - 13, y - 36, 26, 5);
    ctx.fillStyle = '#7ea35a';
    ctx.fillRect(x - 8, y - 38, 12, 3);
    ctx.fillStyle = '#2f4e31';
    ctx.fillRect(x - 2, y - 24, 2, 5);
    // angry face
    ctx.fillStyle = '#f0d69a';
    ctx.fillRect(x - 8, y - 21, 5, 3);
    ctx.fillRect(x + 3, y - 21, 5, 3);
    ctx.fillStyle = '#1e1714';
    ctx.fillRect(x - 6, y - 20, 2, 2);
    ctx.fillRect(x + 4, y - 20, 2, 2);
    ctx.fillRect(x - 3, y - 13, 6, 3);
    // roots / feet
    ctx.fillStyle = '#3b241b';
    ctx.fillRect(x - 15, y - 5, 7, 5);
    ctx.fillRect(x + 8, y - 5, 7, 5);
    ctx.fillStyle = '#b37443';
    for (let i = 0; i < 4; i++) ctx.fillRect(x - 10 + i * 6, y - 28, 1, 17);
    // little mushrooms on the stump
    ctx.fillStyle = '#b73e30';
    ctx.fillRect(x - 5, y - 39, 5, 3);
    ctx.fillRect(x + 5, y - 37, 4, 2);
    if (e.charge > 0 && !jumping) {
      ctx.fillStyle = 'rgba(255, 208, 105, 0.3)';
      ctx.fillRect(x - 16, y - 40, 32, 40);
    }
    if (jumping) ctx.fillRect(x - 12, y - 40, 24, 2);
    if (e.hp < e.maxHp) this.drawEnemyHp(ctx, x, y - 45, e.hp / e.maxHp);
  }

  drawNettle(ctx, e, sx, t) {
    const x = Math.round(sx), y = Math.round(e.y);
    const sway = Math.sin(t * 2.2 + e.id) * (e.charge > 0 ? 3 : 1.2);
    ctx.fillStyle = 'rgba(0,0,0,0.24)';
    ctx.fillRect(x - 9, GROUND - 1, 18, 3);
    const H = 42;
    ctx.fillStyle = '#2e6036';
    ctx.fillRect(x, y - H, 3, H);
    const leaf = (ly, dir, w) => {
      ctx.fillStyle = dir < 0 ? '#4f9a50' : '#65b25d';
      ctx.beginPath();
      ctx.moveTo(x + 1 + sway * ((y - ly) / H), ly);
      ctx.lineTo(x + 1 + dir * w + sway * ((y - ly) / H), ly - 4);
      ctx.lineTo(x + 1 + dir * (w - 3) + sway * ((y - ly) / H), ly + 3);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#7fd170';
      ctx.fillRect(x + 1 + dir * 3 + sway * ((y - ly) / H), ly - 1, Math.max(1, w - 6), 1);
    };
    for (let k = 0; k < 4; k++) {
      const ly = y - 10 - k * 8;
      leaf(ly, k % 2 ? 1 : -1, 9 + (k === 0 ? 3 : 0));
      leaf(ly - 3, k % 2 ? -1 : 1, 6);
    }
    // flowers / eyes
    ctx.fillStyle = '#c54c48';
    ctx.fillRect(x - 2 + sway, y - H - 4, 6, 5);
    ctx.fillStyle = '#f3d47d';
    ctx.fillRect(x + sway, y - H - 2, 2, 2);
    ctx.fillStyle = '#f4e6b0';
    ctx.fillRect(x - 1 + sway, y - 24, 2, 2);
    ctx.fillRect(x + 2 + sway, y - 24, 2, 2);
    ctx.fillStyle = '#19311d';
    ctx.fillRect(x + sway, y - 23, 1, 1);
    ctx.fillRect(x + 3 + sway, y - 23, 1, 1);
    if (e.charge > 0) {
      ctx.fillStyle = 'rgba(192, 255, 137, 0.35)';
      ctx.fillRect(x - 10 + sway, y - H - 8, 20, H + 8);
    }
    if (e.hp < e.maxHp) this.drawEnemyHp(ctx, x + 1, y - H - 11, e.hp / e.maxHp);
  }

  drawEnemyHp(ctx, cx, y, frac) {
    ctx.fillStyle = 'rgba(10, 20, 15, 0.75)';
    ctx.fillRect(Math.round(cx - 10), Math.round(y), 20, 3);
    ctx.fillStyle = '#d65a44';
    ctx.fillRect(Math.round(cx - 9), Math.round(y + 1), Math.max(1, Math.round(18 * clamp(frac, 0, 1))), 1);
  }

  drawBoss(ctx, b, cam, t) {
    const x = Math.round(b.x - cam), y = Math.round(b.y);
    const hit = b.flash > 0;
    const dying = b.dying > 0;
    const ex = dying ? (Math.random() - 0.5) * 6 : 0;
    const ey = dying ? (Math.random() - 0.5) * 6 : 0;
    ctx.save();
    ctx.translate(Math.round(ex), Math.round(ey));
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(x - 45, GROUND - 2, 90, 7);
    // massive roots and trunk
    ctx.fillStyle = '#3d241a';
    ctx.fillRect(x - 38, y - 70, 76, 66);
    ctx.fillRect(x - 48, y - 20, 16, 20);
    ctx.fillRect(x + 32, y - 20, 16, 20);
    ctx.fillStyle = '#734629';
    ctx.fillRect(x - 30, y - 66, 60, 56);
    ctx.fillStyle = '#95613a';
    ctx.fillRect(x - 22, y - 63, 8, 48);
    ctx.fillRect(x + 22, y - 40, 5, 28);
    ctx.fillStyle = '#2d1d17';
    ctx.fillRect(x - 2, y - 61, 3, 28);
    ctx.fillRect(x + 12, y - 32, 3, 18);
    // mossy shoulders
    ctx.fillStyle = '#426d3e';
    ctx.fillRect(x - 42, y - 76, 84, 10);
    ctx.fillStyle = '#78a456';
    ctx.fillRect(x - 30, y - 80, 30, 5);
    ctx.fillRect(x + 8, y - 79, 20, 4);
    // huge mushroom cap
    ctx.fillStyle = '#8f2c2b';
    ctx.fillRect(x - 39, y - 103, 78, 15);
    ctx.fillRect(x - 30, y - 112, 60, 10);
    ctx.fillRect(x - 16, y - 118, 32, 7);
    ctx.fillStyle = '#bd3c32';
    ctx.fillRect(x - 30, y - 110, 52, 5);
    ctx.fillRect(x - 38, y - 101, 20, 4);
    ctx.fillStyle = '#ffe2b4';
    ctx.fillRect(x - 31, y - 105, 9, 8);
    ctx.fillRect(x + 12, y - 108, 11, 7);
    ctx.fillRect(x - 10, y - 115, 8, 6);
    ctx.fillRect(x + 24, y - 99, 7, 5);
    ctx.fillStyle = '#4b7c45';
    ctx.fillRect(x - 40, y - 92, 9, 10);
    ctx.fillRect(x + 27, y - 76, 8, 15);
    // arms / vines
    ctx.fillStyle = '#2e5734';
    ctx.fillRect(x - 58, y - 56, 20, 5);
    ctx.fillRect(x + 40, y - 56, 20, 5);
    ctx.fillStyle = '#6aab58';
    ctx.fillRect(x - 64, y - 59, 8, 10);
    ctx.fillRect(x + 57, y - 59, 8, 10);
    ctx.fillStyle = '#b3473b';
    ctx.fillRect(x - 60, y - 48, 4, 6);
    ctx.fillRect(x + 58, y - 48, 4, 6);
    // glowing eyes and maw
    ctx.fillStyle = '#1a0f0d';
    ctx.fillRect(x - 24, y - 57, 19, 13);
    ctx.fillRect(x + 6, y - 57, 19, 13);
    ctx.fillStyle = '#ffd866';
    ctx.fillRect(x - 18, y - 52, 8, 7);
    ctx.fillRect(x + 12, y - 52, 8, 7);
    ctx.fillStyle = '#2b1412';
    ctx.fillRect(x - 4, y - 52, 5, 8);
    ctx.fillRect(x - 18, y - 36, 34, 11);
    ctx.fillStyle = '#f1d28d';
    for (let k = 0; k < 4; k++) ctx.fillRect(x - 16 + k * 9, y - 36, 5, 5);
    ctx.fillStyle = '#ffb85c';
    ctx.fillRect(x - 13, y - 28, 25, 3);
    // small mushrooms growing on boss
    ctx.fillStyle = '#d0b95d';
    ctx.fillRect(x - 47, y - 82, 8, 5);
    ctx.fillRect(x - 49, y - 85, 12, 4);
    ctx.fillStyle = hit || dying ? 'rgba(255, 244, 208, 0.6)' : 'rgba(0,0,0,0)';
    ctx.fillRect(x - 42, y - 78, 84, 78);
    ctx.restore();
    // charge telegraph: glowing spores at arms
    if (b.charge > 0 && !dying) {
      const glow = 2 + Math.abs(Math.sin(t * 30)) * 3;
      ctx.fillStyle = 'rgba(255, 220, 115, 0.5)';
      ctx.fillRect(Math.round(x - 62 - glow), Math.round(y - 63 - glow), 8 + glow * 2, 8 + glow * 2);
      ctx.fillRect(Math.round(x + 55 - glow), Math.round(y - 63 - glow), 8 + glow * 2, 8 + glow * 2);
    }
  }

  drawHero(ctx, cam, t) {
    const p = this.player;
    const hero = this.squadOrder[this.heroIdx];
    if (!hero) return;
    const sx = Math.round(p.x - cam);
    const y = Math.round(p.y);
    if (this.invincible > 0 && Math.floor(t * 22) % 2 === 0) return;
    // shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
    ctx.fillRect(sx - 9, Math.round(Math.min(p.y, GROUND)) - 1, 18, 3);
    ctx.save();
    ctx.translate(sx, y);
    ctx.scale(p.facing, p.crouch ? 0.68 : 1);
    const step = p.onGround && Math.abs(p.vx) > 1 ? Math.sin(p.walkT) : 0;
    // legs
    ctx.fillStyle = hero.pants;
    ctx.fillRect(-6, -10 - (step > 0 ? 2 : 0), 5, 9);
    ctx.fillRect(1, -10 - (step < 0 ? 2 : 0), 5, 9);
    ctx.fillStyle = hero.boot;
    ctx.fillRect(-7, -2, 7, 2);
    ctx.fillRect(1, -2, 7, 2);
    ctx.fillStyle = '#f3e8cb';
    ctx.fillRect(-6, -7, 4, 2);
    ctx.fillRect(2, -7, 4, 2);
    // torso
    ctx.fillStyle = hero.shirt;
    ctx.fillRect(-6, -21, 12, 11);
    if (hero.stripe) {
      ctx.fillStyle = hero.shirt2;
      ctx.fillRect(-6, -19, 12, 2);
      ctx.fillRect(-6, -15, 12, 2);
    } else {
      ctx.fillStyle = hero.shirt2;
      ctx.fillRect(-6, -12, 12, 2);
    }
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(-5, -20, 2, 8);
    ctx.fillStyle = hero.skin;
    ctx.fillRect(5, -19, 4, 4);
    ctx.fillRect(6, -24, 3, 5);
    // head
    ctx.fillStyle = hero.skin;
    ctx.fillRect(-5, -31, 10, 10);
    ctx.fillStyle = hero.hair;
    ctx.fillRect(-5, -33, 10, 3);
    ctx.fillRect(-6, -31, 2, 5);
    ctx.fillStyle = hero.bandana;
    ctx.fillRect(-6, -29, 12, 3);
    ctx.fillRect(-10 - Math.round(step * 1.5), -28, 5, 2);
    ctx.fillRect(-11 - Math.round(step * 1.5), -26, 4, 2);
    ctx.fillStyle = '#2a211c';
    ctx.fillRect(2, -26, 2, 2);
    // gun arm
    const aim = p.aim;
    ctx.fillStyle = '#26302d';
    if (aim === 'up') {
      ctx.fillRect(5, -40, 4, 16);
      ctx.fillStyle = '#ffe27a'; ctx.fillRect(5, -43, 4, 3);
    } else if (aim === 'diagUp') {
      ctx.fillRect(4, -28, 4, 10); ctx.fillRect(8, -35, 4, 8); ctx.fillRect(11, -39, 3, 5);
      ctx.fillStyle = '#ffe27a'; ctx.fillRect(13, -42, 2, 3);
    } else if (aim === 'down') {
      ctx.fillRect(5, -18, 4, 15);
      ctx.fillStyle = '#ffe27a'; ctx.fillRect(5, -3, 4, 3);
    } else if (aim === 'diagDown') {
      ctx.fillRect(4, -18, 4, 9); ctx.fillRect(8, -12, 4, 8); ctx.fillRect(11, -6, 3, 5);
      ctx.fillStyle = '#ffe27a'; ctx.fillRect(13, -3, 2, 3);
    } else {
      ctx.fillStyle = '#e3c48d';
      ctx.fillRect(4, -20, 6, 4);
      ctx.fillStyle = this.weapon === 'spread' ? '#f0b34e' : '#2b3330';
      ctx.fillRect(7, -20, 12, 4);
      ctx.fillRect(10, -17, 3, 3);
      ctx.fillStyle = this.weapon === 'spread' ? '#ffe27a' : '#bfc7b8';
      ctx.fillRect(18, -19, 3, 2);
    }
    ctx.restore();
    // active-hero name tag in the forest (small but readable)
    ctx.fillStyle = 'rgba(8, 20, 15, 0.62)';
    ctx.fillRect(sx - 16, y - 47, 32, 9);
    ctx.fillStyle = '#f4ecd2';
    ctx.font = 'bold 6px Arial';
    ctx.textAlign = 'center';
    ctx.fillText(hero.name, sx, y - 40);
    ctx.textAlign = 'left';
  }

  drawBullets(ctx, cam, t) {
    for (const b of this.bullets) {
      const sx = Math.round(b.x - cam), sy = Math.round(b.y);
      ctx.fillStyle = 'rgba(255, 226, 115, 0.28)';
      ctx.fillRect(sx - 4, sy - 4, 8, 8);
      ctx.fillStyle = '#fff0a8';
      ctx.fillRect(sx - 2, sy - 2, 4, 4);
      ctx.fillStyle = '#ffb94d';
      ctx.fillRect(sx - 4 - Math.sign(b.vx) * 2, sy - 1, 4, 2);
    }
    for (const b of this.ebullets) {
      const sx = Math.round(b.x - cam), sy = Math.round(b.y);
      if (b.type === 'spore') {
        ctx.fillStyle = 'rgba(255, 194, 77, 0.22)';
        ctx.beginPath(); ctx.arc(sx, sy, 7, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#f5b34f'; ctx.fillRect(sx - 3, sy - 3, 6, 6);
        ctx.fillStyle = '#ffe58a'; ctx.fillRect(sx - 2, sy - 2, 2, 2);
      } else if (b.type === 'sting') {
        ctx.fillStyle = 'rgba(177, 232, 109, 0.2)';
        ctx.beginPath(); ctx.arc(sx, sy, 6, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#8bd56a'; ctx.fillRect(sx - 3, sy - 2, 7, 4);
        ctx.fillStyle = '#e2f7a2'; ctx.fillRect(sx + 1, sy - 1, 3, 2);
      } else if (b.type === 'bark') {
        ctx.fillStyle = '#6a4126';
        ctx.fillRect(sx - 6, sy - 3, 12, 8);
        ctx.fillStyle = '#a36a3e';
        ctx.fillRect(sx - 4 + Math.sign(b.vx) * 2, sy - 5, 7, 4);
        ctx.fillRect(sx + Math.sign(b.vx) * 6 - 2, sy - 2, 4, 5);
        ctx.fillStyle = '#e1c086';
        ctx.fillRect(sx - 1, sy - 1, 2, 2);
      }
    }
  }

  drawParticles(ctx, cam) {
    for (const q of this.particles) {
      ctx.globalAlpha = Math.max(0, q.life / q.max);
      ctx.fillStyle = q.color;
      ctx.fillRect(Math.round(q.x - cam), Math.round(q.y), q.size, q.size);
    }
    ctx.globalAlpha = 1;
  }

  drawForeground(ctx, cam, t, w) {
    // big dark fern fronds creeping in from the bottom corners
    ctx.save();
    ctx.globalAlpha = 0.85;
    for (let corner = 0; corner < 2; corner++) {
      const baseX = corner === 0 ? -6 : w + 6;
      const dir = corner === 0 ? 1 : -1;
      for (let k = 0; k < 5; k++) {
        const len = 38 + k * 11;
        const bend = Math.sin(t * 1.25 + k + corner) * 3;
        ctx.strokeStyle = k % 2 ? '#102b20' : '#163827';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(baseX, 270);
        ctx.quadraticCurveTo(baseX + dir * (len * 0.45), 232 - k * 3, baseX + dir * len, 194 - k * 10 + bend);
        ctx.stroke();
        for (let j = 1; j < 5; j++) {
          const u = j / 5;
          const lx = baseX + dir * len * u;
          const ly = 270 - (270 - (194 - k * 10)) * u;
          ctx.fillStyle = '#173a29';
          ctx.beginPath();
          ctx.ellipse(lx, ly, 7 - j * 0.6, 2, dir * 0.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    ctx.restore();
  }
}

// The playable logic above stays the same; this mixin replaces the old 2D canvas drawing
// with a low-poly three.js diorama in the warm style of «Луговая».
Object.assign(ContraMini.prototype, contra3dMethods);
