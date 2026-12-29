import * as THREE from 'three';
import { MiniBase } from './minigames.js';
import { clamp } from './utils.js';

export const SERYOZHA_CODE = '1964';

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
    this.roll = 0;
    this.hornCd = 0;
    this.finished = false;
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
      '  <div class="car-task" id="car-task">Проедь 30 метров по Луговой — и можно кататься дальше!</div>',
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
    this.yaw += steer * 1.0 * clamp(sp / 5, 0, 1) * dt * (this.speed >= 0 ? 1 : -1);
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
      this.taskEl.textContent = 'Зачёт! Ты проехал 30 метров. Катайся дальше или выходи.';
      this.taskEl.classList.add('done');
      this.feedbackEl.textContent = first ? 'Прокатился! +180 вайба' : 'Ещё один заезд! +40 вайба';
      this.feedbackEl.classList.add('show');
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
    return {
      pos: new THREE.Vector3(this.x - fx * back + Math.sin(t * 0.7) * 0.02, height + Math.sin(t * 1.3) * 0.02, this.z - fz * back),
      target: new THREE.Vector3(this.x + fx * ahead, 1.05, this.z + fz * ahead),
      fov: portrait ? 58 : 54,
    };
  }

  dispose() {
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
