import * as THREE from 'three';
import { CHARACTER_DEFS } from './characters.js';
import { DINO_DEFS, BANDANA_DEFS } from './items.js';
import { TRACKS } from './audio.js';
import { clamp, formatTime } from './utils.js';
import { HOUSE_DEFS } from './world.js';

const ROLE_SHORT = ['лидер', 'шутник', 'молчун', 'мечтатель'];
const DINO_HINTS = {
  rex: 'справа от дороги, почти у старта',
  trike: 'у велопарковки, слева',
  stego: 'рядом со штабом черепашек',
  diplo: 'на левой стороне, у дома №5',
  ptero: 'правее лего-двора',
  ankylo: 'левее дороги, недалеко от колодца',
  raptor: 'на правой стороне, у дома №10',
  spino: 'у Дома культуры, слева',
};
const PHOTO_CAPTIONS = [
  'На Луговой, у колонки',
  'Дом с зелёным забором',
  'Младшие во дворе',
  'Кассета в дорогу',
];
const ALBUM_PHOTOS = [1, 2, 3, 4].map((n, i) => ({
  src: `./photos/lugovaya-${n}.jpg`,
  caption: PHOTO_CAPTIONS[i],
  alt: `Фотография из архива Луговой: ${PHOTO_CAPTIONS[i]}`,
}));
const CONFETTI_COLORS = ['#ef7b45', '#f2c154', '#4c9b8f', '#f1e3c4', '#c34b35', '#557a58', '#d7a5c8'];

function esc(value) {
  return String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export class UI {
  constructor(game) {
    this.game = game;
    this.overlays = [];
    this.markerEls = new Map();
    this.toastEls = [];
    this.cache = {};
    this._proj = new THREE.Vector3();
    this.mapW = 188;
    this.mapH = 244;
    this.lastMap = -10;
    this.photoIdx = 0;

    const $ = (id) => document.getElementById(id);
    this.el = {
      app: $('app'),
      loading: $('loading-screen'),
      title: $('title-screen'),
      startBtn: $('start-btn'),
      startLabel: $('start-btn-label'),
      titleSaveNote: $('title-save-note'),
      titleAlbumBtn: $('title-album-btn'),
      hud: $('hud'),
      activeAvatar: $('active-avatar'),
      activeName: $('active-name'),
      activeRole: $('active-role'),
      healthFill: $('health-fill'),
      healthText: $('health-text'),
      healthTrack: $('health-track'),
      vibeCount: $('vibe-count'),
    questList: $('quest-list'),
    questCount: $('quest-count'),
    questCard: $('quest-card'),
    questHead: $('quest-head'),
    questBody: $('quest-body'),
    questToggle: $('quest-toggle'),
      minimap: $('minimap'),
      diaryBtn: $('diary-btn'),
      pauseBtn: $('pause-btn'),
      squad: $('squad'),
      prompt: $('interact-prompt'),
      controlsHint: $('controls-hint'),
      gumPocket: $('gum-pocket'),
      gumCount: $('gum-count'),
      cassette: $('cassette'),
      cassetteTitle: $('cassette-title'),
      cassetteSub: $('cassette-sub'),
      audioBtn: $('audio-btn'),
      audioBtnLabel: $('audio-btn-label'),
      audioIcon: $('audio-icon'),
      nextTrackBtn: $('next-track-btn'),
      raceBanner: $('race-banner'),
      raceTime: $('race-time'),
      raceGates: $('race-gates'),
      raceDots: $('race-dots'),
      worldMarkers: $('world-markers'),
      toastRoot: $('toast-root'),
      overlayRoot: $('overlay-root'),
      sceneDim: $('scene-dim'),
      joy: $('joystick'),
      joyKnob: $('joystick-knob'),
      touchJump: $('touch-jump'),
      touchE: $('touch-e'),
      touchSprint: $('touch-sprint'),
    };
    this.mapCtx = this.el.minimap.getContext('2d');
    this.el.minimap.width = this.mapW * 2;
    this.el.minimap.height = this.mapH * 2;

    this.buildSquad();
    this.bindUI();
    this.setupMap();
    this.setupTouch();
  }

  buildSquad() {
    this.el.squad.innerHTML = CHARACTER_DEFS.map(
      (d, i) => [
        `<button class="squad-chip" type="button" data-char="${i}" style="--accent:${d.accent};--char:${d.color}" aria-label="${esc(d.name)} — ${esc(d.role)}. Клавиша ${i + 1}">`,
        `  <span class="squad-key">${i + 1}</span>`,
        `  <span class="squad-avatar"><i>${esc(d.name[0])}</i></span>`,
        `  <span class="squad-meta"><b>${esc(d.name)}</b><small>${ROLE_SHORT[i]}</small></span>`,
        '</button>',
      ].join(''),
    ).join('');
  }

  bindUI() {
    this.el.startBtn?.addEventListener('click', () => {
      if (this.game.state !== 'title') return;
      this.game.audio.init();
      this.game.audio.sfx('click');
      this.game.startGame();
    });
    this.el.titleAlbumBtn?.addEventListener('click', () => this.openAlbum());
    this.el.pauseBtn?.addEventListener('click', () => this.openPause());
    this.el.diaryBtn?.addEventListener('click', () => this.openDiary());
    this.el.audioBtn?.addEventListener('click', () => this.game.toggleAudio());
    this.el.nextTrackBtn?.addEventListener('click', () => this.game.cycleTrack());
    this.el.squad.addEventListener('click', (e) => {
      const b = e.target.closest('[data-char]');
      if (b) this.game.switchCharacter(Number(b.dataset.char));
    });
    this.el.questList.addEventListener('click', () => {
      if (this.game.state === 'playing' && !this.game.mini && this.overlays.length === 0) this.openDiary();
    });
    this.el.questHead?.addEventListener('click', () => this.toggleQuestList());
    this.el.overlayRoot.addEventListener('click', (e) => this.onOverlayClick(e));
    // show touch controls as soon as a finger touches the screen
    window.addEventListener(
      'pointerdown',
      (e) => {
        if (e.pointerType === 'touch') document.body.classList.add('has-touch');
      },
      { capture: true, passive: true },
    );
  }

  onOverlayClick(e) {
    const btn = e.target.closest('[data-ui]');
    if (!btn) return;
    const action = btn.dataset.ui;
    switch (action) {
      case 'resume-pause':
      case 'close-overlay':
      case 'finale-stay':
        this.closeTopOverlay();
        break;
      case 'open-album':
        this.openAlbum();
        break;
      case 'open-diary':
        this.openDiary();
        break;
      case 'reset-game':
        if (btn.dataset.armed === '1') {
          this.game.resetGame();
        } else {
          btn.dataset.armed = '1';
          btn.classList.add('armed');
          btn.innerHTML = 'Точно? Нажми ещё раз';
        }
        break;
      case 'finale-restart':
        this.game.resetGame();
        break;
      case 'ko-go':
        this.closeTopOverlay();
        this.game.teleportToNearestSpeaker();
        break;
      default:
        break;
    }
  }

  // ---------------------------------------------------------------------
  // Loading, title, HUD visibility
  // ---------------------------------------------------------------------
  hideLoading() {
    if (!this.el.loading) return;
    this.el.loading.classList.add('done');
    setTimeout(() => this.el.loading.classList.add('hidden'), 650);
  }

  showTitle(hasSave) {
    this.el.title.classList.remove('hidden', 'leaving');
    this.el.hud.classList.add('hidden');
    this.el.hud.classList.remove('visible');
    document.body.classList.add('is-title');
    document.body.classList.remove('in-game');
    if (this.el.startLabel) this.el.startLabel.textContent = hasSave ? 'Продолжить прогулку' : 'Выйти на Луговую';
    if (this.el.titleSaveNote) {
      this.el.titleSaveNote.textContent = hasSave
        ? 'Прогресс сохранён на этой Луговой — можно продолжить'
        : 'Новая прогулка · прогресс сохраняется сам';
    }
    this.el.startBtn?.classList.toggle('has-save', Boolean(hasSave));
  }

  hideTitle() {
    const t = this.el.title;
    if (!t) return;
    t.classList.add('leaving');
    setTimeout(() => {
      t.classList.add('hidden');
      t.classList.remove('leaving');
    }, 640);
    document.body.classList.remove('is-title');
    document.body.classList.add('in-game');
  }

  showHUD() {
    this.el.hud.classList.remove('hidden');
    // restart the entrance animation
    this.el.hud.classList.remove('visible');
    void this.el.hud.offsetWidth;
    this.el.hud.classList.add('visible');
  }

  refresh() {
    const g = this.game;
    const p = g.progress;
    if (!p) return;
    const def = CHARACTER_DEFS[g.active] || CHARACTER_DEFS[0];
    if (this.el.activeName) this.el.activeName.textContent = def.name;
    if (this.el.activeRole) this.el.activeRole.textContent = def.role;
    if (this.el.activeAvatar) {
      this.el.activeAvatar.textContent = def.name[0];
      this.el.activeAvatar.style.setProperty('--char', def.color);
      this.el.activeAvatar.style.setProperty('--accent', def.accent);
    }
    this.el.squad.querySelectorAll('.squad-chip').forEach((b, i) => b.classList.toggle('active', i === g.active));

    const pct = clamp((p.health / p.maxHealth) * 100, 0, 100);
    this.el.healthFill.style.width = `${pct}%`;
    this.el.healthText.textContent = String(Math.round(p.health));
    this.el.healthTrack.classList.toggle('low', p.health < 35);
    this.el.healthTrack.setAttribute('aria-valuenow', String(Math.round(p.health)));
    this.el.healthFill.classList.toggle('low', p.health < 35);
    this.el.vibeCount.textContent = String(p.vibe);
    const gums = p.bottles?.gum || 0;
    this.el.gumPocket?.classList.toggle('hidden', gums <= 0);
    if (this.el.gumCount) this.el.gumCount.textContent = String(gums);
    this.renderGoals();
    this.updateAudioState();
    this.updatePrompt(g.near || null);
  }

  getGoalRows() {
    const p = this.game.progress;
    const sr = p.seryozha || {};
    const srParts = Array.isArray(sr.parts) ? sr.parts.length : 0;
    let srHint = 'Найди дядю Сережу на лавочке у дома №5 — он попросит собрать детали самогонного аппарата.';
    if (sr.met) {
      if (srParts < 4) srHint = `Дядя Сережа просит 4 детали аппарата. Собрано ${srParts} из 4.`;
      else if (!sr.codeGiven) srHint = 'Все детали собраны! Возвращайся к дяде Сереже за кодом от сейфа.';
      else if (!sr.safeOpen) srHint = 'Код от сейфа — 1964. Сейф стоит у дома №2, рядом с машиной.';
      else if (!sr.rides) srHint = 'Ключи от машины у тебя! Сядь в «Жигули» у дома №1 и прокатись по Луговой.';
      else srHint = 'Готово! Можно прокатиться ещё раз — дядя Сережа разрешил.';
    }
    return [
      { key: 'football', icon: '⚽', label: 'Забить два гола', short: 'Футбол', value: p.football.done ? 1 : 0, total: 1, hint: 'Ворота у дома №4 — три удара, нужно два гола.' },
      { key: 'speakers', icon: '📻', label: 'Завести три колонки', short: 'Колонки', value: p.speakers.filter(Boolean).length, total: 3, hint: 'Колонки у домов №3, №12 и №13. Они лечат и включают музыку.' },
      { key: 'bike', icon: '🚲', label: 'Пройти велозаезд', short: 'Велик', value: p.bike.done ? 1 : 0, total: 1, hint: 'Велопарковка у дома №5: 6 золотых ворот за 45 секунд.' },
      { key: 'dinos', icon: '🦕', label: 'Собрать динозавриков', short: 'Динозаврики', value: Math.min(8, p.dinos.length), total: 8, hint: 'Восемь фигурок спрятаны по всей Луговой. Смотри на карту!' },
      { key: 'bandanas', icon: '🎭', label: 'Найти банданы черепашек', short: 'Банданы', value: Math.min(4, p.bandanas.length), total: 4, hint: 'Четыре цветные банданы ждут в разных концах улицы.' },
      { key: 'board', icon: '♞', label: 'Шахматы и домино', short: 'Настолки', value: (p.chess ? 1 : 0) + (p.domino ? 1 : 0), total: 2, hint: 'Стол под навесом у дома №11: мат в один ход и цепочка домино.' },
      { key: 'lego', icon: '🧱', label: 'Собрать лего-динозаврика', short: 'Лего', value: p.lego ? 1 : 0, total: 1, hint: 'Лего-двор у дома №8: шесть деталей по инструкции.' },
      { key: 'window', icon: '🪟', label: 'Разбить окно камнями', short: 'Окно', value: p.windowGame.done ? 1 : 0, total: 1, hint: 'Окно у дома №7: семь камней, теннисная ракетка и шесть стёкол. Бей, когда прицел зелёный.' },
      { key: 'gopnik', icon: '🥊', label: 'Навалять гопникам у ДК', short: 'Гопники', value: p.gopnik.done ? 1 : 0, total: 1, hint: 'Компания у Дома культуры: уклоняйся от ударов (A/D), бей в ответ (Пробел) и сбей тапки со всех троих.' },
      { key: 'bottles', icon: '🍾', label: 'Собрать бутылки дяде Васе', short: 'Бутылки', value: Math.min(6, p.bottles?.delivered || 0), total: 6, hint: 'Шесть пустых бутылок спрятаны по Луговой. Сдай их дяде Васе у дома №14 и получишь жвачки Dunkin. Когда жвачки закончатся, тара снова появится на улице — можно собрать новую партию.' },
      { key: 'bugHunt', icon: '🔍', label: 'Выжечь лупой 10 жуков', short: 'Жуки', value: p.bugHunt?.done ? 10 : 0, total: 10, hint: 'Старый пень на левой обочине: наведи лупу, держи Пробел или кнопку и выжги 10 муравьёв и жуков за 45 секунд.' },
      { key: 'seryozha', icon: '🚗', label: 'Прокатиться на «Жигулях»', short: 'Машина', value: sr.rides > 0 ? 1 : 0, total: 1, hint: srHint },
      { key: 'derby', icon: '🔥', label: 'Выиграть дерби у Бабурино', short: 'Дерби', value: p.derby?.done ? 1 : 0, total: 1, hint: 'Футбольное поле слева от ДК: полноценный матч 4 на 4 с деревней Бабурино до 5 голов. Жёсткие подкаты разрешены!' },
      { key: 'contra', icon: '🌲', label: 'Пробиться сквозь чащу', short: 'Чаща', value: p.contra?.done ? 1 : 0, total: 1, hint: 'Лесная тропа в самом начале деревни: «Контра»-забег отряда против грибов, пней и крапивы. Найди вход у начала Луговой!' },
    ];
  }

  toggleQuestList(force = null) {
    const card = this.el.questCard;
    const btn = this.el.questToggle;
    if (!card || !btn) return;
    const collapsed = typeof force === 'boolean' ? force : !card.classList.contains('collapsed');
    card.classList.toggle('collapsed', collapsed);
    btn.setAttribute('aria-expanded', String(!collapsed));
    const label = collapsed ? 'Развернуть план на день' : 'Свернуть план на день';
    btn.setAttribute('aria-label', label);
    btn.title = label;
  }

  doneCount() {
    return this.getGoalRows().reduce((sum, r) => sum + r.value, 0);
  }

  renderGoals() {
    const rows = this.getGoalRows();
    const sig = JSON.stringify(rows.map((r) => [r.key, r.value, r.total]));
    const done = rows.reduce((s, r) => s + r.value, 0);
    const total = rows.reduce((s, r) => s + r.total, 0);
    if (this.cache.goalSig !== sig) {
      this.cache.goalSig = sig;
      this.el.questList.innerHTML = rows
        .map((r) => {
          const complete = r.value >= r.total;
          const width = Math.round((r.value / r.total) * 100);
          return [
            `<li class="quest ${complete ? 'done' : ''}" data-quest="${r.key}" title="${esc(r.hint)}">`,
            `  <span class="q-icon">${r.icon}</span>`,
            `  <span class="q-text">${esc(r.label)}</span>`,
            `  <span class="q-side"><span class="q-count">${r.value}/${r.total}</span><span class="q-bar"><i style="width:${width}%"></i></span></span>`,
            `  <span class="q-check">${complete ? '✓' : ''}</span>`,
            '</li>',
          ].join('');
        })
        .join('');
      this.el.questCount.textContent = `${done} / ${total}`;
      this.el.questList.closest('.quest-card')?.classList.toggle('all-done', done >= total);
    }
  }

  updateAudioState() {
    const a = this.game.audio;
    const tr = a.current;
    if (!this.el.cassetteTitle) return;
    this.el.cassette.style.setProperty('--track', tr.color);
    this.el.cassetteTitle.textContent = tr.title;
    this.el.cassetteSub.textContent = tr.subtitle;
    const playing = a.musicPlaying && !a.muted;
    this.el.cassette.classList.toggle('playing', playing);
    this.el.cassette.classList.toggle('muted', a.muted);
    if (this.el.audioIcon) this.el.audioIcon.textContent = a.muted ? '🔇' : '🔊';
    if (this.el.audioBtnLabel) this.el.audioBtnLabel.textContent = a.muted ? 'без звука' : 'звук вкл';
    this.el.audioBtn.setAttribute('aria-pressed', String(!a.muted));
    this.el.audioBtn.title = a.muted ? 'Включить звук (M)' : 'Выключить звук (M)';
  }

  updatePrompt(item) {
    const g = this.game;
    const p = g.progress;
    const biking = g.biking;
    let hintText = 'WASD — идти · Shift — бег · Пробел — прыжок · 1–4 — сменить героя';
    if (biking) {
      hintText = g.race
        ? 'Вперёд, сквозь золотые ворота! E — слезть с велика'
        : p.bike.done
          ? 'Свободная велопрогулка. E — слезть с велика'
          : 'Велозаезд: 6 ворот за 45 секунд. E — слезть с велика';
    }
    let show = false;
    let key = 'none';
    let html = '';
    if (item && !biking) {
      show = true;
      let icon = item.icon || '✦';
      let title = item.title || item.def?.name || 'Находка';
      let hint = item.hint || '';
      if (item.kind === 'speaker') {
        const sp = g.world.speakers[item.index];
        const ready = sp?.healAvailable ?? true;
        const full = p.health >= p.maxHealth;
                if (g.audio.musicPlaying && g.musicSpeakerIndex === item.index) {
          icon = '🔇';
          hint = 'Выключить музыку · ребята перестанут танцевать';
        } else if (ready && !full) hint = 'Подлечиться (+35) и включить кассету';
        else if (ready && full) hint = 'Включить кассету и поймать ритм';
        else hint = 'Колонка остывает · включить музыку и поймать ритм';
      } else if (item.kind === 'football') {
        icon = '⚽';
        title = 'Футбол у дома №4';
        hint = p.football.done ? 'Сыграть ещё раз: три удара, нужно два гола' : 'Сыграть: три удара, нужно два гола';
      } else if (item.kind === 'bike') {
        icon = '🚲';
        title = 'Велики у дома №5';
        hint = p.bike.done ? 'Велозаезд ещё раз: 6 ворот за 45 секунд' : 'Велозаезд: 6 ворот за 45 секунд';
      } else if (item.kind === 'board') {
        icon = '♞';
        title = 'Стол у дома №11';
        if (p.chess && p.domino) hint = 'Вспомнить партию в шахматы или домино';
        else if (p.chess) hint = 'Сложить цепочку домино';
        else if (p.domino) hint = 'Решить шахматную задачу: мат в один ход';
        else hint = 'Шахматы и домино — партия ждёт';
      } else if (item.kind === 'lego') {
        icon = '🧱';
        title = 'Лего-двор у дома №8';
        hint = p.lego ? 'Полюбоваться динозавриком или пересобрать' : 'Собрать лего-динозаврика из 6 деталей';
    } else if (item.kind === 'hq') {
      icon = '🐢';
      title = 'Штаб черепашек';
      hint = 'Заглянуть в штаб и проверить банданы';
    } else if (item.kind === 'dino-bench') {
      icon = '🦖';
      title = 'Скамейка динозавровых боёв';
      const dn = p.dinos?.length || 0;
      hint = dn >= 8 ? 'Скамейка зовёт: «Динозавровые бои»! Нажми E' : `Скамейка ждёт динозавриков · собрано ${dn}/8`;
    } else if (item.kind === 'bean-yard') {
      icon = '🌱';
      title = 'Огород за домом №9 · Бобовая грядка';
      hint = p.beanstalk?.done ? 'Легенда уже сложена · отыграть «Бобовое древо» снова' : 'Отыщи три волшебных боба и вырасти древо до неба';
      } else if (item.kind === 'cow') {
        icon = '🐄';
        title = 'Корова Зорька';
        hint = 'Погладить · она умеет метко мешать голам';
      } else if (item.kind === 'window') {
        icon = '🪟';
        title = 'Окно у дома №7';
        hint = p.windowGame.done ? 'Окно уже вдребезги · сыграть ещё раз' : 'Разбить 6 стёкол камнями из теннисной ракетки';
      } else if (item.kind === 'peek') {
        icon = '👀';
        title = 'Щёлочка в заборе';
        hint = p.sashaPeeked ? 'Проверить, не настороже ли Саша' : 'Тихонько подсмотреть, чем занята Саша';
      } else if (item.kind === 'hose') {
        icon = '💦';
        title = 'Шланг у забора';
        hint = p.sashaSoaked ? 'Устроить Саше ещё один освежающий душ' : 'Взять шланг и полить Сашу';
    } else if (item.kind === 'gopnik') {
      icon = '🥊';
      title = 'Гопники у ДК';
      hint = p.gopnik.done ? 'Тапки уже слетели · можно устроить ещё одну разборку' : 'Навалять компании и сбить с них тапки';
    } else if (item.kind === 'dancer') {
      icon = '💃';
      title = 'Танцовщица из ДК';
      const gum = p.bottles.gum || 0;
      hint = gum > 0
        ? `${(p.bottles.rounds || 0) > 0 ? 'SUPER SHOW! ' : ''}Shake it, baby! Отдать жвачку Dunkin за танец · у тебя ${gum} 🍬`
        : 'Shake it, baby! Жвачки Dunkin нет — дядя Вася обменяет их на пустые бутылки';
    } else if (item.kind === 'bottle') {
      icon = '🍾';
      title = 'Пустая бутылка';
      const held = Math.max(0, p.bottles.collected.length - (p.bottles.handedNow || 0));
      hint = `Подобрать · найдено ${p.bottles.collected.length}/6 · в руках ${held}`;
    } else if (item.kind === 'vasya') {
      icon = '♻️';
      title = 'Дядя Вася';
      const held = Math.max(0, p.bottles.collected.length - (p.bottles.handedNow || 0));
      hint =
        held > 0
        ? `Сдать бутылки (${held} шт.) и получить жвачки Dunkin`
        : p.bottles.delivered >= 6 && p.bottles.handedNow >= 6
        ? 'Тара сдана, жвачки Dunkin у тебя'
        : p.bottles.delivered >= 6
        ? 'Приноси ещё 6 бутылок — обменяю на новые жвачки Dunkin'
        : 'Приноси пустые бутылки — обменяю на жвачки Dunkin';
      } else if (item.kind === 'bugs') {
        icon = '🔍';
        title = 'Старый пень';
        hint = p.bugHunt.done ? 'Жуки уже выжжены · можно сыграть ещё раз' : 'Взять лупу и выжечь 10 муравьёв и жуков за 45 секунд';
      } else if (item.kind === 'part') {
        icon = '⚙️';
        title = item.def.name;
        hint = `Подобрать деталь для самогонного аппарата · ${p.seryozha.parts.length}/4`;
      } else if (item.kind === 'seryozha') {
        icon = '🍶';
        title = 'Дядя Сережа';
        const sr = p.seryozha;
        if (!sr.met) hint = 'Поговорить: у дяди Сережи есть задание';
        else if (sr.parts.length < 4) hint = `Принести детали для аппарата · собрано ${sr.parts.length}/4`;
        else if (!sr.codeGiven) hint = 'Получить код от сейфа — все детали собраны!';
        else if (!sr.safeOpen) hint = 'Код от сейфа: 1964 · сейф у дома №2';
        else if (sr.rides <= 0) hint = 'Ключи от машины у тебя — прокатись по Луговой!';
        else hint = 'Поблагодарить дядю Сережу';
      } else if (item.kind === 'safe') {
        icon = '🔐';
        title = 'Сейф дяди Сережи';
        const sr = p.seryozha;
        if (!sr.codeGiven) hint = 'Заперт на кодовый замок · код даст дядя Сережа';
        else if (!sr.safeOpen) hint = 'Ввести код из четырёх цифр';
        else hint = 'Сейф открыт · ключи от машины у тебя';
      } else if (item.kind === 'car') {
        icon = '🚗';
        title = 'Машина дяди Сережи';
        const sr = p.seryozha;
        if (!sr.safeOpen) hint = 'Заперта · ключи от машины лежат в сейфе';
        else if (sr.rides <= 0) hint = 'Сесть за руль и прокатиться по Луговой!';
        else hint = 'Прокатиться ещё раз по Луговой';
      } else if (item.kind === 'derby') {
        icon = '🔥';
        title = 'Дерби: Горы — Бабурино';
        hint = p.derby.done ? 'Горы уже обыграли Бабурино · сыграть ещё раз' : 'Матч 4 на 4 до 5 голов · село Горы против деревни Бабурино';
      } else if (item.kind === 'contra') {
        icon = '🌲';
        title = 'Лесная тропа «Контра»';
        hint = p.contra.done ? 'Отряд уже пробился сквозь чащу · сыграть ещё раз' : 'Лес в самом начале деревни · грибы, пни и крапива · пробейся сквозь чащу!';
      } else if (item.kind === 'dino') {
        icon = '🦕';
        title = item.def.name;
        hint = `Забрать фигурку в коллекцию · ${p.dinos.length}/8`;
      } else if (item.kind === 'bandana') {
        icon = '🎭';
        title = item.def.name;
        hint = `Забрать бандану · как у ${item.def.hero} · ${p.bandanas.length}/4`;
      }
      key = `${item.id}|${hint}|${show}`;
      html = [
        '<span class="prompt-key">E</span>',
        `<span class="prompt-icon">${icon}</span>`,
        `<span class="prompt-copy"><b>${esc(title)}</b><small>${esc(hint)}</small></span>`,
      ].join('');
    }
    const combined = `${key}|${hintText}|${show}`;
    if (this.cache.promptKey === combined) return;
    this.cache.promptKey = combined;
    if (show) {
      this.el.prompt.innerHTML = html;
      this.el.prompt.classList.remove('hidden');
      this.el.controlsHint.classList.add('hidden');
    } else {
      this.el.prompt.classList.add('hidden');
      this.el.controlsHint.innerHTML = `<span class="hint-dot"></span>${esc(hintText)}`;
      this.el.controlsHint.classList.remove('hidden');
    }
  }

  // ---------------------------------------------------------------------
  // World markers
  // ---------------------------------------------------------------------
  buildMarkers() {
    for (const el of this.markerEls.values()) el.remove();
    this.markerEls.clear();
    for (const item of this.game.world.interactables) {
      if (item.secret) continue;
      const el = document.createElement('div');
      el.className = `world-marker kind-${item.kind} hidden`;
      el.dataset.id = item.id;
      const label = item.isPickup ? item.def.name : item.title;
      const color = item.isPickup ? (item.kind === 'dino' ? item.def.accent : item.def.color) : null;
      if (color) el.style.setProperty('--marker-color', color);
      el.innerHTML = [
        `<span class="wm-icon">${item.icon}</span>`,
        `<span class="wm-label">${esc(label)}</span>`,
        item.kind === 'speaker' ? '<span class="wm-heal">+</span>' : '',
      ].join('');
      this.markerEls.set(item.id, el);
      this.el.worldMarkers.appendChild(el);
    }
  }

  markerThreshold(item) {
    if (item.kind === 'bottle') return 11;
    if (item.kind === 'part') return 16;
    if (item.kind === 'cow') return 14;
    if (item.kind === 'dino') return 15;
    if (item.kind === 'bandana') return 16;
    if (item.kind === 'football') return 43;
    if (item.kind === 'speaker') return 46;
    if (item.kind === 'bike') return 35;
    return 35;
  }

  markerDone(item) {
    const p = this.game.progress;
    if (item.isPickup) return false;
    if (item.kind === 'football') return p.football.done;
    if (item.kind === 'bike') return p.bike.done;
    if (item.kind === 'board') return p.chess && p.domino;
    if (item.kind === 'lego') return p.lego;
    if (item.kind === 'hq') return p.hqSeen;
    if (item.kind === 'window') return p.windowGame.done;
    if (item.kind === 'gopnik') return p.gopnik.done;
    if (item.kind === 'vasya') return p.bottles.delivered >= 6;
    if (item.kind === 'bugs') return p.bugHunt.done;
    if (item.kind === 'seryozha') return p.seryozha.rides > 0;
    if (item.kind === 'safe') return p.seryozha.safeOpen;
    if (item.kind === 'car') return p.seryozha.rides > 0;
    if (item.kind === 'derby') return p.derby.done;
    if (item.kind === 'contra') return p.contra.done;
    if (item.kind === 'bean-yard') return Boolean(p.beanstalk?.done);
    return false;
  }

  updateMarkers(camera, leaderPos, visible) {
    if (!this.el.worldMarkers) return;
    if (!visible) {
      if (this.cache.markersVisible !== false) {
        this.cache.markersVisible = false;
        for (const el of this.markerEls.values()) el.classList.add('hidden');
      }
      return;
    }
    this.cache.markersVisible = true;
    const w = window.innerWidth;
    const h = window.innerHeight;
    const candidates = [];
    for (const item of this.game.world.interactables) {
      const el = this.markerEls.get(item.id);
      if (!el) continue;
      let show = true;
      if (item.isPickup && item.collected) show = false;
      if (item.active === false) show = false;
      const dx = leaderPos.x - item.pos.x;
      const dz = leaderPos.z - item.pos.z;
      const dist = Math.hypot(dx, dz);
      if (show && dist > this.markerThreshold(item)) show = false;
      let px = 0;
      let py = 0;
      if (show) {
        this._proj.copy(item.markerPos).project(camera);
        if (this._proj.z > 1 || this._proj.z < -1 || Math.abs(this._proj.x) > 1.02 || Math.abs(this._proj.y) > 1.02) {
          show = false;
        } else {
          px = (this._proj.x * 0.5 + 0.5) * w;
          py = (-this._proj.y * 0.5 + 0.5) * h;
        }
      }
      if (show) candidates.push({ item, el, px, py, dist });
    }
    // nearest markers take priority; hide far ones that would overlap them on screen
    candidates.sort((a, b) => a.dist - b.dist);
    const placed = [];
    const shown = new Set();
    const gapX = w < 720 ? 108 : 144;
    const gapY = 30;
    for (const c of candidates) {
      let occupied = false;
      for (const p of placed) {
        if (Math.abs(c.px - p.px) < gapX && Math.abs(c.py - p.py) < gapY) {
          occupied = true;
          break;
        }
      }
      if (occupied) {
        c.el.classList.add('hidden');
        continue;
      }
      placed.push(c);
      shown.add(c.el);
      c.el.classList.remove('hidden');
      c.el.style.transform = `translate3d(${c.px.toFixed(1)}px, ${c.py.toFixed(1)}px, 0) translate(-50%, -100%) translateY(-10px)`;
      if (c.item.kind === 'speaker') {
        const sp = this.game.world.speakers[c.item.index];
        c.el.classList.toggle('cooling', !sp.healAvailable);
        c.el.classList.toggle('ready-heal', Boolean(sp.healAvailable));
      }
      c.el.classList.toggle('done', this.markerDone(c.item));
      c.el.classList.toggle('pickup', Boolean(c.item.isPickup));
    }
    for (const el of this.markerEls.values()) {
      if (!shown.has(el)) el.classList.add('hidden');
    }
  }

  // ---------------------------------------------------------------------
  // Minimap
  // ---------------------------------------------------------------------
  setupMap() {
    this.mapCtx.setTransform(2, 0, 0, 2, 0, 0);
    this.mapCtx.lineJoin = 'round';
  }

  tick(dt, time, sim) {
    if (this.game.state === 'playing' && !this.game.titlePose && time - this.lastMap > 0.075) {
      this.lastMap = time;
      this.drawMinimap(time);
    }
  }

  drawMinimap(time) {
    const g = this.game;
    const p = g.progress;
    const c = this.mapCtx;
    const W = this.mapW;
    const H = this.mapH;
    c.setTransform(2, 0, 0, 2, 0, 0);
    c.clearRect(0, 0, W, H);
    c.fillStyle = '#f1e8d6';
    c.fillRect(0, 0, W, H);
    // faint paper lines
    c.strokeStyle = 'rgba(57,68,55,0.045)';
    c.lineWidth = 1;
    for (let y = 5; y < H; y += 7) {
      c.beginPath();
      c.moveTo(0, y);
      c.lineTo(W, y);
      c.stroke();
    }
    const zTop = 86.5;
    const zBottom = -92.5;
    const top = 14;
    const bottom = 10;
    const sy = (H - top - bottom) / (zTop - zBottom);
    const sx = 3.12;
    const mx = (x) => W / 2 + x * sx;
    const my = (z) => top + (zTop - z) * sy;
    // green belt + fences
    c.fillStyle = '#d5dcc0';
    c.fillRect(mx(-10.9), my(85), 21.8 * sx, (85 - -88) * sy);
    c.strokeStyle = '#76906f';
    c.lineWidth = 1.2;
    for (const s of [-1, 1]) {
      c.beginPath();
      c.moveTo(mx(s * 10.88), my(84));
      c.lineTo(mx(s * 10.88), my(-84));
      c.stroke();
    }
    // road
    c.fillStyle = '#cdbea1';
    c.fillRect(mx(-4.35), my(86), 8.7 * sx, (86 + 95) * sy);
    c.strokeStyle = 'rgba(103,86,62,0.22)';
    c.lineWidth = 1;
    for (const x of [-2.6, 2.6]) {
      c.beginPath();
      c.moveTo(mx(x), my(86));
      c.lineTo(mx(x), my(-90));
      c.stroke();
    }
    // house blocks
    for (const h of HOUSE_DEFS) {
      const xa = mx(h.side * 16.1 - 2.9);
      const xb = mx(h.side * 16.1 + 2.9);
      const x = Math.min(xa, xb);
      const w = Math.abs(xb - xa);
      const y = my(h.z + h.w / 2);
      const hh = Math.max(3, (h.w * sy));
      c.fillStyle = h.color;
      c.globalAlpha = 0.9;
      c.fillRect(x, y, w, hh);
      c.globalAlpha = 1;
      c.strokeStyle = '#635c4a';
      c.lineWidth = 0.8;
      c.strokeRect(x + 0.4, y + 0.4, w - 0.8, hh - 0.8);
      c.fillStyle = 'rgba(255,255,255,0.34)';
      c.fillRect(x + 0.8, y + 0.8, w - 1.6, 1.8);
      // gate tick
      c.fillStyle = '#f5edd8';
      c.fillRect(mx(h.side * 10.88) - 2.2, my(h.z) - 2.2, 4.4, 4.4);
    }
    // club block
    c.fillStyle = '#78856b';
    c.fillRect(mx(-8), my(-91.5), 16 * sx, 3.6 * sy);
    c.fillStyle = '#f5edd8';
    c.font = '800 6px "Manrope Variable", Arial, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('ДК', W / 2, my(-90.5));
    // trees as little green dots behind the fences
    const trees = [
      [12.95, 77.8], [-12.65, 64.2], [12.35, 58.2], [-12.12, 44.1], [12.7, 35.5], [-12.55, 12.5],
      [12.55, -14.2], [-12.65, -28.8], [12.8, -57.2], [-12.15, -51.7], [-12.45, -75], [-13.3, -84.8], [13.25, -84.3],
    ];
    c.fillStyle = 'rgba(88,121,78,0.62)';
    for (const [x, z] of trees) {
      c.beginPath();
      c.arc(mx(x), my(z), 2.2, 0, Math.PI * 2);
      c.fill();
    }
    // pickups
    for (const pk of g.world.pickups) {
      if (pk.collected) continue;
      const x = mx(pk.x);
      const y = my(pk.z);
      c.beginPath();
      if (pk.kind === 'dino') {
        c.fillStyle = pk.def.accent;
        c.moveTo(x, y - 2.6);
        c.lineTo(x + 2.4, y);
        c.lineTo(x, y + 2.6);
        c.lineTo(x - 2.4, y);
        c.closePath();
        c.fill();
        c.strokeStyle = '#3c3528';
        c.lineWidth = 0.7;
        c.stroke();
      } else {
        c.fillStyle = pk.def.color;
        c.arc(x, y, 2.5, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = '#332f27';
        c.lineWidth = 0.7;
        c.stroke();
      }
    }
    // station icons
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (const item of g.world.interactables) {
      if (item.isPickup) continue;
      const x = mx(item.pos.x);
      const y = my(item.pos.z);
      const done = this.markerDone(item);
      c.globalAlpha = done ? 0.55 : 1;
      c.fillStyle = 'rgba(255,250,238,0.92)';
      c.beginPath();
      c.arc(x, y, 6.2, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = '#5c5644';
      c.lineWidth = 0.8;
      c.stroke();
      c.font = '9px "Segoe UI Emoji", "Apple Color Emoji", Arial, sans-serif';
      c.fillText(item.icon, x, y + 0.6);
      c.globalAlpha = 1;
      if (item.kind === 'speaker') {
        const sp = g.world.speakers[item.index];
        c.fillStyle = sp.healAvailable ? '#4b9e66' : '#b4744f';
        c.beginPath();
        c.arc(x + 5.2, y - 5.2, 2.6, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = '#fff9e8';
        c.lineWidth = 0.8;
        c.stroke();
      }
    }
    // active bike gate
    if (g.race) {
      const def = g.race.defs[g.race.index];
      if (def) {
        const x = mx(def.x);
        const y = my(def.z);
        c.strokeStyle = '#e6a829';
        c.lineWidth = 2;
        c.beginPath();
        c.arc(x, y, 5 + Math.sin(time * 5) * 1.4, 0, Math.PI * 2);
        c.stroke();
      }
    }
    // followers
    for (const cObj of g.characters) {
      if (cObj.index === g.active) continue;
      c.beginPath();
      c.fillStyle = '#fff6dd';
      c.arc(mx(cObj._fx), my(cObj._fz), 2.25, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = '#3e392d';
      c.lineWidth = 1;
      c.stroke();
    }
    // leader arrow
    const L = g.leader;
    const ax = mx(L.pos.x);
    const ay = my(L.pos.z);
    const dxs = Math.sin(L.yaw) * sx;
    const dys = -Math.cos(L.yaw) * sy;
    const angle = Math.atan2(dys, dxs) + Math.PI / 2;
    c.save();
    c.translate(ax, ay);
    c.rotate(angle);
    c.beginPath();
    c.moveTo(0, -6.4);
    c.lineTo(4.6, 4.8);
    c.lineTo(0, 2.9);
    c.lineTo(-4.6, 4.8);
    c.closePath();
    c.fillStyle = '#f1b53d';
    c.fill();
    c.strokeStyle = '#2e2a22';
    c.lineWidth = 1.3;
    c.stroke();
    c.restore();
  }

  // ---------------------------------------------------------------------
  // Race banner
  // ---------------------------------------------------------------------
  updateRace(race) {
    if (!this.el.raceBanner) return;
    this.el.raceBanner.classList.remove('hidden');
    this.cache.lastRace = race;
    this.el.raceTime.textContent = formatTime(race.timeLeft);
    this.el.raceTime.classList.toggle('low', race.timeLeft <= 10);
    this.el.raceGates.textContent = `${Math.min(race.index + 1, race.total)} / ${race.total}`;
    this.el.raceDots.innerHTML = race.defs.map((_, i) => `<i class="${i < race.index ? 'done' : i === race.index ? 'current' : ''}"></i>`).join('');
  }

  stopRaceBanner() {
    this.el.raceBanner?.classList.add('hidden');
    this.cache.lastRace = null;
  }

  // ---------------------------------------------------------------------
  // Toasts & damage
  // ---------------------------------------------------------------------
  toast({ icon = '✦', title = '', text = '', kind = '' }) {
    if (!this.el.toastRoot) return;
    const el = document.createElement('div');
    el.className = `toast ${kind}`;
    el.innerHTML = [
      `<span class="toast-icon">${icon}</span>`,
      `<span class="toast-copy"><b>${esc(title)}</b><span>${esc(text)}</span></span>`,
    ].join('');
    this.el.toastRoot.appendChild(el);
    this.toastEls.push(el);
    while (this.toastEls.length > 4) {
      const old = this.toastEls.shift();
      old?.remove();
    }
    setTimeout(() => {
      el.classList.add('out');
      setTimeout(() => {
        el.remove();
        const idx = this.toastEls.indexOf(el);
        if (idx >= 0) this.toastEls.splice(idx, 1);
      }, 450);
    }, kind === 'goal' || kind === 'intro' ? 5200 : 4200);
  }

  flashDamage() {
    const app = this.el.app;
    app.classList.remove('is-hurt');
    void app.offsetWidth;
    app.classList.add('is-hurt');
    setTimeout(() => app.classList.remove('is-hurt'), 520);
  }

  // ---------------------------------------------------------------------
  // Overlays
  // ---------------------------------------------------------------------
  pushOverlay(el, onClose = null) {
    this.overlays.push({ el, onClose });
    this.el.overlayRoot.appendChild(el);
    document.body.classList.add('overlay-open');
    this.game.onOverlayChange();
  }

  closeTopOverlay() {
    const top = this.overlays.pop();
    if (!top) return;
    top.el.remove();
    try {
      top.onClose?.();
    } catch (err) {
      console.warn(err);
    }
    this.game.audio.sfx('click');
    if (this.overlays.length === 0) {
      document.body.classList.remove('overlay-open');
      this.game.onOverlayChange();
      this.updatePrompt(this.game.near || null);
    }
  }

  closeAllOverlays() {
    while (this.overlays.length) {
      const top = this.overlays.pop();
      top.el.remove();
    }
    document.body.classList.remove('overlay-open');
  }

  isBlocking() {
    return this.overlays.length > 0;
  }

  handleGlobalKey(e) {
    if (!this.overlays.length) return false;
    const top = this.overlays[this.overlays.length - 1];
    const kind = top.el.dataset.overlay;
    if (
      e.code === 'Escape' ||
      (e.code === 'KeyP' && kind === 'pause') ||
      (e.code === 'KeyJ' && kind === 'diary')
    ) {
      e.preventDefault();
      this.closeTopOverlay();
      return true;
    }
    return true;
  }

  makeOverlayLayer(name, innerHTML, { dismissible = true } = {}) {
    const layer = document.createElement('div');
    layer.className = `overlay-layer ${name}-layer`;
    layer.dataset.overlay = name;
    layer.dataset.dismissible = String(dismissible);
    layer.innerHTML = innerHTML;
    layer.addEventListener('pointerdown', (e) => {
      if (e.target === layer && dismissible) this.closeTopOverlay();
    });
    return layer;
  }

  openPause() {
    const g = this.game;
    if (g.state !== 'playing' || g.mini || this.overlays.length > 0) return;
    const rows = this.getGoalRows();
    const done = rows.reduce((s, r) => s + r.value, 0);
    const total = rows.reduce((s, r) => s + r.total, 0);
    const layer = this.makeOverlayLayer(
      'pause',
      [
        '<div class="overlay-card pause-card">',
        '  <div class="mini-kicker">пауза · ул. Луговая</div>',
        '  <h2 class="overlay-title">Передохнём?</h2>',
        '  <p class="overlay-lead">Пыль оседает, колонка ждёт, а лето никуда не убежит.</p>',
        '  <div class="pause-stats">',
        `    <div><b>${g.progress.vibe}</b><span>вайба</span></div>`,
        `    <div><b>${done} / ${total}</b><span>летних дел</span></div>`,
        `    <div><b>${formatTime(g.playTime)}</b><span>на Луговой</span></div>`,
        '  </div>',
        '  <div class="pause-layout">',
        '    <div class="pause-controls">',
        '      <h3>Как играть</h3>',
        '      <ul>',
        '        <li><span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></span><em>идти по улице</em></li>',
        '        <li><span><kbd>Shift</kbd></span><em>бежать</em></li>',
        '        <li><span><kbd>Пробел</kbd></span><em>прыгнуть через крапиву</em></li>',
        '        <li><span><kbd>E</kbd></span><em>действие: колонка, находка, стол…</em></li>',
        '        <li><span><kbd>1</kbd>–<kbd>4</kbd></span><em>сменить героя во главе отряда</em></li>',
        '        <li><span><kbd>Мышь</kbd> + <kbd>Колесо</kbd></span><em>вращать и приближать камеру</em></li>',
        '        <li><span><kbd>J</kbd> · <kbd>M</kbd> · <kbd>N</kbd></span><em>дневник · звук · следующая кассета</em></li>',
        '      </ul>',
        '    </div>',
        '    <div class="pause-notes">',
        '      <h3>Наш отряд</h3>',
        '      <ul class="crew-list">',
        '        <li><b>Вантей</b> (Леонардо) — светловолосый лидер-придумщик, меломан.</li>',
        '        <li><b>Юрец</b> (Рафаэль) — двоюродный брат Вантея, светловолосый и худенький, добрый шутник.</li>',
        '        <li><b>Тоха</b> (Микеланджело) — темноволосый молчун-добряк, сильный человек дела.</li>',
        '        <li><b>Колян</b> (Донателло) — рыжий мечтатель в очках, умный и сильный, любит музыку.</li>',
        '      </ul>',
        '      <p class="pause-small">Колонки лечат, крапива жжётся, прогресс сохраняется сам.</p>',
        '    </div>',
        '  </div>',
        '  <div class="pause-actions">',
        '    <button class="btn primary" type="button" data-ui="resume-pause">Продолжить прогулку <kbd>Esc</kbd></button>',
        '    <button class="btn ghost" type="button" data-ui="open-album">Фотоархив</button>',
        '    <button class="btn ghost" type="button" data-ui="open-diary">Дневник</button>',
        '    <button class="btn danger-soft" type="button" data-ui="reset-game">Начать заново</button>',
        '  </div>',
        '  <p class="pause-hint">«Начать заново» нужно нажать дважды — так мы точно ничего не сотрём случайно.</p>',
        '</div>',
      ].join('\n'),
    );
    this.pushOverlay(layer);
    g.audio.sfx('modal');
    setTimeout(() => layer.querySelector('[data-ui="resume-pause"]')?.focus({ preventScroll: true }), 40);
  }

  openAlbum() {
    if (this.overlays.some((o) => o.el.dataset.overlay === 'album')) return;
    const cards = ALBUM_PHOTOS.map(
      (ph, i) =>
        `<figure class="album-photo" style="--tilt:${[-2.4, 1.8, -1.1, 2.2][i]}deg">` +
        `<img src="${ph.src}" alt="${esc(ph.alt)}" loading="lazy" draggable="false">` +
        `<figcaption>${esc(ph.caption)}</figcaption>` +
        '</figure>',
    ).join('');
    const layer = this.makeOverlayLayer(
      'album',
      [
        '<div class="overlay-card album-card">',
        '  <button class="overlay-x" type="button" data-ui="close-overlay" aria-label="Закрыть фотоархив">×</button>',
        '  <div class="mini-kicker">личный архив · плёнка · Луга</div>',
        '  <h2 class="overlay-title">Наш фотоархив</h2>',
        '  <p class="overlay-lead">Четыре кадра, из-за которых хочется выйти во двор и позвать своих.</p>',
        `  <div class="album-grid">${cards}</div>`,
        '  <div class="album-footer"><span>ул. Луговая · лето · пока плёнка не кончилась</span><button class="btn primary" type="button" data-ui="close-overlay">Вернуться <kbd>Esc</kbd></button></div>',
        '</div>',
      ].join('\n'),
    );
    this.pushOverlay(layer);
    this.game.audio.sfx('click');
    setTimeout(() => layer.querySelector('.overlay-x')?.focus({ preventScroll: true }), 40);
  }

  openDiary() {
    const g = this.game;
    if (g.state !== 'playing' || g.mini) return;
    if (this.overlays.some((o) => o.el.dataset.overlay === 'diary')) return;
    const p = g.progress;
    const rows = this.getGoalRows();
    const done = rows.reduce((s, r) => s + r.value, 0);
    const total = rows.reduce((s, r) => s + r.total, 0);
    const goalHtml = rows
      .map((r) => {
        const complete = r.value >= r.total;
        return [
          `<li class="diary-goal ${complete ? 'done' : ''}">`,
          `  <span class="dg-icon">${r.icon}</span>`,
          `  <div class="dg-text"><b>${esc(r.label)}</b><small>${esc(r.hint)}</small></div>`,
          `  <span class="dg-count">${r.value}/${r.total}${complete ? ' ✓' : ''}</span>`,
          '</li>',
        ].join('');
      })
      .join('');
    const dinos = DINO_DEFS.map((d) => {
      const found = p.dinos.includes(`dino-${d.id}`);
      return [
        `<div class="diary-dino ${found ? 'found' : ''}" style="--dino:${d.color};--dino-accent:${d.accent}">`,
        `  <span class="diary-dino-icon">${found ? '🦕' : '?'}</span>`,
        `  <div><b>${esc(d.name)}</b><small>${found ? esc(d.latin) : esc(DINO_HINTS[d.id])}</small></div>`,
        '</div>',
      ].join('');
    }).join('');
    const bandanas = BANDANA_DEFS.map((b) => {
      const found = p.bandanas.includes(`bandana-${b.id}`);
      return [
        `<div class="diary-bandana ${found ? 'found' : ''}">`,
        `  <span class="mask-chip" style="--mask:${b.color}" aria-hidden="true"><i></i><i></i></span>`,
        `  <div><b>${esc(b.name)}</b><small>${found ? 'в коллекции · как у ' + esc(b.hero) : 'подсказка: ' + esc(b.hint)}</small></div>`,
        `  <span class="db-mark">${found ? '✓' : '?'}</span>`,
        '</div>',
      ].join('');
    }).join('');
    const layer = this.makeOverlayLayer(
      'diary',
      [
        '<div class="overlay-card diary-card">',
        '  <button class="overlay-x" type="button" data-ui="close-overlay" aria-label="Закрыть дневник">×</button>',
        '  <div class="diary-head">',
        '    <div>',
        '      <div class="mini-kicker">дневник · ул. Луговая · лето</div>',
        '      <h2 class="overlay-title">Дневник лета</h2>',
        '    </div>',
        `    <div class="diary-meta"><span><b>${p.vibe}</b> вайба</span><span><b>${done}/${total}</b> дел</span><span><b>${formatTime(g.playTime)}</b> в пути</span></div>`,
        '  </div>',
        '  <div class="diary-spread">',
        '    <section class="diary-page diary-left">',
        '      <h3>План на день</h3>',
        `      <ul class="diary-goals">${goalHtml}</ul>`,
        '      <h3>Дино-коллекция <em>собрано ' + p.dinos.length + ' из 8</em></h3>',
        `      <div class="diary-dinos">${dinos}</div>`,
        '    </section>',
        '    <section class="diary-page diary-right">',
        '      <h3>Банданы черепашек <em>найдено ' + p.bandanas.length + ' из 4</em></h3>',
        `      <div class="diary-bandanas">${bandanas}</div>`,
        '      <h3>Заметки на полях</h3>',
        '      <ul class="diary-notes">',
        '        <li><b>Колонка</b> лечит +35 и запускает кассету. Каждое попадание в такт — ещё +4 здоровья и +10 вайба.</li>',
        '        <li><b>Крапива</b> жжётся на −12. Прыгай через неё или держись ближе к середине дороги.</li>',
        '        <li><b>Велик</b>: 6 золотых ворот за 45 секунд. <kbd>E</kbd> — сесть или слезть.</li>',
        '        <li><b>Фигурки и банданы</b> видны на карте и подсвечиваются, когда ты рядом.</li>',
        '        <li>Прогресс сохраняется сам. Если нужно, можно начать заново из паузы.</li>',
        '      </ul>',
        '      <div class="diary-signature">— записано на коленке, у зелёного забора</div>',
        '    </section>',
        '  </div>',
        '  <div class="diary-footer"><button class="btn primary" type="button" data-ui="close-overlay">На Луговую <kbd>Esc</kbd></button></div>',
        '</div>',
      ].join('\n'),
    );
    this.pushOverlay(layer);
    g.audio.sfx('modal');
    setTimeout(() => layer.querySelector('.overlay-x')?.focus({ preventScroll: true }), 40);
  }

  openKO() {
    if (this.overlays.length > 0) return;
    const layer = this.makeOverlayLayer(
      'ko',
      [
        '<div class="overlay-card ko-card">',
        '  <div class="ko-icon">🌿</div>',
        '  <div class="mini-kicker">крапива · 1 : 0</div>',
        '  <h2 class="overlay-title">Совсем выдохся!</h2>',
        '  <p class="overlay-lead">Крапива — коварная штука. Не переживай: на Луговой тебя ждут колонки. Они подлечат и зарядят настроение.</p>',
        '  <div class="ko-tip"><b>Подсказка:</b> подойди к колонке и нажми <kbd>E</kbd>. Здоровье вернётся, а кассета заведётся.</div>',
        '  <div class="mini-actions"><button class="btn primary" type="button" data-ui="ko-go">Дойти до ближайшей колонки</button></div>',
        '</div>',
      ].join('\n'),
      { dismissible: false },
    );
    this.pushOverlay(layer);
    this.game.audio.sfx('modal');
    setTimeout(() => layer.querySelector('[data-ui="ko-go"]')?.focus({ preventScroll: true }), 40);
  }

  openFinale() {
    const g = this.game;
    if (this.overlays.some((o) => o.el.dataset.overlay === 'finale')) return;
    const confetti = Array.from({ length: 46 }, (_, i) => {
      const left = Math.round(Math.random() * 100);
      const delay = (Math.random() * 3.5).toFixed(2);
      const dur = (3.2 + Math.random() * 3.2).toFixed(2);
      const drift = (Math.random() * 160 - 80).toFixed(0);
      const rot = Math.round(Math.random() * 360);
      const col = CONFETTI_COLORS[i % CONFETTI_COLORS.length];
      return `<i style="left:${left}%;animation-delay:${delay}s;animation-duration:${dur}s;--drift:${drift}px;--rot:${rot}deg;--c:${col}"></i>`;
    }).join('');
    const layer = this.makeOverlayLayer(
      'finale',
      [
        `<div class="finale-confetti" aria-hidden="true">${confetti}</div>`,
        '<div class="overlay-card finale-card">',
        '  <div class="finale-stamp">41 / 41</div>',
        '  <div class="mini-kicker">улица Луговая · лето удалось</div>',
        '  <h2 class="finale-title">ЛЕТО<br><span>УДАЛОСЬ!</span></h2>',
        '  <p class="finale-lead">Четверо своих прошли Луговую вдоль и поперёк: забили гол, завели три колонки, оседлали велики, поставили мат, сложили домино и лего, собрали всех динозавриков, нашли четыре банданы, разбили окно камнями из теннисной ракетки, проучили гопников у ДК, сдали пустые бутылки дяде Васе за жвачки Dunkin, выжгли лупой десять жуков на старом пне, собрали для дяди Сережи самогонный аппарат, прокатились на его «Жигулях», на новом поле слева от ДК выиграли дерби у Бабурино, а в чаще у начала деревни пробились с отрядом сквозь грибы, пни и крапиву. Штаб в сборе — каникулы удались.</p>',
        '  <div class="finale-stats">',
        `    <div><b>${g.progress.vibe}</b><span>вайба</span></div>`,
        `    <div><b>${formatTime(g.playTime)}</b><span>в пути</span></div>`,
        '    <div><b>4 + 4</b><span>друга и банданы</span></div>',
        '    <div><b>8 / 8</b><span>динозавриков</span></div>',
        '  </div>',
        '  <div class="finale-photos">',
        '    <figure class="finale-photo f-left"><img src="./photos/lugovaya-1.jpg" alt="Фотография с Луговой" draggable="false"><figcaption>лето остаётся с тобой</figcaption></figure>',
        '    <figure class="finale-photo f-right"><img src="./photos/lugovaya-4.jpg" alt="Фотография с Луговой" draggable="false"><figcaption>на связи, Луга</figcaption></figure>',
        '  </div>',
        '  <div class="finale-actions">',
        '    <button class="btn primary" type="button" data-ui="finale-stay">Остаться на Луговой</button>',
        '    <button class="btn ghost" type="button" data-ui="finale-restart">Начать лето заново</button>',
        '  </div>',
        '</div>',
      ].join('\n'),
      { dismissible: false },
    );
    this.pushOverlay(layer);
    this.game.audio.sfx('win');
    setTimeout(() => layer.querySelector('[data-ui="finale-stay"]')?.focus({ preventScroll: true }), 60);
  }

  // ---------------------------------------------------------------------
  // Touch controls
  // ---------------------------------------------------------------------
  setupTouch() {
    const joy = this.el.joy;
    const knob = this.el.joyKnob;
    if (!joy || !knob) return;
    let activeId = null;
    const apply = (e) => {
      const r = joy.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const max = Math.min(r.width, r.height) * 0.34;
      let dx = (e.clientX - cx) / max;
      let dy = (e.clientY - cy) / max;
      const len = Math.hypot(dx, dy);
      if (len > 1) {
        dx /= len;
        dy /= len;
      }
      knob.style.transform = `translate(${dx * max}px, ${dy * max}px)`;
      this.game.setTouchMove(dx, dy);
    };
    joy.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      activeId = e.pointerId;
      try {
        joy.setPointerCapture(e.pointerId);
      } catch (err) {
        /* ignore */
      }
      apply(e);
    });
    joy.addEventListener('pointermove', (e) => {
      if (e.pointerId === activeId) apply(e);
    });
    const end = (e) => {
      if (e.pointerId !== activeId) return;
      activeId = null;
      knob.style.transform = 'translate(0px, 0px)';
      this.game.setTouchMove(0, 0);
    };
    joy.addEventListener('pointerup', end);
    joy.addEventListener('pointercancel', end);

    this.el.touchE?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.game.touchInteract();
    });
    this.el.touchJump?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.game.touchJump();
    });
    const sprintOn = (e) => {
      e.preventDefault();
      this.game.setTouchSprint(true);
      this.el.touchSprint.classList.add('active');
    };
    const sprintOff = () => {
      this.game.setTouchSprint(false);
      this.el.touchSprint.classList.remove('active');
    };
    this.el.touchSprint?.addEventListener('pointerdown', sprintOn);
    this.el.touchSprint?.addEventListener('pointerup', sprintOff);
    this.el.touchSprint?.addEventListener('pointercancel', sprintOff);
    this.el.touchSprint?.addEventListener('pointerleave', sprintOff);
  }
}
