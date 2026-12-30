import * as THREE from 'three';
import { TRACKS } from './audio.js';
import { BANDANA_DEFS, DINO_DEFS, makeEmptyBottle } from './items.js';
import { formatTime, clamp, G, piece, mergeParts } from './utils.js';
import { softDotTexture } from './textures.js';

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function ease(t) {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
}

// ---------------------------------------------------------------------------
// Base overlay controller
// ---------------------------------------------------------------------------
export class MiniBase {
  constructor(game, name) {
    this.game = game;
    this.name = name;
    this.el = document.createElement('div');
    this.el.className = `mini-layer ${name}-layer`;
    this.el.dataset.mini = name;
  }
  dispose() {
    this.el.remove();
  }
  update() {}
  onKeyDown() {}
  getCamera() {
    return null;
  }
  close() {
    this.game.closeMini(this);
  }
}

// ---------------------------------------------------------------------------
// Rhythm mini-game at a speaker
// ---------------------------------------------------------------------------
export class RhythmMini extends MiniBase {
  constructor(game, { speakerIndex, trackIndex, healed = 0 }) {
    super(game, 'rhythm');
    this.track = TRACKS[trackIndex];
    this.speakerIndex = speakerIndex;
    this.trackIndex = trackIndex;
    this.healedBase = healed;
    this.noteCount = 8;
    this.interval = 0.44;
    this.firstHit = 1.85;
    this.approach = 1.55;
    this.elapsed = 0;
    this.hits = 0;
    this.perfects = 0;
    this.bonusHealth = 0;
    this.notes = Array.from({ length: this.noteCount }, (_, i) => ({
      i,
      t: this.firstHit + i * this.interval,
      judged: false,
      result: null,
      el: null,
    }));
    this.finished = false;
    this.feedbackTimer = 0;
    this.colors = ['#f2c154', '#ef7c4d', '#5bb5ad', '#f2c154', '#ef7c4d', '#e9dfc8', '#5bb5ad', '#f2c154'];
    this.el.innerHTML = [
      '<div class="mini-card rhythm-card">',
      '  <div class="rhythm-head">',
      '    <div>',
      `      <div class="mini-kicker">кассета · ${esc(this.track.subtitle)}</div>`,
      `      <h2 class="mini-title">${esc(this.track.title)}</h2>`,
      '    </div>',
      '    <div class="rhythm-cassette" aria-hidden="true"><span class="rhythm-reel"></span><span class="rhythm-reel"></span></div>',
      '  </div>',
      '  <div class="rhythm-stage">',
      '    <div class="rhythm-lane" id="rhythm-lane">',
      '      <div class="rhythm-target-line"></div>',
      '      <div class="rhythm-hitzone"></div>',
      '      <div id="rhythm-notes"></div>',
      '      <div class="rhythm-feedback" id="rhythm-feedback"></div>',
      '    </div>',
      '    <div class="rhythm-side">',
      `      <p class="rhythm-base-heal">${healed > 0 ? `Колонка уже подлечила: <b>+${healed} здоровья</b>.` : 'Здоровье на максимуме — зато можно качнуть вайб.'}</p>`,
      '      <div class="rhythm-scorewrap"><span class="rhythm-score" id="rhythm-hits">0</span><small>в такт</small></div>',
      '      <div class="rhythm-dots" id="rhythm-dots"></div>',
      '      <p class="rhythm-help">Жми <kbd>Пробел</kbd>, <kbd>Enter</kbd> или тапай по дорожке, когда нота пересекает линию. Каждое попадание: <b>+4 здоровья</b> и <b>+10 вайба</b>.</p>',
      '      <button class="btn ghost compact" id="rhythm-skip" type="button">Закончить</button>',
      '      <button class="btn ghost compact rhythm-mute" id="rhythm-mute-music" type="button">🔇 Выключить музыку</button>',
      '    </div>',
      '  </div>',
      '  <div class="rhythm-result" id="rhythm-result" hidden></div>',
      '</div>',
    ].join('\n');
    this.lane = this.el.querySelector('#rhythm-lane');
    this.notesRoot = this.el.querySelector('#rhythm-notes');
    this.feedback = this.el.querySelector('#rhythm-feedback');
    this.dotsRoot = this.el.querySelector('#rhythm-dots');
    this.hitsEl = this.el.querySelector('#rhythm-hits');
    this.resultEl = this.el.querySelector('#rhythm-result');
    this.skipBtn = this.el.querySelector('#rhythm-skip');
    this.muteBtn = this.el.querySelector('#rhythm-mute-music');
    this.notes.forEach((n, i) => {
      const el = document.createElement('span');
      el.className = 'rhythm-note';
      el.style.setProperty('--note-color', this.colors[i]);
      el.textContent = i % 2 ? '♫' : '♪';
      this.notesRoot.appendChild(el);
      n.el = el;
      const dot = document.createElement('i');
      dot.className = 'rhythm-dot';
      this.dotsRoot.appendChild(dot);
      n.dot = dot;
    });
    this.lane.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.strike();
    });
    this.skipBtn.addEventListener('click', () => this.finish());
    this.muteBtn?.addEventListener('click', () => {
      this.game.stopSpeakerMusic?.(this.speakerIndex);
      this.close();
    });
    this.resultEl.addEventListener('click', (e) => {
      if (e.target.closest('[data-rhythm-done]')) this.close();
    });
    this.game.audio.sfx('modal');
  }

  onKeyDown(e) {
    if (e.code === 'Space' || e.code === 'Enter' || e.code === 'NumpadEnter') {
      e.preventDefault();
      if (this.finished) this.close();
      else this.strike();
    }
  }

  strike() {
    if (this.finished) return;
    let best = null;
    let bestAbs = Infinity;
    for (const n of this.notes) {
      if (n.judged) continue;
      const d = n.t - this.elapsed;
      if (Math.abs(d) <= 0.19 && Math.abs(d) < bestAbs) {
        best = n;
        bestAbs = Math.abs(d);
      }
    }
    if (!best) {
      this.showFeedback('чуть позже', 'meh');
      return;
    }
    const perfect = bestAbs <= 0.085;
    best.judged = true;
    best.result = perfect ? 'perfect' : 'good';
    best.el.classList.add(perfect ? 'perfect' : 'hit');
    best.dot.classList.add(perfect ? 'perfect' : 'hit');
    this.hits++;
    if (perfect) this.perfects++;
    this.hitsEl.textContent = String(this.hits);
    this.game.heal(4);
    this.game.addVibe(10 + (perfect ? 5 : 0));
    this.game.audio.sfx('tick');
    this.showFeedback(perfect ? 'ИДЕАЛЬНО!' : 'В ТАКТ!', perfect ? 'perfect' : 'hit');
  }

  showFeedback(text, cls) {
    this.feedback.textContent = text;
    this.feedback.className = `rhythm-feedback show ${cls || ''}`;
    this.feedbackTimer = 0.45;
  }

  update(dt) {
    this.elapsed += dt;
    if (this.feedbackTimer > 0) {
      this.feedbackTimer -= dt;
      if (this.feedbackTimer <= 0) this.feedback.classList.remove('show');
    }
    if (this.finished) return;
    for (const n of this.notes) {
      const toHit = n.t - this.elapsed;
      if (!n.judged) {
        if (toHit < -0.2) {
          n.judged = true;
          n.result = 'miss';
          n.el.classList.add('miss');
          n.dot.classList.add('miss');
        } else if (toHit > this.approach) {
          n.el.style.top = '0%';
          n.el.style.opacity = '0';
        } else {
          const y = 82 - (Math.max(0, toHit) / this.approach) * 78;
          n.el.style.top = `${y}%`;
          n.el.style.opacity = String(Math.min(0.98, 0.35 + (1 - Math.max(0, toHit) / this.approach) * 0.75));
        }
      } else if (n.result === 'miss') {
        n.el.style.top = '92%';
        n.el.style.opacity = '0.25';
      }
    }
    const last = this.notes[this.notes.length - 1];
    if (last.judged && this.elapsed > last.t + 0.65) this.finish();
  }

  finish() {
    if (this.finished) return;
    this.finished = true;
    // mark anything unfelt as missed
    for (const n of this.notes) {
      if (!n.judged) {
        n.judged = true;
        n.result = 'miss';
        n.el.classList.add('miss');
        n.dot.classList.add('miss');
      }
    }
    let bonusVibe = 0;
    if (this.hits === this.noteCount) {
      const bonus = this.game.heal(15);
      this.bonusHealth = bonus;
      bonusVibe += 25;
    }
    if (this.hits >= 5) bonusVibe += 10;
    if (bonusVibe > 0) this.game.addVibe(bonusVibe);
    this.game.audio.sfx(this.hits >= 5 ? 'win' : 'click');
    const totalHeal = this.healedBase + this.hits * 4 + this.bonusHealth;
    this.el.querySelector('.rhythm-stage').classList.add('finished');
    this.resultEl.hidden = false;
    this.resultEl.innerHTML = [
      '<div class="rhythm-result-row">',
      `  <div><b>${this.hits}</b><span>из ${this.noteCount} в такт</span></div>`,
      `  <div><b>+${totalHeal}</b><span>здоровья всего</span></div>`,
      `  <div><b>+${this.hits * 10 + this.perfects * 5}${bonusVibe ? ' + ' + bonusVibe : ''}</b><span>вайба за бит</span></div>`,
      '</div>',
      `<p class="rhythm-result-quote">${this.hits === this.noteCount ? '— Идеально! Соседи уже подпевают.' : this.hits >= 5 ? '— Кассета зашла. Держи ритм!' : '— Ещё разок? Главное — не стесняйся.'}</p>`,
      '<button class="btn primary" data-rhythm-done type="button">Продолжить прогулку <kbd>Пробел</kbd></button>',
    ].join('\n');
    this.game.progressChanged();
  }
}

// ---------------------------------------------------------------------------
// Turtle HQ — bandana checklist
// ---------------------------------------------------------------------------
export class HQMini extends MiniBase {
  constructor(game) {
    super(game, 'hq');
    const p = game.progress;
    const first = !p.hqSeen;
    if (first) {
      p.hqSeen = true;
      game.addVibe(25);
    }
    const found = p.bandanas;
    const cards = BANDANA_DEFS.map((b) => {
      const ok = found.includes(b.id);
      return [
        `<div class="hq-card ${ok ? 'found' : ''}" style="--mask:${b.color}">`,
        `  <div class="mask-chip" style="--mask:${b.color}" aria-hidden="true"><i></i><i></i></div>`,
        `  <div class="hq-card-text"><b>${esc(b.name)}</b><span>${ok ? `как у ${esc(b.hero)} · в коллекции` : `подсказка: ${esc(b.hint)}`}</span></div>`,
        `  <span class="hq-check">${ok ? '✓' : '?'}</span>`,
        '</div>',
      ].join('');
    }).join('');
    const all = found.length === BANDANA_DEFS.length;
    const dinosDone = p.dinos.length >= DINO_DEFS.length;
    this.dinosDone = dinosDone;
    this.el.innerHTML = [
      '<div class="mini-backdrop">',
      '  <div class="mini-card hq-card-main">',
      '    <div class="mini-kicker">дом №6 · штаб у зелёного забора</div>',
      '    <h2 class="mini-title">Штаб черепашек</h2>',
      '    <p class="mini-lead">Здесь пахнет пиццей, пахнет летом и немного — приключениями. Вантей-Лео, Юрец-Раф, Тоха-Майки и Колян-Донни уже нашли штаб — осталось собрать четыре банданы.</p>',
    `    <div class="hq-grid">${cards}</div>`,
    `    <div class="hq-note">${all ? '🐢 <b>Отряд в сборе!</b> Все четыре банданы на месте.' : '🐢 <b>Зацепка:</b> банданы видно издалека — они светятся и кружатся. Смотри по сторонам и на карту.'}</div>`,
    `    <div class="hq-dino-panel ${dinosDone ? 'ready' : ''}">${dinosDone ? '🦖 <b>Коллекция собрана!</b> Все восемь динозавриков на месте — в штабе открылись «Динозавровые бои»: две фигурки, две детские руки и настоящий турнир.' : `🦖 <b>Динозавровые бои</b> откроются, когда соберёшь всех восьмерых · ${p.dinos.length}/8`}</div>`,
    '    <div class="mini-actions">',
    dinosDone ? '      <button class="btn primary hq-dino-btn" type="button" data-dino-battle>🦖 ДИНОЗАВРОВЫЕ БОИ <kbd>L</kbd></button>' : '',
    '      <button class="btn ghost" data-close-mini type="button">Понял, идём искать <kbd>Esc</kbd></button>',
    '    </div>',
      '  </div>',
      '</div>',
    ].join('\n');
    this.el.querySelector('[data-close-mini]')?.addEventListener('click', () => this.close());
    this.el.querySelector('[data-dino-battle]')?.addEventListener('click', () => this.launchDinoBattle());
    if (first) game.progressChanged();
    game.audio.sfx('modal');
  }
  onKeyDown(e) {
    if (this.dinosDone && e.code === 'KeyL') {
      e.preventDefault();
      this.launchDinoBattle();
      return;
    }
    if (e.code === 'Space' || e.code === 'Enter') {
      e.preventDefault();
      this.close();
    }
  }

  launchDinoBattle() {
    if (!this.dinosDone) return;
    this.game.openDinoBattlesFromHQ?.();
  }
}

// ---------------------------------------------------------------------------
// LEGO building mini-game
// ---------------------------------------------------------------------------
const LEGO_STEPS = [
  {
    part: 'body',
    ask: 'Возьми красный кирпич 2×4 — это туловище.',
    correct: { c: '#c94335', name: 'красный', shape: '2×4', cols: 4, rows: 2 },
    wrong: [
      { c: '#e2b232', name: 'жёлтый', shape: '2×4', cols: 4, rows: 2 },
      { c: '#c94335', name: 'красный', shape: '2×2', cols: 2, rows: 2 },
    ],
  },
  {
    part: 'belly',
    ask: 'Теперь жёлтый кирпич 2×2 — это животик.',
    correct: { c: '#e6b632', name: 'жёлтый', shape: '2×2', cols: 2, rows: 2 },
    wrong: [
      { c: '#3d77a9', name: 'синий', shape: '2×2', cols: 2, rows: 2 },
      { c: '#e6b632', name: 'жёлтый', shape: '2×4', cols: 4, rows: 2 },
    ],
  },
  {
    part: 'head',
    ask: 'Красный кирпич 2×2 — для головы динозаврика.',
    correct: { c: '#c94335', name: 'красный', shape: '2×2', cols: 2, rows: 2 },
    wrong: [
      { c: '#4c9655', name: 'зелёный', shape: '2×2', cols: 2, rows: 2 },
      { c: '#c94335', name: 'красный', shape: '1×3', cols: 3, rows: 1 },
    ],
  },
  {
    part: 'legs',
    ask: 'Зелёный кирпич 2×2 — лапки. Крепко стоят!',
    correct: { c: '#4c9655', name: 'зелёный', shape: '2×2', cols: 2, rows: 2 },
    wrong: [
      { c: '#df7e35', name: 'оранжевый', shape: '2×2', cols: 2, rows: 2 },
      { c: '#4c9655', name: 'зелёный', shape: '2×4', cols: 4, rows: 2 },
    ],
  },
  {
    part: 'tail',
    ask: 'Оранжевый кирпич 1×3 — длинный хвост.',
    correct: { c: '#df7e35', name: 'оранжевый', shape: '1×3', cols: 3, rows: 1 },
    wrong: [
      { c: '#3d77a9', name: 'синий', shape: '1×3', cols: 3, rows: 1 },
      { c: '#df7e35', name: 'оранжевый', shape: '2×2', cols: 2, rows: 2 },
    ],
  },
  {
    part: 'spikes',
    ask: 'Последняя деталь — синий кирпич 1×1. Это гребень!',
    correct: { c: '#3d77a9', name: 'синий', shape: '1×1', cols: 1, rows: 1 },
    wrong: [
      { c: '#e6b632', name: 'жёлтый', shape: '1×1', cols: 1, rows: 1 },
      { c: '#3d77a9', name: 'синий', shape: '2×2', cols: 2, rows: 2 },
    ],
  },
];

function legoBrickHTML(o, index) {
  const studs = Array.from({ length: o.cols * o.rows }, () => '<i></i>').join('');
  return [
    `<button class="lego-option" type="button" data-lego-option="${index}" aria-label="${esc(o.name)} ${esc(o.shape)}">`,
    `  <span class="lego-brick" style="--c:${o.c};--cols:${o.cols};--rows:${o.rows}"><span class="lego-studs">${studs}</span></span>`,
    `  <span class="lego-option-label">${esc(o.name)} · ${esc(o.shape)}</span>`,
    '</button>',
  ].join('');
}

export class LegoMini extends MiniBase {
  constructor(game) {
    super(game, 'lego');
    this.game = game;
    this.progress = game.progress;
    this.step = 0;
    this.completed = Boolean(this.progress.lego);
    this.order = [];
    this.el.innerHTML = [
      '<div class="mini-backdrop">',
      '  <div class="mini-card lego-card">',
      '    <button class="mini-close" type="button" data-close-mini aria-label="Закрыть">×</button>',
      '    <div class="mini-kicker">лего-двор · дом №8</div>',
      '    <h2 class="mini-title">Собери лего-динозаврика</h2>',
      '    <p class="mini-lead">Шесть деталей — и карманный динозавр готов. Выбирай нужный цвет и размер по инструкции.</p>',
      '    <div class="lego-stage">',
      '      <div class="lego-blueprint" aria-label="Чертеж лего-динозавра">',
      '        <div class="lego-model" id="lego-model">',
      '          <div class="lm-shadow"></div>',
      '          <div class="lm-part lm-tail" data-part="tail"><span></span></div>',
      '          <div class="lm-part lm-legs" data-part="legs"><span></span><span></span></div>',
      '          <div class="lm-part lm-spikes" data-part="spikes"><span></span><span></span><span></span></div>',
      '          <div class="lm-part lm-body" data-part="body"><span class="lm-belly" data-part="belly"></span></div>',
      '          <div class="lm-part lm-head" data-part="head"><span class="lm-eye"></span><span class="lm-mouth"></span></div>',
      '        </div>',
      '        <div class="lego-preview-caption">твой лего-динозаврик</div>',
      '      </div>',
      '      <div class="lego-panel">',
      '        <div class="lego-progress"><span id="lego-step-label">Шаг 1 из 6</span><div class="lego-dots" id="lego-dots"></div></div>',
      '        <h3 class="lego-ask" id="lego-ask"></h3>',
      '        <div class="lego-options" id="lego-options"></div>',
      '        <div class="lego-feedback" id="lego-feedback" aria-live="polite"></div>',
      '        <div class="lego-done" id="lego-done" hidden></div>',
      '      </div>',
      '    </div>',
      '  </div>',
      '</div>',
    ].join('\n');
    this.model = this.el.querySelector('#lego-model');
    this.optionsEl = this.el.querySelector('#lego-options');
    this.askEl = this.el.querySelector('#lego-ask');
    this.labelEl = this.el.querySelector('#lego-step-label');
    this.dotsEl = this.el.querySelector('#lego-dots');
    this.feedbackEl = this.el.querySelector('#lego-feedback');
    this.doneEl = this.el.querySelector('#lego-done');
    this.el.querySelector('[data-close-mini]')?.addEventListener('click', () => this.close());
    this.optionsEl.addEventListener('click', (e) => this.onOptionClick(e));
    this.doneEl.addEventListener('click', (e) => {
      if (e.target.closest('[data-lego-close]')) this.close();
      if (e.target.closest('[data-lego-restart]')) this.restart();
    });
    game.audio.sfx('modal');
    this.render();
  }

  setBuiltFromCompleted() {
    this.model.querySelectorAll('.lm-part').forEach((p) => p.classList.toggle('built', this.completed));
  }

  render() {
    // deterministic shuffle: the right brick sits in a different slot each step
    const place = [0, 1, 2, 1, 2, 0][this.step];
    this.setBuiltFromCompleted();
    this.dotsEl.innerHTML = LEGO_STEPS.map((_, i) => `<i class="${i < (this.completed ? 6 : this.step) ? 'done' : ''}"></i>`).join('');
    if (this.completed) {
      this.labelEl.textContent = 'Готово! 6 из 6';
      this.askEl.textContent = 'Динозаврик собран!';
      this.optionsEl.innerHTML = '';
      this.optionsEl.hidden = true;
      this.feedbackEl.textContent = '';
      this.doneEl.hidden = false;
      this.doneEl.innerHTML = [
        '<div class="lego-badge">✓</div>',
        `<p><b>${this.progress.lego ? 'Фигурка уже в твоей коллекции.' : 'Класс! Фигурка собрана.'}</b><br>Можно оставить как есть или пересобрать ради удовольствия.</p>`,
        '<div class="mini-actions">',
        '  <button class="btn ghost" type="button" data-lego-restart>Пересобрать</button>',
        '  <button class="btn primary" type="button" data-lego-close>Готово <kbd>Esc</kbd></button>',
        '</div>',
      ].join('');
      return;
    }
    this.optionsEl.hidden = false;
    this.doneEl.hidden = true;
    const step = LEGO_STEPS[this.step];
    this.labelEl.textContent = `Шаг ${this.step + 1} из ${LEGO_STEPS.length}`;
    this.askEl.textContent = step.ask;
    const arranged = [...step.wrong];
    arranged.splice(place, 0, step.correct);
    this.optionsEl.innerHTML = arranged.map((o, i) => legoBrickHTML(o, i)).join('');
    this.correctIndex = place;
    this.feedbackEl.textContent = '';
    this.feedbackEl.className = 'lego-feedback';
  }

  restart() {
    this.completed = false;
    this.step = 0;
    this.model.querySelectorAll('.lm-part').forEach((p) => p.classList.remove('built'));
    this.render();
    this.game.audio.sfx('click');
  }

  onOptionClick(e) {
    const btn = e.target.closest('[data-lego-option]');
    if (!btn || this.completed) return;
    const options = [...this.optionsEl.children];
    const idx = options.indexOf(btn);
    if (idx === this.correctIndex) {
      const step = LEGO_STEPS[this.step];
      this.model.querySelectorAll(`[data-part="${step.part}"]`).forEach((p) => p.classList.add('built'));
      if (step.part === 'body') this.model.querySelector('[data-part="belly"]')?.classList.add('built');
      this.game.audio.sfx('pop');
      this.step++;
      if (this.step >= LEGO_STEPS.length) {
        this.completed = true;
        if (!this.progress.lego) {
          this.progress.lego = true;
          this.game.addVibe(150);
          this.game.audio.sfx('win');
          this.game.progressChanged();
          this.game.ui.toast({ icon: '🧱', title: 'Лего-динозаврик собран!', text: '+150 вайба · дом №8 на высоте' });
        }
      } else {
        this.game.audio.sfx('tick');
      }
      this.render();
    } else {
      btn.classList.remove('wrong');
      void btn.offsetWidth;
      btn.classList.add('wrong');
      this.feedbackEl.textContent = 'Не та деталь. Посмотри на цвет и размер.';
      this.feedbackEl.className = 'lego-feedback show wrong';
      this.game.audio.sfx('wrong');
      setTimeout(() => {
        if (this.el.isConnected) {
          btn.classList.remove('wrong');
          this.feedbackEl.classList.remove('show');
        }
      }, 600);
    }
  }
}

// ---------------------------------------------------------------------------
// Board games: mate-in-one chess puzzle + domino chain
// ---------------------------------------------------------------------------
const CHESS_FILES = 'abcdefgh';
const CHESS_GLYPHS = { k: '♚', q: '♛', p: '♟' };

function rcOf(sq) {
  return { r: 8 - Number(sq[1]), c: CHESS_FILES.indexOf(sq[0]) };
}
function sqOf(r, c) {
  if (r < 0 || r > 7 || c < 0 || c > 7) return null;
  return `${CHESS_FILES[c]}${8 - r}`;
}
function pieceAt(pieces, sq) {
  return pieces.find((p) => p.sq === sq);
}
function clonePieces(pieces) {
  return pieces.map((p) => ({ ...p }));
}
function isSquareAttacked(pieces, sq, byColor) {
  const target = rcOf(sq);
  for (const p of pieces) {
    if (!p || p.color !== byColor) continue;
    const { r, c } = rcOf(p.sq);
    const dr = target.r - r;
    const dc = target.c - c;
    const adr = Math.abs(dr);
    const adc = Math.abs(dc);
    if (p.type === 'k') {
      if (Math.max(adr, adc) === 1) return true;
    } else if (p.type === 'p') {
      const dir = byColor === 'w' ? -1 : 1;
      if (adr === 1 && dc === dir) return true;
    } else if (p.type === 'q') {
      if (adr === 0 || adc === 0 || adr === adc) {
        const sr = Math.sign(dr);
        const sc = Math.sign(dc);
        let rr = r + sr;
        let cc = c + sc;
        let clear = true;
        while (rr !== target.r || cc !== target.c) {
          if (pieceAt(pieces, sqOf(rr, cc))) {
            clear = false;
            break;
          }
          rr += sr;
          cc += sc;
        }
        if (clear) return true;
      }
    }
  }
  return false;
}

function pseudoMoves(pieces, piece, forAttack = false) {
  const moves = [];
  const { r, c } = rcOf(piece.sq);
  const add = (rr, cc) => {
    const sq = sqOf(rr, cc);
    if (!sq) return false;
    const other = pieceAt(pieces, sq);
    if (other && other.color === piece.color) return false;
    moves.push(sq);
    return !other;
  };
  if (piece.type === 'q' || piece.type === 'k') {
    const dirs =
      piece.type === 'q'
        ? [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
            [1, 1],
            [1, -1],
            [-1, 1],
            [-1, -1],
          ]
        : [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
            [1, 1],
            [1, -1],
            [-1, 1],
            [-1, -1],
          ];
    for (const [dr, dc] of dirs) {
      let rr = r + dr;
      let cc = c + dc;
      while (rr >= 0 && rr <= 7 && cc >= 0 && cc <= 7) {
        const sq = sqOf(rr, cc);
        const other = pieceAt(pieces, sq);
        if (other && other.color === piece.color) break;
        moves.push(sq);
        if (other || piece.type === 'k') break;
        rr += dr;
        cc += dc;
      }
    }
  } else if (piece.type === 'p') {
    const dir = piece.color === 'w' ? -1 : 1;
    const one = sqOf(r + dir, c);
    if (one && !pieceAt(pieces, one)) {
      moves.push(one);
      const startRow = piece.color === 'w' ? 6 : 1;
      const two = sqOf(r + dir * 2, c);
      if (r === startRow && two && !pieceAt(pieces, two)) moves.push(two);
    }
    for (const dc of [-1, 1]) {
      const sq = sqOf(r + dir, c + dc);
      if (!sq) continue;
      const other = pieceAt(pieces, sq);
      if (other && other.color !== piece.color) moves.push(sq);
    }
  }
  return forAttack ? moves : moves;
}

function simulateMove(pieces, fromSq, toSq) {
  const moving = pieceAt(pieces, fromSq);
  if (!moving) return null;
  const next = pieces.filter((p) => p.sq !== toSq).map((p) => (p.id === moving.id ? { ...p, sq: toSq } : { ...p }));
  return next;
}

function whiteLegalMoves(pieces, piece) {
  const out = [];
  for (const to of pseudoMoves(pieces, piece)) {
    const next = simulateMove(pieces, piece.sq, to);
    const wk = next.find((p) => p.color === 'w' && p.type === 'k');
    if (wk && isSquareAttacked(next, wk.sq, 'b')) continue;
    out.push(to);
  }
  return out;
}

function isCheckmate(pieces) {
  const bk = pieces.find((p) => p.color === 'b' && p.type === 'k');
  if (!bk) return false;
  if (!isSquareAttacked(pieces, bk.sq, 'w')) return false;
  // any legal black move?
  for (const p of pieces) {
    if (p.color !== 'b') continue;
    for (const to of pseudoMoves(pieces, p)) {
      const next = simulateMove(pieces, p.sq, to);
      const k = next.find((q) => q.color === 'b' && q.type === 'k');
      if (k && !isSquareAttacked(next, k.sq, 'w')) return false;
    }
  }
  return true;
}

const CHESS_INITIAL = [
  { id: 'wk', type: 'k', color: 'w', sq: 'f6' },
  { id: 'wq', type: 'q', color: 'w', sq: 'e7' },
  { id: 'bk', type: 'k', color: 'b', sq: 'h8' },
  { id: 'bp1', type: 'p', color: 'b', sq: 'g7' },
  { id: 'bp2', type: 'p', color: 'b', sq: 'h7' },
];

const DOMINO_PIPS = {
  0: [],
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

function dominoHalfHTML(n) {
  const on = DOMINO_PIPS[n] || [];
  let cells = '';
  for (let i = 0; i < 9; i++) cells += `<i class="${on.includes(i) ? 'on' : ''}"></i>`;
  return `<span class="dom-half">${cells}</span>`;
}
function dominoTileHTML(a, b, { button = true, attr = '', extraClass = '' } = {}) {
  const inner = `<span class="domino-inner">${dominoHalfHTML(a)}<span class="dom-divider"></span>${dominoHalfHTML(b)}</span>`;
  if (button) return `<button class="domino-tile ${extraClass}" type="button" ${attr}>${inner}</button>`;
  return `<div class="domino-tile static ${extraClass}">${inner}</div>`;
}

export class BoardMini extends MiniBase {
  constructor(game) {
    super(game, 'board');
    this.game = game;
    this.progress = game.progress;
    // chess state
    this.chess = {
      pieces: clonePieces(CHESS_INITIAL),
      selected: null,
      legal: [],
      hint: [],
      solved: Boolean(this.progress.chess),
      message: '',
      messageType: '',
    };
    if (this.chess.solved) {
      // show a neat mating pattern until the player chooses to replay
      this.chess.pieces = simulateMove(CHESS_INITIAL, 'e7', 'e8');
    }
    // domino state
    this.domino = {
      chain: [[6, 3]],
      hand: [
        { id: 'd1', a: 3, b: 4 },
        { id: 'd2', a: 4, b: 1 },
        { id: 'd3', a: 2, b: 5 },
        { id: 'd4', a: 6, b: 1 },
      ],
      placed: 0,
      solved: false,
      message: '',
      messageType: '',
    };
    if (this.progress.domino) {
      this.domino.chain = [
        [6, 3],
        [3, 4],
        [4, 1],
      ];
      this.domino.hand = [
        { id: 'd3', a: 2, b: 5 },
        { id: 'd4', a: 6, b: 1 },
      ];
      this.domino.placed = 2;
      this.domino.solved = true;
    }
    this.tab = !this.chess.solved ? 'chess' : !this.domino.solved ? 'domino' : 'chess';
    this.el.innerHTML = [
      '<div class="mini-backdrop">',
      '  <div class="mini-card board-card">',
      '    <button class="mini-close" type="button" data-close-mini aria-label="Закрыть">×</button>',
      '    <div class="board-head">',
      '      <div>',
      '        <div class="mini-kicker">стол у дома №11 · под навесом</div>',
      '        <h2 class="mini-title">Настолки на Луговой</h2>',
      '      </div>',
      '      <div class="board-total" id="board-total">0 / 2</div>',
      '    </div>',
      '    <div class="board-tabs" role="tablist">',
      '      <button class="board-tab" type="button" data-tab="chess" role="tab"><span>♞</span> Шахматы <em id="chess-tab-state"></em></button>',
      '      <button class="board-tab" type="button" data-tab="domino" role="tab"><span>🎲</span> Домино <em id="domino-tab-state"></em></button>',
      '    </div>',
      '    <div class="board-panel" id="panel-chess">',
      '      <div class="chess-wrap">',
      '        <div class="chess-board" id="chess-board" aria-label="Шахматная доска"></div>',
      '        <div class="chess-side">',
      '          <div class="chess-badge">МАТ В ОДИН ХОД</div>',
      '          <p class="board-lead">Ход белых. Поставь мат чёрному королю — и партия твоя.</p>',
      '          <div class="turn-line"><span class="turn-dot"></span> Ходят белые</div>',
      '          <div class="board-feedback" id="chess-feedback" aria-live="polite"></div>',
      '          <div class="chess-actions">',
      '            <button class="btn ghost compact" type="button" data-chess-hint>Подсказка</button>',
      '            <button class="btn ghost compact" type="button" data-chess-reset>Ещё раз</button>',
      '          </div>',
      '          <p class="board-small">Сначала выбери белую фигуру, потом клетку для хода. Подсвеченные клетки — допустимые ходы.</p>',
      '        </div>',
      '      </div>',
      '    </div>',
      '    <div class="board-panel" id="panel-domino" hidden>',
      '      <div class="domino-wrap">',
      '        <div class="domino-info">',
      '          <div class="chess-badge">ДОМИНО · ЦЕПОЧКА</div>',
      '          <p class="board-lead">Приставляй костяшку к одному из открытых концов. Сложи два хода — и цепочка готова.</p>',
      '        </div>',
      '        <div class="domino-chain" id="domino-chain"></div>',
      '        <div class="domino-ends" id="domino-ends"></div>',
      '        <div class="domino-hand-label">Твои костяшки:</div>',
      '        <div class="domino-hand" id="domino-hand"></div>',
      '        <div class="board-feedback" id="domino-feedback" aria-live="polite"></div>',
      '        <div class="domino-actions"><button class="btn ghost compact" type="button" data-domino-reset>Разложить заново</button></div>',
      '      </div>',
      '    </div>',
      '  </div>',
      '</div>',
    ].join('\n');
    this.chessBoardEl = this.el.querySelector('#chess-board');
    this.chessFeedbackEl = this.el.querySelector('#chess-feedback');
    this.hintBtn = this.el.querySelector('[data-chess-hint]');
    this.dominoChainEl = this.el.querySelector('#domino-chain');
    this.dominoHandEl = this.el.querySelector('#domino-hand');
    this.dominoEndsEl = this.el.querySelector('#domino-ends');
    this.dominoFeedbackEl = this.el.querySelector('#domino-feedback');
    this.el.querySelector('[data-close-mini]')?.addEventListener('click', () => this.close());
    this.el.addEventListener('click', (e) => this.onClick(e));
    this.switchTab(this.tab);
    game.audio.sfx('modal');
  }

  onClick(e) {
    const tab = e.target.closest('[data-tab]');
    if (tab) {
      this.switchTab(tab.dataset.tab);
      this.game.audio.sfx('click');
      return;
    }
    if (e.target.closest('[data-chess-hint]')) {
      this.showHint();
      return;
    }
    if (e.target.closest('[data-chess-reset]')) {
      this.resetChess();
      return;
    }
    const sq = e.target.closest('[data-sq]');
    if (sq) {
      this.onSquareClick(sq.dataset.sq);
      return;
    }
    if (e.target.closest('[data-domino-reset]')) {
      this.resetDomino();
      return;
    }
    const tile = e.target.closest('[data-domino-tile]');
    if (tile) this.onDominoClick(tile.dataset.dominoTile);
  }

  switchTab(tab) {
    this.tab = tab;
    this.el.querySelectorAll('.board-tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
    this.el.querySelector('#panel-chess').hidden = tab !== 'chess';
    this.el.querySelector('#panel-domino').hidden = tab !== 'domino';
    this.renderChess();
    this.renderDomino();
  }

  setChessFeedback(text, kind = '') {
    this.chess.message = text;
    this.chess.messageType = kind;
    this.chessFeedbackEl.textContent = text;
    this.chessFeedbackEl.className = `board-feedback ${kind ? 'show ' + kind : ''}`;
  }

  renderChess() {
    const st = this.chess;
    const hintSet = new Set(st.hint);
    const legalSet = new Set(st.legal);
    let html = '';
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const sq = sqOf(r, c);
        const piece = pieceAt(st.pieces, sq);
        const isSel = st.selected === sq;
        const cls = ['chess-sq', (r + c) % 2 === 0 ? 'light' : 'dark'];
        if (isSel) cls.push('selected');
        if (legalSet.has(sq)) cls.push('target');
        if (hintSet.has(sq)) cls.push('mate-hint');
        const coord = `${r === 7 ? `<i class="sq-file">${CHESS_FILES[c]}</i>` : ''}${c === 0 ? `<i class="sq-rank">${8 - r}</i>` : ''}`;
        const pieceHtml = piece
          ? `<span class="chess-piece ${piece.color} ${piece.type}" aria-label="${piece.color === 'w' ? 'белая' : 'чёрная'} ${piece.type === 'q' ? 'ферзь' : piece.type === 'k' ? 'король' : 'пешка'}">${CHESS_GLYPHS[piece.type]}</span>`
          : '';
        html += `<button type="button" class="chess-sq ${cls.slice(1).join(' ')}" data-sq="${sq}" aria-label="Клетка ${sq}">${coord}${pieceHtml}</button>`;
      }
    }
    this.chessBoardEl.innerHTML = html;
    this.chessFeedbackEl.textContent = st.message;
    this.chessFeedbackEl.className = `board-feedback ${st.message ? 'show ' + st.messageType : ''}`;
    this.hintBtn.disabled = st.solved;
    this.el.querySelector('#panel-chess').classList.toggle('solved', st.solved);
    this.el.querySelector('#chess-tab-state').textContent = this.progress.chess ? 'решено' : '';
    this.el.querySelector('#chess-tab-state').className = this.progress.chess ? 'tab-state done' : 'tab-state';
    this.updateTotal();
  }

  onSquareClick(sq) {
    const st = this.chess;
    if (st.solved) {
      this.setChessFeedback('Мат уже записан в дневник. Нажми «Ещё раз», если хочется повторить.', 'info');
      return;
    }
    const piece = pieceAt(st.pieces, sq);
    if (st.selected) {
      if (st.legal.includes(sq)) {
        const from = st.selected;
        const moving = pieceAt(st.pieces, from);
        const next = simulateMove(st.pieces, from, sq);
        if (isCheckmate(next)) {
          st.pieces = next;
          st.selected = null;
          st.legal = [];
          st.hint = [];
          st.solved = true;
          const notation = `${CHESS_GLYPHS[moving.type]}${moving.type === 'q' ? 'd' : 'k'}${sq}`;
          const wasSolved = this.progress.chess;
          this.progress.chess = true;
          this.setChessFeedback(`МАТ! ${sq} — блестящий ход. Чёрному королю некуда идти.`, 'success');
          this.game.audio.sfx(wasSolved ? 'goal' : 'win');
          if (!wasSolved) {
            this.game.addVibe(120);
            this.game.ui.toast({ icon: '♞', title: 'Мат в один ход!', text: '+120 вайба · шахматная задача решена' });
          }
          this.game.progressChanged();
          this.renderChess();
          this.renderDomino();
        } else {
          // not mate — do not commit the move; reset selection
          st.selected = null;
          st.legal = [];
          st.hint = [];
          const checked = isSquareAttacked(next, next.find((p) => p.id === 'bk').sq, 'w');
          this.setChessFeedback(checked ? 'Шах — но не мат! У короля есть ответ. Попробуй другой ход.' : 'Пока не мат. Подумай, куда поставить ферзя, чтобы королю некуда было деться.', 'wrong');
          this.game.audio.sfx('wrong');
          this.renderChess();
        }
        return;
      }
      if (piece && piece.color === 'w') {
        this.selectPiece(piece);
        return;
      }
      st.selected = null;
      st.legal = [];
      this.setChessFeedback('Так эта фигура не ходит.', 'wrong');
      this.renderChess();
      return;
    }
    if (piece && piece.color === 'w') {
      this.selectPiece(piece);
    } else if (piece && piece.color === 'b') {
      this.setChessFeedback('Чёрные ждут твоего мата. Выбери белую фигуру.', 'info');
      this.renderChess();
    }
  }

  selectPiece(piece) {
    const st = this.chess;
    st.selected = piece.sq;
    st.legal = whiteLegalMoves(st.pieces, piece);
    st.hint = [];
    this.setChessFeedback(
      piece.type === 'q' ? 'Ферзь выбран. Куда поставишь мат?' : 'Король выбран. Осторожно, он не любит далёких прогулок.',
      'info',
    );
    this.game.audio.sfx('tick');
    this.renderChess();
  }

  showHint() {
    const st = this.chess;
    if (st.solved) return;
    const hints = [];
    for (const piece of st.pieces.filter((p) => p.color === 'w')) {
      for (const to of whiteLegalMoves(st.pieces, piece)) {
        const next = simulateMove(st.pieces, piece.sq, to);
        if (isCheckmate(next)) hints.push(to);
      }
    }
    st.hint = [...new Set(hints)];
    st.selected = null;
    st.legal = [];
    this.setChessFeedback(
      st.hint.length ? 'Подсказка: звёздочкой отмечены поля, с которых ферзь ставит мат.' : 'Хм, подсказка не нашлась — попробуй ещё раз.',
      'info',
    );
    this.game.audio.sfx('click');
    this.renderChess();
  }

  resetChess() {
    const st = this.chess;
    st.pieces = clonePieces(CHESS_INITIAL);
    st.selected = null;
    st.legal = [];
    st.hint = [];
    st.solved = false;
    st.message = this.progress.chess
      ? 'Мат уже в дневнике. Можно повторить задачу для удовольствия.'
      : 'Ход белых. Найди мат в один ход.';
    st.messageType = 'info';
    this.game.audio.sfx('click');
    this.renderChess();
  }

  updateTotal() {
    const n = (this.progress.chess ? 1 : 0) + (this.progress.domino ? 1 : 0);
    this.el.querySelector('#board-total').textContent = `${n} / 2`;
    this.el.querySelector('#domino-tab-state').textContent = this.progress.domino ? 'сложено' : '';
    this.el.querySelector('#domino-tab-state').className = this.progress.domino ? 'tab-state done' : 'tab-state';
  }

  renderDomino() {
    const st = this.domino;
    this.dominoChainEl.innerHTML = st.chain.map(([a, b]) => dominoTileHTML(a, b, { button: false })).join('<span class="dom-chain-join">·</span>');
    const left = st.chain[0][0];
    const right = st.chain[st.chain.length - 1][1];
    this.dominoEndsEl.innerHTML = `Открытые концы: <b>${left}</b> и <b>${right}</b>${st.solved ? ' <span class="dom-crown">✓ цепочка сложена!</span>' : ''}`;
    this.dominoHandEl.innerHTML = st.hand
      .map((t) => dominoTileHTML(t.a, t.b, { attr: `data-domino-tile="${t.id}" aria-label="Домино ${t.a} и ${t.b}"` }))
      .join('');
    if (st.solved) this.dominoHandEl.classList.add('solved');
    else this.dominoHandEl.classList.remove('solved');
    this.dominoFeedbackEl.textContent = st.message;
    this.dominoFeedbackEl.className = `board-feedback ${st.message ? 'show ' + st.messageType : ''}`;
    this.updateTotal();
  }

  onDominoClick(id) {
    const st = this.domino;
    if (st.solved) {
      st.message = 'Цепочка уже сложена! Нажми «Разложить заново», если хочется повторить.';
      st.messageType = 'info';
      this.renderDomino();
      return;
    }
    const tile = st.hand.find((t) => t.id === id);
    if (!tile) return;
    const left = st.chain[0][0];
    const right = st.chain[st.chain.length - 1][1];
    const matchR = tile.a === right || tile.b === right;
    const matchL = tile.a === left || tile.b === left;
    if (!matchR && !matchL) {
      st.message = `Не подходит: открытые концы — ${left} и ${right}.`;
      st.messageType = 'wrong';
      this.game.audio.sfx('wrong');
      this.renderDomino();
      const btn = this.dominoHandEl.querySelector(`[data-domino-tile="${id}"]`);
      if (btn) {
        btn.classList.add('wrong');
        setTimeout(() => btn.classList.remove('wrong'), 500);
      }
      return;
    }
    st.hand = st.hand.filter((t) => t.id !== id);
    if (matchR) {
      st.chain.push(tile.a === right ? [tile.a, tile.b] : [tile.b, tile.a]);
    } else {
      st.chain.unshift(tile.b === left ? [tile.a, tile.b] : [tile.b, tile.a]);
    }
    st.placed++;
    this.game.audio.sfx('tick');
    if (st.placed >= 2) {
      st.solved = true;
      const wasSolved = this.progress.domino;
      this.progress.domino = true;
      st.message = 'Домино! Цепочка сходится — красиво пристроил.';
      st.messageType = 'success';
      this.game.audio.sfx(wasSolved ? 'goal' : 'win');
      if (!wasSolved) {
        this.game.addVibe(120);
        this.game.ui.toast({ icon: '🎲', title: 'Домино сложено!', text: '+120 вайба · настольный уголок у дома №11' });
      }
      this.game.progressChanged();
    } else {
      st.message = `Есть! Теперь открыты ${st.chain[0][0]} и ${st.chain[st.chain.length - 1][1]}. Сделай ещё один ход.`;
      st.messageType = 'info';
    }
    this.renderDomino();
  }

  resetDomino() {
    const st = this.domino;
    st.chain = [[6, 3]];
    st.hand = [
      { id: 'd1', a: 3, b: 4 },
      { id: 'd2', a: 4, b: 1 },
      { id: 'd3', a: 2, b: 5 },
      { id: 'd4', a: 6, b: 1 },
    ];
    st.placed = 0;
    st.solved = false;
    st.message = this.progress.domino
      ? 'Домино уже в дневнике. Можно повторить для удовольствия.'
      : 'Начни с костяшки, которая подходит к 6 или 3.';
    st.messageType = 'info';
    this.game.audio.sfx('click');
    this.renderDomino();
  }
}

// ---------------------------------------------------------------------------
// Street football: aim, power, shoot — keeper dives
// ---------------------------------------------------------------------------
export class FootballMini extends MiniBase {
  constructor(game) {
    super(game, 'football');
    this.game = game;
    this.progress = game.progress;
    const fb = game.world.football;
    this.goalX = fb.goalX;
    this.goalZ = fb.goalZ;
    this.goalW = fb.goalWidth;
    this.goalH = fb.goalHeight;
    this.ball = fb.ball;
    this.ballHome = fb.ballHome;
    this.keeper = fb.keeper;
    this.keeperBaseX = this.goalX;
    this.keeperBaseZ = fb.goalZ + 0.34;
    this.cow = game.world.cow || null;
    this.cowCycle = 5.1;
    this.cowCalmUntil = 3.0;
    this.cowWarnUntil = 3.95;
    this.cowTimer = 0;
    this.cowMode = 'calm';
    this.cowWillBlock = false;
    this.cowBlocks = 0;
    this.poopHitT = 0.42;
    this.poopShots = [];
    this.maxShots = 3;
    this.needed = 2;
    this.shots = 0;
    this.goals = 0;
    this.shotResults = [];
    this.phase = 'aim';
    this.phaseT = 0;
    this.aimNorm = 0;
    this.aimX = this.goalX;
    this.power = 0.1;
    this.keeperTarget = this.goalX;
    this.keeperSide = 0;
    this.outcome = null;
    this.ballVel = new THREE.Vector3();
    this.gravity = 13.5;
    this.finished = false;
    this.feedback = '';
    this.feedbackKind = '';
    this.keeper.userData.busy = true;
    this.keeper.position.set(this.keeperBaseX, 0, this.keeperBaseZ);
    this.keeper.rotation.set(0, 0, 0);
    this._savedVisible = game.characters.map((c) => c.root.visible);
    game.characters.forEach((c) => {
      c.root.visible = false;
    });
    this.resetBall();

    // 3D aim marker hovering in front of the goal
    this.aimMarker = new THREE.Group();
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.27, 0.045, 8, 26),
      new THREE.MeshBasicMaterial({ color: '#ffe58a', transparent: true, opacity: 0.96, depthTest: false }),
    );
    ring.renderOrder = 20;
    this.aimMarker.add(ring);
    const dot = new THREE.Mesh(
      new THREE.CircleGeometry(0.055, 16),
      new THREE.MeshBasicMaterial({ color: '#fff7d6', transparent: true, opacity: 0.95, depthTest: false }),
    );
    dot.renderOrder = 21;
    dot.position.z = 0.01;
    this.aimMarker.add(dot);
    this.aimMarker.position.set(this.goalX, 0.98, this.goalZ + 0.13);
    game.scene.add(this.aimMarker);

    // pooled "surprises" for Zorka's interference
    this.poopGroup = new THREE.Group();
    this.poopGroup.name = 'cow-surprises';
    game.scene.add(this.poopGroup);
    this.poopGeo = new THREE.IcosahedronGeometry(0.088, 1);
    this.poopMat = new THREE.MeshStandardMaterial({ color: '#6f4a2c', roughness: 0.68 });
    this.poopMeshes = Array.from({ length: 3 }, () => {
      const m = new THREE.Mesh(this.poopGeo, this.poopMat);
      m.visible = false;
      m.castShadow = true;
      m.receiveShadow = true;
      this.poopGroup.add(m);
      return m;
    });
    if (this.cow) {
      this.cow.mode = 'calm';
      this.cow.happy = 0;
    }

    this.el.innerHTML = [
      '<div class="fb-hud">',
      '  <div class="fb-top">',
      '    <div class="fb-brand"><span class="fb-icon">⚽</span><div><b>ФУТБОЛ НА ЛУГОВОЙ</b><small>три удара · нужно два гола</small></div></div>',
      '    <div class="fb-score"><span class="fb-goals" id="fb-goals">0</span><span class="fb-score-sep">/</span><span class="fb-shots" id="fb-shots">0</span><small>голов / ударов</small><div class="fb-dots" id="fb-dots"></div></div>',
      '    <button class="fb-esc" type="button" data-fb-close aria-label="Выйти с поля">выход <kbd>Esc</kbd></button>',
      '  </div>',
      '  <div class="fb-cow-pill calm" id="fb-cow-pill" aria-live="polite">',
      '    <span class="fb-cow-icon">🐄</span>',
      '    <span class="fb-cow-copy"><b>Зорька</b><small id="fb-cow-text">жуёт траву — можно бить</small></span>',
      '  </div>',
      '  <div class="fb-feedback" id="fb-feedback" aria-live="polite"></div>',
      '  <div class="fb-bars" id="fb-bars">',
      '    <div class="fb-meter" id="fb-meter-aim">',
      '      <div class="fb-meter-head"><span>ПРИЦЕЛ</span><small>влево-вправо</small></div>',
      '      <div class="fb-meter-track"><div class="fb-meter-goal"></div><div class="fb-meter-pointer" id="fb-aim-pointer"></div></div>',
      '    </div>',
      '    <div class="fb-meter" id="fb-meter-power">',
      '      <div class="fb-meter-head"><span>СИЛА УДАРА</span><small>жми в зелёной зоне</small></div>',
      '      <div class="fb-meter-track"><div class="fb-meter-sweet"></div><div class="fb-meter-pointer" id="fb-power-pointer"></div></div>',
      '    </div>',
      '    <button class="btn primary fb-action" id="fb-action" type="button">ЗАФИКСИРОВАТЬ ПРИЦЕЛ <kbd>Пробел</kbd></button>',
      '  </div>',
      '  <div class="fb-hint">Наведи прицел на угол ворот и поймай силу. Но следи за Зорькой: жуёт траву — бей, подняла хвост — жди, иначе какашки собьют мяч!</div>',
      '  <div class="fb-summary" id="fb-summary" hidden></div>',
      '</div>',
    ].join('\n');
    this.goalsEl = this.el.querySelector('#fb-goals');
    this.shotsEl = this.el.querySelector('#fb-shots');
    this.dotsEl = this.el.querySelector('#fb-dots');
    this.feedbackEl = this.el.querySelector('#fb-feedback');
    this.aimMeter = this.el.querySelector('#fb-meter-aim');
    this.powerMeter = this.el.querySelector('#fb-meter-power');
    this.aimPointer = this.el.querySelector('#fb-aim-pointer');
    this.powerPointer = this.el.querySelector('#fb-power-pointer');
    this.actionBtn = this.el.querySelector('#fb-action');
    this.summaryEl = this.el.querySelector('#fb-summary');
    this.cowPill = this.el.querySelector('#fb-cow-pill');
    this.cowText = this.el.querySelector('#fb-cow-text');
    this.actionBtn.addEventListener('click', () => this.advance());
    this.el.querySelector('[data-fb-close]')?.addEventListener('click', () => this.close());
    this.summaryEl.addEventListener('click', (e) => {
      if (e.target.closest('[data-fb-again]')) this.restart();
      if (e.target.closest('[data-fb-done]')) this.close();
    });
    this.updateDots();
    this.refreshMeters();
    this.updateCowPill();
    game.audio.sfx('whistle');
  }

  resetBall() {
    this.ball.position.copy(this.ballHome);
    this.ball.rotation.set(0, 0, 0);
    this.ball.scale.setScalar(1);
  }

  resetKeeper() {
    const k = this.keeper;
    k.position.set(this.keeperBaseX, 0, this.keeperBaseZ);
    k.rotation.set(0, 0, 0);
    k.userData.body.position.y = 0;
    k.userData.armL.rotation.set(0, 0, -0.2);
    k.userData.armR.rotation.set(0, 0, 0.2);
    k.userData.foreL.rotation.x = -0.35;
    k.userData.foreR.rotation.x = -0.35;
  }

  cowModeAt(timer) {
    const c = timer % this.cowCycle;
    if (c < this.cowCalmUntil) return 'calm';
    if (c < this.cowWarnUntil) return 'warn';
    return 'armed';
  }

  updateCowPill() {
    if (!this.cowPill) return;
    const texts = {
      calm: 'жуёт траву — можно бить',
      warn: 'поднимает хвост — не бей!',
      armed: 'сейчас ка-ак…',
      poop: 'попала прямо в мяч!',
    };
    this.cowPill.className = `fb-cow-pill ${this.cowMode}`;
    this.cowText.textContent = texts[this.cowMode] || texts.calm;
  }

  clearPoopShots() {
    this.poopShots = [];
    if (this.poopMeshes) for (const m of this.poopMeshes) m.visible = false;
  }

  launchPoop() {
    if (!this.cow) return;
    this.clearPoopShots();
    const rear = new THREE.Vector3();
    this.cow.rear.getWorldPosition(rear);
    const b = this.ball;
    const tH = this.poopHitT;
    const hit = new THREE.Vector3(
      b.position.x + this.ballVel.x * tH,
      Math.max(0.45, b.position.y + this.ballVel.y * tH - 0.5 * this.gravity * tH * tH),
      b.position.z + this.ballVel.z * tH,
    );
    const offsets = [
      [-0.22, 0.13, 0.02],
      [0.2, -0.04, -0.05],
      [0.0, 0.25, 0.08],
    ];
    offsets.forEach((off, i) => {
      const start = rear.clone().add(new THREE.Vector3(off[0] * 0.35, 0.02 * i, off[2]));
      const end = hit.clone().add(new THREE.Vector3(off[0], off[1], off[2]));
      const control = start.clone().lerp(end, 0.5).add(new THREE.Vector3(off[0] * 0.4, 1.0 + i * 0.18, 0));
      this.poopShots.push({
        mesh: this.poopMeshes[i],
        start,
        control,
        end,
        delay: i * 0.035,
        scale: 0.9 + i * 0.17,
      });
    });
    this.cow.mode = 'poop';
    this.cowMode = 'poop';
    this.updateCowPill();
  }

  updatePoopShots() {
    for (const s of this.poopShots) {
      const span = Math.max(0.05, this.poopHitT - s.delay);
      const u = clamp((this.phaseT - s.delay) / span, 0, 1.2);
      if (u >= 1) {
        s.mesh.visible = false;
        continue;
      }
      const inv = 1 - u;
      s.mesh.position.set(
        inv * inv * s.start.x + 2 * inv * u * s.control.x + u * u * s.end.x,
        inv * inv * s.start.y + 2 * inv * u * s.control.y + u * u * s.end.y,
        inv * inv * s.start.z + 2 * inv * u * s.control.z + u * u * s.end.z,
      );
      const sc = s.scale * (0.72 + Math.sin(Math.PI * u) * 0.5);
      s.mesh.scale.set(sc, sc * 0.9, sc * 1.12);
      s.mesh.rotation.x = this.phaseT * 13 + s.delay * 20;
      s.mesh.rotation.z = this.phaseT * 9;
      s.mesh.visible = true;
    }
  }

  getCamera() {
    const shift = this.phase === 'result' && this.outcome === 'goal' ? -0.35 : 0;
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    if (aspect < 0.85) {
      // Portrait phones: pull back a little and look right so both the goal and Zorka fit
      return {
        pos: new THREE.Vector3(this.goalX + 0.82, 3.05, 62.0 + shift),
        target: new THREE.Vector3(this.goalX + 0.62, 1.02, this.goalZ + 1.55),
        fov: 50,
      };
    }
    if (aspect < 1.35) {
      return {
        pos: new THREE.Vector3(this.goalX + 0.62, 2.98, 61.0 + shift),
        target: new THREE.Vector3(this.goalX + 0.35, 1.04, this.goalZ + 1.55),
        fov: 48,
      };
    }
    return {
      pos: new THREE.Vector3(this.goalX + 0.35, 2.95, 60.35 + shift),
      target: new THREE.Vector3(this.goalX, 1.05, this.goalZ + 1.55),
      fov: 46,
    };
  }

  setFeedback(text, kind, sub = '') {
    this.feedback = text;
    this.feedbackKind = kind || '';
    if (sub) {
      this.feedbackEl.innerHTML = `<span>${esc(text)}</span><small>${esc(sub)}</small>`;
    } else {
      this.feedbackEl.textContent = text;
    }
    this.feedbackEl.className = `fb-feedback ${text ? 'show' : ''} ${kind || ''}`;
  }

  updateDots() {
    let d = '';
    for (let i = 0; i < this.maxShots; i++) {
      let cls = '';
      if (i < this.shots) cls = this.shotResults[i] === 'goal' ? 'goal' : 'miss';
      d += `<i class="${cls}"></i>`;
    }
    this.dotsEl.innerHTML = d;
    this.goalsEl.textContent = String(this.goals);
    this.shotsEl.textContent = String(this.shots);
  }

  refreshMeters() {
    const isAim = this.phase === 'aim';
    const isPower = this.phase === 'power';
    this.aimMeter.classList.toggle('active', isAim);
    this.powerMeter.classList.toggle('active', isPower);
    this.aimPointer.style.left = `${50 + this.aimNorm * 44}%`;
    this.powerPointer.style.left = `${Math.min(98, Math.max(2, this.power * 100))}%`;
    if (this.finished) {
      this.actionBtn.disabled = true;
      this.actionBtn.innerHTML = 'МАТЧ ЗАВЕРШЁН';
    } else if (isAim) {
      this.actionBtn.disabled = false;
      this.actionBtn.innerHTML = 'ЗАФИКСИРОВАТЬ ПРИЦЕЛ <kbd>Пробел</kbd>';
    } else if (isPower) {
      this.actionBtn.disabled = false;
      this.actionBtn.innerHTML = 'УДАРИТЬ! <kbd>Пробел</kbd>';
    } else if (this.phase === 'flight') {
      this.actionBtn.disabled = true;
      this.actionBtn.innerHTML = 'МЯЧ В ИГРЕ…';
    } else if (this.phase === 'result') {
      this.actionBtn.disabled = true;
      this.actionBtn.innerHTML = 'СЕКУНДУ…';
    }
  }

  onKeyDown(e) {
    if (e.code === 'Space' || e.code === 'Enter' || e.code === 'NumpadEnter') {
      e.preventDefault();
      if (this.phase === 'done') {
        if (e.code === 'Space' || e.code === 'Enter') this.close();
      } else {
        this.advance();
      }
    }
    if (e.code === 'KeyR' && this.phase === 'done') this.restart();
  }

  advance() {
    if (this.phase === 'aim') {
      this.aimX = this.goalX + this.aimNorm * (this.goalW / 2 - 0.55);
      this.cowWillBlock = this.cowMode !== 'calm';
      this.phase = 'power';
      this.phaseT = 0;
      this.power = 0.1;
      const roll = Math.random();
      const off = roll < 0.35 ? -1.48 : roll < 0.7 ? 1.48 : 0;
      this.keeperTarget = this.goalX + off;
      this.keeperSide = Math.sign(off);
      this.setFeedback('', '');
      this.game.audio.sfx('tick');
      this.refreshMeters();
    } else if (this.phase === 'power') {
      this.kick();
    }
  }

  kick() {
    const power = this.power;
    const aimX = this.aimX;
    this.game.audio.sfx('kickHit');
    this.ball.position.copy(this.ballHome);
    let baseOutcome;
    if (power < 0.3) baseOutcome = 'weak';
    else if (Math.abs(aimX - this.keeperTarget) <= 0.96) baseOutcome = 'save';
    else baseOutcome = 'goal';
    const outcome = this.cowWillBlock && baseOutcome !== 'weak' ? 'poop' : baseOutcome;
    this.outcome = outcome;
    const G = this.gravity;
    const T = outcome === 'weak' ? 1.05 : outcome === 'poop' ? 0.68 - 0.15 * power : 0.75 - 0.21 * power;
    const ball = this.ball;
    const targetZ = outcome === 'weak' ? this.goalZ + 3.6 : this.goalZ + 0.1;
    const targetY = outcome === 'weak' ? 0.52 : 1.08 + (power - 0.5) * 0.25;
    const vz = (targetZ - ball.position.z) / T;
    const vx = ((aimX - ball.position.x) / T) * (outcome === 'weak' ? 0.78 : 1);
    const vy = (targetY - ball.position.y + 0.5 * G * T * T) / T;
    this.ballVel.set(vx, vy, vz);
    this.poopHitT = T * 0.72;
    this.phase = 'flight';
    this.phaseT = 0;
    if (outcome === 'poop') {
      this.launchPoop();
    } else {
      if (this.cow) this.cow.mode = 'calm';
      this.cowMode = 'calm';
      this.updateCowPill();
    }
    this.aimMarker.visible = false;
    this.setFeedback('', '');
    this.refreshMeters();
  }

  resolveShot() {
    if (this.phase !== 'flight') return;
    const outcome = this.outcome;
    this.phase = 'result';
    this.phaseT = 0;
    this.shotResults = this.shotResults || [];
    this.shotResults[this.shots] = outcome;
    this.shots++;
    if (outcome === 'goal') this.goals++;
    this.game.audio.sfx(outcome === 'goal' ? 'goal' : outcome === 'save' ? 'save' : outcome === 'poop' ? 'plop' : 'wrong');
    if (outcome === 'goal') {
      this.setFeedback('ГОЛ!', 'goal');
      this.game.characters.forEach((c) => c.celebrate(1.6));
    } else if (outcome === 'save') {
      this.setFeedback('ВРАТАРЬ ВЗЯЛ!', 'save');
    } else if (outcome === 'poop') {
      this.cowBlocks++;
      this.cowMode = 'poop';
      this.updateCowPill();
      this.setFeedback('ЗОРЬКА ПОМЕШАЛА!', 'poop', 'Какашки долетели быстрее мяча.');
      this.ballVel.set(this.ballVel.x * 0.2 + 0.75, 1.7, 1.35);
    } else {
      this.setFeedback('НЕ ХВАТИЛО СИЛЫ', 'weak');
    }
    this.clearPoopShots();
    this.updateDots();
    this.refreshMeters();
  }

  finish(win) {
    this.phase = 'done';
    this.finished = true;
    this.aimMarker.visible = false;
    this.el.classList.add('done');
    this.setFeedback('', '');
    this.clearPoopShots();
    if (this.cow) this.cow.mode = 'idle';
    const firstWin = win && !this.progress.football.done;
    if (win) {
      this.progress.football.done = true;
      this.game.addVibe(firstWin ? 200 : 40);
      this.game.audio.sfx('win');
      if (firstWin) {
        this.game.ui.toast({ icon: '⚽', title: 'Победа на Луговой!', text: '+200 вайба · двор помнит героев' });
      }
    } else {
      this.game.audio.sfx('lose');
    }
    this.summaryEl.hidden = false;
    this.summaryEl.innerHTML = [
      '<div class="fb-summary-card">',
      `  <div class="fb-summary-icon">${win ? '🏆' : '🥲'}</div>`,
      '  <div class="mini-kicker">футбол на Луговой · дом №4</div>',
      `  <h3>${win ? 'ПОБЕДА НА ЛУГОВОЙ!' : 'ПОЧТИ ПОЛУЧИЛОСЬ'}</h3>`,
      `  <p class="fb-summary-score"><b>${this.goals}</b> из ${this.maxShots} ${win ? '— вратарь повержен!' : '— вратарь оказался хитрее.'}</p>`,
      `  <p class="fb-summary-note">${win ? (firstWin ? 'Дом №4 ликует. Мяч — в сетке, вайб — в кармане.' : 'Ещё одна красивая победа на улице Луговой.') : 'Ничего, на Луговой всегда есть второй тайм. Попробуй ещё раз — цели в угол и бей сильнее.'}${this.cowBlocks > 0 ? ' А Зорька сегодня в ударе: бей, пока она спокойно жуёт траву.' : ''}</p>`,
      '  <div class="fb-summary-actions">',
      '    <button class="btn ghost" type="button" data-fb-again>Сыграть ещё раз <kbd>R</kbd></button>',
      '    <button class="btn primary" type="button" data-fb-done>На Луговую <kbd>Пробел</kbd></button>',
      '  </div>',
      '</div>',
    ].join('');
    this.refreshMeters();
    this.game.progressChanged();
  }

  restart() {
    this.shots = 0;
    this.goals = 0;
    this.shotResults = [];
    this.outcome = null;
    this.finished = false;
    this.el.classList.remove('done');
    this.phase = 'aim';
    this.phaseT = 0;
    this.aimNorm = 0;
    this.power = 0.1;
    this.keeperTarget = this.goalX;
    this.keeperSide = 0;
    this.cowBlocks = 0;
    this.cowTimer = 0;
    this.cowMode = 'calm';
    this.cowWillBlock = false;
    if (this.cow) this.cow.mode = 'calm';
    this.clearPoopShots();
    this.updateCowPill();
    this.summaryEl.hidden = true;
    this.summaryEl.innerHTML = '';
    this.aimMarker.visible = true;
    this.resetBall();
    this.resetKeeper();
    this.setFeedback('', '');
    this.updateDots();
    this.refreshMeters();
    this.game.audio.sfx('whistle');
  }

  update(dt) {
    this.phaseT += dt;
    if (this.phase === 'aim') {
      this.aimNorm = Math.sin(this.phaseT * 2.45);
      const x = this.goalX + this.aimNorm * (this.goalW / 2 - 0.55);
      this.aimMarker.position.x = x;
      this.aimMarker.position.y = 0.98 + Math.sin(this.phaseT * 5.2) * 0.025;
      this.aimMarker.rotation.z = this.phaseT * 0.7;
      this.power = 0.1;
      this.aimPointer.style.left = `${50 + this.aimNorm * 44}%`;
      this.powerPointer.style.left = '2%';
      this.cowTimer += dt;
      const cm = this.cowModeAt(this.cowTimer);
      if (cm !== this.cowMode) {
        this.cowMode = cm;
        if (this.cow) this.cow.mode = cm;
        if (cm === 'warn') this.game.audio.sfx('moo');
        this.updateCowPill();
      }
      this.updateKeeperIdle(dt);
    } else if (this.phase === 'power') {
      this.power = 0.1 + 0.9 * (0.5 - 0.5 * Math.cos(this.phaseT * 4.7));
      this.powerPointer.style.left = `${this.power * 100}%`;
      this.powerMeter.classList.toggle('sweet', this.power >= 0.38 && this.power <= 0.9);
      this.updateKeeperApproach(dt);
    } else if (this.phase === 'flight') {
      this.updateKeeperDive(dt);
      this.updatePoopShots();
      const b = this.ball;
      this.ballVel.y -= this.gravity * dt;
      b.position.addScaledVector(this.ballVel, dt);
      b.rotation.x -= Math.abs(this.ballVel.z) * dt / 0.17;
      b.rotation.z += this.ballVel.x * dt / 0.17;
      const landed = b.position.y <= 0.18 && this.ballVel.y < 0;
      if (this.outcome === 'poop' && this.phaseT >= this.poopHitT) {
        this.resolveShot();
      } else if (this.outcome === 'goal' && b.position.z <= this.goalZ + 0.08) {
        b.position.z = this.goalZ + 0.08;
        this.resolveShot();
      } else if (this.outcome === 'save' && b.position.z <= this.keeperBaseZ + 0.3) {
        b.position.z = this.keeperBaseZ + 0.3;
        this.resolveShot();
      } else if ((this.outcome === 'weak' && (landed || this.phaseT > 1.5)) || this.phaseT > 2.2) {
        if (landed) b.position.y = 0.18;
        this.resolveShot();
      }
    } else if (this.phase === 'result') {
      this.updateKeeperDive(dt);
      if (this.outcome === 'poop') {
        // the ball, sprinkled mid-flight, plops down onto the dust
        const b = this.ball;
        this.ballVel.y -= this.gravity * dt;
        b.position.addScaledVector(this.ballVel, dt);
        b.rotation.x -= dt * 7;
        if (b.position.y <= 0.18) {
          b.position.y = 0.18;
          this.ballVel.set(0, 0, 0);
        }
      }
      if (this.phaseT >= 1.65) {
        if (this.goals >= this.needed || this.shots >= this.maxShots) {
          this.finish(this.goals >= this.needed);
        } else {
          this.resetForNextShot();
        }
      }
    } else if (this.phase === 'done') {
      this.updateKeeperIdle(dt);
    }
  }

  resetForNextShot() {
    this.phase = 'aim';
    this.phaseT = 0;
    this.aimNorm = 0;
    this.power = 0.1;
    this.outcome = null;
    this.keeperTarget = this.goalX;
    this.keeperSide = 0;
    this.cowTimer = 0;
    this.cowMode = 'calm';
    this.cowWillBlock = false;
    if (this.cow) this.cow.mode = 'calm';
    this.clearPoopShots();
    this.updateCowPill();
    this.resetBall();
    this.resetKeeper();
    this.aimMarker.visible = true;
    this.aimMarker.position.x = this.goalX;
    this.setFeedback('', '');
    this.refreshMeters();
  }

  updateKeeperIdle(dt) {
    const k = this.keeper;
    const t = this.phaseT;
    k.position.x = this.keeperBaseX + Math.sin(t * 1.7) * 0.12;
    k.position.y = Math.abs(Math.sin(t * 2.1)) * 0.025;
    k.rotation.set(0, Math.sin(t * 0.9) * 0.08, 0);
    k.userData.body.position.y = 0;
    k.userData.armL.rotation.set(0, 0, -0.98 + Math.sin(t * 2.4) * 0.1);
    k.userData.armR.rotation.set(0, 0, 0.98 - Math.sin(t * 2.4) * 0.1);
    k.userData.foreL.rotation.x = -0.55;
    k.userData.foreR.rotation.x = -0.55;
    for (const legKey of ['legL', 'legR']) {
      k.userData[legKey].rotation.x = 0;
    }
  }

  updateKeeperApproach(dt) {
    const k = this.keeper;
    const p = ease(this.phaseT / 0.3);
    k.position.x = this.keeperBaseX + (this.keeperTarget - this.keeperBaseX) * p;
    k.position.y = -0.045 * p;
    k.rotation.z = this.keeperSide * -0.2 * p;
    k.userData.body.position.y = -0.045;
    k.userData.armL.rotation.set(0, 0, -0.98 - 0.22 * p);
    k.userData.armR.rotation.set(0, 0, 0.98 + 0.22 * p);
    k.userData.foreL.rotation.x = -0.6;
    k.userData.foreR.rotation.x = -0.6;
  }

  updateKeeperDive(dt) {
    const k = this.keeper;
    const p = ease(this.phaseT / 0.28);
    k.position.x = this.keeperBaseX + (this.keeperTarget - this.keeperBaseX) * Math.min(1, 0.5 + p * 0.5 + 0.1 * p);
    // stay on the side the keeper chose
    k.position.x = this.keeperTarget + (this.keeperTarget - this.keeperBaseX === 0 ? 0 : this.keeperSide * 0.1 * p);
    k.position.y = -0.07 * p + Math.abs(Math.sin(Math.min(1, this.phaseT / 0.5) * Math.PI)) * 0.28;
    k.rotation.z = this.keeperSide * -0.95 * p;
    k.rotation.x = this.keeperSide ? 0.28 * p : 0;
    k.userData.body.position.y = -0.05;
    const arm = this.keeperSide === 0 ? 1.48 : 2.32;
    k.userData.armL.rotation.set(0, 0, -arm * p - 0.2 * (1 - p));
    k.userData.armR.rotation.set(0, 0, arm * p + 0.2 * (1 - p));
    k.userData.foreL.rotation.x = -0.15;
    k.userData.foreR.rotation.x = -0.15;
  }

  dispose() {
    const k = this.keeper;
    k.userData.busy = false;
    this.resetKeeper();
    k.rotation.set(0, 0, 0);
    this.resetBall();
    if (this.cow) {
      this.cow.mode = 'idle';
      this.cow.happy = 0;
    }
    this.clearPoopShots();
    if (this.poopGroup) {
      this.game.scene.remove(this.poopGroup);
      this.poopGeo?.dispose();
      this.poopMat?.dispose();
    }
    if (this._savedVisible) {
      this.game.characters.forEach((c, i) => {
        c.root.visible = this._savedVisible[i] ?? true;
      });
      this._savedVisible = null;
    }
    if (this.aimMarker) {
      this.game.scene.remove(this.aimMarker);
      this.aimMarker.traverse((o) => {
        if (o.isMesh) {
          o.geometry.dispose();
          o.material.dispose();
        }
      });
    }
    super.dispose();
  }
}

// ---------------------------------------------------------------------------
// ОКНО У ДОМА №7 — knock out six glass panes with stones smacked by a racket
// ---------------------------------------------------------------------------
export class WindowMini extends MiniBase {
  constructor(game) {
    super(game, 'window');
    this.game = game;
    this.progress = game.progress;
    this.target = game.world.windowTarget;
    this.panes = this.target.panes;
    this.maxPanes = 6;
    this.maxStones = 7;
    this.stonesLeft = this.maxStones;
    this.broken = 0;
    this.phase = 'aim';
    this.phaseT = 0;
    this.aimClock = 0;
    this.swingClock = -1;
    this.launchAt = 0.21;
    this.swingDur = 0.58;
    this.flightTime = 0.3;
    this.launched = false;
    this.finished = false;
    this.aimLocal = { x: 0, y: 1.86 };
    this.aimPane = -1;
    this.lockedLocal = { x: 0, y: 1.86 };
    this.ownedMats = [];
    this.ownedGeos = [];
    this.shards = [];
    this._q = new THREE.Quaternion();
    this._e = new THREE.Euler();
    this._v = new THREE.Vector3();
    this.flightStart = new THREE.Vector3();
    this.flightTarget = new THREE.Vector3();

    this._savedVisible = game.characters.map((c) => c.root.visible);
    game.characters.forEach((c) => {
      c.root.visible = false;
    });
    this.target.reset();
    this.target.root.updateMatrixWorld(true);

    this.el.innerHTML = [
      '<div class="fb-hud">',
      '  <div class="fb-top">',
      '    <div class="fb-brand"><span class="fb-icon">🎾</span><div><b>ОКНО У ДОМА №7</b><small>ракетка · камни · шесть стёкол</small></div></div>',
      '    <div class="fb-score"><span class="fb-goals" id="wn-broken">0</span><span class="fb-score-sep">/</span><span class="fb-shots">6</span><small>стёкол разбито</small><div class="fb-dots" id="wn-dots"></div></div>',
      '    <button class="fb-esc" type="button" data-wn-close aria-label="Выйти к окну">выход <kbd>Esc</kbd></button>',
      '  </div>',
      '  <div class="fb-feedback" id="wn-feedback" aria-live="polite"></div>',
      '  <div class="fb-hint">Прицел гуляет по окну. Жми <kbd>Пробел</kbd>, когда кружок позеленел: ракетка выбьет камень точно в стекло. В запасе — 7 камней.</div>',
      '  <div class="wn-bottom">',
      '    <div class="wn-ammo"><span class="wn-ammo-icon">🪨</span><span><b>Камни: <span id="wn-stones">7</span></b><small>осталось · цель — 6 стёкол</small></span></div>',
      '    <div class="wn-swing-hint">Зелёный кружок — можно бить. Оранжевый — прицел на переплёте.</div>',
      '    <button class="btn primary fb-action" id="wn-action" type="button">ЗАМАХНУТЬСЯ <kbd>Пробел</kbd></button>',
      '  </div>',
      '  <div class="fb-summary" id="wn-summary" hidden></div>',
      '</div>',
    ].join('\n');
    this.feedbackEl = this.el.querySelector('#wn-feedback');
    this.brokenEl = this.el.querySelector('#wn-broken');
    this.stonesEl = this.el.querySelector('#wn-stones');
    this.dotsEl = this.el.querySelector('#wn-dots');
    this.actionBtn = this.el.querySelector('#wn-action');
    this.summaryEl = this.el.querySelector('#wn-summary');
    this.dotsEl.innerHTML = Array.from({ length: this.maxPanes }, () => '<i></i>').join('');
    this.actionBtn.addEventListener('click', () => {
      if (this.phase === 'aim') this.fire();
    });
    this.el.querySelector('[data-wn-close]')?.addEventListener('click', () => this.close());
    this.summaryEl.addEventListener('click', (e) => {
      if (e.target.closest('[data-wn-again]')) this.restart();
      else if (e.target.closest('[data-wn-done]')) this.close();
    });

    this.buildProps();
    this.updateHud();
    this.updateDots();
    this.refreshButton();
    this.setFeedback('', '');
    this.game.audio.sfx('whistle');
  }

  buildProps() {
    const scene = this.game.scene;
    // --- aiming ring, living in the window's local space ---------------
    this.reticleMat = new THREE.MeshBasicMaterial({
      color: '#9bf08b',
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    const reticleRingGeo = new THREE.RingGeometry(0.108, 0.148, 32);
    const reticleDotGeo = new THREE.CircleGeometry(0.024, 18);
    const ring = new THREE.Mesh(reticleRingGeo, this.reticleMat);
    const dot = new THREE.Mesh(reticleDotGeo, this.reticleMat);
    ring.renderOrder = 28;
    dot.renderOrder = 29;
    ring.frustumCulled = false;
    dot.frustumCulled = false;
    this.reticle = new THREE.Group();
    this.reticle.add(ring, dot);
    this.reticle.visible = false;
    this.reticle.position.set(0, 1.86, 0.3);
    this.target.root.add(this.reticle);
    this.ownedMats.push(this.reticleMat);
    this.ownedGeos.push(reticleRingGeo, reticleDotGeo);

    // --- the tennis racket viewmodel --------------------------------
    const frameMat = new THREE.MeshStandardMaterial({ color: '#d65d3f', roughness: 0.54, metalness: 0.08 });
    const gripMat = new THREE.MeshStandardMaterial({ color: '#2b2926', roughness: 0.9 });
    const wrapMat = new THREE.MeshStandardMaterial({ color: '#5b4a3e', roughness: 0.86 });
    const stringMat = new THREE.MeshStandardMaterial({ color: '#f4ecd3', roughness: 0.58 });
    const stoneMat = new THREE.MeshStandardMaterial({ color: '#898a84', roughness: 0.93, flatShading: true });
    this.ownedMats.push(frameMat, gripMat, wrapMat, stringMat, stoneMat);

    const frameParts = [];
    frameParts.push(piece(G.torus(0.17, 0.024, 8, 40), 0, 0.385, 0, 0, 0, 0, 1.06, 1.42, 1.05));
    frameParts.push(piece(G.box(0.036, 0.17, 0.026), 0, 0.125, 0));
    frameParts.push(piece(G.box(0.024, 0.235, 0.024), 0.052, 0.14, 0, 0, 0, -0.44));
    frameParts.push(piece(G.box(0.024, 0.235, 0.024), -0.052, 0.14, 0, 0, 0, 0.44));
    const gripParts = [];
    gripParts.push(piece(G.cyl(0.031, 0.036, 0.3, 12), 0, -0.075, 0));
    gripParts.push(piece(G.cyl(0.042, 0.042, 0.03, 12), 0, -0.228, 0));
    const wrapParts = [];
    for (let k = 0; k < 5; k++) wrapParts.push(piece(G.cyl(0.0344, 0.0356, 0.013, 12), 0, -0.185 + k * 0.052, 0));
    // diagonal grip spiral (a few little slanted bands)
    for (let k = 0; k < 4; k++) wrapParts.push(piece(G.box(0.07, 0.008, 0.071), 0, -0.16 + k * 0.056, 0, 0, 0, 0.42));
    const stringParts = [];
    const srx = 0.152;
    const sry = 0.238;
    const scy = 0.385;
    for (let i = -3; i <= 3; i++) {
      const x = i * 0.044;
      const half = sry * Math.sqrt(Math.max(0.08, 1 - (x / srx) ** 2));
      stringParts.push(piece(G.box(0.0055, half * 2, 0.006), x, scy, 0.002));
    }
    for (let j = -4; j <= 4; j++) {
      const dy = j * 0.051;
      const half = srx * Math.sqrt(Math.max(0.08, 1 - (dy / sry) ** 2));
      stringParts.push(piece(G.box(half * 2, 0.0055, 0.006), 0, scy + dy, 0.002));
    }
    const rig = new THREE.Group();
    rig.name = 'tennis-racket';
    const addMerged = (parts, material) => {
      const geo = mergeParts(parts);
      this.ownedGeos.push(geo);
      const m = new THREE.Mesh(geo, material);
      m.frustumCulled = false;
      m.castShadow = false;
      m.receiveShadow = false;
      rig.add(m);
      return m;
    };
    addMerged(frameParts, frameMat);
    addMerged(gripParts, gripMat);
    addMerged(wrapParts, wrapMat);
    addMerged(stringParts, stringMat);
    // a pebble resting right on the string bed until the swing
    this.racketStone = new THREE.Mesh(G.ico(0.062, 1), stoneMat);
    this.racketStone.position.set(0, 0.385, 0.065);
    this.racketStone.scale.set(1.04, 0.9, 0.95);
    this.racketStone.rotation.set(0.5, 0.2, 0.4);
    this.racketStone.frustumCulled = false;
    rig.add(this.racketStone);
    this.racket = rig;
    rig.visible = true;
    scene.add(rig);

    // the stone in flight
    this.stone = new THREE.Mesh(G.ico(0.07, 1), stoneMat);
    this.stone.visible = false;
    this.stone.castShadow = true;
    this.stone.receiveShadow = true;
    this.stone.scale.set(1.08, 0.9, 0.96);
    scene.add(this.stone);

    // glass shards
    this.shardMat = new THREE.MeshStandardMaterial({
      color: '#bfe8f1',
      roughness: 0.12,
      metalness: 0.05,
      transparent: true,
      opacity: 0.76,
      side: THREE.DoubleSide,
      depthWrite: false,
      flatShading: true,
    });
    this.shardGeo = new THREE.TetrahedronGeometry(0.062, 0);
    this.ownedMats.push(this.shardMat);
    this.ownedGeos.push(this.shardGeo);
    this.shardGroup = new THREE.Group();
    this.shardGroup.name = 'window-shards';
    scene.add(this.shardGroup);
  }

  getCamera() {
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    if (aspect < 0.85) {
      return {
        pos: new THREE.Vector3(-2.15, 2.45, 9.1),
        target: new THREE.Vector3(-10.2, 1.86, 9.0),
        fov: 46,
      };
    }
    if (aspect < 1.35) {
      return {
        pos: new THREE.Vector3(-3.2, 2.35, 9.45),
        target: new THREE.Vector3(-10.22, 1.86, 9.0),
        fov: 43,
      };
    }
    return {
      pos: new THREE.Vector3(-4.35, 2.32, 9.56),
      target: new THREE.Vector3(-10.22, 1.86, 9.0),
      fov: 42,
    };
  }

  setFeedback(text, kind) {
    this.feedbackEl.className = `fb-feedback ${text ? 'show' : ''} ${kind || ''}`;
    this.feedbackEl.textContent = text;
  }

  updateHud() {
    this.brokenEl.textContent = String(this.broken);
    this.stonesEl.textContent = String(this.stonesLeft);
  }

  updateDots() {
    [...this.dotsEl.children].forEach((el, i) => el.classList.toggle('goal', i < this.broken));
  }

  refreshButton() {
    if (!this.actionBtn) return;
    if (this.phase === 'aim') {
      this.actionBtn.disabled = false;
      this.actionBtn.innerHTML = 'ЗАМАХНУТЬСЯ <kbd>Пробел</kbd>';
    } else if (this.phase === 'swing') {
      this.actionBtn.disabled = true;
      this.actionBtn.innerHTML = 'ЗАМАХ…';
    } else if (this.phase === 'flight') {
      this.actionBtn.disabled = true;
      this.actionBtn.innerHTML = 'КАМЕНЬ ЛЕТИТ…';
    } else if (this.phase === 'result') {
      this.actionBtn.disabled = true;
      this.actionBtn.innerHTML = 'СЕКУНДУ…';
    } else {
      this.actionBtn.disabled = true;
      this.actionBtn.innerHTML = 'ГОТОВО';
    }
  }

  onKeyDown(e) {
    const go = e.code === 'Space' || e.code === 'Enter' || e.code === 'NumpadEnter';
    if (this.phase === 'done') {
      if (go) {
        e.preventDefault();
        this.close();
      } else if (e.code === 'KeyR') {
        e.preventDefault();
        this.restart();
      }
      return;
    }
    if (go) {
      e.preventDefault();
      if (this.phase === 'aim') this.fire();
    }
  }

  updateAim() {
    const lx = Math.sin(this.aimClock * 1.7) * 0.8;
    const ly = 1.86 + Math.sin(this.aimClock * 2.33 + 0.9) * 0.62;
    this.aimLocal.x = lx;
    this.aimLocal.y = ly;
    const pane = this.target.paneAt(lx, ly);
    this.aimPane = pane ? pane.index : -1;
    this.reticleMat.color.set(pane ? '#9bf08b' : '#ffb36a');
  }

  fire() {
    if (this.phase !== 'aim' || this.finished) return;
    this.lockedLocal.x = this.aimLocal.x;
    this.lockedLocal.y = this.aimLocal.y;
    this.phase = 'swing';
    this.phaseT = 0;
    this.swingClock = 0;
    this.launched = false;
    this.stonesLeft = Math.max(0, this.stonesLeft - 1);
    this.updateHud();
    this.refreshButton();
  }

  launchStone(origin) {
    if (this.phase !== 'swing' || this.launched) return;
    this.launched = true;
    this.phase = 'flight';
    this.phaseT = 0;
    this.racketStone.visible = false;
    this.flightStart.copy(origin);
    this._v.set(this.lockedLocal.x, this.lockedLocal.y, 0.15);
    this.flightTarget.copy(this.target.root.localToWorld(this._v));
    this.stone.position.copy(origin);
    this.stone.visible = true;
    this.game.audio.sfx('racket');
    this.refreshButton();
  }

  resolveImpact() {
    this.stone.visible = false;
    const pane = this.target.anyPaneAt(this.lockedLocal.x, this.lockedLocal.y);
    if (pane && pane.intact) {
      pane.intact = false;
      pane.mesh.visible = false;
      this.broken++;
      this.spawnShards();
      this.game.audio.sfx('glass');
      this.setFeedback('СТЕКЛО ВДРЕБЕЗГИ!', 'goal');
    } else if (pane) {
      this.game.audio.sfx('thunk');
      this.setFeedback('ТУДА УЖЕ ПРИЛЕТЕЛО!', 'weak');
    } else {
      this.game.audio.sfx('thunk');
      this.setFeedback('МИМО — ПЕРЕПЛЁТ!', 'weak');
    }
    this.phase = 'result';
    this.phaseT = 0;
    this.updateHud();
    this.updateDots();
    this.refreshButton();
  }

  spawnShards() {
    this._v.set(this.lockedLocal.x, this.lockedLocal.y, 0.16);
    this.target.root.localToWorld(this._v);
    const hit = this._v.clone();
    for (let i = 0; i < 9; i++) {
      const mesh = new THREE.Mesh(this.shardGeo, this.shardMat);
      mesh.position.copy(hit).add(new THREE.Vector3((Math.random() - 0.5) * 0.34, (Math.random() - 0.5) * 0.22, (Math.random() - 0.5) * 0.3));
      mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      const sc = 0.5 + Math.random() * 0.95;
      mesh.scale.set(sc * (0.65 + Math.random() * 0.75), sc * (0.45 + Math.random() * 0.6), sc * 0.35);
      this.shardGroup.add(mesh);
      this.shards.push({
        mesh,
        vx: 0.55 + Math.random() * 2.3,
        vy: 0.25 + Math.random() * 2.0,
        vz: (Math.random() - 0.5) * 2.2,
        rx: (Math.random() - 0.5) * 16,
        rz: (Math.random() - 0.5) * 14,
        life: 0.7 + Math.random() * 0.6,
      });
    }
  }

  updateShards(dt) {
    for (let i = this.shards.length - 1; i >= 0; i--) {
      const s = this.shards[i];
      s.life -= dt;
      s.vy -= 7.5 * dt;
      s.mesh.position.x += s.vx * dt;
      s.mesh.position.y += s.vy * dt;
      s.mesh.position.z += s.vz * dt;
      s.mesh.rotation.x += s.rx * dt;
      s.mesh.rotation.z += s.rz * dt;
      if (s.life <= 0 || s.mesh.position.y < -0.15) {
        this.shardGroup.remove(s.mesh);
        this.shards.splice(i, 1);
      }
    }
  }

  clearShards() {
    for (const s of this.shards) this.shardGroup.remove(s.mesh);
    this.shards = [];
  }

  nextAim() {
    this.phase = 'aim';
    this.phaseT = 0;
    this.swingClock = -1;
    this.launched = false;
    this.racketStone.visible = this.stonesLeft > 0;
    this.setFeedback('', '');
    this.refreshButton();
  }

  restart() {
    this.target.reset();
    this.clearShards();
    this.broken = 0;
    this.stonesLeft = this.maxStones;
    this.phase = 'aim';
    this.phaseT = 0;
    this.aimClock = 0;
    this.swingClock = -1;
    this.launched = false;
    this.finished = false;
    this.aimPane = -1;
    this.el.classList.remove('done');
    this.summaryEl.hidden = true;
    this.summaryEl.innerHTML = '';
    this.racket.visible = true;
    this.racketStone.visible = true;
    this.stone.visible = false;
    this.reticle.visible = true;
    this.setFeedback('', '');
    this.updateHud();
    this.updateDots();
    this.refreshButton();
    this.game.audio.sfx('whistle');
  }

  finish(win) {
    this.phase = 'done';
    this.finished = true;
    this.stone.visible = false;
    this.racket.visible = false;
    this.racketStone.visible = false;
    this.reticle.visible = false;
    this.el.classList.add('done');
    this.setFeedback('', '');
    const wg = this.progress.windowGame;
    const firstWin = win && !wg.done;
    if (win) {
      wg.done = true;
      wg.wins = (Number(wg.wins) || 0) + 1;
      this.game.addVibe(firstWin ? 160 : 35);
      this.game.audio.sfx('win');
      if (firstWin) {
        this.game.ui.toast({ icon: '🪟', title: 'Окно — вдребезги!', text: '+160 вайба · ракетка и камень нашли общий язык' });
      }
    } else {
      this.game.audio.sfx('lose');
    }
    this.updateHud();
    this.refreshButton();
    this.summaryEl.hidden = false;
    this.summaryEl.innerHTML = [
      '<div class="fb-summary-card">',
      `  <div class="fb-summary-icon">${win ? '🪟' : '🥲'}</div>`,
      '  <div class="mini-kicker">окно у дома №7 · теннисная ракетка</div>',
      `  <h3>${win ? 'ВСЁ СТЕКЛО — ВДРЕБЕЗГИ!' : 'ПОЧТИ ПОЛУЧИЛОСЬ'}</h3>`,
      `  <p class="fb-summary-score"><b>${this.broken}</b> из ${this.maxPanes} стёкол ${win ? '— все шесть звякнули!' : '— не все успели звякнуть.'}</p>`,
      `  <p class="fb-summary-note">${win ? (firstWin ? 'Ракетка, камень и меткий глаз сработали как надо. Соседи делают вид, что ничего не слышали.' : 'Ещё один комплект стёкол отправлен в историю. Ракетка явно вошла во вкус.') : 'Камни закончились, а стёкла ещё остались. Попробуй ещё раз: жми, когда кружок прицела позеленел.'}</p>`,
      '  <div class="fb-summary-actions">',
      '    <button class="btn ghost" type="button" data-wn-again>Сыграть ещё раз <kbd>R</kbd></button>',
      '    <button class="btn primary" type="button" data-wn-done>На Луговую <kbd>Пробел</kbd></button>',
      '  </div>',
      '</div>',
    ].join('\n');
    this.game.progressChanged();
  }

  update(dt) {
    this.updateShards(dt);
    if (this.phase === 'aim') {
      this.phaseT += dt;
      this.aimClock += dt;
      this.updateAim();
      return;
    }
    if (this.phase === 'done') return;
    if (this.swingClock >= 0) {
      this.swingClock += dt;
      if (this.swingClock > this.swingDur + 0.08) this.swingClock = -1;
    }
    this.phaseT += dt;
    if (this.phase === 'flight') {
      const p = clamp(this.phaseT / this.flightTime, 0, 1);
      this.stone.position.lerpVectors(this.flightStart, this.flightTarget, p);
      this.stone.position.y += Math.sin(Math.PI * p) * 0.24;
      this.stone.rotation.x += dt * 12;
      this.stone.rotation.z += dt * 8;
      if (p >= 1) this.resolveImpact();
    } else if (this.phase === 'result' && this.phaseT >= 0.82) {
      if (this.broken >= this.maxPanes) this.finish(true);
      else if (this.stonesLeft <= 0) this.finish(false);
      else this.nextAim();
    }
  }

  afterCamera() {
    if (!this.racket) return;
    const cam = this.game.camera;
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    const portrait = aspect < 0.85;
    let scale = 0.82;
    let baseX = 0.34;
    let baseY = -0.5;
    let baseZ = -1.15;
    if (portrait) {
      scale = 0.62;
      baseX = 0.04;
      baseY = -0.44;
      baseZ = -1.38;
    } else if (aspect < 1.35) {
      scale = 0.72;
      baseX = 0.2;
      baseY = -0.46;
      baseZ = -1.2;
    }
    let rx = 0.08;
    let ry = -0.3;
    let rz = -0.42;
    let px = baseX;
    let py = baseY;
    let pz = baseZ;
    if (this.swingClock >= 0) {
      const u = clamp(this.swingClock / this.swingDur, 0, 1);
      let a;
      if (u < 0.22) a = -ease(u / 0.22);
      else if (u < 0.5) a = -1 + 2 * ease((u - 0.22) / 0.28);
      else a = 1 - ease((u - 0.5) / 0.5);
      rz = -0.42 + a * 0.95;
      px = baseX - a * (portrait ? 0.08 : 0.2);
      py = baseY + a * 0.11;
      rx = 0.08 - a * 0.15;
      ry = -0.3 - a * 0.14;
    }
    this._v.set(px, py, pz).applyQuaternion(cam.quaternion).add(cam.position);
    this.racket.position.copy(this._v);
    this._e.set(rx, ry, rz, 'XYZ');
    this._q.setFromEuler(this._e);
    this.racket.quaternion.copy(cam.quaternion).multiply(this._q);
    this.racket.scale.setScalar(scale);
    this.racket.updateMatrixWorld(true);
    if (this.phase === 'swing' && !this.launched && this.swingClock >= this.launchAt) {
      this._v.set(0, 0.385, 0.065);
      this.racketStone.localToWorld(this._v);
      this.launchStone(this._v);
    }
    if (this.reticle) {
      this.reticle.visible = this.phase === 'aim';
      if (this.reticle.visible) this.reticle.position.set(this.aimLocal.x, this.aimLocal.y, 0.3);
    }
  }

  dispose() {
    this.clearShards();
    if (this.shardGroup) this.game.scene.remove(this.shardGroup);
    if (this.racket) this.game.scene.remove(this.racket);
    if (this.stone) this.game.scene.remove(this.stone);
    if (this.reticle && this.reticle.parent) this.reticle.parent.remove(this.reticle);
    for (const g of this.ownedGeos) g.dispose?.();
    for (const m of this.ownedMats) m.dispose?.();
    this.ownedGeos.length = 0;
    this.ownedMats.length = 0;
    if (this.target) this.target.setDone(Boolean(this.progress.windowGame?.done));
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
// Пасхалка у дома №10 — Саша загорает. Подсмотреть? Или устроить душ шлангом?
// ---------------------------------------------------------------------------
export class SashaMini extends MiniBase {
  constructor(game, { mode = 'peek' } = {}) {
    super(game, 'sasha');
    this.game = game;
    this.mode = mode;
    this.progress = game.progress;
    this.sasha = game.world.sasha;
    this.phase = mode === 'peek' ? 'peeking' : 'spray';
    this.phaseT = 0;
    this.caught = false;
    this.finished = false;
    this.wet = 0;
    this.spraying = false;
    this.ownedMats = [];
    this.ownedGeos = [];
    this._v = new THREE.Vector3();
    this._q = new THREE.Quaternion();
    this._e = new THREE.Euler();
    this._savedVisible = game.characters.map((c) => c.root.visible);
    game.characters.forEach((c) => {
      c.root.visible = false;
    });
    this.el.classList.add(mode === 'peek' ? 'peek-mode' : 'hose-mode');
    if (mode === 'peek') this.buildPeek();
    else {
      this.sasha.mode = 'idle';
      this.sasha.react = 0;
      this.buildHose();
    }
  }

  // ------------------------------------------------------------------ peek
  buildPeek() {
    this.el.innerHTML = [
      '<div class="peek-vignette" aria-hidden="true"></div>',
      '<div class="peek-hud">',
      '  <div class="peek-kicker">пасхалка · двор дома №10</div>',
      '  <div class="peek-caption" id="peek-caption">Тише… Саша загорает и читает журнал.</div>',
      '  <div class="peek-meter"><i id="peek-meter-fill"></i></div>',
      '</div>',
      '<button class="peek-leave" type="button" data-sasha-close>Отойти <kbd>Esc</kbd></button>',
      '<div class="peek-caught" id="peek-caught" hidden>',
      '  <div class="peek-bubble"><span>Саша опустила журнал</span><b>— Так-так… Кто там подглядывает?!</b><em>Кажется, пора улыбнуться и помахать: «Привет, Саша!»</em></div>',
      '</div>',
    ].join('\n');
    this.captionEl = this.el.querySelector('#peek-caption');
    this.meterEl = this.el.querySelector('#peek-meter-fill');
    this.caughtEl = this.el.querySelector('#peek-caught');
    this.el.querySelector('[data-sasha-close]')?.addEventListener('click', () => this.close());
    this._cap = '';
  }

  // ------------------------------------------------------------------ hose
  buildHose() {
    this.el.innerHTML = [
      '<div class="hose-hud">',
      '  <div class="hose-top">',
      '    <div><div class="hose-kicker">пасхалка · двор дома №10</div><h2>Освежающий душ</h2><p>Саша нежится на солнце. Пока она не видит — самое время для водных процедур.</p></div>',
      '    <button class="hose-close" type="button" data-sasha-close>Уйти <kbd>Esc</kbd></button>',
      '  </div>',
      '  <div class="hose-bubble" id="hose-bubble" aria-live="polite"></div>',
      '  <div class="hose-bottom">',
      '    <div class="hose-meter">',
      '      <div class="hose-meter-head"><span id="hose-status">Саша сухая</span><span id="hose-wet-label">0%</span></div>',
      '      <div class="hose-meter-track"><i id="hose-wet-fill"></i></div>',
      '      <div class="hose-meter-tip">Держи Пробел или кнопку — поливай. Отпустишь — струя иссякнет.</div>',
      '    </div>',
      '    <button class="btn primary hose-action" id="hose-action" type="button">ДЕРЖИ — ПОЛИВАЙ 💦</button>',
      '  </div>',
      '  <div class="fb-summary" id="hose-summary" hidden></div>',
      '</div>',
    ].join('\n');
    this.bubbleEl = this.el.querySelector('#hose-bubble');
    this.statusEl = this.el.querySelector('#hose-status');
    this.wetLabel = this.el.querySelector('#hose-wet-label');
    this.wetFill = this.el.querySelector('#hose-wet-fill');
    this.actionBtn = this.el.querySelector('#hose-action');
    this.summaryEl = this.el.querySelector('#hose-summary');
    this.el.querySelector('[data-sasha-close]')?.addEventListener('click', () => this.close());
    const down = (e) => {
      e.preventDefault();
      try {
        this.actionBtn.setPointerCapture(e.pointerId);
      } catch (err) {
        /* synthetic pointers have no capture */
      }
      if (this.phase === 'spray') this.startSpray();
    };
    const up = (e) => {
      try {
        this.actionBtn.releasePointerCapture(e.pointerId);
      } catch (err) {
        /* ignore */
      }
      this.stopSpray();
    };
    this.actionBtn.addEventListener('pointerdown', down);
    this.actionBtn.addEventListener('pointerup', up);
    this.actionBtn.addEventListener('pointercancel', up);
    this._onBlur = () => this.stopSpray();
    window.addEventListener('blur', this._onBlur);
    this.summaryEl.addEventListener('click', (e) => {
      if (e.target.closest('[data-sasha-again]')) this.restartHose();
      else if (e.target.closest('[data-sasha-done]')) this.close();
    });
    this.buildHoseProps();
    this.updateHoseHud();
  }

  buildHoseProps() {
    const scene = this.game.scene;
    const gunMat = new THREE.MeshStandardMaterial({ color: '#24665a', roughness: 0.52, metalness: 0.1 });
    const orangeMat = new THREE.MeshStandardMaterial({ color: '#e8893b', roughness: 0.48, metalness: 0.05 });
    const brassMat = new THREE.MeshStandardMaterial({ color: '#d7b45c', roughness: 0.32, metalness: 0.55 });
    const hoseMat = new THREE.MeshStandardMaterial({ color: '#3f8b55', roughness: 0.64 });
    this.ownedMats.push(gunMat, orangeMat, brassMat, hoseMat);
    const rig = new THREE.Group();
    rig.name = 'garden-hose-nozzle';
    const add = (geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.rotation.set(rx, ry, rz);
      m.frustumCulled = false;
      rig.add(m);
      return m;
    };
    add(G.box(0.075, 0.115, 0.21), gunMat, 0, 0, 0);
    add(G.cyl(0.028, 0.041, 0.24, 10), orangeMat, 0, 0.03, -0.21, Math.PI / 2);
    add(G.cyl(0.05, 0.05, 0.038, 12), brassMat, 0, 0.03, -0.335, Math.PI / 2);
    add(G.box(0.06, 0.19, 0.08), gunMat, 0, -0.09, 0.065, -0.2);
    add(G.box(0.03, 0.09, 0.032), orangeMat, 0, -0.04, -0.02, 0.24);
    add(G.box(0.075, 0.03, 0.13), gunMat, 0, 0.078, 0.02);
    add(G.cyl(0.038, 0.05, 0.12, 10), brassMat, 0, -0.05, 0.125, Math.PI / 2);
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.055, 0.16),
      new THREE.Vector3(-0.1, -0.24, 0.22),
      new THREE.Vector3(-0.28, -0.44, 0.28),
      new THREE.Vector3(-0.55, -0.52, 0.35),
      new THREE.Vector3(-0.82, -0.42, 0.44),
    ]);
    const tubeGeo = new THREE.TubeGeometry(curve, 28, 0.038, 8, false);
    this.ownedGeos.push(tubeGeo);
    const hose = new THREE.Mesh(tubeGeo, hoseMat);
    hose.frustumCulled = false;
    rig.add(hose);
    this.nozzleTip = new THREE.Object3D();
    this.nozzleTip.position.set(0, 0.03, -0.365);
    rig.add(this.nozzleTip);
    this.nozzleRig = rig;
    scene.add(rig);

    // water stream particles
    const count = 96;
    this.waterSeeds = new Float32Array(count);
    this.waterJit = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      this.waterSeeds[i] = Math.random();
      this.waterJit[i * 3] = (Math.random() - 0.5) * 0.5;
      this.waterJit[i * 3 + 1] = (Math.random() - 0.5) * 0.46;
      this.waterJit[i * 3 + 2] = (Math.random() - 0.5) * 0.6;
    }
    const waterGeo = new THREE.BufferGeometry();
    waterGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    this.waterGeo = waterGeo;
    this.waterMat = new THREE.PointsMaterial({
      color: '#d3f5ff',
      map: (this.waterTex = softDotTexture()),
      size: 0.085,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      alphaTest: 0.02,
      sizeAttenuation: true,
    });
    this.ownedGeos.push(waterGeo);
    this.ownedMats.push(this.waterMat);
    this.water = new THREE.Points(waterGeo, this.waterMat);
    this.water.frustumCulled = false;
    this.water.visible = false;
    scene.add(this.water);
  }

  startSpray() {
    if (this.mode !== 'hose' || this.phase !== 'spray' || this.spraying) return;
    this.spraying = true;
    this.actionBtn.classList.add('spraying');
    if (this.water) this.water.visible = true;
    this.game.audio.sfx('splash');
  }

  stopSpray() {
    if (!this.spraying) return;
    this.spraying = false;
    if (this.actionBtn) this.actionBtn.classList.remove('spraying');
    if (this.water) this.water.visible = false;
  }

  updateHoseHud() {
    if (!this.wetLabel) return;
    const pct = Math.round(this.wet * 100);
    this.wetLabel.textContent = `${pct}%`;
    this.wetFill.style.width = `${pct}%`;
    this.statusEl.textContent = this.wet >= 1 ? 'Саша мокрая!' : this.wet > 0.45 ? 'Саша уже заметила прохладу…' : 'Саша сухая';
  }

  triggerSoak() {
    if (this.phase !== 'spray') return;
    this.wet = 1;
    this.phase = 'soaked';
    this.phaseT = 0;
    this.stopSpray();
    this.updateHoseHud();
    this.sasha.mode = 'soaked';
    this.sasha.react = 1.6;
    this.game.audio.sfx('splash');
    this.bubbleEl.innerHTML = '<span>— Ай! Холодно!</span><b>Ну, ребята… я же только легла!</b>';
    this.bubbleEl.classList.add('show');
    this.actionBtn.disabled = true;
    this.actionBtn.textContent = 'ОТЛИЧНО! 💦';
  }

  finishHose() {
    this.phase = 'done';
    this.finished = true;
    this.el.classList.add('done');
    this.bubbleEl.classList.remove('show');
    const first = !this.progress.sashaSoaked;
    this.progress.sashaSoaked = true;
    this.progress.sashaWashes = (Number(this.progress.sashaWashes) || 0) + 1;
    this.game.addVibe(first ? 140 : 30);
    this.game.audio.sfx('win');
    if (first) {
      this.game.ui.toast({ icon: '💦', title: 'Пасхалка: «Освежающий душ»!', text: '+140 вайба · Саша теперь знает, кто здесь водолей.' });
    }
    this.summaryEl.hidden = false;
    this.summaryEl.innerHTML = [
      '<div class="fb-summary-card">',
      '  <div class="fb-summary-icon">💦</div>',
      '  <div class="mini-kicker">пасхалка · двор дома №10</div>',
      '  <h3>ОСВЕЖАЮЩИЙ ДУШ!</h3>',
      `  <p class="fb-summary-score">Саша облита <b>${this.progress.sashaWashes}</b> ${this.progress.sashaWashes === 1 ? 'раз' : 'раза'} — струя из шланга нашла цель.</p>`,
      '  <p class="fb-summary-note">«Ай! Холодно! Ну, ребята…» — Саша вскочила с лежака и смеётся. Кажется, теперь она знает, кто здесь главный водолей. Но от чая с мятой она всё равно не откажется.</p>',
      '  <div class="fb-summary-actions">',
      '    <button class="btn ghost" type="button" data-sasha-again>Повторить душ <kbd>R</kbd></button>',
      '    <button class="btn primary" type="button" data-sasha-done>На Луговую <kbd>Пробел</kbd></button>',
      '  </div>',
      '</div>',
    ].join('\n');
    this.game.progressChanged();
  }

  restartHose() {
    this.phase = 'spray';
    this.phaseT = 0;
    this.wet = 0;
    this.spraying = false;
    this.finished = false;
    this.el.classList.remove('done');
    this.summaryEl.hidden = true;
    this.summaryEl.innerHTML = '';
    this.bubbleEl.classList.remove('show');
    this.bubbleEl.innerHTML = '';
    this.actionBtn.disabled = false;
    this.actionBtn.classList.remove('spraying');
    this.actionBtn.innerHTML = 'ДЕРЖИ — ПОЛИВАЙ 💦';
    if (this.water) this.water.visible = false;
    this.sasha.mode = 'idle';
    this.sasha.react = 0;
    this.updateHoseHud();
    this.game.audio.sfx('tick');
  }

  // --------------------------------------------------------------- controls
  onKeyDown(e) {
    const go = e.code === 'Space' || e.code === 'Enter' || e.code === 'NumpadEnter';
    if (this.mode === 'peek') {
      if (go) {
        e.preventDefault();
        this.close();
      }
      return;
    }
    if (go) {
      e.preventDefault();
      if (this.phase === 'done') this.close();
      else if (this.phase === 'spray') this.startSpray();
    } else if (e.code === 'KeyR' && this.phase === 'done') {
      e.preventDefault();
      this.restartHose();
    }
  }

  onKeyUp(e) {
    if (this.mode !== 'hose') return;
    if (e.code === 'Space' || e.code === 'Enter' || e.code === 'NumpadEnter') this.stopSpray();
  }

  // --------------------------------------------------------------- camera
  getCamera() {
    const t = this.phaseT;
    if (this.mode === 'peek') {
      const caughtShake = this.phase === 'caught' ? Math.sin(t * 22) * 0.022 : 0;
      return {
        pos: new THREE.Vector3(10.26 + Math.sin(t * 0.8) * 0.025 + caughtShake, 1.82 + Math.sin(t * 1.1) * 0.016, -19.1 + Math.sin(t * 0.55) * 0.035),
        target: new THREE.Vector3(11.88, 0.76, -20.95),
        fov: 46,
      };
    }
    if (window.innerWidth / Math.max(1, window.innerHeight) < 0.85) {
      // portrait: step back and centre Sasha so the whole lounger fits
      return {
        pos: new THREE.Vector3(9.95 + Math.sin(t * 0.7) * 0.018, 1.86 + Math.sin(t * 0.9) * 0.012, -18.9),
        target: new THREE.Vector3(11.9, 0.78, -20.9),
        fov: 53,
      };
    }
    return {
      pos: new THREE.Vector3(10.1 + Math.sin(t * 0.7) * 0.018, 1.72 + Math.sin(t * 0.9) * 0.012, -18.82),
      target: new THREE.Vector3(11.88, 0.82, -20.72),
      fov: 46,
    };
  }

  afterCamera() {
    if (this.mode !== 'hose' || !this.nozzleRig) return;
    const cam = this.game.camera;
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    let nx = -0.36;
    let ny = -0.24;
    let nz = -0.95;
    let ns = 0.9;
    if (aspect < 0.85) {
      nx = -0.13;
      ny = -0.2;
      nz = -1.12;
      ns = 0.62;
    } else if (aspect < 1.35) {
      nx = -0.26;
      ny = -0.22;
      nz = -1.0;
      ns = 0.78;
    }
    this._v.set(nx, ny, nz).applyQuaternion(cam.quaternion).add(cam.position);
    this.nozzleRig.position.copy(this._v);
    this._e.set(0.05, -0.21, -0.08, 'XYZ');
    this._q.setFromEuler(this._e);
    this.nozzleRig.quaternion.copy(cam.quaternion).multiply(this._q);
    this.nozzleRig.scale.setScalar(ns);
    this.nozzleRig.updateMatrixWorld(true);
    this.water.visible = this.spraying && this.phase === 'spray';
    if (this.water.visible) {
      this.nozzleTip.getWorldPosition(this._v);
      const sx = this._v.x;
      const sy = this._v.y;
      const sz = this._v.z;
      const pos = this.waterGeo.attributes.position;
      for (let i = 0; i < this.waterSeeds.length; i++) {
        const u = (this.phaseT * 1.85 + this.waterSeeds[i]) % 1;
        const inv = 1 - u;
        const tx = 11.87 + this.waterJit[i * 3];
        const ty = 0.83 + this.waterJit[i * 3 + 1] * 0.65;
        const tz = -20.62 + this.waterJit[i * 3 + 2];
        const cx = sx + (tx - sx) * 0.5 - 0.08;
        const cy = Math.max(sy, ty) + 0.62;
        const cz = sz + (tz - sz) * 0.5;
        const x = inv * inv * sx + 2 * inv * u * cx + u * u * tx;
        const y = inv * inv * sy + 2 * inv * u * cy + u * u * ty;
        const z = inv * inv * sz + 2 * inv * u * cz + u * u * tz;
        pos.setXYZ(i, x, y, z);
      }
      pos.needsUpdate = true;
    }
  }

  update(dt) {
    this.phaseT += dt;
    if (this.mode === 'peek') {
      if (this.phase === 'peeking') {
        const cap =
          this.phaseT < 2.6
            ? 'Тише… Саша загорает и читает журнал.'
            : this.phaseT < 3.9
              ? 'Кажется, она опустила журнал…'
              : 'Ой… Кажется, она смотрит прямо на тебя!';
        if (cap !== this._cap) {
          this._cap = cap;
          this.captionEl.textContent = cap;
        }
        this.meterEl.style.width = `${Math.min(100, (this.phaseT / 4.6) * 100)}%`;
        if (this.phaseT >= 4.6) {
          this.caught = true;
          this.phase = 'caught';
          this.phaseT = 0;
          this.el.classList.add('caught');
          this.caughtEl.hidden = false;
          this.captionEl.textContent = '';
          this.meterEl.style.width = '100%';
          this.sasha.react = 1.4;
          this.game.audio.sfx('pop');
        }
      } else if (this.phase === 'caught' && this.phaseT >= 2.25) {
        this.close();
      }
      return;
    }
    if (this.phase === 'spray') {
      if (this.spraying) {
        this.wet = Math.min(1, this.wet + dt * 0.55);
        this.updateHoseHud();
        if (this.wet >= 1) this.triggerSoak();
      }
    } else if (this.phase === 'soaked') {
      if (this.phaseT >= 1.7) this.finishHose();
    }
  }

  dispose() {
    if (this.mode === 'peek') {
      if (this.caught) {
        const first = !this.progress.sashaPeeked;
        this.progress.sashaPeeked = true;
        if (first) {
          this.game.addVibe(25);
          this.game.ui.toast({ icon: '👀', title: 'Саша заметила!', text: '+25 вайба · она смеётся и грозит пальцем: «Привет, Саша!»' });
        }
      }
    } else {
      this.spraying = false;
      window.removeEventListener('blur', this._onBlur);
      if (this.water) this.game.scene.remove(this.water);
      if (this.nozzleRig) this.game.scene.remove(this.nozzleRig);
      for (const g of this.ownedGeos) g.dispose?.();
      for (const m of this.ownedMats) m.dispose?.();
      this.waterTex?.dispose?.();
    }
    if (this.sasha) {
      this.sasha.mode = 'idle';
      this.sasha.react = 0;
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

// ---------------------------------------------------------------------------
// Гопники у ДК — a timing brawl where every defeated gopnik loses his slippers
// ---------------------------------------------------------------------------
export class GopnikFightMini extends MiniBase {
  constructor(game) {
    super(game, 'gopnik');
    this.game = game;
    this.progress = game.progress;
    this.crew = game.world.gopnik;
    this.members = this.crew.members;
    this.maxHearts = 3;
    this.maxPunches = 2;
    this.attackWindow = 1.15;
    this.openingWindow = 1.25;
    this.punchTime = 0.78;
    this.hurtTime = 0.95;
    this.defeatBeatTime = 1.9;
    this.active = 0;
    this.hearts = this.maxHearts;
    this.punchesLeft = this.maxPunches;
    this.phase = 'attack';
    this.phaseT = 0;
    this.dodgeDir = -1;
    this.playerDodgeDir = 0;
    this.won = false;
    this.finished = false;
    this.flights = [];
    this.ownedMats = [];
    this.ownedGeos = [];
    this._v = new THREE.Vector3();
    this._q = new THREE.Quaternion();
    this._e = new THREE.Euler();
    this._pipsKey = '';
    this._calloutKey = '';
    this._savedVisible = game.characters.map((c) => c.root.visible);
    game.characters.forEach((c) => {
      c.root.visible = false;
    });
    this.crew.resetCrew();
    this.crew.mode = 'fight';

    this.el.innerHTML = [
      '<div class="gp-hud">',
      '  <div class="gp-top">',
      '    <div class="gp-brand"><span class="gp-icon">🥊</span><div><div class="gp-kicker">Дом культуры · разборка</div><b>ГОПНИКИ У ДК</b></div></div>',
      '    <div class="gp-fighter"><small>сейчас против</small><b id="gp-name">Витёк</b><div class="gp-pips" id="gp-pips"></div></div>',
      '    <div class="gp-hearts" id="gp-hearts"><span>♥</span><span>♥</span><span>♥</span><small>запал</small></div>',
      '    <button class="gp-close" type="button" data-gp-close>уйти <kbd>Esc</kbd></button>',
      '  </div>',
      '  <div class="gp-callout attack" id="gp-callout"><span id="gp-warning">УКЛОНЯЙСЯ ВЛЕВО</span><b id="gp-prompt">Жми A</b><div class="gp-timer"><i id="gp-timer-fill"></i></div></div>',
      '  <div class="gp-feedback" id="gp-feedback" aria-live="polite"></div>',
      '  <div class="gp-bottom">',
      '    <button class="gp-btn gp-dodge" id="gp-left" type="button" data-gp-dodge="-1">← ВЛЕВО <kbd>A</kbd></button>',
      '    <button class="gp-btn gp-dodge" id="gp-right" type="button" data-gp-dodge="1">ВПРАВО → <kbd>D</kbd></button>',
      '    <button class="gp-btn primary gp-punch" id="gp-punch" type="button">ДАТЬ СДАЧИ <kbd>Пробел</kbd></button>',
      '  </div>',
      '  <div class="fb-summary gp-summary" id="gp-summary" hidden></div>',
      '</div>',
    ].join('\n');
    this.nameEl = this.el.querySelector('#gp-name');
    this.pipsEl = this.el.querySelector('#gp-pips');
    this.heartEls = [...this.el.querySelectorAll('#gp-hearts span')];
    this.calloutEl = this.el.querySelector('#gp-callout');
    this.warningEl = this.el.querySelector('#gp-warning');
    this.promptEl = this.el.querySelector('#gp-prompt');
    this.timerFill = this.el.querySelector('#gp-timer-fill');
    this.feedbackEl = this.el.querySelector('#gp-feedback');
    this.summaryEl = this.el.querySelector('#gp-summary');
    this.leftBtn = this.el.querySelector('#gp-left');
    this.rightBtn = this.el.querySelector('#gp-right');
    this.punchBtn = this.el.querySelector('#gp-punch');
    this.leftBtn.addEventListener('click', () => this.tryDodge(-1));
    this.rightBtn.addEventListener('click', () => this.tryDodge(1));
    this.punchBtn.addEventListener('click', () => this.tryPunch());
    this.el.querySelector('[data-gp-close]')?.addEventListener('click', () => this.close());
    this.summaryEl.addEventListener('click', (e) => {
      if (e.target.closest('[data-gp-again]')) this.restart();
      else if (e.target.closest('[data-gp-done]')) this.close();
    });
    this.buildFists();
    this.startAttack();
    this.game.audio.sfx('whistle');
  }

  buildFists() {
    const scene = this.game.scene;
    const skin = new THREE.MeshStandardMaterial({ color: '#d5a17f', roughness: 0.75 });
    const sleeve = new THREE.MeshStandardMaterial({ color: '#2d5a72', roughness: 0.82 });
    const cuff = new THREE.MeshStandardMaterial({ color: '#efe4cc', roughness: 0.8 });
    this.ownedMats.push(skin, sleeve, cuff);
    const make = (mirror) => {
      const grp = new THREE.Group();
      grp.name = 'player-fist';
      const fist = new THREE.Mesh(G.sphere(0.155, 16, 12), skin);
      fist.scale.set(0.95, 0.9, 1.08);
      grp.add(fist);
      for (let i = 0; i < 4; i++) {
        const k = new THREE.Mesh(G.sphere(0.042, 8, 6), skin);
        k.position.set(-0.09 + i * 0.06, 0.085 - Math.abs(i - 1.5) * 0.008, 0.09);
        grp.add(k);
      }
      const thumb = new THREE.Mesh(G.sphere(0.061, 10, 8), skin);
      thumb.position.set(mirror ? -0.13 : 0.13, -0.015, 0.045);
      thumb.scale.set(0.8, 1.15, 0.9);
      grp.add(thumb);
      const sl = new THREE.Mesh(G.cyl(0.14, 0.17, 0.36, 12), sleeve);
      sl.rotation.x = Math.PI / 2;
      sl.position.set(0, -0.02, 0.27);
      grp.add(sl);
      const c = new THREE.Mesh(G.cyl(0.168, 0.168, 0.055, 14), cuff);
      c.rotation.x = Math.PI / 2;
      c.position.set(0, -0.02, 0.11);
      grp.add(c);
      grp.traverse((o) => {
        if (o.isMesh) {
          o.frustumCulled = false;
          o.castShadow = false;
          o.receiveShadow = false;
        }
      });
      scene.add(grp);
      return grp;
    };
    this.fistL = make(true);
    this.fistR = make(false);
  }

  poseFist(grp, x, y, z, rx, ry, rz, scale, cam) {
    this._v.set(x, y, z).applyQuaternion(cam.quaternion).add(cam.position);
    grp.position.copy(this._v);
    this._e.set(rx, ry, rz, 'XYZ');
    this._q.setFromEuler(this._e);
    grp.quaternion.copy(cam.quaternion).multiply(this._q);
    grp.scale.setScalar(scale);
  }

  afterCamera() {
    if (!this.fistL || !this.fistR || this.phase === 'done') return;
    const cam = this.game.camera;
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    const b = aspect < 0.85 ? { x: 0.115, y: -0.2, z: -0.9, s: 0.29 } : aspect < 1.35 ? { x: 0.24, y: -0.25, z: -0.88, s: 0.62 } : { x: 0.37, y: -0.34, z: -0.86, s: 0.78 };
    const pulse = this.phase === 'punch' ? Math.sin(Math.min(1, this.phaseT / 0.3) * Math.PI) : 0;
    const ready = this.phase === 'opening' ? 0.04 : 0;
    const bob = this.phase === 'attack' ? Math.sin(this.phaseT * 6) * 0.012 : 0;
    const hurt = this.phase === 'hurt' && this.phaseT < 0.32 ? 1 - this.phaseT / 0.32 : 0;
    const rPulse = pulse;
    this.poseFist(
      this.fistR,
      b.x - rPulse * 0.06 + hurt * 0.04,
      b.y + rPulse * 0.1 + ready + bob - hurt * 0.1,
      b.z - rPulse * 0.22,
      0.06 - rPulse * 0.28,
      -0.22 + rPulse * 0.04,
      -0.08,
      b.s * (1 - rPulse * 0.12),
      cam,
    );
    this.poseFist(
      this.fistL,
      -b.x + pulse * 0.04 - hurt * 0.04,
      b.y + ready * 0.7 - bob - hurt * 0.1 + pulse * 0.03,
      b.z - pulse * 0.08,
      0.06 - pulse * 0.08,
      0.22 - pulse * 0.05,
      0.08,
      b.s,
      cam,
    );
  }

  getCamera() {
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    const base = aspect < 0.85 ? { y: 1.96, z: -76.2, fov: 50 } : aspect < 1.35 ? { y: 2.02, z: -77.95, fov: 46 } : { y: 2.07, z: -79.35, fov: 44 };
    let lean = 0;
    if (this.phase === 'opening') lean = this.playerDodgeDir * Math.sin(Math.min(1, this.phaseT / 0.48) * Math.PI) * 0.2;
    let shake = 0;
    if (this.phase === 'hurt' && this.phaseT < 0.4) shake = 1 - this.phaseT / 0.4;
    if (this.phase === 'punch') shake = 0.35 * Math.sin(Math.min(1, this.phaseT / 0.25) * Math.PI);
    return {
      pos: new THREE.Vector3(
        lean + Math.sin(this.phaseT * 80) * 0.026 * shake,
        base.y + Math.sin(this.phaseT * 67) * 0.02 * shake,
        base.z,
      ),
      target: new THREE.Vector3(lean * 0.3 + Math.sin(this.phaseT * 73) * 0.015 * shake, 1.15, -84.03),
      fov: base.fov,
    };
  }

  setFeedback(text, kind = '') {
    this.feedbackEl.textContent = text;
    this.feedbackEl.className = `gp-feedback ${text ? 'show' : ''} ${kind}`;
  }

  startAttack() {
    this.phase = 'attack';
    this.phaseT = 0;
    this.dodgeDir = Math.random() < 0.5 ? -1 : 1;
    this.playerDodgeDir = 0;
    this.setFeedback('');
    this._calloutKey = '';
    this.updateUi();
  }

  onMissDodge() {
    this.getHit('Проморгал удар!');
  }

  getHit(reason) {
    if (this.phase !== 'attack') return;
    this.hearts = Math.max(0, this.hearts - 1);
    this.phase = 'hurt';
    this.phaseT = 0;
    this.setFeedback(`${reason} −1 запал.`, 'hurt');
    this.game.audio.sfx('thunk');
    this.updateUi();
  }

  tryDodge(dir) {
    if (this.phase !== 'attack') return;
    if (dir === this.dodgeDir) {
      this.phase = 'opening';
      this.phaseT = 0;
      this.playerDodgeDir = dir;
      this.game.audio.sfx('whoosh');
      this.setFeedback('Уклонился! Теперь он открыт.', 'good');
      this.updateUi();
    } else {
      this.getHit('Не в ту сторону — он попал!');
    }
  }

  tryPunch() {
    if (this.phase !== 'opening') return;
    this.punchesLeft = Math.max(0, this.punchesLeft - 1);
    this.game.audio.sfx('punch');
    this.playerDodgeDir = 0;
    if (this.punchesLeft <= 0) {
      this.defeatActive();
    } else {
      this.phase = 'punch';
      this.phaseT = 0;
      this.setFeedback('ХУК! Есть! Минус наглость.', 'good');
      this.updateUi();
    }
  }

  defeatActive() {
    const m = this.members[this.active];
    m.defeated = true;
    this.phase = 'defeatBeat';
    this.phaseT = 0;
    this.setFeedback('');
    this.game.audio.sfx('slap');
    this.launchSlippers(m);
    this.updateUi();
  }

  launchSlippers(m) {
    const root = this.crew.root;
    root.updateMatrixWorld(true);
    const v = new THREE.Vector3();
    [[m.slipperL, 0], [m.slipperR, 1]].forEach(([slipper, i]) => {
      slipper.getWorldPosition(v);
      root.worldToLocal(v);
      const loose = m.loose[i];
      loose.visible = true;
      loose.position.copy(v);
      loose.rotation.set(0, 0, 0);
      slipper.visible = false;
      const side = i === 0 ? -1 : 1;
      this.flights.push({
        mesh: loose,
        vx: side * (0.35 + Math.random() * 0.65) + (Math.random() - 0.5) * 0.4,
        vy: 2.9 + Math.random() * 0.8,
        vz: 1.5 + Math.random() * 0.9,
        rx: (Math.random() - 0.5) * 12,
        rz: (Math.random() - 0.5) * 12,
        landed: false,
        restRotY: loose.userData.homeRotY,
        restY: loose.userData.homePosition.y,
      });
    });
  }

  updateFlights(dt) {
    for (const f of this.flights) {
      if (f.landed) continue;
      f.vy -= 9.5 * dt;
      f.mesh.position.x += f.vx * dt;
      f.mesh.position.y += f.vy * dt;
      f.mesh.position.z += f.vz * dt;
      f.mesh.rotation.x += f.rx * dt;
      f.mesh.rotation.z += f.rz * dt;
      const floor = f.restY;
      if (f.mesh.position.y <= floor && f.vy < 0) {
        f.mesh.position.y = floor;
        f.mesh.rotation.x = 0;
        f.mesh.rotation.z = 0;
        f.mesh.rotation.y = f.restRotY;
        f.landed = true;
      }
    }
  }

  animateMembers(dt, time) {
    const kk = 1 - Math.exp(-12 * dt);
    this.members.forEach((m, j) => {
      let tx;
      let tz;
      let tryaw;
      if (m.defeated) {
        tx = m.defeatedPos.x;
        tz = m.defeatedPos.z;
        tryaw = m.defeatedRotY;
      } else if (j === this.active) {
        tx = this.crew.stage.x;
        tz = this.crew.stage.z;
        tryaw = 0;
      } else {
        tx = m.home.x;
        tz = m.home.z;
        tryaw = m.homeRotY;
      }
      const kr = 1 - Math.exp(-7 * dt);
      m.root.position.x += (tx - m.root.position.x) * kr;
      m.root.position.z += (tz - m.root.position.z) * kr;
      m.root.rotation.y += (tryaw - m.root.rotation.y) * kr;
      let rx = 0;
      let aLx = -0.06 + Math.sin(time * 1.1 + j) * 0.03;
      let aLz = -0.1;
      let aRx = 0.06 - Math.sin(time * 1.1 + j) * 0.03;
      let aRz = 0.1;
      let hx = Math.sin(time * 0.8 + j) * 0.02;
      if (m.defeated) {
        rx = 0.14;
        aLx = -2.0;
        aLz = -0.38;
        aRx = -1.82;
        aRz = 0.42;
        hx = 0.08;
      } else if (j === this.active) {
        if (this.phase === 'attack') {
          const p = clamp(this.phaseT / this.attackWindow, 0, 1);
          aRx = -1.75 - Math.sin(p * Math.PI) * 0.25;
          aRz = 0.5;
          aLx = -0.28;
          aLz = -0.36;
          rx = 0.03 * Math.sin(p * Math.PI);
          hx = -0.04;
        } else if (this.phase === 'opening') {
          const p = Math.min(1, (this.phaseT / this.openingWindow) * 4);
          aRx = -0.35;
          aRz = -0.68;
          aLx = -0.18;
          aLz = -0.25;
          rx = 0.13 * p;
          hx = 0.04;
        } else if (this.phase === 'punch') {
          const p = Math.sin(Math.min(1, this.phaseT / 0.32) * Math.PI);
          rx = -0.16 * p;
          aRx = -0.85;
          aRz = 0.18;
          aLx = -0.7;
          aLz = -0.25;
          hx = -0.16 * p;
        } else if (this.phase === 'hurt') {
          const p = Math.sin(clamp(this.phaseT / this.hurtTime, 0, 1) * Math.PI);
          aRx = -1.35 - 0.2 * p;
          aRz = -0.2;
          aLx = -0.3;
          aLz = -0.2;
          rx = 0.07 * p;
          hx = 0;
        } else if (this.phase === 'defeatBeat') {
          rx = 0.14;
          aLx = -2.0;
          aLz = -0.38;
          aRx = -1.82;
          aRz = 0.42;
          hx = 0.08;
        }
      }
      m.armL.rotation.x += (aLx - m.armL.rotation.x) * kk;
      m.armL.rotation.z += (aLz - m.armL.rotation.z) * kk;
      m.armR.rotation.x += (aRx - m.armR.rotation.x) * kk;
      m.armR.rotation.z += (aRz - m.armR.rotation.z) * kk;
      m.rig.rotation.x += (rx - m.rig.rotation.x) * kk;
      m.rig.rotation.z += ((m.defeated ? (j === 0 ? -0.07 : j === 1 ? 0.07 : -0.03) : 0) - m.rig.rotation.z) * kk;
      m.head.rotation.x += (hx - m.head.rotation.x) * kk;
      m.rig.position.y = m.defeated ? 0 : 0.006 + Math.sin(time * 1.5 + j) * 0.006;
    });
  }

  updateUi() {
    if (!this.nameEl) return;
    const m = this.members[this.active];
    this.nameEl.textContent = m ? m.name : '';
    this.heartEls.forEach((el, i) => el.classList.toggle('off', i >= this.hearts));
    const pk = `${this.active}|${this.punchesLeft}`;
    if (this._pipsKey !== pk) {
      this._pipsKey = pk;
      this.pipsEl.innerHTML = Array.from({ length: this.maxPunches }, (_, i) => `<i class="${i < this.punchesLeft ? '' : 'spent'}"></i>`).join('');
    }
    const phase = this.phase;
    let cls = 'gp-callout attack';
    let warning = '';
    let prompt = '';
    let pct = 0;
    if (phase === 'attack') {
      warning = this.dodgeDir < 0 ? '← УКЛОНЯЙСЯ ВЛЕВО' : 'УКЛОНЯЙСЯ ВПРАВО →';
      prompt = `Жми <kbd>${this.dodgeDir < 0 ? 'A' : 'D'}</kbd> или кнопку`;
      pct = Math.max(0, 1 - this.phaseT / this.attackWindow) * 100;
    } else if (phase === 'opening') {
      cls = 'gp-callout open';
      warning = 'ОН ОТКРЫЛСЯ!';
      prompt = 'Жми <kbd>Пробел</kbd> — дать сдачи';
      pct = Math.max(0, 1 - this.phaseT / this.openingWindow) * 100;
    } else if (phase === 'punch') {
      cls = 'gp-callout hit';
      warning = 'ХУК!';
      prompt = 'Есть! Готовься к следующему замаху…';
    } else if (phase === 'hurt') {
      cls = 'gp-callout hurt';
      warning = 'ОЙ!';
      prompt = 'Он тебя зацепил. Соберись!';
    } else if (phase === 'defeatBeat') {
      cls = 'gp-callout win';
      warning = 'ТАПКИ СЛЕТЕЛИ!';
      prompt = `${m ? m.name : 'Гопник'} остался в носках${this.active < this.members.length - 1 ? '. Следующий!' : '!'}`;
    }
    const ck = `${cls}|${warning}|${prompt}`;
    if (ck !== this._calloutKey) {
      this._calloutKey = ck;
      this.calloutEl.className = cls;
      this.warningEl.textContent = warning;
      this.promptEl.innerHTML = prompt;
    }
    this.timerFill.style.width = `${pct}%`;
    if (this.leftBtn) {
      this.leftBtn.disabled = phase !== 'attack';
      this.rightBtn.disabled = phase !== 'attack';
      this.punchBtn.disabled = phase !== 'opening';
      this.leftBtn.classList.toggle('active', phase === 'attack' && this.dodgeDir === -1);
      this.rightBtn.classList.toggle('active', phase === 'attack' && this.dodgeDir === 1);
      this.punchBtn.classList.toggle('active', phase === 'opening');
    }
  }

  update(dt) {
    if (this.phase === 'done') return;
    this.phaseT += dt;
    this.updateFlights(dt);
    if (this.phase === 'attack') {
      if (this.phaseT >= this.attackWindow) this.onMissDodge();
    } else if (this.phase === 'opening') {
      if (this.phaseT >= this.openingWindow) {
        this.setFeedback('Он уже очухался — жди следующий замах.', 'hurt');
        this.startAttack();
      }
    } else if (this.phase === 'punch') {
      if (this.phaseT >= this.punchTime) this.startAttack();
    } else if (this.phase === 'hurt') {
      if (this.phaseT >= this.hurtTime) {
        if (this.hearts <= 0) this.finish(false);
        else this.startAttack();
      }
    } else if (this.phase === 'defeatBeat') {
      if (this.phaseT >= this.defeatBeatTime) {
        if (this.active < this.members.length - 1) {
          this.active++;
          this.punchesLeft = this.maxPunches;
          this.startAttack();
        } else {
          this.finish(true);
        }
      }
    }
    if (this.phase !== 'done') this.animateMembers(dt, this.game.time);
    this.updateUi();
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
    if (e.code === 'KeyA' || e.code === 'ArrowLeft') {
      e.preventDefault();
      this.tryDodge(-1);
    } else if (e.code === 'KeyD' || e.code === 'ArrowRight') {
      e.preventDefault();
      this.tryDodge(1);
    } else if (e.code === 'Space' || e.code === 'Enter' || e.code === 'NumpadEnter') {
      e.preventDefault();
      this.tryPunch();
    }
  }

  finish(win) {
    this.phase = 'done';
    this.finished = true;
    this.won = win;
    this.el.classList.add('done');
    this.setFeedback('');
    this.fistL.visible = false;
    this.fistR.visible = false;
    const cleared = this.members.filter((m) => m.defeated).length;
    if (win) {
      this.crew.setDefeated(true);
      const first = !this.progress.gopnik.done;
      this.progress.gopnik.done = true;
      this.progress.gopnik.wins = (Number(this.progress.gopnik.wins) || 0) + 1;
      this.game.addVibe(first ? 220 : 50);
      this.game.audio.sfx('win');
      if (first) {
        this.game.ui.toast({ icon: '🥊', title: 'Гопники у ДК повержены!', text: '+220 вайба · все тапки слетели, авторитет — твой.' });
      }
    } else {
      this.crew.resetCrew();
      this.game.audio.sfx('lose');
    }
    this.updateUi();
    this.summaryEl.hidden = false;
    this.summaryEl.innerHTML = [
      '<div class="fb-summary-card">',
      `  <div class="fb-summary-icon">${win ? '🥊' : '😵'}</div>`,
      '  <div class="mini-kicker">гопники у дома культуры · честная драка</div>',
      `  <h3>${win ? 'ТАПКИ СЛЕТЕЛИ!' : 'ПОЧТИ НАВАЛЯЛ'}</h3>`,
      `  <p class="fb-summary-score">${win ? '<b>3</b> из 3 гопников — все остались в носках.' : `<b>${cleared}</b> из 3 гопников — а тапки пока на месте.`}</p>`,
      `  <p class="fb-summary-note">${win ? 'Витёк, Лёха и Толян признали, что ты крут. Тапки разлетелись по асфальту, а компания теперь машет тебе рукой. Говорят, у ДК появился новый авторитет.' : 'Компания оказалась крепче. Но повадки ты уже понял: уклоняйся в нужную сторону, а когда гопник откроется — бей. Попробуй ещё раз.'}</p>`,
      '  <div class="fb-summary-actions">',
      '    <button class="btn ghost" type="button" data-gp-again>Сыграть ещё раз <kbd>R</kbd></button>',
      '    <button class="btn primary" type="button" data-gp-done>На Луговую <kbd>Пробел</kbd></button>',
      '  </div>',
      '</div>',
    ].join('\n');
    this.game.progressChanged();
  }

  restart() {
    this.crew.resetCrew();
    this.crew.mode = 'fight';
    this.active = 0;
    this.hearts = this.maxHearts;
    this.punchesLeft = this.maxPunches;
    this.won = false;
    this.finished = false;
    this.flights = [];
    this.phaseT = 0;
    this._pipsKey = '';
    this._calloutKey = '';
    this.el.classList.remove('done');
    this.summaryEl.hidden = true;
    this.summaryEl.innerHTML = '';
    this.fistL.visible = true;
    this.fistR.visible = true;
    this.startAttack();
    this.game.audio.sfx('whistle');
  }

  dispose() {
    if (this.won || this.progress.gopnik?.done) this.crew.setDefeated(true);
    else this.crew.resetCrew();
    if (this.fistL) this.game.scene.remove(this.fistL);
    if (this.fistR) this.game.scene.remove(this.fistR);
    for (const g of this.ownedGeos) g.dispose?.();
    for (const m of this.ownedMats) m.dispose?.();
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
// Дядя Вася — hand in empty bottles, collect Dunkin chewing gum
// ---------------------------------------------------------------------------
export class VasyaMini extends MiniBase {
  constructor(game) {
    super(game, 'vasya');
    this.game = game;
    this.progress = game.progress;
    this.b = this.progress.bottles;
    this.vasya = game.world.vasya;
    this.toDeliver = Math.max(0, this.b.collected.length - (this.b.handedNow || 0));
    this.left = this.toDeliver;
    this.handed = 0;
    this.phase = 'hand';
    this.phaseT = 0;
    this.cooldown = 0;
    this.finished = false;
    this.flyers = [];
    this._v = new THREE.Vector3();
    this._v2 = new THREE.Vector3();
    this._savedVisible = game.characters.map((c) => c.root.visible);
    game.characters.forEach((c) => {
      c.root.visible = false;
    });
    this.vasya.mode = 'trade';
    this.vasya.handT = 0;
    this.vasya.cart.updateMatrixWorld(true);
    this.flyTarget = this.vasya.cart.localToWorld(new THREE.Vector3(-0.2, 1.02, 0.1));

    this.el.innerHTML = [
      '<div class="vx-hud">',
      '  <div class="vx-top">',
      '    <div class="vx-brand"><span class="vx-icon">♻️</span><div><div class="vx-kicker">приём стеклотары · дом №14</div><b>ДЯДЯ ВАСЯ</b></div></div>',
      '    <div class="vx-gum-badge"><span>🍬</span><small>жвачки<br><b>DUNKIN</b></small></div>',
      '    <button class="fb-esc" type="button" data-vx-close>уйти <kbd>Esc</kbd></button>',
      '  </div>',
      '  <div class="vx-speech" aria-live="polite"><span>Дядя Вася</span><b id="vx-speech-text">О! Бутылочки принёс? Давай сюда — посчитаем.</b></div>',
      '  <div class="vx-count"><span>Бутылок в ящике: <b id="vx-inbox">0</b> / <b id="vx-total">0</b></span><i>→</i><span>Жвачки Dunkin: <b id="vx-gum">0</b></span></div>',
      '  <div class="vx-feedback" id="vx-feedback" aria-live="polite"></div>',
      '  <div class="vx-bottom">',
      '    <div class="vx-crate-hint"><span class="vx-mini-bottle">🍾</span><span>Каждая бутылка — одна жвачка <b>Dunkin</b>.<br> Жми кнопку или <kbd>Пробел</kbd>, чтобы поставить бутылку в ящик.</span></div>',
      '    <button class="btn primary vx-action" id="vx-action" type="button">ПОСТАВИТЬ БУТЫЛКУ <kbd>Пробел</kbd></button>',
      '  </div>',
      '  <div class="fb-summary vx-summary" id="vx-summary" hidden></div>',
      '</div>',
    ].join('\n');
    this.speechEl = this.el.querySelector('#vx-speech-text');
    this.inboxEl = this.el.querySelector('#vx-inbox');
    this.totalEl = this.el.querySelector('#vx-total');
    this.gumEl = this.el.querySelector('#vx-gum');
    this.feedbackEl = this.el.querySelector('#vx-feedback');
    this.actionBtn = this.el.querySelector('#vx-action');
    this.summaryEl = this.el.querySelector('#vx-summary');
    this.actionBtn.addEventListener('click', () => this.handOver());
    this.el.querySelector('[data-vx-close]')?.addEventListener('click', () => this.close());
    this.summaryEl.addEventListener('click', (e) => {
      if (e.target.closest('[data-vx-done]')) this.close();
    });
    this.updateHud();
    this.game.audio.sfx('tick');
  }

  setSpeech(text) {
    this.speechEl.textContent = text;
    this.speechEl.parentElement?.classList.remove('speak');
    // restart the tiny pop animation without forcing a layout on every call
    void this.speechEl.offsetWidth;
    this.speechEl.parentElement?.classList.add('speak');
  }

  setFeedback(text) {
    this.feedbackEl.textContent = text;
    this.feedbackEl.classList.toggle('show', Boolean(text));
  }

  updateHud() {
    this.inboxEl.textContent = String(this.handed);
    this.totalEl.textContent = String(this.toDeliver);
    this.gumEl.textContent = String(this.handed);
  }

  handOver() {
    if (this.phase !== 'hand' || this.left <= 0 || this.cooldown > 0) return;
    this.left--;
    this.handed++;
    this.cooldown = 0.16;
    this.vasya.handT = 0.55;
    this.game.audio.sfx('clink');
    this.spawnFlyer();
    this.updateHud();
    this.setFeedback(this.left === 0 ? 'Буль-буль — последняя!' : `Бутылка №${this.handed} — в ящик!`);
    if (this.left === 0) {
      this.phase = 'closing';
      this.phaseT = 0;
      this.actionBtn.disabled = true;
      this.actionBtn.innerHTML = 'СЧИТАЕМ…';
      this.setSpeech('Последняя! Сейчас расплачусь…');
    } else {
      this.setSpeech(this.handed === 1 ? 'Хорошая тара! Давай ещё.' : this.left === 1 ? 'И ещё одну — и всё.' : 'Так, ещё давай…');
    }
  }

  spawnFlyer() {
    const bottle = makeEmptyBottle('#4f8b55', '#f1d79a', '#b94b39');
    bottle.scale.setScalar(0.78);
    this.game.scene.add(bottle);
    const cam = this.game.camera;
    const start = new THREE.Vector3(-0.3, -0.34, -0.9).applyQuaternion(cam.quaternion).add(cam.position);
    const control = start.clone().lerp(this.flyTarget, 0.5).add(new THREE.Vector3(0, 0.55, 0));
    this.flyers.push({ mesh: bottle, start, control, end: this.flyTarget.clone(), t: 0, dur: 0.46, spin: (Math.random() - 0.5) * 7 });
  }

  updateFlyers(dt) {
    for (let i = this.flyers.length - 1; i >= 0; i--) {
      const f = this.flyers[i];
      f.t += dt;
      const u = clamp(f.t / f.dur, 0, 1);
      const inv = 1 - u;
      f.mesh.position.set(
        inv * inv * f.start.x + 2 * inv * u * f.control.x + u * u * f.end.x,
        inv * inv * f.start.y + 2 * inv * u * f.control.y + u * u * f.end.y,
        inv * inv * f.start.z + 2 * inv * u * f.control.z + u * u * f.end.z,
      );
      f.mesh.rotation.x += dt * 9;
      f.mesh.rotation.z += dt * f.spin;
      f.mesh.rotation.y += dt * 4;
      if (u >= 1) {
        this.game.scene.remove(f.mesh);
        f.mesh.traverse((o) => {
          if (o.isMesh) o.material?.dispose?.();
        });
        this.flyers.splice(i, 1);
      }
    }
  }

  finish() {
    this.phase = 'done';
    this.finished = true;
    this.el.classList.add('done');
    this.setFeedback('');
    this.actionBtn.disabled = true;
    const before = this.b.delivered;
    const handed = this.handed;
    this.b.handedNow = Math.min(this.b.collected.length, (this.b.handedNow || 0) + handed);
    this.b.delivered = Math.min(6, before + handed);
    this.b.gum += handed;
    const completedNow = before < 6 && this.b.delivered >= 6;
    const roundComplete = this.b.handedNow >= 6;
    const gain = handed * 15 + (roundComplete ? (completedNow ? 90 : 45) : 0);
    this.game.addVibe(gain);
    this.game.audio.sfx('win');
    const gumWord = handed === 1 ? 'жвачка' : handed < 5 ? 'жвачки' : 'жвачек';
    const bWord = handed === 1 ? 'бутылку' : handed < 5 ? 'бутылки' : 'бутылок';
    this.game.ui.toast({
      icon: '🍬',
      title: `${handed} ${gumWord} Dunkin получено!`,
      text: `+${gain} вайба · дядя Вася принял ${handed} ${bWord}${completedNow ? ' · задание выполнено!' : roundComplete ? ' · новая партия принята!' : `. Осталось найти ещё ${Math.max(0, 6 - this.b.handedNow)}.`}`,
    });
    const packs = Array.from({ length: handed }, (_, i) => `<span class="gum-pack" style="--tilt:${i % 2 ? 4 : -5}deg"><i>🍬</i><b>DUNKIN</b><small>жвачка</small></span>`).join('');
    this.summaryEl.hidden = false;
    this.summaryEl.innerHTML = [
      '<div class="fb-summary-card vx-summary-card">',
      '  <div class="fb-summary-icon">🍬</div>',
      '  <div class="mini-kicker">дядя Вася · приём стеклотары</div>',
      `  <h3>${completedNow ? 'ВСЯ ТАРА СДАНА!' : roundComplete ? 'НОВАЯ ПАРТИЯ ПРИНЯТА!' : 'ТАРА СДАНА!'}</h3>`,
      `  <p class="fb-summary-score"><b>${handed}</b> ${bWord} → <b>${handed}</b> ${gumWord} <strong>Dunkin</strong></p>`,
      `  <p class="fb-summary-note">${completedNow ? 'Дядя Вася: «Вот это по-нашему! Все бутылки в ящике, жвачки — твои. Теперь вся Луговая знает, кто здесь лучший сборщик тары!»' : roundComplete ? 'Дядя Вася: «Вот это по-нашему! Новая партия тары — снова шесть жвачек. Приходи ещё — тара не переводится!»' : `Дядя Вася: «Спасибо! Осталось найти ещё ${Math.max(0, 6 - this.b.handedNow)} ${Math.max(0, 6 - this.b.handedNow) === 1 ? 'бутылку' : 'бутылок'} — и новая партия будет сдана».`}</p>`,
      `  <div class="gum-row">${packs}</div>`,
      '  <div class="fb-summary-actions">',
      '    <button class="btn primary" type="button" data-vx-done>Забрать жвачки <kbd>Пробел</kbd></button>',
      '  </div>',
      '</div>',
    ].join('\n');
    this.game.progressChanged();
  }

  onKeyDown(e) {
    if (e.code !== 'Space' && e.code !== 'Enter' && e.code !== 'NumpadEnter') return;
    e.preventDefault();
    if (this.phase === 'done') this.close();
    else if (this.phase === 'hand') this.handOver();
  }

  getCamera() {
    const t = this.phaseT;
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    if (aspect < 0.85) {
      return {
        pos: new THREE.Vector3(1.65 + Math.sin(t * 0.6) * 0.02, 2.05 + Math.sin(t * 0.8) * 0.012, -68.1),
        target: new THREE.Vector3(8.3, 1.15, -68.9),
        fov: 50,
      };
    }
    if (aspect < 1.35) {
      return {
        pos: new THREE.Vector3(3.4 + Math.sin(t * 0.6) * 0.02, 2.02 + Math.sin(t * 0.8) * 0.012, -67.42),
        target: new THREE.Vector3(8.55, 1.2, -68.76),
        fov: 45,
      };
    }
    return {
      pos: new THREE.Vector3(4.7 + Math.sin(t * 0.6) * 0.02, 2.0 + Math.sin(t * 0.8) * 0.012, -66.77),
      target: new THREE.Vector3(8.72, 1.2, -68.7),
      fov: 43,
    };
  }

  update(dt) {
    this.phaseT += dt;
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.updateFlyers(dt);
    if (this.phase === 'closing' && this.phaseT >= 1.05) this.finish();
  }

  dispose() {
    for (const f of this.flyers) {
      this.game.scene.remove(f.mesh);
      f.mesh.traverse((o) => {
        if (o.isMesh) o.material?.dispose?.();
      });
    }
    this.flyers = [];
    if (this.vasya) {
      this.vasya.mode = 'idle';
      this.vasya.handT = 0;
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

// ---------------------------------------------------------------------------
// Stump bug hunt — a magnifying glass, a sunny stump and ten crispy bugs
// ---------------------------------------------------------------------------
function makeCrawler(kind) {
  const g = new THREE.Group();
  g.name = kind === 'beetle' ? 'beetle' : 'ant';
  const isBeetle = kind === 'beetle';
  const bodyMat = new THREE.MeshStandardMaterial({
    color: isBeetle ? '#27493b' : '#3b261b',
    roughness: isBeetle ? 0.28 : 0.42,
    metalness: isBeetle ? 0.62 : 0.16,
    emissive: '#000000',
    emissiveIntensity: 0,
  });
  const altMat = new THREE.MeshStandardMaterial({
    color: isBeetle ? '#7d5c33' : '#241710',
    roughness: isBeetle ? 0.36 : 0.5,
    metalness: isBeetle ? 0.5 : 0.12,
    emissive: '#000000',
    emissiveIntensity: 0,
  });
  const add = (geo, mat, x, y, z, opts = {}) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    if (opts.scale) m.scale.set(opts.scale[0], opts.scale[1], opts.scale[2]);
    if (opts.rx) m.rotation.x = opts.rx;
    if (opts.ry) m.rotation.y = opts.ry;
    if (opts.rz) m.rotation.z = opts.rz;
    m.castShadow = true;
    m.receiveShadow = false;
    g.add(m);
    return m;
  };
  if (!isBeetle) {
    add(G.sphere(0.052, 10, 7), altMat, 0, 0.048, -0.082, { scale: [1, 0.86, 1.38] });
    add(G.sphere(0.032, 9, 6), bodyMat, 0, 0.05, -0.024);
    add(G.sphere(0.04, 10, 8), bodyMat, 0, 0.056, 0.064);
    for (const s of [-1, 1]) {
      add(G.sphere(0.011, 7, 6), altMat, s * 0.029, 0.071, 0.083);
      add(G.box(.008, .008, .1), altMat, s * 0.02, 0.079, 0.142, { ry: s * 0.42 });
      for (const z of [-0.045, 0.0, 0.045]) {
        add(G.box(.09, .012, .014), altMat, s * 0.056, 0.031, z, { ry: s * 0.48 });
      }
    }
    g.userData = { kind, mats: [bodyMat, altMat], hitRadius: 0.15, burnTime: 0.78, speed: 0.19 };
  } else {
    add(G.sphere(0.076, 12, 8), bodyMat, 0, 0.058, -0.02, { scale: [1, 0.64, 1.32] });
    add(G.box(0.012, 0.018, 0.17), altMat, 0, 0.109, -0.02, { ry: 0 });
    add(G.sphere(0.052, 10, 8), altMat, 0, 0.058, 0.074, { scale: [1, 0.72, 0.9] });
    add(G.sphere(0.033, 9, 7), bodyMat, 0, 0.052, 0.124);
    for (const s of [-1, 1]) {
      add(G.sphere(0.012, 7, 6), altMat, s * 0.028, 0.071, 0.145);
      add(G.box(.009, .009, .11), altMat, s * 0.025, 0.074, 0.2, { ry: s * 0.5 });
      for (const z of [-0.05, 0.005, 0.055]) {
        add(G.box(.115, .013, .017), altMat, s * 0.069, 0.03, z, { ry: s * 0.5 });
      }
    }
    // bright elytra highlight
    add(G.sphere(0.043, 9, 6), new THREE.MeshStandardMaterial({ color: '#88a76b', roughness: 0.28, metalness: 0.5 }), -0.03, 0.094, -0.04, { scale: [0.55, 0.18, 1.2] });
    g.userData = { kind, mats: [bodyMat, altMat], hitRadius: 0.205, burnTime: 1.05, speed: 0.12 };
  }
  return g;
}

export class StumpMini extends MiniBase {
  constructor(game) {
    super(game, 'bugs');
    this.game = game;
    this.progress = game.progress;
    this.stump = game.world.bugStump;
    this.goal = 10;
    this.timeLimit = 45;
    this.timeLeft = 45;
    this.elapsed = 0;
    this.burned = 0;
    this.phase = 'hunt';
    this.won = false;
    this.finished = false;
    this.bugs = [];
    this.decor = [];
    this.smoke = [];
    this.pendingRespawns = [];
    this.pendingFinishAt = null;
    this.input = { key: false, drag: false, button: false };
    this.aimKeys = new Set();
    this.dragging = false;
    this.aim = new THREE.Vector2(0, 0);
    this._ray = new THREE.Raycaster();
    this._plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -this.stump.topY);
    this._hit = new THREE.Vector3();
    this._v = new THREE.Vector3();
    this._v2 = new THREE.Vector3();
    this._aimWorld = new THREE.Vector3();
    this._pipsKey = '';
    this._savedVisible = game.characters.map((c) => c.root.visible);
    game.characters.forEach((c) => {
      c.root.visible = false;
    });
    this.el.innerHTML = [
      '<div class="st-hud">',
      '  <div class="st-zone" id="st-zone" aria-label="Поле охоты — води лупой"></div>',
      '  <div class="st-top">',
      '    <div class="st-brand"><span class="st-icon">🔍</span><div><div class="st-kicker">старый пень · солнечная охота</div><b>ЖУКИ ПОД ЛУПОЙ</b></div></div>',
      '    <div class="st-stat"><small>осталось</small><b id="st-time">0:45</b></div>',
      '    <div class="st-stat st-stat-burn"><small>выжжено</small><b><span id="st-burned">0</span> / 10</b></div>',
      '    <button class="st-close" type="button" data-st-close>уйти <kbd>Esc</kbd></button>',
      '  </div>',
      '  <div class="st-timebar"><i id="st-timebar-fill"></i></div>',
      '  <div class="st-tip" id="st-tip">Наведи лупу на жука и держи кнопку — он задымится!</div>',
      '  <div class="st-feedback" id="st-feedback" aria-live="polite"></div>',
      '  <div class="st-bottom">',
      '    <div class="st-help"><span>🔍 Води лупой: мышь, палец или WASD</span><span>🔥 Держи Пробел / ЛКМ / кнопку — жечь</span></div>',
      '    <button class="btn primary st-heat" id="st-heat" type="button">ДЕРЖИ — ЖАРИТЬ <kbd>Пробел</kbd></button>',
      '  </div>',
      '  <div class="fb-summary st-summary" id="st-summary" hidden></div>',
      '</div>',
    ].join('\n');
    this.zoneEl = this.el.querySelector('#st-zone');
    this.timeEl = this.el.querySelector('#st-time');
    this.burnedEl = this.el.querySelector('#st-burned');
    this.timebarEl = this.el.querySelector('#st-timebar-fill');
    this.tipEl = this.el.querySelector('#st-tip');
    this.feedbackEl = this.el.querySelector('#st-feedback');
    this.heatBtn = this.el.querySelector('#st-heat');
    this.summaryEl = this.el.querySelector('#st-summary');
    this.el.querySelector('[data-st-close]')?.addEventListener('click', () => this.close());
    this.summaryEl.addEventListener('click', (e) => {
      if (e.target.closest('[data-st-again]')) this.restart();
      else if (e.target.closest('[data-st-done]')) this.close();
    });
    this.zoneEl.addEventListener('pointermove', (e) => this.onPointerMove(e));
    this.zoneEl.addEventListener('pointerdown', (e) => this.onZoneDown(e));
    this.zoneEl.addEventListener('pointerup', () => this.stopDrag());
    this.zoneEl.addEventListener('pointercancel', () => this.stopDrag());
    this.heatBtn.addEventListener('pointerdown', (e) => this.onHeatDown(e));
    this.heatBtn.addEventListener('pointerup', () => this.stopButton());
    this.heatBtn.addEventListener('pointercancel', () => this.stopButton());
    this.heatBtn.addEventListener('pointerleave', () => {
      if (!this._capturedButton) this.stopButton();
    });
    this.heatBtn.addEventListener('contextmenu', (e) => e.preventDefault());
    this.zoneEl.addEventListener('contextmenu', (e) => e.preventDefault());
    this._onWinUp = () => {
      this.stopDrag();
      this.stopButton();
    };
    this._onWinBlur = () => {
      this.input.key = false;
      this.aimKeys.clear();
      this.stopDrag();
      this.stopButton();
    };
    window.addEventListener('pointerup', this._onWinUp);
    window.addEventListener('pointercancel', this._onWinUp);
    window.addEventListener('blur', this._onWinBlur);
    this._capturedButton = false;

    this.buildLens();
    this.focusGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: softDotTexture(), color: '#ffdf8b', transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    this.focusGlow.scale.set(0.62, 0.5, 1);
    this.game.scene.add(this.focusGlow);
    this.focusRing = new THREE.Mesh(
      new THREE.RingGeometry(0.16, 0.185, 28),
      new THREE.MeshBasicMaterial({ color: '#ffe09b', transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }),
    );
    this.focusRing.rotation.x = -Math.PI / 2;
    this.game.scene.add(this.focusRing);
    this.setupHunt();
    this.game.audio.sfx('tick');
  }

  buildLens() {
    this.lens = new THREE.Group();
    this.lens.name = 'magnifying-glass';
    const rimMat = new THREE.MeshStandardMaterial({ color: '#c59a54', roughness: 0.32, metalness: 0.7 });
    const handleMat = new THREE.MeshStandardMaterial({ color: '#6e4527', roughness: 0.78 });
    const glassMat = new THREE.MeshBasicMaterial({ color: '#dbeeff', transparent: true, opacity: 0.17, side: THREE.DoubleSide, depthWrite: false });
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.028, 8, 40), rimMat);
    rim.castShadow = false;
    this.lens.add(rim);
    const glass = new THREE.Mesh(new THREE.CircleGeometry(0.3, 36), glassMat);
    this.lens.add(glass);
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.038, 0.55, 10), handleMat);
    handle.position.set(0.385, -0.39, 0);
    handle.rotation.z = -Math.PI * 0.75;
    this.lens.add(handle);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.075, 10), rimMat);
    cap.position.set(0.295, -0.295, 0);
    cap.rotation.z = -Math.PI * 0.75;
    this.lens.add(cap);
    this.lens.traverse((o) => {
      if (o.isMesh) o.frustumCulled = false;
    });
    this.lensMaterials = [rimMat, handleMat, glassMat];
    this.game.scene.add(this.lens);
  }

  setupHunt() {
    this.clearEntities();
    this.burned = 0;
    this.timeLeft = this.timeLimit;
    this.elapsed = 0;
    this.pendingFinishAt = null;
    this.phase = 'hunt';
    this.won = false;
    this.finished = false;
    this.input = { key: false, drag: false, button: false };
    this.aimKeys.clear();
    this.dragging = false;
    this.aim.set(0, 0);
    this.el.classList.remove('done');
    this.summaryEl.hidden = true;
    this.summaryEl.innerHTML = '';
    this.lens.visible = true;
    this.focusGlow.visible = true;
    this.focusRing.visible = true;
    this.tipEl.classList.remove('fade');
    this.setFeedback('');
    this._pipsKey = '';
    for (let i = 0; i < 6; i++) this.spawnBug(i % 3 === 0 ? 'beetle' : 'ant');
    this.updateHud();
  }

  spawnBug(kind) {
    const k = kind || (Math.random() < 0.32 ? 'beetle' : 'ant');
    const group = makeCrawler(k);
    const a = Math.random() * Math.PI * 2;
    const r = 0.2 + Math.random() * 0.48;
    const bug = {
      group,
      kind: k,
      x: Math.cos(a) * r,
      z: Math.sin(a) * r,
      angle: Math.random() * Math.PI * 2,
      speed: (0.8 + Math.random() * 0.35) * group.userData.speed,
      heat: 0,
      wobble: Math.random() * 9,
      dead: false,
    };
    this.game.scene.add(group);
    group.position.set(this.stump.centerX + bug.x, this.stump.topY + 0.012, this.stump.centerZ + bug.z);
    this.bugs.push(bug);
    return bug;
  }

  releaseBug(bug) {
    this.game.scene.remove(bug.group);
    bug.group.traverse((o) => {
      if (o.isMesh) o.material?.dispose?.();
    });
    bug.dead = true;
  }

  clearEntities() {
    for (const b of this.bugs) this.releaseBug(b);
    this.bugs = [];
    for (const d of this.decor) {
      this.game.scene.remove(d);
      d.traverse((o) => {
        if (o.isMesh || o.isSprite) o.material?.dispose?.();
      });
    }
    this.decor = [];
    for (const s of this.smoke) {
      this.game.scene.remove(s.sprite);
      s.sprite.material?.dispose?.();
    }
    this.smoke = [];
    this.pendingRespawns = [];
    this.pendingFinishAt = null;
  }

  onPointerMove(e) {
    if (this.phase !== 'hunt') return;
    if (e.pointerType !== 'mouse' && !this.dragging) return;
    this.setAimFromEvent(e);
  }

  onZoneDown(e) {
    if (this.phase !== 'hunt') return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    this.dragging = true;
    this.input.drag = true;
    try {
      this.zoneEl.setPointerCapture(e.pointerId);
    } catch {}
    this.setAimFromEvent(e);
  }

  stopDrag() {
    this.dragging = false;
    this.input.drag = false;
  }

  onHeatDown(e) {
    if (this.phase !== 'hunt') return;
    e.preventDefault();
    e.stopPropagation();
    this.input.button = true;
    this._capturedButton = true;
    this.heatBtn.classList.add('held');
    try {
      this.heatBtn.setPointerCapture(e.pointerId);
    } catch {}
  }

  stopButton() {
    this.input.button = false;
    this._capturedButton = false;
    this.heatBtn.classList.remove('held');
  }

  setAimFromEvent(e) {
    const nx = (e.clientX / window.innerWidth) * 2 - 1;
    const ny = -(e.clientY / window.innerHeight) * 2 + 1;
    this._ray.setFromCamera({ x: nx, y: ny }, this.game.camera);
    if (!this._ray.ray.intersectPlane(this._plane, this._hit)) return;
    let dx = this._hit.x - this.stump.centerX;
    let dz = this._hit.z - this.stump.centerZ;
    const R = this.stump.radius - 0.035;
    const len = Math.hypot(dx, dz);
    if (len > R) {
      dx *= R / len;
      dz *= R / len;
    }
    this.aim.set(dx, dz);
  }

  setAim(x, z) {
    const R = this.stump.radius - 0.035;
    const len = Math.hypot(x, z);
    if (len > R) {
      x *= R / len;
      z *= R / len;
    }
    this.aim.set(x, z);
  }

  isHeating() {
    return this.input.key || this.input.drag || this.input.button;
  }

  onKeyDown(e) {
    if (e.code === 'KeyR' && this.phase === 'done') {
      e.preventDefault();
      this.restart();
      return;
    }
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
      e.preventDefault();
      if (this.phase === 'hunt') this.aimKeys.add(e.code);
      return;
    }
    if (e.code === 'Space' || e.code === 'Enter' || e.code === 'NumpadEnter') {
      e.preventDefault();
      if (this.phase === 'hunt') this.input.key = true;
      else if (this.phase === 'done') this.close();
    }
  }

  onKeyUp(e) {
    this.aimKeys.delete(e.code);
    if (e.code === 'Space' || e.code === 'Enter' || e.code === 'NumpadEnter') this.input.key = false;
  }

  setFeedback(text) {
    this.feedbackEl.textContent = text;
    this.feedbackEl.classList.toggle('show', Boolean(text));
  }

  updateHud() {
    const t = Math.max(0, Math.ceil(this.timeLeft));
    this.timeEl.textContent = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
    this.burnedEl.textContent = String(this.burned);
    this.timebarEl.style.width = `${clamp(this.timeLeft / this.timeLimit, 0, 1) * 100}%`;
    this.timebarEl.parentElement?.classList.toggle('low', this.timeLeft <= 10);
    this.tipEl.classList.toggle('fade', this.burned > 0 || this.elapsed > 7 || this.phase !== 'hunt');
  }

  applyBugHeat(bug) {
    const h = bug.heat;
    for (const mat of bug.group.userData.mats) {
      mat.emissive.setRGB(1, 0.26, 0.05);
      mat.emissiveIntensity = h * 1.8;
    }
    const sc = 1 + h * 0.12;
    bug.group.scale.setScalar(sc);
  }

  spawnSmoke(point, isBig) {
    const n = isBig ? 8 : 5;
    for (let i = 0; i < n; i++) {
      const mat = new THREE.SpriteMaterial({ map: softDotTexture(), color: i % 2 ? '#f6e6ca' : '#7e7467', transparent: true, opacity: 0.74, depthWrite: false });
      const sprite = new THREE.Sprite(mat);
      sprite.position.copy(point);
      sprite.position.x += (Math.random() - 0.5) * 0.14;
      sprite.position.y += 0.04 + Math.random() * 0.08;
      sprite.position.z += (Math.random() - 0.5) * 0.14;
      const s = (isBig ? 0.13 : 0.1) + Math.random() * 0.06;
      sprite.scale.set(s, s, 1);
      this.game.scene.add(sprite);
      this.smoke.push({
        sprite,
        t: 0,
        dur: 0.5 + Math.random() * 0.3,
        vx: (Math.random() - 0.5) * 0.25,
        vy: 0.28 + Math.random() * 0.24,
        vz: (Math.random() - 0.5) * 0.25,
        grow: 1.9 + Math.random() * 0.8,
        startOpacity: 0.74,
      });
    }
  }

  burnBug(bug) {
    if (bug.dead) return;
    const isBig = bug.kind === 'beetle';
    const point = new THREE.Vector3(this.stump.centerX + bug.x, this.stump.topY + 0.025, this.stump.centerZ + bug.z);
    this.bugs = this.bugs.filter((b) => b !== bug);
    this.releaseBug(bug);
    const markMat = new THREE.MeshBasicMaterial({ color: '#321f12', transparent: true, opacity: 0.62, depthWrite: false });
    const mark = new THREE.Mesh(new THREE.CircleGeometry(isBig ? 0.065 : 0.048, 14), markMat);
    mark.rotation.x = -Math.PI / 2;
    mark.position.set(point.x, this.stump.topY + 0.006, point.z);
    this.game.scene.add(mark);
    this.decor.push(mark);
    this.spawnSmoke(point, isBig);
    this.burned++;
    this.game.audio.sfx('sizzle');
    this.setFeedback(this.burned >= this.goal ? 'Дымок! Десять из десяти!' : `Дымок! ${this.burned} из ${this.goal}`);
    if (this.burned >= this.goal) {
      this.pendingFinishAt = this.elapsed + 0.6;
      this.timebarEl.parentElement?.classList.remove('low');
    } else {
      this.pendingRespawns.push({ t: 0.45, kind: Math.random() < 0.32 ? 'beetle' : 'ant' });
    }
  }

  updateSmoke(dt) {
    for (let i = this.smoke.length - 1; i >= 0; i--) {
      const s = this.smoke[i];
      s.t += dt;
      const u = s.t / s.dur;
      s.sprite.position.x += s.vx * dt;
      s.sprite.position.y += s.vy * dt;
      s.sprite.position.z += s.vz * dt;
      const sc = s.sprite.scale.x + s.grow * dt;
      s.sprite.scale.set(sc, sc, 1);
      s.sprite.material.opacity = Math.max(0, s.startOpacity * (1 - u));
      if (u >= 1) {
        this.game.scene.remove(s.sprite);
        s.sprite.material.dispose();
        this.smoke.splice(i, 1);
      }
    }
  }

  update(dt) {
    this.elapsed += dt;
    if (this.phase === 'hunt') {
      if (this.pendingFinishAt === null) this.timeLeft = Math.max(0, this.timeLeft - dt);
      // keyboard steering of the lens
      const keys = this.aimKeys;
      if (keys.size) {
        const cam = this.game.camera;
        cam.getWorldDirection(this._v);
        this._v.y = 0;
        this._v.normalize();
        this._v2.setFromMatrixColumn(cam.matrixWorld, 0);
        this._v2.y = 0;
        this._v2.normalize();
        let rx = 0;
        let rz = 0;
        if (keys.has('KeyD') || keys.has('ArrowRight')) rx += 1;
        if (keys.has('KeyA') || keys.has('ArrowLeft')) rx -= 1;
        if (keys.has('KeyW') || keys.has('ArrowUp')) rz += 1;
        if (keys.has('KeyS') || keys.has('ArrowDown')) rz -= 1;
        if (rx || rz) {
          const len = Math.hypot(rx, rz);
          const step = (1.9 * dt) / len;
          this.aim.x += (this._v2.x * rx + this._v.x * rz) * step;
          this.aim.y += (this._v2.z * rx + this._v.z * rz) * step;
          const R = this.stump.radius - 0.035;
          const al = Math.hypot(this.aim.x, this.aim.y);
          if (al > R) this.aim.multiplyScalar(R / al);
        }
      }
      const heating = this.isHeating() && this.pendingFinishAt === null && this.timeLeft > 0;
      // crawl
      for (const bug of this.bugs) {
        const slow = 1 - bug.heat * 0.74;
        bug.angle += Math.sin(this.elapsed * 3.1 + bug.wobble) * dt * 0.85 + (Math.random() - 0.5) * dt * 0.55;
        let nx = bug.x + Math.sin(bug.angle) * bug.speed * slow * dt;
        let nz = bug.z + Math.cos(bug.angle) * bug.speed * slow * dt;
        const rr = Math.hypot(nx, nz);
        if (rr > this.stump.radius - 0.085) {
          bug.angle += Math.PI * (0.6 + Math.random() * 0.8);
          nx = bug.x;
          nz = bug.z;
        }
        bug.x = nx;
        bug.z = nz;
      }
      // find nearest bug under the lens
      let target = null;
      let best = 1e9;
      for (const bug of this.bugs) {
        const d = Math.hypot(bug.x - this.aim.x, bug.z - this.aim.y);
        if (d < bug.group.userData.hitRadius + (bug.heat > 0 ? 0.035 : 0.06) && d < best) {
          best = d;
          target = bug;
        }
      }
      for (const bug of this.bugs) {
        if (bug === target && heating) bug.heat = Math.min(1, bug.heat + dt / bug.group.userData.burnTime);
        else bug.heat = Math.max(0, bug.heat - dt * 1.4);
        this.applyBugHeat(bug);
        bug.group.position.set(this.stump.centerX + bug.x, this.stump.topY + 0.012 + Math.sin(this.elapsed * 6 + bug.wobble) * 0.002, this.stump.centerZ + bug.z);
        bug.group.rotation.y = bug.angle;
      }
      if (target && heating && target.heat >= 1) this.burnBug(target);
      // respawns
      for (let i = this.pendingRespawns.length - 1; i >= 0; i--) {
        const r = this.pendingRespawns[i];
        r.t -= dt;
        if (r.t <= 0) {
          this.spawnBug(r.kind);
          this.pendingRespawns.splice(i, 1);
        }
      }
      if (this.pendingFinishAt === null && this.timeLeft <= 0 && this.burned < this.goal) this.finish(false);
      else if (this.pendingFinishAt !== null && this.elapsed >= this.pendingFinishAt) this.finish(true);
    }
    this.updateSmoke(dt);
    // lens sun spot
    this._aimWorld.set(this.stump.centerX + this.aim.x, this.stump.topY + 0.018, this.stump.centerZ + this.aim.y);
    this.focusGlow.position.copy(this._aimWorld);
    this.focusRing.position.copy(this._aimWorld);
    const heat = this.phase === 'hunt' && this.isHeating();
    this.focusGlow.material.opacity = heat ? 0.9 : 0.45;
    this.focusGlow.scale.setScalar((heat ? 0.74 : 0.55) + Math.sin(this.elapsed * 6) * 0.025);
    this.focusRing.material.opacity = heat ? 0.9 : 0.5;
    this.focusRing.scale.setScalar(1 + Math.sin(this.elapsed * 5) * 0.06);
    this.heatBtn.classList.toggle('held', this.isHeating());
    this.updateHud();
  }

  afterCamera() {
    if (!this.lens) return;
    const cam = this.game.camera;
    const portrait = window.innerWidth / Math.max(1, window.innerHeight) < 0.85;
    this.lens.position.copy(this._aimWorld);
    this.lens.position.add(this._v2.set(0, 0.4, 0).applyQuaternion(cam.quaternion));
    this.lens.position.add(this._v.set(0, 0, 0.36).applyQuaternion(cam.quaternion));
    this.lens.quaternion.copy(cam.quaternion);
    this.lens.rotateZ(-0.18);
    this.lens.scale.setScalar(portrait ? 0.62 : 0.82);
    this.lens.visible = this.phase !== 'done';
    this.focusGlow.visible = this.phase !== 'done';
    this.focusRing.visible = this.phase !== 'done';
  }

  getCamera() {
    const c = this.stump;
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    const t = this.elapsed;
    const sway = Math.sin(t * 0.5) * 0.012;
    if (aspect < 0.85) {
      return {
        pos: new THREE.Vector3(c.centerX + 1.75 + sway, c.topY + 2.75, c.centerZ + 2.05),
        target: new THREE.Vector3(c.centerX, c.topY + 0.05, c.centerZ + 0.02),
        fov: 44,
      };
    }
    if (aspect < 1.35) {
      return {
        pos: new THREE.Vector3(c.centerX + 2.1 + sway, c.topY + 2.65, c.centerZ + 2.45),
        target: new THREE.Vector3(c.centerX, c.topY + 0.05, c.centerZ + 0.0),
        fov: 45,
      };
    }
    return {
      pos: new THREE.Vector3(c.centerX + 2.3 + sway, c.topY + 2.55, c.centerZ + 2.7),
      target: new THREE.Vector3(c.centerX, c.topY + 0.05, c.centerZ - 0.02),
      fov: 45,
    };
  }

  finish(win) {
    if (this.phase === 'done') return;
    this.phase = 'done';
    this.won = win;
    this.finished = true;
    this.pendingFinishAt = null;
    this.input.key = false;
    this.input.drag = false;
    this.input.button = false;
    this.aimKeys.clear();
    this.dragging = false;
    this.el.classList.add('done');
    this.setFeedback('');
    this.lens.visible = false;
    this.focusGlow.visible = false;
    this.focusRing.visible = false;
    const p = this.progress.bugHunt;
    p.best = Math.max(p.best || 0, this.burned);
    if (win) {
      const first = !p.done;
      p.done = true;
      p.wins = (p.wins || 0) + 1;
      const gain = first ? 200 : 60;
      this.game.addVibe(gain);
      this.game.audio.sfx('win');
      if (first) {
        this.game.ui.toast({ icon: '🔍', title: 'Десять жуков — дымок!', text: '+200 вайба · лупа и старый пень отработали на отлично.' });
      }
    } else {
      this.game.audio.sfx('lose');
    }
    this.summaryEl.hidden = false;
    this.summaryEl.innerHTML = [
      '<div class="fb-summary-card">',
      `  <div class="fb-summary-icon">${win ? '🔍' : '🌤️'}</div>`,
      '  <div class="mini-kicker">старый пень · солнечная охота</div>',
      `  <h3>${win ? 'ДЕСЯТЬ ВЫЖЖЕНЫ!' : 'СОЛНЦЕ СПРЯТАЛОСЬ'}</h3>`,
      `  <p class="fb-summary-score">${win ? '<b>10</b> из 10 жуков — остался только дымок.' : `<b>${this.burned}</b> из 10 жуков — не хватило ${this.goal - this.burned}.`}</p>`,
      `  <p class="fb-summary-note">${win ? 'Муравьи и жуки на старом пне кончились, а лупа не подвела. Десять штук — как раз столько, сколько просили! Теперь можно с чистой совестью греться на солнце дальше.' : 'Жуки оказались шустрее. Води лупой прямо по цели и держи кнопку, пока жук не задымится, — тогда всё получится. Попробуй ещё раз!'}</p>`,
      '  <div class="fb-summary-actions">',
      '    <button class="btn ghost" type="button" data-st-again>Ещё раз <kbd>R</kbd></button>',
      '    <button class="btn primary" type="button" data-st-done>На Луговую <kbd>Пробел</kbd></button>',
      '  </div>',
      '</div>',
    ].join('\n');
    this.game.progressChanged();
    this.updateHud();
  }

  restart() {
    if (this.phase !== 'done') return;
    this.setupHunt();
    this.game.audio.sfx('whistle');
  }

  dispose() {
    window.removeEventListener('pointerup', this._onWinUp);
    window.removeEventListener('pointercancel', this._onWinUp);
    window.removeEventListener('blur', this._onWinBlur);
    this.clearEntities();
    for (const g of [this.lens, this.focusGlow, this.focusRing]) {
      if (!g) continue;
      this.game.scene.remove(g);
      g.traverse?.((o) => {
        if (o.isSprite) o.material?.dispose?.();
      });
    }
    for (const m of this.lensMaterials || []) m.dispose?.();
    if (this.focusRing?.geometry) this.focusRing.geometry.dispose();
    if (this.focusGlow) this.focusGlow.material?.dispose?.();
    if (this.focusRing) this.focusRing.material?.dispose?.();
    if (this._savedVisible) {
      this.game.characters.forEach((c, i) => {
        c.root.visible = this._savedVisible[i] ?? true;
      });
      this._savedVisible = null;
    }
    super.dispose();
  }
}
