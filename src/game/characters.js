import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { G, mesh, mergeParts, clamp, damp, bakeStatic } from './utils.js';
import { makeCanvas } from './textures.js';

export const CHARACTER_DEFS = [
  {
    id: 'vantey',
    name: 'Вантей',
    alias: 'Леонардо',
    role: 'Леонардо · лидер, придумщик и меломан',
    color: '#2f6291',
    accent: '#e2b24b',
    scale: 0.94,
    skin: '#e6b48e',
    hair: '#d6b276',
    hairStyle: 'messy',
    bandanaColor: '#3e83ba',
    pants: '#374353',
    shoes: '#eee6d6',
    sole: '#3e7fae',
    outfit: 'polo',
    shirtColor: '#2d5f8f',
    collarColor: '#234b75',
    cuffColor: '#234b75',
    headphoneAccent: '#7cb8de',
    eyeColor: '#3f6a8a',
    hat: null,
    glasses: false,
  },
  {
    id: 'yurets',
    name: 'Юрец',
    alias: 'Рафаэль',
    role: 'Рафаэль · добрый шутник, немного неудачливый',
    color: '#ad4639',
    accent: '#e5c28c',
    scale: 0.872,
    scaleX: 0.9,
    scaleZ: 0.93,
    skin: '#e7b38d',
    hair: '#dcc185',
    hairStyle: 'messy',
    bandanaColor: '#b84a3c',
    pants: '#596676',
    shoes: '#e5dfd1',
    sole: '#813c33',
    outfit: 'sweater',
    collarColor: '#8f3b32',
    eyeColor: '#4f7368',
    hat: null,
    glasses: false,
  },
  {
    id: 'tokha',
    name: 'Тоха',
    alias: 'Микеланджело',
    role: 'Микеланджело · молчун-добряк, человек дела',
    color: '#b55d2f',
    accent: '#445d4e',
    scale: 0.986,
    scaleX: 1.045,
    scaleZ: 1.03,
    skin: '#dca982',
    hair: '#2d2722',
    hairStyle: 'crop',
    bandanaColor: '#df8835',
    pants: '#323c36',
    shoes: '#37332e',
    sole: '#d8c8a8',
    darkLaces: true,
    outfit: 'jacket',
    jacketColor: '#b55d2f',
    jacketDark: '#8e4521',
    innerColor: '#3a332c',
    collarColor: '#6f4b33',
    zipColor: '#e6c07a',
    cuffColor: '#934820',
    eyeColor: '#3a2b22',
    hat: null,
    glasses: false,
  },
  {
    id: 'kolyan',
    name: 'Колян',
    alias: 'Донателло',
    role: 'Донателло · рыжий мечтатель, эрудит и меломан',
    color: '#66518c',
    accent: '#e1a95e',
    scale: 0.972,
    skin: '#e8b892',
    hair: '#b9603a',
    hairStyle: 'swept',
    bandanaColor: '#7e5aae',
    pants: '#454a55',
    shoes: '#604b3c',
    sole: '#e3d4b4',
    outfit: 'radio',
    jacketColor: '#66518c',
    collarColor: '#4e3c70',
    innerColor: '#eee3ca',
    cuffColor: '#553f7d',
    glassesColor: '#342e2a',
    eyeColor: '#4e6a45',
    hat: null,
    glasses: true,
  },
];

// ---------------------------------------------------------------------------
// Material / geometry helpers
// ---------------------------------------------------------------------------
const matCache = new Map();
export function stdMat(color, { rough = 0.84, metal = 0.0, emissive = null, emissiveIntensity = 1, flat = false, transparent = false, opacity = 1 } = {}) {
  const key = JSON.stringify([color, rough, metal, emissive, emissiveIntensity, flat, transparent, opacity]);
  if (!matCache.has(key)) {
    matCache.set(
      key,
      new THREE.MeshStandardMaterial({
        color,
        roughness: rough,
        metalness: metal,
        emissive: emissive ?? '#000000',
        emissiveIntensity,
        flatShading: flat,
        transparent,
        opacity,
      }),
    );
  }
  return matCache.get(key);
}

const rbCache = new Map();
function RB(w, h, d, r = 0.06, seg = 3) {
  const key = `${w}_${h}_${d}_${r}_${seg}`;
  if (!rbCache.has(key)) rbCache.set(key, new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2, h / 2, d / 2)));
  return rbCache.get(key);
}

const halfSphereCache = new Map();
function halfSphere(r) {
  if (!halfSphereCache.has(r)) {
    halfSphereCache.set(r, new THREE.SphereGeometry(r, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.5));
  }
  return halfSphereCache.get(r);
}

function add(parent, geo, material, x = 0, y = 0, z = 0, opts = {}) {
  const m = mesh(geo, material, x, y, z, opts);
  parent.add(m);
  return m;
}

function stripeTexture({ base, stripes = [], seed = 1, noiseAlpha = 0.05, size = [256, 384] }) {
  const canvas = makeCanvas(size[0], size[1], (ctx, w, h) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    for (const s of stripes) {
      ctx.fillStyle = s.color;
      ctx.fillRect(0, s.y * h, w, s.h * h);
      if (s.shadow) {
        ctx.fillStyle = 'rgba(0,0,0,0.12)';
        ctx.fillRect(0, (s.y + s.h) * h - 2, w, 3);
      }
    }
    // cloth grain
    let a = seed * 7919;
    const rnd = () => {
      a = (a * 1664525 + 1013904223) >>> 0;
      return a / 4294967296;
    };
    for (let i = 0; i < 3200; i++) {
      ctx.fillStyle = rnd() > 0.5 ? `rgba(255,255,255,${noiseAlpha})` : `rgba(0,0,0,${noiseAlpha})`;
      const x = rnd() * w;
      const y = rnd() * h;
      ctx.fillRect(x, y, 1 + rnd() * 2, 1 + rnd() * 2);
    }
    // soft vertical shading
    const g = ctx.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, 'rgba(0,0,0,0.16)');
    g.addColorStop(0.22, 'rgba(255,255,255,0.05)');
    g.addColorStop(0.62, 'rgba(255,255,255,0.02)');
    g.addColorStop(1, 'rgba(0,0,0,0.18)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function printTexture(lines, { fg = '#f8ecd4', weight = 800, family = '"Manrope Variable", Arial, sans-serif', size = [384, 160] } = {}) {
  const c = makeCanvas(size[0], size[1], (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = fg;
    lines.forEach((line, i) => {
      const cy = lines.length === 1 ? h / 2 : h * (0.3 + i * 0.42);
      const fs = i === 0 ? h * 0.42 : h * 0.21;
      ctx.font = `${weight} ${fs}px ${family}`;
      let s = fs;
      while (ctx.measureText(line.text).width > w * 0.92 && s > 10) {
        s -= 2;
        ctx.font = `${weight} ${s}px ${family}`;
      }
      ctx.fillText(line.text, w / 2, cy);
    });
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// Big bold football jersey number (used by the derby football kit).
function jerseyNumberTexture(number, color = '#fffdf3') {
  const c = makeCanvas(256, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const text = String(number);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.font = '900 172px "Arial", sans-serif';
    ctx.lineWidth = 12;
    ctx.strokeStyle = 'rgba(8, 24, 16, 0.42)';
    ctx.strokeText(text, w / 2, h / 2 + 10);
    ctx.fillStyle = color;
    ctx.fillText(text, w / 2, h / 2 + 10);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function tubeBetween(parent, a, b, radius, material, segments = 8) {
  const va = new THREE.Vector3(...a);
  const vb = new THREE.Vector3(...b);
  const dir = vb.clone().sub(va);
  const len = dir.length();
  const m = new THREE.Mesh(G.cyl(radius, radius, len, segments), material);
  m.position.copy(va).add(vb).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

// ---------------------------------------------------------------------------
// Character
// ---------------------------------------------------------------------------
export class Character {
  constructor(def, index) {
    this.def = def;
    this.index = index;
    this.root = new THREE.Group();
    this.root.name = `char-${def.id}`;
    this.root.scale.set(def.scaleX ?? def.scale, def.scale, def.scaleZ ?? def.scale);
    this.rig = new THREE.Group();
    this.rig.position.y = 0.075;
    this.root.add(this.rig);
    this.baseRigY = 0.075;
    this.parts = {};
    this.phase = index * 1.7;
    this.time = index * 2.1;
    this.moveBlend = 0;
    this.danceBlend = 0;
    this.danceTimer = 0;
    this.blinkTimer = 0;
    this.nextBlink = 2.2 + index * 0.7;
    this.isActive = index === 0;
    this._build();
  }

  _build() {
    const d = this.def;
    const rig = this.rig;
    const skin = stdMat(d.skin, { rough: 0.74 });
    const skinDark = stdMat(new THREE.Color(d.skin).multiplyScalar(0.88), { rough: 0.78 });
const football = d.outfit === 'football';
const pantsColor = football ? d.kitShorts : d.pants;
const pants = stdMat(pantsColor, { rough: 0.9 });
const pantsDark = stdMat(new THREE.Color(pantsColor).multiplyScalar(0.8), { rough: 0.92 });
// Footballers wear shorts over the thighs and long socks from the knee down.
const sockMat = football ? stdMat(d.kitSocks, { rough: 0.88 }) : pants;
const sockTrim = football ? stdMat(d.kitHoops ? d.kitShirt : d.kitTrim, { rough: 0.86 }) : pantsDark;
    const shoe = stdMat(d.shoes, { rough: 0.72 });
    const sole = stdMat(d.sole, { rough: 0.86 });
    const hairMat = stdMat(d.hair, { rough: 0.9 });
    const dark = stdMat('#202527', { rough: 0.65 });
    const white = stdMat('#f7f2e7', { rough: 0.55 });
this.mats = { skin, pants, shoe, hairMat, shorts: pants, socks: sockMat };

    // ---- Pelvis and legs ------------------------------------------------
    add(rig, RB(0.46, 0.23, 0.29, 0.1), pants, 0, 0.92, 0);
    add(rig, RB(0.47, 0.055, 0.3, 0.025), pantsDark, 0, 1.0, 0);

    const makeLeg = (side) => {
      const hip = new THREE.Group();
      hip.position.set(side * 0.13, 0.91, 0);
      rig.add(hip);
add(hip, RB(0.2, 0.45, 0.225, 0.075), pants, 0, -0.225, 0);
add(hip, G.box(0.205, 0.035, 0.23), pantsDark, 0, -0.37, 0);
if (football) add(hip, RB(0.205, 0.045, 0.23, 0.022), stdMat(d.kitTrim, { rough: 0.84 }), 0, -0.428, 0);
      const knee = new THREE.Group();
      knee.position.set(0, -0.45, 0);
      hip.add(knee);
add(knee, RB(0.185, 0.43, 0.205, 0.07), sockMat, 0, -0.215, 0);
if (football) add(knee, RB(0.19, 0.055, 0.212, 0.028), sockTrim, 0, -0.06, 0);
      // a patch / cargo pocket for a lived-in look
      if (d.outfit === 'polo' || d.outfit === 'radio') {
        add(knee, RB(0.06, 0.16, 0.17, 0.025), pantsDark, side * 0.095, -0.2, 0);
      }
      const shoeGroup = new THREE.Group();
      shoeGroup.position.set(0, -0.43, 0);
      knee.add(shoeGroup);
      add(shoeGroup, RB(0.225, 0.14, 0.38, 0.06), shoe, 0, -0.005, 0.075);
      add(shoeGroup, RB(0.238, 0.045, 0.4, 0.022), sole, 0, -0.078, 0.075);
      add(shoeGroup, RB(0.2, 0.08, 0.1, 0.03), shoe, 0, 0.01, 0.25);
      // laces / shoe stripes
      const laceMat = d.darkLaces ? white : sole;
      for (let i = 0; i < 3; i++) {
        add(shoeGroup, G.box(0.15, 0.022, 0.025), laceMat, 0, 0.063 - i * 0.006, 0.03 + i * 0.065);
      }
      add(shoeGroup, G.box(0.17, 0.05, 0.03), sole, 0, 0.0, 0.2);
      return { hip, knee, shoe: shoeGroup };
    };
    this.parts.legL = makeLeg(-1);
    this.parts.legR = makeLeg(1);

    // ---- Torso ----------------------------------------------------------
    const torsoGroup = new THREE.Group();
    torsoGroup.position.set(0, 0.91, 0);
    rig.add(torsoGroup);
    this.parts.torso = torsoGroup;

    // Outfit materials
let shirtMat;
let upperArmMat;
let forearmMat;
if (d.outfit === 'football') {
  // Derby football kit: a textured cloth jersey (green-white hoops for Gory,
  // solid red with white trim for Baburino), short sleeves and bare forearms.
  const trim = d.kitTrim || '#f4f1e4';
  const stripes = d.kitHoops
    ? [
        { y: 0.1, h: 0.07, color: trim, shadow: true },
        { y: 0.3, h: 0.07, color: trim, shadow: true },
        { y: 0.5, h: 0.07, color: trim, shadow: true },
        { y: 0.7, h: 0.07, color: trim, shadow: true },
        { y: 0.9, h: 0.075, color: trim, shadow: true },
      ]
    : [{ y: 0.905, h: 0.065, color: trim }];
  const tx = stripeTexture({ base: d.kitShirt, seed: 5, stripes });
  shirtMat = new THREE.MeshStandardMaterial({ map: tx, roughness: 0.86 });
  upperArmMat = stdMat(d.kitShirt, { rough: 0.86 });
  forearmMat = skin;
} else if (d.outfit === 'polo') {
      const tx = stripeTexture({
        base: d.shirtColor,
        seed: 1,
        stripes: [
          { y: 0.17, h: 0.03, color: '#f2e7cd', shadow: true },
          { y: 0.235, h: 0.02, color: '#e6b34d' },
          { y: 0.43, h: 0.034, color: '#f2e7cd', shadow: true },
          { y: 0.505, h: 0.02, color: '#e6b34d' },
          { y: 0.71, h: 0.034, color: '#f2e7cd', shadow: true },
          { y: 0.785, h: 0.02, color: '#e6b34d' },
          { y: 0.92, h: 0.055, color: '#1f4268' },
        ],
      });
      shirtMat = new THREE.MeshStandardMaterial({ map: tx, roughness: 0.86 });
      upperArmMat = stdMat(d.shirtColor, { rough: 0.86 });
      forearmMat = skin;
    } else if (d.outfit === 'sweater') {
      const tx = stripeTexture({
        base: '#e6d9c0',
        seed: 2,
        stripes: [
          { y: 0.12, h: 0.025, color: '#c77862' },
          { y: 0.2, h: 0.055, color: '#a54437', shadow: true },
          { y: 0.33, h: 0.026, color: '#6b625e' },
          { y: 0.4, h: 0.05, color: '#a54437', shadow: true },
          { y: 0.56, h: 0.032, color: '#d08a70' },
          { y: 0.68, h: 0.052, color: '#a54437', shadow: true },
          { y: 0.84, h: 0.026, color: '#6b625e' },
          { y: 0.9, h: 0.075, color: '#8d382f' },
        ],
      });
      shirtMat = new THREE.MeshStandardMaterial({ map: tx, roughness: 0.95 });
      upperArmMat = shirtMat;
      forearmMat = shirtMat;
    } else if (d.outfit === 'jacket') {
      shirtMat = stdMat(d.jacketColor, { rough: 0.88 });
      upperArmMat = shirtMat;
      forearmMat = shirtMat;
    } else {
      shirtMat = stdMat(d.jacketColor, { rough: 0.9 });
      upperArmMat = shirtMat;
      forearmMat = shirtMat;
    }
    this.mats.shirt = shirtMat;

    const torsoMesh = add(torsoGroup, RB(0.52, 0.55, 0.31, 0.11), shirtMat, 0, 0.275, 0);
    this.parts.torsoMesh = torsoMesh;

// Collar / outfit-specific shell details
if (d.outfit === 'football') {
  const trim = stdMat(d.kitTrim || '#f4f1e4', { rough: 0.86 });
  // football shirt collar and the little round chest crest
  add(torsoGroup, RB(0.255, 0.08, 0.07, 0.032), trim, 0, 0.535, 0.075);
  add(torsoGroup, RB(0.18, 0.06, 0.035, 0.018), trim, 0, 0.48, 0.157);
  add(torsoGroup, G.cyl(0.038, 0.038, 0.012, 16), trim, -0.115, 0.39, 0.162, { rx: Math.PI / 2 });
  add(torsoGroup, G.cyl(0.022, 0.022, 0.016, 16), stdMat(d.kitHoops ? d.kitShirt : '#b5222b', { rough: 0.82 }), -0.115, 0.39, 0.169, { rx: Math.PI / 2 });
  if (d.kitNumber !== undefined && d.kitNumber !== null) {
    const numMat = new THREE.MeshStandardMaterial({
      map: jerseyNumberTexture(d.kitNumber, d.kitNumberColor || '#fffdf3'),
      transparent: true,
      roughness: 0.86,
      depthWrite: false,
    });
    const frontNum = new THREE.Mesh(G.plane(0.185, 0.185), numMat);
    frontNum.position.set(0, 0.295, 0.163);
    torsoGroup.add(frontNum);
    const backNum = new THREE.Mesh(G.plane(0.27, 0.27), numMat);
    backNum.position.set(0, 0.31, -0.163);
    backNum.rotation.y = Math.PI;
    torsoGroup.add(backNum);
  }
} else if (d.outfit === 'polo') {
      // polo collar
      add(torsoGroup, RB(0.26, 0.09, 0.07, 0.03), stdMat(d.collarColor, { rough: 0.86 }), 0, 0.535, 0.08);
      add(torsoGroup, G.box(0.034, 0.14, 0.022), stdMat('#e4d8be', { rough: 0.8 }), 0, 0.46, 0.163);
      // chest print
      const print = new THREE.Mesh(
        G.plane(0.25, 0.105),
        new THREE.MeshStandardMaterial({
          map: printTexture([{ text: 'ЛУГОВАЯ' }, { text: '4 ДРУГА · BAND' }], { fg: '#f7ead2' }),
          transparent: true,
          roughness: 0.9,
          depthWrite: false,
        }),
      );
      print.position.set(0.01, 0.33, 0.1575);
      torsoGroup.add(print);
      // brown cross-body strap and satchel
      const leather = stdMat('#71482e', { rough: 0.72 });
      add(torsoGroup, RB(0.065, 0.8, 0.032, 0.02), leather, -0.015, 0.27, 0.158, { rz: 0.58 });
      add(torsoGroup, RB(0.065, 0.8, 0.032, 0.02), leather, -0.015, 0.27, -0.155, { rz: -0.58 });
      add(torsoGroup, RB(0.21, 0.23, 0.13, 0.045), leather, 0.29, 0.08, 0.03, { rz: 0.08 });
      add(torsoGroup, RB(0.215, 0.1, 0.14, 0.035), stdMat('#5d3a26', { rough: 0.72 }), 0.29, 0.16, 0.035, { rz: 0.08 });
      add(torsoGroup, G.box(0.055, 0.035, 0.02), stdMat('#d6ae66', { rough: 0.38, metal: 0.6 }), 0.28, 0.11, 0.1);
    } else if (d.outfit === 'sweater') {
      add(torsoGroup, RB(0.27, 0.095, 0.25, 0.07), stdMat(d.collarColor, { rough: 0.95 }), 0, 0.545, -0.025);
      add(torsoGroup, G.box(0.025, 0.2, 0.02), stdMat('#d8d4c6', { rough: 0.9 }), 0, 0.43, 0.16);
      add(torsoGroup, RB(0.07, 0.035, 0.02, 0.015), stdMat('#a7a79b', { rough: 0.5, metal: 0.4 }), 0, 0.41, 0.17);
    } else if (d.outfit === 'jacket') {
      // open jacket showing the dark jumper underneath
      add(torsoGroup, RB(0.2, 0.5, 0.04, 0.025), stdMat(d.innerColor, { rough: 0.95 }), 0, 0.275, 0.156);
      add(torsoGroup, G.box(0.022, 0.5, 0.018), stdMat(d.zipColor, { rough: 0.7 }), 0, 0.275, 0.179);
      // corduroy collar
      const cord = stdMat(d.collarColor, { rough: 0.95 });
      add(torsoGroup, RB(0.2, 0.11, 0.055, 0.025), cord, -0.14, 0.51, 0.13, { rz: -0.42, rx: -0.1 });
      add(torsoGroup, RB(0.2, 0.11, 0.055, 0.025), cord, 0.14, 0.51, 0.13, { rz: 0.42, rx: -0.1 });
      // pocket flaps
      add(torsoGroup, RB(0.14, 0.07, 0.025, 0.02), stdMat(d.jacketDark, { rough: 0.9 }), -0.15, 0.11, 0.156);
      add(torsoGroup, RB(0.14, 0.07, 0.025, 0.02), stdMat(d.jacketDark, { rough: 0.9 }), 0.15, 0.11, 0.156);
      add(torsoGroup, G.box(0.032, 0.25, 0.02), stdMat(d.zipColor, { rough: 0.72 }), 0.17, 0.31, 0.168, { rz: -0.06 });
    } else {
      // Kolyan's knitted purple jacket over a light shirt, with a cassette player on a strap
      add(torsoGroup, G.box(0.025, 0.48, 0.022), stdMat(d.collarColor, { rough: 0.7 }), 0, 0.275, 0.158);
      add(torsoGroup, RB(0.56, 0.085, 0.33, 0.07), stdMat(d.collarColor, { rough: 0.9 }), 0, 0.05, 0);
      add(torsoGroup, RB(0.19, 0.45, 0.035, 0.03), stdMat(d.innerColor, { rough: 0.9 }), 0, 0.29, 0.157);
      add(torsoGroup, G.box(0.022, 0.43, 0.02), stdMat(d.collarColor, { rough: 0.75 }), 0.085, 0.29, 0.18);
      add(torsoGroup, G.box(0.022, 0.43, 0.02), stdMat(d.collarColor, { rough: 0.75 }), -0.085, 0.29, 0.18);
      for (let i = 0; i < 4; i++) {
        add(torsoGroup, G.sphere(0.021, 8, 6), stdMat(d.collarColor, { rough: 0.55 }), 0.015, 0.14 + i * 0.085, 0.181);
      }
      const collar = stdMat(d.collarColor, { rough: 0.94 });
      add(torsoGroup, RB(0.2, 0.095, 0.06, 0.03), collar, -0.135, 0.525, 0.125, { rz: -0.46, rx: -0.1 });
      add(torsoGroup, RB(0.2, 0.095, 0.06, 0.03), collar, 0.135, 0.525, 0.125, { rz: 0.46, rx: -0.1 });
      // ribbed hem and cuffs of the jacket
      for (const s of [-1, 1]) {
        add(torsoGroup, RB(0.13, 0.075, 0.03, 0.02), stdMat(d.cuffColor, { rough: 0.92 }), s * 0.17, 0.075, 0.158);
      }
      // a pocket cassette player — Kolyan always has a mixtape on him
      const strap = stdMat('#3d3029', { rough: 0.82 });
      add(torsoGroup, RB(0.03, 0.58, 0.022, 0.012), strap, -0.105, 0.36, 0.171, { rz: 0.68 });
      add(torsoGroup, RB(0.03, 0.58, 0.022, 0.012), strap, 0.105, 0.36, 0.171, { rz: -0.68 });
      const radio = new THREE.Group();
      radio.position.set(0.02, 0.145, 0.235);
      radio.rotation.z = -0.05;
      torsoGroup.add(radio);
      const radioDark = stdMat('#2c3136', { rough: 0.5 });
      add(radio, RB(0.25, 0.165, 0.085, 0.03), radioDark, 0, 0, 0);
      add(radio, RB(0.15, 0.085, 0.03, 0.02), stdMat('#151d21', { rough: 0.25, metal: 0.2 }), -0.025, 0.015, 0.052);
      for (const s of [-1, 1]) {
        add(radio, G.cyl(0.021, 0.021, 0.022, 12), stdMat('#e5d3ac', { rough: 0.45 }), -0.025 + s * 0.038, 0.015, 0.072, { rx: Math.PI / 2 });
        add(radio, G.cyl(0.008, 0.008, 0.026, 8), stdMat('#2a2723', { rough: 0.5 }), -0.025 + s * 0.038, 0.015, 0.078, { rx: Math.PI / 2 });
      }
      add(radio, G.box(0.026, 0.11, 0.018), stdMat(d.accent, { rough: 0.55 }), 0.093, 0.005, 0.056);
      add(radio, G.cyl(0.017, 0.017, 0.02, 10), stdMat('#e7b04a', { rough: 0.4, emissive: '#8f5a17', emissiveIntensity: 0.35 }), 0.093, 0.055, 0.058, { rx: Math.PI / 2 });
      add(radio, G.cyl(0.007, 0.007, 0.2, 6), stdMat('#b8b2a0', { rough: 0.4, metal: 0.5 }), 0.12, 0.18, -0.015, { rz: -0.25 });
      for (let i = 0; i < 3; i++) {
        add(radio, G.box(0.034, 0.014, 0.018), stdMat('#f0e2c5', { rough: 0.55 }), 0.077, -0.04 + i * 0.025, 0.057);
      }
    }

    // neck & collar junction
    add(torsoGroup, G.cyl(0.072, 0.082, 0.12, 14), skin, 0, 0.575, 0);
    add(torsoGroup, G.torus(0.075, 0.022, 8, 16), shirtMat, 0, 0.555, 0, { rx: Math.PI / 2 });

    // ---- Arms -----------------------------------------------------------
    const makeArm = (side) => {
      const arm = new THREE.Group();
      arm.position.set(side * 0.322, 0.47, 0);
      torsoGroup.add(arm);
      add(arm, RB(0.17, 0.3, 0.19, 0.075), upperArmMat, 0, -0.14, 0);
    if (d.outfit === 'football') {
      add(arm, RB(0.178, 0.045, 0.2, 0.03), stdMat(d.kitTrim, { rough: 0.86 }), 0, -0.265, 0);
    } else if (d.outfit === 'polo' || d.outfit === 'radio' || d.outfit === 'jacket') {
        add(arm, RB(0.178, 0.045, 0.2, 0.03), stdMat(d.cuffColor, { rough: 0.86 }), 0, -0.265, 0);
      }
      const elbow = new THREE.Group();
      elbow.position.set(0, -0.285, 0);
      arm.add(elbow);
      add(elbow, RB(0.14, 0.27, 0.16, 0.06), forearmMat, 0, -0.13, 0);
      if (d.outfit === 'polo' && side === -1) {
        // wristwatch on the left arm
        add(elbow, G.cyl(0.087, 0.087, 0.045, 12), stdMat('#3b322b', { rough: 0.7 }), 0, -0.235, 0);
        add(elbow, G.cyl(0.042, 0.042, 0.025, 12), stdMat('#d4c8ad', { rough: 0.35, metal: 0.5 }), -0.075, -0.235, 0, { rz: Math.PI / 2 });
      }
      const hand = add(elbow, RB(0.125, 0.13, 0.1, 0.05), skin, 0, -0.305, 0.012);
      const thumb = add(elbow, RB(0.05, 0.085, 0.055, 0.025), skin, side * -0.06, -0.29, 0.055, { rz: side * 0.3 });
      arm.rotation.z = side * 0.12;
      return { arm, elbow, hand, thumb };
    };
    this.parts.armL = makeArm(-1);
    this.parts.armR = makeArm(1);

    // Vantey's headphones around his neck (child of torso so they follow the lean)
    if (d.outfit === 'polo') {
      const hpDark = stdMat('#242b2d', { rough: 0.45 });
      const hpPad = stdMat('#3d4447', { rough: 0.85 });
      const hpAccent = stdMat(d.headphoneAccent, { rough: 0.5 });
      add(torsoGroup, new THREE.TorusGeometry(0.165, 0.024, 8, 22), hpDark, 0, 0.535, -0.015, { rx: Math.PI / 2, sy: 0.9 });
      for (const side of [-1, 1]) {
        const cup = new THREE.Group();
        cup.position.set(side * 0.185, 0.43, 0.075);
        cup.rotation.z = side * -0.22;
        cup.rotation.y = side * 0.35;
        torsoGroup.add(cup);
        add(cup, RB(0.095, 0.17, 0.16, 0.045), hpDark, 0, 0, 0);
        add(cup, RB(0.075, 0.145, 0.16, 0.035), hpPad, side * -0.045, 0, 0);
        add(cup, G.cyl(0.05, 0.05, 0.018, 16), hpAccent, side * 0.052, 0, 0, { rz: Math.PI / 2 });
      }
    }

    // ---- Head -----------------------------------------------------------
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.705, 0.014);
    torsoGroup.add(headGroup);
    this.parts.head = headGroup;

    add(headGroup, G.sphere(0.2, 22, 16), skin, 0, 0, 0, { scale: [0.95, 1.08, 0.95] });
    // jaw/cheek fullness
    add(headGroup, G.sphere(0.135, 16, 12), skin, 0, -0.095, 0.052, { scale: [1.06, 0.82, 0.86] });
    // ears
    add(headGroup, G.sphere(0.048, 10, 8), skin, -0.193, -0.01, 0.0, { scale: [0.5, 1.0, 0.75] });
    add(headGroup, G.sphere(0.048, 10, 8), skin, 0.193, -0.01, 0.0, { scale: [0.5, 1.0, 0.75] });
    // nose
    add(headGroup, G.sphere(0.036, 10, 8), skinDark, 0, -0.028, 0.195, { scale: [0.8, 1.0, 1.2] });
    add(headGroup, G.sphere(0.022, 8, 6), skin, -0.02, -0.047, 0.201);
    add(headGroup, G.sphere(0.022, 8, 6), skin, 0.02, -0.047, 0.201);

    // eyes
    const eyeWhiteMat = stdMat('#f6f1e5', { rough: 0.38 });
    const pupilMat = stdMat(d.eyeColor || '#3b2c23', { rough: 0.3 });
    const eyes = [];
    for (const side of [-1, 1]) {
      const eye = new THREE.Group();
      eye.position.set(side * 0.071, 0.027, 0);
      headGroup.add(eye);
      add(eye, G.sphere(0.05, 14, 10), eyeWhiteMat, 0, 0, 0.166, { scale: [1, 0.95, 0.34] });
      add(eye, G.sphere(0.024, 12, 8), pupilMat, side * 0.002, 0, 0.189, { scale: [1, 1.05, 0.42] });
      add(eye, G.sphere(0.0075, 8, 6), stdMat('#ffffff', { rough: 0.2 }), side * 0.002 + 0.008, 0.011, 0.201, { scale: [1, 1, 0.5] });
      eyes.push(eye);
    }
    this.eyes = eyes;
    // brows
    for (const side of [-1, 1]) {
      add(headGroup, RB(0.078, 0.018, 0.022, 0.009), hairMat, side * 0.07, 0.094, 0.177, { rz: side * -0.09, ry: side * 0.16 });
    }
    // smiling mouth
    const mouth = new THREE.Mesh(
      new THREE.TorusGeometry(0.048, 0.011, 6, 14, Math.PI),
      stdMat('#7b3d36', { rough: 0.7 }),
    );
    mouth.position.set(0.007, -0.088, 0.183);
    mouth.rotation.z = Math.PI;
    mouth.scale.set(1.25, 0.62, 1);
    headGroup.add(mouth);
    add(headGroup, RB(0.08, 0.013, 0.014, 0.005), stdMat('#96554a', { rough: 0.7 }), 0.007, -0.092, 0.184, { rz: 0.02 });
    this.mouth = mouth;

    // glasses
    if (d.glasses) {
      const frameMat = stdMat(d.glassesColor || '#332e29', { rough: 0.35, metal: 0.25 });
      for (const side of [-1, 1]) {
        const ring = add(headGroup, new THREE.TorusGeometry(0.058, 0.0085, 6, 22), frameMat, side * 0.071, 0.026, 0.197, { scale: [1.05, 0.92, 1] });
        add(headGroup, G.box(0.11, 0.012, 0.01), frameMat, side * 0.071, 0.075, 0.196);
        add(headGroup, G.box(0.03, 0.012, 0.12), frameMat, side * 0.197, 0.042, 0.125, { rx: 0.05 });
      }
      add(headGroup, G.box(0.045, 0.012, 0.012), frameMat, 0, 0.03, 0.2);
    }

    // hair
    const capInfo = d.hat;
    const addShortHair = (size = 1) => {
      add(headGroup, G.sphere(0.212 * size, 18, 12), hairMat, 0, 0.07, -0.055, { scale: [1.0, 0.86, 0.95] });
      add(headGroup, RB(0.055, 0.14, 0.14, 0.025), hairMat, -0.186, 0.025, -0.03, { rz: 0.06 });
      add(headGroup, RB(0.055, 0.14, 0.14, 0.025), hairMat, 0.186, 0.025, -0.03, { rz: -0.06 });
    };
    if (!capInfo) {
      if (d.hairStyle === 'crop') {
        // Tokha — short, dark, practical haircut
        add(headGroup, G.sphere(0.214, 20, 14), hairMat, 0, 0.078, -0.05, { scale: [1.01, 0.88, 0.98] });
        const top = [
          [-0.09, 0.205, 0.02, 0.085, 0.052, 0.1, -0.14, 0.12],
          [0.008, 0.214, 0.035, 0.1, 0.055, 0.105, 0.04, -0.06],
          [0.1, 0.2, 0.015, 0.082, 0.05, 0.095, 0.2, -0.14],
        ];
        for (const [x, y, z, sx, sy, sz, rz, ry] of top) {
          add(headGroup, G.sphere(0.1, 12, 8), hairMat, x, y, z, { scale: [sx / 0.1, sy / 0.1, sz / 0.1], rz, ry });
        }
        add(headGroup, G.sphere(0.1, 12, 8), hairMat, -0.135, 0.166, 0.085, { scale: [0.72, 0.34, 0.62], rz: -0.35, ry: 0.2 });
        add(headGroup, G.sphere(0.1, 12, 8), hairMat, 0.13, 0.16, 0.08, { scale: [0.7, 0.32, 0.6], rz: 0.32, ry: -0.2 });
        add(headGroup, RB(0.058, 0.15, 0.14, 0.025), hairMat, -0.188, 0.015, -0.025, { rz: 0.07 });
        add(headGroup, RB(0.058, 0.15, 0.14, 0.025), hairMat, 0.188, 0.015, -0.025, { rz: -0.07 });
      } else if (d.hairStyle === 'swept') {
        // Kolyan — coppery hair swept to one side
        add(headGroup, G.sphere(0.216, 20, 14), hairMat, 0, 0.075, -0.052, { scale: [1.01, 0.9, 0.98] });
        const fringe = [
          [-0.13, 0.122, 0.105, 0.085, 0.06, 0.07, -0.5, 0.3],
          [-0.07, 0.141, 0.13, 0.105, 0.066, 0.075, -0.25, 0.12],
          [0.0, 0.152, 0.14, 0.115, 0.06, 0.077, 0.08, -0.2],
          [0.075, 0.147, 0.13, 0.098, 0.062, 0.074, 0.42, -0.3],
          [0.14, 0.12, 0.1, 0.072, 0.072, 0.068, 0.62, -0.45],
        ];
        for (const [x, y, z, sx, sy, sz, rz, ry] of fringe) {
          add(headGroup, G.sphere(0.1, 12, 8), hairMat, x, y, z, { scale: [sx / 0.1, sy / 0.1, sz / 0.1], rz, ry });
        }
        add(headGroup, G.sphere(0.1, 12, 8), hairMat, 0.025, 0.224, 0.04, { scale: [1.3, 0.5, 0.96], rz: -0.28, ry: 0.22 });
        add(headGroup, G.sphere(0.1, 12, 8), hairMat, -0.085, 0.202, 0.0, { scale: [0.95, 0.5, 0.9], rz: 0.3, ry: -0.2 });
        add(headGroup, G.sphere(0.1, 12, 8), hairMat, 0.12, 0.185, -0.02, { scale: [0.9, 0.55, 0.92], rz: 0.55, ry: -0.25 });
        add(headGroup, RB(0.06, 0.15, 0.14, 0.025), hairMat, -0.188, 0.015, -0.025, { rz: 0.07 });
        add(headGroup, RB(0.06, 0.15, 0.14, 0.025), hairMat, 0.188, 0.015, -0.025, { rz: -0.07 });
      } else {
        // Vantey and Yurets — light, slightly messy hair
        add(headGroup, G.sphere(0.216, 20, 14), hairMat, 0, 0.075, -0.052, { scale: [1.01, 0.9, 0.98] });
        const frizz = d.id === 'yurets' ? 1.12 : 1.0;
        const fringe = [
          [-0.125, 0.123, 0.11, 0.09, 0.058, 0.07, -0.42, 0.32],
          [-0.055, 0.142, 0.133, 0.1, 0.066, 0.075, -0.2, 0.16],
          [0.022, 0.15, 0.145, 0.095, 0.06, 0.075, 0.12, -0.14],
          [0.095, 0.139, 0.132, 0.088, 0.062, 0.072, 0.35, -0.3],
          [0.153, 0.11, 0.095, 0.07, 0.075, 0.07, 0.55, -0.45],
        ];
        for (const [x, y, z, sx, sy, sz, rz, ry] of fringe) {
          add(headGroup, G.sphere(0.1, 12, 8), hairMat, x, y, z, {
            scale: [(sx * frizz) / 0.1, (sy * frizz) / 0.1, sz / 0.1],
            rz,
            ry,
          });
        }
        add(headGroup, G.sphere(0.1, 12, 8), hairMat, -0.045, 0.22, 0.035, { scale: [1.15, 0.52, 0.95], rz: -0.25, ry: 0.25 });
        add(headGroup, G.sphere(0.1, 12, 8), hairMat, 0.08, 0.205, 0.02, { scale: [1.0, 0.48, 0.92], rz: 0.38, ry: -0.2 });
        if (d.id === 'yurets') {
          // an unruly cowlick for the cousin with the unusual jokes
          add(headGroup, G.sphere(0.1, 12, 8), hairMat, -0.02, 0.26, 0.02, { scale: [0.72, 0.42, 0.62], rz: 0.5, ry: -0.2 });
          add(headGroup, G.sphere(0.1, 12, 8), hairMat, 0.165, 0.145, 0.04, { scale: [0.55, 0.64, 0.62], rz: 0.5, ry: -0.3 });
        }
        add(headGroup, RB(0.06, 0.15, 0.14, 0.025), hairMat, -0.188, 0.015, -0.025, { rz: 0.07 });
        add(headGroup, RB(0.06, 0.15, 0.14, 0.025), hairMat, 0.188, 0.015, -0.025, { rz: -0.07 });
      }
      // each of the four wears a bandana in his turtle colour
      if (d.bandanaColor) {
        const cloth = stdMat(d.bandanaColor, { rough: 0.88 });
        add(headGroup, G.cyl(0.229, 0.227, 0.06, 24), cloth, 0, 0.144, 0.006, { scale: [0.99, 1, 0.965] });
        add(headGroup, G.sphere(0.045, 10, 8), cloth, -0.155, 0.118, -0.15, { scale: [1, 1, 0.85] });
        add(headGroup, RB(0.05, 0.14, 0.028, 0.02), cloth, -0.195, 0.068, -0.17, { rz: 0.55, rx: 0.2 });
        add(headGroup, RB(0.045, 0.12, 0.026, 0.02), cloth, -0.152, 0.045, -0.188, { rz: -0.15, rx: 0.3 });
      }
    } else if (capInfo === 'cap') {
      addShortHair(0.98);
      const capMat = stdMat(d.hatColor, { rough: 0.86 });
      const capDark = stdMat(new THREE.Color(d.hatColor).multiplyScalar(0.8), { rough: 0.86 });
      add(headGroup, halfSphere(0.216), capMat, 0, 0.098, -0.005, { scale: [1.03, 0.72, 1.04] });
      add(headGroup, new THREE.TorusGeometry(0.207, 0.024, 8, 22), capDark, 0, 0.1, -0.005, { rx: Math.PI / 2, scale: [1.03, 1.04, 1] });
      add(headGroup, RB(0.34, 0.035, 0.27, 0.06), capMat, 0, 0.09, 0.18, { rx: 0.1 });
      add(headGroup, RB(0.2, 0.06, 0.035, 0.02), capDark, 0, 0.16, 0.186, { rx: -0.14 });
      add(headGroup, G.sphere(0.03, 10, 8), capDark, 0, 0.255, -0.01);
      // cap front patch
      const label = [{ text: 'ЛУГОВАЯ' }, { text: '4 ДРУГА' }];
      const patch = new THREE.Mesh(
        G.plane(0.13, 0.07),
        new THREE.MeshStandardMaterial({
          map: printTexture(label, { fg: '#f9f0de', size: [256, 128] }),
          transparent: true,
          roughness: 0.85,
          depthWrite: false,
        }),
      );
      patch.position.set(0, 0.176, 0.206);
      patch.rotation.x = -0.14;
      headGroup.add(patch);
    } else {
      // flat cap
      addShortHair(0.95);
      const capMat = stdMat(d.hatColor, { rough: 0.94 });
      const capDark = stdMat(new THREE.Color(d.hatColor).multiplyScalar(0.74), { rough: 0.94 });
      add(headGroup, halfSphere(0.228), capMat, 0.012, 0.105, -0.012, { scale: [1.07, 0.6, 1.08], rx: -0.08 });
      add(headGroup, new THREE.TorusGeometry(0.213, 0.023, 8, 22), capDark, 0, 0.106, -0.006, { rx: Math.PI / 2, scale: [1.05, 1.04, 1] });
      add(headGroup, RB(0.36, 0.035, 0.29, 0.07), capMat, 0, 0.094, 0.18, { rx: 0.13 });
      add(headGroup, G.sphere(0.03, 10, 8), capDark, 0.012, 0.24, -0.03);
    }

    // Collapse static cloth / face / shoe details into one mesh per material,
    // while leaving every animated joint (arms, legs, head, eyes) as a group.
    const { armL, armR, legL, legR } = this.parts;
    headGroup.userData.noBake = true;
    armL.arm.userData.noBake = true;
    armR.arm.userData.noBake = true;
    this.eyes.forEach((eye) => {
      eye.userData.noBake = true;
    });
    bakeStatic(torsoGroup);
    bakeStatic(headGroup);
    for (const arm of [armL, armR]) {
      arm.elbow.userData.noBake = true;
      bakeStatic(arm.arm);
      bakeStatic(arm.elbow);
    }
    for (const leg of [legL, legR]) {
      leg.knee.userData.noBake = true;
      leg.shoe.userData.noBake = true;
      bakeStatic(leg.hip);
      bakeStatic(leg.knee);
      bakeStatic(leg.shoe);
    }

    this.root.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
  }

  celebrate(seconds = 2.4) {
    this.danceTimer = Math.max(this.danceTimer, seconds);
  }

  setActive(value) {
    this.isActive = value;
  }

  /**
   * state: { speed, moving, riding, ridingSpeed, airborne, vy, dt implicit }
   */
  update(dt, state = {}) {
    const { speed = 0, moving = false, riding = false, airborne = false } = state;
    this.time += dt;
    const t = this.time;
    this.danceTimer = Math.max(0, this.danceTimer - dt);
    const movingTarget = moving ? clamp(speed / 3.2, 0, 1) : 0;
    this.moveBlend = damp(this.moveBlend, movingTarget, 10, dt);
    const danceTarget = this.danceTimer > 0 && !moving && !riding ? 1 : 0;
    this.danceBlend = damp(this.danceBlend, danceTarget, 7, dt);

    // blink
    this.nextBlink -= dt;
    if (this.nextBlink <= 0) {
      this.nextBlink = 2.4 + ((Math.sin(t * 12.9898 + this.index) + 1) / 2) * 3.2;
      this.blinkTimer = 0.12;
    }
    let eyeScale = 1;
    if (this.blinkTimer > 0) {
      this.blinkTimer -= dt;
      eyeScale = 0.12;
    }
    for (const eye of this.eyes) eye.scale.y = eyeScale;

    const { rig, parts } = this;
    const { torso, head, legL, legR, armL, armR } = parts;
    const groove = Math.sin(t * 5.4) * this.danceBlend;

    // reset
    rig.position.y = this.baseRigY;
    rig.rotation.x = 0;
    rig.rotation.z = 0;
    torso.rotation.set(0, 0, 0);
    head.rotation.set(0, 0, 0);
    for (const leg of [legL, legR]) {
      leg.hip.rotation.set(0, 0, 0);
      leg.knee.rotation.set(0, 0, 0);
      leg.shoe.rotation.set(0, 0, 0);
    }
    for (const arm of [armL, armR]) {
      arm.arm.rotation.set(0, 0, 0);
      arm.elbow.rotation.set(0, 0, 0);
    }

    if (riding) {
      const ped = t * 8.5 + this.index;
      rig.position.y = this.baseRigY + 0.045 + Math.sin(ped * 2) * 0.006;
      torso.rotation.x = 0.23;
      torso.rotation.z = Math.sin(ped) * 0.035;
      head.rotation.x = -0.17;
      head.rotation.y = Math.sin(t * 0.7 + this.index) * 0.08;
      for (const [i, leg] of [legL, legR].entries()) {
        const p = ped + i * Math.PI;
        leg.hip.rotation.x = -0.95 + Math.sin(p) * 0.28;
        leg.hip.rotation.z = (i === 0 ? 1 : -1) * 0.08;
        leg.knee.rotation.x = 1.08 + Math.cos(p) * 0.35;
        leg.shoe.rotation.x = -0.25;
      }
      for (const [i, arm] of [armL, armR].entries()) {
        const side = i === 0 ? -1 : 1;
        arm.arm.rotation.x = -0.95;
        arm.arm.rotation.z = side * 0.2;
        arm.elbow.rotation.x = -0.35;
      }
      for (const eye of this.eyes) eye.scale.y = eyeScale;
      return;
    }

    if (airborne) {
      rig.position.y = this.baseRigY + 0.03;
      rig.rotation.x = 0.08;
      legL.hip.rotation.x = -0.35;
      legL.knee.rotation.x = 0.6;
      legR.hip.rotation.x = 0.2;
      legR.knee.rotation.x = 0.75;
      armL.arm.rotation.z = -0.65;
      armR.arm.rotation.z = 0.65;
      armL.arm.rotation.x = -0.2;
      armR.arm.rotation.x = -0.2;
      armL.elbow.rotation.x = -0.55;
      armR.elbow.rotation.x = -0.55;
      head.rotation.x = -0.08;
      return;
    }

    const mb = this.moveBlend;
    if (mb > 0.02) {
      const freq = 5.2 + Math.min(5, speed * 0.9);
      this.phase += dt * freq * (0.45 + 0.55 * Math.min(1, speed / 3.2));
    }
    const ph = this.phase;
    const stride = Math.min(0.88, 0.35 + speed * 0.095) * mb;
    const swing = Math.sin(ph);
    const swing2 = Math.sin(ph + Math.PI);
    const runK = clamp((speed - 3.5) / 3.0, 0, 1);

    // bob & lean
    rig.position.y = this.baseRigY + Math.abs(Math.sin(ph)) * 0.028 * mb + Math.abs(groove) * 0.045;
    rig.rotation.x = 0.025 * mb + runK * 0.085 * mb + Math.sin(t * 1.6 + this.index) * 0.006;
    rig.rotation.z = groove * 0.025;
    torso.rotation.x = 0.015 * mb + runK * 0.045 * mb;
    torso.rotation.y = Math.sin(ph) * 0.085 * mb + Math.sin(t * 2.7 + this.index) * 0.075 * this.danceBlend;
    torso.rotation.z = Math.sin(ph) * 0.025 * mb + groove * 0.075;

    // legs
    legL.hip.rotation.x = -swing * stride - groove * 0.05;
    legR.hip.rotation.x = -swing2 * stride - groove * 0.05;
    legL.hip.rotation.z = -0.035;
    legR.hip.rotation.z = 0.035;
    legL.knee.rotation.x = Math.max(0, -swing) * (0.45 + runK * 0.55) * mb + 0.035;
    legR.knee.rotation.x = Math.max(0, -swing2) * (0.45 + runK * 0.55) * mb + 0.035;
    legL.shoe.rotation.x = -legL.hip.rotation.x * 0.25 - legL.knee.rotation.x * 0.25;
    legR.shoe.rotation.x = -legR.hip.rotation.x * 0.25 - legR.knee.rotation.x * 0.25;

    // arms — opposite legs while walking, plus idle sway and dance groove
    const armAmp = (0.42 + runK * 0.38) * mb;
    const armSwingL = swing * armAmp;
    const armSwingR = -swing * armAmp;
    // elbows bend more during running
    armL.arm.rotation.x = armSwingL + Math.sin(t * 1.3) * 0.025;
    armR.arm.rotation.x = armSwingR + Math.sin(t * 1.3 + 0.8) * 0.025;
    armL.arm.rotation.z = -0.12 - runK * 0.06 + groove * -0.55 + this.danceBlend * -0.2;
    armR.arm.rotation.z = 0.12 + runK * 0.06 + groove * 0.55 + this.danceBlend * 0.2;
    armL.elbow.rotation.x = -runK * 0.75 * mb + this.danceBlend * (-0.45 + Math.sin(t * 5.4 + 1.0) * 0.35);
    armR.elbow.rotation.x = -runK * 0.75 * mb + this.danceBlend * (-0.45 + Math.sin(t * 5.4 + 2.1) * 0.35);
    armL.arm.rotation.y = groove * 0.25;
    armR.arm.rotation.y = groove * -0.25;
    armL.elbow.rotation.z = groove * 0.35;
    armR.elbow.rotation.z = groove * -0.35;

    // head counter-motion and curious idle looks
    head.rotation.x = -rig.rotation.x * 0.55 - torso.rotation.x * 0.4 + Math.sin(t * 1.7 + this.index * 1.3) * 0.022 - groove * 0.07;
    head.rotation.y = Math.sin(t * 0.55 + this.index * 1.9) * (0.16 * (1 - mb * 0.6)) + Math.sin(ph) * 0.035 * mb + Math.sin(t * 5.4 + 0.5) * 0.075 * this.danceBlend;
    head.rotation.z = groove * 0.07;
  }
}

export function createCharacters() {
  return CHARACTER_DEFS.map((def, i) => new Character(def, i));
}

// ---------------------------------------------------------------------------
// Bicycles
// ---------------------------------------------------------------------------
export function makeBike(color = '#df8a3a') {
  const g = new THREE.Group();
  g.name = 'velik';
  const frameMat = stdMat(color, { rough: 0.46, metal: 0.3 });
  const frameDark = stdMat(new THREE.Color(color).multiplyScalar(0.72), { rough: 0.5, metal: 0.25 });
  const tire = stdMat('#232829', { rough: 0.95 });
  const rim = stdMat('#d7d5cb', { rough: 0.28, metal: 0.72 });
  const metal = stdMat('#a2a5a2', { rough: 0.35, metal: 0.6 });
  const seatMat = stdMat('#33281f', { rough: 0.84 });
  const wheels = [];

  for (const z of [-0.58, 0.58]) {
    const wheel = new THREE.Group();
    wheel.position.set(0, 0.35, z);
    g.add(wheel);
    add(wheel, new THREE.TorusGeometry(0.305, 0.04, 8, 26), tire, 0, 0, 0, { ry: Math.PI / 2 });
    add(wheel, new THREE.TorusGeometry(0.256, 0.017, 6, 26), rim, 0, 0, 0, { ry: Math.PI / 2 });
    const spokeParts = [];
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      spokeParts.push({
        geo: G.box(0.014, 0.51, 0.014),
        rx: a,
      });
    }
    const spokes = new THREE.Mesh(mergeParts(spokeParts), rim);
    spokes.castShadow = true;
    wheel.add(spokes);
    add(wheel, G.cyl(0.048, 0.048, 0.11, 12), metal, 0, 0, 0, { rz: Math.PI / 2 });
    wheels.push(wheel);
  }

  const R = 0.024;
  const T = (a, b, r = R, m = frameMat) => tubeBetween(g, a, b, r, m, 8);
  // main triangle
  T([0, 0.37, 0], [0, 0.86, -0.2], 0.029);
  T([0, 0.86, -0.2], [0, 0.95, 0.31], 0.026);
  T([0, 0.37, 0], [0, 0.84, 0.36], 0.029);
  // rear triangle
  T([0, 0.37, 0], [0, 0.35, -0.58], 0.022);
  T([0, 0.83, -0.2], [0, 0.35, -0.58], 0.02);
  // fork & head tube
  T([0, 0.95, 0.31], [0, 0.84, 0.36], 0.034, frameDark);
  T([0, 0.86, 0.35], [0, 0.35, 0.58], 0.026, frameDark);
  // stem & handlebars
  T([0, 0.95, 0.31], [0, 1.1, 0.33], 0.022, metal);
  T([-0.27, 1.12, 0.33], [0.27, 1.12, 0.33], 0.022, metal);
  T([-0.27, 1.12, 0.33], [-0.3, 1.12, 0.33], 0.034, tire);
  T([0.27, 1.12, 0.33], [0.3, 1.12, 0.33], 0.034, tire);
  T([-0.27, 1.12, 0.33], [-0.34, 1.13, 0.26], 0.02, metal);
  T([0.27, 1.12, 0.33], [0.34, 1.13, 0.26], 0.02, metal);
  // seat post + saddle
  T([0, 0.85, -0.2], [0, 0.95, -0.22], 0.02, metal);
  add(g, RB(0.18, 0.06, 0.28, 0.03), seatMat, 0, 0.985, -0.22, { rx: -0.04 });
  add(g, RB(0.09, 0.05, 0.16, 0.025), seatMat, 0, 0.975, -0.33, { rx: 0.1 });
  // fenders
  add(g, new THREE.TorusGeometry(0.33, 0.022, 6, 18, Math.PI * 0.65), frameDark, 0, 0.35, -0.58, {
    ry: Math.PI / 2,
    rz: -0.25,
    sx: 1.05,
  });
  add(g, new THREE.TorusGeometry(0.33, 0.02, 6, 18, Math.PI * 0.42), frameDark, 0, 0.35, 0.58, { ry: Math.PI / 2, rz: 0.45 });
  // chainring, crank & pedals
  add(g, new THREE.TorusGeometry(0.09, 0.018, 6, 18), metal, 0.065, 0.37, 0, { ry: Math.PI / 2 });
  const crank = new THREE.Group();
  crank.position.set(0, 0.37, 0);
  g.add(crank);
  add(crank, G.box(0.03, 0.035, 0.22), metal, 0.085, 0, 0.08);
  add(crank, G.box(0.03, 0.035, 0.22), metal, -0.085, 0, -0.08);
  add(crank, G.box(0.11, 0.03, 0.09), tire, 0.15, 0, 0.15);
  add(crank, G.box(0.11, 0.03, 0.09), tire, -0.15, 0, -0.15);
  // tiny bell
  add(g, G.sphere(0.035, 10, 8), stdMat('#e2c374', { rough: 0.3, metal: 0.55 }), -0.2, 1.145, 0.32, { scale: [1, 0.8, 1] });
  // rear rack
  add(g, G.box(0.19, 0.025, 0.34), metal, 0, 0.83, -0.55);
  T([0.08, 0.35, -0.58], [0.08, 0.82, -0.65], 0.012, metal);
  T([-0.08, 0.35, -0.58], [-0.08, 0.82, -0.65], 0.012, metal);

  g.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  g.userData.wheels = wheels;
  g.userData.crank = crank;
  return g;
}
