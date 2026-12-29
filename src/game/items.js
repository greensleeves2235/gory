import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { G, mesh } from './utils.js';
import { stdMat } from './characters.js';

export const DINO_DEFS = [
  { id: 'rex', name: 'Тираннозавр', latin: 'Tyrannosaurus rex', color: '#6cae4e', accent: '#f1ce62', type: 'trex' },
  { id: 'trike', name: 'Трицератопс', latin: 'Triceratops', color: '#e48245', accent: '#f3dfc0', type: 'trike' },
  { id: 'stego', name: 'Стегозавр', latin: 'Stegosaurus', color: '#8c69bd', accent: '#f0c354', type: 'stego' },
  { id: 'diplo', name: 'Диплодок', latin: 'Diplodocus', color: '#4ba8b5', accent: '#f3e4c0', type: 'longneck' },
  { id: 'ptero', name: 'Птеродактиль', latin: 'Pterodactylus', color: '#d85248', accent: '#f4d07e', type: 'ptero' },
  { id: 'ankylo', name: 'Анкилозавр', latin: 'Ankylosaurus', color: '#d2a63e', accent: '#765638', type: 'ankylo' },
  { id: 'raptor', name: 'Велоцираптор', latin: 'Velociraptor', color: '#94bd45', accent: '#d84940', type: 'raptor' },
  { id: 'spino', name: 'Спинозавр', latin: 'Spinosaurus', color: '#c86496', accent: '#f0c560', type: 'spino' },
];

export const BANDANA_DEFS = [
  { id: 'leo', name: 'Синяя бандана', color: '#2f75c8', hero: 'Лео', hint: 'у первой колонки, слева от дороги' },
  { id: 'raph', name: 'Красная бандана', color: '#d74835', hero: 'Раф', hint: 'за футбольными воротами' },
  { id: 'don', name: 'Фиолетовая бандана', color: '#8a54b8', hero: 'Донни', hint: 'у колодца во дворе' },
  { id: 'mikey', name: 'Оранжевая бандана', color: '#e49635', hero: 'Майки', hint: 'у Дома культуры' },
];

const rbCache = new Map();
function RB(w, h, d, r = 0.05, seg = 2) {
  const key = `${w}_${h}_${d}_${r}_${seg}`;
  if (!rbCache.has(key)) rbCache.set(key, new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2, h / 2, d / 2)));
  return rbCache.get(key);
}

function add(parent, geo, mat, x = 0, y = 0, z = 0, opts = {}) {
  const m = mesh(geo, mat, x, y, z, opts);
  parent.add(m);
  return m;
}

function tube(parent, a, b, r, mat) {
  const va = new THREE.Vector3(...a);
  const vb = new THREE.Vector3(...b);
  const dir = vb.clone().sub(va);
  const len = dir.length();
  const m = new THREE.Mesh(G.cyl(r, r, len, 8), mat);
  m.position.copy(va).add(vb).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  parent.add(m);
  return m;
}

function toyMat(color) {
  return stdMat(color, { rough: 0.42, metal: 0.04, flat: true });
}

function eyes(parent, x, y, zOff, size = 1, forward = true) {
  const white = stdMat('#f8f1df', { rough: 0.3, flat: true });
  const dark = stdMat('#1e2424', { rough: 0.3, flat: true });
  for (const side of [-1, 1]) {
    add(parent, G.sphere(0.036 * size, 10, 8), white, x, y, side * zOff, {
      scale: [1, 1.1, 0.55],
    });
    add(parent, G.sphere(0.018 * size, 8, 6), dark, x + (forward ? 0.012 : -0.012), y + 0.003, side * (zOff + 0.012), {
      scale: [1, 1.1, 0.6],
    });
  }
}

function buildBase(g, color) {
  const base = stdMat('#7e5d42', { rough: 0.78 });
  const baseDark = stdMat('#5c4130', { rough: 0.82 });
  add(g, G.cyl(0.25, 0.27, 0.055, 20), base, 0, 0.0275, 0);
  add(g, G.cyl(0.2, 0.205, 0.012, 20), baseDark, 0, 0.061, 0);
  // painted stripe on the base
  add(g, G.torus(0.235, 0.012, 6, 20), stdMat(color, { rough: 0.5, flat: true }), 0, 0.056, 0, { rx: Math.PI / 2 });
}

export function makeDino(type, primaryColor, accentColor) {
  const g = new THREE.Group();
  g.name = `dino-${type}`;
  const primary = toyMat(primaryColor);
  const accent = toyMat(accentColor);
  const belly = toyMat(new THREE.Color(primaryColor).lerp(new THREE.Color('#f2dfb8'), 0.58));
  const claw = stdMat('#f3e8d2', { rough: 0.4, flat: true });
  const fig = new THREE.Group();
  fig.position.y = 0.065;
  g.add(fig);
  buildBase(g, accentColor);

  const fourLegs = (xOff = 0.1, zOff = 0.085, r = 0.04, h = 0.22, y = 0.22) => {
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        add(fig, G.cyl(r, r * 0.9, h, 8), primary, sx * xOff, y, sz * zOff);
        add(fig, G.sphere(r * 1.25, 8, 6), primary, sx * (xOff + 0.025), 0.02, sz * zOff, { scale: [0.95, 0.55, 1.1] });
      }
    }
  };

  if (type === 'trex' || type === 'spino') {
    add(fig, G.sphere(0.135, 12, 9), primary, 0, 0.37, 0, { scale: [1.32, 1.02, 0.96] });
    add(fig, G.sphere(0.11, 10, 8), belly, 0.02, 0.325, 0, { scale: [1.12, 0.8, 0.96] });
    // legs
    for (const side of [-1, 1]) {
      add(fig, G.cyl(0.065, 0.055, 0.25, 8), primary, -0.01, 0.19, side * 0.1, { rx: side * 0.1 });
      add(fig, RB(0.19, 0.065, 0.11, 0.03), primary, 0.03, 0.065, side * 0.115);
      add(fig, RB(0.13, 0.04, 0.08, 0.02), primary, 0.055, 0.072, side * 0.175, { ry: side * 0.25 });
      // tiny arms
      tube(fig, [0.12, 0.37, side * 0.12], [0.21, 0.31, side * 0.15], 0.022, primary);
      add(fig, G.sphere(0.026, 8, 6), primary, 0.225, 0.3, side * 0.155);
    }
    // tail — long, tapering
    add(fig, G.cone(0.105, 0.34, 8), primary, -0.22, 0.39, 0, { rz: Math.PI / 2 + 0.12, ry: 0, scale: [1, 0.82, 0.82] });
    add(fig, G.cone(0.07, 0.28, 8), primary, -0.445, 0.43, 0, { rz: Math.PI / 2 + 0.2, scale: [1, 0.78, 0.7] });
    // neck and head
    tube(fig, [0.1, 0.44, 0], [0.17, 0.56, 0], 0.065, primary);
    if (type === 'trex') {
      add(fig, RB(0.27, 0.19, 0.2, 0.07), primary, 0.255, 0.61, 0);
      add(fig, RB(0.22, 0.065, 0.165, 0.03), primary, 0.27, 0.51, 0);
      add(fig, RB(0.2, 0.022, 0.12, 0.015), belly, 0.28, 0.53, 0, { rx: 0.02 });
      // teeth
      for (let i = 0; i < 5; i++) {
        add(fig, G.cone(0.015, 0.045, 5), claw, 0.215 + i * 0.035, 0.546, 0.064, { rx: 0 });
        add(fig, G.cone(0.015, 0.045, 5), claw, 0.215 + i * 0.035, 0.546, -0.064, { rx: 0 });
      }
      // brow ridges
      add(fig, RB(0.075, 0.035, 0.04, 0.015), accent, 0.275, 0.68, 0.07, { rz: -0.15 });
      add(fig, RB(0.075, 0.035, 0.04, 0.015), accent, 0.275, 0.68, -0.07, { rz: -0.15 });
      eyes(fig, 0.305, 0.635, 0.09, 0.95);
    } else {
      // spinosaurus — long narrow snout and a tall sail
      add(fig, RB(0.34, 0.13, 0.15, 0.055), primary, 0.275, 0.6, 0);
      add(fig, RB(0.22, 0.05, 0.11, 0.025), primary, 0.42, 0.565, 0);
      add(fig, RB(0.2, 0.025, 0.09, 0.012), belly, 0.34, 0.562, 0, { rx: 0.02 });
      eyes(fig, 0.3, 0.65, 0.072, 0.75);
      // sail made from overlapping flattened half spheres along the spine
      for (let i = 0; i < 5; i++) {
        const t = i / 4;
        const h = 0.12 + Math.sin(t * Math.PI) * 0.16;
        add(fig, G.sphere(h, 10, 8), accent, -0.2 + i * 0.1, 0.48 + h * 0.42, 0, {
          scale: [0.75, 1.0, 0.2],
          rz: 0.18 - i * 0.09,
        });
      }
      // long tail
      add(fig, G.cone(0.085, 0.34, 8), primary, -0.38, 0.36, 0, { rz: Math.PI / 2 + 0.05 });
    }
    add(fig, G.cone(0.04, 0.12, 6), accent, -0.12, 0.45, 0, { rz: 0.5 });
    add(fig, G.cone(0.035, 0.1, 6), accent, 0.02, 0.48, 0, { rz: 0 });
  } else if (type === 'trike') {
    add(fig, G.sphere(0.145, 12, 9), primary, -0.02, 0.34, 0, { scale: [1.3, 0.92, 1.0] });
    add(fig, G.sphere(0.115, 10, 8), belly, -0.01, 0.31, 0, { scale: [1.08, 0.78, 0.95] });
    fourLegs(0.1, 0.1, 0.05, 0.23, 0.215);
    add(fig, G.cone(0.08, 0.28, 8), primary, -0.33, 0.35, 0, { rz: Math.PI / 2 - 0.12, scale: [1, 0.78, 0.78] });
    // head
    add(fig, G.sphere(0.12, 12, 9), primary, 0.24, 0.36, 0, { scale: [1.14, 0.9, 0.95] });
    add(fig, G.sphere(0.075, 10, 8), accent, 0.335, 0.32, 0, { scale: [1.05, 0.8, 0.9] });
    // neck frill
    add(fig, G.cyl(0.205, 0.205, 0.045, 20), accent, 0.165, 0.44, 0, { rz: Math.PI / 2, sx: 1, sy: 1, sz: 1 });
    add(fig, new THREE.TorusGeometry(0.195, 0.02, 6, 20), accent, 0.145, 0.44, 0, { ry: Math.PI / 2 });
    // horns
    add(fig, G.cone(0.03, 0.24, 8), claw, 0.3, 0.585, 0.075, { rz: -0.72, rx: -0.15 });
    add(fig, G.cone(0.03, 0.24, 8), claw, 0.3, 0.585, -0.075, { rz: -0.72, rx: 0.15 });
    add(fig, G.cone(0.025, 0.13, 8), claw, 0.385, 0.405, 0, { rz: -1.1 });
    eyes(fig, 0.305, 0.4, 0.102, 0.85);
    // little frill studs
    for (let i = 0; i < 6; i++) {
      const a = -1.2 + i * 0.48;
      add(fig, G.sphere(0.024, 8, 6), accent, 0.15, 0.44 + Math.sin(a) * 0.2, Math.cos(a) * 0.2);
    }
  } else if (type === 'stego') {
    add(fig, G.sphere(0.15, 12, 9), primary, -0.02, 0.36, 0, { scale: [1.32, 0.9, 0.95] });
    add(fig, G.sphere(0.115, 10, 8), belly, -0.02, 0.325, 0, { scale: [1.1, 0.74, 0.92] });
    fourLegs(0.1, 0.092, 0.042, 0.24, 0.22);
    // small low head & neck
    tube(fig, [0.12, 0.4, 0], [0.23, 0.35, 0], 0.045, primary);
    add(fig, RB(0.17, 0.1, 0.1, 0.04), primary, 0.3, 0.345, 0);
    add(fig, RB(0.12, 0.035, 0.075, 0.017), primary, 0.37, 0.325, 0);
    eyes(fig, 0.31, 0.385, 0.06, 0.68);
    // tail with thagomizer spikes
    add(fig, G.cone(0.085, 0.3, 8), primary, -0.3, 0.37, 0, { rz: Math.PI / 2 + 0.08 });
    add(fig, G.cone(0.04, 0.17, 6), accent, -0.39, 0.46, 0.06, { rz: 0.75, rx: -0.25 });
    add(fig, G.cone(0.04, 0.17, 6), accent, -0.39, 0.46, -0.06, { rz: 0.75, rx: 0.25 });
    // dorsal plates
    for (let i = 0; i < 6; i++) {
      const t = i / 5;
      const x = -0.23 + i * 0.085;
      const h = 0.12 + Math.sin(t * Math.PI) * 0.14;
      add(fig, G.cone(h * 0.58, h, 4), accent, x, 0.47 + h * 0.42, 0, {
        rz: (i - 2.5) * -0.06,
        sx: 1.0,
        sy: 1,
        sz: 0.3,
        ry: Math.PI / 4,
      });
    }
  } else if (type === 'longneck') {
    add(fig, G.sphere(0.125, 12, 9), primary, -0.02, 0.34, 0, { scale: [1.35, 0.92, 0.95] });
    add(fig, G.sphere(0.1, 10, 8), belly, -0.01, 0.31, 0, { scale: [1.15, 0.75, 0.93] });
    // longer legs
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        add(fig, G.cyl(0.046, 0.052, 0.27, 8), primary, sx * 0.1, 0.2, sz * 0.085);
        add(fig, G.sphere(0.062, 8, 6), primary, sx * 0.115, 0.025, sz * 0.085, { scale: [1, 0.55, 1.1] });
      }
    }
    // long curling tail
    add(fig, G.cone(0.09, 0.3, 8), primary, -0.25, 0.35, 0, { rz: Math.PI / 2 + 0.1 });
    add(fig, G.cone(0.06, 0.3, 8), primary, -0.44, 0.385, 0, { rz: Math.PI / 2 + 0.35, scale: [1, 0.78, 0.78] });
    add(fig, G.cone(0.035, 0.22, 8), primary, -0.59, 0.46, 0, { rz: Math.PI / 2 + 0.7, scale: [1, 0.78, 0.78] });
    // graceful neck made of segments
    tube(fig, [0.08, 0.4, 0], [0.13, 0.56, 0], 0.052, primary);
    tube(fig, [0.13, 0.56, 0], [0.21, 0.7, 0], 0.043, primary);
    tube(fig, [0.21, 0.7, 0], [0.3, 0.78, 0], 0.036, primary);
    add(fig, G.sphere(0.074, 10, 8), primary, 0.34, 0.8, 0, { scale: [1.35, 0.85, 0.88] });
    add(fig, G.sphere(0.055, 8, 6), accent, 0.38, 0.775, 0, { scale: [1.1, 0.55, 0.8] });
    eyes(fig, 0.35, 0.835, 0.055, 0.65);
    // back stripes
    for (let i = 0; i < 4; i++) {
      add(fig, RB(0.055, 0.035, 0.15, 0.02), accent, -0.16 + i * 0.085, 0.455, 0, { rz: 0.1 });
    }
  } else if (type === 'ptero') {
    // standing pterosaur with spread wings
    for (const side of [-1, 1]) {
      tube(fig, [0, 0.18, side * 0.04], [0.02, 0.045, side * 0.11], 0.028, primary);
      add(fig, G.sphere(0.045, 8, 6), primary, 0.03, 0.025, side * 0.12, { scale: [1.3, 0.5, 0.8] });
    }
    add(fig, G.sphere(0.085, 10, 8), primary, 0, 0.4, 0, { scale: [0.85, 1.15, 0.82] });
    add(fig, G.sphere(0.06, 8, 6), belly, 0.02, 0.36, 0, { scale: [0.85, 1.0, 0.82] });
    // neck + head
    tube(fig, [0.02, 0.46, 0], [0.07, 0.58, 0], 0.04, primary);
    add(fig, G.sphere(0.095, 12, 9), primary, 0.1, 0.6, 0, { scale: [1.12, 0.88, 0.82] });
    // long beak
    add(fig, G.cone(0.052, 0.28, 8), accent, 0.29, 0.585, 0, { rz: -Math.PI / 2 - 0.12, scale: [1, 0.68, 0.7] });
    add(fig, G.cone(0.045, 0.23, 8), primary, 0.025, 0.72, 0, { rz: 0.68, scale: [1, 0.55, 0.6] });
    // wings — membranes swept back and out
    for (const side of [-1, 1]) {
      tube(fig, [-0.02, 0.43, side * 0.06], [0.05, 0.47, side * 0.26], 0.025, primary);
      tube(fig, [0.05, 0.47, side * 0.26], [-0.12, 0.27, side * 0.34], 0.02, primary);
      add(fig, G.sphere(0.17, 12, 8), accent, 0.0, 0.35, side * 0.2, {
        scale: [0.95, 0.9, 0.24],
        rx: side * 0.55,
        rz: -0.15,
      });
      add(fig, G.sphere(0.125, 10, 8), primary, -0.06, 0.36, side * 0.17, {
        scale: [0.9, 0.72, 0.23],
        rx: side * 0.55,
      });
    }
    eyes(fig, 0.145, 0.635, 0.075, 0.75);
  } else if (type === 'ankylo') {
    add(fig, G.sphere(0.16, 12, 9), primary, 0, 0.31, 0, { scale: [1.38, 0.8, 1.06] });
    add(fig, G.sphere(0.125, 10, 8), belly, 0, 0.275, 0, { scale: [1.12, 0.65, 0.98] });
    fourLegs(0.105, 0.115, 0.055, 0.2, 0.19);
    // head
    add(fig, G.sphere(0.105, 10, 8), primary, 0.255, 0.315, 0, { scale: [1.1, 0.88, 1.12] });
    add(fig, RB(0.12, 0.07, 0.15, 0.03), primary, 0.36, 0.29, 0);
    eyes(fig, 0.31, 0.365, 0.095, 0.75);
    // horns
    add(fig, G.cone(0.04, 0.14, 6), accent, 0.23, 0.39, 0.13, { rz: -0.9, rx: -0.5 });
    add(fig, G.cone(0.04, 0.14, 6), accent, 0.23, 0.39, -0.13, { rz: -0.9, rx: 0.5 });
    add(fig, G.cone(0.035, 0.11, 6), accent, 0.18, 0.38, 0.17, { rz: -0.3, rx: -1.0 });
    add(fig, G.cone(0.035, 0.11, 6), accent, 0.18, 0.38, -0.17, { rz: -0.3, rx: 1.0 });
    // armoured back
    for (let i = 0; i < 5; i++) {
      add(fig, G.sphere(0.065, 8, 6), accent, -0.17 + i * 0.08, 0.43, 0, { scale: [1.0, 0.48, 1.7] });
    }
    // tail & club
    add(fig, G.cone(0.085, 0.32, 8), primary, -0.3, 0.32, 0, { rz: Math.PI / 2 - 0.04 });
    add(fig, G.sphere(0.1, 10, 8), accent, -0.5, 0.33, 0, { scale: [1.05, 0.85, 1.05] });
    for (const sz of [-1, 1]) add(fig, G.sphere(0.045, 8, 6), accent, -0.47, 0.34, sz * 0.105);
  } else if (type === 'raptor') {
    add(fig, G.sphere(0.1, 12, 9), primary, 0, 0.37, 0, { scale: [1.25, 0.88, 0.82] });
    add(fig, G.sphere(0.08, 10, 8), belly, 0.015, 0.34, 0, { scale: [1.05, 0.72, 0.8] });
    // raised running legs
    for (const side of [-1, 1]) {
      tube(fig, [0.02, 0.32, side * 0.07], [0.12, 0.16, side * 0.085], 0.035, primary);
      tube(fig, [0.12, 0.16, side * 0.085], [0.03, 0.07, side * 0.095], 0.026, primary);
      add(fig, RB(0.14, 0.035, 0.07, 0.017), primary, 0.065, 0.068, side * 0.098);
      add(fig, G.cone(0.02, 0.075, 6), claw, 0.09, 0.055, side * 0.125, { rz: -1.1 });
      // tiny arms
      tube(fig, [0.08, 0.38, side * 0.08], [0.17, 0.33, side * 0.11], 0.02, primary);
      add(fig, G.cone(0.016, 0.055, 6), claw, 0.19, 0.325, side * 0.11, { rz: -1.3 });
    }
    // long stiff tail up
    add(fig, G.cone(0.07, 0.32, 8), primary, -0.24, 0.4, 0, { rz: Math.PI / 2 + 0.22 });
    add(fig, G.cone(0.042, 0.26, 8), primary, -0.48, 0.48, 0, { rz: Math.PI / 2 + 0.48 });
    // slender neck + head
    tube(fig, [0.06, 0.4, 0], [0.14, 0.53, 0], 0.04, primary);
    tube(fig, [0.14, 0.53, 0], [0.22, 0.6, 0], 0.035, primary);
    add(fig, G.sphere(0.08, 10, 8), primary, 0.265, 0.615, 0, { scale: [1.35, 0.85, 0.88] });
    add(fig, G.sphere(0.06, 8, 6), primary, 0.35, 0.595, 0, { scale: [1.3, 0.55, 0.8] });
    eyes(fig, 0.28, 0.65, 0.058, 0.7);
    // head crest & body feathers
    add(fig, G.cone(0.03, 0.16, 6), accent, 0.2, 0.7, 0, { rz: 0.65 });
    for (let i = 0; i < 4; i++) {
      add(fig, G.cone(0.035, 0.12, 5), accent, -0.18 + i * 0.075, 0.48, 0, { rz: 0.8 });
    }
  }

  fig.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  g.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return g;
}

export function makeBandana(color = '#2f75c8') {
  const g = new THREE.Group();
  g.name = 'bandana';
  const main = stdMat(color, { rough: 0.9 });
  const dark = stdMat(new THREE.Color(color).multiplyScalar(0.74), { rough: 0.92 });
  const white = stdMat('#f8f1df', { rough: 0.35 });
  const black = stdMat('#151b1c', { rough: 0.3 });
  // main cloth mask
  add(g, RB(0.46, 0.21, 0.085, 0.085, 3), main, 0.03, 0, 0);
  add(g, G.sphere(0.095, 10, 8), main, 0.25, 0.005, 0, { scale: [1.0, 1.05, 0.45] });
  add(g, G.sphere(0.095, 10, 8), main, -0.19, 0.005, 0, { scale: [1.0, 1.05, 0.45] });
  // eye holes
  for (const side of [-1, 1]) {
    add(g, G.sphere(0.064, 12, 8), white, side * 0.085 + 0.02, 0.012, 0.04, { scale: [1.05, 0.75, 0.32] });
    add(g, G.sphere(0.029, 10, 8), black, side * 0.085 + 0.022, 0.012, 0.058, { scale: [0.9, 1.0, 0.4] });
    add(g, G.sphere(0.008, 6, 6), white, side * 0.085 + 0.033, 0.023, 0.069, { scale: [1, 1, 0.5] });
  }
  // knot and flying ties
  add(g, G.sphere(0.075, 10, 8), dark, -0.275, 0.0, -0.005);
  add(g, RB(0.27, 0.06, 0.035, 0.025), dark, -0.44, 0.065, -0.03, { rz: 0.35, ry: 0.2 });
  add(g, RB(0.28, 0.055, 0.035, 0.025), main, -0.45, -0.065, -0.035, { rz: -0.3, ry: 0.2 });
  add(g, RB(0.17, 0.05, 0.03, 0.02), dark, -0.54, 0.14, -0.07, { rz: 0.12, ry: 0.3 });
  // fold lines
  add(g, G.box(0.19, 0.012, 0.02), dark, 0.02, -0.093, 0.042);
  add(g, G.box(0.11, 0.012, 0.02), dark, 0.03, 0.086, 0.041);
  g.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return g;
}

// ---------------------------------------------------------------------------
// Пустая бутылка — a little glass bottle to collect for Uncle Vasya
// ---------------------------------------------------------------------------
export function makeEmptyBottle(color = '#4d8a54', label = '#efd79e', stripe = '#b94b39') {
  const g = new THREE.Group();
  g.name = 'empty-bottle';
  const glass = stdMat(color, { rough: 0.16, metal: 0.06, transparent: true, opacity: 0.82 });
  const glassDark = stdMat(new THREE.Color(color).multiplyScalar(0.72), { rough: 0.22, transparent: true, opacity: 0.86 });
  const paper = stdMat(label, { rough: 0.86 });
  const stripeMat = stdMat(stripe, { rough: 0.82 });
  g.add(mesh(G.cyl(.078, .088, .3, 12), glass, 0, .15, 0));
  g.add(mesh(G.cyl(.045, .078, .115, 12), glassDark, 0, .357, 0));
  g.add(mesh(G.cyl(.038, .045, .15, 10), glass, 0, .49, 0));
  g.add(mesh(G.torus(.044, .011, 6, 14), glassDark, 0, .57, 0, { rx: Math.PI / 2 }));
  g.add(mesh(G.cyl(.0885, .0915, .115, 12), paper, 0, .165, 0));
  g.add(mesh(G.cyl(.0895, .091, .026, 12), stripeMat, 0, .2, 0));
  g.add(mesh(G.cyl(.0875, .0885, .019, 12), paper, 0, .125, 0));
  g.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = false;
    }
  });
  return g;
}

// ---------------------------------------------------------------------------
// Детали самогонного аппарата дяди Сережи
// ---------------------------------------------------------------------------
export function makeStillPart(type) {
  const g = new THREE.Group();
  g.name = `still-part-${type}`;
  const copper = stdMat('#c07a3e', { rough: 0.28, metal: 0.7 });
  const copperDark = stdMat('#95582d', { rough: 0.36, metal: 0.62 });
  const steel = stdMat('#b7b9b1', { rough: 0.32, metal: 0.62 });
  const steelDark = stdMat('#727773', { rough: 0.4, metal: 0.55 });
  const iron = stdMat('#42423d', { rough: 0.74, metal: 0.35 });
  const brass = stdMat('#d2aa50', { rough: 0.32, metal: 0.65 });
  const add = (geo, mat, x, y, z, opts = {}) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    if (opts.rx) m.rotation.x = opts.rx;
    if (opts.ry) m.rotation.y = opts.ry;
    if (opts.rz) m.rotation.z = opts.rz;
    if (opts.scale) m.scale.set(...opts.scale);
    m.castShadow = true;
    m.receiveShadow = false;
    g.add(m);
    return m;
  };
  if (type === 'coil') {
    // медный змеевик: несколько витков и две трубки-конца
    for (let i = 0; i < 3; i++) {
      const turn = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.034, 8, 24, Math.PI * 1.72), copper);
      turn.rotation.x = Math.PI / 2;
      turn.rotation.z = i * 2.05;
      turn.position.y = 0.16 + i * 0.085;
      turn.castShadow = true;
      g.add(turn);
    }
    add(G.cyl(0.036, 0.036, 0.19, 8), copperDark, -0.2, 0.06, 0.02);
    add(G.cyl(0.036, 0.036, 0.19, 8), copperDark, 0.16, 0.38, -0.05);
    add(G.cyl(0.042, 0.058, 0.045, 8), brass, -0.2, 0.155, 0.02);
  } else if (type === 'tank') {
    // алюминиевый бидон с крышкой и ручками
    add(G.cyl(0.225, 0.245, 0.45, 16), steel, 0, 0.245, 0);
    add(G.torus(0.226, 0.022, 6, 20), steelDark, 0, 0.46, 0, { rx: Math.PI / 2 });
    add(G.cyl(0.2, 0.225, 0.06, 16), steelDark, 0, 0.49, 0);
    add(G.cyl(0.065, 0.08, 0.085, 12), steel, 0.09, 0.535, 0);
    add(G.cyl(0.052, 0.052, 0.04, 12), brass, 0.09, 0.592, 0);
    for (const s of [-1, 1]) {
      add(G.torus(0.085, 0.023, 6, 12, Math.PI), steelDark, s * 0.245, 0.34, 0, { ry: Math.PI / 2, rz: s * -.25 });
    }
    add(G.box(0.2, 0.012, 0.27), steelDark, 0.03, 0.32, 0.224, { ry: 0.18, rx: -0.25, rz: 0.25 });
    add(G.box(0.1, 0.1, 0.012), stdMat('#e8dbbb', { rough: 0.86 }), 0, 0.26, 0.247);
    add(G.box(0.07, 0.015, 0.014), stdMat('#9b3e31', { rough: 0.8 }), 0, 0.275, 0.254);
    add(G.box(0.055, 0.014, 0.014), stdMat('#9b3e31', { rough: 0.8 }), 0, 0.24, 0.254);
  } else if (type === 'burner') {
    // чугунная горелка с лапками и краником
    add(G.torus(0.175, 0.04, 8, 22), iron, 0, 0.21, 0, { rx: Math.PI / 2 });
    for (const a of [0, 1, 2, 3, 4, 5]) {
      add(G.box(0.045, 0.025, 0.09), iron, Math.cos(a * Math.PI / 3) * 0.17, 0.25, Math.sin(a * Math.PI / 3) * 0.17, { ry: -a * Math.PI / 3 });
    }
    add(G.cyl(0.16, 0.185, 0.08, 16), iron, 0, 0.16, 0);
    add(G.cyl(0.095, 0.12, 0.11, 12), steelDark, 0.02, 0.1, 0);
    for (const s of [-1, 1]) {
      add(G.box(0.035, 0.17, 0.035), iron, s * 0.2, 0.08, -0.03, { rz: s * .16 });
    }
    add(G.cyl(0.035, 0.035, 0.22, 8), brass, 0.27, 0.16, 0.06, { rz: Math.PI / 2 });
    add(G.cyl(0.055, 0.055, 0.04, 12), stdMat('#b23d31', { rough: 0.52 }), 0.39, 0.16, 0.06, { rz: Math.PI / 2 });
    add(G.cyl(0.035, 0.035, 0.11, 8), iron, -0.2, 0.12, 0.15, { rx: .9 });
  } else {
    // крышка с загогулиной-трубочкой
    add(G.cyl(0.24, 0.24, 0.055, 22), steel, 0, 0.1, 0);
    add(G.torus(0.232, 0.022, 6, 24), steelDark, 0, 0.13, 0, { rx: Math.PI / 2 });
    add(G.cyl(0.065, 0.085, 0.06, 12), brass, 0, 0.145, 0);
    const bend = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.033, 8, 22, Math.PI * 1.05), copper);
    bend.position.set(0.01, 0.255, 0);
    bend.rotation.z = -0.08;
    bend.castShadow = true;
    g.add(bend);
    add(G.cyl(0.033, 0.033, 0.13, 8), copperDark, 0.135, 0.21, 0, { rz: .12 });
    add(G.cyl(0.033, 0.033, 0.09, 8), copperDark, -0.11, 0.33, 0);
    for (const s of [-1, 1]) {
      add(G.cyl(0.018, 0.018, 0.04, 8), steelDark, s * 0.205, 0.1, 0.06);
    }
  }
  return g;
}
