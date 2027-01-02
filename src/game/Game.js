import * as THREE from 'three';
import { buildWorld } from './world.js';
import { createCharacters, makeBike, CHARACTER_DEFS } from './characters.js';
import { AudioEngine, TRACKS } from './audio.js';
import { UI } from './ui.js';
import { RhythmMini, FootballMini, BoardMini, LegoMini, HQMini, WindowMini, SashaMini, GopnikFightMini, VasyaMini, StumpMini } from './minigames.js';
import { SeryozhaDialog, SafeMini, DriveMini, SERYOZHA_CODE } from './seryozha.js';
import { DerbyMini } from './derby.js';
import { ContraMini } from './contra.js';
import { DinoBattlesMini } from './dinoBattles.js';
import { BeanstalkMini } from './beanstalk.js';
import { StarfallShow } from './starfall.js';
import { clamp, damp, dampAngle, G } from './utils.js';
import { softDotTexture as softDot } from './textures.js';

const SAVE_KEY = 'lugovaya-save-v3';
const TITLE_CAM = { x: 8.55, y: 3.65, z: 87.2 };
const TITLE_LOOK = { x: 1.05, y: 1.62, z: 73.3 };
// x, z, small extra yaw offset — characters posing for the title "photo"
const TITLE_SPOTS = [
  [2.75, 76.85, 0.06],
  [4.05, 75.35, -0.1],
  [4.35, 76.95, 0.08],
  [3.25, 74.75, -0.04],
];
const BIKE_GATES = [
  [-0.9, 28.0],
  [1.9, 17.0],
  [-0.7, 6.0],
  [-2.0, -6.5],
  [1.8, -18.5],
  [0.2, -30.5],
];

function defaultProgress() {
  return {
    health: 100,
    maxHealth: 100,
    vibe: 0,
    active: 0,
    football: { done: false, wins: 0 },
    speakers: [false, false, false],
    bike: { done: false, best: null },
    chess: false,
    domino: false,
    lego: false,
    dinos: [],
    bandanas: [],
    hqSeen: false,
    cowPetted: false,
    windowGame: { done: false, wins: 0 },
    gopnik: { done: false, wins: 0 },
    bottles: { collected: [], delivered: 0, handedNow: 0, gum: 0, rounds: 0 },
    bugHunt: { done: false, wins: 0, best: 0 },
    seryozha: { met: false, parts: [], codeGiven: false, safeOpen: false, rides: 0 },
    derby: { done: false, wins: 0 },
    contra: { done: false, wins: 0, best: 0 },
    beanstalk: { done: false, runs: 0, best: 0 },
    sashaPeeked: false,
    sashaSoaked: false,
    sashaWashes: 0,
    finaleSeen: false,
    playTime: 0,
    pos: null,
  };
}

export class Game {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.08, 480);
    this.world = buildWorld(this.scene, this.renderer);
    this.world.musicPlaying = false;
    this.musicSpeakerIndex = null;

    this.characters = createCharacters();
    for (const c of this.characters) this.scene.add(c.root);
    this.characters.forEach((c) => {
      c._fx = 0;
      c._fz = 0;
      c._fyaw = Math.PI;
      c._fspeed = 0;
    });

    // selection ring under the active teen
    this.selectRing = new THREE.Mesh(
      new THREE.RingGeometry(0.46, 0.57, 36),
      new THREE.MeshBasicMaterial({ color: '#ffe295', transparent: true, opacity: 0.78, side: THREE.DoubleSide, depthWrite: false }),
    );
    this.selectRing.rotation.x = -Math.PI / 2;
    this.selectRing.renderOrder = 2;
    this.selectRing.visible = false;
    this.scene.add(this.selectRing);

    // bike for the bike race
    this.activeBike = makeBike('#d9533a');
    this.activeBike.visible = false;
    this.scene.add(this.activeBike);

    // race gates group
    this.raceGroup = new THREE.Group();
    this.scene.add(this.raceGroup);
    this.raceGates = [];
    this.race = null;
    this.raceMatGold = new THREE.MeshStandardMaterial({
      color: '#ffd26e',
      roughness: 0.3,
      metalness: 0.25,
      emissive: '#efa82e',
      emissiveIntensity: 1.25,
    });
    this.raceMatCream = new THREE.MeshBasicMaterial({ color: '#fff1c7' });
    this.raceGlowTex = softDot();

    this.audio = new AudioEngine();
    this.audio.onTrackChange = () => this.ui?.updateAudioState();

    this.state = 'title';
    this.time = 0;
    this.playTime = 0;
    this.lastTs = performance.now();
    this.mini = null;
    this.starfall = null;
    this.pendingFinale = false;
    this.near = null;
    this.introShown = false;

    this.progress = defaultProgress();
    this.hasSave = false;
    this.loadProgress();
    this.hasSave = this.hasSave || Boolean(this.progress.pos) || this.progress.vibe > 0;
    this.active = clamp(Number(this.progress.active) || 0, 0, 3);

    this.leader = {
      pos: new THREE.Vector3(0, 0, 78.7),
      yaw: Math.PI,
      vx: 0,
      vz: 0,
      vy: 0,
      speed: 0,
      grounded: true,
    };
    this.trail = [];
    this.biking = false;
    this.invuln = 0;
    this.keys = new Set();
    this.pointer = { dragging: false, id: null, x: 0, y: 0, moved: 0 };
    this.touch = { x: 0, y: 0, sprint: false };
    this.cam = {
      yaw: 0,
      pitch: 0.29,
      dist: 7.7,
      fov: 50,
      look: new THREE.Vector3(),
      init: false,
    };
    this.titleT = 0;
    this.titlePose = true;

    this.ui = new UI(this);
    this.ui.buildMarkers();
    this.applyProgressToWorld();
    this.setupTitleState();
    this.ui.showTitle(this.hasSave);
    this.ui.refresh();
    this.ui.hideLoading();
    this.bindEvents();

    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
  }

  // ---------------------------------------------------------------------
  // Save / load
  // ---------------------------------------------------------------------
  loadProgress() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw);
      if (!data || data.v !== 3) return;
      const p = defaultProgress();
      p.health = clamp(Number(data.health) || 100, 1, 100);
      p.vibe = Math.max(0, Number(data.vibe) || 0);
      p.active = clamp(Number(data.active) || 0, 0, 3);
      p.football.done = Boolean(data.football?.done);
      p.football.wins = Number(data.football?.wins) || 0;
      p.speakers = Array.from({ length: 3 }, (_, i) => Boolean(data.speakers?.[i]));
      p.bike.done = Boolean(data.bike?.done);
      p.bike.best = typeof data.bike?.best === 'number' ? data.bike.best : null;
      p.chess = Boolean(data.chess);
      p.domino = Boolean(data.domino);
      p.lego = Boolean(data.lego);
      p.dinos = Array.isArray(data.dinos) ? data.dinos.filter((x) => typeof x === 'string') : [];
      p.bandanas = Array.isArray(data.bandanas) ? data.bandanas.filter((x) => typeof x === 'string') : [];
      p.hqSeen = Boolean(data.hqSeen);
      p.cowPetted = Boolean(data.cowPetted);
      p.windowGame.done = Boolean(data.windowGame?.done);
      p.windowGame.wins = Number(data.windowGame?.wins) || 0;
      p.gopnik.done = Boolean(data.gopnik?.done);
      p.gopnik.wins = Number(data.gopnik?.wins) || 0;
    p.bottles.collected = Array.isArray(data.bottles?.collected) ? [...new Set(data.bottles.collected.filter((x) => typeof x === 'string' && /^bottle-[0-5]$/.test(x)))] : [];
    p.bottles.delivered = clamp(Math.floor(Number(data.bottles?.delivered) || 0), 0, 6);
    // Old saves did not have per-round counters: handedNow was equal to delivered.
    const handedRaw = Number(data.bottles?.handedNow);
    p.bottles.handedNow = clamp(
      Number.isFinite(handedRaw) ? Math.floor(handedRaw) : Math.min(p.bottles.delivered, p.bottles.collected.length),
      0,
      p.bottles.collected.length,
    );
    p.bottles.gum = Math.max(0, Number(data.bottles?.gum) || 0);
    p.bottles.rounds = Math.max(0, Math.floor(Number(data.bottles?.rounds) || 0));
      p.bugHunt.done = Boolean(data.bugHunt?.done);
      p.bugHunt.wins = Math.max(0, Number(data.bugHunt?.wins) || 0);
      p.bugHunt.best = clamp(Number(data.bugHunt?.best) || 0, 0, 10);
      const sr = data.seryozha || {};
      p.seryozha.parts = Array.isArray(sr.parts) ? [...new Set(sr.parts.filter((x) => typeof x === 'string' && /^part-[0-3]$/.test(x)))] : [];
      p.seryozha.met = Boolean(sr.met) || p.seryozha.parts.length > 0 || Boolean(sr.codeGiven) || Boolean(sr.safeOpen) || Boolean(sr.rides);
      p.seryozha.codeGiven = Boolean(sr.codeGiven) && p.seryozha.parts.length === 4;
      p.seryozha.safeOpen = Boolean(sr.safeOpen) && p.seryozha.codeGiven;
      p.seryozha.rides = Math.max(0, Number(sr.rides) || 0);
      p.derby.done = Boolean(data.derby?.done);
      p.derby.wins = Math.max(0, Number(data.derby?.wins) || 0);
      p.contra.done = Boolean(data.contra?.done);
      p.contra.wins = Math.max(0, Number(data.contra?.wins) || 0);
      p.contra.best = Math.max(0, Number(data.contra?.best) || 0);
      p.beanstalk.done = Boolean(data.beanstalk?.done);
      p.beanstalk.runs = Math.max(0, Number(data.beanstalk?.runs) || 0);
      p.beanstalk.best = Math.max(0, Number(data.beanstalk?.best) || 0);
      p.sashaPeeked = Boolean(data.sashaPeeked);
      p.sashaSoaked = Boolean(data.sashaSoaked);
      p.sashaWashes = Number(data.sashaWashes) || 0;
      // Old saves did not know about the newer goals: let them celebrate the updated 22/22 finale.
      p.finaleSeen = Boolean(data.finaleSeen) && Boolean(data.windowGame?.done) && Boolean(data.gopnik?.done) && p.bottles.delivered >= 6 && p.bugHunt.done && p.seryozha.rides > 0 && p.derby.done && p.contra.done;
      p.playTime = Number(data.playTime) || 0;
      p.pos = data.pos && Number.isFinite(data.pos.x) && Number.isFinite(data.pos.z) ? data.pos : null;
      this.progress = p;
      this.playTime = p.playTime;
      this.hasSave = true;
    } catch (err) {
      console.warn('Не удалось загрузить сохранение', err);
    }
  }

  save() {
    try {
      this.progress.playTime = Math.round(this.playTime);
      if (this.state === 'playing' && !this.titlePose && this.leader) {
        this.progress.pos = { x: this.leader.pos.x, z: this.leader.pos.z, yaw: this.leader.yaw };
      }
      localStorage.setItem(SAVE_KEY, JSON.stringify({ v: 3, ...this.progress }));
      this.hasSave = true;
    } catch (err) {
      /* localStorage may be unavailable — the game still works */
    }
  }

  resetGame() {
    try {
      localStorage.removeItem(SAVE_KEY);
    } catch (err) {
      /* ignore */
    }
    window.location.reload();
  }

  applyProgressToWorld() {
    for (const p of this.world.pickups) {
      const collected = p.kind === 'dino' ? this.progress.dinos.includes(p.id) : this.progress.bandanas.includes(p.id);
      this.world.setPickupCollected(p.id, collected);
    }
    this.world.speakers.forEach((sp, i) => {
      sp.activated = Boolean(this.progress.speakers[i]);
      sp.playing = false;
      sp.healReadyAt = 0;
      sp.healAvailable = true;
    });
    this.world.windowTarget?.setDone(Boolean(this.progress.windowGame?.done));
    this.world.gopnik?.setDefeated(Boolean(this.progress.gopnik?.done));
    for (const b of this.world.bottles || []) this.world.setBottleCollected(b.id, this.progress.bottles.collected.includes(b.id));
    // A save made after the last Dunkin gum was spent starts a fresh bottle round.
    this.startNextBottleRound();
    if (this.world.vasya) {
      this.world.vasya.mode = 'idle';
      this.world.vasya.handT = 0;
    }
    if (this.world.sasha) {
      this.world.sasha.mode = 'idle';
      this.world.sasha.react = 0;
    }
    this.world.refreshParts?.(this.progress.seryozha.met, this.progress.seryozha.parts);
    this.world.safe?.setOpen(Boolean(this.progress.seryozha.safeOpen));
    if (this.world.seryozha) this.world.seryozha.mode = 'idle';
    this.world.musicPlaying = false;
    this.world.musicSpeakerIndex = null;
    this.musicSpeakerIndex = null;
  }

  // ---------------------------------------------------------------------
  // Title / start
  // ---------------------------------------------------------------------
  setupTitleState() {
    this.state = 'title';
    this.titlePose = true;
    this.titleT = 0;
    this.leader.pos.set(0, 0, 78.7);
    this.leader.yaw = Math.PI;
    this.leader.vx = this.leader.vz = this.leader.vy = 0;
    this.biking = false;
    this.cancelRace();
    this.activeBike.visible = false;
    this.selectRing.visible = false;
    this.characters.forEach((c, i) => {
      const [x, z, off] = TITLE_SPOTS[i % TITLE_SPOTS.length];
      c.root.position.set(x, 0, z);
      c.root.rotation.y = Math.atan2(TITLE_CAM.x - x, TITLE_CAM.z - z) + off;
      c.setActive(false);
    });
    if (this.world.cow) {
      this.world.cow.mode = 'idle';
      this.world.cow.happy = 0;
    }
    this.camera.position.set(TITLE_CAM.x, TITLE_CAM.y, TITLE_CAM.z);
    this.cam.look.set(TITLE_LOOK.x, TITLE_LOOK.y, TITLE_LOOK.z);
    this.camera.fov = 46;
    this.camera.updateProjectionMatrix();
    this.camera.lookAt(this.cam.look);
    this.cam.init = false;
  }

  startGame() {
    if (this.state === 'playing') return;
    this.audio.init();
    this.audio.resume();
    this.audio.startAmbient();
    this.ui.closeAllOverlays();
    this.state = 'playing';
    this.titlePose = false;
    this.ui.hideTitle();
    this.ui.showHUD();
    this.active = clamp(Number(this.progress.active) || 0, 0, this.characters.length - 1);
    this.characters.forEach((c, i) => c.setActive(i === this.active));
    let x = 0;
    let z = 78.7;
    let yaw = Math.PI;
    if (this.progress.pos) {
      x = clamp(this.progress.pos.x, this.world.bounds.minX + 0.5, this.world.bounds.maxX - 0.5);
      z = clamp(this.progress.pos.z, this.world.bounds.minZ + 0.5, this.world.bounds.maxZ - 0.5);
      yaw = Number.isFinite(this.progress.pos.yaw) ? this.progress.pos.yaw : Math.PI;
      this.leader.pos.set(x, 0, z);
      this.resolveCollisions(this.leader.pos, 0.36);
      x = this.leader.pos.x;
      z = this.leader.pos.z;
    }
    this.leader.pos.set(x, 0, z);
    this.leader.yaw = yaw;
    this.leader.vx = this.leader.vz = this.leader.vy = 0;
    this.leader.grounded = true;
    this.leader.speed = 0;
    this.cam.yaw = 0;
    this.cam.pitch = 0.29;
    this.cam.dist = 7.7;
    this.resetTrailAt(x, z, yaw);
    this.snapFollowers();
    this.snapCamera();
    this.near = null;
    this.invuln = 1.2;
    this.ui.refresh();
    this.ui.updateAudioState();
    this.ui.updatePrompt(null);
    this.audio.sfx('whoosh');
    if (!this.introShown) {
      this.introShown = true;
      this.ui.toast({
        icon: '🌿',
        title: 'Улица Луговая',
        text: 'Лето начинается. План на день — слева, герои переключаются клавишами 1–4.',
        kind: 'intro',
      });
    }
    this.save();
  }

  // ---------------------------------------------------------------------
  // Events
  // ---------------------------------------------------------------------
  bindEvents() {
    window.addEventListener('keydown', (e) => this.onKeyDown(e));
  window.addEventListener('keyup', (e) => {
    this.keys.delete(e.code);
    this.mini?.onKeyUp?.(e);
  });
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.endPointerDrag();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.keys.clear();
        this.endPointerDrag();
      }
      this.lastTs = performance.now();
    });
    window.addEventListener('resize', () => this.onResize());

    this.canvas.addEventListener('pointerdown', (e) => {
      if (this.state !== 'playing' || this.mini || this.ui.isBlocking()) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      this.pointer.dragging = true;
      this.pointer.id = e.pointerId;
      this.pointer.x = e.clientX;
      this.pointer.y = e.clientY;
      this.pointer.moved = 0;
      try {
        this.canvas.setPointerCapture(e.pointerId);
      } catch (err) {
        /* ignore */
      }
      this.canvas.classList.add('dragging');
    });
    this.canvas.addEventListener('pointermove', (e) => {
      if (!this.pointer.dragging || e.pointerId !== this.pointer.id) return;
      const dx = e.clientX - this.pointer.x;
      const dy = e.clientY - this.pointer.y;
      this.pointer.x = e.clientX;
      this.pointer.y = e.clientY;
      this.pointer.moved += Math.abs(dx) + Math.abs(dy);
      this.cam.yaw -= dx * 0.0046;
      this.cam.pitch = clamp(this.cam.pitch + dy * 0.0032, 0.08, 0.82);
    });
    const up = (e) => {
      if (e.pointerId === this.pointer.id) this.endPointerDrag();
    };
    this.canvas.addEventListener('pointerup', up);
    this.canvas.addEventListener('pointercancel', up);
    this.canvas.addEventListener(
      'wheel',
      (e) => {
        if (this.state !== 'playing' || this.mini || this.ui.isBlocking()) return;
        e.preventDefault();
        this.cam.dist = clamp(this.cam.dist + e.deltaY * 0.0028, 5.0, 11.2);
      },
      { passive: false },
    );
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  endPointerDrag() {
    if (!this.pointer.dragging) return;
    this.pointer.dragging = false;
    this.pointer.id = null;
    this.canvas.classList.remove('dragging');
  }

  onResize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  onOverlayChange() {
    this.keys.clear();
    this.endPointerDrag();
  }

  onKeyDown(e) {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    // UI overlays (pause, diary, album, finale) take priority
    if (this.ui.handleGlobalKey(e)) return;
    if (this.mini) {
      if (e.code === 'Escape') {
        e.preventDefault();
        this.closeMini();
        return;
      }
      this.mini.onKeyDown(e);
      return;
    }
    if (this.state !== 'playing' || this.ui.isBlocking()) return;
    const code = e.code;
    const moveCodes = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight'];
    if (moveCodes.includes(code)) {
      this.keys.add(code);
      if (code.startsWith('Arrow')) e.preventDefault();
      return;
    }
    if (code === 'Space') {
      e.preventDefault();
      if (!e.repeat) this.tryJump();
      return;
    }
    if (e.repeat) return;
    switch (code) {
      case 'KeyE':
        if (this.biking) this.toggleBike();
        else if (this.near) this.interact(this.near);
        break;
      case 'KeyF':
        if (this.biking) this.toggleBike();
        break;
      case 'Digit1':
      case 'Digit2':
      case 'Digit3':
      case 'Digit4':
        this.switchCharacter(Number(code.slice(-1)) - 1);
        break;
      case 'KeyJ':
        this.ui.openDiary();
        break;
      case 'Escape':
      case 'KeyP':
        this.ui.openPause();
        break;
      case 'KeyM':
        this.toggleAudio();
        break;
      case 'KeyN':
        this.cycleTrack();
        break;
      default:
        break;
    }
  }

  // ---------------------------------------------------------------------
  // Main loop
  // ---------------------------------------------------------------------
  loop(ts) {
    const rawDt = Math.min(0.05, Math.max(0.001, (ts - this.lastTs) / 1000 || 0.016));
    this.lastTs = ts;
    this.time += rawDt;
    this.update(rawDt);
    this.renderer.render(this.scene, this.camera);
    requestAnimationFrame(this.loop);
  }

  update(dt) {
    const blocking = this.ui.isBlocking();
    const sim = this.state === 'playing' && !this.mini && !blocking;
    if (this.state === 'title') {
      this.titleT += dt;
    }
    if (sim) {
      this.playTime += dt;
      this.progress.playTime = Math.round(this.playTime);
      this.invuln = Math.max(0, this.invuln - dt);
      this.updatePlayer(dt);
      this.updateRace(dt);
      this.updateInteractions();
    }
    if (this.mini) this.mini.update(dt);
    this.updateCharacters(dt, sim);
    this.updateCamera(dt);
    this.camera.updateMatrixWorld();
    if (this.starfall) {
      this.starfall.update(dt);
      if (this.starfall.done) {
        this.starfall.dispose();
        this.starfall = null;
      }
    }
    this.mini?.afterCamera?.(dt);
    this.audio.update(dt);
    this.world.musicPlaying = this.audio.musicPlaying;
    this.world.musicSpeakerIndex = this.musicSpeakerIndex;
    this.world.update(dt, this.time, this.state === 'title' ? null : this.leader.pos);
    this.ui.tick(dt, this.time, sim);
    this.ui.updateMarkers(this.camera, this.leader.pos, sim);
  }

  // ---------------------------------------------------------------------
  startStarfall(opts = {}) {
    if (this.starfall) this.starfall.dispose();
    this.starfall = new StarfallShow(this, opts);
    return this.starfall;
  }

  // ---------------------------------------------------------------------
  // Party movement
  // ---------------------------------------------------------------------
  sprinting() {
    return this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touch.sprint;
  }

  updatePlayer(dt) {
    const L = this.leader;
    let f = (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) - (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
    let r = (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) - (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0);
    f -= this.touch.y;
    r += this.touch.x;
    const mag = Math.hypot(f, r);
    if (mag > 1) {
      f /= mag;
      r /= mag;
    }
    const yaw = this.cam.yaw;
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    const rx = Math.cos(yaw);
    const rz = -Math.sin(yaw);
    const moveX = fx * f + rx * r;
    const moveZ = fz * f + rz * r;
    const input = Math.hypot(moveX, moveZ);
    let maxSpeed = 3.9;
    if (this.biking) maxSpeed = 10.8;
    else if (this.sprinting()) maxSpeed = 6.7;
    const desiredVX = input > 0.02 ? moveX * maxSpeed : 0;
    const desiredVZ = input > 0.02 ? moveZ * maxSpeed : 0;
    const accel = input > 0.02 ? (this.biking ? 7.5 : 11.5) : 13;
    L.vx = damp(L.vx, desiredVX, accel, dt);
    L.vz = damp(L.vz, desiredVZ, accel, dt);

    const oldX = L.pos.x;
    const oldZ = L.pos.z;
    L.pos.x += L.vx * dt;
    L.pos.z += L.vz * dt;
    this.resolveCollisions(L.pos, 0.36);

    // jump / gravity (never on the bike)
    if (!L.grounded) {
      L.vy -= 19 * dt;
      L.pos.y += L.vy * dt;
      if (L.pos.y <= 0) {
        L.pos.y = 0;
        L.vy = 0;
        L.grounded = true;
      }
    }
    L.speed = Math.hypot(L.pos.x - oldX, L.pos.z - oldZ) / Math.max(dt, 0.0001);
    if (L.speed > 0.35) {
      const ty = Math.atan2(L.vx, L.vz);
      if (Math.hypot(L.vx, L.vz) > 0.4) L.yaw = dampAngle(L.yaw, ty, 13, dt);
    }

    // record foot trail for the three friends walking behind
    if (this.trail.length === 0 || Math.hypot(L.pos.x - this.trail[0].x, L.pos.z - this.trail[0].z) >= 0.29) {
      this.trail.unshift({ x: L.pos.x, z: L.pos.z });
      if (this.trail.length > 70) this.trail.length = 70;
    }

    // nettles
    if (!this.biking && L.pos.y < 0.35 && this.invuln <= 0) {
      for (const n of this.world.nettles) {
        const dx = L.pos.x - n.x;
        const dz = L.pos.z - n.z;
        if (dx * dx + dz * dz < (n.r + 0.5) * (n.r + 0.5)) {
          this.hitNettle(n);
          break;
        }
      }
    }
  }

  resolveCollisions(pos, radius) {
    const b = this.world.bounds;
    for (let pass = 0; pass < 2; pass++) {
      for (const c of this.world.colliders) {
        if (c.type === 'circle') {
          const dx = pos.x - c.x;
          const dz = pos.z - c.z;
          const minD = c.r + radius;
          const d2 = dx * dx + dz * dz;
          if (d2 < minD * minD) {
            const d = Math.sqrt(d2);
            if (d < 0.0001) {
              pos.x = c.x + minD;
            } else {
              const push = (minD - d) / d;
              pos.x += dx * push;
              pos.z += dz * push;
            }
          }
        } else if (c.type === 'box') {
          const nx = clamp(pos.x, c.minX, c.maxX);
          const nz = clamp(pos.z, c.minZ, c.maxZ);
          let dx = pos.x - nx;
          let dz = pos.z - nz;
          const d2 = dx * dx + dz * dz;
          if (d2 < radius * radius) {
            if (d2 > 0.000001) {
              const d = Math.sqrt(d2);
              const push = (radius - d) / d;
              pos.x += dx * push;
              pos.z += dz * push;
            } else {
              // centre is inside the box — push out through the nearest edge
              const left = pos.x - c.minX + radius;
              const right = c.maxX - pos.x + radius;
              const top = pos.z - c.minZ + radius;
              const bottom = c.maxZ - pos.z + radius;
              const m = Math.min(left, right, top, bottom);
              if (m === left) pos.x -= left;
              else if (m === right) pos.x += right;
              else if (m === top) pos.z -= top;
              else pos.z += bottom;
            }
          }
        }
      }
      const pitchArea = this.world.pitchArea;
      if (pitchArea) {
        const inPitchRow = pos.z >= pitchArea.zMin && pos.z <= pitchArea.zMax;
        if (pos.x < b.minX && !inPitchRow) {
          pos.z = clamp(pos.z, pitchArea.zMin, pitchArea.zMax);
          pos.x = clamp(pos.x, pitchArea.minX, b.minX);
        } else {
          pos.x = clamp(pos.x, inPitchRow ? pitchArea.minX : b.minX, b.maxX);
          pos.z = clamp(pos.z, b.minZ, b.maxZ);
        }
      } else {
        pos.x = clamp(pos.x, b.minX, b.maxX);
        pos.z = clamp(pos.z, b.minZ, b.maxZ);
      }
    }
  }

  tryJump() {
    if (this.state !== 'playing' || this.mini || this.ui.isBlocking() || this.biking) return;
    if (this.leader.grounded) {
      this.leader.vy = 6.3;
      this.leader.grounded = false;
      this.audio.sfx('jump');
    }
  }

  hitNettle(n) {
    if (this.invuln > 0 || this.state !== 'playing') return;
    const L = this.leader;
    this.progress.health = Math.max(0, this.progress.health - 12);
    this.invuln = 1.55;
    const dx = L.pos.x - n.x;
    const dz = L.pos.z - n.z;
    const d = Math.hypot(dx, dz) || 1;
    L.vx += (dx / d) * 5.2;
    L.vz += (dz / d) * 5.2;
    this.audio.sfx('hurt');
    this.ui.flashDamage();
    this.ui.toast({ icon: '🌿', title: 'Крапива!', text: '−12 здоровья · подлечись у колонки', kind: 'warn' });
    this.ui.refresh();
    if (this.progress.health <= 0) {
      this.progress.health = 20;
      this.invuln = 6;
      this.ui.refresh();
      this.ui.openKO();
    }
    this.save();
  }

  teleportToNearestSpeaker() {
    let best = null;
    let bd = Infinity;
    for (const sp of this.world.speakers) {
      const d = Math.hypot(sp.x - this.leader.pos.x, sp.z - this.leader.pos.z);
      if (d < bd) {
        bd = d;
        best = sp;
      }
    }
    const sp = best || this.world.speakers[0];
    const towardRoad = sp.side < 0 ? 2.9 : -2.9;
    const L = this.leader;
    L.pos.set(sp.x + towardRoad, 0, sp.z);
    L.yaw = sp.side < 0 ? Math.PI / 2 : -Math.PI / 2;
    L.vx = L.vz = L.vy = 0;
    L.grounded = true;
    this.resolveCollisions(L.pos, 0.36);
    this.resetTrailAt(L.pos.x, L.pos.z, L.yaw);
    this.snapFollowers();
    this.cam.yaw = 0;
    this.snapCamera();
    this.invuln = 4;
    this.ui.toast({ icon: '📻', title: 'Вот и колонка', text: 'Нажми E — подлечись и включи кассету.', kind: 'intro' });
    this.save();
  }

  resetTrailAt(x, z, yaw) {
    const dx = Math.sin(yaw);
    const dz = Math.cos(yaw);
    this.trail = [];
    for (let i = 0; i < 62; i++) {
      this.trail.push({ x: x - dx * i * 0.29, z: z - dz * i * 0.29 });
    }
  }

  followerOrder() {
    return [0, 1, 2, 3].filter((i) => i !== this.active);
  }

  followTarget(k) {
    const idx = Math.min(this.trail.length - 1, 3 + k * 3);
    const p = this.trail[idx] || { x: this.leader.pos.x, z: this.leader.pos.z };
    const pNext = this.trail[Math.min(this.trail.length - 1, idx + 1)] || p;
    let dx = p.x - pNext.x;
    let dz = p.z - pNext.z;
    const len = Math.hypot(dx, dz) || 1;
    dx /= len;
    dz /= len;
    const perpX = -dz;
    const perpZ = dx;
    const offset = k === 0 ? 0.58 : k === 1 ? -0.58 : 0.22;
    return {
      x: clamp(p.x + perpX * offset, this.world.bounds.minX + 0.3, this.world.bounds.maxX - 0.3),
      z: clamp(p.z + perpZ * offset, this.world.bounds.minZ + 0.3, this.world.bounds.maxZ - 0.3),
    };
  }

  snapFollowers() {
    this.followerOrder().forEach((ci, k) => {
      const c = this.characters[ci];
      const t = this.followTarget(k);
      c._fx = t.x;
      c._fz = t.z;
      c._fyaw = this.leader.yaw;
      c._fspeed = 0;
      c.root.position.set(t.x, 0, t.z);
      c.root.rotation.y = t.ry ?? this.leader.yaw;
    });
  }

  switchCharacter(index) {
    if (this.state !== 'playing' || this.mini || this.ui.isBlocking() || this.biking) return;
    if (index === this.active || index < 0 || index > 3) return;
    const prevActive = this.characters[this.active];
    prevActive._fx = this.leader.pos.x;
    prevActive._fz = this.leader.pos.z;
    prevActive._fyaw = this.leader.yaw;
    prevActive._fspeed = 0;
    this.active = index;
    this.progress.active = index;
    this.characters.forEach((c, i) => c.setActive(i === index));
    this.audio.sfx('whoosh');
    this.characters[index].celebrate(0.7);
    this.ui.refresh();
    this.save();
  }

  // ---------------------------------------------------------------------
  // Character updates
  // ---------------------------------------------------------------------
  updateCharacters(dt, sim) {
    const active = this.characters[this.active];
    if (this.titlePose) {
      for (const c of this.characters) {
        c.update(dt, { speed: 0, moving: false });
      }
      this.selectRing.visible = false;
      this.activeBike.visible = false;
      return;
    }
    const L = this.leader;
    active.root.position.set(L.pos.x, L.pos.y, L.pos.z);
    active.root.rotation.y = L.yaw;
    const activeSpeed = sim ? L.speed : 0;
    const grooving =
      this.audio.musicPlaying &&
      this.state === 'playing' &&
      !this.biking &&
      !this.mini &&
      !this.ui.isBlocking() &&
      activeSpeed < 0.25;
    if (grooving) this.characters.forEach((c) => c.celebrate(0.32));

    active.update(dt, {
      speed: activeSpeed,
      moving: activeSpeed > 0.25,
      riding: this.biking,
      airborne: !L.grounded,
    });

    // followers
    this.followerOrder().forEach((ci, k) => {
      const c = this.characters[ci];
      if (sim) {
        const t = this.followTarget(k);
        const dx = t.x - c._fx;
        const dz = t.z - c._fz;
        const dist = Math.hypot(dx, dz);
        if (dist > 7.5) {
          c._fx = t.x;
          c._fz = t.z;
        } else if (dist > 0.03) {
          const maxF = this.biking ? 9.6 : 6.2;
          const step = Math.min(dist, Math.min(maxF, 2.2 + dist * 3.4) * dt);
          c._fx += (dx / dist) * step;
          c._fz += (dz / dist) * step;
          const targetYaw = Math.atan2(dx, dz);
          c._fyaw = dampAngle(c._fyaw, targetYaw, 9, dt);
        } else if (dist <= 4.5) {
          const ly = Math.atan2(this.leader.pos.x - c._fx, this.leader.pos.z - c._fz);
          c._fyaw = dampAngle(c._fyaw, ly, 4, dt);
        }
        c._fspeed = damp(c._fspeed, dist > 0.1 && sim ? Math.min(6.2, Math.hypot(dx, dz) * 2.8 + 0.2) : 0, 7, dt);
      } else {
        c._fspeed = damp(c._fspeed, 0, 9, dt);
      }
      c.root.position.set(c._fx, 0, c._fz);
      c.root.rotation.y = c._fyaw;
      c.update(dt, { speed: sim ? c._fspeed : 0, moving: sim && c._fspeed > 0.25, riding: false, airborne: false });
    });

    // selection ring
    this.selectRing.visible = this.state === 'playing' && !['football', 'vasya', 'bugs', 'seryozha', 'safe', 'car', 'derby', 'contra', 'hq', 'dino-battles', 'beanstalk'].includes(this.mini?.name);
    if (this.selectRing.visible) {
      this.selectRing.position.set(L.pos.x, L.pos.y + 0.045, L.pos.z);
      this.selectRing.rotation.z = this.time * 0.35;
      this.selectRing.material.opacity = 0.62 + Math.sin(this.time * 3.2) * 0.14;
      const s = 1 + Math.sin(this.time * 3.2) * 0.04;
      this.selectRing.scale.set(s, s, 1);
    }

    // active bike
    this.activeBike.visible = this.biking;
    if (this.biking) {
      this.activeBike.position.set(L.pos.x, L.pos.y + 0.012, L.pos.z);
      this.activeBike.rotation.y = L.yaw;
      const roll = (sim ? activeSpeed : 0) * dt / 0.31;
      for (const w of this.activeBike.userData.wheels) w.rotation.x += roll;
      this.activeBike.userData.crank.rotation.x -= roll * 0.55;
    }
  }

  // ---------------------------------------------------------------------
  // Camera
  // ---------------------------------------------------------------------
  computeFollowCamera() {
    const L = this.leader;
    const yaw = this.cam.yaw;
    const pitch = this.cam.pitch;
    const dist = this.cam.dist + (this.biking ? 0.75 : 0);
    const tx = L.pos.x;
    const ty = L.pos.y + 1.35 + (this.biking ? 0.12 : 0);
    const tz = L.pos.z;
    const b = this.world.bounds;
    let px = tx + Math.sin(yaw) * Math.cos(pitch) * dist;
    let py = ty + Math.sin(pitch) * dist + 0.2;
    let pz = tz + Math.cos(yaw) * Math.cos(pitch) * dist;
    const pitchArea = this.world.pitchArea;
    const nearPitch = pitchArea && this.leader.pos.x < -8.2 && this.leader.pos.z > pitchArea.zMin - 3.0 && this.leader.pos.z < pitchArea.zMax + 1.4;
    px = clamp(px, nearPitch ? pitchArea.minX + 0.4 : -10.0, 10.0);
    pz = clamp(pz, b.minZ - 2.2, b.maxZ + 4.6);
    py = Math.max(0.9, py);
    const lookX = tx - Math.sin(yaw) * 0.32;
    const lookY = ty + 0.08;
    const lookZ = tz - Math.cos(yaw) * 0.32;
    const targetFov = this.biking ? 55 : (this.sprinting() && L.speed > 4.4 ? 52.5 : 49.5);
    return { pos: new THREE.Vector3(px, py, pz), look: new THREE.Vector3(lookX, lookY, lookZ), fov: targetFov };
  }

  snapCamera() {
    const d = this.computeFollowCamera();
    this.cam.init = true;
    this.cam.look.copy(d.look);
    this.cam.fov = d.fov;
    this.camera.position.copy(d.pos);
    this.camera.fov = d.fov;
    this.camera.updateProjectionMatrix();
    this.camera.lookAt(this.cam.look);
  }

  updateCamera(dt) {
    if (this.state === 'title') {
      const t = this.titleT;
      const px = TITLE_CAM.x + Math.sin(t * 0.11) * 0.5;
      const py = TITLE_CAM.y + Math.sin(t * 0.17) * 0.12;
      const pz = TITLE_CAM.z + Math.cos(t * 0.1) * 0.3;
      const k = 1 - Math.exp(-1.5 * dt);
      this.camera.position.x += (px - this.camera.position.x) * k;
      this.camera.position.y += (py - this.camera.position.y) * k;
      this.camera.position.z += (pz - this.camera.position.z) * k;
      this.cam.look.x += (TITLE_LOOK.x - this.cam.look.x) * k;
      this.cam.look.y += (TITLE_LOOK.y - this.cam.look.y) * k;
      this.cam.look.z += (TITLE_LOOK.z - this.cam.look.z) * k;
      this.camera.fov = 46;
      this.camera.updateProjectionMatrix();
      this.camera.lookAt(this.cam.look);
      return;
    }
    let d;
    const mc = this.mini?.getCamera?.();
    if (mc) {
      d = { pos: mc.pos, look: mc.target, fov: mc.fov || 49 };
    } else {
      d = this.computeFollowCamera();
    }
    if (!this.cam.init) {
      this.cam.init = true;
      this.cam.look.copy(d.look);
      this.cam.fov = d.fov;
      this.camera.position.copy(d.pos);
    } else {
      const kp = 1 - Math.exp(-(mc ? 5.5 : 7.0) * dt);
      const kl = 1 - Math.exp(-9 * dt);
      this.camera.position.lerp(d.pos, kp);
      this.cam.look.lerp(d.look, kl);
      this.cam.fov = damp(this.cam.fov, d.fov, 4, dt);
    }
    this.camera.fov = this.cam.fov;
    this.camera.updateProjectionMatrix();
    this.camera.lookAt(this.cam.look);
    if (mc?.roll) this.camera.rotateZ(mc.roll);
  }

  // ---------------------------------------------------------------------
  // Interactions
  // ---------------------------------------------------------------------
  updateInteractions() {
    if (this.biking) {
      this.setNear(null);
      return;
    }
    if (this.mini || this.state !== 'playing') {
      this.setNear(null);
      return;
    }
    let best = null;
    let bestScore = Infinity;
    for (const item of this.world.interactables) {
      if (item.isPickup && item.collected) continue;
      if (item.active === false) continue;
      if (item.kind === 'hq' && this.progress.hqSeen) {
        // still visitable, but a little lower priority than fresh finds
      }
      const dx = this.leader.pos.x - item.pos.x;
      const dz = this.leader.pos.z - item.pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist <= item.radius) {
        const score = dist / item.radius;
        if (score < bestScore) {
          bestScore = score;
          best = item;
        }
      }
    }
    this.setNear(best);
  }

  setNear(item) {
    const changed = (item?.id || null) !== (this.near?.id || null);
    this.near = item;
    if (changed) this.ui.updatePrompt(item);
    else if (!changed && item && item.kind === 'speaker') {
      // heal readiness may change while standing next to a speaker
      this.ui.updatePrompt(item);
    }
  }

  interact(item) {
    if (!item || this.mini || this.state !== 'playing' || this.ui.isBlocking()) return;
    switch (item.kind) {
      case 'speaker':
        this.useSpeaker(item.index);
        break;
      case 'football':
        this.openFootball();
        break;
      case 'bike':
        this.toggleBike();
        break;
      case 'board':
        this.startMini(new BoardMini(this));
        break;
      case 'lego':
        this.startMini(new LegoMini(this));
        break;
    case 'hq':
      this.startMini(new HQMini(this));
      break;
    case 'dino-bench': {
      const n = this.progress.dinos?.length || 0;
      if (n >= 8) {
        this.startMini(new DinoBattlesMini(this));
      } else {
        this.audio.sfx('tick');
        this.ui.toast({
          icon: '🦖',
          title: 'Скамейка динозавровых боёв',
          text: `Собери всех динозавриков — ${n}/8. Потом садись на скамейку и устраивай бой!`,
        });
      }
      break;
    }
    case 'bean-yard':
      this.startMini(new BeanstalkMini(this));
      break;
      case 'cow':
        this.petCow();
        break;
      case 'window':
        this.startMini(new WindowMini(this));
        break;
      case 'peek':
        this.startMini(new SashaMini(this, { mode: 'peek' }));
        break;
      case 'hose':
        this.startMini(new SashaMini(this, { mode: 'hose' }));
        break;
    case 'gopnik':
      this.startMini(new GopnikFightMini(this));
      break;
    case 'dancer':
      this.danceForGum();
      break;
      case 'bottle':
        this.collectBottle(item);
        break;
      case 'vasya':
        this.talkToVasya();
        break;
      case 'bugs':
        this.startMini(new StumpMini(this));
        break;
      case 'seryozha':
        this.talkToSeryozha();
        break;
      case 'part':
        this.collectPart(item);
        break;
      case 'safe':
        this.openSafe();
        break;
      case 'car':
        this.enterCar();
        break;
      case 'derby':
        this.startMini(new DerbyMini(this));
        break;
      case 'contra':
        this.startMini(new ContraMini(this));
        break;
      case 'dino':
      case 'bandana':
        this.collectPickup(item);
        break;
      default:
        break;
    }
  }

  setNearAfterChange() {
    this.near = null;
    this.ui.updatePrompt(null);
  }

  useSpeaker(index) {
    const sp = this.world.speakers[index];
    if (!sp) return;
    // Being at the playing speaker: E switches its music off instead of restarting the rhythm.
    if (this.audio.musicPlaying && this.musicSpeakerIndex === index) {
      this.stopSpeakerMusic(index);
      this.ui.toast({ icon: '🔇', title: 'Музыка выключена', text: 'Слышно птиц и шорох ветра, а ребята больше не танцуют. Включить музыку снова — E у колонки.' });
      return;
    }
    const now = this.time;
    const wasActivated = sp.activated;
    const ready = now >= sp.healReadyAt || !wasActivated;
    sp.activated = true;
    sp.healReadyAt = now + 12;
    let healed = 0;
    if (ready) healed = this.heal(35);
    const first = !this.progress.speakers[index];
    this.progress.speakers[index] = true;
    this.addVibe(first ? 80 : 20);
    this.audio.init();
    this.audio.resume();
    this.musicSpeakerIndex = index;
    this.audio.startMusic(sp.trackIndex);
    this.world.musicPlaying = this.audio.musicPlaying;
    this.world.musicSpeakerIndex = index;
    this.characters.forEach((c) => c.celebrate(2.6));
    if (ready && healed > 0) {
      this.audio.sfx('heal');
      this.ui.toast({ icon: '❤️', title: `+${healed} здоровья`, text: 'Колонка подлечила. Теперь — в такт!' });
    } else if (!ready) {
      this.ui.toast({ icon: '📻', title: 'Колонка ещё остывает', text: 'Здоровье пополнится через несколько секунд. Музыка уже играет!' });
      this.audio.sfx('tick');
    } else {
      this.audio.sfx('heal');
      this.ui.toast({ icon: '📻', title: 'Колонка завелась!', text: 'Здоровье и так в порядке. Лови ритм!' });
    }
    this.ui.refresh();
    this.setNearAfterChange();
    this.startMini(new RhythmMini(this, { speakerIndex: index, trackIndex: sp.trackIndex, healed }));
    this.progressChanged();
    this.save();
  }

  stopSpeakerMusic(index = this.musicSpeakerIndex) {
    if (index === null || index === undefined) return false;
    this.audio.stopMusic();
    this.audio.sfx('click');
    this.musicSpeakerIndex = null;
    this.world.musicPlaying = false;
    this.world.musicSpeakerIndex = null;
    for (const sp of this.world.speakers) sp.playing = false;
    // The music is off — the squad stops dancing at once, leaving only birds and wind.
    for (const c of this.characters) c.danceTimer = 0;
    this.ui.refresh();
    this.save();
    return true;
  }

  collectPickup(p) {
    if (!p || p.collected) return;
    const kind = p.kind;
    this.world.setPickupCollected(p.id, true);
    let bonusText = '';
    let bonus = 0;
    let bonusTitle = '';
    if (kind === 'dino') {
      if (!this.progress.dinos.includes(p.id)) this.progress.dinos.push(p.id);
      this.addVibe(60);
      const n = this.progress.dinos.length;
    if (n === 8) {
      bonus = 150;
      bonusTitle = 'Дино-коллекция собрана!';
      bonusText = '+150 вайба бонусом · на скамейке справа у старта открылись «Динозавровые бои»!';
    }
      this.audio.sfx(n === 8 ? 'win' : 'pickup');
      this.ui.toast({
        icon: '🦕',
        title: `+ ${p.def.name}`,
        text: `${p.def.latin} · в коллекции ${n}/8${bonusText ? ' · ' + bonusText : ''}`,
      });
    } else {
      if (!this.progress.bandanas.includes(p.id)) this.progress.bandanas.push(p.id);
      this.addVibe(75);
      const n = this.progress.bandanas.length;
      if (n === 4) {
        bonus = 100;
        bonusTitle = 'Отряд черепашек в сборе!';
        bonusText = '+100 вайба бонусом';
      }
      this.audio.sfx(n === 4 ? 'win' : 'pickup');
      this.ui.toast({
        icon: '🎭',
        title: `${p.def.name} — в коллекции!`,
        text: `Как у ${p.def.hero} · ${n}/4${bonusText ? ' · ' + bonusText : ''}`,
      });
    }
    if (bonus > 0) {
      this.addVibe(bonus);
      setTimeout(() => {
        if (this.ui?.toast) this.ui.toast({ icon: kind === 'dino' ? '🏅' : '🐢', title: bonusTitle, text: bonusText, kind: 'goal' });
      }, 550);
    }
    this.characters.forEach((c) => c.celebrate(1.1));
    this.setNearAfterChange();
    this.progressChanged();
    this.save();
  }

  collectBottle(item) {
    if (!item || item.collected) return;
    const b = this.progress.bottles;
    if (b.collected.includes(item.id)) return;
    b.collected.push(item.id);
    this.world.setBottleCollected(item.id, true);
    this.addVibe(8);
    this.audio.sfx('clink');
    const found = b.collected.length;
    this.ui.toast({
      icon: '🍾',
      title: 'Пустая бутылка!',
      text: found >= 6 ? 'Все 6 бутылок собраны! Неси их дяде Васе к дому №14.' : `Собрано ${found} из 6. Дядя Вася ждёт у дома №14.`,
    });
    this.setNearAfterChange();
    this.progressChanged();
  }

  talkToVasya() {
    const b = this.progress.bottles;
    const held = Math.max(0, b.collected.length - (b.handedNow || 0));
    if (held > 0) {
      this.startMini(new VasyaMini(this));
      return;
    }
    this.audio.sfx('tick');
    if (b.delivered >= 6 && b.handedNow >= 6) {
      this.ui.toast({ icon: '🍬', title: 'Дядя Вася: «Спасибо, внучок!»', text: 'Вся тара уже сдана, жвачки Dunkin — у тебя.' });
    } else if (b.delivered >= 6) {
      this.ui.toast({ icon: '🍾', title: 'Дядя Вася ждёт новую тару', text: '«Шесть бутылок — шесть свежих жвачек Dunkin. Собирай по Луговой — обменяю!»' });
    } else {
      this.ui.toast({ icon: '♻️', title: 'Дядя Вася разводит руками', text: '«Бутылок нет — нет и жвачек Dunkin. Поищи по Луговой!»' });
    }
  }

  danceForGum() {
    const d = this.world.dancer;
    if (!d) return;
    const gum = this.progress.bottles.gum || 0;
    if (gum <= 0) {
      this.audio.sfx('tick');
      this.ui.toast({
        icon: '💃',
        title: 'Танцовщица: «Shake it, baby!»',
        text: '«Сначала принеси жвачку Dunkin — дядя Вася меняет их на пустые бутылки у дома №14».',
      });
      return;
    }
    const superShow = (this.progress.bottles.rounds || 0) > 0;
    this.progress.bottles.gum = gum - 1;
    d.super = superShow;
    d.reactMax = superShow ? 5.2 : 3.6;
    d.react = d.reactMax;
    d.dances = (d.dances || 0) + 1;
    this.audio.sfx('pop');
    this.characters.forEach((c) => c.celebrate(superShow ? 4.8 : 2.4));
    const restarted = this.startNextBottleRound();
    let text = superShow
      ? 'Супер-шоу за новую партию тары! Танцовщица из ДК зажигает в духе Duke Nukem 3D — отряд пустился в пляс, а жвачка Dunkin пошла в дело.'
      : 'Танцовщица из ДК зажигает ретро-шоу в духе Duke Nukem 3D! Отряд пустился в пляс, а жвачка Dunkin пошла в дело.';
    if (restarted) text += ' Жвачки закончились — шесть пустых бутылок снова спрятаны по Луговой: собирай новую партию!';
    this.ui.toast({
      icon: '💃',
      title: superShow ? 'SUPER SHOW · Shake it, baby!' : 'Shake it, baby!',
      text,
    });
    this.setNearAfterChange();
    this.progressChanged();
    this.save();
  }

  /** After the last Dunkin gum is spent (or loaded from such a save), the six bottles reappear. */
  startNextBottleRound() {
    const b = this.progress.bottles;
    if (!(b.delivered >= 6 && b.gum <= 0 && b.handedNow >= 6)) return false;
    b.collected = [];
    b.handedNow = 0;
    b.rounds = (b.rounds || 0) + 1;
    for (const bottle of this.world.bottles || []) this.world.setBottleCollected(bottle.id, false);
    return true;
  }

  talkToSeryozha() {
    const s = this.progress.seryozha;
    let mode;
    if (!s.met) mode = 'meet';
    else if (s.parts.length < 4) mode = 'collect';
    else if (!s.codeGiven) mode = 'code';
    else if (!s.safeOpen) mode = 'waitSafe';
    else if (s.rides <= 0) mode = 'ride';
    else mode = 'done';
    this.startMini(new SeryozhaDialog(this, mode));
  }

  onSeryozhaDialogDone(mode) {
    const s = this.progress.seryozha;
    if (mode === 'meet' && !s.met) {
      s.met = true;
      this.world.refreshParts(s.met, s.parts);
      this.addVibe(10);
      this.audio.sfx('pop');
      this.ui.toast({
        icon: '🍶',
        title: 'Задание от дяди Сережи',
        text: 'Найди 4 детали для самогонного аппарата: крышку с трубочкой, бак, горелку и медный змеевик.',
      });
    } else if (mode === 'code' && s.parts.length === 4 && !s.codeGiven) {
      s.codeGiven = true;
      this.addVibe(20);
      this.audio.sfx('pop');
      this.ui.toast({
        icon: '🔐',
        title: `Код от сейфа — ${SERYOZHA_CODE}`,
        text: `Сейф дяди Сережи стоит у дома №2, рядом с его машиной. Введи код: ${SERYOZHA_CODE}.`,
      });
    }
    this.setNearAfterChange();
    this.progressChanged();
    this.ui.refresh();
  }

  collectPart(item) {
    if (!item || item.kind !== 'part' || item.active === false) return;
    const s = this.progress.seryozha;
    if (!s.met || s.parts.includes(item.id)) return;
    s.parts.push(item.id);
    this.world.collectPart(item.id);
    this.addVibe(15);
    this.audio.sfx('clink');
    const n = s.parts.length;
    this.ui.toast({
      icon: '⚙️',
      title: `Деталь аппарата: ${item.def.name}`,
      text: n >= 4 ? 'Все 4 детали собраны! Возвращайся к дяде Сереже за кодом от сейфа.' : `Собрано ${n} из 4. Дядя Сережа ждёт на лавочке у дома №5.`,
    });
    this.setNearAfterChange();
    this.progressChanged();
    this.ui.refresh();
  }

  openSafe() {
    const s = this.progress.seryozha;
    if (!s.codeGiven) {
      this.audio.sfx('tick');
      this.ui.toast({ icon: '🔐', title: 'Сейф заперт', text: 'Дядя Сережа обещал код, когда принесу все четыре детали аппарата.' });
      return;
    }
    if (s.safeOpen) {
      this.audio.sfx('tick');
      this.ui.toast({ icon: '🔑', title: 'Сейф уже открыт', text: 'Ключи от машины дяди Сережи у тебя — можно прокатиться.' });
      return;
    }
    this.startMini(new SafeMini(this));
  }

  enterCar() {
    const s = this.progress.seryozha;
    if (!s.safeOpen) {
      this.audio.sfx('tick');
      this.ui.toast({ icon: '🚗', title: 'Машина заперта', text: 'Ключи от «Жигулей» лежат в сейфе у дома №2. Дядя Сережа даст код, когда соберёшь детали.' });
      return;
    }
    this.startMini(new DriveMini(this));
  }

  onSafeOpened() {
    const s = this.progress.seryozha;
    s.safeOpen = true;
    this.world.safe.setOpen(true);
    this.addVibe(30);
    this.audio.sfx('unlock');
    this.ui.toast({ icon: '🔑', title: 'Ключи от машины у тебя!', text: 'Сейф открыт. «Жигули» дяди Сережи стоят у дома №1 — садись и прокатись по Луговой.' });
    this.setNearAfterChange();
    this.progressChanged();
    this.ui.refresh();
  }

  onSeryozhaRideDone(first) {
    const s = this.progress.seryozha;
    s.rides = (s.rides || 0) + 1;
    this.addVibe(first ? 180 : 40);
    if (first) {
      this.ui.toast({ icon: '🚗', title: 'Прокатился по Луговой!', text: '+180 вайба · «Жигули» дяди Сережи отлично идут. Можно кататься дальше или выйти.' });
    }
    this.setNearAfterChange();
    this.progressChanged();
    this.ui.refresh();
  }

  petCow() {
    const cow = this.world.cow;
    if (!cow) return;
    cow.happy = 2.2;
    this.audio.sfx('moo');
    const first = !this.progress.cowPetted;
    this.progress.cowPetted = true;
    if (first) {
      this.addVibe(20);
      this.ui.toast({
        icon: '🐄',
        title: 'Зорька довольна!',
        text: '+20 вайба · только не стой у неё за спиной во время удара.',
      });
    } else {
      this.ui.toast({
        icon: '🐄',
        title: 'Зорька снова мычит',
        text: 'Кажется, она уже придумывает, как помешать следующему голу.',
      });
    }
    this.characters[this.active]?.celebrate(0.7);
    this.setNearAfterChange();
    this.progressChanged();
    this.save();
  }

  openFootball() {
    if (this.biking) return;
    const fb = this.world.football;
    const L = this.leader;
    L.pos.set(fb.goalX - 1.55, 0, 57.55);
    L.yaw = Math.atan2(fb.goalX - L.pos.x, fb.goalZ + 1.5 - L.pos.z);
    L.vx = L.vz = 0;
    L.grounded = true;
    if (this.world.cow) {
      this.world.cow.mode = 'calm';
      this.world.cow.happy = 0;
    }
    this.resetTrailAt(L.pos.x, L.pos.z, L.yaw);
    this.snapFollowers();
    this.setNearAfterChange();
    this.startMini(new FootballMini(this));
  }

  startMini(mini) {
    if (this.mini) return;
    this.mini = mini;
    document.getElementById('overlay-root').appendChild(mini.el);
    document.body.classList.add('mini-open');
    this.keys.clear();
    this.endPointerDrag();
    this.near = null;
    this.ui.updatePrompt(null);
  }

  openDinoBattlesFromHQ() {
    if (this.mini?.name !== 'hq') return false;
    const hq = this.mini;
    this.mini = null;
    try {
      hq.dispose?.();
    } catch {
      hq.el?.remove();
    }
    document.body.classList.remove('mini-open');
    this.startMini(new DinoBattlesMini(this));
    return true;
  }

  closeMini(mini = this.mini) {
    if (!mini || mini !== this.mini) return;
    try {
      mini.dispose?.();
    } catch (err) {
      console.warn('Ошибка при закрытии мини-игры', err);
      mini.el?.remove();
    }
    this.mini = null;
    document.body.classList.remove('mini-open');
    this.keys.clear();
    this.ui.updatePrompt(null);
    this.audio.sfx('click');
    this.ui.refresh();
    this.save();
    if (this.pendingFinale) this.maybeFinale();
  }

  // ---------------------------------------------------------------------
  // Progress helpers
  // ---------------------------------------------------------------------
  addVibe(n) {
    if (!n) return;
    this.progress.vibe = Math.max(0, (this.progress.vibe || 0) + n);
    this.ui.refresh();
  }

  heal(n) {
    const before = this.progress.health;
    this.progress.health = Math.min(this.progress.maxHealth, before + n);
    const delta = this.progress.health - before;
    if (delta > 0) this.ui.refresh();
    return delta;
  }

  totalDone() {
    const p = this.progress;
    return (
      (p.football.done ? 1 : 0) +
      p.speakers.filter(Boolean).length +
      (p.bike.done ? 1 : 0) +
      (p.chess ? 1 : 0) +
      (p.domino ? 1 : 0) +
      (p.lego ? 1 : 0) +
      (p.windowGame?.done ? 1 : 0) +
      (p.gopnik?.done ? 1 : 0) +
      Math.min(6, p.bottles?.delivered || 0) +
      (p.bugHunt?.done ? 10 : 0) +
      (p.seryozha?.rides > 0 ? 1 : 0) +
      (p.derby?.done ? 1 : 0) +
      (p.contra?.done ? 1 : 0) +
      Math.min(8, p.dinos.length) +
      Math.min(4, p.bandanas.length)
    );
  }

  progressChanged() {
    this.ui.refresh();
    this.save();
    if (this.state === 'playing') this.maybeFinale();
  }

  maybeFinale() {
    if (this.progress.finaleSeen || this.state !== 'playing') return;
    if (this.totalDone() < 41) return;
    if (this.mini || this.ui.isBlocking()) {
      this.pendingFinale = true;
      return;
    }
    this.pendingFinale = false;
    this.progress.finaleSeen = true;
    this.characters.forEach((c) => c.celebrate(6));
    this.audio.sfx('win');
    this.save();
    this.ui.openFinale();
  }

  // ---------------------------------------------------------------------
  // Audio controls
  // ---------------------------------------------------------------------
  toggleAudio() {
    if (!this.audio.ctx) this.audio.init();
    const muted = this.audio.toggleMute();
    this.ui.updateAudioState();
    if (!muted) this.audio.sfx('click');
  }

  cycleTrack() {
    if (!this.audio.ctx) this.audio.init();
    this.audio.resume();
    const next = (this.audio.currentTrack + 1) % TRACKS.length;
    this.audio.startMusic(next);
    if (this.state !== 'title') this.world.musicPlaying = this.audio.musicPlaying;
    this.ui.updateAudioState();
    this.audio.sfx('click');
  }

  // ---------------------------------------------------------------------
  // Bike race
  // ---------------------------------------------------------------------
  toggleBike() {
    if (this.state !== 'playing' || this.mini || this.ui.isBlocking()) return;
    if (this.biking) {
      if (this.race) this.cancelRace();
      this.biking = false;
      this.activeBike.visible = false;
      this.audio.sfx('tick');
      this.ui.refresh();
      this.save();
      return;
    }
    this.biking = true;
    this.leader.vx = 0;
    this.leader.vz = 0;
    this.leader.grounded = true;
    this.leader.pos.y = 0;
    this.cam.yaw = 0;
    this.setNearAfterChange();
    this.startRace();
    this.ui.refresh();
  }

  startRace() {
    this.clearRaceGates();
    this.race = {
      index: 0,
      total: BIKE_GATES.length,
      timeLeft: 45,
      elapsed: 0,
      defs: BIKE_GATES.map(([x, z]) => ({ x, z })),
    };
    BIKE_GATES.forEach(([x, z], i) => {
      const g = new THREE.Group();
      g.position.set(x, 2.12, z);
      const torus = new THREE.Mesh(G.torus(1.97, 0.12, 8, 36), this.raceMatGold);
      torus.castShadow = true;
      g.add(torus);
      const outer = new THREE.Mesh(G.torus(2.17, 0.035, 6, 36), this.raceMatCream);
      g.add(outer);
      const sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: this.raceGlowTex, color: '#ffd67d', transparent: true, opacity: 0.32, depthWrite: false }),
      );
      sprite.scale.set(4.2, 4.2, 1);
      sprite.position.z = -0.15;
      g.add(sprite);
      // little ribbons on the sides
      for (const side of [-1, 1]) {
        const ribbon = new THREE.Mesh(G.box(0.14, 0.5, 0.03), this.raceMatGold);
        ribbon.position.set(side * 2.05, -1.75, 0);
        g.add(ribbon);
      }
      g.visible = i === 0;
      this.raceGroup.add(g);
      this.raceGates.push(g);
    });
    this.ui.updateRace(this.race);
    this.audio.sfx('whistle');
    this.ui.toast({
      icon: '🚲',
      title: 'Велозаезд начался!',
      text: 'Проезжай через золотые ворота: 6 ворот за 45 секунд. E — слезть с велика.',
      kind: 'intro',
    });
  }

  clearRaceGates() {
    while (this.raceGroup.children.length) this.raceGroup.remove(this.raceGroup.children[0]);
    this.raceGates = [];
  }

  cancelRace() {
    this.clearRaceGates();
    this.race = null;
    if (this.ui) this.ui.stopRaceBanner();
  }

  updateRace(dt) {
    if (!this.race) return;
    const race = this.race;
    race.timeLeft -= dt;
    race.elapsed += dt;
    if (race.timeLeft <= 0) {
      this.failRace();
      return;
    }
    const gateObj = this.raceGates[race.index];
    if (gateObj) {
      gateObj.rotation.z = Math.sin(this.time * 1.3) * 0.05;
      const s = 1 + Math.sin(this.time * 3.6) * 0.03;
      gateObj.scale.set(s, s, 1);
    }
    const def = race.defs[race.index];
    const dx = this.leader.pos.x - def.x;
    const dz = this.leader.pos.z - def.z;
    if (dx * dx + dz * dz < 2.5 * 2.5) {
      this.addVibe(20);
      this.audio.sfx('bell');
      if (gateObj) gateObj.visible = false;
      race.index++;
      if (race.index >= race.total) {
        this.finishRace();
        return;
      }
      this.raceGates[race.index].visible = true;
      this.ui.updateRace(race);
    }
    this.ui.updateRace(race);
  }

  finishRace() {
    if (!this.race) return;
    const elapsed = this.race.elapsed;
    this.clearRaceGates();
    this.race = null;
    this.ui.stopRaceBanner();
    const first = !this.progress.bike.done;
    this.progress.bike.done = true;
    if (this.progress.bike.best == null || elapsed < this.progress.bike.best) this.progress.bike.best = elapsed;
    this.addVibe(first ? 250 : 60);
    this.audio.sfx('win');
    this.characters.forEach((c) => c.celebrate(2.2));
    this.ui.toast({
      icon: '🚲',
      title: first ? 'Велозаезд пройден!' : 'Ещё один круг почёта!',
      text: `6 ворот за ${elapsed.toFixed(1)} с · ${first ? '+250' : '+60'} вайба · E — слезть с велика`,
      kind: 'goal',
    });
    this.progressChanged();
    this.save();
  }

  failRace() {
    this.clearRaceGates();
    this.race = null;
    this.ui.stopRaceBanner();
    this.audio.sfx('lose');
    this.ui.toast({
      icon: '⏱️',
      title: 'Время вышло!',
      text: 'Ничего страшного — развернись и попробуй заезд ещё раз у велопарковки. E — слезть с велика.',
      kind: 'warn',
    });
  }

  // ---------------------------------------------------------------------
  // Touch controls
  // ---------------------------------------------------------------------
  setTouchMove(x, y) {
    this.touch.x = clamp(x, -1, 1);
    this.touch.y = clamp(y, -1, 1);
  }

  setTouchSprint(v) {
    this.touch.sprint = Boolean(v);
  }

  touchInteract() {
    if (this.biking) this.toggleBike();
    else if (this.near) this.interact(this.near);
  }

  touchJump() {
    this.tryJump();
  }
}
