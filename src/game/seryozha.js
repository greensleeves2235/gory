import * as THREE from 'three';
import { MiniBase } from './minigames.js';
import { clamp, G } from './utils.js';
import { stdMat } from './characters.js';

export const SERYOZHA_CODE = '1964';

// Ten chickens that wander onto the road during the Zhiguli drive.
const CHICKEN_SPOTS = [
  [1.8, 51],
  [-1.2, 42],
  [1.4, 33],
  [-1.9, 24],
  [0.2, 15],
  [1.9, 6],
  [-0.5, -3],
  [-2.0, -12],
  [0.8, -21],
  [1.55, -30],
];

function addChickenPart(parent, geo, mat, x = 0, y = 0, z = 0, o = {}) {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  if (o.rx) mesh.rotation.x = o.rx;
  if (o.ry) mesh.rotation.y = o.ry;
  if (o.rz) mesh.rotation.z = o.rz;
  if (o.scale) {
    if (Array.isArray(o.scale)) mesh.scale.set(o.scale[0], o.scale[1], o.scale[2]);
    else mesh.scale.setScalar(o.scale);
  }
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function makeCarChicken() {
  const white = stdMat('#f8f1de', { rough: 0.9 });
  const cream = stdMat('#e6d5af', { rough: 0.9 });
  const wingCream = stdMat('#f1e5c9', { rough: 0.9 });
  const red = stdMat('#ca372c', { rough: 0.7 });
  const beak = stdMat('#efb63e', { rough: 0.72 });
  const foot = stdMat('#dd8934', { rough: 0.8 });
  const dark = stdMat('#2a201a', { rough: 0.5 });
  const whiteEye = stdMat('#fffdf4', { rough: 0.35 });
  const g = new THREE.Group();
  g.name = 'drive-chicken';

  // plump white body
  addChickenPart(g, G.sphere(0.25, 14, 10), white, 0, 0.43, 0, { scale: [0.94, 1.05, 1.22] });
  addChickenPart(g, G.ico(0.115, 1), cream, -0.13, 0.43, -0.22, { scale: [0.7, 0.85, 0.72] });
  addChickenPart(g, G.ico(0.115, 1), cream, 0.13, 0.43, -0.22, { scale: [0.7, 0.85, 0.72] });

  // perky tail fan
  for (let i = 0; i < 3; i++) {
    addChickenPart(g, G.cone(0.085, 0.34, 6), i === 1 ? white : cream, (i - 1) * 0.105, 0.64 + (i === 1 ? 0.03 : 0), -0.31, { rx: -0.92 - (i === 1 ? 0.1 : 0), rz: (i - 1) * -0.22 });
  }

  // folded wings
  for (const s of [-1, 1]) {
    addChickenPart(g, G.sphere(0.16, 10, 7), wingCream, s * 0.225, 0.43, -0.02, { scale: [0.25, 0.68, 0.9], rz: s * 0.14, ry: s * -0.12 });
    addChickenPart(g, G.sphere(0.05, 8, 6), white, s * 0.247, 0.41, -0.11, { scale: [0.24, 0.8, 0.95], rz: s * 0.25 });
  }

  // head group (can peck / nod)
  const head = new THREE.Group();
  head.position.set(0, 0.645, 0.18);
  g.add(head);
  addChickenPart(head, G.sphere(0.132, 13, 9), white, 0, 0, 0, { scale: [0.95, 1.04, 1.0] });
  addChickenPart(head, G.cone(0.055, 0.17, 6), beak, 0, -0.017, 0.15, { rx: Math.PI / 2 });
  addChickenPart(head, G.sphere(0.042, 8, 6), red, 0, -0.102, 0.093, { scale: [0.7, 1.15, 0.7] });
  for (const s of [-1, 1]) {
    addChickenPart(head, G.sphere(0.027, 8, 6), dark, s * 0.061, 0.026, 0.108);
    addChickenPart(head, G.sphere(0.009, 6, 5), whiteEye, s * 0.066, 0.038, 0.127);
  }
  // red comb — three little lobes on top
  addChickenPart(head, G.sphere(0.055, 9, 6), red, 0, 0.125, -0.035, { scale: [0.8, 1.15, 0.85] });
  addChickenPart(head, G.sphere(0.046, 9, 6), red, 0, 0.16, 0.015, { scale: [0.78, 1.05, 0.82] });
  addChickenPart(head, G.sphere(0.04, 9, 6), red, 0, 0.125, 0.06, { scale: [0.75, 0.9, 0.8] });

  // orange legs and flat chicken feet
  for (const s of [-1, 1]) {
    addChickenPart(g, G.cyl(0.022, 0.028, 0.235, 6), foot, s * 0.085, 0.16, 0.025);
    addChickenPart(g, G.box(0.115, 0.035, 0.19), beak, s * 0.085, 0.034, 0.065);
    for (let t = -1; t <= 1; t++) {
      addChickenPart(g, G.box(0.025, 0.028, 0.095), beak, s * 0.085 + t * 0.043, 0.027, 0.155 - Math.abs(t) * 0.02, { ry: t * 0.22 });
    }
  }
  g.userData.head = head;
  return g;
}

function seryozhaScript(mode) {
  const scripts = {
    meet: [
      'Ох!! Кого я вижу! Подходи, подходи, не стесняйся.',
      'Уникально!! Я тут самогонный аппарат ладить собрался, а детали все куда-то подевались.',
      'Нужны четыре штуки: бак, медный змеевик, горелка и крышка с трубочкой. Загогулина!',
      'Хехехе, ну ты!!! Понимаешь!! Собери их по Луговой — а я тебе за это код от сейфа скажу.',
    ],
    collect: [
      'Ох!! Деталей пока маловато. Нужны все четыре: бак, змеевик, горелка и крышка.',
      'Уникально!! Поищи хорошенько — они по Луговой лежат. Хехехе, ну ты!!! Понимаешь!!',
    ],
    code: [
      'Ох!! Да это же все четыре детали! Уникально!!',
      'Держи код от моего сейфа: 1964. Сейф стоит у дома №2, рядом с моей ласточкой.',
      'Хехехе, ну ты!!! Понимаешь!! Только аккуратно за рулём, Загогулина!',
    ],
    waitSafe: [
      'Ох!! Код — 1964. Сейф стоит у дома №2, рядом с машиной. Уникально!!',
      'Загогулина! Если что — я на лавочке, никуда не тороплюсь.',
    ],
    ride: [
      'Ох!! Ключи у тебя! Прокатись по Луговой, а я послушаю, как мотор поёт.',
      'Хехехе, ну ты!!! Понимаешь!! Только не гони, тут люди ходят.',
    ],
    done: [
      'Уникально!! Прокатился — любо-дорого смотреть! Загогулина!',
      'Хехехе, ну ты!!! Понимаешь!! Аппарат я починю, а с тебя — компания за столом.',
    ],
  };
  return scripts[mode] || scripts.done;
}

// ---------------------------------------------------------------------------
// Дядя Сережа — a friendly dialogue scene by the bench
// ---------------------------------------------------------------------------
export class SeryozhaDialog extends MiniBase {
  constructor(game, mode) {
    super(game, 'seryozha');
    this.game = game;
    this.mode = mode;
    this.lines = seryozhaScript(mode);
    this.index = 0;
    this.finished = false;
    this.actor = game.world.seryozha;
    this.actor.mode = 'talk';
    this._savedVisible = game.characters.map((c) => c.root.visible);
    game.characters.forEach((c) => {
      c.root.visible = false;
    });
    this.el.innerHTML = [
      '<div class="sr-hud">',
      '  <div class="sr-top">',
      '    <div class="sr-brand"><span class="sr-icon">🍶</span><div><div class="sr-kicker">местный знаток · лавочка у дома №5</div><b>ДЯДЯ СЕРЕЖА</b></div></div>',
      '    <button class="sr-close" type="button" data-sr-close>уйти <kbd>Esc</kbd></button>',
      '  </div>',
      '  <div class="sr-speech"><span class="sr-name">Дядя Сережа</span><b id="sr-text">…</b><div class="sr-dots" id="sr-dots"></div></div>',
      '  <div class="sr-bottom"><div class="sr-hint">Пробел / Enter — дальше</div><button class="btn primary sr-next" id="sr-next" type="button">ДАЛЬШЕ <kbd>Пробел</kbd></button></div>',
      '</div>',
    ].join('\n');
    this.textEl = this.el.querySelector('#sr-text');
    this.dotsEl = this.el.querySelector('#sr-dots');
    this.nextBtn = this.el.querySelector('#sr-next');
    this.el.querySelector('[data-sr-close]')?.addEventListener('click', () => this.close());
    this.nextBtn.addEventListener('click', () => this.next());
    this.renderLine();
    this.game.audio.sfx('tick');
  }

  renderLine() {
    this.textEl.textContent = this.lines[this.index];
    this.dotsEl.innerHTML = this.lines.map((_, i) => `<i class="${i === this.index ? 'on' : ''}"></i>`).join('');
    this.nextBtn.innerHTML = this.index === this.lines.length - 1 ? 'ГОТОВО <kbd>Пробел</kbd>' : 'ДАЛЬШЕ <kbd>Пробел</kbd>';
  }

  next() {
    if (this.finished) return;
    if (this.index < this.lines.length - 1) {
      this.index++;
      this.renderLine();
      this.game.audio.sfx('click');
      return;
    }
    this.finished = true;
    this.actor.mode = 'idle';
    this.game.onSeryozhaDialogDone(this.mode);
    this.close();
  }

  onKeyDown(e) {
    if (e.code === 'Space' || e.code === 'Enter' || e.code === 'NumpadEnter') {
      e.preventDefault();
      this.next();
    }
  }

  getCamera() {
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    if (aspect < 0.85) {
      return {
        pos: new THREE.Vector3(-3.85, 1.62, 20.45),
        target: new THREE.Vector3(-8.15, 1.07, 20.15),
        fov: 44,
      };
    }
    if (aspect < 1.35) {
      return {
        pos: new THREE.Vector3(-4.15, 1.62, 20.55),
        target: new THREE.Vector3(-8.15, 1.1, 20.15),
        fov: 40,
      };
    }
    return {
      pos: new THREE.Vector3(-4.5, 1.62, 20.62),
      target: new THREE.Vector3(-8.15, 1.12, 20.15),
      fov: 37,
    };
  }

  dispose() {
    if (this.actor) this.actor.mode = 'idle';
    if (this._savedVisible) {
      this.game.characters.forEach((c, i) => {
        c.root.visible = this._savedVisible[i] ?? true;
      });
      this._savedVisible = null;
    }
    super.dispose();
  }
}

// ---------------------------------------------------------------------------
// Сейф дяди Сережи — a four-digit code lock
// ---------------------------------------------------------------------------
export class SafeMini extends MiniBase {
  constructor(game) {
    super(game, 'safe');
    this.game = game;
    this.progress = game.progress;
    this.safe = game.world.safe;
    this.code = '';
    this.done = false;
    this.shakeT = 0;
    this._savedVisible = game.characters.map((c) => c.root.visible);
    game.characters.forEach((c) => {
      c.root.visible = false;
    });
    const keyBtns = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button type="button" data-sf-key="${n}">${n}</button>`).join('');
    this.el.innerHTML = [
      '<div class="sf-hud">',
      '  <div class="sf-top">',
      '    <div class="sf-brand"><span class="sf-icon">🔐</span><div><div class="sf-kicker">дом №2 · рядом с «Жигулями»</div><b>СЕЙФ ДЯДИ СЕРЕЖИ</b></div></div>',
      '    <button class="sf-close" type="button" data-sf-close>уйти <kbd>Esc</kbd></button>',
      '  </div>',
      '  <div class="sf-panel" id="sf-panel">',
      '    <div class="sf-panel-kicker">кодовый замок</div>',
      '    <h3>ВВЕДИ КОД</h3>',
      '    <div class="sf-code" id="sf-code"><span></span><span></span><span></span><span></span></div>',
      '    <div class="sf-note">Дядя Сережа: «Код — 1964. Уникально!!»</div>',
      '    <div class="sf-msg" id="sf-msg">Четыре цифры — и сейф откроется.</div>',
      '    <div class="sf-keypad" id="sf-keypad">',
      `      ${keyBtns}`,
      '      <button type="button" class="sf-key-fn" data-sf-key="clear">C</button>',
      '      <button type="button" data-sf-key="0">0</button>',
      '      <button type="button" class="sf-key-fn" data-sf-key="back">⌫</button>',
      '    </div>',
      '    <div class="sf-actions"><button class="btn primary sf-open-btn" id="sf-open" type="button">ОТКРЫТЬ СЕЙФ <kbd>Enter</kbd></button></div>',
      '  </div>',
      '  <div class="fb-summary sf-summary" id="sf-summary" hidden></div>',
      '</div>',
    ].join('\n');
    this.panelEl = this.el.querySelector('#sf-panel');
    this.codeEls = [...this.el.querySelectorAll('#sf-code span')];
    this.msgEl = this.el.querySelector('#sf-msg');
    this.keypadEl = this.el.querySelector('#sf-keypad');
    this.openBtn = this.el.querySelector('#sf-open');
    this.summaryEl = this.el.querySelector('#sf-summary');
    this.el.querySelector('[data-sf-close]')?.addEventListener('click', () => this.close());
    this.keypadEl.addEventListener('click', (e) => {
      const b = e.target.closest('[data-sf-key]');
      if (b) this.press(b.dataset.sfKey);
    });
    this.openBtn.addEventListener('click', () => this.tryOpen());
    this.summaryEl.addEventListener('click', (e) => {
      if (e.target.closest('[data-sf-done]')) this.close();
    });
    this.render();
    this.game.audio.sfx('tick');
  }

  press(key) {
    if (this.done) return;
    if (key === 'clear') this.code = '';
    else if (key === 'back') this.code = this.code.slice(0, -1);
    else if (/^\d$/.test(key) && this.code.length < 4) this.code += key;
    this.msgEl.textContent = this.code.length === 4 ? 'Похоже на код. Жми «Открыть сейф» или Enter.' : 'Четыре цифры — и сейф откроется.';
    this.game.audio.sfx('click');
    this.render();
  }

  render() {
    this.codeEls.forEach((el, i) => {
      el.textContent = this.code[i] || '·';
      el.classList.toggle('filled', i < this.code.length);
    });
    this.openBtn.disabled = this.code.length !== 4;
  }

  tryOpen() {
    if (this.done) return;
    if (this.code.length !== 4) {
      this.msgEl.textContent = 'Нужно ввести все четыре цифры.';
      this.game.audio.sfx('tick');
      return;
    }
    if (this.code !== SERYOZHA_CODE) {
      this.code = '';
      this.msgEl.textContent = 'Не подходит. Дядя Сережа называл код…';
      this.shakeT = 0.35;
      this.panelEl.classList.remove('shake');
      void this.panelEl.offsetWidth;
      this.panelEl.classList.add('shake');
      this.game.audio.sfx('tick');
      this.render();
      return;
    }
    this.success();
  }

  success() {
    this.done = true;
    this.el.classList.add('done');
    this.game.onSafeOpened();
    this.summaryEl.hidden = false;
    this.summaryEl.innerHTML = [
      '<div class="fb-summary-card">',
      '  <div class="fb-summary-icon">🔑</div>',
      '  <div class="mini-kicker">сейф дяди Сережи · дом №2</div>',
      '  <h3>СЕЙФ ОТКРЫТ!</h3>',
      '  <p class="fb-summary-score"><b>Ключи от машины</b> теперь у тебя.</p>',
      '  <p class="fb-summary-note">Внутри лежал брелок с ключами от «Жигулей», пачка жвачек Dunkin и записка: «Не гони, Загогулина!». Дядя Сережа ждёт тебя на лавочке.</p>',
      '  <div class="fb-summary-actions">',
      '    <button class="btn primary" type="button" data-sf-done>Забрать ключи <kbd>Пробел</kbd></button>',
      '  </div>',
      '</div>',
    ].join('\n');
  }

  onKeyDown(e) {
    if (this.done) {
      if (e.code === 'Space' || e.code === 'Enter' || e.code === 'NumpadEnter') {
        e.preventDefault();
        this.close();
      }
      return;
    }
    if (/^Digit\d$/.test(e.code)) {
      e.preventDefault();
      this.press(e.code.slice(-1));
    } else if (/^Numpad\d$/.test(e.code)) {
      e.preventDefault();
      this.press(e.code.slice(-1));
    } else if (e.code === 'Backspace') {
      e.preventDefault();
      this.press('back');
    } else if (e.code === 'Delete') {
      e.preventDefault();
      this.press('clear');
    } else if (e.code === 'Enter' || e.code === 'NumpadEnter') {
      e.preventDefault();
      if (!this.done) this.tryOpen();
    }
  }

  update(dt) {
    if (this.shakeT > 0) {
      this.shakeT = Math.max(0, this.shakeT - dt);
      if (this.shakeT === 0) this.panelEl.classList.remove('shake');
    }
  }

  getCamera() {
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    if (aspect < 0.85) {
      return { pos: new THREE.Vector3(4.1, 1.8, 58.6), target: new THREE.Vector3(8.9, 1.0, 58.6), fov: 46 };
    }
    if (aspect < 1.35) {
      return { pos: new THREE.Vector3(5.15, 1.62, 58.75), target: new THREE.Vector3(8.9, 1.02, 58.6), fov: 42 };
    }
    return { pos: new THREE.Vector3(6.0, 1.55, 58.05), target: new THREE.Vector3(8.9, 1.02, 57.5), fov: 40 };
  }

  dispose() {
    if (this._savedVisible) {
      this.game.characters.forEach((c, i) => {
        c.root.visible = this._savedVisible[i] ?? true;
      });
      this._savedVisible = null;
    }
    super.dispose();
  }
}

// ---------------------------------------------------------------------------
// «Жигули» дяди Сережи — a free little drive down Lugovaya
// ---------------------------------------------------------------------------
export class DriveMini extends MiniBase {
  constructor(game) {
    super(game, 'car');
    this.game = game;
    this.progress = game.progress;
    this.seryozha = this.progress.seryozha;
    this.car = game.world.car;
    this.savedPos = this.car.position.clone();
    this.savedRot = this.car.rotation.clone();
    this._savedVisible = game.characters.map((c) => c.root.visible);
    game.characters.forEach((c) => {
      c.root.visible = false;
    });
    this.keys = new Set();
    this.touch = { gas: false, brake: false, left: false, right: false };
    this.x = 1.8;
    this.z = 60.0;
    this.yaw = Math.PI;
    this.speed = 0;
    this.dist = 0;
    this.credited = false;
    this.creditFeedback = '';
    this.roll = 0;
    this.hornCd = 0;
    this.finished = false;
    this.chickensHit = 0;
    this.chickenGoal = CHICKEN_SPOTS.length;
    this.chickenDone = false;
    this.chickenT = 0;
    this.hitShake = 0;
    this.debris = [];
    this.burstRings = [];
    this.chickenGroup = new THREE.Group();
    this.chickenGroup.name = 'drive-chickens';
    game.scene.add(this.chickenGroup);
    this.debrisGroup = new THREE.Group();
    this.debrisGroup.name = 'drive-chicken-debris';
    game.scene.add(this.debrisGroup);
    this.chickens = CHICKEN_SPOTS.map(([bx, bz], i) => {
      const group = makeCarChicken();
      group.position.set(bx, 0, bz);
      group.rotation.y = Math.sin(i * 1.91) * 0.35;
      group.scale.setScalar(0.94 + (i % 3) * 0.045);
      this.chickenGroup.add(group);
      return { index: i, group, baseX: bx, baseZ: bz, x: bx, z: bz, phase: i * 1.63, hit: false, radius: 0.27 };
    });
    this.car.position.set(this.x, 0, this.z);
    this.car.rotation.set(0, this.yaw, 0);
    this.el.innerHTML = [
      '<div class="car-hud">',
      '  <div class="car-top">',
      '    <div class="car-brand"><span class="car-icon">🚗</span><div><div class="car-kicker">дядя Сережа · прогулка по Луговой</div><b>«ЖИГУЛИ» У ДОМА №1</b></div></div>',
      '    <div class="car-stat"><small>скорость</small><b><span id="car-speed">0</span> км/ч</b></div>',
      '    <div class="car-stat"><small>проехано</small><b><span id="car-dist">0</span> м</b></div>',
      '    <button class="car-close" type="button" data-car-close>выйти <kbd>Esc</kbd></button>',
      '  </div>',
    '  <div class="car-task" id="car-task">Проедь 30 метров по Луговой и сбей 10 куриц — задай перцу!</div>',
    '  <div class="car-chickens" id="car-chicken-hud"><span class="car-chicken-badge">🐔</span><span class="car-chicken-label">Сбить куриц</span><b><span id="car-chickens">0</span> / ' + CHICKEN_SPOTS.length + '</b></div>',
      '  <div class="car-feedback" id="car-feedback" aria-live="polite"></div>',
      '  <div class="car-help">W / ↑ — газ · S / ↓ — тормоз и назад · A / D / ← / → — руль · Пробел — би-бип</div>',
      '  <div class="car-pedals">',
      '    <div class="car-steer"><button type="button" data-car-key="left" aria-label="Руль влево">◀</button><button type="button" data-car-key="right" aria-label="Руль вправо">▶</button></div>',
      '    <div class="car-pedals-right"><button type="button" data-car-key="brake" class="car-brake">ТОРМОЗ <kbd>▼</kbd></button><button type="button" data-car-key="gas" class="car-gas">ГАЗ <kbd>▲</kbd></button></div>',
      '  </div>',
      '</div>',
    ].join('\n');
    this.speedEl = this.el.querySelector('#car-speed');
    this.distEl = this.el.querySelector('#car-dist');
    this.taskEl = this.el.querySelector('#car-task');
    this.feedbackEl = this.el.querySelector('#car-feedback');
    this.chickenEl = this.el.querySelector('#car-chickens');
    this.chickenHudEl = this.el.querySelector('#car-chicken-hud');
    this.el.querySelector('[data-car-close]')?.addEventListener('click', () => this.close());
    this.el.querySelectorAll('[data-car-key]').forEach((btn) => {
      const key = btn.dataset.carKey;
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        try {
          btn.setPointerCapture(e.pointerId);
        } catch {}
        this.setTouch(key, true);
      });
      const release = (e) => {
        e.preventDefault();
        this.setTouch(key, false);
      };
      btn.addEventListener('pointerup', release);
      btn.addEventListener('pointercancel', release);
      btn.addEventListener('lostpointercapture', () => this.setTouch(key, false));
      btn.addEventListener('contextmenu', (e) => e.preventDefault());
    });
    this._refreshDriveTask();
    this.game.audio.sfx('beep');
  }

  setTouch(key, on) {
    this.touch[key] = on;
    this.el.querySelector(`[data-car-key="${key}"]`)?.classList.toggle('held', on);
  }

  onKeyDown(e) {
    if (['KeyW', 'ArrowUp', 'KeyS', 'ArrowDown', 'KeyA', 'ArrowLeft', 'KeyD', 'ArrowRight'].includes(e.code)) {
      e.preventDefault();
      this.keys.add(e.code);
      return;
    }
    if (e.code === 'Space' || e.code === 'Enter' || e.code === 'NumpadEnter') {
      e.preventDefault();
      if (this.hornCd <= 0) {
        this.hornCd = 0.55;
        this.game.audio.sfx('beep');
      }
    }
  }

  onKeyUp(e) {
    this.keys.delete(e.code);
  }

  update(dt) {
    this.hornCd = Math.max(0, this.hornCd - dt);
    this.chickenT += dt;
    this.hitShake = Math.max(0, this.hitShake - dt * 2.5);
    this._updateDebris(dt);
    this._updateChickens();
    const gas = this.keys.has('KeyW') || this.keys.has('ArrowUp') || this.touch.gas;
    const brake = this.keys.has('KeyS') || this.keys.has('ArrowDown') || this.touch.brake;
    const left = this.keys.has('KeyA') || this.keys.has('ArrowLeft') || this.touch.left;
    const right = this.keys.has('KeyD') || this.keys.has('ArrowRight') || this.touch.right;
    if (gas) this.speed += 8.4 * dt;
    if (brake) {
      if (this.speed > 0.35) this.speed -= 14 * dt;
      else this.speed -= 5.5 * dt;
    }
    if (!gas && !brake) {
      const drag = (2.7 + Math.abs(this.speed) * 0.28) * dt;
      this.speed -= Math.sign(this.speed) * Math.min(Math.abs(this.speed), drag);
    }
    this.speed = clamp(this.speed, -4.6, 16.5);
    const steer = (right ? 1 : 0) - (left ? 1 : 0);
    const sp = Math.abs(this.speed);
    // Positive steer = right on screen: the camera looks along -yaw, so a right
    // turn decreases the heading angle (and a reverse turn mirrors it).
    this.yaw -= steer * 1.0 * clamp(sp / 5, 0, 1) * dt * (this.speed >= 0 ? 1 : -1);
    this.x += Math.sin(this.yaw) * this.speed * dt;
    this.z += Math.cos(this.yaw) * this.speed * dt;
    let bumped = false;
    if (this.x > 3.05) {
      this.x = 3.05;
      bumped = true;
    } else if (this.x < -3.05) {
      this.x = -3.05;
      bumped = true;
    }
    if (this.z > 72) {
      this.z = 72;
      bumped = true;
    } else if (this.z < -79) {
      this.z = -79;
      bumped = true;
    }
    if (bumped) this.speed *= 0.35;
    this.dist += Math.abs(this.speed) * dt;
    this._checkChickenCollisions();
    const targetRoll = -steer * clamp(this.speed / 16, -1, 1) * 0.045;
    this.roll += (targetRoll - this.roll) * (1 - Math.exp(-7 * dt));
    this.car.position.set(this.x, 0, this.z);
    this.car.rotation.set(0, this.yaw, this.roll);
    this.speedEl.textContent = String(Math.round(Math.abs(this.speed) * 3.6));
    this.distEl.textContent = String(Math.floor(this.dist));
    if (!this.credited && this.dist >= 30) {
      this.credited = true;
      const first = (this.seryozha.rides || 0) === 0;
      this.game.onSeryozhaRideDone(first);
      this.game.audio.sfx('win');
      this._refreshDriveTask();
      this.creditFeedback = first ? 'Прокатился! +180 вайба' : 'Ещё один заезд! +40 вайба';
      this.feedbackEl.textContent = this.creditFeedback;
      this.feedbackEl.classList.add('show');
    }
  }

  _refreshDriveTask() {
    const total = this.chickenGoal;
    const all = this.chickensHit >= total;
    let text;
    if (this.credited && all) {
      text = `Зачёт! 30 метров и все ${total} куриц — «Жигули» дяди Сережи задали перцу! Катайся дальше или выходи.`;
    } else if (this.credited) {
      text = `Зачёт! Ты проехал 30 метров. Куриц сбито ${this.chickensHit} / ${total} — катайся дальше или выходи.`;
    } else if (all) {
      text = `Все ${total} куриц — в пух и прах! Осталось проехать 30 метров — и зачёт.`;
    } else {
      text = `Проедь 30 метров по Луговой и сбей ${total} куриц — «Жигули» не щадят никого!`;
    }
    this.taskEl.textContent = text;
    this.taskEl.classList.toggle('done', Boolean(this.credited || all));
  }

  _updateChickens() {
    const t = this.chickenT;
    for (const ch of this.chickens) {
      if (ch.hit) continue;
      ch.x = ch.baseX + Math.sin(t * 1.12 + ch.phase) * 0.31;
      ch.z = ch.baseZ + Math.sin(t * 0.78 + ch.phase * 1.37) * 0.17;
      ch.group.position.set(ch.x, 0.02 + Math.abs(Math.sin(t * 7 + ch.phase)) * 0.045, ch.z);
      ch.group.rotation.y = Math.sin(t * 1.5 + ch.phase) * 0.4;
      ch.group.rotation.z = Math.sin(t * 6.2 + ch.phase) * 0.06;
      const head = ch.group.userData.head;
      if (head) head.rotation.x = Math.sin(t * 2.6 + ch.phase) * 0.12;
    }
  }

  _checkChickenCollisions() {
    if (Math.abs(this.speed) < 0.8) return;
    const s = Math.sin(this.yaw);
    const c = Math.cos(this.yaw);
    for (const ch of this.chickens) {
      if (ch.hit) continue;
      const dx = ch.x - this.x;
      const dz = ch.z - this.z;
      const side = dx * c - dz * s;
      const fwd = dx * s + dz * c;
      if (Math.abs(side) < 1.06 && fwd > -2.3 && fwd < 2.36) this._smashChicken(ch);
    }
  }

  _smashChicken(ch) {
    if (ch.hit) return;
    ch.hit = true;
    ch.group.visible = false;
    this.chickensHit += 1;
    this._spawnChickenBurst(ch.x, ch.z);
    this.game.audio.sfx('squawk');
    this.hitShake = Math.min(0.58, 0.24 + (Math.abs(this.speed) / 16.5) * 0.32);
    this.speed *= 0.94;
    this.chickenEl.textContent = String(this.chickensHit);
    this.chickenHudEl.classList.toggle('done', this.chickensHit >= this.chickenGoal);
    const boom = `💥 БУМ! Курица №${this.chickensHit} — в пух и прах!`;
    this.feedbackEl.textContent = this.credited && this.creditFeedback ? `${this.creditFeedback} · ${boom}` : boom;
    this.feedbackEl.classList.add('show');
    this._refreshDriveTask();
    if (this.chickensHit >= this.chickenGoal) this._finishChickenChallenge();
  }

  _finishChickenChallenge() {
    if (this.chickenDone) return;
    this.chickenDone = true;
    this.game.addVibe(120);
    this.game.save();
    this.game.audio.sfx('win');
    const trophy = '🏆 ВСЕ 10 КУРИЦ — ПЕРЬЕВОЙ САЛЮТ! +120 вайба';
    this.feedbackEl.textContent = this.credited && this.creditFeedback ? `${this.creditFeedback} · ${trophy}` : trophy;
    this.feedbackEl.classList.add('show');
    this.game.ui.toast({
      icon: '🐔',
      title: '10 КУРИЦ — В ПУХ И ПРАХ!',
      text: '+120 вайба · все 10 кур разлетелись на мелкие перья и кусочки! «Жигули» дяди Сережи устроили настоящий перьевой салют.',
    });
    this._refreshDriveTask();
  }

  _spawnChickenBurst(x, z) {
    const fx = Math.sin(this.yaw);
    const fz = Math.cos(this.yaw);
    const categories = [
      { geo: G.sphere(0.06, 8, 5), mat: stdMat('#f8f1de', { rough: 0.9 }), count: 14, scale: [1.9, 0.34, 0.85], vy: [2.2, 6.4], radial: [1.4, 4.8], gravity: 3.8, drag: 2.7, life: [1.4, 2.1] },
      { geo: G.ico(0.07, 0), mat: stdMat('#d9904f', { rough: 0.88 }), count: 9, scale: [0.85, 1.05, 0.9], vy: [3, 7.2], radial: [1.8, 5.8], gravity: 15, drag: 0.45, life: [1.1, 1.7] },
      { geo: G.sphere(0.055, 7, 5), mat: stdMat('#f0e2c4', { rough: 0.9 }), count: 8, scale: [1.5, 0.4, 0.8], vy: [1.8, 5.2], radial: [1.6, 4.4], gravity: 3.2, drag: 2.4, life: [1.5, 2.2] },
      { geo: G.cone(0.035, 0.14, 5), mat: stdMat('#ca372c', { rough: 0.7 }), count: 6, scale: [1, 1, 1], vy: [3.5, 7.5], radial: [2, 5.5], gravity: 14, drag: 0.4, life: [1.1, 1.6] },
      { geo: G.sphere(0.05, 7, 5), mat: stdMat('#efb63e', { rough: 0.72 }), count: 5, scale: [1, 0.55, 0.8], vy: [3.2, 6.8], radial: [1.8, 5.2], gravity: 13, drag: 0.4, life: [1.0, 1.6] },
      { geo: G.cyl(0.02, 0.026, 0.085, 5), mat: stdMat('#dd8934', { rough: 0.8 }), count: 4, scale: [1, 1, 1], vy: [3.4, 7], radial: [2, 5.4], gravity: 15, drag: 0.5, life: [1.1, 1.7] },
    ];
    for (const cat of categories) {
      for (let n = 0; n < cat.count; n++) {
        const mesh = new THREE.Mesh(cat.geo, cat.mat);
        const size = 0.72 + Math.random() * 0.62;
        mesh.position.set(
          x + (Math.random() - 0.5) * 0.27,
          0.33 + Math.random() * 0.26,
          z + (Math.random() - 0.5) * 0.34,
        );
        mesh.scale.set(cat.scale[0] * size, cat.scale[1] * size, cat.scale[2] * size);
        mesh.rotation.set(Math.random() * 6.28, Math.random() * 6.28, Math.random() * 6.28);
        mesh.castShadow = false;
        const angle = Math.random() * Math.PI * 2;
        const radial = cat.radial[0] + Math.random() * (cat.radial[1] - cat.radial[0]);
        const life = cat.life[0] + Math.random() * (cat.life[1] - cat.life[0]);
        this.debrisGroup.add(mesh);
        this.debris.push({
          mesh,
          vx: Math.cos(angle) * radial + fx * this.speed * 0.3,
          vz: Math.sin(angle) * radial + fz * this.speed * 0.3,
          vy: cat.vy[0] + Math.random() * (cat.vy[1] - cat.vy[0]) + Math.abs(this.speed) * 0.08,
          rx: (Math.random() - 0.5) * 18,
          ry: (Math.random() - 0.5) * 18,
          rz: (Math.random() - 0.5) * 18,
          gravity: cat.gravity,
          drag: cat.drag,
          life,
          maxLife: life,
          baseScale: mesh.scale.clone(),
        });
      }
    }
    const ringMat = new THREE.MeshBasicMaterial({ color: '#fff1b0', transparent: true, opacity: 0.92, side: THREE.DoubleSide, depthWrite: false, toneMapped: false });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.24, 0.4, 24), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, 0.06, z);
    this.debrisGroup.add(ring);
    this.burstRings.push({ mesh: ring, mat: ringMat, life: 0.38, maxLife: 0.38 });
  }

  _updateDebris(dt) {
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const d = this.debris[i];
      d.life -= dt;
      if (d.life <= 0) {
        this.debrisGroup.remove(d.mesh);
        this.debris.splice(i, 1);
        continue;
      }
      d.vy -= d.gravity * dt;
      const drag = Math.exp(-d.drag * dt);
      d.vx *= drag;
      d.vz *= drag;
      d.mesh.position.x += d.vx * dt;
      d.mesh.position.y += d.vy * dt;
      d.mesh.position.z += d.vz * dt;
      if (d.mesh.position.y < 0.035) {
        d.mesh.position.y = 0.035;
        d.vy *= -0.3;
        d.vx *= 0.62;
        d.vz *= 0.62;
      }
      d.mesh.rotation.x += d.rx * dt;
      d.mesh.rotation.y += d.ry * dt;
      d.mesh.rotation.z += d.rz * dt;
      if (d.life < 0.3) d.mesh.scale.copy(d.baseScale).multiplyScalar(Math.max(0.02, d.life / 0.3));
    }
    for (let i = this.burstRings.length - 1; i >= 0; i--) {
      const r = this.burstRings[i];
      r.life -= dt;
      if (r.life <= 0) {
        this.debrisGroup.remove(r.mesh);
        r.mesh.geometry?.dispose?.();
        r.mat?.dispose?.();
        this.burstRings.splice(i, 1);
        continue;
      }
      const k = r.life / r.maxLife;
      r.mesh.scale.setScalar(1 + (1 - k) * 4.5);
      r.mat.opacity = k * 0.92;
    }
  }

  getCamera() {
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    const portrait = aspect < 0.85;
    const back = portrait ? 8.0 : aspect < 1.35 ? 7.1 : 6.7;
    const height = portrait ? 3.5 : 2.95;
    const ahead = portrait ? 4.0 : 4.4;
    const fx = Math.sin(this.yaw);
    const fz = Math.cos(this.yaw);
    const t = this.dist;
    const pos = new THREE.Vector3(this.x - fx * back + Math.sin(t * 0.7) * 0.02, height + Math.sin(t * 1.3) * 0.02, this.z - fz * back);
    const target = new THREE.Vector3(this.x + fx * ahead, 1.05, this.z + fz * ahead);
    if (this.hitShake > 0) {
      const sx = Math.sin(this.dist * 88) * this.hitShake * 0.18;
      const sy = Math.cos(this.dist * 71) * this.hitShake * 0.12;
      pos.x += sx;
      pos.y += sy;
      target.x += sx * 0.35;
    }
    return { pos, target, fov: portrait ? 58 : 54 };
  }

  _disposeChickenExtras() {
    if (this.chickenGroup) {
      this.game.scene.remove(this.chickenGroup);
      this.chickenGroup.clear();
    }
    if (this.debrisGroup) {
      this.game.scene.remove(this.debrisGroup);
      this.debrisGroup.clear();
    }
    for (const r of this.burstRings || []) {
      r.mesh?.geometry?.dispose?.();
      r.mat?.dispose?.();
    }
    this.chickens = [];
    this.debris = [];
    this.burstRings = [];
  }

  dispose() {
    this._disposeChickenExtras();
    this.car.position.copy(this.savedPos);
    this.car.rotation.copy(this.savedRot);
    if (this._savedVisible) {
      this.game.characters.forEach((c, i) => {
        c.root.visible = this._savedVisible[i] ?? true;
      });
      this._savedVisible = null;
    }
    super.dispose();
  }
}
