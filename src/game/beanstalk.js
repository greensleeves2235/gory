import * as THREE from 'three';
import { MiniBase } from './minigames.js';
import { Character, CHARACTER_DEFS, stdMat } from './characters.js';
import { G, clamp } from './utils.js';
import { makeCanvas, grassTexture, softDotTexture } from './textures.js';
import { makeHouse, HOUSE_DEFS } from './world.js';

// «Бобовое древо» — an original sky-fantasy adventure in the yard of house #9.
// Three magic beans grow a beanstalk to a floating octagonal temple, where the
// player solves the Riddle of the Eight Winds for the Holy Grail and wakes the
// stone dragon for its tooth. The two relics answer the final riddle and begin
// the Golden Age of Lugovaya.
const TOP_Y = 30;
const CLIMB_TOP = 27.45;
const CLIMB_GRAVITY = 17;
const CLIMB_JUMP_V = 8.15;
const CLIMB_SPEED = 3.5;
const CLIMB_Z = 0.92;
const GROW_DUR = 4.6;
const YARD = { minX: -3.65, maxX: 3.65, minZ: -1.2, maxZ: 3.35 };
const BED = { x: 0, z: 0.35 };
const HERO_START = { x: 0, z: 2.9 };
const DOOR = { x: 0, z: 2.05 };
const GRAIL_POS = { x: -2.5, z: -1.8 };
const DRAGON_POS = { x: 2.45, z: -1.85 };
const ALTAR_POS = { x: 0, z: 0.35 };
const BEAN_SPOTS = [
  { x: -2.95, z: -0.35 },
  { x: 3.05, z: 2.2 },
  { x: -2.25, z: 2.5 },
];
const WINDS = [
  { icon: '☀️', name: 'Рассвет' },
  { icon: '🌊', name: 'Прилив' },
  { icon: '🍃', name: 'Ветер' },
  { icon: '❄️', name: 'Стужа' },
  { icon: '⚡', name: 'Гроза' },
  { icon: '🔥', name: 'Пламя' },
  { icon: '🌙', name: 'Тишина' },
  { icon: '🌾', name: 'Урожай' },
];
const GRAIL_SEQ = [0, 4, 6]; // Рассвет → Гроза → Тишина
const ECHO = [
  { icon: '💧', name: 'Капля', color: '#6fc8ff' },
  { icon: '🔥', name: 'Искра', color: '#ff9c62' },
  { icon: '🍃', name: 'Ветер', color: '#8cde8e' },
  { icon: '⭐', name: 'Звезда', color: '#ffe27a' },
];
const ECHO_SEQ = [2, 0, 3, 1]; // Ветер → Капля → Звезда → Искра
const RIDDLE = {
  question: 'Что сильнее времени и выше звёзд?',
  options: [
    { id: 'gold', label: 'Золото' },
    { id: 'sword', label: 'Меч' },
    { id: 'friendship', label: 'Дружба' },
    { id: 'glory', label: 'Слава' },
  ],
  correct: 'friendship',
};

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

function tube(parent, points, radius, mat, segs = 48, radial = 7) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, segs, radius, radial, false), mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function limb(parent, a, b, rTop, rBottom, mat) {
  const va = new THREE.Vector3(...a);
  const vb = new THREE.Vector3(...b);
  const dir = vb.clone().sub(va);
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBottom, dir.length(), 10), mat);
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

function ease(x) {
  const t = clamp(x, 0, 1);
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

export class BeanstalkMini extends MiniBase {
  constructor(game) {
    super(game, 'beanstalk');
    this.game = game;
    this.progress = game.progress;
    this.keys = new Set();
    this.t = 0;
    this.runTime = 0;
    this.shake = 0;
    this.phase = 'yard';
    this.modal = null;
    this.modalCloseAt = 0;
    this.beansFound = 0;
    this.beans = [];
    this._leaves = [];
    this._clouds = [];
    this._particles = [];
    this._ownMats = new Set();
    this._ownTex = new Set();
    this._flashT = 0;
    this._saved = null;
    this._saveSceneAndHide();
    this.stageRoot = new THREE.Group();
    this.stageRoot.name = 'beanstalk-stage';
    game.scene.add(this.stageRoot);
    this._buildLights();
    this.heroDef = game.characters[game.active]?.def || CHARACTER_DEFS[0];
    this.hero = new Character(this.heroDef, game.active || 0);
    this.stageRoot.add(this.hero.root);
    this._buildYard();
    this._buildStalk();
    this._buildSkyIsland();
    this._buildInterior();
    this._buildClouds();
    this.climbTop = CLIMB_TOP;
    this.growDur = GROW_DUR;
    this.grailSeq = [...GRAIL_SEQ];
    this.echoSeq = [...ECHO_SEQ];
    this.positions = { bed: BED, grail: GRAIL_POS, dragon: DRAGON_POS, altar: ALTAR_POS, door: DOOR };
    this._buildHud();
    this._bindDom();
    this._resetRun();
    this._snapCamera();
    this.game.audio.sfx('modal');
  }

  _saveSceneAndHide() {
    const g = this.game;
    const lights = [g.world.sun, g.world.hemi, g.world.fill].filter(Boolean);
    this._saved = {
      worldVisible: g.world.group.visible,
      chars: g.characters.map((c) => c.root.visible),
      background: g.scene.background,
      fog: g.scene.fog,
      lights: lights.map((l) => ({ l, visible: l.visible })),
    };
    g.world.group.visible = false;
    g.characters.forEach((c) => { c.root.visible = false; });
    g.scene.background = new THREE.Color('#8ccbea');
    g.scene.fog = new THREE.Fog('#d8ebf4', 30, 88);
    for (const l of lights) l.visible = false;
  }

  _buildLights() {
    this.hemi = new THREE.HemisphereLight('#dff3ff', '#728658', 1.25);
    this.stageRoot.add(this.hemi);
    this.sun = new THREE.DirectionalLight('#fff0cb', 2.5);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.camera.left = -7;
    this.sun.shadow.camera.right = 7;
    this.sun.shadow.camera.top = 8;
    this.sun.shadow.camera.bottom = -6;
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = 38;
    this.sun.shadow.bias = -0.0005;
    this.sun.shadow.normalBias = 0.04;
    this.sun.target.position.set(0, 1, 0.4);
    this.stageRoot.add(this.sun);
    this.stageRoot.add(this.sun.target);
    this.interiorLight = new THREE.PointLight('#ffd99d', 26, 22, 1.5);
    this.interiorLight.position.set(0, 4.4, -2.4);
    this.stageRoot.add(this.interiorLight);
    this.interiorLight.visible = false;
  }

  _setMood(mode) {
    const scene = this.game.scene;
    if (mode === 'temple' || mode === 'finale' || mode === 'ending') {
      const golden = mode === 'finale' || mode === 'ending';
      scene.background = new THREE.Color(golden ? '#f6e1ad' : '#bde4fb');
      scene.fog = new THREE.Fog(golden ? '#f9ebc4' : '#e6f4fd', 30, 82);
      this.hemi.intensity = 1.55;
      this.hemi.color.set(golden ? '#fff0bf' : '#fff8eb');
      this.hemi.groundColor.set(golden ? '#d5b781' : '#d3c2a4');
      this.sun.intensity = golden ? 2.35 : 2.15;
      this.sun.color.set(golden ? '#ffd996' : '#fff2da');
      this.interiorLight.visible = true;
      this.interiorLight.color.set(golden ? '#ffd18a' : '#ffe8c5');
      this.interiorLight.intensity = golden ? 23 : 17;
    } else {
      scene.background = new THREE.Color(mode === 'platform' ? '#78b8e8' : '#8ccbea');
      scene.fog = new THREE.Fog('#d8ebf4', 30, 88);
      this.hemi.intensity = 1.25;
      this.hemi.color.set('#dff3ff');
      this.hemi.groundColor.set('#728658');
      this.sun.intensity = 2.5;
      this.sun.color.set('#fff0cb');
      this.interiorLight.visible = false;
    }
  }

  _buildClouds() {
    this.cloudGroup = new THREE.Group();
    this.stageRoot.add(this.cloudGroup);
    const cloudMat = stdMat('#fffaf2', { rough: 1 });
    const specs = [
      [-4.4, 8.3, -8, 1.15], [5.2, 8.6, -10, 1.05], [-6.5, 13, -11, 1.45], [4.4, 15.5, -7, 1.25],
      [-4.6, 22, -6, 1.5], [5.0, 23.5, -9, 1.35], [-6.2, 27.2, -4, 1.7], [5.6, 28.8, -4, 1.55],
      [-3.4, 32.5, -10, 1.9], [4.2, 33.6, -11, 1.7], [0.2, 32.2, -9, 2.1], [-8.2, 31, -6, 1.45],
    ];
    specs.forEach(([x, y, z, s], i) => {
      const g = new THREE.Group();
      g.position.set(x, y, z);
      for (let j = 0; j < 5; j++) {
        const sx = (j - 2) * 0.55 + (j % 2 ? 0.15 : -0.1);
        const sy = j % 2 ? 0.08 : 0;
        add(g, G.sphere(0.52, 12, 8), cloudMat, sx, sy, (j % 2 ? -0.15 : 0.12), {
          scale: [1.1 + (j % 3) * 0.2, 0.58, 0.8 + (j % 2) * 0.2], cast: false, receive: false,
        });
      }
      g.scale.setScalar(s);
      this.cloudGroup.add(g);
      this._clouds.push({ g, baseX: x, phase: i * 1.3, amp: 0.25 + (i % 3) * 0.12 });
    });
  }

  _ownMat(m) {
    this._ownMats.add(m);
    return m;
  }

  _textTexture(w, h, draw) {
    const t = canvasTex(w, h, draw);
    this._ownTex.add(t);
    return t;
  }

  _buildYard() {
    const root = new THREE.Group();
    root.name = 'bean-yard';
    this.stageRoot.add(root);
    this.yardRoot = root;
    const grassMat = this._ownMat(new THREE.MeshStandardMaterial({ map: grassTexture(4), roughness: 1 }));
    grassMat.map.repeat.set(4, 3.4);
    this._ownTex.add(grassMat.map);
    add(root, G.plane(12.6, 10.2), grassMat, 0, -0.014, 0.35, { rx: -Math.PI / 2, cast: false, receive: true });
    const soil = stdMat('#4d3a2b', { rough: 1 });
    const gold = stdMat('#d4a64c', { rough: 0.42, metal: 0.35 });
    const wood = stdMat('#7d5836', { rough: 0.9 });
    const woodDark = stdMat('#513824', { rough: 0.95 });
    const green = stdMat('#50895a', { rough: 0.9 });

    // The real blue Lugovaya house #9 from the main game: same carved arch windows,
    // white trim, shingle roof, shutters, porch and house-number plaque. We have
    // simply walked round behind it into the vegetable garden.
    const houseDef = HOUSE_DEFS.find((h) => h.number === 9);
    const house = makeHouse(houseDef, 4);
    house.position.set(0, 0, -6.15);
    house.rotation.y = 0; // makeHouse turns left-side houses toward the street; face the garden
    root.add(house);
    this.house9 = house;
    this.houseDef = houseDef;

    // the painted fence from house #9 (blue pickets) around the garden
    const fenceMat = stdMat(houseDef.fence, { rough: 0.88 });
    const railMat = new THREE.Color(houseDef.fence).multiplyScalar(0.8);
    const railStd = stdMat(railMat, { rough: 0.92 });
    const fenceAt = (x, z, vertical) => {
      add(root, G.box(vertical ? 0.19 : 0.13, 0.9, vertical ? 0.13 : 0.085), fenceMat, x, 0.45, z);
      add(root, G.cyl(0.001, 0.105, 0.18, 4), fenceMat, x, 0.985, z, { ry: Math.PI / 4, cast: false });
    };
    for (let i = 0; i < 16; i++) {
      const z = -2.85 + i * 0.45;
      fenceAt(-5.28, z, true);
      fenceAt(5.28, z, true);
    }
    for (let i = 0; i < 10; i++) {
      const x = -5.03 + i * 0.41;
      fenceAt(x, 4.0, false);
      fenceAt(-x, 4.0, false);
    }
    for (const s of [-1, 1]) {
      add(root, G.box(0.13, 0.1, 6.85), railStd, s * 5.28, 0.55, 0.39);
      add(root, G.box(0.13, 0.1, 6.85), railStd, s * 5.28, 0.25, 0.39);
      add(root, G.box(3.95, 0.09, 0.11), railStd, s * 3.02, 0.5, 4.0);
      add(root, G.box(3.95, 0.09, 0.11), railStd, s * 3.02, 0.23, 4.0);
      add(root, G.box(0.22, 1.15, 0.22), wood, s * 1.0, 0.57, 4.0);
      add(root, G.sphere(0.14, 10, 8), gold, s * 1.0, 1.17, 4.0, { scale: [1, 1.08, 1] });
    }

    // stepping stones from the gate to the garden bed
    const stone = stdMat('#bcb6a7', { rough: 0.98 });
    for (let i = 0; i < 4; i++) add(root, G.cyl(0.3 + (i % 2) * 0.05, 0.32, 0.06, 8), stone, (i % 2 ? 0.12 : -0.1), 0.018, 3.48 - i * 0.55, { cast: false });

    // the tilled garden bed in the centre — magic beans go here
    add(root, G.box(2.3, 0.09, 1.24), wood, 0, 0.045, 0.35);
    add(root, G.box(2.02, 0.07, 0.96), soil, 0, 0.105, 0.35, { cast: false });
    for (const s of [-1, 1]) {
      add(root, G.box(2.46, 0.14, 0.12), woodDark, 0, 0.12, 0.35 + s * 0.62);
      add(root, G.box(0.12, 0.14, 1.28), woodDark, s * 1.2, 0.12, 0.35);
    }
    for (let i = 0; i < 3; i++) add(root, G.box(0.5, 0.035, 0.075), woodDark, -0.58 + i * 0.58, 0.15, 0.35, { cast: false });
    this.bedSprouts = new THREE.Group();
    root.add(this.bedSprouts);
    for (let i = 0; i < 3; i++) {
      const s = new THREE.Group();
      s.position.set(-0.58 + i * 0.58, 0.16, 0.35);
      add(s, G.cyl(0.025, 0.035, 0.38, 6), green, 0, 0.19, 0);
      add(s, G.sphere(0.14, 8, 6), stdMat('#7db55e', { rough: 0.9 }), -0.1, 0.31, 0, { scale: [1.3, 0.34, 0.65], rx: 0.4 });
      add(s, G.sphere(0.14, 8, 6), stdMat('#86bc65', { rough: 0.9 }), 0.1, 0.4, 0.02, { scale: [1.25, 0.34, 0.6], rx: -0.4 });
      this.bedSprouts.add(s);
    }
    this.bedSprouts.visible = false;

    // terracotta flower pot (bean hiding place no. 1)
    const terracotta = stdMat('#b76541', { rough: 0.93 });
    add(root, G.cyl(0.37, 0.28, 0.55, 12), terracotta, -3.32, 0.275, -0.6);
    add(root, G.torus(0.36, 0.045, 6, 16), terracotta, -3.32, 0.54, -0.6, { rx: Math.PI / 2 });
    add(root, G.cyl(0.31, 0.31, 0.06, 12), soil, -3.32, 0.555, -0.6);
    for (let i = 0; i < 5; i++) {
      const a = i * 1.25;
      add(root, G.cyl(0.02, 0.025, 0.62 + (i % 2) * 0.16, 6), green, -3.32 + Math.sin(a) * 0.14, 0.9, -0.6 + Math.cos(a) * 0.14, { rz: Math.sin(a) * 0.3 });
      add(root, G.sphere(0.095, 8, 6), stdMat(i % 2 ? '#f3c85d' : '#e98675', { rough: 0.78 }), -3.32 + Math.sin(a) * 0.26, 1.22 + (i % 2) * 0.16, -0.6 + Math.cos(a) * 0.26);
    }

    // green watering can (bean hiding place no. 2)
    const metal = stdMat('#4d8b7a', { rough: 0.52, metal: 0.22 });
    add(root, G.cyl(0.3, 0.26, 0.45, 12), metal, 3.08, 0.225, 2.2);
    add(root, G.cyl(0.14, 0.3, 0.2, 12), metal, 3.08, 0.5, 2.2);
    add(root, G.cyl(0.075, 0.065, 0.8, 8), metal, 2.58, 0.43, 2.0, { rz: -0.96, rx: 0.25 });
    add(root, G.cyl(0.09, 0.13, 0.13, 10), metal, 2.28, 0.72, 1.83);
    add(root, G.torus(0.23, 0.035, 6, 14), stdMat('#427569', { rough: 0.6, metal: 0.2 }), 3.46, 0.36, 2.2, { rx: Math.PI / 2, rz: Math.PI / 2 });
    add(root, G.torus(0.2, 0.03, 6, 14), metal, 3.0, 0.61, 2.2, { rx: Math.PI / 2 });

    // wooden crate with autumn apples (bean hiding place no. 3)
    add(root, G.box(1.02, 0.55, 0.74), stdMat('#9a6b3e', { rough: 0.9 }), -2.75, 0.3, 2.65);
    for (let i = 0; i < 3; i++) add(root, G.box(1.04, 0.07, 0.77), stdMat('#bd8b50', { rough: 0.88 }), -2.75, 0.18 + i * 0.2, 2.65);
    for (const s of [-1, 1]) add(root, G.box(0.1, 0.62, 0.8), stdMat('#6f4a2c', { rough: 0.95 }), -2.75 + s * 0.48, 0.34, 2.65);
    for (let i = 0; i < 6; i++) add(root, G.sphere(0.13, 10, 8), stdMat(i % 2 ? '#cf4b37' : '#e4813e', { rough: 0.68 }), -3.02 + (i % 3) * 0.27, 0.64 + (i > 2 ? 0.08 : 0), 2.48 + Math.floor(i / 3) * 0.23);
    add(root, G.box(0.13, 0.45, 0.7), woodDark, 1.45, 0.22, 0.5, { rz: -0.18 });
    add(root, G.box(0.36, 0.08, 0.65), stdMat('#79858a', { rough: 0.56, metal: 0.3 }), 1.66, 0.02, 0.5, { rz: 0.12 });

    // flowers along the fence and berry bushes at the corners of house #9
    const sunflowerMat = stdMat('#efc748', { rough: 0.8 });
    const sunflowerCore = stdMat('#5b4029', { rough: 0.95 });
    for (const [sx, sz, height] of [[-4.84, 1.5, 1.95], [-4.84, 0.35, 1.75], [4.84, 1.4, 1.9], [4.84, 0.1, 1.72], [4.84, 3.25, 1.95]]) {
      add(root, G.cyl(0.04, 0.055, height, 7), green, sx, height / 2, sz);
      add(root, G.cyl(0.25, 0.25, 0.05, 16), sunflowerMat, sx, height + 0.02, sz, { rx: Math.PI / 2 });
      add(root, G.cyl(0.14, 0.14, 0.07, 12), sunflowerCore, sx, height + 0.02, sz + 0.025, { rx: Math.PI / 2 });
    }
    for (const [bx, bz, bs] of [[-4.62, -2.35, 0.55], [4.62, -2.3, 0.6]]) {
      for (let i = 0; i < 4; i++) add(root, G.sphere(0.4 * bs, 10, 7), stdMat(i % 2 ? '#4e8050' : '#5e9459', { rough: 0.95 }), bx + (i - 1.5) * 0.28 * bs, 0.34 * bs, bz + (i % 2) * 0.16 * bs, { scale: [1.1, 0.82, 1] });
    }
    this._buildVegetableGarden(root);
    this._buildBogatyrToys(root);

    // glowing magic beans hidden in the yard
    const beanMat = this._ownMat(new THREE.MeshStandardMaterial({
      color: '#ffd24f', emissive: '#c48112', emissiveIntensity: 0.8, roughness: 0.3, metalness: 0.28,
    }));
    this.beanMat = beanMat;
    const haloMat = this._ownMat(new THREE.SpriteMaterial({
      map: softDotTexture(), color: '#ffe486', transparent: true, opacity: 0.65, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    BEAN_SPOTS.forEach((spot, i) => {
      const grp = new THREE.Group();
      grp.position.set(spot.x, 0.32, spot.z);
      add(grp, G.sphere(0.19, 18, 12), beanMat, 0, 0, 0, { scale: [0.72, 1.08, 0.66], rz: 0.35 });
      add(grp, G.sphere(0.11, 10, 7), stdMat('#8ac46d', { rough: 0.82 }), 0.03, 0.2, -0.015, { scale: [1.05, 0.38, 0.72], rz: -0.4 });
      add(grp, G.cyl(0.014, 0.02, 0.14, 5), stdMat('#5f9c4e', { rough: 0.9 }), 0.015, 0.14, -0.02, { rz: -0.25 });
      const halo = new THREE.Sprite(haloMat);
      halo.scale.set(1.05, 1.05, 1);
      grp.add(halo);
      root.add(grp);
      this.beans.push({ x: spot.x, z: spot.z, group: grp, halo, found: false, baseY: 0.32 });
    });
    this._beanHaloMat = haloMat;
    // little note near the bed
    const noteTex = this._textTexture(512, 160, (ctx, w, h) => {
      ctx.fillStyle = 'rgba(255,247,219,.94)';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#8e683d';
      ctx.lineWidth = 10;
      ctx.strokeRect(5, 5, w - 10, h - 10);
      ctx.fillStyle = '#533d26';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '900 54px Arial, sans-serif';
      ctx.fillText('ПОСАДИ ТРИ БОБА', w / 2, h / 2 + 3);
    });
    const noteMat = this._ownMat(new THREE.MeshStandardMaterial({ map: noteTex, roughness: 0.82 }));
    add(root, G.box(0.95, 0.32, 0.045), woodDark, -0.96, 0.94, 0.32, { rz: -0.12 });
    add(root, G.plane(0.78, 0.25), noteMat, -0.96, 0.94, 0.35, { rz: -0.12 });
    add(root, G.cyl(0.035, 0.045, 0.85, 6), woodDark, -0.96, 0.43, 0.3, { rz: -0.12 });
  }

  _buildVegetableGarden(root) {
    const soil = stdMat('#4d3a2b', { rough: 1 });
    const border = stdMat('#7d5836', { rough: 0.9 });
    const borderDark = stdMat('#513824', { rough: 0.95 });
    const C = (color, rough = 0.88, metal = 0) => stdMat(color, { rough, metal });
    const makeBed = (name, x, z, w, d) => {
      const g = new THREE.Group();
      g.name = name;
      g.position.set(x, 0, z);
      root.add(g);
      add(g, G.box(w, 0.08, d), soil, 0, 0.11, 0, { cast: false });
      for (const s of [-1, 1]) {
        add(g, G.box(w + 0.14, 0.13, 0.1), border, 0, 0.13, s * d / 2);
        add(g, G.box(0.1, 0.13, d + 0.12), borderDark, s * w / 2, 0.13, 0);
      }
      return g;
    };
    // right-hand vegetable bed: cabbages and carrots
    const right = makeBed('veg-bed-right', 3.48, 0.42, 1.12, 2.15);
    this.vegBedRight = right;
    const zs = [-0.74, -0.25, 0.24, 0.73];
    zs.forEach((z, i) => {
      add(right, G.cyl(0.04, 0.055, 0.16, 6), C('#6d9b54', 0.9), -0.26, 0.23, z);
      add(right, G.sphere(0.155, 12, 9), C(i % 2 ? '#6fa257' : '#77ab5e', 0.92), -0.26, 0.33, z, { scale: [1.06, 0.82, 1.02] });
      add(right, G.sphere(0.12, 12, 9), C(i % 2 ? '#9bc67a' : '#a8d184', 0.88), -0.26, 0.4, z + 0.015, { scale: [0.88, 0.8, 0.88] });
      for (let k = 0; k < 4; k++) {
        const a = k * 1.57 + 0.35;
        add(right, G.sphere(0.17, 8, 6), C('#648f50', 0.92), -0.26 + Math.sin(a) * 0.165, 0.275, z + Math.cos(a) * 0.165, { scale: [0.76, 0.3, 0.76], rz: Math.sin(a) * 0.4 });
      }
      add(right, G.cyl(0.048, 0.035, 0.14, 8), C('#dd8b36', 0.8), 0.27, 0.205, z);
      add(right, G.cyl(0.022, 0.03, 0.02, 8), C('#f1a047', 0.8), 0.27, 0.28, z);
      for (let k = -1; k <= 1; k++) add(right, G.sphere(0.1, 8, 6), C('#6aa451', 0.9), 0.27 + k * 0.055, 0.37, z + (k ? 0.03 : 0), { scale: [0.38, 0.95, 0.42], rz: k * 0.35 });
      add(right, G.cyl(0.01, 0.015, 0.25, 5), C('#5d9648', 0.92), 0.27, 0.31, z, { rz: -0.18 });
    });
    // left-hand pumpkin patch
    const left = makeBed('veg-patch-left', -3.55, 1.25, 1.02, 1.67);
    this.vegBedLeft = left;
    for (const [x, z, sc, color] of [[-0.2, -0.33, 1.1, '#dd7529'], [0.21, 0.2, 0.95, '#e48a32'], [-0.12, 0.57, 0.7, '#d96a27']]) {
      add(left, G.sphere(0.31 * sc, 16, 11), C(color, 0.78), x, 0.29 + 0.06 * sc, z, { scale: [1, 0.74, 1] });
      add(left, G.sphere(0.31 * sc, 16, 11), C(color, 0.78), x, 0.29 + 0.06 * sc, z, { scale: [0.84, 0.79, 1.08], ry: 0.7 });
      add(left, G.cyl(0.028, 0.045, 0.14, 6), C('#567640', 0.95), x, 0.29 + 0.22 * sc, z, { rz: 0.15 });
    }
    for (let i = 0; i < 7; i++) {
      const a = i * 0.95;
      add(left, G.sphere(0.23, 8, 6), C(i % 2 ? '#5c8b4e' : '#6e9a5a', 0.94), Math.sin(a) * 0.43, 0.2, Math.cos(a) * 0.68, { scale: [1, 0.2, 0.72], rz: a });
    }
    tube(left, [[-0.4, 0.18, -0.6], [-0.48, 0.18, -0.3], [-0.39, 0.19, 0.0], [-0.46, 0.19, 0.35]], 0.024, C('#5a8748', 0.92), 20, 5);
    // a little hand-painted garden sign
    const t = this._textTexture(640, 190, (ctx, w, h) => {
      ctx.fillStyle = '#f6e8bb';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#7c5a35';
      ctx.lineWidth = 12;
      ctx.strokeRect(6, 6, w - 12, h - 12);
      ctx.fillStyle = '#4f3a23';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '900 72px Arial, sans-serif';
      ctx.fillText('ОГОРОД №9', w / 2, h / 2 + 4);
    });
    const signMat = this._ownMat(new THREE.MeshStandardMaterial({ map: t, roughness: 0.85 }));
    add(root, G.box(0.08, 1.0, 0.08), borderDark, 4.45, 0.5, 3.58);
    add(root, G.plane(1.05, 0.33), signMat, 4.45, 1.03, 3.63);
    add(root, G.box(1.12, 0.38, 0.035), borderDark, 4.45, 1.03, 3.6);
  }

  _buildBogatyrToys(root) {
    const red = stdMat('#b52126', { rough: 0.4, metal: 0.3, emissive: '#42090b', emissiveIntensity: 0.22 });
    const redDark = stdMat('#7f1519', { rough: 0.48, metal: 0.25 });
    const redBright = stdMat('#d33732', { rough: 0.36, metal: 0.35, emissive: '#4d0d0c', emissiveIntensity: 0.22 });
    const goldTrim = stdMat('#e0af4b', { rough: 0.32, metal: 0.6 });
    const dark = stdMat('#2b2422', { rough: 0.72 });
    const wood = stdMat('#704a2a', { rough: 0.9 });
    const woodDark = stdMat('#4e3320', { rough: 0.94 });

    // red bogatyr helmet resting on a small wooden chest
    add(root, G.box(1.06, 0.56, 0.58), wood, -2.05, 0.28, -0.55);
    add(root, G.box(1.12, 0.07, 0.64), woodDark, -2.05, 0.585, -0.55);
    for (const s of [-1, 1]) add(root, G.box(0.06, 0.7, 0.66), goldTrim, -2.05 + s * 0.38, 0.3, -0.55);
    const helmet = new THREE.Group();
    helmet.name = 'bogatyr-helmet';
    helmet.position.set(-2.05, 0.64, -0.55);
    root.add(helmet);
    add(helmet, G.sphere(0.27, 20, 14), red, 0, 0.22, 0, { scale: [1, 1.02, 0.98] });
    add(helmet, G.cyl(0.268, 0.29, 0.11, 20), redDark, 0, 0.045, 0);
    add(helmet, G.torus(0.272, 0.035, 7, 24), goldTrim, 0, 0.085, 0, { rx: Math.PI / 2 });
    add(helmet, G.torus(0.25, 0.022, 6, 22), goldTrim, 0, 0.17, 0, { rx: Math.PI / 2 });
    add(helmet, G.cone(0.105, 0.28, 12), redDark, 0, 0.48, 0);
    add(helmet, G.sphere(0.055, 10, 8), goldTrim, 0, 0.64, 0);
    add(helmet, G.box(0.07, 0.25, 0.045), goldTrim, 0, 0.1, 0.26);
    for (const s of [-1, 1]) {
      add(helmet, G.sphere(0.13, 12, 8), red, s * 0.2, 0.0, 0.03, { scale: [0.5, 1.08, 0.9], rz: s * -0.25 });
      add(helmet, G.sphere(0.032, 8, 6), goldTrim, s * 0.26, 0.16, 0.12);
    }
    helmet.userData = { bogatyr: 'helmet' };

    // round red shield with a gold boss, leaning on the wall of house #9
    const shield = new THREE.Group();
    shield.name = 'bogatyr-shield';
    shield.position.set(-4.1, 0.03, -2.72);
    shield.rotation.x = -0.16;
    root.add(shield);
    add(shield, G.cyl(0.62, 0.62, 0.1, 24), red, 0, 0.68, 0, { rx: Math.PI / 2 });
    add(shield, G.torus(0.585, 0.055, 8, 28), goldTrim, 0, 0.68, 0.065);
    add(shield, G.torus(0.28, 0.033, 6, 22), goldTrim, 0, 0.68, 0.06);
    add(shield, G.sphere(0.19, 14, 10), goldTrim, 0, 0.68, 0.085, { scale: [1, 1, 0.48] });
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      add(shield, G.sphere(0.034, 8, 6), goldTrim, Math.sin(a) * 0.43, 0.68 + Math.cos(a) * 0.43, 0.078, { scale: [1, 1, 0.5] });
    }
    shield.userData = { bogatyr: 'shield' };
    // small wedge so the shield reads as propped against the wall
    add(root, G.box(0.35, 0.12, 0.28), woodDark, -4.1, 0.06, -2.8);

    // red bogatyr sword lying on a low bench by the right fence
    add(root, G.box(1.58, 0.11, 0.44), wood, 3.78, 0.5, 2.95);
    add(root, G.box(1.65, 0.07, 0.48), woodDark, 3.78, 0.58, 2.95);
    for (const s of [-1, 1]) add(root, G.box(0.11, 0.46, 0.38), woodDark, 3.78 + s * 0.63, 0.25, 2.95);
    const sword = new THREE.Group();
    sword.name = 'bogatyr-sword';
    sword.position.set(3.82, 0.67, 2.95);
    sword.rotation.y = 0.1;
    root.add(sword);
    add(sword, G.box(1.0, 0.075, 0.18), redBright, -0.28, 0, 0);
    add(sword, G.cone(0.13, 0.3, 4), redBright, -0.83, 0, 0, { rz: Math.PI / 2, ry: Math.PI / 4 });
    add(sword, G.box(0.092, 0.125, 0.5), goldTrim, 0.24, 0, 0);
    add(sword, G.box(0.73, 0.014, 0.03), goldTrim, -0.25, 0.045, 0);
    add(sword, G.cyl(0.052, 0.06, 0.32, 10), dark, 0.42, 0, 0, { rz: Math.PI / 2 });
    add(sword, G.sphere(0.084, 12, 8), goldTrim, 0.63, 0, 0);
    sword.userData = { bogatyr: 'sword' };

    // red toy rocking horse in the left corner of the garden
    const horse = new THREE.Group();
    horse.name = 'bogatyr-rocking-horse';
    horse.position.set(-4.08, 0, 3.02);
    root.add(horse);
    for (const zs of [-1, 1]) {
      add(horse, G.box(0.76, 0.066, 0.09), redDark, 0, 0.055, zs * 0.21);
      add(horse, G.box(0.33, 0.066, 0.09), redDark, 0.48, 0.15, zs * 0.21, { rz: 0.58 });
      add(horse, G.box(0.33, 0.066, 0.09), redDark, -0.48, 0.15, zs * 0.21, { rz: -0.58 });
    }
    for (const x of [-0.28, 0.26]) for (const zs of [-1, 1]) {
      add(horse, G.cyl(0.062, 0.072, 0.38, 8), red, x, 0.31, zs * 0.15, { rz: x > 0 ? -0.12 : 0.12 });
      add(horse, G.sphere(0.085, 8, 6), goldTrim, x, 0.12, zs * 0.15, { scale: [1, 0.5, 1] });
    }
    add(horse, G.sphere(0.36, 18, 12), red, 0, 0.7, 0, { scale: [1.35, 0.82, 0.63] });
    add(horse, G.sphere(0.25, 14, 10), redBright, 0.03, 0.62, 0.02, { scale: [1.30, 0.62, 0.58] });
    add(horse, G.box(0.36, 0.07, 0.46), goldTrim, 0, 0.955, 0);
    add(horse, G.box(0.36, 0.04, 0.25), redDark, 0, 0.995, 0);
    limb(horse, [0.26, 0.78, 0], [0.53, 1.15, 0], 0.16, 0.24, red);
    add(horse, G.sphere(0.24, 16, 12), red, 0.67, 1.2, 0, { scale: [1.1, 0.85, 0.75] });
    add(horse, G.sphere(0.15, 14, 10), redBright, 0.89, 1.13, 0, { scale: [1.15, 0.62, 0.82] });
    add(horse, G.sphere(0.045, 8, 6), dark, 0.75, 1.26, 0.165);
    add(horse, G.sphere(0.045, 8, 6), dark, 0.75, 1.26, -0.165);
    for (const s of [-1, 1]) add(horse, G.cone(0.06, 0.2, 8), redDark, 0.58, 1.44, s * 0.105, { rz: -0.16, rx: s * 0.18 });
    for (let i = 0; i < 4; i++) add(horse, G.sphere(0.12, 8, 6), redDark, 0.36 + i * 0.075, 1.06 + i * 0.075, 0, { scale: [0.82, 0.9, 0.55] });
    add(horse, G.cyl(0.035, 0.035, 0.68, 8), goldTrim, 0.56, 1.31, 0, { rx: Math.PI / 2 });
    tube(horse, [[-0.47, 0.74, 0], [-0.68, 0.65, 0.02], [-0.77, 0.43, 0.03]], 0.065, redDark, 12, 6);
    horse.userData = { bogatyr: 'rocking-horse' };
    this.bogatyr = { helmet, shield, sword, horse };
  }

  _buildStalk() {
    const root = new THREE.Group();
    root.name = 'bean-stalk';
    this.stageRoot.add(root);
    this.stalkRoot = root;
    const stalkMat = stdMat('#4f8e3c', { rough: 0.94 });
    const vineMat = stdMat('#79b65a', { rough: 0.9 });
    const vineDark = stdMat('#3d7636', { rough: 0.94 });
    const leafMats = [
      stdMat('#73ad4e', { rough: 0.9 }), stdMat('#5e973e', { rough: 0.92 }), stdMat('#8cc25e', { rough: 0.88 }),
    ];
    const gold = stdMat('#e2b14a', { rough: 0.34, metal: 0.5, emissive: '#8b5a12', emissiveIntensity: 0.35 });
    const trunkGeo = new THREE.CylinderGeometry(0.34, 0.78, TOP_Y + 0.6, 16, 64, true);
    trunkGeo.translate(0, (TOP_Y + 0.6) / 2 - 0.3, 0.25);
    add(root, trunkGeo, stalkMat, 0, 0, 0, { receive: true });
    // twisted vine ropes around the giant stalk
    for (let k = 0; k < 3; k++) {
      const pts = [];
      for (let i = 0; i <= 16; i++) {
        const y = (i / 16) * (TOP_Y + 0.2);
        const t = y / TOP_Y;
        const r = 0.78 - t * 0.44 + 0.02;
        const a = y * 0.69 + k * 2.094;
        pts.push([Math.sin(a) * r, y, 0.25 + Math.cos(a) * r]);
      }
      tube(root, pts, 0.06, k === 1 ? vineDark : vineMat, 140, 6);
    }
    // Not a ladder! The sky road is climbed by jumping from branch to leafy vine:
    // sixteen footholds, alternating left and right around the stalk. The leaf
    // pads are also the real physics platforms (see _updateClimb).
    const barkMat = stdMat('#7f5b36', { rough: 0.93 });
    const barkLight = stdMat('#a37a4a', { rough: 0.9 });
    this.climbPlatforms = [];
    this.climbBranches = [];
    for (let i = 0; i < 16; i++) {
      const y = 1.2 + i * 1.75;
      const x = (i === 0 || i === 15) ? 0 : (i % 2 ? -1.3 : 1.35);
      const w = i === 0 ? 2.8 : i === 15 ? 2.7 : Math.max(1.42, 1.9 - (i - 1) * 0.035);
      const kind = i === 0 ? 'start' : i === 15 ? 'crown' : (i % 2 ? 'vine' : 'branch');
      this.climbPlatforms.push({ x, y, w, kind });
      const dir = Math.sign(x) || 1;
      if (kind === 'vine') {
        tube(root, [[dir * 0.12, y - 0.72, 0.28], [dir * 0.68, y - 0.42, 0.52], [x * 0.8, y - 0.14, 0.72], [x + dir * 0.18, y - 0.25, 0.78]], 0.105, i % 2 ? vineDark : vineMat, 24, 7);
        tube(root, [[x - dir * 0.42, y - 0.12, 0.72], [x - dir * 0.34, y - 0.65, 0.72], [x - dir * 0.22, y - 1.22, 0.74]], 0.03, vineMat, 16, 5);
        tube(root, [[x * 0.35, y - 0.9, 0.5], [x * 0.6, y - 0.53, 0.73], [x * 0.78, y - 0.14, 0.77]], 0.04, vineMat, 16, 5);
        add(root, G.sphere(0.115, 10, 7), vineMat, x + dir * 0.45, y - 0.07, 0.79, { scale: [1.25, 0.52, 0.84], rz: dir * 0.42 });
      } else {
        tube(root, [[dir * 0.16, y - 0.76, 0.26], [dir * 0.66, y - 0.46, 0.47], [x * 0.8, y - 0.23, 0.66], [x + dir * 0.18, y - 0.2, 0.75]], kind === 'crown' ? 0.21 : 0.17, barkMat, 24, 8);
        add(root, G.cyl(0.065, 0.095, w * 0.82, 8), barkLight, x, y - 0.2, 0.74, { rz: Math.PI / 2 });
        add(root, G.sphere(0.14, 10, 7), barkMat, x + dir * 0.35, y - 0.11, 0.63, { scale: [1.25, 0.55, 0.9] });
        if (kind === 'branch') tube(root, [[x - dir * 0.25, y - 0.23, 0.73], [x - dir * 0.46, y - 0.4, 0.69], [x - dir * 0.58, y - 0.62, 0.66]], 0.055, barkMat, 12, 5);
      }
      // leaf pad: radius .5 sphere scaled to (w, .16, .72), top face exactly at p.y
      add(root, G.sphere(0.5, 20, 12), leafMats[(i + 1) % 3], x, y - 0.08, 0.76, { scale: [w, 0.16, 0.72] });
      add(root, G.sphere(0.5, 12, 8), leafMats[(i + 2) % 3], x - w * 0.42, y + 0.045, 0.78, { scale: [0.24, 0.045, 0.3], rz: -0.25 });
      add(root, G.sphere(0.5, 12, 8), leafMats[i % 3], x + w * 0.42, y + 0.04, 0.77, { scale: [0.22, 0.042, 0.28], rz: 0.25 });
      add(root, G.box(w * 0.46, 0.016, 0.05), stdMat('#b7d37a', { rough: 0.9 }), x, y + 0.006, 0.77, { rz: dir * 0.02 });
      // a little golden leaf glowing on the edge so the next foothold reads clearly
      add(root, G.sphere(0.06, 8, 6), gold, x + dir * (w / 2 - 0.08), y + 0.035, 0.92, { scale: [1.45, 0.55, 0.85], rz: dir * 0.4 });
      this.climbBranches.push({ x, y, w, kind });
    }
    // broad bean leaves all the way up (kept off the front jump pads)
    for (let i = 0; i < 46; i++) {
      const y = 1.4 + i * 0.61;
      const t = clamp(y / TOP_Y, 0, 1);
      let a = i * 1.72 + 0.4;
      if (Math.cos(a) > 0.56) a += Math.PI * 0.68;
      const r = 0.78 - t * 0.44 + 0.18;
      const leaf = new THREE.Group();
      leaf.position.set(Math.sin(a) * r, y, 0.25 + Math.cos(a) * r);
      leaf.rotation.y = a;
      leaf.rotation.z = (i % 2 ? -1 : 1) * (0.11 + (i % 3) * 0.04);
      leaf.rotation.x = Math.cos(a) * 0.18;
      const scale = 0.72 + (i % 5) * 0.075;
      leaf.scale.setScalar(scale);
      add(leaf, G.sphere(0.5, 12, 8), leafMats[i % 3], 0, 0, 0.48, { scale: [0.55, 0.085, 0.95] });
      add(leaf, G.sphere(0.5, 10, 6), leafMats[(i + 1) % 3], 0.12, 0.07, 0.15, { scale: [0.33, 0.065, 0.55], rz: 0.3 });
      add(leaf, G.cyl(0.022, 0.032, 0.5, 5), vineDark, 0, 0, 0.19, { rx: Math.PI / 2 });
      root.add(leaf);
      this._leaves.push({ leaf, phase: i * 0.57, baseZ: leaf.rotation.z });
    }
    // golden pods like lanterns
    const podMat = stdMat('#f0c354', { rough: 0.32, metal: 0.35, emissive: '#b77b19', emissiveIntensity: 0.55 });
    for (let i = 0; i < 6; i++) {
      const y = 4.4 + i * 4.1;
      const t = y / TOP_Y;
      const a = i * 2.17 + 1.2;
      const r = 0.78 - t * 0.44 + 0.25;
      const pg = new THREE.Group();
      pg.position.set(Math.sin(a) * r, y, 0.25 + Math.cos(a) * r);
      pg.rotation.y = a;
      add(pg, G.sphere(0.16, 12, 9), podMat, 0, 0.02, 0, { scale: [0.75, 1.28, 0.7] });
      add(pg, G.sphere(0.14, 10, 7), podMat, 0.17, -0.02, 0, { scale: [0.7, 1.2, 0.65], rz: -0.25 });
      add(pg, G.sphere(0.13, 10, 7), podMat, -0.16, 0.01, 0, { scale: [0.7, 1.17, 0.65], rz: 0.25 });
      add(pg, G.sphere(0.16, 10, 6), leafMats[2], 0, 0.27, -0.05, { scale: [1.2, 0.25, 0.65], rz: 0.2 });
      root.add(pg);
    }
    root.visible = false;
    root.scale.set(1, 0.001, 1);
  }

  _buildSkyIsland() {
    const root = new THREE.Group();
    root.name = 'sky-octagon';
    root.position.y = TOP_Y;
    this.stageRoot.add(root);
    this.topRoot = root;
    const stone = stdMat('#c9c0b2', { rough: 0.94, flat: true });
    const pale = stdMat('#ece2cf', { rough: 0.9 });
    const warm = stdMat('#d0b58b', { rough: 0.92 });
    const gold = stdMat('#d5a64e', { rough: 0.42, metal: 0.38 });
    const teal = stdMat('#2d6871', { rough: 0.82 });
    const tealDark = stdMat('#204954', { rough: 0.9 });
    const rock = stdMat('#77736d', { rough: 1, flat: true });
    const green = stdMat('#6a9b4f', { rough: 0.93 });
    // the octagonal "восьмирик" itself — eight sides, eight columns, eight lamps
    add(root, new THREE.CylinderGeometry(4.15, 3.52, 0.7, 8), stone, 0, -0.35, 0, { ry: Math.PI / 8 });
    add(root, new THREE.CylinderGeometry(3.42, 3.42, 0.022, 8), stdMat('#decdb1', { rough: 0.9, flat: true }), 0, 0.012, 0, { ry: Math.PI / 8, cast: false });
    add(root, new THREE.CylinderGeometry(1.92, 1.92, 0.024, 8), stdMat('#12515a', { rough: 0.78, flat: true }), 0, 0.026, 0, { ry: Math.PI / 8, cast: false });
    for (let i = 0; i < 8; i++) {
      const a = (i + 0.5) * Math.PI / 4;
      add(root, G.box(1.45, 0.025, 0.07), gold, Math.sin(a) * 2.6, 0.04, Math.cos(a) * 2.6, { ry: a, cast: false });
    }
    add(root, new THREE.ConeGeometry(3.48, 4.5, 8), rock, 0, -2.88, 0, { rx: Math.PI, ry: Math.PI / 8 });
    for (let i = 0; i < 6; i++) {
      const a = i * 1.1;
      tube(root, [[Math.sin(a) * 2.3, -1.1, Math.cos(a) * 2.3], [Math.sin(a) * 2.9, -2.2, Math.cos(a) * 2.9], [Math.sin(a) * 2.4, -3.4, Math.cos(a) * 2.4]], 0.055, green, 18, 5);
    }

    // the octagonal temple
    const temple = new THREE.Group();
    temple.name = 'temple-of-eight-winds';
    root.add(temple);
    this.temple = temple;
    add(temple, new THREE.CylinderGeometry(1.78, 1.94, 2.9, 8), pale, 0, 1.57, 0, { ry: Math.PI / 8 });
    add(temple, new THREE.CylinderGeometry(1.96, 1.99, 0.2, 8), warm, 0, 3.09, 0, { ry: Math.PI / 8 });
    // door
    const doorGroup = new THREE.Group();
    doorGroup.position.set(0, 0.1, 1.78);
    temple.add(doorGroup);
    add(doorGroup, G.box(1.04, 2.08, 0.1), stdMat('#b6914d', { rough: 0.5, metal: 0.35 }), 0, 1.12, 0);
    add(doorGroup, G.box(0.84, 1.91, 0.11), stdMat('#133e47', { rough: 0.6 }), 0, 1.1, 0.03);
    const doorGlow = this._ownMat(new THREE.MeshBasicMaterial({ color: '#8ce9ef', toneMapped: false }));
    add(doorGroup, G.box(0.075, 1.55, 0.03), doorGlow, 0, 1.08, 0.1, { cast: false, receive: false });
    add(doorGroup, G.box(0.65, 0.05, 0.03), doorGlow, 0, 1.72, 0.1, { cast: false, receive: false });
    add(doorGroup, G.sphere(0.085, 10, 8), gold, 0.28, 1.06, 0.12);
    for (const s of [-1, 1]) add(doorGroup, G.box(0.1, 2.22, 0.12), gold, s * 0.55, 1.12, 0.05);
    // eight columns
    this.templeColumns = [];
    for (let i = 0; i < 8; i++) {
      const a = (i + 0.5) * Math.PI / 4;
      const x = Math.sin(a) * 2.38;
      const z = Math.cos(a) * 2.38;
      const col = new THREE.Group();
      col.position.set(x, 0, z);
      add(col, new THREE.CylinderGeometry(0.25, 0.3, 0.25, 8), warm, 0, 0.13, 0, { ry: a });
      add(col, G.cyl(0.14, 0.18, 2.82, 10), pale, 0, 1.68, 0);
      add(col, G.torus(0.165, 0.04, 6, 14), gold, 0, 2.42, 0, { rx: Math.PI / 2 });
      add(col, G.torus(0.165, 0.04, 6, 14), gold, 0, 1.38, 0, { rx: Math.PI / 2 });
      add(col, new THREE.CylinderGeometry(0.26, 0.17, 0.24, 8), gold, 0, 3.21, 0, { ry: a });
      temple.add(col);
      this.templeColumns.push(col);
    }
    // roof and lantern top
    add(temple, new THREE.CylinderGeometry(0.18, 3.03, 1.78, 8), teal, 0, 4.0, 0, { ry: Math.PI / 8 });
    add(temple, new THREE.CylinderGeometry(3.07, 3.07, 0.12, 8), gold, 0, 3.13, 0, { ry: Math.PI / 8 });
    add(temple, new THREE.CylinderGeometry(0.47, 0.56, 0.42, 8), pale, 0, 5.08, 0, { ry: Math.PI / 8 });
    add(temple, new THREE.CylinderGeometry(0.05, 0.9, 0.66, 8), tealDark, 0, 5.56, 0, { ry: Math.PI / 8 });
    add(temple, G.sphere(0.14, 12, 8), gold, 0, 5.98, 0);
    add(temple, G.cyl(0.025, 0.035, 0.48, 6), gold, 0, 6.26, 0);
    add(temple, G.sphere(0.075, 10, 8), gold, 0, 6.53, 0);
    // temple plaque
    const plaqueTex = this._textTexture(1024, 190, (ctx, w, h) => {
      ctx.fillStyle = '#143e48';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#d9b561';
      ctx.lineWidth = 12;
      ctx.strokeRect(7, 7, w - 14, h - 14);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#f4d88e';
      ctx.font = '900 78px Georgia, serif';
      ctx.fillText('ХРАМ ВОСЬМИ ВЕТРОВ', w / 2, h / 2 + 3);
    });
    const plaqueMat = this._ownMat(new THREE.MeshBasicMaterial({ map: plaqueTex, toneMapped: false }));
    add(temple, G.plane(2.35, 0.43), plaqueMat, 0, 2.89, 1.88, { cast: false, receive: false });
    // eight little lamps around the octagonal platform
    this.topFlames = [];
    const flameMat = stdMat('#ffbf52', { rough: 0.5, emissive: '#ff7d20', emissiveIntensity: 1.2 });
    const lampMat = stdMat('#3a6662', { rough: 0.5, metal: 0.3 });
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4 + Math.PI / 8;
      const x = Math.sin(a) * 3.35;
      const z = Math.cos(a) * 3.35;
      add(root, G.cyl(0.12, 0.19, 0.13, 8), lampMat, x, 0.09, z);
      add(root, G.cyl(0.04, 0.06, 0.48, 6), gold, x, 0.37, z);
      add(root, G.cyl(0.19, 0.13, 0.15, 8), gold, x, 0.66, z);
      const flame = add(root, G.sphere(0.11, 8, 6), flameMat, x, 0.86, z, { scale: [0.85, 1.55, 0.85], cast: false, receive: false });
      this.topFlames.push(flame);
    }
    root.visible = false;
    this.octagonInfo = { sides: 8, columns: this.templeColumns.length };
  }

  _makeGrail() {
    const g = new THREE.Group();
    const gold = stdMat('#e7b94f', { rough: 0.27, metal: 0.72, emissive: '#805211', emissiveIntensity: 0.38 });
    const goldDark = stdMat('#9d712d', { rough: 0.44, metal: 0.5 });
    add(g, G.cyl(0.24, 0.3, 0.07, 16), goldDark, 0, 0.035, 0);
    add(g, G.cyl(0.055, 0.075, 0.25, 12), gold, 0, 0.2, 0);
    add(g, G.sphere(0.085, 12, 8), gold, 0, 0.18, 0);
    add(g, G.sphere(0.08, 12, 8), gold, 0, 0.32, 0);
    add(g, G.cyl(0.31, 0.11, 0.32, 18), gold, 0, 0.48, 0);
    add(g, G.torus(0.315, 0.03, 7, 24), gold, 0, 0.64, 0, { rx: Math.PI / 2 });
    for (const s of [-1, 1]) add(g, new THREE.TorusGeometry(0.16, 0.032, 6, 16, Math.PI), gold, s * 0.31, 0.49, 0, { rz: s * -0.55, ry: s * 0.1 });
    const liquid = this._ownMat(new THREE.MeshBasicMaterial({ color: '#baf5ff', toneMapped: false }));
    add(g, G.cyl(0.265, 0.265, 0.022, 20), liquid, 0, 0.635, 0, { cast: false, receive: false });
    g.userData.liquid = liquid;
    return g;
  }

  _makeTooth() {
    const g = new THREE.Group();
    const ivory = stdMat('#f5ecd5', { rough: 0.36, emissive: '#9c8355', emissiveIntensity: 0.22 });
    const shade = stdMat('#cdbfa0', { rough: 0.48 });
    add(g, G.sphere(0.16, 14, 10), ivory, 0, 0.2, 0, { scale: [0.82, 0.95, 0.78] });
    add(g, G.cone(0.142, 0.63, 12), ivory, 0, -0.16, 0, { rz: 0.07 });
    add(g, G.cone(0.055, 0.26, 8), ivory, 0.105, 0.0, 0.02, { rz: -0.28 });
    add(g, G.sphere(0.09, 10, 7), shade, 0, 0.25, -0.055, { scale: [0.6, 0.3, 0.5] });
    add(g, G.box(0.035, 0.24, 0.026), shade, 0.035, -0.07, 0.085, { rz: -0.3 });
    return g;
  }

  _buildInterior() {
    const root = new THREE.Group();
    root.name = 'temple-interior';
    this.stageRoot.add(root);
    this.interiorRoot = root;

    // ------------------------------------------------------------------
    // The temple is a SUNLIT house of marble and gold. Everything here is
    // procedural, but built from real architectural pieces: veined marble,
    // five octagonal apse walls, arched stained-glass windows, mosaic floor,
    // fluted columns with gold capitals, lamps, angels and a golden chandelier.
    // ------------------------------------------------------------------
    const gold = stdMat('#e3b65a', { rough: 0.28, metal: 0.64 });
    const goldDsMat = new THREE.MeshStandardMaterial({ color: '#e3b65a', roughness: 0.28, metalness: 0.64, side: THREE.DoubleSide });
    const goldDeep = stdMat('#b6843d', { rough: 0.4, metal: 0.45 });
    const ivory = stdMat('#f8f1df', { rough: 0.38, metal: 0.04 });
    const teal = stdMat('#1e7187', { rough: 0.46, metal: 0.12 });
    const azure = stdMat('#2f8cbc', { rough: 0.4, metal: 0.15 });
    const darkTeal = stdMat('#164b5b', { rough: 0.56 });
    const dragonStone = stdMat('#3e7d68', { rough: 0.5, metal: 0.18 });
    const dragonLight = stdMat('#79b89c', { rough: 0.42, metal: 0.14 });
    const dragonDark = stdMat('#23483d', { rough: 0.58, metal: 0.15 });

    const drawMarble = (base, veins, seed) => (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, base[0]);
      g.addColorStop(0.48, base[1]);
      g.addColorStop(1, base[2]);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      let sd = seed;
      const rnd = () => { sd = (sd * 1664525 + 1013904223) >>> 0; return sd / 4294967296; };
      for (let i = 0; i < 26; i++) {
        const x = rnd() * w;
        const y = rnd() * h;
        ctx.strokeStyle = veins[i % veins.length];
        ctx.lineWidth = 0.7 + rnd() * 2.6;
        ctx.globalAlpha = 0.28 + rnd() * 0.34;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.bezierCurveTo(x + (rnd() - 0.4) * w * 0.45, y + (rnd() - 0.5) * 85, x + (rnd() - 0.5) * w * 0.6, y + (rnd() - 0.4) * 90, x + (rnd() - 0.3) * w * 0.7, y + (rnd() - 0.5) * 130);
        ctx.stroke();
      }
      for (let i = 0; i < 360; i++) {
        ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,255,246,.28)' : 'rgba(117,104,84,.11)';
        ctx.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd());
      }
      ctx.globalAlpha = 1;
    };

    const marbleTex = this._textTexture(512, 512, drawMarble(['#fff9ec', '#efe4cd', '#e4d4b3'], ['rgba(142,121,88,.38)', 'rgba(183,163,126,.25)', 'rgba(255,255,255,.55)'], 711));
    marbleTex.wrapS = marbleTex.wrapT = THREE.RepeatWrapping;
    const marble = this._ownMat(new THREE.MeshStandardMaterial({ map: marbleTex, roughness: 0.34, metalness: 0.08 }));
    const wallTex = this._textTexture(640, 640, drawMarble(['#fff6e2', '#f0dfc2', '#dfcba9'], ['rgba(160,130,94,.28)', 'rgba(196,170,130,.2)', 'rgba(255,255,250,.5)'], 183));
    wallTex.wrapS = wallTex.wrapT = THREE.RepeatWrapping;
    wallTex.repeat.set(1.25, 1.7);
    const wallMat = this._ownMat(new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.44, metalness: 0.05 }));
    const floorMat = this._ownMat(new THREE.MeshStandardMaterial({ map: marbleTex, roughness: 0.3, metalness: 0.12 }));

    // ------------------------------------------------------------------
    // Mosaic floor — a warm golden sun on deep azure, with eight winds.
    // ------------------------------------------------------------------
    const mosaicTex = this._textTexture(1024, 1024, (ctx, w, h) => {
      const cx = w / 2, cy = h / 2;
      ctx.fillStyle = '#e8dcc2';
      ctx.fillRect(0, 0, w, h);
      const bg = ctx.createRadialGradient(cx, cy, 60, cx, cy, 500);
      bg.addColorStop(0, '#fff6dc');
      bg.addColorStop(0.32, '#e9d8b0');
      bg.addColorStop(0.37, '#185e77');
      bg.addColorStop(0.76, '#0c455c');
      bg.addColorStop(0.77, '#dec28a');
      bg.addColorStop(1, '#eadfca');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(cx, cy, 500, 0, Math.PI * 2);
      ctx.fill();
      // gold rings
      for (const [r, lw, col] of [[490, 12, '#e9bf64'], [456, 4, '#f8e4ae'], [374, 9, '#d6a64c'], [294, 3, '#f3d78f'], [214, 8, '#d4a54b'], [90, 6, '#ecc56f']]) {
        ctx.strokeStyle = col;
        ctx.lineWidth = lw;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      // outer blue ring motifs and 16 small stars
      for (let i = 0; i < 16; i++) {
        const a = i * Math.PI / 8;
        const x = cx + Math.cos(a) * 414;
        const y = cy + Math.sin(a) * 414;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(a);
        ctx.fillStyle = i % 2 ? '#f7dd9b' : '#ebbc64';
        ctx.beginPath();
        for (let k = 0; k < 8; k++) {
          const rr = k % 2 ? 8 : 19;
          ctx.lineTo(Math.cos(k * Math.PI / 4) * rr, Math.sin(k * Math.PI / 4) * rr);
        }
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      // eight-pointed azure star with gold core
      const star = (outer, inner, fill) => {
        ctx.beginPath();
        for (let i = 0; i < 16; i++) {
          const a = i * Math.PI / 8 - Math.PI / 2;
          const rr = i % 2 ? inner : outer;
          ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
        }
        ctx.closePath();
        ctx.fillStyle = fill;
        ctx.fill();
      };
      star(400, 140, '#e2b55a');
      star(342, 128, '#1d7892');
      star(254, 86, '#f7e2a9');
      star(184, 74, '#d5a148');
      ctx.fillStyle = '#0d4f67';
      ctx.beginPath();
      ctx.arc(cx, cy, 68, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffe29a';
      ctx.beginPath();
      ctx.arc(cx, cy, 25, 0, Math.PI * 2);
      ctx.fill();
      // sixteen sun rays
      ctx.strokeStyle = 'rgba(255,235,172,.6)';
      ctx.lineWidth = 6;
      for (let i = 0; i < 16; i++) {
        const a = i * Math.PI / 8 + Math.PI / 16;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * 238, cy + Math.sin(a) * 238);
        ctx.lineTo(cx + Math.cos(a) * 360, cy + Math.sin(a) * 360);
        ctx.stroke();
      }
    });
    const mosaicMat = this._ownMat(new THREE.MeshStandardMaterial({ map: mosaicTex, roughness: 0.36, metalness: 0.16 }));
    add(root, new THREE.CircleGeometry(3.48, 72), mosaicMat, 0, 0.082, ALTAR_POS.z, { rx: -Math.PI / 2, cast: false, receive: true });
    this.mosaicFloor = mosaicMat;

    // polished octagonal marble floor, three low steps and golden inlays
    add(root, new THREE.CylinderGeometry(6.35, 6.35, 0.32, 8), floorMat, 0, -0.18, 0, { ry: Math.PI / 8 });
    add(root, new THREE.CylinderGeometry(6.0, 6.0, 0.08, 8), stdMat('#f8f0df', { rough: 0.3, metal: 0.1 }), 0, 0.02, 0, { ry: Math.PI / 8, cast: false });
    add(root, new THREE.TorusGeometry(5.75, 0.075, 7, 64), gold, 0, 0.085, 0, { rx: Math.PI / 2, cast: false });
    add(root, new THREE.TorusGeometry(4.42, 0.045, 6, 56), goldDeep, 0, 0.086, 0, { rx: Math.PI / 2, cast: false });
    add(root, new THREE.TorusGeometry(4.62, 0.025, 6, 56), azure, 0, 0.087, 0, { rx: Math.PI / 2, cast: false });
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      add(root, G.box(1.36, 0.027, 0.065), gold, Math.sin(a) * 5.05, 0.088, Math.cos(a) * 5.05, { ry: a, cast: false });
      add(root, G.box(0.6, 0.026, 0.045), goldDeep, Math.sin(a + 0.39) * 4.92, 0.088, Math.cos(a + 0.39) * 4.92, { ry: a + 0.39, cast: false });
    }
    // low octagonal dais under the altar, with wide polished steps
    add(root, new THREE.CylinderGeometry(2.17, 2.24, 0.09, 8), marble, 0, 0.075, ALTAR_POS.z, { ry: Math.PI / 8, cast: false });
    add(root, new THREE.TorusGeometry(2.13, 0.038, 6, 48), gold, 0, 0.125, ALTAR_POS.z, { rx: Math.PI / 2, cast: false });
    add(root, new THREE.CylinderGeometry(1.67, 1.76, 0.1, 8), ivory, 0, 0.15, ALTAR_POS.z, { ry: Math.PI / 8, cast: false });
    add(root, new THREE.TorusGeometry(1.65, 0.03, 6, 40), gold, 0, 0.205, ALTAR_POS.z, { rx: Math.PI / 2, cast: false });

    // royal blue runner from the doors to the altar
    const runnerTex = this._textTexture(256, 768, (ctx, w, h) => {
      ctx.fillStyle = '#164f65';
      ctx.fillRect(0, 0, w, h);
      const g = ctx.createLinearGradient(0, 0, w, 0);
      g.addColorStop(0, '#0b3e54'); g.addColorStop(0.5, '#267d96'); g.addColorStop(1, '#0b3e54');
      ctx.fillStyle = g;
      ctx.fillRect(24, 0, w - 48, h);
      ctx.strokeStyle = '#e3b65a'; ctx.lineWidth = 8; ctx.strokeRect(14, 14, w - 28, h - 28);
      ctx.strokeStyle = '#f8e3a9'; ctx.lineWidth = 2; ctx.strokeRect(29, 29, w - 58, h - 58);
      for (let i = 0; i < 8; i++) {
        const y = 80 + i * 88;
        ctx.save(); ctx.translate(w / 2, y); ctx.rotate(Math.PI / 4);
        ctx.fillStyle = i % 2 ? '#e3b65a' : '#d7eaea';
        ctx.fillRect(-17, -17, 34, 34);
        ctx.fillStyle = '#1b647b'; ctx.fillRect(-8, -8, 16, 16);
        ctx.restore();
      }
    });
    const runnerMat = this._ownMat(new THREE.MeshStandardMaterial({ map: runnerTex, roughness: 0.82 }));
    add(root, G.plane(1.48, 4.9), runnerMat, 0, 0.091, 0.7, { rx: -Math.PI / 2, cast: false, receive: true });
    for (const s of [-1, 1]) add(root, G.box(0.045, 0.025, 4.9), gold, s * 0.74, 0.095, 0.7, { cast: false });

    // ------------------------------------------------------------------
    // Apse walls: a bright half-octagon of five marble panels.
    // ------------------------------------------------------------------
    const archGeo = (w, h) => {
      const r = w / 2;
      const straight = h - r;
      const shape = new THREE.Shape();
      shape.moveTo(-r, 0);
      shape.lineTo(-r, straight);
      shape.absarc(0, straight, r, Math.PI, 0, true);
      shape.lineTo(r, 0);
      shape.closePath();
      const geo = new THREE.ShapeGeometry(shape, 24);
      const pos = geo.attributes.position;
      const uv = geo.attributes.uv;
      for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) + r) / w, pos.getY(i) / h);
      uv.needsUpdate = true;
      return geo;
    };
    const windowTex = this._textTexture(512, 768, (ctx, w, h) => {
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#fffdf2');
      bg.addColorStop(0.28, '#bde8ff');
      bg.addColorStop(0.62, '#5db7e8');
      bg.addColorStop(1, '#e9dca9');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      // sun of the eight winds
      const sx = w * 0.5, sy = h * 0.29;
      const sun = ctx.createRadialGradient(sx, sy, 12, sx, sy, 180);
      sun.addColorStop(0, 'rgba(255,255,244,1)');
      sun.addColorStop(0.3, 'rgba(255,236,168,.95)');
      sun.addColorStop(0.7, 'rgba(255,221,122,.28)');
      sun.addColorStop(1, 'rgba(255,225,140,0)');
      ctx.fillStyle = sun;
      ctx.fillRect(0, 0, w, h * 0.7);
      ctx.save();
      ctx.translate(sx, sy);
      for (let i = 0; i < 24; i++) {
        ctx.rotate(Math.PI * 2 / 24);
        ctx.fillStyle = i % 2 ? 'rgba(255,245,190,.55)' : 'rgba(255,228,135,.35)';
        ctx.beginPath();
        ctx.moveTo(48, -6);
        ctx.lineTo(245, -20);
        ctx.lineTo(245, 20);
        ctx.lineTo(48, 6);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = '#fff8d8';
      ctx.beginPath(); ctx.arc(0, 0, 58, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f1bf52';
      ctx.beginPath();
      for (let i = 0; i < 16; i++) { const rr = i % 2 ? 22 : 47; const a = i * Math.PI / 8 - Math.PI / 2; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
      ctx.closePath(); ctx.fill();
      ctx.restore();
      // soft clouds
      for (const [cx, cy, rr, al] of [[w * 0.22, h * 0.46, 74, 0.46], [w * 0.76, h * 0.52, 90, 0.42], [w * 0.48, h * 0.62, 110, 0.34], [w * 0.86, h * 0.34, 54, 0.3], [w * 0.12, h * 0.66, 88, 0.34]]) {
        const cg = ctx.createRadialGradient(cx, cy, 4, cx, cy, rr);
        cg.addColorStop(0, 'rgba(255,255,255,' + al + ')');
        cg.addColorStop(0.55, 'rgba(241,249,255,' + (al * 0.65) + ')');
        cg.addColorStop(1, 'rgba(241,249,255,0)');
        ctx.fillStyle = cg;
        ctx.fillRect(cx - rr, cy - rr, rr * 2, rr * 2);
      }
      // golden glass leading and little star panes
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = '#ffe1a0';
      ctx.lineWidth = 3;
      for (let i = 1; i < 6; i++) {
        ctx.beginPath(); ctx.moveTo(0, h * i / 6); ctx.lineTo(w, h * i / 6); ctx.stroke();
      }
      for (let i = 1; i < 4; i++) {
        ctx.beginPath(); ctx.moveTo(w * i / 4, 0); ctx.lineTo(w * i / 4, h); ctx.stroke();
      }
      ctx.globalAlpha = 1;
      for (let i = 0; i < 26; i++) {
        const x = (i * 173 + 31) % w, y = (i * 97 + 50) % h;
        ctx.fillStyle = 'rgba(255,249,221,.8)';
        ctx.beginPath(); ctx.arc(x, y, 1.5 + (i % 3), 0, Math.PI * 2); ctx.fill();
      }
    });
    const windowMat = this._ownMat(new THREE.MeshBasicMaterial({ map: windowTex, side: THREE.DoubleSide, toneMapped: false, fog: false }));
    this.templeWindows = [];
    this.interiorInfo = { style: 'sunlit-marble', columns: 8, windows: 0, mosaics: 1 };

    const faceAngles = [Math.PI / 2, Math.PI * 3 / 4, Math.PI, Math.PI * 5 / 4, Math.PI * 3 / 2];
    const R = 5.88;
    const panelW = 4.55;
    const panelH = 6.2;
    faceAngles.forEach((a, idx) => {
      const p = new THREE.Group();
      p.name = 'temple-apse-' + idx;
      p.position.set(Math.sin(a) * R, 0, Math.cos(a) * R);
      p.rotation.y = a;
      root.add(p);
      // marble wall slab
      add(p, G.box(panelW, panelH, 0.22), wallMat, 0, panelH / 2, 0, { receive: true });
      // blue and gold plinth
      add(p, G.box(panelW + 0.04, 0.56, 0.34), teal, 0, 0.28, -0.1);
      add(p, G.box(panelW + 0.06, 0.09, 0.37), gold, 0, 0.59, -0.1);
      add(p, G.box(panelW + 0.03, 0.07, 0.37), goldDeep, 0, 0.87, -0.1);
      // gilded cornice
      add(p, G.box(panelW + 0.16, 0.26, 0.44), gold, 0, panelH - 0.12, -0.1);
      add(p, G.box(panelW + 0.08, 0.1, 0.4), ivory, 0, panelH - 0.3, -0.11);
      add(p, G.box(panelW + 0.04, 0.055, 0.34), goldDeep, 0, panelH - 0.36, -0.1);
      // pilasters with gold capitals at the panel edges
      for (const s of [-1, 1]) {
        add(p, G.cyl(0.105, 0.15, panelH - 1.15, 12), marble, s * (panelW / 2 - 0.26), 0.55 + (panelH - 1.15) / 2, -0.12);
        add(p, G.cyl(0.18, 0.14, 0.16, 12), gold, s * (panelW / 2 - 0.26), panelH - 0.65, -0.12);
        add(p, G.cyl(0.16, 0.2, 0.14, 12), goldDeep, s * (panelW / 2 - 0.26), 0.98, -0.12);
        add(p, G.box(0.08, 0.28, 0.06), gold, s * (panelW / 2 - 0.26), panelH - 0.55, -0.22, { rz: 0.2 * s });
      }
      // arched windows on the three back panels, a blue-and-gold sanctuary window at the sides
      if (idx >= 1 && idx <= 3) {
        const ww = idx === 2 ? 2.95 : 2.25;
        const wh = idx === 2 ? 3.96 : 3.52;
        const by = idx === 2 ? 1.02 : 1.22;
        const framing = new THREE.Mesh(archGeo(ww + 0.26, wh + 0.25), goldDsMat);
        framing.position.set(0, by - 0.12, -0.125);
        p.add(framing);
        const glass = new THREE.Mesh(archGeo(ww, wh), windowMat);
        glass.position.set(0, by, -0.148);
        glass.name = 'temple-window-' + idx;
        p.add(glass);
        this.templeWindows.push(glass);
        // golden mullions
        const topGlass = by + wh;
        for (const q of [-0.25, 0.25]) add(p, G.box(0.07, wh * 0.77, 0.06), goldDsMat, q * ww, by + wh * 0.42, -0.18);
        add(p, G.box(ww * 0.92, 0.075, 0.07), goldDsMat, 0, by + wh * 0.68, -0.19);
        add(p, G.box(ww * 0.48, 0.06, 0.07), goldDsMat, 0, by + wh * 0.76, -0.19);
        // glowing sunburst medallion above the great window
        add(p, G.torus(0.28, 0.055, 7, 28), gold, 0, panelH - 0.88, -0.17);
        add(p, G.box(0.16, 0.16, 0.07), gold, 0, panelH - 0.88, -0.2, { rz: Math.PI / 4 });
        add(p, G.box(0.16, 0.16, 0.07), gold, 0, panelH - 0.88, -0.2);
        // a halo of light around the window
        const glowMat = this._ownMat(new THREE.SpriteMaterial({ map: softDotTexture(), color: idx === 2 ? '#fff5d1' : '#d9efff', transparent: true, opacity: idx === 2 ? 0.34 : 0.25, depthWrite: false, blending: THREE.AdditiveBlending }));
        const glow = new THREE.Sprite(glowMat);
        glow.position.set(Math.sin(a) * (R - 0.36), by + wh * 0.52, Math.cos(a) * (R - 0.36));
        glow.scale.set(idx === 2 ? 7.1 : 5.2, idx === 2 ? 7.1 : 5.2, 1);
        root.add(glow);
      } else {
        // end panels: tall azure niche with a golden eight-pointed wind star
        add(p, G.box(1.88, 3.28, 0.06), azure, 0, 3.1, -0.135);
        add(p, G.box(1.47, 2.88, 0.07), darkTeal, 0, 3.1, -0.17);
        add(p, G.torus(0.92, 0.065, 7, 40), gold, 0, 3.35, -0.22);
        add(p, G.torus(0.5, 0.04, 6, 32), gold, 0, 3.35, -0.23);
        add(p, G.box(0.6, 0.6, 0.06), gold, 0, 3.35, -0.25, { rz: Math.PI / 4 });
        add(p, G.box(0.6, 0.6, 0.06), gold, 0, 3.35, -0.25);
        add(p, G.sphere(0.18, 12, 8), ivory, 0, 3.35, -0.26, { scale: [1, 1, 0.4] });
        for (let k = 0; k < 4; k++) add(p, G.box(0.08, 1.5, 0.055), goldDeep, 0, 3.35, -0.2, { rz: k * Math.PI / 4 + Math.PI / 8 });
        add(p, G.torus(0.27, 0.05, 6, 24), gold, 0, panelH - 0.86, -0.17);
      }
    });

    // Above the marble apse, open heaven: a pale blue-gold sky is visible
    // between the columns. A soft bright dome far behind keeps the hall airy.
    const apseSkyTex = this._textTexture(512, 256, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#72bce7'); g.addColorStop(0.55, '#c2e7fb'); g.addColorStop(1, '#fff4d6');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 18; i++) {
        const x = (i * 127) % w, y = 40 + (i * 43) % 150;
        const cg = ctx.createRadialGradient(x, y, 2, x, y, 45 + i % 4 * 14);
        cg.addColorStop(0, 'rgba(255,255,255,.42)'); cg.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = cg; ctx.fillRect(x - 70, y - 70, 140, 140);
      }
    });
    const apseSky = this._ownMat(new THREE.MeshBasicMaterial({ map: apseSkyTex, side: THREE.BackSide, toneMapped: false, fog: false }));
    add(root, new THREE.SphereGeometry(17, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), apseSky, 0, 0.5, 0, { cast: false, receive: false });

    // ------------------------------------------------------------------
    // Eight fluted marble columns with gilded Corinthian capitals.
    // ------------------------------------------------------------------
    this.innerColumns = [];
    this.innerLampHeads = [];
    for (let i = 0; i < 8; i++) {
      const a = (i + 0.5) * Math.PI / 4;
      const x = Math.sin(a) * 5.05;
      const z = Math.cos(a) * 5.05;
      const col = new THREE.Group();
      col.name = 'temple-column-' + i;
      col.position.set(x, 0, z);
      col.rotation.y = a;
      // octagonal marble plinth with gold bands
      add(col, new THREE.CylinderGeometry(0.5, 0.55, 0.24, 8), ivory, 0, 0.12, 0, { ry: Math.PI / 8 });
      add(col, new THREE.CylinderGeometry(0.44, 0.47, 0.16, 12), marble, 0, 0.34, 0);
      add(col, G.torus(0.4, 0.05, 6, 20), gold, 0, 0.45, 0, { rx: Math.PI / 2 });
      // shafts (subtle fluting from eight slim marble ribs)
      add(col, new THREE.CylinderGeometry(0.28, 0.35, 4.22, 20), marble, 0, 2.64, 0);
      for (let k = 0; k < 8; k++) {
        const b = k * Math.PI / 4;
        add(col, new THREE.CylinderGeometry(0.034, 0.04, 4.0, 6), stdMat('#f6edda', { rough: 0.38 }), Math.sin(b) * 0.314, 2.64, Math.cos(b) * 0.304);
      }
      add(col, G.torus(0.3, 0.045, 6, 20), gold, 0, 1.25, 0, { rx: Math.PI / 2 });
      add(col, G.torus(0.29, 0.035, 6, 20), goldDeep, 0, 3.88, 0, { rx: Math.PI / 2 });
      // golden Corinthian capital: necking ring, bell, eight acanthus leaves, abacus
      add(col, G.torus(0.33, 0.055, 7, 22), gold, 0, 4.76, 0, { rx: Math.PI / 2 });
      add(col, new THREE.CylinderGeometry(0.49, 0.31, 0.32, 12), gold, 0, 4.94, 0);
      for (let k = 0; k < 8; k++) {
        const b = k * Math.PI / 4;
        add(col, G.sphere(0.15, 10, 8), goldDeep, Math.sin(b) * 0.33, 4.82, Math.cos(b) * 0.33, { scale: [0.72, 1.25, 0.5], rz: Math.sin(b) * 0.3 });
        add(col, G.cone(0.075, 0.25, 5), gold, Math.sin(b) * 0.45, 4.96, Math.cos(b) * 0.45, { rz: Math.sin(b) * 0.55, rx: -Math.cos(b) * 0.35 });
      }
      add(col, new THREE.CylinderGeometry(0.56, 0.47, 0.2, 8), ivory, 0, 5.2, 0, { ry: Math.PI / 8 });
      add(col, G.box(1.06, 0.09, 1.06), gold, 0, 5.33, 0);
      // glowing eight-point wind star on the column front
      const runeMat = this._ownMat(new THREE.MeshBasicMaterial({ color: '#ffe7a6', toneMapped: false, fog: false }));
      add(col, G.box(0.1, 0.1, 0.03), runeMat, 0, 2.36, 0.325, { rz: Math.PI / 4 });
      add(col, G.box(0.1, 0.1, 0.03), runeMat, 0, 2.36, 0.325);
      for (const s of [-1, 1]) add(col, G.sphere(0.055, 8, 6), runeMat, s * 0.19, 2.36, 0.24, { scale: [1, 1, 0.5], cast: false });
      root.add(col);
      this.innerColumns.push(col);
    }

    // golden ring entablature above the columns and a hanging chandelier
    add(root, new THREE.TorusGeometry(4.98, 0.16, 8, 64), gold, 0, 5.44, 0, { rx: Math.PI / 2 });
    add(root, new THREE.TorusGeometry(4.68, 0.07, 7, 56), goldDeep, 0, 5.62, 0, { rx: Math.PI / 2 });
    add(root, new THREE.TorusGeometry(4.28, 0.035, 6, 52), ivory, 0, 5.5, 0, { rx: Math.PI / 2 });
    for (let i = 0; i < 8; i++) {
      const a = (i + 0.5) * Math.PI / 4;
      tube(root, [[Math.sin(a) * 4.5, 5.46, Math.cos(a) * 4.5], [Math.sin(a) * 2.4, 6.12, Math.cos(a) * 2.4], [Math.sin(a) * 0.6, 6.45, Math.cos(a) * 0.6]], 0.065, goldDeep, 18, 5);
    }
    add(root, new THREE.TorusGeometry(2.55, 0.075, 8, 48), gold, 0, 5.08, 0, { rx: Math.PI / 2 });
    add(root, new THREE.TorusGeometry(1.65, 0.055, 7, 40), gold, 0, 4.76, 0, { rx: Math.PI / 2 });
    add(root, new THREE.TorusGeometry(0.82, 0.045, 7, 30), goldDeep, 0, 4.46, 0, { rx: Math.PI / 2 });
    const gemMat = this._ownMat(new THREE.MeshBasicMaterial({ color: '#fff1c2', toneMapped: false, fog: false }));
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4 + 0.12;
      add(root, G.sphere(0.09, 10, 8), gemMat, Math.sin(a) * 2.55, 5.0, Math.cos(a) * 2.55, { cast: false });
      tube(root, [[Math.sin(a) * 2.55, 5.02, Math.cos(a) * 2.55], [Math.sin(a) * 2.35, 4.45, Math.cos(a) * 2.35], [Math.sin(a) * 2.08, 4.12, Math.cos(a) * 2.08]], 0.026, gold, 12, 5);
      add(root, G.sphere(0.075, 10, 8), gemMat, Math.sin(a) * 2.08, 4.11, Math.cos(a) * 2.08, { cast: false });
    }
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      tube(root, [[0, 5.7, 0], [Math.sin(a) * 0.9, 5.3, Math.cos(a) * 0.9], [Math.sin(a) * 2.55, 5.08, Math.cos(a) * 2.55]], 0.022, gold, 12, 5);
    }

    // ------------------------------------------------------------------
    // Eight golden lampstands with living flames (the old darkness is gone).
    // ------------------------------------------------------------------
    this.innerFlames = [];
    const flameMat = stdMat('#ffbf5a', { rough: 0.3, emissive: '#ff7a22', emissiveIntensity: 1.8 });
    const flameCoreMat = stdMat('#fff5c4', { rough: 0.22, emissive: '#ffe39b', emissiveIntensity: 2.4 });
    for (let i = 0; i < 8; i++) {
      const a = Math.PI / 4 + i * Math.PI / 4;
      const x = Math.sin(a) * 4.28, z = Math.cos(a) * 4.28;
      add(root, new THREE.CylinderGeometry(0.25, 0.32, 0.12, 12), goldDeep, x, 0.1, z);
      add(root, G.cyl(0.055, 0.1, 0.72, 10), gold, x, 0.51, z);
      add(root, G.sphere(0.14, 10, 8), gold, x, 0.61, z, { scale: [1, 0.62, 1] });
      add(root, G.cyl(0.11, 0.045, 0.32, 12), gold, x, 0.94, z);
      add(root, new THREE.CylinderGeometry(0.34, 0.13, 0.17, 16), gold, x, 1.14, z);
      add(root, new THREE.CylinderGeometry(0.275, 0.3, 0.055, 16), goldDeep, x, 1.24, z);
      const flame = add(root, G.sphere(0.17, 12, 9), flameMat, x, 1.49, z, { scale: [0.8, 1.55, 0.8], cast: false, receive: false });
      add(root, G.sphere(0.075, 10, 8), flameCoreMat, x, 1.4, z, { scale: [0.8, 1.5, 0.8], cast: false, receive: false });
      this.innerFlames.push(flame);
      this.innerLampHeads.push({ flame, x, z });
    }
    this.templeCandleCount = this.innerFlames.length;

    // ------------------------------------------------------------------
    // Central "восьмирик" — white marble and gold, octagonal, with sockets.
    // ------------------------------------------------------------------
    const altar = new THREE.Group();
    altar.name = 'altar-octagon';
    altar.position.set(ALTAR_POS.x, 0, ALTAR_POS.z);
    root.add(altar);
    this.altar = altar;
    add(altar, new THREE.CylinderGeometry(1.06, 1.2, 0.16, 8), marble, 0, 0.08, 0, { ry: Math.PI / 8 });
    add(altar, new THREE.CylinderGeometry(1.08, 1.08, 0.045, 8), gold, 0, 0.18, 0, { ry: Math.PI / 8, cast: false });
    add(altar, new THREE.CylinderGeometry(0.75, 0.9, 0.25, 8), teal, 0, 0.32, 0, { ry: Math.PI / 8 });
    add(altar, new THREE.TorusGeometry(0.77, 0.035, 6, 24), gold, 0, 0.42, 0, { rx: Math.PI / 2 });
    add(altar, new THREE.CylinderGeometry(0.55, 0.68, 0.14, 8), ivory, 0, 0.52, 0, { ry: Math.PI / 8 });
    add(altar, new THREE.CylinderGeometry(0.48, 0.48, 0.022, 8), gold, 0, 0.6, 0, { ry: Math.PI / 8, cast: false });
    for (const s of [-1, 1]) add(altar, new THREE.TorusGeometry(0.15, 0.02, 6, 14), gold, s * 0.23, 0.617, 0, { rx: Math.PI / 2, cast: false });
    // eight tiny wind gems around the altar edge
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      add(altar, G.sphere(0.05, 8, 6), azure, Math.sin(a) * 0.88, 0.27, Math.cos(a) * 0.88, { scale: [1, 1, 0.7] });
    }
    this.altarTop = 0.62;
    this.altarGrail = this._makeGrail();
    this.altarGrail.scale.setScalar(0.78);
    this.altarGrail.position.set(-0.23, 0.64, 0);
    this.altarGrail.visible = false;
    altar.add(this.altarGrail);
    this.altarTooth = this._makeTooth();
    this.altarTooth.scale.setScalar(0.8);
    this.altarTooth.position.set(0.24, 0.92, 0);
    this.altarTooth.rotation.z = -0.18;
    this.altarTooth.visible = false;
    altar.add(this.altarTooth);

    // ------------------------------------------------------------------
    // Holy Grail pedestal, sealed by the eight winds: white marble + sapphire.
    // ------------------------------------------------------------------
    add(root, new THREE.CylinderGeometry(0.74, 0.86, 0.22, 8), teal, GRAIL_POS.x, 0.11, GRAIL_POS.z, { ry: Math.PI / 8 });
    add(root, new THREE.CylinderGeometry(0.56, 0.63, 0.47, 8), ivory, GRAIL_POS.x, 0.45, GRAIL_POS.z, { ry: Math.PI / 8 });
    add(root, new THREE.CylinderGeometry(0.44, 0.5, 0.08, 12), marble, GRAIL_POS.x, 0.72, GRAIL_POS.z);
    add(root, new THREE.TorusGeometry(0.51, 0.05, 6, 22), gold, GRAIL_POS.x, 0.74, GRAIL_POS.z, { rx: Math.PI / 2 });
    add(root, new THREE.TorusGeometry(0.58, 0.045, 6, 22), goldDeep, GRAIL_POS.x, 0.23, GRAIL_POS.z, { rx: Math.PI / 2 });
    this.grailGroup = this._makeGrail();
    this.grailGroup.position.set(GRAIL_POS.x, 0.78, GRAIL_POS.z);
    root.add(this.grailGroup);
    const grailHaloMat = this._ownMat(new THREE.SpriteMaterial({ map: softDotTexture(), color: '#bfefff', transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
    const grailHalo = new THREE.Sprite(grailHaloMat);
    grailHalo.scale.set(1.8, 1.8, 1);
    grailHalo.position.set(GRAIL_POS.x, 1.42, GRAIL_POS.z);
    root.add(grailHalo);
    this.grailHalo = grailHalo;
    const barrier = new THREE.Group();
    barrier.position.set(GRAIL_POS.x, 0, GRAIL_POS.z);
    root.add(barrier);
    this.grailBarrier = barrier;
    const shardMat = this._ownMat(new THREE.MeshBasicMaterial({ color: '#7fe1ff', transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      const shard = add(barrier, new THREE.OctahedronGeometry(0.15, 0), shardMat, Math.sin(a) * 0.72, 1.05, Math.cos(a) * 0.72, { scale: [0.75, 2.45, 0.75], cast: false, receive: false });
      shard.rotation.y = a;
      add(barrier, G.sphere(0.055, 8, 6), goldDeep, Math.sin(a) * 0.72, 0.42, Math.cos(a) * 0.72, { cast: false });
    }
    add(barrier, new THREE.TorusGeometry(0.75, 0.035, 6, 36), shardMat, 0, 1.65, 0, { rx: Math.PI / 2, cast: false, receive: false });
    add(barrier, new THREE.TorusGeometry(0.75, 0.035, 6, 36), shardMat, 0, 0.6, 0, { rx: Math.PI / 2, cast: false, receive: false });
    add(root, new THREE.TorusGeometry(0.85, 0.035, 6, 36), gold, GRAIL_POS.x, 0.86, GRAIL_POS.z, { rx: Math.PI / 2, cast: false });
    this.grailLight = new THREE.PointLight('#9cecff', 8.5, 5.2, 2);
    this.grailLight.position.set(GRAIL_POS.x, 1.4, GRAIL_POS.z + 0.3);
    root.add(this.grailLight);
    const grailLabelTex = this._textTexture(640, 140, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '900 66px Georgia, serif';
      ctx.lineWidth = 14; ctx.strokeStyle = 'rgba(7,40,65,.95)'; ctx.strokeText('СВЯТОЙ ГРААЛЬ', w / 2, h / 2);
      ctx.fillStyle = 'rgba(199,243,255,.98)'; ctx.fillText('СВЯТОЙ ГРААЛЬ', w / 2, h / 2);
    });
    const grailLabelMat = this._ownMat(new THREE.SpriteMaterial({ map: grailLabelTex, transparent: true, depthWrite: false, depthTest: false }));
    const grailLabel = new THREE.Sprite(grailLabelMat);
    grailLabel.scale.set(1.9, 0.42, 1);
    grailLabel.position.set(GRAIL_POS.x, 2.3, GRAIL_POS.z + 0.2);
    grailLabel.renderOrder = 6;
    root.add(grailLabel);
    this.grailLabel = grailLabel;

    // ------------------------------------------------------------------
    // Lifelike stone dragon on a white marble pedestal.
    // ------------------------------------------------------------------
    add(root, new THREE.CylinderGeometry(0.82, 0.98, 0.24, 8), teal, DRAGON_POS.x, 0.12, DRAGON_POS.z, { ry: Math.PI / 8 });
    add(root, new THREE.CylinderGeometry(0.6, 0.72, 0.42, 8), marble, DRAGON_POS.x, 0.47, DRAGON_POS.z, { ry: Math.PI / 8 });
    add(root, new THREE.TorusGeometry(0.74, 0.055, 6, 24), gold, DRAGON_POS.x, 0.67, DRAGON_POS.z, { rx: Math.PI / 2 });
    add(root, new THREE.CylinderGeometry(0.5, 0.56, 0.1, 8), goldDeep, DRAGON_POS.x, 0.71, DRAGON_POS.z, { ry: Math.PI / 8 });
    this._buildDragon(root, dragonStone, dragonLight, dragonDark);
    const toothLabelTex = this._textTexture(640, 140, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '900 64px Georgia, serif';
      ctx.lineWidth = 14; ctx.strokeStyle = 'rgba(66,37,8,.95)'; ctx.strokeText('ЗУБ ДРАКОНА', w / 2, h / 2);
      ctx.fillStyle = 'rgba(255,241,196,.98)'; ctx.fillText('ЗУБ ДРАКОНА', w / 2, h / 2);
    });
    const toothLabelMat = this._ownMat(new THREE.SpriteMaterial({ map: toothLabelTex, transparent: true, depthWrite: false, depthTest: false }));
    const toothLabel = new THREE.Sprite(toothLabelMat);
    toothLabel.scale.set(1.75, 0.39, 1);
    toothLabel.position.set(DRAGON_POS.x, 2.55, DRAGON_POS.z + 0.2);
    toothLabel.renderOrder = 6;
    root.add(toothLabel);
    this.toothLabel = toothLabel;

    // ------------------------------------------------------------------
    // Two praying marble angels and an ivory-and-gold iconostasis.
    // ------------------------------------------------------------------
    this.templeAngels = [];
    const angelMarble = stdMat('#fff9ea', { rough: 0.46, metal: 0.04 });
    const angelGold = stdMat('#ddb15a', { rough: 0.3, metal: 0.55 });
    const wingShape = new THREE.Shape();
    wingShape.moveTo(0, 0);
    wingShape.quadraticCurveTo(-0.2, 0.35, -0.56, 0.48);
    wingShape.quadraticCurveTo(-0.45, 0.73, -0.71, 0.91);
    wingShape.quadraticCurveTo(-0.37, 0.9, -0.4, 1.15);
    wingShape.quadraticCurveTo(-0.18, 0.99, 0, 1.06);
    wingShape.quadraticCurveTo(0.14, 0.8, 0.1, 0.56);
    wingShape.quadraticCurveTo(0.22, 0.45, 0.22, 0.28);
    wingShape.quadraticCurveTo(0.1, 0.14, 0, 0);
    const wingGeo = new THREE.ShapeGeometry(wingShape);
    const wingMat = new THREE.MeshStandardMaterial({ color: '#fff8e7', roughness: 0.52, metalness: 0.04, side: THREE.DoubleSide, emissive: '#ffe6ab', emissiveIntensity: 0.08 });
    for (const s of [-1, 1]) {
      const ang = new THREE.Group();
      ang.name = 'temple-angel-' + (s < 0 ? 'left' : 'right');
      const ax = s * 3.28, az = -4.12;
      ang.position.set(ax, 0, az);
      ang.rotation.y = -s * 0.2;
      add(ang, new THREE.CylinderGeometry(0.47, 0.56, 0.3, 8), ivory, 0, 0.15, 0, { ry: Math.PI / 8 });
      add(ang, new THREE.TorusGeometry(0.48, 0.04, 6, 20), gold, 0, 0.32, 0, { rx: Math.PI / 2 });
      add(ang, new THREE.CylinderGeometry(0.2, 0.37, 1.22, 12), angelMarble, 0, 0.95, 0);
      add(ang, new THREE.TorusGeometry(0.23, 0.03, 6, 18), gold, 0, 0.58, 0, { rx: Math.PI / 2 });
      add(ang, G.sphere(0.24, 12, 9), angelMarble, 0, 1.51, 0, { scale: [1.1, 0.72, 0.7] });
      add(ang, G.cyl(0.075, 0.085, 0.25, 10), angelMarble, 0, 1.68, 0.01);
      add(ang, G.sphere(0.155, 14, 10), angelMarble, 0, 1.88, 0.02, { scale: [0.92, 1.05, 0.92] });
      add(ang, G.sphere(0.07, 10, 8), angelMarble, 0, 1.82, 0.15, { scale: [0.72, 0.9, 0.7] });
      add(ang, new THREE.TorusGeometry(0.215, 0.03, 6, 24), angelGold, 0, 2.01, -0.02);
      for (const q of [-1, 1]) {
        limb(ang, [q * 0.22, 1.46, 0], [q * 0.34, 1.19, 0.11], 0.075, 0.115, angelMarble);
        limb(ang, [q * 0.34, 1.19, 0.11], [q * 0.045, 1.24, 0.24], 0.055, 0.07, angelMarble);
      }
      for (const q of [-1, 1]) {
        const w = new THREE.Mesh(wingGeo, wingMat);
        w.position.set(q * 0.2, 1.29, -0.12);
        w.rotation.z = q * 0.2;
        w.rotation.y = q * -0.12;
        w.scale.x = q * 1.2;
        w.castShadow = true;
        ang.add(w);
      }
      root.add(ang);
      this.templeAngels.push(ang);
    }

    // a hanging golden star lamp in the apse above the altar
    add(root, new THREE.TorusGeometry(0.5, 0.04, 6, 28), gold, 0, 4.05, -3.3, { rx: Math.PI / 2 });
    add(root, G.box(0.46, 0.46, 0.06), gold, 0, 4.05, -3.3, { rz: Math.PI / 4 });
    add(root, G.sphere(0.26, 14, 10), gemMat, 0, 4.05, -3.3, { scale: [1, 1, 0.4], cast: false });
    tube(root, [[0, 6.3, -3.3], [0, 5.2, -3.3], [0, 4.35, -3.3]], 0.026, goldDeep, 14, 5);

    this.interiorInfo.windows = this.templeWindows.length;
    this.interiorInfo.angels = this.templeAngels.length;
    this.interiorInfo.lampstands = this.templeCandleCount;
    root.visible = false;
  }

  _buildDragon(parent, stone, light, dark) {
    const g = new THREE.Group();
    g.name = 'stone-dragon';
    g.position.set(DRAGON_POS.x, 0.68, DRAGON_POS.z);
    g.rotation.y = -1.05;
    parent.add(g);
    this.dragonGroup = g;
    add(g, new THREE.TorusGeometry(0.58, 0.19, 8, 24, Math.PI * 1.45), dark, 0.02, 0.17, -0.06, { rx: Math.PI / 2, rz: 0.55 });
    add(g, new THREE.TorusGeometry(0.43, 0.15, 8, 22, Math.PI * 1.35), light, 0.0, 0.34, -0.02, { rx: Math.PI / 2, rz: 1.8 });
    tube(g, [[0.5, 0.17, -0.1], [0.82, 0.32, -0.35], [0.45, 0.56, -0.72], [-0.05, 0.3, -0.94]], 0.12, dark, 22, 6);
    // rising neck
    limb(g, [0, 0.3, 0.03], [0, 0.72, 0.15], 0.3, 0.34, stone);
    add(g, G.sphere(0.3, 14, 10), light, 0, 0.72, 0.15);
    limb(g, [0, 0.72, 0.15], [0, 1.08, 0.1], 0.25, 0.3, stone);
    limb(g, [0, 1.08, 0.1], [0, 1.42, 0.03], 0.21, 0.26, light);
    for (let i = 0; i < 3; i++) add(g, G.cone(0.075, 0.3, 7), boneMat(), 0, 0.72 + i * 0.26, -0.08, { rx: -0.35 });

    const head = new THREE.Group();
    head.position.set(0, 1.53, 0.04);
    g.add(head);
    this.dragonHead = head;
    add(head, G.sphere(0.43, 18, 13), stone, 0, 0, 0, { scale: [1.05, 0.86, 1.18] });
    add(head, G.sphere(0.3, 14, 10), light, 0, -0.09, 0.34, { scale: [0.98, 0.57, 1.25] });
    add(head, G.box(0.52, 0.05, 0.6), dark, 0, 0.16, 0.28, { rx: -0.12 });
    for (const s of [-1, 1]) {
      add(head, G.sphere(0.2, 12, 8), light, s * 0.25, 0.1, 0.05, { scale: [0.7, 0.65, 0.9] });
      add(head, G.sphere(0.076, 12, 8), this._ownMat(new THREE.MeshStandardMaterial({ color: '#ffd27d', emissive: '#ff860f', emissiveIntensity: 0.07, roughness: 0.3 })), s * 0.215, 0.078, 0.385, { scale: [1.1, 0.8, 0.5] });
      add(head, new THREE.ConeGeometry(0.085, 0.62, 9), stdMat('#d8ccb1', { rough: 0.6 }), s * 0.27, 0.42, -0.1, { rx: -0.45, rz: -s * 0.32 });
      add(head, G.sphere(0.045, 8, 6), dark, s * 0.085, -0.035, 0.61);
      add(head, new THREE.ConeGeometry(0.05, 0.25, 6), stdMat('#f5ecd5', { rough: 0.45 }), s * 0.26, 0.12, 0.42, { rx: -2.85 });
    }
    // The eyes are created with separate emissive materials below.
    this.dragonEyeMats = [];
    head.children.forEach((m) => {
      if (m.material && m.material.emissive && m.material.color.getHexString() === 'ffd27d') this.dragonEyeMats.push(m.material);
    });
    for (let i = 0; i < 4; i++) {
      add(head, G.cone(0.065, 0.24, 7), stdMat('#e6dcc3', { rough: 0.5 }), -0.21 + i * 0.14, 0.02, 0.5, { rx: Math.PI });
    }
    // lower jaw holding the Dragon Tooth
    const jaw = new THREE.Group();
    jaw.position.set(0, -0.07, 0.14);
    head.add(jaw);
    this.dragonJaw = jaw;
    add(jaw, G.sphere(0.28, 14, 10), stone, 0, -0.14, 0.25, { scale: [0.94, 0.38, 1.18] });
    add(jaw, G.box(0.4, 0.05, 0.48), dark, 0, -0.035, 0.24);
    for (let i = 0; i < 4; i++) {
      add(jaw, G.cone(0.055, 0.21, 7), stdMat('#e6dcc3', { rough: 0.5 }), -0.21 + i * 0.14, 0.045, 0.39, {});
    }
    this.toothMesh = this._makeTooth();
    this.toothMesh.position.set(0.02, -0.03, 0.51);
    this.toothMesh.scale.setScalar(0.76);
    this.toothMesh.rotation.z = 0.08;
    jaw.add(this.toothMesh);
    // folded stone wings, spread in the finale
    const wingShape = new THREE.Shape();
    wingShape.moveTo(0, 0);
    wingShape.lineTo(0.34, 0.7);
    wingShape.lineTo(1.3, 1.02);
    wingShape.lineTo(1.05, 0.44);
    wingShape.lineTo(1.7, 0.34);
    wingShape.lineTo(1.0, 0.03);
    wingShape.lineTo(1.2, -0.3);
    wingShape.lineTo(0.4, -0.13);
    wingShape.lineTo(0.2, -0.42);
    const wingGeo = new THREE.ShapeGeometry(wingShape);
    const wingMat = this._ownMat(new THREE.MeshStandardMaterial({ color: '#437568', roughness: 0.76, transparent: true, opacity: 0.9, side: THREE.DoubleSide, emissive: '#183e39', emissiveIntensity: 0.2 }));
    this.dragonWings = [];
    for (const s of [-1, 1]) {
      const w = new THREE.Group();
      w.position.set(s * 0.31, 1.29, -0.15);
      w.scale.set(s * 0.3, 0.3, 0.3);
      const wm = new THREE.Mesh(wingGeo, wingMat);
      wm.castShadow = true;
      w.add(wm);
      g.add(w);
      this.dragonWings.push({ group: w, side: s });
    }
    // little glowing heart on the altar-facing chest
    this.dragonBreath = new THREE.PointLight('#ffb760', 0.7, 3.4, 2);
    this.dragonBreath.position.set(0, 1.1, 0.5);
    g.add(this.dragonBreath);
    this.dragonRest = g.position.clone();
    function boneMat() { return stdMat('#d9cdb2', { rough: 0.64 }); }
  }

  _buildHud() {
    const runeButtons = WINDS.map((w, i) => `<button type="button" class="bn-rune" data-bn-rune="${i}" style="--a:${i * 45}deg;--na:${-i * 45}deg" aria-label="${w.name}"><span class="bn-rune-icon">${w.icon}</span><small>${w.name}</small></button>`).join('');
    const echoButtons = ECHO.map((e, i) => `<button type="button" class="bn-echo-btn" data-bn-echo="${i}" style="--c:${e.color}" aria-label="${e.name}"><span>${e.icon}</span><small>${e.name}</small></button>`).join('');
    const answers = RIDDLE.options.map((o, i) => `<button type="button" class="bn-answer" data-bn-answer="${o.id}"><kbd>${i + 1}</kbd>${o.label}</button>`).join('');
    this.el.innerHTML = [
      '<div class="bn-hud">',
      '  <div class="bn-top">',
      '    <div class="bn-title"><small>легенда Луговой</small><b>БОБОВОЕ ДРЕВО</b><span id="bn-chapter">ОГОРОД ЗА ДОМОМ №9</span></div>',
      '    <div class="bn-side">',
      '      <div class="bn-bag"><span class="bn-token" id="bn-bean-token"><i>🫘</i><b id="bn-beans">0 / 3</b></span><span class="bn-token" id="bn-grail-token"><i>🏆</i><b>Грааль</b></span><span class="bn-token" id="bn-tooth-token"><i>🦷</i><b>Зуб</b></span></div>',
      '      <button type="button" class="bn-exit" data-bn-exit>выйти <kbd>Esc</kbd></button>',
      '    </div>',
      '  </div>',
      '  <div class="bn-meter" id="bn-meter" hidden><span class="bn-meter-copy"><b>ПОДЪЁМ</b><small>до Храма Восьми Ветров</small></span><i><em id="bn-meter-fill"></em></i><span id="bn-meter-text">0 м</span></div>',
      '  <div class="bn-flash" id="bn-flash"></div>',
      '  <div class="bn-bottom">',
      '    <div class="bn-story"><b id="bn-objective"></b><span id="bn-story-text"></span></div>',
      '    <button type="button" class="bn-prompt" id="bn-prompt" hidden><kbd>E</kbd><span id="bn-prompt-text"></span></button>',
      '    <div class="bn-help" id="bn-help">WASD / стрелки — идти · E — действие · Esc — выйти</div>',
      '  </div>',
      '  <div class="bn-touch">',
      '    <div class="bn-dpad"><button type="button" data-bn-move="KeyW" aria-label="Вверх">▲</button><button type="button" data-bn-move="KeyA" aria-label="Влево">◀</button><button type="button" data-bn-move="KeyS" aria-label="Вниз">▼</button><button type="button" data-bn-move="KeyD" aria-label="Вправо">▶</button></div>',
      '    <button type="button" class="bn-touch-act" data-bn-touch-act aria-label="Действие">E</button>',
      '    <button type="button" class="bn-touch-jump" data-bn-jump aria-label="Прыжок">ПРЫЖОК</button>',
      '  </div>',
      '  <div class="bn-modal" id="bn-grail-modal" hidden>',
      '    <div class="bn-modal-card bn-grail-card">',
      '      <div class="bn-modal-kicker">ИСПЫТАНИЕ ПЕРВОЕ · ПЕЧАТЬ ВОСЬМИ ВЕТРОВ</div>',
      '      <h3>ЗАГАДКА ВОСЬМИ ВЕТРОВ</h3>',
      '      <p class="bn-modal-lead">Грааль откроется тому, кто пройдёт круг ветров: <b>сначала рассвет, потом гроза, потом тишина</b>. Нажми три знака подряд.</p>',
      `      <div class="bn-runes">${runeButtons}</div>`,
      '      <div class="bn-modal-status" id="bn-grail-feedback">Ждём три знака…</div>',
      '      <button type="button" class="bn-modal-close" data-bn-modal-close>Отойти</button>',
      '    </div>',
      '  </div>',
      '  <div class="bn-modal" id="bn-echo-modal" hidden>',
      '    <div class="bn-modal-card bn-echo-card">',
      '      <div class="bn-modal-kicker">ИСПЫТАНИЕ ВТОРОЕ · ЭХО ДРАКОНА</div>',
      '      <h3>РАЗБУДИ ДРАКОНА</h3>',
      '      <p class="bn-modal-lead">Каменный дракон спит. Он проснётся, если повторить эхо его сердца — четыре знака по порядку.</p>',
      `      <div class="bn-echo-row">${echoButtons}</div>`,
      '      <div class="bn-modal-status" id="bn-echo-feedback">Слушай эхо…</div>',
      '      <button type="button" class="bn-modal-close" data-bn-modal-close>Отойти</button>',
      '    </div>',
      '  </div>',
      '  <div class="bn-modal" id="bn-riddle-modal" hidden>',
      '    <div class="bn-modal-card bn-riddle-card">',
      '      <div class="bn-modal-kicker">ПОСЛЕДНИЙ ВОПРОС ДРАКОНА</div>',
      '      <h3>ЧТО СИЛЬНЕЕ ВРЕМЕНИ И ВЫШЕ ЗВЁЗД?</h3>',
      '      <p class="bn-modal-lead">Грааль ждёт ответа. Дракон смотрит на тебя с высоты восьми ветров.</p>',
      `      <div class="bn-riddle-options">${answers}</div>`,
      '      <div class="bn-modal-status" id="bn-riddle-feedback">Дракон ждёт ответа…</div>',
      '    </div>',
      '  </div>',
      '  <div class="bn-ending" id="bn-ending" hidden>',
      '    <div class="bn-ending-card">',
      '      <div class="bn-ending-kicker">ЛЕГЕНДА СЛОЖЕНА · ТЫ СНОВА НА ЛУГОВОЙ</div>',
      '      <h2>ЗОЛОТОЙ ВЕК<br>ЛУГОВОЙ</h2>',
      '      <p class="bn-ending-lead">«Дружба», — ответил ты. Грааль наполнился звёздной водой, дракон выпил её — и восьмигранный храм озарился золотым светом. Зуб вернулся в его корону.</p>',
      '      <p class="bn-ending-lead">Ты вернулся на Луговую — а над улицей уже звёздный дождь! Звёзды срываются с неба огненными лучами, золотые искры ложатся на крыши и траву, и вся улица сияет. Тебя ждут Вантей, Юрец, Тоха и Колян. С тех пор лето на Луговой длится дольше — и тот, кто посадит боб, услышит, как в небе бьёт крыльями старый друг.</p>',
      '      <div class="bn-ending-stats" id="bn-ending-stats"></div>',
      '      <div class="bn-ending-actions"><button type="button" class="bn-ending-again" data-bn-again>ЕЩЁ РАЗ</button><button type="button" class="bn-ending-done" data-bn-done>ДОМОЙ</button></div>',
      '    </div>',
      '  </div>',
      '</div>',
    ].join('\n');
    const $ = (sel) => this.el.querySelector(sel);
    this.objectiveEl = $('#bn-objective');
    this.storyEl = $('#bn-story-text');
    this.chapterEl = $('#bn-chapter');
    this.beansEl = $('#bn-beans');
    this.grailToken = $('#bn-grail-token');
    this.toothToken = $('#bn-tooth-token');
    this.promptEl = $('#bn-prompt');
    this.promptTextEl = $('#bn-prompt-text');
    this.helpEl = $('#bn-help');
    this.meterEl = $('#bn-meter');
    this.meterFill = $('#bn-meter-fill');
    this.meterText = $('#bn-meter-text');
    this.flashEl = $('#bn-flash');
    this.grailModal = $('#bn-grail-modal');
    this.echoModal = $('#bn-echo-modal');
    this.riddleModal = $('#bn-riddle-modal');
    this.endingEl = $('#bn-ending');
    this.endingStatsEl = $('#bn-ending-stats');
    this.grailFeedback = $('#bn-grail-feedback');
    this.echoFeedback = $('#bn-echo-feedback');
    this.riddleFeedback = $('#bn-riddle-feedback');
    this.runeEls = [...this.el.querySelectorAll('[data-bn-rune]')];
    this.echoEls = [...this.el.querySelectorAll('[data-bn-echo]')];
  }

  _bindDom() {
    this.el.querySelector('[data-bn-exit]')?.addEventListener('click', () => this.close());
    this.promptEl?.addEventListener('click', () => this._onAction());
    this.el.querySelectorAll('[data-bn-rune]').forEach((b) => b.addEventListener('click', () => this._runeClick(Number(b.dataset.bnRune))));
    this.el.querySelectorAll('[data-bn-echo]').forEach((b) => b.addEventListener('click', () => this._echoClick(Number(b.dataset.bnEcho))));
    this.el.querySelectorAll('[data-bn-answer]').forEach((b) => b.addEventListener('click', () => this._answerRiddle(b.dataset.bnAnswer)));
    this.el.querySelectorAll('[data-bn-modal-close]').forEach((b) => b.addEventListener('click', () => this._closeModal()));
    this.el.querySelector('[data-bn-again]')?.addEventListener('click', () => {
      this._playAgain();
    });
    this.el.querySelector('[data-bn-done]')?.addEventListener('click', () => this.close());
    this.el.querySelectorAll('[data-bn-move]').forEach((btn) => {
      const code = btn.dataset.bnMove;
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        try { btn.setPointerCapture(e.pointerId); } catch { /* ignore */ }
        this.keys.add(code);
        if (this.phase === 'climb' && (code === 'KeyW' || code === 'ArrowUp')) this.climbJumpQueued = true;
        btn.classList.add('held');
      });
      const release = () => {
        this.keys.delete(code);
        btn.classList.remove('held');
      };
      btn.addEventListener('pointerup', release);
      btn.addEventListener('pointercancel', release);
      btn.addEventListener('lostpointercapture', release);
    });
    this.el.querySelector('[data-bn-touch-act]')?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this._onAction();
    });
    this.el.querySelector('[data-bn-jump]')?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (this.phase === 'climb') this.climbJumpQueued = true;
    });
  }

  _playAgain() {
    if (this._restarting) return;
    this._restarting = true;
    const g = this.game;
    if (g.starfall) {
      g.starfall.dispose();
      g.starfall = null;
    }
    this.close();
    g.startMini(new BeanstalkMini(g));
  }

  _resetRun() {
    this.phase = 'yard';
    this.modal = null;
    this.modalCloseAt = 0;
    this.runTime = 0;
    this.beansFound = 0;
    this.beans.forEach((b) => {
      b.found = false;
      b.group.visible = true;
    });
    this.growthT = 0;
    this.climbY = 0;
    this.climbOn = null;
    this.climbRest = 0;
    this.climbVx = 0;
    this.climbVy = 0;
    this.climbJumpQueued = false;
    this.climbFacing = 1;
    this.climbFallCount = 0;
    this.climbLandings = 0;
    this.heroAirborne = false;
    this.finaleT = 0;
    this.endingT = 0;
    this.endingReturned = false;
    this.endingShown = false;
    this._starfallStarted = false;
    this.el?.classList.remove('starfall-mode');
    this.riddleShown = false;
    this.reward = 0;
    this.firstClear = false;
    this._rewarded = false;
    this.grailUnsealed = false;
    this.grailTaken = false;
    this.toothUnsealed = false;
    this.toothTaken = false;
    this.grailInput = [];
    this.echoInput = [];
    this.echoPlaying = false;
    this.echoAwait = false;
    this.echoPlayT = 0;
    this.echoShownIdx = -1;
    this.echoRetryAt = 0;
    this._rainAcc = 0;
    this.hero.root.visible = true;
    this.hero.root.position.set(HERO_START.x, 0, HERO_START.z);
    this.hero.root.rotation.y = Math.PI;
    this.heroSpeed = 0;
    this.heroMoving = false;
    this.growthTextShown = false;
    this.yardRoot.visible = true;
    this.stalkRoot.visible = false;
    this.stalkRoot.scale.set(1, 0.001, 1);
    this.topRoot.visible = false;
    this.interiorRoot.visible = false;
    this.cloudGroup.visible = true;
    this.bedSprouts.visible = false;
    this.grailGroup.visible = true;
    this.grailBarrier.visible = true;
    this.grailHalo.visible = true;
    this.grailLabel.visible = true;
    this.grailLight.intensity = 5.5;
    this.grailGroup.rotation.set(0, 0, 0);
    this.grailGroup.scale.setScalar(1);
    this.grailBarrier.rotation.set(0, 0, 0);
    this.grailBarrier.position.y = 0;
    this.toothMesh.visible = true;
    this.toothLabel.visible = true;
    this.dragonJaw.rotation.x = 0;
    this.dragonEyeMats.forEach((m) => { m.emissiveIntensity = 0.07; });
    this.dragonGroup.position.copy(this.dragonRest);
    this.dragonGroup.scale.setScalar(1);
    this.dragonBreath.intensity = 0.7;
    this.dragonWings.forEach(({ group, side }) => group.scale.set(side * 0.3, 0.3, 0.3));
    this.altarGrail.visible = false;
    this.altarTooth.visible = false;
    this.altarGrail.rotation.set(0, 0, 0);
    this.altarGrail.position.y = 0.64;
    this.altarTooth.rotation.set(0, 0, -0.18);
    this.altarTooth.position.y = 0.92;
    this.grailModal.hidden = true;
    this.echoModal.hidden = true;
    this.riddleModal.hidden = true;
    this.endingEl.hidden = true;
    this.flashEl.classList.remove('show');
    this._flashT = 0;
    this.shake = 0;
    this._finaleGrowl = false;
    this.keys.clear();
    this._clearParticles();
    this._setMood('day');
    this._updateHud();
  }

  _flash(text, tone = '', duration = 1.7) {
    this.flashEl.textContent = text;
    this.flashEl.className = `bn-flash show ${tone}`;
    this._flashT = duration;
  }

  _closeModal() {
    this.modal = null;
    this.modalCloseAt = 0;
    this.grailModal.hidden = true;
    this.echoModal.hidden = true;
    this.riddleModal.hidden = true;
    this.echoPlaying = false;
    this.echoAwait = false;
    this._paintEcho(-1);
  }

  _openGrailPuzzle() {
    if (this.grailUnsealed || this.grailTaken) return;
    this.modal = 'grail';
    this.grailInput = [];
    this.grailFeedback.textContent = 'Ждём три знака…';
    this.runeEls.forEach((e) => e.classList.remove('is-lit', 'is-wrong'));
    this.grailModal.hidden = false;
    this.echoModal.hidden = true;
    this.riddleModal.hidden = true;
    this.game.audio.sfx('modal');
    this._updateHud();
  }

  _runeClick(i) {
    if (this.modal !== 'grail' || this.grailUnsealed) return;
    if (i < 0 || i >= WINDS.length) return;
    this.grailInput.push(i);
    const n = this.grailInput.length;
    if (this.grailInput[n - 1] !== GRAIL_SEQ[n - 1]) {
      this.grailInput = [];
      this.runeEls.forEach((e) => e.classList.remove('is-lit'));
      this.runeEls[i]?.classList.add('is-wrong');
      this.grailFeedback.textContent = 'Ветер рассеял знаки. Начни круг заново.';
      this.game.audio.sfx('wrong');
      this.shake = Math.max(this.shake, 0.08);
      return;
    }
    this.runeEls[i]?.classList.add('is-lit');
    this.game.audio.sfx('tick');
    if (n < GRAIL_SEQ.length) {
      this.grailFeedback.textContent = `Ветер слушает… ${n} из ${GRAIL_SEQ.length}`;
      return;
    }
    this.grailUnsealed = true;
    this.grailBarrier.visible = false;
    this.grailGroup.scale.setScalar(1.08);
    this.grailFeedback.textContent = 'Печать рассыпалась! Святой Грааль свободен.';
    this.game.audio.sfx('unlock');
    this.shake = Math.max(this.shake, 0.22);
    this.modalCloseAt = this.t + 0.95;
    this._flash('ПЕЧАТЬ ВЕТРОВ ПАЛА!', 'good');
  }

  _openEchoPuzzle() {
    if (this.toothUnsealed || this.toothTaken) return;
    this.modal = 'echo';
    this.grailModal.hidden = true;
    this.echoModal.hidden = false;
    this.riddleModal.hidden = true;
    this._startEchoPlayback();
    this.game.audio.sfx('modal');
    this._updateHud();
  }

  _startEchoPlayback() {
    this.echoInput = [];
    this.echoPlaying = true;
    this.echoAwait = false;
    this.echoPlayT = 0;
    this.echoShownIdx = -1;
    this.echoRetryAt = 0;
    this.echoFeedback.textContent = 'Слушай эхо…';
    this._paintEcho(-1);
  }

  _paintEcho(i) {
    this.echoEls.forEach((el, k) => {
      el.classList.toggle('is-lit', k === i);
      el.classList.remove('is-wrong');
    });
  }

  _echoClick(i) {
    if (this.modal !== 'echo' || !this.echoAwait) return;
    if (i < 0 || i >= ECHO.length) return;
    this.echoInput.push(i);
    const n = this.echoInput.length;
    if (this.echoInput[n - 1] !== ECHO_SEQ[n - 1]) {
      this.echoEls[i]?.classList.add('is-wrong');
      this.echoInput = [];
      this.echoAwait = false;
      this.echoPlaying = false;
      this.echoFeedback.textContent = 'Не то… Эхо рассыпалось. Слушай снова.';
      this.echoRetryAt = this.t + 1.0;
      this.game.audio.sfx('wrong');
      this.shake = Math.max(this.shake, 0.08);
      return;
    }
    this.echoEls[i]?.classList.add('is-lit');
    this.game.audio.sfx('tick');
    if (n < ECHO_SEQ.length) {
      this.echoFeedback.textContent = `Эхо отзывается… ${n} из ${ECHO_SEQ.length}`;
      return;
    }
    this.toothUnsealed = true;
    this.echoAwait = false;
    this.echoPlaying = false;
    this.echoFeedback.textContent = 'Эхо совпало! Каменный дракон открыл глаза…';
    this._setDragonAwake(true);
    this.shake = Math.max(this.shake, 0.3);
    this.modalCloseAt = this.t + 1.05;
    this._flash('ЭХО ДРАКОНА ПРОСНУЛОСЬ!', 'good');
    this.game.audio.sfx('unlock');
  }

  _setDragonAwake(on) {
    this.dragonJaw.rotation.x = on ? 0.34 : 0;
    this.dragonEyeMats.forEach((m) => { m.emissiveIntensity = on ? 2.0 : 0.07; });
    this.dragonBreath.intensity = on ? 2.0 : 0.7;
  }

  _openRiddle() {
    this.modal = 'riddle';
    this.riddleFeedback.textContent = 'Дракон ждёт ответа…';
    this.el.querySelectorAll('.bn-answer').forEach((b) => b.classList.remove('is-wrong'));
    this.grailModal.hidden = true;
    this.echoModal.hidden = true;
    this.riddleModal.hidden = false;
    this.game.audio.sfx('modal');
    this._updateHud();
  }

  _answerRiddle(id) {
    if (this.modal !== 'riddle') return;
    if (id !== RIDDLE.correct) {
      this.riddleFeedback.textContent = id === 'glory'
        ? 'Слава уходит, как облако. Подумай, что остаётся навсегда.'
        : 'Дракон усмехается: не то. Вспомни, кто ждёт тебя дома.';
      this.el.querySelectorAll('.bn-answer').forEach((b) => b.classList.toggle('is-wrong', b.dataset.bnAnswer === id));
      this.game.audio.sfx('wrong');
      this.shake = Math.max(this.shake, 0.1);
      return;
    }
    this.riddleFeedback.textContent = 'ДРУЖБА!';
    this.game.audio.sfx('win');
    this._closeModal();
    this._beginEnding();
  }

  _grantReward() {
    if (this._rewarded) return;
    this._rewarded = true;
    const p = this.progress;
    const prev = p.beanstalk || { done: false, runs: 0, best: 0 };
    this.firstClear = !prev.done;
    this.reward = this.firstClear ? 500 : 100;
    p.beanstalk = {
      done: true,
      runs: (prev.runs || 0) + 1,
      best: prev.best && prev.best > 0 ? Math.min(prev.best, Math.round(this.runTime)) : Math.round(this.runTime),
    };
    this.game.addVibe(this.reward);
    this.game.save();
  }

  _beginEnding() {
    this.phase = 'ending';
    this.endingT = 0;
    this.endingShown = false;
    this.endingReturned = false;
    this._starfallStarted = false;
    this.riddleShown = true;
    this._grantReward();
    this.game.audio.sfx('win');
    this.shake = Math.max(this.shake, 0.35);
    this._flash('ЗОЛОТОЙ ВЕК ЛУГОВОЙ!', 'gold');
    for (let i = 0; i < 26; i++) {
      this._spawnSparkle((Math.random() - 0.5) * 9, 1.2 + Math.random() * 7, (Math.random() - 0.5) * 9 - 1, '#ffe38a', 0.16 + Math.random() * 0.2, 2.5);
    }
  }

  _returnToLugovaya() {
    if (this.endingReturned) return;
    this.endingReturned = true;
    const g = this.game;
    // Step out of the cutaway mini-game and back onto the real street.
    if (this._saved) {
      g.world.group.visible = this._saved.worldVisible;
      g.characters.forEach((c, i) => { c.root.visible = this._saved.chars[i] ?? true; });
      g.scene.background = this._saved.background;
      g.scene.fog = this._saved.fog;
      for (const item of this._saved.lights) item.l.visible = item.visible;
    }
    this.stageRoot.visible = false;
    this.hero.root.visible = false;
    this.el.classList.add('starfall-mode');
    // A slightly raised, open view of the street for the star shower.
    g.cam.pitch = 0.16;
    g.cam.dist = 9.4;
    g.snapCamera();
    g.startStarfall({ duration: 20 });
    this._starfallStarted = true;
    this.shake = 0;
  }

  _showEnding() {
    this.endingShown = true;
    const sec = this.runTime;
    const time = `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
    this.endingStatsEl.innerHTML = [
      '<div><b>3 / 3</b><span>боба найдено</span></div>',
      '<div><b>3 / 3</b><span>загадки разгадано</span></div>',
      `<div><b>${time}</b><span>время восхождения</span></div>`,
      `<div><b>+${this.reward}</b><span>вайба</span></div>`,
    ].join('');
    this.endingEl.hidden = false;
    this.endingEl.classList.add('show');
  }

  _takeBean(bean) {
    if (!bean || bean.found) return;
    bean.found = true;
    bean.group.visible = false;
    this.beansFound += 1;
    this.game.audio.sfx('pickup');
    for (let i = 0; i < 10; i++) {
      this._spawnSparkle(bean.x + (Math.random() - 0.5) * 0.2, 0.55 + Math.random() * 0.3, bean.z + (Math.random() - 0.5) * 0.2, '#ffe27a', 0.11 + Math.random() * 0.12, 1.5);
    }
    this._flash(`БОБ ${this.beansFound} / 3 НАЙДЕН!`, 'gold');
    if (this.beansFound >= 3) this._flash('ВСЕ ТРИ БОБА! ПОРА К ГРЯДКЕ!', 'gold');
  }

  _plantBeans() {
    if (this.beansFound < 3)  {
      this._flash('Нужно три волшебных боба!', 'warn');
      return;
    }
    this.beansFound = 3;
    this.phase = 'growing';
    this.growthT = 0;
    this.growthTextShown = false;
    this.bedSprouts.visible = true;
    this.stalkRoot.visible = true;
    this.stalkRoot.scale.set(1, 0.001, 1);
    this.game.audio.sfx('bell');
    this.shake = 0.35;
    this._flash('БОБЫ ПРОСЯТСЯ В НЕБО!', 'gold');
  }

  _reachTop() {
    if (this.phase !== 'climb') return;
    this.phase = 'platform';
    this.topRoot.visible = true;
    this.hero.root.position.set(0, TOP_Y, 3.28);
    this.hero.root.rotation.y = Math.PI;
    this._setMood('platform');
    this._snapCamera();
    this.game.audio.sfx('bell');
    this._flash('ВОСЬМИРИК! ХРАМ ВОСЬМИ ВЕТРОВ!', 'gold');
  }

  _enterTemple() {
    this.phase = 'temple';
    this.yardRoot.visible = false;
    this.stalkRoot.visible = false;
    this.topRoot.visible = false;
    this.cloudGroup.visible = false;
    this.interiorRoot.visible = true;
    this._setMood('temple');
    this.hero.root.position.set(0, 0, 3.4);
    this.hero.root.rotation.y = Math.PI;
    this._snapCamera();
    this.game.audio.sfx('modal');
    this._flash('ХРАМ ВОСЬМИ ВЕТРОВ', 'gold');
  }

  _takeGrail() {
    if (this.grailTaken) return;
    this.grailTaken = true;
    this.grailGroup.visible = false;
    this.grailBarrier.visible = false;
    this.grailHalo.visible = false;
    this.grailLabel.visible = false;
    this.grailLight.intensity = 0;
    this.game.audio.sfx('pickup');
    for (let i = 0; i < 16; i++) this._spawnSparkle(GRAIL_POS.x, 1.2 + Math.random() * 0.6, GRAIL_POS.z, '#a5f0ff', 0.1 + Math.random() * 0.14, 1.8);
    this._flash('СВЯТОЙ ГРААЛЬ У ТЕБЯ!', 'gold');
  }

  _takeTooth() {
    if (this.toothTaken) return;
    this.toothTaken = true;
    this.toothMesh.visible = false;
    this.toothLabel.visible = false;
    this.game.audio.sfx('pickup');
    for (let i = 0; i < 16; i++) this._spawnSparkle(DRAGON_POS.x, 1.3 + Math.random() * 0.7, DRAGON_POS.z, '#ffe3a1', 0.1 + Math.random() * 0.14, 1.8);
    this._flash('ЗУБ ДРАКОНА У ТЕБЯ!', 'gold');
  }

  _startFinale() {
    if (this.phase !== 'temple' || !this.grailTaken || !this.toothTaken) return;
    this.phase = 'finale';
    this.finaleT = 0;
    this.riddleShown = false;
    this.hero.root.position.set(0, 0, 2.15);
    this.hero.root.rotation.y = Math.PI;
    this.altarGrail.visible = true;
    this.altarTooth.visible = true;
    this._setMood('finale');
    this._flash('ГРААЛЬ И ЗУБ НА ВОСЬМИРИКЕ!', 'gold');
    this.game.audio.sfx('bell');
    this.shake = 0.45;
  }

  _onAction() {
    if (this.modal || this.phase === 'ending') return;
    const p = this._promptInfo();
    if (!p) return;
    if (p.kind === 'bean' && p.bean) this._takeBean(p.bean);
    else if (p.kind === 'bed') this._plantBeans();
    else if (p.kind === 'climbTop') this._reachTop();
    else if (p.kind === 'door') this._enterTemple();
    else if (p.kind === 'grail') {
      if (this.grailUnsealed) this._takeGrail();
      else this._openGrailPuzzle();
    } else if (p.kind === 'dragon') {
      if (this.toothUnsealed) this._takeTooth();
      else this._openEchoPuzzle();
    } else if (p.kind === 'altar') {
      if (this.grailTaken && this.toothTaken) this._startFinale();
      else this._flash('Восьмирик ждёт оба сокровища: Грааль и Зуб Дракона.', 'warn');
    }
    this._updateHud();
  }

  _promptInfo() {
    if (this.modal || this.phase === 'ending' || this.phase === 'growing' || this.phase === 'finale') return null;
    const h = this.hero.root.position;
    if (this.phase === 'yard') {
      let best = null;
      let bd = 1.35;
      for (const b of this.beans) {
        if (b.found) continue;
        const d = Math.hypot(h.x - b.x, h.z - b.z);
        if (d < bd) { bd = d; best = b; }
      }
      if (best) return { kind: 'bean', bean: best, text: 'Подобрать волшебный боб' };
      if (Math.hypot(h.x - BED.x, h.z - BED.z) < 1.55) {
        return this.beansFound >= 3
          ? { kind: 'bed', text: 'Посадить три боба в грядку' }
          : { kind: 'bed', text: `Грядка ждёт три боба (${this.beansFound}/3)` };
      }
      return null;
    }
    if (this.phase === 'climb') {
      return this.climbOn === this.climbPlatforms.length - 1 ? { kind: 'climbTop', text: 'Взобраться на восьмирик' } : null;
    }
    if (this.phase === 'platform') {
      return Math.hypot(h.x - DOOR.x, h.z - DOOR.z) < 1.4 ? { kind: 'door', text: 'Войти в Храм Восьми Ветров' } : null;
    }
    if (this.phase === 'temple') {
      const near = (x, z, r) => Math.hypot(h.x - x, h.z - z) < r;
      if (!this.grailTaken && near(GRAIL_POS.x, GRAIL_POS.z, 1.55)) {
        return { kind: 'grail', text: this.grailUnsealed ? 'Забрать Святой Грааль' : 'Разгадать загадку Грааля' };
      }
      if (!this.toothTaken && near(DRAGON_POS.x, DRAGON_POS.z, 1.7)) {
        return { kind: 'dragon', text: this.toothUnsealed ? 'Забрать Зуб Дракона' : 'Повторить эхо дракона' };
      }
      if (near(ALTAR_POS.x, ALTAR_POS.z, 1.45)) {
        return { kind: 'altar', text: this.grailTaken && this.toothTaken ? 'Совершить обряд на восьмирике' : 'Осмотреть восьмирик' };
      }
    }
    return null;
  }

  _updateHud() {
    if (!this.objectiveEl) return;
    const n = this.beansFound;
    const h = this.hero.root.position;
    this.beansEl.textContent = `${n} / 3`;
    this.grailToken.classList.toggle('got', this.grailTaken);
    this.toothToken.classList.toggle('got', this.toothTaken);
    this.el.querySelector('#bn-bean-token')?.classList.toggle('got', n >= 3);
    let objective = '';
    let story = '';
    let chapter = 'ОГОРОД ЗА ДОМОМ №9';
    let help = 'WASD / стрелки — идти · E — действие · Esc — выйти';
    if (this.phase === 'yard') {
      if (n < 3) {
        objective = `Найди волшебные бобы среди садовых вещей · ${n}/3`;
        story = `${this.heroDef.name}, огород за домом №9 хранит тайну. Говорят, три золотых боба прорастут до самого неба…`;
      } else {
        objective = 'Все три боба найдены! Посади их в грядку.';
        story = 'Бобы тёплые, будто в них спрятано солнце. Грядка ждёт!';
      }
    } else if (this.phase === 'growing') {
      chapter = 'ВЕЛИКАНСКИЙ РОСТ';
      objective = 'Бобовое древо растёт до неба!';
      story = 'Земля дрожит, зелёный стебель обвивает облака…';
      help = 'Смотри, как растёт древо…';
    } else if (this.phase === 'climb') {
      chapter = 'НЕБЕСНАЯ ЛОЗА';
      objective = `Прыгай по ветвям и лианам к Храму Восьми Ветров · ${Math.floor(this.climbY)} / ${Math.round(CLIMB_TOP)} м`;
      story = 'Лестницы нет — только сучья и лианы. Прыгай от ветки к ветке выше, к облакам и храму!';
      help = 'A / D — бежать по ветке · Пробел / W / ↑ — прыжок · E — забраться на восьмирик у вершины';
    } else if (this.phase === 'platform') {
      chapter = 'ВОСЬМИРИК';
      objective = 'Ты на восьмирике. Войди в Храм Восьми Ветров.';
      story = 'Восемь колонн, восемь ветров и один храм над облаками. Двери ждут.';
      help = 'WASD / стрелки — идти · E — войти в храм · Esc — выйти';
    } else if (this.phase === 'temple') {
      chapter = 'ХРАМ ВОСЬМИ ВЕТРОВ';
      if (!this.grailTaken && !this.toothTaken) objective = 'Пройди два испытания: загадку Грааля и эхо дракона.';
      else if (!this.grailTaken) objective = 'Осталось добыть Святой Грааль.';
      else if (!this.toothTaken) objective = 'Осталось добыть Зуб Дракона.';
      else objective = 'Оба сокровища у тебя! Подойди к восьмирику в центре храма.';
      story = !this.toothUnsealed ? 'Каменный дракон спит, а Печать Восьми Ветров хранит чашу.' : 'Зуб Дракона свободен, Грааль — в руках. Восьмирик ждёт обоих.';
      help = 'WASD / стрелки — идти · E — загадка / взять сокровище · Esc — выйти';
    } else if (this.phase === 'finale') {
      chapter = 'ПРОБУЖДЕНИЕ';
      objective = 'Восьмирик принял Грааль и Зуб. Дракон пробуждается…';
      story = 'Восемь ветров запели в один голос. Каменный дракон открывает глаза.';
      help = '';
    } else if (this.phase === 'ending') {
      chapter = 'ЗОЛОТОЙ ВЕК';
      objective = 'Легенда сложена!';
      story = this.endingReturned ? 'Ты вернулся на Луговую — над улицей звёздный дождь!' : 'Золотой век Луговой начинается.';
      help = '';
    }
    if (this.objectiveEl.textContent !== objective) this.objectiveEl.textContent = objective;
    if (this.storyEl.textContent !== story) this.storyEl.textContent = story;
    if (this.chapterEl.textContent !== chapter) this.chapterEl.textContent = chapter;
    if (this.helpEl.textContent !== help) {
      this.helpEl.textContent = help;
      this.helpEl.style.display = help ? '' : 'none';
    }
    this.meterEl.hidden = this.phase !== 'climb';
    if (this.phase === 'climb') {
      const pct = clamp(this.climbY / CLIMB_TOP, 0, 1) * 100;
      this.meterFill.style.height = `${pct.toFixed(1)}%`;
      this.meterText.textContent = `${Math.floor(this.climbY)} / ${Math.round(CLIMB_TOP)} м`;
    }
    const p = this._promptInfo();
    if (p) {
      this.promptTextEl.textContent = p.text;
      this.promptEl.hidden = false;
    } else {
      this.promptEl.hidden = true;
    }
  }

  _spawnSparkle(x, y, z, color, size = 0.13, speed = 2) {
    const mat = this._ownMat(new THREE.SpriteMaterial({
      map: softDotTexture(), color, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    const sprite = new THREE.Sprite(mat);
    sprite.position.set(x, y, z);
    sprite.scale.setScalar(size);
    this.stageRoot.add(sprite);
    const a = Math.random() * Math.PI * 2;
    this._particles.push({
      sprite, mat, mode: 'spark', life: 0.55 + Math.random() * 0.6, maxLife: 1.2,
      vx: Math.cos(a) * speed * (0.3 + Math.random() * 0.5), vy: 0.4 + Math.random() * speed * 0.65, vz: Math.sin(a) * speed * (0.3 + Math.random() * 0.5), gravity: 1.6,
    });
  }

  _spawnRain() {
    const mat = this._ownMat(new THREE.SpriteMaterial({
      map: softDotTexture(), color: Math.random() > 0.45 ? '#ffe58a' : '#fff2c1', transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    const sprite = new THREE.Sprite(mat);
    sprite.position.set((Math.random() - 0.5) * 12, 8 + Math.random() * 5, (Math.random() - 0.5) * 9 - 1.5);
    const size = 0.09 + Math.random() * 0.16;
    sprite.scale.setScalar(size);
    this.stageRoot.add(sprite);
    this._particles.push({
      sprite, mat, mode: 'rain', life: 4.4, maxLife: 4.4,
      vx: (Math.random() - 0.5) * 0.35, vy: -1.3 - Math.random() * 1.7, vz: (Math.random() - 0.5) * 0.25, gravity: 0.15,
    });
  }

  _updateParticles(dt) {
    for (let i = this._particles.length - 1; i >= 0; i--) {
      const p = this._particles[i];
      p.life -= dt;
      if (p.life <= 0 || (p.mode === 'rain' && p.sprite.position.y < 0.02)) {
        this.stageRoot.remove(p.sprite);
        this._ownMats.delete(p.mat);
        p.mat.dispose?.();
        this._particles.splice(i, 1);
        continue;
      }
      p.vy -= p.gravity * dt;
      p.sprite.position.x += p.vx * dt;
      p.sprite.position.y += p.vy * dt;
      p.sprite.position.z += p.vz * dt;
      p.sprite.material.opacity = Math.min(0.95, Math.max(0, p.life / p.maxLife) * 1.6);
    }
  }

  _clearParticles() {
    for (const p of this._particles) {
      this.stageRoot?.remove(p.sprite);
      this._ownMats.delete(p.mat);
      p.mat.dispose?.();
    }
    this._particles = [];
  }

  _tickFlash(dt) {
    if (this._flashT > 0) {
      this._flashT -= dt;
      if (this._flashT <= 0) this.flashEl.classList.remove('show');
    }
  }

  _updateAmbient(dt) {
    if (this.yardRoot.visible) {
      this.beans.forEach((b, i) => {
        if (b.found) return;
        b.group.position.y = b.baseY + Math.sin(this.t * 2.1 + i * 2.3) * 0.055;
        b.group.rotation.y = this.t * 0.6 + i * 0.8;
        const s = 1.05 + Math.sin(this.t * 3.1 + i) * 0.13;
        b.halo.scale.set(s, s, 1);
      });
    }
    for (const l of this._leaves) l.leaf.rotation.z = l.baseZ + Math.sin(this.t * 1.1 + l.phase) * 0.045;
    for (const c of this._clouds) c.g.position.x = c.baseX + Math.sin(this.t * 0.035 + c.phase) * c.amp;
    if (this.grailBarrier.visible) {
      this.grailBarrier.rotation.y += dt * 0.5;
      this.grailBarrier.position.y = Math.sin(this.t * 1.35) * 0.05;
    }
    if (this.grailHalo.visible) {
      const s = 1.72 + Math.sin(this.t * 1.8) * 0.12;
      this.grailHalo.scale.set(s, s, 1);
    }
    if (this.phase === 'temple' && !this.grailTaken) this.grailGroup.rotation.y = Math.sin(this.t * 0.8) * 0.13;
    for (const f of this.topFlames) f.scale.y = 1.35 + Math.sin(this.t * 7 + f.position.x) * 0.22;
    for (const f of this.innerFlames) f.scale.y = 1.3 + Math.sin(this.t * 8 + f.position.x) * 0.24;
    if (this.phase === 'finale' || this.phase === 'ending') {
      const f = this.phase === 'ending' ? 1 : ease(this.finaleT / 2.8);
      this.dragonWings.forEach(({ group, side }) => {
        const s = 0.3 + 0.78 * f;
        group.scale.set(side * s, s, s);
        group.rotation.z = side * (0.12 - 0.43 * f);
      });
      this.dragonGroup.position.y = this.dragonRest.y + f * 0.58 + Math.sin(this.t * 1.6) * 0.03 * f;
      this.dragonGroup.scale.setScalar(1 + f * 0.22);
      this.dragonJaw.rotation.x = Math.max(this.dragonJaw.rotation.x, 0.34);
      this.dragonEyeMats.forEach((m) => { m.emissiveIntensity = 2.0 + Math.sin(this.t * 6) * 0.25; });
      this.dragonBreath.intensity = 3.2 + Math.sin(this.t * 4.1) * 0.45;
      this.altarGrail.rotation.y += dt * 0.8;
      this.altarGrail.position.y = 0.64 + Math.sin(this.t * 2) * 0.025;
      this.altarTooth.rotation.y -= dt * 0.4;
      this.altarTooth.position.y = 0.92 + Math.sin(this.t * 2 + 1) * 0.025;
    }
  }

  _updateLights() {
    const h = this.hero.root.position;
    this.sun.target.position.set(h.x, h.y, h.z);
    this.sun.position.set(h.x - 5, h.y + 11, h.z + 8);
    this.hemi.position.set(h.x, h.y + 4, h.z + 2);
  }

  _updateGrowing(dt) {
    this.growthT = Math.min(GROW_DUR, this.growthT + dt);
    const g = ease(clamp(this.growthT / 2.85, 0, 1));
    this.stalkRoot.scale.y = Math.max(0.001, g);
    if (g > 0.82) this.topRoot.visible = true;
    if (this.growthT >= GROW_DUR) {
      this._startClimb();
    }
  }

  _startClimb() {
    this.phase = 'climb';
    const p = this.climbPlatforms[0];
    this.climbOn = 0;
    this.climbRest = 0;
    this.climbX = p.x;
    this.climbY = p.y;
    this.climbVx = 0;
    this.climbVy = 0;
    this.climbJumpQueued = false;
    this.climbFacing = 1;
    this.climbFallCount = 0;
    this.climbLandings = 0;
    this.heroAirborne = false;
    this.hero.root.position.set(p.x, p.y, CLIMB_Z);
    this.hero.root.rotation.y = Math.PI / 2;
    this.heroSpeed = 0;
    this.heroMoving = false;
    this._snapCamera();
    this._flash('ПРЫГАЙ ПО ВЕТВЯМ К ХРАМУ!', 'gold');
  }

  _updateWalk(dt, mode) {
    const mx = (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) - (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0);
    const mz = (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0) - (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0);
    const len = Math.hypot(mx, mz);
    const speed = mode === 'yard' ? 3.25 : 3.4;
    this.heroSpeed = len > 0 ? speed : 0;
    this.heroMoving = len > 0;
    if (len > 0) {
      const nx = mx / len;
      const nz = mz / len;
      const p = this.hero.root.position;
      p.x += nx * speed * dt;
      p.z += nz * speed * dt;
      const yaw = Math.atan2(nx, nz);
      const d = Math.atan2(Math.sin(yaw - this.hero.root.rotation.y), Math.cos(yaw - this.hero.root.rotation.y));
      this.hero.root.rotation.y += d * Math.min(1, dt * 11);
      if (mode === 'yard') {
        p.x = clamp(p.x, YARD.minX, YARD.maxX);
        p.z = clamp(p.z, YARD.minZ, YARD.maxZ);
        p.y = 0;
      } else if (mode === 'platform') {
        const r = Math.hypot(p.x, p.z);
        if (r > 3.42) { p.x *= 3.42 / r; p.z *= 3.42 / r; }
        if (r < 1.8) { p.x *= 1.8 / Math.max(r, 0.001); p.z *= 1.8 / Math.max(r, 0.001); }
        p.y = TOP_Y;
      } else {
        const r = Math.hypot(p.x, p.z);
        if (r > 5.25) { p.x *= 5.25 / r; p.z *= 5.25 / r; }
        p.y = 0;
      }
    }
  }

  _updateClimb(dt) {
    const left = this.keys.has('KeyA') || this.keys.has('ArrowLeft');
    const right = this.keys.has('KeyD') || this.keys.has('ArrowRight');
    const input = (right ? 1 : 0) - (left ? 1 : 0);
    this.climbVx = input * CLIMB_SPEED;
    if (input) this.climbFacing = input;

    if (this.climbJumpQueued) {
      this.climbJumpQueued = false;
      if (this.climbOn !== null) {
        this.climbVy = CLIMB_JUMP_V;
        this.climbOn = null;
        this.game.audio.sfx('jump');
        this.shake = Math.max(this.shake, 0.05);
        for (let i = 0; i < 6; i++) {
          this._spawnSparkle(this.climbX + (Math.random() - 0.5) * 0.45, this.climbY + 0.08, CLIMB_Z + 0.1, '#d8f58e', 0.07 + Math.random() * 0.08, 1.0);
        }
      }
    }

    if (this.climbOn !== null) {
      const p = this.climbPlatforms[this.climbOn];
      this.climbX += this.climbVx * dt;
      this.climbY = p.y;
      this.climbVy = 0;
      if (this.climbX < p.x - p.w / 2 || this.climbX > p.x + p.w / 2) {
        // walked off the leaf pad — gravity takes over
        this.climbOn = null;
        this.climbVy = -0.15;
      }
    } else {
      const prevY = this.climbY;
      this.climbVy -= CLIMB_GRAVITY * dt;
      this.climbX = clamp(this.climbX + this.climbVx * dt, -3.05, 3.05);
      this.climbY += this.climbVy * dt;
      if (this.climbVy < 0) {
        for (let i = this.climbPlatforms.length - 1; i >= 0; i--) {
          const p = this.climbPlatforms[i];
          if (this.climbX >= p.x - p.w / 2 && this.climbX <= p.x + p.w / 2 && prevY >= p.y - 0.001 && this.climbY <= p.y) {
            this.climbOn = i;
            this.climbRest = i;
            this.climbY = p.y;
            this.climbVy = 0;
            this.climbVx = 0;
            this.climbLandings++;
            this.game.audio.sfx('pop');
            for (let k = 0; k < 3; k++) {
              this._spawnSparkle(this.climbX + (Math.random() - 0.5) * 0.35, this.climbY + 0.04, CLIMB_Z + 0.1, '#c9ef8b', 0.055 + Math.random() * 0.05, 0.7);
            }
            break;
          }
        }
      }
      if (this.climbOn === null && this.climbY < -0.4) this._climbFallRespawn();
    }

    this.heroAirborne = this.climbOn === null;
    this.heroSpeed = Math.abs(this.climbVx);
    this.heroMoving = this.climbOn !== null && Math.abs(this.climbVx) > 0.2;
    this.hero.root.position.set(this.climbX, this.climbY, CLIMB_Z);
    const targetYaw = this.climbFacing > 0 ? Math.PI / 2 : -Math.PI / 2;
    const d = Math.atan2(Math.sin(targetYaw - this.hero.root.rotation.y), Math.cos(targetYaw - this.hero.root.rotation.y));
    this.hero.root.rotation.y += d * Math.min(1, dt * 12);
  }

  _climbFallRespawn() {
    this.climbFallCount++;
    const idx = this.climbRest ?? 0;
    const p = this.climbPlatforms[idx] || this.climbPlatforms[0];
    this.climbOn = idx;
    this.climbX = p.x;
    this.climbY = p.y;
    this.climbVx = 0;
    this.climbVy = 0;
    this.climbJumpQueued = false;
    this.heroAirborne = false;
    this._flash('ВЕТЕР СОРВАЛ! НАЗАД НА ВЕТКУ!', 'warn', 0.9);
    this.shake = Math.max(this.shake, 0.15);
  }

  _updateFinale(dt) {
    this.finaleT += dt;
    if (!this._finaleGrowl && this.finaleT > 1.4) {
      this._finaleGrowl = true;
      this._flash('ДРАКОН ОТКРЫВАЕТ ГЛАЗА…', 'gold', 0.85);
      this.shake = Math.max(this.shake, 0.28);
    }
    if (this.finaleT > 3.15 && !this.riddleShown) {
      this.riddleShown = true;
      this._openRiddle();
    }
  }

  _updateEnding(dt) {
    this.endingT += dt;
    if (!this.endingReturned && this.endingT >= 0.95) this._returnToLugovaya();
    if (this.endingReturned && !this.endingShown && this.endingT >= 2.6) this._showEnding();
  }

  _tickModal(dt) {
    if (this.modal !== 'echo') return;
    if (this.echoPlaying) {
      this.echoPlayT += dt;
      const idx = Math.floor(this.echoPlayT / 0.62);
      if (idx !== this.echoShownIdx) {
        this.echoShownIdx = idx;
        this._paintEcho(idx < ECHO_SEQ.length ? ECHO_SEQ[idx] : -1);
        if (idx < ECHO_SEQ.length) this.game.audio.sfx('tick');
      }
      if (idx >= ECHO_SEQ.length) {
        this.echoPlaying = false;
        this.echoAwait = true;
        this.echoShownIdx = -1;
        this._paintEcho(-1);
        this.echoFeedback.textContent = 'Теперь повтори эхо: четыре знака по порядку.';
      }
    } else if (this.echoRetryAt && this.t >= this.echoRetryAt) {
      this.echoRetryAt = 0;
      this._startEchoPlayback();
    }
  }

  update(dt) {
    dt = Math.min(dt || 0, 0.05);
    this.t += dt;
    this.runTime += dt;
    this.shake = Math.max(0, this.shake - dt * 1.5);
    this._tickFlash(dt);
    this._updateParticles(dt);
    this._updateAmbient(dt);
    this.heroSpeed = 0;
    this.heroMoving = false;
    this.heroAirborne = false;
    if (this.modalCloseAt && this.t >= this.modalCloseAt) {
      this.modalCloseAt = 0;
      this._closeModal();
    }
    if (this.modal) this._tickModal(dt);
    else if (this.phase === 'yard') this._updateWalk(dt, 'yard');
    else if (this.phase === 'growing') this._updateGrowing(dt);
    else if (this.phase === 'climb') this._updateClimb(dt);
    else if (this.phase === 'platform') this._updateWalk(dt, 'platform');
    else if (this.phase === 'temple') this._updateWalk(dt, 'temple');
    else if (this.phase === 'finale') this._updateFinale(dt);
    else if (this.phase === 'ending') this._updateEnding(dt);
    this.hero.update(dt, { speed: this.heroSpeed, moving: this.heroMoving, riding: false, airborne: Boolean(this.heroAirborne) });
    this._updateLights();
    this._updateHud();
  }

  _frameCamera(pos, target, fov) {
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    if (aspect < 1.3) {
      const k = Math.min(2.25, 1.3 / aspect);
      pos.sub(target).multiplyScalar(k).add(target);
    }
    return { pos, target, fov };
  }

  getCamera() {
    if (this.endingReturned) return null;
    const hy = this.hero.root.position.y;
    const hx = this.hero.root.position.x;
    let pos;
    let target;
    let fov = 42;
    if (this.phase === 'yard') {
      pos = new THREE.Vector3(0, 5.5, 13.0);
      target = new THREE.Vector3(0, 2.3, -0.7);
      fov = 42;
    } else if (this.phase === 'growing') {
      const k = ease(clamp(this.growthT / GROW_DUR / 0.62, 0, 1));
      pos = new THREE.Vector3(0.8 * k, 5.5 + 24.9 * k, 13.0 + 3.0 * k);
      target = new THREE.Vector3(0,2.3 + 24.5 * k, -0.7 + 0.55 * k);
      fov = 42 + 4 * k;
    } else if (this.phase === 'climb') {
      pos = new THREE.Vector3(0, this.climbY + 3.35, 8.9);
      target = new THREE.Vector3(0, this.climbY + 1.05, 0.45);
      fov = 45;
    } else if (this.phase === 'platform') {
      pos = new THREE.Vector3(0, TOP_Y + 5.6, 11.3);
      target = new THREE.Vector3(0, TOP_Y + 2.3, 0.2);
      fov = 42;
    } else if (this.phase === 'temple') {
      pos = new THREE.Vector3(0, 5.8, 12.4);
      target = new THREE.Vector3(0, 2.25, -0.8);
      fov = 44;
    } else {
      const f = this.phase === 'ending' ? Math.min(1, this.endingT / 2.4) : Math.min(1, this.finaleT / 3.2);
      const k = ease(f);
      pos = new THREE.Vector3(0, 5.8 + 1.2 * k, 12.4 + 2.6 * k);
      target = new THREE.Vector3(0, 2.25 + 0.8 * k, -0.8 - 0.35 * k);
      fov = 44 + 2 * k;
    }
    if (this.shake > 0) {
      pos.x += Math.sin(this.t * 83) * this.shake * 0.24;
      pos.y += Math.cos(this.t * 69) * this.shake * 0.16;
      target.x += Math.sin(this.t * 83) * this.shake * 0.08;
    }
    return this._frameCamera(pos, target, fov);
  }

  _snapCamera() {
    const cam = this.getCamera();
    this.game.camera.position.copy(cam.pos);
    this.game.camera.fov = cam.fov;
    this.game.camera.updateProjectionMatrix();
    this.game.camera.lookAt(cam.target);
    this.game.cam.look.copy(cam.target);
    this.game.cam.fov = cam.fov;
    this.game.cam.init = true;
  }

  onKeyDown(e) {
    const code = e.code;
    if (this.phase === 'ending') {
      if (this.endingShown && (code === 'KeyR' || code === 'Enter')) {
        e.preventDefault();
        this._playAgain();
      }
      return;
    }
    if (this.modal) {
      const m = /^(?:Digit|Numpad)([1-8])$/.exec(code);
      if (m) {
        e.preventDefault();
        const n = Number(m[1]) - 1;
        if (this.modal === 'grail') this._runeClick(n);
        else if (this.modal === 'echo') this._echoClick(n);
        else if (this.modal === 'riddle' && RIDDLE.options[n]) this._answerRiddle(RIDDLE.options[n].id);
      }
      return;
    }
    if (this.phase === 'climb' && (code === 'Space' || code === 'KeyW' || code === 'ArrowUp')) {
      e.preventDefault();
      if (!e.repeat) this.climbJumpQueued = true;
      return;
    }
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) {
      if (code.startsWith('Arrow')) e.preventDefault();
      this.keys.add(code);
      return;
    }
    if (code === 'KeyE' || code === 'Space' || code === 'Enter') {
      e.preventDefault();
      if (!e.repeat) this._onAction();
    }
  }

  onKeyUp(e) {
    this.keys.delete(e.code);
  }

  dispose() {
    const g = this.game;
    this._clearParticles();
    if (this.stageRoot) g.scene.remove(this.stageRoot);
    for (const m of this._ownMats) m.dispose?.();
    for (const t of this._ownTex) t.dispose?.();
    this._ownMats.clear();
    this._ownTex.clear();
    this.stageRoot = null;
    if (this._saved) {
      g.world.group.visible = this._saved.worldVisible;
      g.characters.forEach((c, i) => { c.root.visible = this._saved.chars[i] ?? true; });
      g.scene.background = this._saved.background;
      g.scene.fog = this._saved.fog;
      for (const item of this._saved.lights) item.l.visible = item.visible;
      this._saved = null;
    }
    super.dispose();
  }
}
