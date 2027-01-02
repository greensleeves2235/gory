import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { G, mesh, mergedMesh, piece, mergeParts, mulberry32, range, pick, clamp, damp, bakeStatic } from './utils.js';
import * as TX from './textures.js';
import { stdMat } from './characters.js';
import { DERBY } from './derbyData.js';
import { DINO_DEFS, BANDANA_DEFS, makeDino, makeBandana, makeEmptyBottle, makeStillPart } from './items.js';
import {
  buildSpeakerStation,
  buildFootballGoal,
  buildFootballBall,
  buildKeeper,
  buildBikeRack,
  buildBoardTable,
  buildLegoStation,
  buildHq,
  buildWindowTarget,
  buildSashaScene,
  buildGopnikCrew,
  buildUncleVasya,
  buildBottleCart,
  buildBugStump,
  buildSeryozha,
  buildSafe,
  buildDerbyPitch,
  buildForestGate,
  buildClubHouse,
  buildClubDancer,
} from './stations.js';

// ---------------------------------------------------------------------------
// Local helpers
// ---------------------------------------------------------------------------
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

function setShadow(obj, cast = true, receive = true) {
  obj.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = cast;
      o.receiveShadow = receive;
    }
  });
  return obj;
}

function rectShape(w, h) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0);
  s.lineTo(w / 2, 0);
  s.lineTo(w / 2, h);
  s.lineTo(-w / 2, h);
  s.closePath();
  return s;
}

function gableShape(halfW, rise) {
  const s = new THREE.Shape();
  s.moveTo(-halfW, 0);
  s.lineTo(halfW, 0);
  s.lineTo(0, rise);
  s.closePath();
  return s;
}

// ---------------------------------------------------------------------------
// Carved window frame ("наличник")
// ---------------------------------------------------------------------------
function makeWindowUnit(style, trimMat, accentMat, glassMat, w = 1.08, h = 1.28, shutters = false) {
  const g = new THREE.Group();
  const hw = w / 2;
  const hh = h / 2;
  const glass = new THREE.Mesh(G.plane(w, h), glassMat);
  glass.position.z = 0.031;
  glass.receiveShadow = true;
  g.add(glass);

  const t = [];
  const a = [];

  // main frame
  t.push(piece(G.box(0.095, h + 0.12, 0.1), -hw - 0.02, 0, 0.055));
  t.push(piece(G.box(0.095, h + 0.12, 0.1), hw + 0.02, 0, 0.055));
  t.push(piece(G.box(w + 0.21, 0.095, 0.1), 0, hh + 0.02, 0.055));
  t.push(piece(G.box(w + 0.21, 0.095, 0.1), 0, -hh - 0.02, 0.055));
  // glazing bars: a cross plus a third horizontal bar
  t.push(piece(G.box(w, 0.042, 0.055), 0, 0.0, 0.073));
  t.push(piece(G.box(0.042, h, 0.055), 0, 0, 0.073));
  t.push(piece(G.box(w, 0.032, 0.05), 0, hh * 0.52, 0.066));
  t.push(piece(G.box(w, 0.032, 0.05), 0, -hh * 0.52, 0.066));

  // side pilasters with notches and diamond inlays
  for (const s of [-1, 1]) {
    const px = s * (hw + 0.17);
    t.push(piece(G.box(0.15, h + 0.25, 0.115), px, 0, 0.06));
    t.push(piece(G.box(0.245, 0.065, 0.13), px, hh + 0.085, 0.065));
    t.push(piece(G.box(0.23, 0.06, 0.13), px, -hh - 0.065, 0.065));
    for (const k of [-0.56, -0.28, 0.28, 0.56]) {
      t.push(piece(G.box(0.22, 0.05, 0.12), px, k * hh, 0.06));
      a.push(piece(G.box(0.062, 0.062, 0.055), px, k * hh, 0.128, 0, 0, Math.PI / 4));
    }
    t.push(piece(G.box(0.11, 0.12, 0.1), px, -hh - 0.2, 0.055));
    a.push(piece(G.box(0.058, 0.058, 0.058), px, -hh - 0.285, 0.075, 0, 0, Math.PI / 4));
  }

  // carved cornice and apron
  t.push(piece(G.box(w + 0.7, 0.13, 0.14), 0, hh + 0.145, 0.06));
  t.push(piece(G.box(w + 0.46, 0.105, 0.13), 0, hh + 0.255, 0.065));
  t.push(piece(G.box(w + 0.22, 0.09, 0.12), 0, hh + 0.35, 0.065));
  t.push(piece(G.box(w + 0.64, 0.135, 0.14), 0, -hh - 0.155, 0.065));
  t.push(piece(G.box(w + 0.4, 0.11, 0.13), 0, -hh - 0.27, 0.06));

  // drip drops / "серёжки"
  const drops = style === 'arch' ? 3 : 5;
  for (let i = 0; i < drops; i++) {
    const span = (w + 0.2) * 0.82;
    const x = drops === 1 ? 0 : -span / 2 + (i * span) / (drops - 1);
    t.push(piece(G.box(0.115, 0.15, 0.1), x, -hh - 0.375, 0.055));
    a.push(piece(G.box(0.058, 0.058, 0.064), x, -hh - 0.385, 0.116, 0, 0, Math.PI / 4));
    t.push(piece(G.sphere(0.042, 8, 6), x, -hh - 0.47, 0.055));
  }

  // top crown, four different village patterns
  const top = hh + 0.4;
  if (style === 'sun') {
    t.push(piece(G.cyl(0.185, 0.185, 0.125, 18), 0, top + 0.16, 0.06, Math.PI / 2));
    a.push(piece(G.torus(0.192, 0.03, 6, 22), 0, top + 0.16, 0.125));
    a.push(piece(G.cyl(0.06, 0.06, 0.06, 14), 0, top + 0.16, 0.145, Math.PI / 2));
    t.push(piece(G.torus(0.035, 0.016, 5, 12), 0, top + 0.16, 0.14));
    for (const s of [-1, 1]) {
      t.push(piece(G.cyl(0.1, 0.1, 0.105, 16), s * (hw + 0.09), top + 0.08, 0.055, Math.PI / 2));
      a.push(piece(G.box(0.058, 0.058, 0.06), s * (hw + 0.09), top + 0.08, 0.112, 0, 0, Math.PI / 4));
      t.push(piece(G.sphere(0.04, 8, 6), s * (hw + 0.25), top + 0.02, 0.055));
    }
    a.push(piece(G.box(0.1, 0.1, 0.07), 0, top + 0.41, 0.06, 0, 0, Math.PI / 4));
    t.push(piece(G.sphere(0.044, 8, 6), 0, top + 0.5, 0.06));
  } else if (style === 'arch') {
    t.push(piece(G.box(w + 0.48, 0.105, 0.125), 0, top + 0.03, 0.065));
    t.push(piece(G.box(w * 0.64, 0.095, 0.12), 0, top + 0.125, 0.065));
    t.push(piece(G.box(w * 0.36, 0.09, 0.115), 0, top + 0.215, 0.065));
    a.push(piece(G.box(0.1, 0.1, 0.07), 0, top + 0.35, 0.065, 0, 0, Math.PI / 4));
    t.push(piece(G.sphere(0.046, 8, 6), 0, top + 0.435, 0.065));
    for (const s of [-1, 1]) {
      t.push(piece(G.sphere(0.05, 8, 6), s * (hw + 0.02), top + 0.02, 0.06));
      a.push(piece(G.box(0.058, 0.058, 0.06), s * (hw + 0.02), top + 0.12, 0.055, 0, 0, Math.PI / 4));
    }
  } else if (style === 'comb') {
    const heights = [0.15, 0.22, 0.15, 0.3, 0.15, 0.22, 0.15];
    for (let i = 0; i < 7; i++) {
      const x = -(w * 0.36) + (i * (w * 0.72)) / 6;
      const hh2 = heights[i];
      t.push(piece(G.box(0.082, hh2, 0.105), x, top + hh2 / 2, 0.055));
      if (i % 2 === 0) a.push(piece(G.box(0.052, 0.052, 0.064), x, top + hh2 + 0.015, 0.055, 0, 0, Math.PI / 4));
    }
    t.push(piece(G.box(w * 0.82, 0.075, 0.13), 0, top - 0.015, 0.065));
    a.push(piece(G.box(0.095, 0.095, 0.07), 0, top + 0.27, 0.1, 0, 0, Math.PI / 4));
    t.push(piece(G.sphere(0.04, 8, 6), 0, top + 0.36, 0.07));
  } else {
    // "wave": a rosette between two rings and a row of beads
    t.push(piece(G.cyl(0.16, 0.16, 0.12, 18), 0, top + 0.13, 0.06, Math.PI / 2));
    a.push(piece(G.torus(0.165, 0.028, 6, 22), 0, top + 0.13, 0.122));
    a.push(piece(G.cyl(0.05, 0.05, 0.055, 12), 0, top + 0.13, 0.142, Math.PI / 2));
    for (const s of [-1, 1]) {
      t.push(piece(G.torus(0.085, 0.03, 6, 18), s * (hw + 0.02), top + 0.08, 0.055));
      a.push(piece(G.box(0.055, 0.055, 0.055), s * (hw + 0.02), top + 0.08, 0.105, 0, 0, Math.PI / 4));
      for (let i = 0; i < 2; i++) {
        t.push(piece(G.sphere(0.04, 8, 6), s * (hw * 0.5 + i * 0.095 * s), top + 0.02 + i * 0.025, 0.06));
      }
    }
    a.push(piece(G.box(0.092, 0.092, 0.07), 0, top + 0.36, 0.06, 0, 0, Math.PI / 4));
    t.push(piece(G.sphere(0.04, 8, 6), 0, top + 0.45, 0.06));
  }

  const trimMesh = mergedMesh(t, trimMat);
  const accentMesh = mergedMesh(a, accentMat);
  g.add(trimMesh, accentMesh);

  if (shutters) {
    for (const s of [-1, 1]) {
      const sx = s * (hw + 0.56);
      add(g, RB(0.34, h + 0.1, 0.055, 0.025), accentMat, sx, 0, 0.035);
      for (let i = 0; i < 5; i++) {
        add(g, G.box(0.23, 0.035, 0.028), trimMat, sx, -hh + (i / 4) * h, 0.072);
      }
      add(g, G.box(0.06, 0.1, 0.045), stdMat('#393b37', { rough: 0.5, metal: 0.35 }), s * (hw + 0.4), hh * 0.45, 0.06);
    }
  }
  return g;
}

// ---------------------------------------------------------------------------
// Wooden village house
// ---------------------------------------------------------------------------
export function makeHouse(h, aniso) {
  const g = new THREE.Group();
  g.name = `house-${h.number}`;
  g.position.set(h.side * 16.1, 0, h.z);
  g.rotation.y = h.side < 0 ? Math.PI / 2 : -Math.PI / 2;

  const w = h.w;
  const d = 5.8;
  const baseH = 0.5;
  const wallH = 3.2;
  const wallTop = baseH + wallH;
  const front = d / 2;

  const wallMat = new THREE.MeshStandardMaterial({
    map: TX.woodTexture(h.color, { seed: h.seed, rows: 6, repeatX: 2.2, repeatY: 1.0, anisotropy: aniso }),
    roughness: 0.92,
  });
  const gableMat = stdMat(h.color, { rough: 0.93 });
  const trimMat = stdMat(h.trim, { rough: 0.82 });
  const accentMat = stdMat(h.accent, { rough: 0.78 });
  const roofMat = new THREE.MeshStandardMaterial({
    map: TX.roofTexture(h.roof, { seed: h.seed + 5, type: h.roofType, repeatX: 3.5, repeatY: 2, anisotropy: aniso }),
    roughness: 0.95,
  });
  const glassMat = new THREE.MeshStandardMaterial({ map: TX.windowTexture(h.seed), roughness: 0.26, metalness: 0.06 });
  const darkWood = stdMat(new THREE.Color(h.color).multiplyScalar(0.72), { rough: 0.92 });
  const stoneMat = stdMat('#89857a', { rough: 0.96 });
  const brickMat = stdMat('#895849', { rough: 0.93 });
  const doorMat = stdMat(h.door || '#6d4a33', { rough: 0.83 });
  const metalMat = stdMat('#b5aa85', { rough: 0.4, metal: 0.55 });

  // foundation & plinth
  add(g, RB(w + 0.3, baseH, d + 0.3, 0.04), stoneMat, 0, baseH / 2, 0);
  add(g, G.box(w + 0.42, 0.12, d + 0.42), stdMat('#716e66', { rough: 0.95 }), 0, 0.08, 0);

  // log walls
  const wall = add(g, G.box(w, wallH, d), wallMat, 0, baseH + wallH / 2, 0);
  wall.castShadow = true;
  wall.receiveShadow = true;
  // corner boards and sill trim
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(g, G.box(0.2, wallH + 0.02, 0.2), darkWood, sx * (w / 2), baseH + wallH / 2, sz * (d / 2));
  add(g, G.box(w + 0.06, 0.13, 0.09), trimMat, 0, baseH + 0.07, front + 0.045);
  add(g, G.box(w + 0.06, 0.12, 0.08), darkWood, 0, wallTop - 0.07, front + 0.04);

  // roof + gables
  const rise = h.type === 'front' ? 1.95 : 1.8;
  const ov = 0.55;
  if (h.type === 'front') {
    const half = w / 2 + ov;
    const sl = Math.hypot(half, rise);
    const ang = Math.atan2(rise, half);
    for (const s of [-1, 1]) {
      const slab = add(g, G.box(sl, 0.15, d + 1.0), roofMat, (s * half) / 2, wallTop + rise / 2, 0, { rz: -s * ang });
      slab.castShadow = true;
      slab.receiveShadow = true;
    }
    add(g, G.box(0.3, 0.11, d + 1.08), stdMat(new THREE.Color(h.roof).multiplyScalar(0.78), { rough: 0.92 }), 0, wallTop + rise + 0.07, 0);
    const tri = new THREE.ShapeGeometry(gableShape(w / 2 + 0.01, rise - 0.02));
    const frontTri = new THREE.Mesh(tri, gableMat);
    frontTri.position.set(0, wallTop, d / 2 + 0.012);
    frontTri.castShadow = true;
    g.add(frontTri);
    const backTri = new THREE.Mesh(tri, gableMat);
    backTri.position.set(0, wallTop, -d / 2 - 0.012);
    backTri.rotation.y = Math.PI;
    g.add(backTri);
    // gable battens
    const battens = [];
    for (let i = -3; i <= 3; i++) {
      if (i === 0) continue;
      const xx = i * (w * 0.115);
      const topY = wallTop + rise * (1 - Math.abs(xx) / (w / 2)) - 0.08;
      const hh = Math.max(0.08, topY - wallTop - 0.05);
      battens.push(piece(G.box(0.055, hh, 0.06), xx, wallTop + 0.05 + hh / 2, front + 0.035));
    }
    g.add(mergedMesh(battens, darkWood));
    // attic window
    const attic = makeWindowUnit('sun', trimMat, accentMat, glassMat, 0.82, 0.84, false);
    attic.position.set(0, wallTop + 0.6, front + 0.055);
    attic.scale.setScalar(0.62);
    g.add(attic);
    // chimney
    add(g, G.box(0.56, 1.55, 0.56), brickMat, -w * 0.26, wallTop + rise * 0.68 + 0.45, -d * 0.14);
    add(g, G.box(0.67, 0.11, 0.67), stdMat('#6b4439', { rough: 0.93 }), -w * 0.26, wallTop + rise * 0.68 + 1.25, -d * 0.14);
    add(g, G.cyl(0.13, 0.16, 0.38, 8), brickMat, -w * 0.26, wallTop + rise * 0.68 + 1.45, -d * 0.14);
  } else {
    // ridge parallel to the street
    const half = d / 2 + ov;
    const sl = Math.hypot(half, rise);
    const ang = Math.atan2(rise, half);
    for (const s of [-1, 1]) {
      const slab = add(g, G.box(w + 1.0, 0.15, sl), roofMat, 0, wallTop + rise / 2, (s * half) / 2, { rx: s * ang });
      slab.castShadow = true;
      slab.receiveShadow = true;
    }
    add(g, G.box(w + 1.08, 0.11, 0.3), stdMat(new THREE.Color(h.roof).multiplyScalar(0.78), { rough: 0.92 }), 0, wallTop + rise + 0.07, 0);
    // gable ends at left & right sides
    const triGeo = new THREE.ShapeGeometry(gableShape(d / 2 + 0.01, rise - 0.02));
    for (const s of [-1, 1]) {
      const t = new THREE.Mesh(triGeo, gableMat);
      t.rotation.y = (s * Math.PI) / 2;
      t.position.set(s * (w / 2 + 0.012), wallTop, 0);
      t.castShadow = true;
      g.add(t);
      // round vent on each gable
      add(g, G.cyl(0.3, 0.3, 0.08, 18), trimMat, s * (w / 2 + 0.045), wallTop + 0.65, 0, { rz: Math.PI / 2 });
      add(g, G.cyl(0.2, 0.2, 0.1, 18), darkWood, s * (w / 2 + 0.055), wallTop + 0.65, 0, { rz: Math.PI / 2 });
    }
    // chimney
    add(g, G.box(0.56, 1.45, 0.56), brickMat, w * 0.27, wallTop + rise + 0.22, -0.45);
    add(g, G.box(0.67, 0.11, 0.67), stdMat('#6b4439', { rough: 0.93 }), w * 0.27, wallTop + rise + 0.99, -0.45);
    add(g, G.cyl(0.13, 0.16, 0.38, 8), brickMat, w * 0.27, wallTop + rise + 1.19, -0.45);
  }

  // facade windows
  const windowW = 1.08;
  const windowH = 1.28;
  const windowY = baseH + 1.58;
  for (const x of [-w * 0.3, w * 0.3]) {
    const unit = makeWindowUnit(h.style, trimMat, accentMat, glassMat, windowW, windowH, h.shutters);
    unit.position.set(x, windowY, front + 0.028);
    g.add(unit);
    // flower box under each window
    const fb = new THREE.Group();
    fb.position.set(x, windowY - windowH / 2 - 0.52, front + 0.24);
    g.add(fb);
    add(fb, RB(1.0, 0.17, 0.22, 0.03), darkWood, 0, 0, 0);
    add(fb, G.box(0.9, 0.035, 0.17), stdMat('#4e3d2a', { rough: 0.95 }), 0, 0.09, 0);
    const flowerCols = ['#d94a3c', '#f1d46e', '#f5efe0', '#d266a0'];
    for (let i = 0; i < 7; i++) {
      const fx = -0.38 + i * 0.127;
      add(fb, G.sphere(0.075, 8, 6), stdMat('#537a41', { rough: 0.96, flat: true }), fx, 0.13 + (i % 2) * 0.025, 0, { scale: [1.05, 0.8, 0.8] });
      add(fb, G.sphere(0.04, 7, 5), stdMat(flowerCols[i % flowerCols.length], { rough: 0.8, flat: true }), fx + 0.035, 0.2 + (i % 2) * 0.025, 0.03);
    }
  }

  // front door + porch
  const door = new THREE.Group();
  door.position.set(0, baseH, front + 0.028);
  g.add(door);
  add(door, RB(1.02, 2.07, 0.085, 0.025), doorMat, 0, 1.035, 0.01);
  add(door, RB(0.72, 0.68, 0.04, 0.03), new THREE.MeshStandardMaterial({ color: new THREE.Color(h.door || '#6d4a33').multiplyScalar(1.15), roughness: 0.82 }), 0, 0.58, 0.06);
  add(door, RB(0.72, 0.75, 0.04, 0.03), new THREE.MeshStandardMaterial({ color: new THREE.Color(h.door || '#6d4a33').multiplyScalar(1.15), roughness: 0.82 }), 0, 1.47, 0.06);
  add(door, G.sphere(0.052, 10, 8), metalMat, 0.36, 1.0, 0.095);
  add(door, G.box(0.14, 0.035, 0.03), metalMat, 0.36, 1.0, 0.075);
  // casing
  const casing = [];
  for (const s of [-1, 1]) {
    casing.push(piece(G.box(0.15, 2.26, 0.12), s * 0.6, 1.11, 0.055));
    casing.push(piece(G.box(0.24, 0.1, 0.14), s * 0.6, 2.2, 0.06));
    casing.push(piece(G.box(0.08, 2.12, 0.1), s * 0.49, 1.08, 0.075));
  }
  casing.push(piece(G.box(1.46, 0.15, 0.14), 0, 2.25, 0.06));
  casing.push(piece(G.box(1.65, 0.11, 0.14), 0, 2.36, 0.06));
  casing.push(piece(G.box(1.09, 0.085, 0.13), 0, 2.47, 0.06));
  g.add(mergedMesh(casing, trimMat));
  // white carved crown above the door
  const crown = [];
  crown.push(piece(G.cyl(0.14, 0.14, 0.1, 16), 0, 2.7, 0.065, Math.PI / 2));
  crown.push(piece(G.box(0.086, 0.086, 0.065), 0, 2.91, 0.065, 0, 0, Math.PI / 4));
  for (const s of [-1, 1]) {
    crown.push(piece(G.cyl(0.08, 0.08, 0.09, 14), s * 0.36, 2.66, 0.06, Math.PI / 2));
    crown.push(piece(G.box(0.06, 0.06, 0.06), s * 0.36, 2.66, 0.1, 0, 0, Math.PI / 4));
    crown.push(piece(G.box(0.07, 0.16, 0.08), s * 0.66, 2.6, 0.06));
    crown.push(piece(G.box(0.07, 0.16, 0.08), s * 0.66, 2.21, 0.06));
  }
  g.add(mergedMesh(crown, accentMat));

  // porch deck, steps, posts and little roof
  add(g, RB(2.25, 0.15, 1.2, 0.025), darkWood, 0, 0.485, front + 0.6);
  for (let i = 0; i < 3; i++) {
    add(g, RB(1.52 - i * 0.06, 0.145, 0.33, 0.02), i === 2 ? stoneMat : darkWood, 0, 0.42 - i * 0.14, front + 1.25 + i * 0.28);
  }
  const porchTrim = [];
  for (const s of [-1, 1]) {
    const px = s * 0.94;
    const pz = front + 1.08;
    porchTrim.push(piece(G.box(0.24, 0.2, 0.24), px, 0.66, pz));
    porchTrim.push(piece(G.cyl(0.075, 0.085, 1.78, 12), px, 1.65, pz));
    porchTrim.push(piece(G.torus(0.088, 0.025, 6, 14), px, 1.0, pz, Math.PI / 2));
    porchTrim.push(piece(G.torus(0.088, 0.025, 6, 14), px, 2.18, pz, Math.PI / 2));
    porchTrim.push(piece(G.box(0.25, 0.12, 0.25), px, 2.6, pz));
    // carved brackets under the porch roof
    porchTrim.push(piece(G.box(0.08, 0.35, 0.08), px + s * 0.16, 2.42, pz));
    porchTrim.push(piece(G.cyl(0.075, 0.075, 0.08, 10), px + s * 0.16, 2.28, pz, Math.PI / 2));
    porchTrim.push(piece(G.box(0.24, 0.1, 0.1), px, 2.72, pz));
  }
  g.add(mergedMesh(porchTrim, trimMat));
  const porchRoof = add(g, G.box(2.4, 0.085, 1.62), roofMat, 0, 2.83, front + 0.7, { rx: 0.17 });
  porchRoof.castShadow = true;
  add(g, G.box(2.45, 0.12, 0.07), trimMat, 0, 2.61, front + 1.5);
  add(g, G.box(2.4, 0.1, 0.06), darkWood, 0, 3.02, front + 0.02);

  // house number plaque
  const numMat = new THREE.MeshStandardMaterial({ map: TX.houseNumberTexture(h.number), roughness: 0.72 });
  const num = new THREE.Mesh(G.plane(0.48, 0.36), numMat);
  num.position.set(1.32, baseH + 1.98, front + 0.055);
  g.add(num);

  // warm porch lamp
  add(g, G.sphere(0.065, 10, 8), stdMat('#ffe3a3', { rough: 0.35, emissive: '#e8a43e', emissiveIntensity: 0.95 }), 0.84, 2.42, front + 0.14);
  add(g, G.cone(0.09, 0.08, 10), stdMat('#353a36', { rough: 0.5, metal: 0.35 }), 0.84, 2.5, front + 0.14);

  g.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  // glass and petal-sized details shouldn't cast hard shadows
  g.traverse((o) => {
    if (o.isMesh && o.material === glassMat) o.castShadow = false;
  });
  return bakeStatic(g);
}

// ---------------------------------------------------------------------------
// Painted picket fences + carved gates
// ---------------------------------------------------------------------------
function buildFences(group, houses, rng) {
  const FENCE_X = 10.88;
  const Z_MIN = -83.2;
  const Z_MAX = 83.2;
  const GATE_HALF = 0.95;
  const picketGeo = mergeParts([
    piece(G.box(0.105, 1.08, 0.035), 0, 0.54, 0),
    piece(G.cone(0.076, 0.17, 4), 0, 1.165, 0, 0, Math.PI / 4, 0),
  ]);
  const picketMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.88 });
  const pickets = [];
  const rails = [];
  const posts = [];
  const caps = [];

  for (const side of [-1, 1]) {
    const x = side * FENCE_X;
    const list = houses
      .filter((h) => h.side === side)
      .slice()
      .sort((a, b) => a.z - b.z);
    const gates = list.map((h) => ({ h, a: h.z - GATE_HALF, b: h.z + GATE_HALF }));
    const intervals = [];
    let cur = Z_MIN;
    for (const gate of gates) {
      if (gate.a > cur + 0.2) intervals.push([cur, gate.a]);
      cur = gate.b;
      // gate posts at both sides of the opening
      for (const pz of [gate.a - 0.06, gate.b + 0.06]) {
        const col = new THREE.Color(gate.h.fence).multiplyScalar(0.82);
        posts.push({ x, z: pz, color: col });
        caps.push({ x, z: pz, color: new THREE.Color(gate.h.trim) });
      }
    }
    if (cur < Z_MAX - 0.2) intervals.push([cur, Z_MAX]);

    const nearest = (z) => {
      let best = list[0];
      let bd = Infinity;
      for (const h of list) {
        const d = Math.abs(h.z - z);
        if (d < bd) {
          bd = d;
          best = h;
        }
      }
      return best;
    };

    for (const [a, b] of intervals) {
      const railColor = new THREE.Color(nearest((a + b) / 2).fence).multiplyScalar(0.82);
      rails.push({ x, z: (a + b) / 2, len: b - a, y: 0.36, color: railColor });
      rails.push({ x, z: (a + b) / 2, len: b - a, y: 0.93, color: railColor });
      rails.push({ x, z: (a + b) / 2, len: b - a, y: 0.06, color: railColor });
      for (let z = a + 0.11; z < b - 0.04; z += 0.205) {
        const h = nearest(z);
        const col = new THREE.Color(h.fence).offsetHSL(rng() * 0.015 - 0.007, 0, rng() * 0.06 - 0.03);
        pickets.push({
          x: x + (rng() - 0.5) * 0.02,
          z: z + (rng() - 0.5) * 0.01,
          y: 0,
          ry: (rng() - 0.5) * 0.035,
          sy: 0.93 + rng() * 0.1,
          color: col,
        });
      }
    }

    // gates
    for (const { h } of gates) {
      const gate = new THREE.Group();
      gate.position.set(side * (FENCE_X - 0.05), 0, h.z);
      gate.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
      group.add(gate);
      const light = stdMat(new THREE.Color(h.fence).offsetHSL(0, 0.02, 0.06), { rough: 0.88 });
      const dark = stdMat(new THREE.Color(h.fence).offsetHSL(0, 0, -0.08), { rough: 0.9 });
      const trim = stdMat(h.trim, { rough: 0.82 });
      const metal = stdMat('#5d6060', { rough: 0.45, metal: 0.5 });
      const partsL = [];
      const partsD = [];
      const partsM = [];
      for (const s of [-1, 1]) {
        const cx = s * 0.455;
        const dir = s; // which way the diagonal leans
        partsL.push(piece(G.box(0.85, 1.1, 0.05), cx, 0.8, 0));
        partsD.push(piece(G.box(0.9, 0.085, 0.075), cx, 0.285, 0.005));
        partsD.push(piece(G.box(0.9, 0.085, 0.075), cx, 1.33, 0.005));
        partsD.push(piece(G.box(0.085, 1.16, 0.075), cx - 0.405, 0.8, 0.005));
        partsD.push(piece(G.box(0.085, 1.16, 0.075), cx + 0.405, 0.8, 0.005));
        partsL.push(piece(G.box(0.93, 0.07, 0.045), cx, 0.8, 0.04, 0, 0, dir * 0.61));
        // vertical grooves
        for (const off of [-0.25, -0.05, 0.15, 0.3]) {
          partsD.push(piece(G.box(0.018, 0.98, 0.02), cx + off, 0.8, 0.034));
        }
        // decorative spear tips
        for (const off of [-0.24, 0.0, 0.24]) {
          partsL.push(piece(G.cone(0.066, 0.18, 4), cx + off, 1.46, 0, 0, Math.PI / 4, 0));
        }
        // hinges & latch points
        partsM.push(piece(G.box(0.08, 0.06, 0.04), cx - 0.43, 0.46, 0.055));
        partsM.push(piece(G.box(0.08, 0.06, 0.04), cx - 0.43, 1.16, 0.055));
      }
      partsM.push(piece(G.box(0.12, 0.075, 0.075), 0, 0.84, 0.065));
      partsM.push(piece(G.cyl(0.034, 0.034, 0.09, 8), -0.13, 0.84, 0.085, Math.PI / 2));
      const gateMain = mergedMesh(partsL, light);
      const gateFrame = mergedMesh(partsD, dark);
      const gateMetal = mergedMesh(partsM, metal);
      gate.add(gateMain, gateFrame, gateMetal);
      // house number on a small plate next to the gate
      const back = add(gate, G.box(0.46, 0.36, 0.035), trim, 1.06, 1.5, 0.03);
      const numMesh = new THREE.Mesh(
        G.plane(0.4, 0.3),
        new THREE.MeshStandardMaterial({ map: TX.houseNumberTexture(h.number), roughness: 0.7 }),
      );
      numMesh.position.set(1.06, 1.5, 0.055);
      gate.add(numMesh);
      gate.traverse((o) => {
        if (o.isMesh) {
          o.castShadow = true;
          o.receiveShadow = true;
        }
      });
      bakeStatic(gate);
    }
  }

  // pickets instanced
  const inst = new THREE.InstancedMesh(picketGeo, picketMat, pickets.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const pos = new THREE.Vector3();
  const sc = new THREE.Vector3();
  pickets.forEach((p, i) => {
    pos.set(p.x, p.y, p.z);
    q.setFromEuler(new THREE.Euler(0, p.ry, 0));
    sc.set(1, p.sy, 1);
    m.compose(pos, q, sc);
    inst.setMatrixAt(i, m);
    inst.setColorAt(i, p.color);
  });
  inst.castShadow = true;
  inst.receiveShadow = true;
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  group.add(inst);

  // rails instanced
  const railInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), picketMat, rails.length);
  rails.forEach((r, i) => {
    pos.set(r.x, r.y, r.z);
    q.identity();
    sc.set(0.06, 0.07, r.len);
    m.compose(pos, q, sc);
    railInst.setMatrixAt(i, m);
    railInst.setColorAt(i, r.color);
  });
  railInst.castShadow = true;
  railInst.receiveShadow = true;
  group.add(railInst);

  // posts & caps instanced
  const postInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), picketMat, posts.length);
  posts.forEach((p, i) => {
    pos.set(p.x, 0.77, p.z);
    q.identity();
    sc.set(0.19, 1.54, 0.19);
    m.compose(pos, q, sc);
    postInst.setMatrixAt(i, m);
    postInst.setColorAt(i, p.color);
  });
  postInst.castShadow = true;
  group.add(postInst);

  const capInst = new THREE.InstancedMesh(G.sphere(0.115, 10, 7), picketMat, caps.length);
  caps.forEach((p, i) => {
    pos.set(p.x, 1.59, p.z);
    q.identity();
    sc.set(1, 1.05, 1);
    m.compose(pos, q, sc);
    capInst.setMatrixAt(i, m);
    capInst.setColorAt(i, p.color);
  });
  capInst.castShadow = true;
  group.add(capInst);
}

// ---------------------------------------------------------------------------
// Trees and greenery
// ---------------------------------------------------------------------------
function tube(parent, a, b, r, mat, seg = 7) {
  const va = new THREE.Vector3(...a);
  const vb = new THREE.Vector3(...b);
  const dir = vb.clone().sub(va);
  const len = Math.round(dir.length() * 1000) / 1000;
  const m = new THREE.Mesh(G.cyl(r, r, len, seg), mat);
  m.position.copy(va).add(vb).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function makeBirch(rng, scale, mats) {
  const g = new THREE.Group();
  const trunkGeo = new THREE.CylinderGeometry(0.1, 0.2, 5.7, 10);
  const trunk = new THREE.Mesh(trunkGeo, mats.birch);
  trunk.position.y = 2.85;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  g.add(trunk);
  for (let i = 0; i < 4; i++) {
    const a = rng() * Math.PI * 2;
    const y0 = 3.1 + i * 0.5;
    const len = 1.6 + rng() * 1.2;
    tube(g, [0, y0, 0], [Math.cos(a) * len * 0.6, y0 + len * 0.55, Math.sin(a) * len * 0.6], 0.055, mats.branch);
  }
  const leafGeo = G.ico(1, 1);
  const leafMat = pick(rng, mats.leaves);
  const blobs = [
    [0, 5.75, 0, 1.55],
    [-1.05, 5.25, 0.35, 1.1],
    [1.05, 5.45, -0.3, 1.15],
    [0.25, 5.1, 1.1, 1.0],
    [-0.35, 6.65, -0.1, 1.15],
    [0.5, 6.35, -0.75, 0.9],
  ];
  for (const [x, y, z, r] of blobs) {
    const b = new THREE.Mesh(leafGeo, leafMat);
    b.position.set(x + range(rng, -0.2, 0.2), y, z + range(rng, -0.2, 0.2));
    b.scale.set(r * range(rng, 0.9, 1.1), r * range(rng, 0.82, 1.05), r * range(rng, 0.9, 1.12));
    b.rotation.set(rng() * 2, rng() * 3, rng() * 2);
    b.castShadow = true;
    b.receiveShadow = true;
    g.add(b);
  }
  g.scale.setScalar(scale);
  return bakeStatic(g);
}

function makePoplar(rng, scale, mats) {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(G.cyl(0.14, 0.25, 7.2, 10), mats.trunk);
  trunk.position.y = 3.6;
  trunk.castShadow = true;
  g.add(trunk);
  for (let i = 0; i < 3; i++) {
    const a = rng() * Math.PI * 2;
    tube(g, [0, 3.6 + i * 0.85, 0], [Math.cos(a) * 0.75, 4.7 + i * 0.85, Math.sin(a) * 0.75], 0.06, mats.trunk);
  }
  const leafGeo = G.ico(1, 1);
  const leafMat = pick(rng, mats.leaves);
  const blobs = [
    [0, 4.9, 0, 1.35, 1.7],
    [0.25, 6.1, 0.15, 1.3, 1.65],
    [-0.2, 7.2, -0.1, 1.15, 1.6],
    [0.15, 8.25, 0.05, 0.9, 1.5],
    [-0.1, 9.05, 0, 0.6, 1.35],
  ];
  for (const [x, y, z, r, sy] of blobs) {
    const b = new THREE.Mesh(leafGeo, leafMat);
    b.position.set(x + range(rng, -0.15, 0.15), y, z + range(rng, -0.15, 0.15));
    b.scale.set(r * range(rng, 0.9, 1.1), sy * r, r * range(rng, 0.9, 1.1));
    b.rotation.set(rng(), rng() * 3, rng());
    b.castShadow = true;
    b.receiveShadow = true;
    g.add(b);
  }
  g.scale.setScalar(scale);
  return bakeStatic(g);
}

function makeSpruce(rng, scale, mats) {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(G.cyl(0.1, 0.2, 2.6, 8), mats.trunk);
  trunk.position.y = 1.3;
  trunk.castShadow = true;
  g.add(trunk);
  const radii = [1.85, 1.65, 1.42, 1.18, 0.93, 0.67, 0.42];
  for (let i = 0; i < radii.length; i++) {
    const cone = new THREE.Mesh(G.cone(radii[i], 1.55, 10), mats.spruce[i % 2]);
    cone.position.y = 1.45 + i * 0.86 + 0.75;
    cone.rotation.y = i * 0.43;
    cone.castShadow = true;
    cone.receiveShadow = true;
    g.add(cone);
  }
  g.scale.setScalar(scale);
  return bakeStatic(g);
}

function makeBush(rng, scale, mats, flowerColor = null) {
  const g = new THREE.Group();
  const geo = G.ico(1, 1);
  const leafMat = pick(rng, mats.leaves);
  const n = 3 + Math.floor(rng() * 2);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rng();
    const r = 0.52 + rng() * 0.35;
    const b = new THREE.Mesh(geo, leafMat);
    b.position.set(Math.cos(a) * (i === 0 ? 0 : 0.55), (i === 0 ? 0.58 : 0.42) * r / 0.6, Math.sin(a) * (i === 0 ? 0 : 0.45));
    b.scale.set(r, r * 0.8, r);
    b.rotation.set(rng() * 2, rng() * 3, rng());
    b.castShadow = true;
    b.receiveShadow = true;
    g.add(b);
  }
  if (flowerColor) {
    const fm = stdMat(flowerColor, { rough: 0.8, flat: true });
    for (let i = 0; i < 8; i++) {
      const a = rng() * Math.PI * 2;
      const rr = 0.35 + rng() * 0.72;
      const f = new THREE.Mesh(G.sphere(0.065, 7, 5), fm);
      f.position.set(Math.cos(a) * rr, 0.32 + rng() * 0.55, Math.sin(a) * rr * 0.8);
      g.add(f);
    }
  }
  g.scale.setScalar(scale);
  return bakeStatic(g);
}

function makeBackgroundTree(rng, scale, mats) {
  const g = new THREE.Group();
  const leafMat = pick(rng, mats.bgLeaves);
  const trunk = new THREE.Mesh(G.cyl(0.16, 0.3, 5.4, 7), mats.trunk);
  trunk.position.y = 2.7;
  g.add(trunk);
  for (let i = 0; i < 3; i++) {
    const b = new THREE.Mesh(G.ico(1, 1), leafMat);
    b.position.set(range(rng, -1.1, 1.1), 5.0 + i * 1.45, range(rng, -0.9, 0.9));
    const r = 2.2 - i * 0.35;
    b.scale.set(r, r * 1.1, r);
    b.rotation.set(rng(), rng(), rng());
    b.castShadow = false;
    g.add(b);
  }
  g.scale.setScalar(scale);
  return bakeStatic(g);
}

// ---------------------------------------------------------------------------
// Props: car, well, benches, woodpiles, garden, clothesline, street sign
// ---------------------------------------------------------------------------
function makeCar() {
  const g = new THREE.Group();
  g.name = 'car';
  const teal = stdMat('#225c5a', { rough: 0.42, metal: 0.32 });
  const tealDark = stdMat('#184745', { rough: 0.46, metal: 0.3 });
  const glass = stdMat('#1c313a', { rough: 0.12, metal: 0.5 });
  const chrome = stdMat('#c2c1b4', { rough: 0.28, metal: 0.7 });
  const tire = stdMat('#1d2223', { rough: 0.95 });
  const hub = stdMat('#c7c4b7', { rough: 0.38, metal: 0.55 });
  const black = stdMat('#242b2e', { rough: 0.7 });
  const lamp = stdMat('#fff1c9', { rough: 0.25, emissive: '#f5d99d', emissiveIntensity: 0.3 });
  const red = stdMat('#a52e26', { rough: 0.3, emissive: '#5e1713', emissiveIntensity: 0.25 });
  // body panels
  add(g, RB(1.86, 0.5, 4.16, 0.2), teal, 0, 0.68, 0);
  add(g, RB(1.76, 0.12, 1.22, 0.09), teal, 0, 0.965, 1.38);
  add(g, RB(1.76, 0.12, 0.82, 0.09), teal, 0, 0.965, -1.6);
  add(g, RB(1.62, 0.58, 2.02, 0.23), glass, 0, 1.22, -0.19);
  add(g, RB(1.52, 0.085, 1.6, 0.08), teal, 0, 1.535, -0.22);
  add(g, RB(1.88, 0.13, 4.25, 0.07), tealDark, 0, 0.43, 0);
  // pillars
  for (const s of [-1, 1]) {
    add(g, G.box(0.075, 0.58, 0.1), teal, s * 0.795, 1.23, 0.73, { rx: -0.36 });
    add(g, G.box(0.07, 0.6, 0.09), teal, s * 0.795, 1.23, -0.23);
    add(g, G.box(0.09, 0.58, 0.12), teal, s * 0.785, 1.23, -1.13, { rx: 0.3 });
    // mirrors
    add(g, RB(0.16, 0.1, 0.2, 0.035), teal, s * 1.02, 1.12, 0.67);
    add(g, G.box(0.06, 0.04, 0.1), tealDark, s * 0.93, 1.1, 0.69);
    // headlights / tail lamps
    add(g, RB(0.44, 0.16, 0.045, 0.035), lamp, s * 0.62, 0.8, 2.09);
    add(g, RB(0.38, 0.16, 0.045, 0.035), red, s * 0.64, 0.82, -2.09);
    add(g, RB(0.14, 0.1, 0.045, 0.025), stdMat('#e8a03e', { rough: 0.3 }), s * 0.88, 0.8, 2.04);
    // door seams & handles
    add(g, G.box(0.025, 0.46, 0.012), tealDark, s * 0.932, 0.72, -0.18);
    add(g, G.box(0.025, 0.46, 0.012), tealDark, s * 0.932, 0.72, -1.02);
    add(g, RB(0.035, 0.045, 0.16, 0.015), chrome, s * 1.0, 0.86, -0.27);
    add(g, RB(0.035, 0.045, 0.16, 0.015), chrome, s * 1.0, 0.86, -1.1);
  }
  // bumpers & grille
  add(g, RB(1.9, 0.17, 0.16, 0.06), tealDark, 0, 0.46, 2.1);
  add(g, RB(1.9, 0.17, 0.16, 0.06), tealDark, 0, 0.46, -2.1);
  add(g, RB(0.55, 0.14, 0.045, 0.025), black, 0, 0.68, 2.1);
  for (let i = -2; i <= 2; i++) add(g, G.box(0.03, 0.1, 0.02), chrome, i * 0.09, 0.68, 2.13);
  // number plates
  const plateCanvas = TX.makeCanvas(256, 80, (ctx, w, h) => {
    ctx.fillStyle = '#f1eee2';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#252d2c';
    ctx.lineWidth = 7;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.fillStyle = '#1f2928';
    ctx.font = '800 48px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Л 321 ЛГ', w / 2, h / 2 + 2);
  });
  const plateTex = new THREE.CanvasTexture(plateCanvas);
  plateTex.colorSpace = THREE.SRGBColorSpace;
  const plateMat = new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.65 });
  for (const zz of [2.19, -2.19]) {
    const plate = new THREE.Mesh(G.plane(0.46, 0.145), plateMat);
    plate.position.set(0, 0.56, zz);
    if (zz < 0) plate.rotation.y = Math.PI;
    g.add(plate);
  }
  // wheels
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const wheel = new THREE.Group();
    wheel.position.set(sx * 0.88, 0.34, sz * 1.3);
    g.add(wheel);
    add(wheel, G.cyl(0.335, 0.335, 0.23, 20), tire, 0, 0, 0, { rz: Math.PI / 2 });
    add(wheel, G.cyl(0.195, 0.195, 0.24, 16), hub, 0, 0, 0, { rz: Math.PI / 2 });
    add(wheel, G.cyl(0.075, 0.075, 0.255, 10), tealDark, 0, 0, 0, { rz: Math.PI / 2 });
    add(wheel, new THREE.TorusGeometry(0.26, 0.03, 6, 20), tire, sx * 0.085, 0, 0, { ry: Math.PI / 2 });
  }
  // antenna & exhaust
  add(g, G.cyl(0.012, 0.012, 0.8, 5), chrome, -0.7, 1.92, -1.25, { rx: 0.22 });
  add(g, G.cyl(0.045, 0.045, 0.25, 8), chrome, -0.6, 0.25, -2.15, { rx: Math.PI / 2 });
  g.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return bakeStatic(g);
}

function makeWell() {
  const g = new THREE.Group();
  g.name = 'well';
  const stone = stdMat('#96938a', { rough: 0.95 });
  const stoneDark = stdMat('#6c6a64', { rough: 0.96 });
  const wood = stdMat('#6b4b35', { rough: 0.86 });
  const woodDark = stdMat('#4d3729', { rough: 0.9 });
  const roofMat = stdMat('#746251', { rough: 0.9 });
  const metal = stdMat('#8c8f8b', { rough: 0.38, metal: 0.6 });
  add(g, G.cyl(0.8, 0.86, 0.76, 18), stone, 0, 0.38, 0);
  add(g, new THREE.TorusGeometry(0.72, 0.12, 8, 24), stone, 0, 0.77, 0, { rx: Math.PI / 2 });
  for (const yy of [0.22, 0.48, 0.7]) add(g, G.torus(0.83, 0.022, 6, 24), stoneDark, 0, yy, 0, { rx: Math.PI / 2 });
  const water = add(g, G.circle(0.61, 24), stdMat('#223a40', { rough: 0.15, metal: 0.35 }), 0, 0.79, 0, { rx: -Math.PI / 2 });
  water.receiveShadow = true;
  for (const s of [-1, 1]) {
    add(g, G.box(0.13, 2.55, 0.13), wood, s * 0.76, 1.25, 0);
    add(g, G.box(0.19, 0.1, 0.19), woodDark, s * 0.76, 2.54, 0);
  }
  add(g, G.cyl(0.048, 0.048, 1.75, 8), woodDark, 0, 1.72, 0, { rz: Math.PI / 2 });
  // roof — ridge along Z
  for (const s of [-1, 1]) {
    add(g, G.box(0.82, 0.075, 1.9), roofMat, s * 0.34, 2.82, 0, { rz: -s * 0.62 });
  }
  add(g, G.box(0.12, 0.1, 1.95), woodDark, 0, 3.07, 0);
  // rope and bucket
  add(g, G.cyl(0.015, 0.015, 1.1, 5), stdMat('#c6b38d', { rough: 0.95 }), 0.22, 1.13, 0.06);
  add(g, G.cyl(0.21, 0.17, 0.34, 12), wood, 0.22, 0.53, 0.06);
  add(g, G.torus(0.22, 0.02, 5, 16), metal, 0.22, 0.69, 0.06, { rx: Math.PI / 2 });
  add(g, new THREE.TorusGeometry(0.2, 0.022, 5, 14, Math.PI), metal, 0.22, 0.8, 0.06);
  // crank
  add(g, G.cyl(0.028, 0.028, 0.16, 8), metal, 0.88, 1.72, 0, { rz: Math.PI / 2 });
  add(g, G.cyl(0.024, 0.024, 0.32, 8), metal, 0.95, 1.56, 0.08);
  add(g, G.cyl(0.03, 0.03, 0.2, 8), metal, 0.95, 1.41, 0.17, { rx: Math.PI / 2 });
  add(g, G.cyl(0.04, 0.04, 0.14, 8), woodDark, 0.95, 1.4, 0.27, { rx: Math.PI / 2 });
  g.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return bakeStatic(g);
}

function makeBench() {
  const g = new THREE.Group();
  const wood = stdMat('#8b6542', { rough: 0.86 });
  const woodDark = stdMat('#5c412d', { rough: 0.9 });
  const metal = stdMat('#3b4241', { rough: 0.5, metal: 0.45 });
  for (const z of [-0.14, 0.0, 0.14]) add(g, G.box(1.85, 0.055, 0.115), wood, 0, 0.48, z);
  for (const x of [-0.7, 0.7]) {
    add(g, G.box(0.11, 0.48, 0.42), metal, x, 0.24, 0.0);
    add(g, G.box(0.1, 0.62, 0.09), metal, x, 0.78, -0.25, { rx: -0.13 });
    add(g, G.box(0.08, 0.06, 0.5), metal, x, 0.7, -0.02);
  }
  add(g, G.box(1.85, 0.14, 0.055), wood, 0, 0.94, -0.285, { rx: -0.13 });
  add(g, G.box(1.85, 0.12, 0.05), wood, 0, 0.77, -0.26, { rx: -0.13 });
  // a little carving on the top rail ends
  for (const s of [-1, 1]) {
    add(g, G.box(0.1, 0.1, 0.06), wood, s * 0.96, 0.96, -0.29, { rz: 0.78, rx: -0.13 });
  }
  g.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return bakeStatic(g);
}

function makeWoodpile() {
  const g = new THREE.Group();
  const logMat = stdMat('#8d6542', { rough: 0.92 });
  const logMat2 = stdMat('#765337', { rough: 0.94 });
  const frameMat = stdMat('#534031', { rough: 0.9 });
  const parts1 = [];
  const parts2 = [];
  const rng = mulberry32(991);
  const rows = 4;
  const cols = 5;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols - (r % 2); c++) {
      const z = -0.52 + c * 0.265 + (r % 2) * 0.12;
      const y = 0.15 + r * 0.2;
      const rad = range(rng, 0.092, 0.108);
      (rng() > 0.5 ? parts1 : parts2).push(
        piece(G.cyl(rad, rad, range(rng, 0.52, 0.62), 9), 0, y, z, 0, 0, Math.PI / 2),
      );
    }
  }
  g.add(mergedMesh(parts1, logMat));
  g.add(mergedMesh(parts2, logMat2));
  for (const z of [-0.62, 0.62]) {
    add(g, G.box(0.1, 0.98, 0.1), frameMat, 0.3, 0.49, z);
    add(g, G.box(0.1, 0.98, 0.1), frameMat, -0.3, 0.49, z);
  }
  // small roof board
  add(g, G.box(0.8, 0.045, 1.63), frameMat, 0, 1.05, 0, { rz: 0.08 });
  g.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return bakeStatic(g);
}

function makeGardenBed() {
  const g = new THREE.Group();
  const soil = stdMat('#51402f', { rough: 0.98 });
  const wood = stdMat('#76573a', { rough: 0.9 });
  add(g, G.box(0.78, 0.12, 2.8), soil, 0, 0.08, 0);
  for (const s of [-1, 1]) add(g, G.box(0.09, 0.22, 2.86), wood, s * 0.39, 0.14, 0);
  for (const s of [-1, 1]) add(g, G.box(0.86, 0.22, 0.09), wood, 0, 0.14, s * 1.42);
  const leaf = stdMat('#6f9a56', { rough: 0.9, flat: true });
  const leafLight = stdMat('#8db36b', { rough: 0.9, flat: true });
  for (let i = 0; i < 5; i++) {
    const cz = -1.08 + i * 0.54;
    const c = new THREE.Group();
    c.position.set(0, 0.2, cz);
    g.add(c);
    add(c, G.sphere(0.17, 10, 8), i % 2 ? leaf : leafLight, 0, 0.13, 0, { scale: [1, 0.85, 1] });
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 + i;
      add(c, G.sphere(0.12, 8, 6), leaf, Math.cos(a) * 0.16, 0.16, Math.sin(a) * 0.16, { scale: [1.2, 0.38, 0.85], ry: -a });
    }
  }
  g.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return bakeStatic(g);
}

function makeClothesline() {
  const g = new THREE.Group();
  const wood = stdMat('#77604a', { rough: 0.88 });
  const rope = stdMat('#caba97', { rough: 0.95 });
  for (const z of [0, 2.5]) {
    add(g, G.cyl(0.05, 0.065, 2.35, 8), wood, 0, 1.175, z);
    add(g, G.box(0.08, 0.08, 0.9), wood, 0, 2.2, z);
  }
  add(g, G.cyl(0.015, 0.015, 2.52, 5), rope, 0, 2.18, 1.25, { rx: Math.PI / 2 });
  add(g, G.cyl(0.015, 0.015, 2.52, 5), rope, 0.36, 2.18, 1.25, { rx: Math.PI / 2 });
  const towelCols = ['#f2ead8', '#7da4be', '#c75943', '#e7c86a'];
  const sizes = [
    [0.48, 0.52],
    [0.42, 0.42],
    [0.5, 0.62],
    [0.4, 0.4],
  ];
  sizes.forEach(([w, h], i) => {
    const z = 0.3 + i * 0.55;
    const cloth = add(
      g,
      G.plane(w, h),
      new THREE.MeshStandardMaterial({ color: towelCols[i], roughness: 0.96, side: THREE.DoubleSide }),
      0.18 + (i % 2) * 0.36,
      2.18 - h / 2 - 0.02,
      z,
      { ry: Math.PI / 2 },
    );
    for (const s of [-1, 1]) add(g, G.box(0.025, 0.06, 0.025), stdMat('#d9c9a5', { rough: 0.7 }), 0.18 + (i % 2) * 0.36, 2.2, z + (s * w) / 2 - s * 0.04);
  });
  g.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return bakeStatic(g);
}

// ---------------------------------------------------------------------------
// Зорька — the curious cow who grazes beside the football goal
// ---------------------------------------------------------------------------
export function makeCow() {
  const g = new THREE.Group();
  g.name = 'cow-zorka';
  const rig = new THREE.Group();
  g.add(rig);

  const cream = stdMat('#f1e4cc', { rough: 0.92 });
  const creamShade = stdMat('#e3d2b4', { rough: 0.94 });
  const brownPatch = stdMat('#7d4f30', { rough: 0.93 });
  const darkTuft = stdMat('#543724', { rough: 0.94 });
  const ink = stdMat('#28251f', { rough: 0.6 });
  const hoof = stdMat('#3a3129', { rough: 0.86 });
  const pink = stdMat('#dba69c', { rough: 0.84 });
  const muzzleMat = stdMat('#e4b9aa', { rough: 0.82 });
  const horn = stdMat('#e7d3a5', { rough: 0.76 });
  const eyeWhite = stdMat('#f8f2e5', { rough: 0.35 });
  const collarMat = stdMat('#b84a3c', { rough: 0.86 });
  const bellMat = stdMat('#d9ac50', { rough: 0.32, metal: 0.55 });

  // ---- static body, legs, patches, collar and bell -----------------------
  const bodyG = new THREE.Group();
  rig.add(bodyG);
  // barrel body & shoulders
  add(bodyG, RB(0.84, 0.8, 1.5, 0.34, 3), cream, 0, 1.02, 0);
  add(bodyG, RB(0.71, 0.34, 1.3, 0.22, 2), creamShade, 0, 0.84, -0.02);
  add(bodyG, RB(0.62, 0.63, 0.46, 0.22, 2), cream, 0, 1.14, 0.67);
  // brown patches (flattened, slightly proud of the coat so they read from afar)
  add(bodyG, G.sphere(1, 14, 10), brownPatch, -0.415, 1.14, 0.26, { scale: [0.045, 0.25, 0.34] });
  add(bodyG, G.sphere(1, 14, 10), brownPatch, 0.415, 1.03, -0.28, { scale: [0.045, 0.265, 0.31] });
  add(bodyG, G.sphere(1, 14, 10), brownPatch, 0.06, 1.425, -0.29, { scale: [0.22, 0.035, 0.33] });
  add(bodyG, G.sphere(1, 14, 10), brownPatch, -0.425, 0.91, -0.39, { scale: [0.04, 0.16, 0.2] });
  add(bodyG, G.sphere(1, 14, 10), brownPatch, 0.425, 1.26, 0.4, { scale: [0.04, 0.16, 0.19] });
  // four sturdy legs with dark hooves
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const lx = sx * 0.27;
      const lz = sz * 0.5;
      add(bodyG, RB(0.23, 0.56, 0.25, 0.075, 2), cream, lx, 0.35, lz);
      add(bodyG, G.box(0.22, 0.055, 0.235), creamShade, lx, 0.18, lz);
      add(bodyG, RB(0.25, 0.13, 0.28, 0.045, 2), hoof, lx, 0.065, lz + 0.02);
    }
  }
  // udder
  add(bodyG, G.sphere(0.2, 12, 9), pink, 0, 0.66, -0.34, { scale: [1.08, 0.72, 1.22] });
  for (const sx of [-1, 1]) add(bodyG, G.sphere(0.04, 8, 6), pink, sx * 0.09, 0.55, -0.4, { scale: [0.8, 1.3, 0.8] });
  // leather collar with a brass bell
  add(bodyG, new THREE.TorusGeometry(0.335, 0.045, 8, 22), collarMat, 0, 1.16, 0.58, { scale: [1.0, 0.94, 1.0] });
  add(bodyG, G.box(0.1, 0.14, 0.045), collarMat, 0, 0.93, 0.73, { rx: -0.18 });
  add(bodyG, G.sphere(0.075, 12, 9), bellMat, 0, 0.83, 0.77, { scale: [1, 1.05, 0.95] });
  add(bodyG, G.cyl(0.022, 0.032, 0.06, 8), bellMat, 0, 0.755, 0.77);
  add(bodyG, G.sphere(0.022, 8, 6), ink, 0, 0.72, 0.77);
  bakeStatic(bodyG);
  bodyG.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });

  // ---- head group (pivot near the shoulders so it can nod and graze) -----
  const head = new THREE.Group();
  head.position.set(0, 1.23, 0.84);
  rig.add(head);
  add(head, RB(0.5, 0.46, 0.56, 0.19, 3), cream, 0, 0.02, 0.25);
  add(head, G.sphere(1, 12, 8), brownPatch, 0, 0.234, 0.21, { scale: [0.205, 0.06, 0.18] });
  add(head, RB(0.37, 0.255, 0.3, 0.12, 3), muzzleMat, 0, -0.115, 0.51);
  for (const sx of [-1, 1]) {
    add(head, G.sphere(0.04, 8, 6), ink, sx * 0.1, -0.1, 0.655, { scale: [1.12, 0.72, 0.42] });
    // eyes — a little wide and curious
    add(head, G.sphere(0.062, 12, 9), eyeWhite, sx * 0.205, 0.08, 0.35, { scale: [0.82, 1.05, 0.55] });
    add(head, G.sphere(0.033, 10, 8), ink, sx * 0.218, 0.078, 0.392, { scale: [0.9, 1.05, 0.55] });
    add(head, G.sphere(0.011, 6, 5), eyeWhite, sx * 0.218 + 0.012, 0.095, 0.41);
    // ears
    add(head, G.sphere(0.14, 10, 8), cream, sx * 0.35, 0.13, 0.12, { scale: [1, 0.55, 0.7], rz: sx * 0.35, ry: sx * 0.25 });
    add(head, G.sphere(0.085, 8, 6), pink, sx * 0.35, 0.137, 0.155, { scale: [1, 0.5, 0.42], rz: sx * 0.35, ry: sx * 0.25 });
    // little horns
    add(head, G.cone(0.05, 0.22, 8), horn, sx * 0.155, 0.335, 0.075, { rz: -sx * 0.45, rx: -0.1 });
    add(head, G.sphere(0.032, 8, 6), horn, sx * 0.202, 0.432, 0.052);
  }
  add(head, G.box(0.2, 0.025, 0.028), stdMat('#855a54', { rough: 0.75 }), 0, -0.205, 0.657);
  add(head, G.box(0.105, 0.022, 0.03), ink, 0, -0.155, 0.665);
  // a tousled forelock between the horns
  add(head, G.sphere(0.115, 10, 8), cream, 0.025, 0.275, 0.14, { scale: [1.0, 0.6, 0.88], rz: 0.2 });
  add(head, G.sphere(0.08, 9, 7), cream, -0.05, 0.292, 0.115, { scale: [1.0, 0.62, 0.8], rz: -0.25 });
  bakeStatic(head);
  head.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });

  // ---- swishing tail -----------------------------------------------------
  const tail = new THREE.Group();
  tail.position.set(0, 1.31, -0.79);
  rig.add(tail);
  add(tail, G.cyl(0.035, 0.05, 0.42, 7), cream, 0, -0.2, -0.05, { rx: 0.28 });
  add(tail, G.cyl(0.028, 0.04, 0.38, 7), cream, 0, -0.52, -0.16, { rx: 0.12 });
  add(tail, G.sphere(0.075, 9, 7), darkTuft, 0, -0.73, -0.19, { scale: [0.75, 1.25, 0.8] });
  bakeStatic(tail);
  tail.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });

  // point where "surprises" leave Zorka
  const rear = new THREE.Object3D();
  rear.position.set(0, 1.02, -0.93);
  rig.add(rear);

  g.userData = { rig, body: rig, head, tail, rear };
  return g;
}

function makePavingTexture() {
  const c = TX.makeCanvas(512, 512, (ctx, w, h) => {
    const rng = mulberry32(707);
    ctx.fillStyle = '#9b978e';
    ctx.fillRect(0, 0, w, h);
    const n = 6;
    const cw = w / n;
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        ctx.fillStyle = `rgba(${rng() > 0.5 ? '255,248,230' : '40,36,30'},${range(rng, 0.02, 0.09)})`;
        ctx.fillRect(x * cw, y * cw, cw, cw);
        if (rng() > 0.64) {
          ctx.strokeStyle = 'rgba(45,42,38,0.25)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          let px = x * cw + range(rng, 6, cw - 6);
          let py = y * cw + 4;
          ctx.moveTo(px, py);
          for (let k = 0; k < 4; k++) {
            px += range(rng, -14, 14);
            py += range(rng, 8, 18);
            ctx.lineTo(px, py);
          }
          ctx.stroke();
        }
      }
    }
    ctx.strokeStyle = 'rgba(40,37,34,0.38)';
    ctx.lineWidth = 3;
    for (let i = 0; i <= n; i++) {
      ctx.beginPath();
      ctx.moveTo(i * cw, 0);
      ctx.lineTo(i * cw, h);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i * cw);
      ctx.lineTo(w, i * cw);
      ctx.stroke();
    }
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = rng() > 0.5 ? 'rgba(255,255,245,0.07)' : 'rgba(25,25,25,0.08)';
      ctx.fillRect(rng() * w, rng() * h, range(rng, 1, 3), range(rng, 1, 3));
    }
  });
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(3.2, 2.2);
  t.anisotropy = 8;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function buildStreetSign(group) {
  const g = new THREE.Group();
  g.name = 'street-sign';
  g.position.set(-7.05, 0, 74.8);
  const metal = stdMat('#626d6e', { rough: 0.42, metal: 0.55 });
  const blue = stdMat('#1c5ca8', { rough: 0.55 });
  add(g, G.cyl(0.07, 0.085, 3.75, 12), metal, 0, 1.875, 0);
  add(g, G.sphere(0.1, 10, 8), metal, 0, 3.82, 0);
  add(g, G.box(2.84, 1.08, 0.085), blue, 0, 3.18, 0.04);
  const sign = new THREE.Mesh(
    G.plane(2.7, 0.94),
    new THREE.MeshStandardMaterial({ map: TX.streetSignTexture(), roughness: 0.55 }),
  );
  sign.position.set(0, 3.18, 0.088);
  g.add(sign);
  // back side: grey metal with two braces
  add(g, G.box(2.76, 1.0, 0.03), metal, 0, 3.18, -0.02);
  // little add-on sign underneath
  const c = TX.makeCanvas(768, 150, (ctx, w, h) => {
    ctx.fillStyle = '#f0e7d3';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#27332d';
    ctx.lineWidth = 8;
    ctx.strokeRect(5, 5, w - 10, h - 10);
    ctx.fillStyle = '#27332d';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 52px "Manrope Variable", Arial, sans-serif';
    ctx.fillText('4 ДРУГА  ·  1 УЛИЦА  ·  ЦЕЛОЕ ЛЕТО', w / 2, h / 2 + 2);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const board = new THREE.Mesh(G.plane(1.88, 0.36), new THREE.MeshStandardMaterial({ map: t, roughness: 0.7 }));
  board.position.set(0, 2.33, 0.085);
  g.add(board);
  add(g, G.box(1.97, 0.43, 0.05), stdMat('#27332d', { rough: 0.7 }), 0, 2.33, 0.045);
  setShadow(g);
  bakeStatic(g);
  group.add(g);
  return g;
}

function buildPoles(group, world) {
  const poleMat = stdMat('#5e5145', { rough: 0.9 });
  const metal = stdMat('#404b4c', { rough: 0.5, metal: 0.45 });
  const insulator = stdMat('#a8c0b1', { rough: 0.35, metal: 0.1 });
  const lampMat = stdMat('#3b4645', { rough: 0.45, metal: 0.5 });
  const bulbMat = stdMat('#ffedbd', { rough: 0.3, emissive: '#f5c56c', emissiveIntensity: 0.85 });
  const zs = [82, 56, 30, 4, -22, -48, -74];
  const px = -10.22;
  const tops = [];
  for (const z of zs) {
    const pg = new THREE.Group();
    pg.position.set(px, 0, z);
    group.add(pg);
    add(pg, G.cyl(0.09, 0.14, 7.3, 8), poleMat, 0, 3.65, 0);
    add(pg, G.box(1.9, 0.13, 0.15), poleMat, 0, 6.6, 0);
    add(pg, G.box(1.25, 0.11, 0.13), poleMat, 0, 6.05, 0);
    tops.push([]);
    for (const dx of [-0.82, 0.0, 0.82]) {
      const ins = add(pg, G.cyl(0.045, 0.055, 0.16, 8), insulator, dx, 6.77, 0);
      tops[tops.length - 1].push(new THREE.Vector3(px + dx, 6.84, z));
    }
    // old street lantern arm
    add(pg, G.cyl(0.035, 0.035, 1.25, 6), metal, 0.62, 5.85, 0, { rz: -1.32 });
    add(pg, G.cyl(0.14, 0.28, 0.25, 12), lampMat, 1.27, 5.85, 0);
    add(pg, G.sphere(0.105, 10, 8), bulbMat, 1.27, 5.69, 0);
    add(pg, G.cyl(0.3, 0.12, 0.08, 12), lampMat, 1.27, 6.0, 0);
    setShadow(pg);
    bakeStatic(pg);
    world.colliders.push({ type: 'circle', x: px, z, r: 0.22 });
  }
  // sagging wires
  const wireMat = new THREE.LineBasicMaterial({ color: '#3a3733', transparent: true, opacity: 0.86 });
  for (let w = 0; w < 3; w++) {
    for (let i = 0; i < tops.length - 1; i++) {
      const a = tops[i][w];
      const b = tops[i + 1][w];
      const pts = [];
      const segs = 18;
      const sag = w === 1 ? 0.45 : 0.6;
      for (let k = 0; k <= segs; k++) {
        const t = k / segs;
        pts.push(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t - Math.sin(t * Math.PI) * sag, a.z + (b.z - a.z) * t);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      group.add(new THREE.Line(geo, wireMat));
    }
  }
  // one wire crossing the street to a service pole on the right
  const cross = new THREE.Group();
  group.add(cross);
  add(cross, G.cyl(0.075, 0.11, 6.2, 8), poleMat, 10.3, 3.1, 27.0);
  add(cross, G.box(0.12, 0.12, 1.0), poleMat, 10.3, 5.5, 27.0);
  add(cross, G.cyl(0.035, 0.035, 1.0, 6), metal, 9.4, 5.3, 27.0, { rz: -1.2 });
  add(cross, G.cyl(0.13, 0.25, 0.22, 10), lampMat, 8.9, 5.25, 27.0);
  add(cross, G.sphere(0.095, 10, 8), bulbMat, 8.9, 5.1, 27.0);
  bakeStatic(cross);
  world.colliders.push({ type: 'circle', x: 10.3, z: 27.0, r: 0.2 });
  const pa = new THREE.Vector3(px, 6.78, 30);
  const pb = new THREE.Vector3(10.3, 5.56, 27.0);
  const pts = [];
  for (let k = 0; k <= 20; k++) {
    const t = k / 20;
    pts.push(pa.x + (pb.x - pa.x) * t, pa.y + (pb.y - pa.y) * t - Math.sin(t * Math.PI) * 0.55, pa.z + (pb.z - pa.z) * t);
  }
  const ggeo = new THREE.BufferGeometry();
  ggeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  group.add(new THREE.Line(ggeo, wireMat));
}

// ---------------------------------------------------------------------------
// Street data
// ---------------------------------------------------------------------------
export const HOUSE_DEFS = [
  { side: -1, number: 1, z: 74, w: 9.5, color: '#89a5b2', roof: '#70675f', roofType: 'corrugated', trim: '#f3eddd', accent: '#3d7a8e', fence: '#4e8c6f', style: 'sun', type: 'front', seed: 11, door: '#74462f', shutters: true },
  { side: -1, number: 3, z: 51, w: 10.4, color: '#b5895c', roof: '#7d5a48', roofType: 'shingle', trim: '#f5efe0', accent: '#b85037', fence: '#3d7791', style: 'arch', type: 'parallel', seed: 22, door: '#553724', shutters: true },
  { side: -1, number: 5, z: 28, w: 9.7, color: '#5d8068', roof: '#77776b', roofType: 'corrugated', trim: '#f6f0df', accent: '#d3a23c', fence: '#3c7956', style: 'comb', type: 'front', seed: 33, door: '#593b2a' },
  { side: -1, number: 7, z: 5, w: 10.2, color: '#c6aa7d', roof: '#885c49', roofType: 'shingle', trim: '#faf3e4', accent: '#3e7b8a', fence: '#8b5b3e', style: 'sun', type: 'parallel', seed: 44, door: '#6a4630', shutters: true },
  { side: -1, number: 9, z: -18, w: 9.9, color: '#7099b1', roof: '#77685d', roofType: 'shingle', trim: '#f5efe2', accent: '#ce5a3d', fence: '#4f7f9c', style: 'arch', type: 'front', seed: 55, door: '#4b6371' },
  { side: -1, number: 11, z: -41, w: 10.4, color: '#7b8b5a', roof: '#6c6154', roofType: 'corrugated', trim: '#f3eddd', accent: '#b54b34', fence: '#506d47', style: 'comb', type: 'parallel', seed: 66, door: '#5a4630', shutters: true },
  { side: -1, number: 13, z: -64, w: 9.7, color: '#a2664e', roof: '#75665c', roofType: 'shingle', trim: '#f5eee1', accent: '#2e766e', fence: '#486e7d', style: 'sun', type: 'front', seed: 77, door: '#5d3a2c' },
  { side: 1, number: 2, z: 68, w: 10.4, color: '#ceb783', roof: '#7b5f4e', roofType: 'shingle', trim: '#f7f0e1', accent: '#3b7783', fence: '#4e8a6e', style: 'wave', type: 'parallel', seed: 81, door: '#6e4b33', shutters: true },
  { side: 1, number: 4, z: 44, w: 9.5, color: '#c8c2a6', roof: '#6c685e', roofType: 'corrugated', trim: '#f8f2e3', accent: '#b24a35', fence: '#3c7b59', style: 'sun', type: 'front', seed: 92, door: '#5d4433' },
  { side: 1, number: 6, z: 21, w: 10.2, color: '#50725b', roof: '#71675b', roofType: 'shingle', trim: '#f2ead6', accent: '#d2a13b', fence: '#335f4f', style: 'arch', type: 'parallel', seed: 103, door: '#483421', shutters: true },
  { side: 1, number: 8, z: -2, w: 9.9, color: '#7698ac', roof: '#776655', roofType: 'shingle', trim: '#f6efdf', accent: '#cb5f3d', fence: '#3d7588', style: 'comb', type: 'front', seed: 114, door: '#5d4230' },
  { side: 1, number: 10, z: -25, w: 10.2, color: '#c49a64', roof: '#795d4d', roofType: 'corrugated', trim: '#f6f0e0', accent: '#3f7a70', fence: '#8b5e3c', style: 'sun', type: 'parallel', seed: 125, door: '#67452f', shutters: true },
  { side: 1, number: 12, z: -48, w: 9.7, color: '#4d8187', roof: '#6a6157', roofType: 'shingle', trim: '#f5efdf', accent: '#dfa54a', fence: '#426955', style: 'wave', type: 'front', seed: 136, door: '#583c2b' },
  { side: 1, number: 14, z: -70, w: 10.0, color: '#a6685d', roof: '#73615a', roofType: 'shingle', trim: '#f7f0e2', accent: '#3e7c78', fence: '#51796b', style: 'arch', type: 'parallel', seed: 147, door: '#5e3d2e', shutters: true },
];

const SUN_DIR = new THREE.Vector3(-0.54, 0.68, 0.42).normalize();

// ---------------------------------------------------------------------------
// Build the whole world
// ---------------------------------------------------------------------------
export function buildWorld(scene, renderer) {
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const group = new THREE.Group();
  group.name = 'world';
  scene.add(group);

  const world = {
    group,
    colliders: [],
    interactables: [],
    pickups: [],
    nettles: [],
    speakers: [],
    clouds: [],
    bounds: { minX: -10.15, maxX: 10.15, minZ: -87.5, maxZ: 82.4 },
    time: 0,
    sunDir: SUN_DIR,
    seedParticles: null,
  };

  // Лесная тропа в самом начале деревни — вход в «Контру в лесу»
  const forestGate = buildForestGate();
  forestGate.position.set(0, 0, 86.2);
  group.add(forestGate);
  world.forestGate = forestGate;
  const forestPath = new THREE.Mesh(G.plane(3.3, 5.9), stdMat('#8a7552', { rough: 1 }));
  forestPath.rotation.x = -Math.PI / 2;
  forestPath.position.set(0, .022, 83.15);
  forestPath.receiveShadow = true;
  group.add(forestPath);
  world.interactables.push({
    id: 'contra',
    kind: 'contra',
    pos: new THREE.Vector3(0.0, 0, 81.15),
    markerPos: new THREE.Vector3(0, 3.65, 86.2),
    radius: 3.0,
    icon: '🌲',
    title: 'Лесная тропа «Контра»',
    hint: 'Грибы, пни и крапива · пробейся сквозь чащу',
  });
  world.colliders.push({ type: 'circle', x: -3.25, z: 86.2, r: 0.3 });
  world.colliders.push({ type: 'circle', x: 3.25, z: 86.2, r: 0.3 });

  // ---- sky, fog & light ------------------------------------------------
  scene.background = new THREE.Color('#a9cde5');
  const sky = new THREE.Mesh(new THREE.SphereGeometry(280, 32, 20), TX.skyDomeMaterial(SUN_DIR));
  sky.frustumCulled = false;
  sky.renderOrder = -20;
  group.add(sky);
  world.sky = sky;

  scene.fog = new THREE.Fog('#d8dccd', 62, 175);
  const sun = new THREE.DirectionalLight('#ffdcb0', 2.55);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -34;
  sun.shadow.camera.right = 34;
  sun.shadow.camera.top = 34;
  sun.shadow.camera.bottom = -34;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 125;
  sun.shadow.bias = -0.00035;
  sun.shadow.normalBias = 0.035;
  sun.target.position.set(0, 0, 78);
  sun.position.copy(sun.target.position).addScaledVector(SUN_DIR, 72);
  scene.add(sun);
  scene.add(sun.target);
  world.sun = sun;
  world.hemi = new THREE.HemisphereLight('#c1def3', '#78794d', 1.02);
  scene.add(world.hemi);
  const fill = new THREE.DirectionalLight('#9cbde2', 0.3);
  fill.position.set(28, 18, -15);
  scene.add(fill);
  world.fill = fill;

  // ---- ground, road and paving ----------------------------------------
  const groundMat = new THREE.MeshStandardMaterial({ map: TX.grassTexture(aniso), roughness: 1 });
  const ground = new THREE.Mesh(G.plane(160, 280), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, -0.025, -10);
  ground.receiveShadow = true;
  group.add(ground);

  const roadMat = new THREE.MeshStandardMaterial({ map: TX.roadTexture(aniso), roughness: 0.96 });
  const road = new THREE.Mesh(G.plane(8.8, 198), roadMat);
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, 0.008, -4);
  road.receiveShadow = true;
  group.add(road);
  // soft darker edges of the road
  for (const s of [-1, 1]) {
    const edge = new THREE.Mesh(
      G.plane(0.28, 198),
      new THREE.MeshStandardMaterial({ color: '#8f806c', roughness: 1, transparent: true, opacity: 0.55, depthWrite: false }),
    );
    edge.rotation.x = -Math.PI / 2;
    edge.position.set(s * 4.34, 0.016, -4);
    group.add(edge);
  }
  const pavingMat = new THREE.MeshStandardMaterial({ map: makePavingTexture(), roughness: 0.96 });
  const forecourt = new THREE.Mesh(G.plane(16.5, 11.8), pavingMat);
  forecourt.rotation.x = -Math.PI / 2;
  forecourt.position.set(0, 0.018, -85.6);
  forecourt.receiveShadow = true;
  group.add(forecourt);

  // ---- houses ----------------------------------------------------------
  for (const def of HOUSE_DEFS) group.add(makeHouse(def, aniso));
  buildFences(group, HOUSE_DEFS, mulberry32(4451));

  // ---- club at the end of Lugovaya ------------------------------------
  const clubWood = new THREE.MeshStandardMaterial({
    map: TX.woodTexture('#c7a371', { seed: 301, rows: 8, repeatX: 4.5, repeatY: 1.2, anisotropy: aniso }),
    roughness: 0.92,
  });
  const clubRoof = new THREE.MeshStandardMaterial({
    map: TX.roofTexture('#6b6157', { seed: 302, type: 'corrugated', repeatX: 5, repeatY: 2.5, anisotropy: aniso }),
    roughness: 0.93,
  });
  const clubTrim = stdMat('#eee6d4', { rough: 0.84 });
  const clubAccent = stdMat('#b54a35', { rough: 0.82 });
  const clubGlass = new THREE.MeshStandardMaterial({ map: TX.windowTexture(9), roughness: 0.25, metalness: 0.08 });
  const club = buildClubHouse({
    woodMat: clubWood,
    roofMat: clubRoof,
    trimMat: clubTrim,
    accentMat: clubAccent,
    glassMat: clubGlass,
    signTexture: TX.clubSignTexture(),
  });
  club.position.set(0, 0, -96);
  bakeStatic(club);
  group.add(club);
  world.club = club;
  // little flower beds in front of the club
  for (const s of [-1, 1]) {
    add(group, G.box(1.9, 0.3, 0.65), stdMat('#77736a', { rough: 0.95 }), s * 6.8, 0.15, -88.7);
    for (let i = 0; i < 6; i++) {
      add(group, G.sphere(0.24, 8, 6), stdMat(i % 2 ? '#4e7d45' : '#5d8e4f', { rough: 0.95, flat: true }), s * 6.8 + (i - 2.5) * 0.29, 0.35, -88.7 + (i % 2) * 0.1, { scale: [1, 0.8, 1] });
      add(group, G.sphere(0.085, 7, 5), stdMat(i % 3 === 0 ? '#e7c057' : i % 3 === 1 ? '#d95243' : '#f1e5d1', { rough: 0.8, flat: true }), s * 6.8 + (i - 2.5) * 0.29, 0.58, -88.68);
    }
  }

  // ---- street sign, poles, wires --------------------------------------
  buildStreetSign(group);
  buildPoles(group, world);
  world.colliders.push({ type: 'circle', x: -7.05, z: 74.8, r: 0.22 });

  // ---- trees -----------------------------------------------------------
  const mats = {
    leaves: ['#6d9347', '#81a34f', '#5d8341', '#8da957'].map((c) => stdMat(c, { rough: 0.96, flat: true })),
    spruce: [stdMat('#315b44', { rough: 0.96, flat: true }), stdMat('#3c6b50', { rough: 0.96, flat: true })],
    bgLeaves: ['#55734e', '#657f54', '#4b6848', '#5d7957'].map((c) => stdMat(c, { rough: 0.97, flat: true })),
    trunk: stdMat('#69523f', { rough: 0.95 }),
    branch: stdMat('#cfc8b9', { rough: 0.92 }),
    birch: new THREE.MeshStandardMaterial({ map: TX.birchTexture(aniso), roughness: 0.9 }),
  };
  world.treeMats = mats;
  const treeRng = mulberry32(7755);
  const addTree = (maker, x, z, s, rot = null) => {
    const t = maker(treeRng, s, mats);
    t.position.set(x, 0, z);
    t.rotation.y = rot ?? treeRng() * Math.PI * 2;
    group.add(t);
    return t;
  };
  addTree(makePoplar, 12.95, 77.8, 1.08);
  addTree(makeSpruce, 12.35, 58.2, 1.02);
  addTree(makeSpruce, -12.12, 44.1, 1.04);
  addTree(makeBirch, -12.65, 64.2, 1.02);
  addTree(makeBirch, 12.7, 35.5, 1.0);
  addTree(makeBirch, -12.55, 12.5, 0.96);
  addTree(makeBirch, 12.55, -14.2, 0.98);
  addTree(makeBirch, -12.65, -28.8, 1.0);
  addTree(makePoplar, 12.8, -57.2, 0.98);
  addTree(makeSpruce, -12.15, -51.7, 0.88);
  addTree(makeBirch, -12.45, -75.0, 1.04);
addTree(makePoplar, -38.4, -84.8, 0.94);
  addTree(makeSpruce, 13.25, -84.3, 0.92);

  // bushes along the front yards (never right on a gate)
  const bushFlowers = ['#cda2c9', '#f2e5cb', '#d8a1b8', null, null, '#efd38b'];
  for (const side of [-1, 1]) {
    for (let i = 0; i < 11; i++) {
      let z = range(treeRng, -79, 79);
      for (let tries = 0; tries < 8; tries++) {
        const nearGate = HOUSE_DEFS.some((h) => h.side === side && Math.abs(h.z - z) < 1.95);
        if (!nearGate) break;
        z = range(treeRng, -79, 79);
      }
      const b = makeBush(treeRng, range(treeRng, 0.85, 1.25), mats, pick(treeRng, bushFlowers));
      b.position.set(side * range(treeRng, 11.65, 12.45), 0, z);
      group.add(b);
    }
  }
  // trees behind the houses + distant forest silhouettes
  for (const side of [-1, 1]) {
    for (let i = 0; i < 15; i++) {
      const t = makeBackgroundTree(treeRng, range(treeRng, 1.05, 1.5), mats);
      let tx = side * range(treeRng, 23, 36);
      let tz = -86 + i * 12 + range(treeRng, -3, 3);
      // keep the clearing for the derby pitch left of the House of Culture
      if (side === -1 && tz > -108 && tz < -70) tx = -range(treeRng, 42, 50);
      t.position.set(tx, 0, tz);
      group.add(t);
    }
  }
  const farLeaf = stdMat('#506a4d', { rough: 0.98, flat: true });
  for (const z of [-125, 126]) {
    for (let i = -4; i <= 4; i++) {
      const b = new THREE.Mesh(G.ico(1, 1), farLeaf);
      b.position.set(i * 17 + range(treeRng, -3, 3), range(treeRng, 3.5, 6), z + range(treeRng, -4, 4));
      const r = range(treeRng, 10, 15);
      b.scale.set(r, r * 0.65, r * 0.8);
      b.rotation.set(0, treeRng() * 3, 0);
      group.add(b);
    }
  }

  // ---- grass tufts and wildflowers (instanced, very cheap) -------------
  const greenRng = mulberry32(24680);
  const tuftGeo = mergeParts([
    piece(G.cone(0.035, 0.34, 3), 0, 0.17, 0, 0.1, 0, -0.18),
    piece(G.cone(0.03, 0.28, 3), 0.055, 0.14, 0.03, -0.12, 1.1, 0.25),
    piece(G.cone(0.028, 0.25, 3), -0.055, 0.125, -0.03, 0.16, 2.0, -0.3),
    piece(G.cone(0.026, 0.22, 3), 0.01, 0.11, -0.06, 0.28, 2.6, 0.05),
  ]);
  const tuftMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.96, flatShading: true });
  const tuftCount = 1500;
  const tufts = new THREE.InstancedMesh(tuftGeo, tuftMat, tuftCount);
  const tm = new THREE.Matrix4();
  const tq = new THREE.Quaternion();
  const tp = new THREE.Vector3();
  const ts = new THREE.Vector3();
  const tcol = new THREE.Color();
  let ti = 0;
  while (ti < tuftCount) {
    const side = greenRng() > 0.5 ? 1 : -1;
    const x = side * range(greenRng, 5.0, 10.25);
    const z = range(greenRng, -85, 83);
    if (z < -79.4 && Math.abs(x) < 8.4) continue;
    tp.set(x, 0, z);
    tq.setFromEuler(new THREE.Euler(0, greenRng() * Math.PI * 2, 0));
    const sc = range(greenRng, 0.7, 1.45);
    ts.set(sc, sc * range(greenRng, 0.8, 1.35), sc);
    tm.compose(tp, tq, ts);
    tufts.setMatrixAt(ti, tm);
    tcol.set(pick(greenRng, ['#5d8842', '#6f9a4d', '#7fa655', '#557c3e', '#8aa957']));
    tufts.setColorAt(ti, tcol);
    ti++;
  }
  tufts.castShadow = false;
  tufts.receiveShadow = false;
  tufts.frustumCulled = false;
  tufts.instanceMatrix.needsUpdate = true;
  if (tufts.instanceColor) tufts.instanceColor.needsUpdate = true;
  group.add(tufts);

  const flowerGeo = mergeParts([
    piece(G.cyl(0.011, 0.014, 0.27, 5), 0, 0.135, 0),
    piece(G.sphere(0.055, 7, 5), 0, 0.285, 0, 0, 0, 0, 1, 0.45, 1),
    piece(G.sphere(0.022, 6, 4), 0, 0.3, 0.02, 0, 0, 0, 1, 0.5, 1),
  ]);
  const flowerMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.88, flatShading: true });
  const flowerCount = 190;
  const flowers = new THREE.InstancedMesh(flowerGeo, flowerMat, flowerCount);
  let fi = 0;
  let guard = 0;
  while (fi < flowerCount && guard < 4000) {
    guard++;
    const side = greenRng() > 0.5 ? 1 : -1;
    const x = side * range(greenRng, 5.4, 10.15);
    const z = range(greenRng, -84, 82);
    if (z < -79.4 && Math.abs(x) < 8.4) continue;
    tp.set(x, 0, z);
    tq.setFromEuler(new THREE.Euler(0, greenRng() * Math.PI * 2, 0));
    const sc = range(greenRng, 0.8, 1.35);
    ts.set(sc, sc, sc);
    tm.compose(tp, tq, ts);
    flowers.setMatrixAt(fi, tm);
    tcol.set(pick(greenRng, ['#f6efd9', '#f6efd9', '#f2cb57', '#e9c5d7', '#f4f1e7']));
    flowers.setColorAt(fi, tcol);
    fi++;
  }
  flowers.castShadow = false;
  flowers.receiveShadow = false;
  flowers.frustumCulled = false;
  flowers.instanceMatrix.needsUpdate = true;
  if (flowers.instanceColor) flowers.instanceColor.needsUpdate = true;
  group.add(flowers);

  // ---- worn dirt patches and puddles ----------------------------------
  const dirtMap = TX.dirtPatchTexture();
  const makeDirt = (x, z, sx, sz, rot = 0) => {
    const mat = new THREE.MeshStandardMaterial({
      map: dirtMap,
      transparent: true,
      roughness: 1,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(sx, sz), mat);
    m.rotation.set(-Math.PI / 2, 0, rot);
    m.position.set(x, 0.017, z);
    m.receiveShadow = true;
    group.add(m);
  };
  makeDirt(7.15, 50.3, 8.2, 16.0, 0.02);
  makeDirt(-8.0, 35.3, 6.6, 10.5, -0.03);
  makeDirt(8.25, -2.5, 6.0, 8.4, 0.04);
  makeDirt(-8.15, -36.5, 7.0, 10.5, 0.03);
  makeDirt(8.35, 26.5, 5.8, 8.6, 0.02);
  makeDirt(-8.05, 61.8, 6.4, 10.6, 0.0);
  makeDirt(-7.9, -62.5, 5.4, 9.0, 0.0);
  makeDirt(7.9, -44.0, 5.2, 8.5, 0.0);
  makeDirt(-8.3, -12.8, 4.4, 5.6, 0.0);
  const puddleMat = new THREE.MeshStandardMaterial({
    color: '#7b98a4',
    roughness: 0.1,
    metalness: 0.45,
    transparent: true,
    opacity: 0.74,
    depthWrite: false,
  });
  for (const [x, z, sx, sz] of [
    [1.55, 57.5, 0.95, 0.42],
    [-1.8, 12.6, 0.8, 0.34],
    [1.3, -57.0, 0.9, 0.38],
    [-2.1, -32.0, 0.66, 0.3],
  ]) {
    const p = new THREE.Mesh(G.circle(1, 24), puddleMat);
    p.rotation.x = -Math.PI / 2;
    p.scale.set(sx, sz, 1);
    p.position.set(x, 0.021, z);
    group.add(p);
  }

  // ---- car, benches, well, woodpiles, gardens, clothesline -------------
  const car = makeCar();
  car.position.set(-8.05, 0, 61.8);
  car.rotation.y = 0.035;
  group.add(car);
  world.car = car;
  world.colliders.push({ type: 'box', minX: -9.2, maxX: -6.9, minZ: 59.5, maxZ: 64.1 });

  const benchDefs = [
    { x: 8.85, z: 70.3, ry: -Math.PI / 2 },
    { x: -8.85, z: 20.2, ry: Math.PI / 2 },
    { x: 8.85, z: -61.5, ry: -Math.PI / 2 },
    { x: 5.2, z: -86.5, ry: 0 },
    { x: -5.2, z: -86.5, ry: 0 },
  ];
for (const b of benchDefs) {
  const bench = makeBench();
  bench.position.set(b.x, 0, b.z);
  bench.rotation.y = b.ry;
  group.add(bench);
  world.colliders.push({ type: 'circle', x: b.x, z: b.z, r: 0.58 });
}
// The bench near the start of Lugovaya doubles as the toy-dinosaur arena once the
// whole dino collection has been gathered (see DinoBattlesMini).
world.interactables.push({
  id: 'dino-bench',
  kind: 'dino-bench',
  pos: new THREE.Vector3(7.25, 0, 70.3),
  markerPos: new THREE.Vector3(8.85, 1.95, 70.3),
  radius: 2.4,
  icon: '🦖',
  title: 'Скамейка динозавровых боёв',
  hint: 'Скамейка для динозавровых боёв',
});
const well = makeWell();
  well.position.set(-8.55, 0, -12.8);
  well.rotation.y = 0.2;
  group.add(well);
  world.colliders.push({ type: 'circle', x: -8.55, z: -12.8, r: 1.08 });

  // Zorka the cow lives beside the football goal, right of the right post
  const cowGroup = makeCow();
  cowGroup.position.set(10.02, 0, 47.4);
  cowGroup.rotation.y = Math.PI + 0.22;
  group.add(cowGroup);
  world.cow = {
    group: cowGroup,
    body: cowGroup.userData.body,
    head: cowGroup.userData.head,
    tail: cowGroup.userData.tail,
    rear: cowGroup.userData.rear,
    mode: 'idle',
    happy: 0,
  };
  world.colliders.push({ type: 'circle', x: 9.96, z: 47.4, r: 0.84 });
  world.interactables.push({
    id: 'cow',
    kind: 'cow',
    pos: new THREE.Vector3(9.4, 0, 47.4),
    markerPos: new THREE.Vector3(9.75, 2.15, 47.4),
    radius: 2.9,
    icon: '🐄',
    title: 'Корова Зорька',
    hint: 'Погладить корову',
  });

  for (const [x, z] of [
    [-12.75, 8.3],
    [12.82, 1.8],
    [-12.76, -60.2],
  ]) {
    const wp = makeWoodpile();
    wp.position.set(x, 0, z);
    group.add(wp);
  }
  for (const [x, z, ry] of [
    [-12.15, -22.0, 0],
    [12.15, -77.4, 0],
  ]) {
    const bed = makeGardenBed();
    bed.position.set(x, 0, z);
    bed.rotation.y = ry;
    group.add(bed);
  }
  const clothes = makeClothesline();
  clothes.position.set(12.05, 0, -29.95);
  group.add(clothes);

  // ---- stations --------------------------------------------------------
  // Speakers that heal
  const speakerSpecs = [
    { x: -8.35, z: 45.0, side: -1, track: 0, accent: '#e07a43', accentDark: '#9e4b29', title: 'Колонка у дома №3' },
    { x: 8.3, z: -43.5, side: 1, track: 1, accent: '#3e9c92', accentDark: '#25655f', title: 'Колонка у дома №12' },
    { x: -8.35, z: -58.5, side: -1, track: 0, accent: '#d5a23c', accentDark: '#8b6520', title: 'Колонка у дома №13' },
  ];
  speakerSpecs.forEach((spec, i) => {
    const built = buildSpeakerStation({ accent: spec.accent, accentDark: spec.accentDark, index: i });
    built.group.position.set(spec.x, 0, spec.z);
    built.group.rotation.y = spec.side < 0 ? Math.PI / 2 : -Math.PI / 2;
    bakeStatic(built.group);
    group.add(built.group);
    const sp = Object.assign(built, {
      index: i,
      x: spec.x,
      z: spec.z,
      side: spec.side,
      trackIndex: spec.track,
      activated: false,
      playing: false,
      healReadyAt: 0,
      healAvailable: true,
      title: spec.title,
    });
    world.speakers.push(sp);
    world.colliders.push({ type: 'circle', x: spec.x, z: spec.z, r: 1.25 });
    world.interactables.push({
      id: `speaker-${i}`,
      kind: 'speaker',
      index: i,
      pos: new THREE.Vector3(spec.x, 0, spec.z),
      markerPos: new THREE.Vector3(spec.x, 3.25, spec.z),
      radius: 3.1,
      icon: '📻',
      title: spec.title,
      hint: 'Включить кассету и подлечиться',
      trackIndex: spec.track,
    });
  });

  // Football
  const goalX = 7.15;
  const goalZ = 45.6;
  const goal = buildFootballGoal();
  goal.position.set(goalX, 0, goalZ);
  bakeStatic(goal);
  group.add(goal);
  const ball = buildFootballBall();
  const ballHome = new THREE.Vector3(goalX, 0.175, 54.85);
  ball.position.copy(ballHome);
  group.add(ball);
  const keeper = buildKeeper();
  const keeperBaseZ = goalZ + 0.34;
  keeper.position.set(goalX, 0, keeperBaseZ);
  keeper.userData.baseX = goalX;
  keeper.userData.baseZ = keeperBaseZ;
  group.add(keeper);
  world.keeper = keeper;
  const bannerMat = new THREE.MeshStandardMaterial({ map: TX.bannerTexture(), roughness: 0.86, side: THREE.DoubleSide });
  const banner = new THREE.Mesh(G.plane(3.8, 0.95), bannerMat);
  banner.position.set(10.76, 1.86, 45.25);
  banner.rotation.y = -Math.PI / 2;
  banner.castShadow = false;
  group.add(banner);
  for (const yy of [1.3, 2.38]) {
    add(group, G.cyl(0.028, 0.028, 4.0, 6), stdMat('#5d4a37', { rough: 0.82 }), 10.75, yy, 45.25, { rx: Math.PI / 2 });
  }
  const footballInteract = {
    id: 'football',
    kind: 'football',
    pos: new THREE.Vector3(goalX, 0, 54.85),
    markerPos: new THREE.Vector3(goalX, 1.9, 54.85),
    radius: 2.8,
    icon: '⚽',
    title: 'Футбол у дома №4',
    hint: 'Три удара — забей хотя бы два гола',
  };
  world.interactables.push(footballInteract);
  world.football = { interactable: footballInteract, ball, ballHome, goal, keeper, goalX, goalZ, goalWidth: 4.5, goalHeight: 2.32 };

  // Bikes
  const bikeRoot = new THREE.Group();
  bikeRoot.name = 'bike-station';
  const rack = buildBikeRack();
  bakeStatic(rack);
  bikeRoot.add(rack);
  bikeRoot.position.set(-8.55, 0, 35.2);
  bikeRoot.rotation.y = Math.PI / 2;
  group.add(bikeRoot);
  world.colliders.push({ type: 'circle', x: -8.55, z: 35.2, r: 1.5 });
  const bikeInteract = {
    id: 'bike',
    kind: 'bike',
    pos: new THREE.Vector3(-8.55, 0, 35.2),
    markerPos: new THREE.Vector3(-8.55, 2.95, 35.2),
    radius: 3.25,
    icon: '🚲',
    title: 'Велики у дома №5',
    hint: 'Велозаезд: 6 ворот за 45 секунд',
  };
  world.interactables.push(bikeInteract);
  world.bikeStation = { interactable: bikeInteract, pos: new THREE.Vector3(-8.55, 0, 35.2) };

  // Board game table + chalkboard on the fence
  const boardRoot = new THREE.Group();
  boardRoot.name = 'board-station';
  const boardTable = buildBoardTable();
  bakeStatic(boardTable);
  boardRoot.add(boardTable);
  boardRoot.position.set(-8.25, 0, -36.5);
  boardRoot.rotation.y = Math.PI / 2;
  group.add(boardRoot);
  world.colliders.push({ type: 'circle', x: -8.25, z: -36.5, r: 1.5 });
  const boardBack = add(group, G.box(0.08, 1.45, 2.1), stdMat('#6f4d33', { rough: 0.86 }), -10.77, 1.43, -38.9);
  const chalk = new THREE.Mesh(
    G.plane(1.95, 1.3),
    new THREE.MeshStandardMaterial({ map: TX.chalkboardTexture(), roughness: 0.9 }),
  );
  chalk.position.set(-10.72, 1.43, -38.9);
  chalk.rotation.y = Math.PI / 2;
  group.add(chalk);
  const boardInteract = {
    id: 'board',
    kind: 'board',
    pos: new THREE.Vector3(-8.25, 0, -36.5),
    markerPos: new THREE.Vector3(-8.25, 3.52, -36.5),
    radius: 3.35,
    icon: '♟️',
    title: 'Стол у дома №11',
    hint: 'Шахматы и домино — партия ждёт',
  };
  world.interactables.push(boardInteract);
  world.boardTable = { interactable: boardInteract };

  // Window target at the fence of house #7 — the stone-and-racket mini-game
  const windowTargetRoot = buildWindowTarget();
  windowTargetRoot.position.set(-10.64, 0, 9.0);
  windowTargetRoot.rotation.y = Math.PI / 2;
  bakeStatic(windowTargetRoot.userData.frame);
  group.add(windowTargetRoot);
  world.colliders.push({ type: 'circle', x: -10.45, z: 9.0, r: 1.05 });
  const windowPanes = windowTargetRoot.userData.panes;
  world.windowTarget = {
    root: windowTargetRoot,
    panes: windowPanes,
    reset() {
      for (const pane of windowPanes) {
        pane.intact = true;
        pane.mesh.visible = true;
      }
    },
    setDone(done) {
      for (const pane of windowPanes) {
        pane.intact = !done;
        pane.mesh.visible = !done;
      }
    },
    paneAt(lx, ly) {
      for (const pane of windowPanes) {
        if (pane.intact && Math.abs(lx - pane.x) <= pane.w / 2 && Math.abs(ly - pane.y) <= pane.h / 2) return pane;
      }
      return null;
    },
    anyPaneAt(lx, ly) {
      for (const pane of windowPanes) {
        if (Math.abs(lx - pane.x) <= pane.w / 2 && Math.abs(ly - pane.y) <= pane.h / 2) return pane;
      }
      return null;
    },
  };
  const windowInteract = {
    id: 'window',
    kind: 'window',
    pos: new THREE.Vector3(-7.25, 0, 9.0),
    markerPos: new THREE.Vector3(-9.35, 3.55, 9.0),
    radius: 3.1,
    icon: '🪟',
    title: 'Окно у дома №7',
    hint: 'Камни, теннисная ракетка и шесть стёкол',
  };
  world.interactables.push(windowInteract);
  world.windowStation = { interactable: windowInteract };

  // Sasha sunbathing in the garden of house #10 — a little hidden easter egg
  const sashaRoot = buildSashaScene();
  sashaRoot.position.set(11.85, 0, -20.95);
  group.add(sashaRoot);
  world.sasha = {
    root: sashaRoot,
    sasha: sashaRoot.userData.sasha,
    legs: sashaRoot.userData.legs,
    mag: sashaRoot.userData.mag,
    parasol: sashaRoot.userData.parasol,
    mode: 'idle',
    react: 0,
  };
  // garden hose post on the shoulder of the road (no marker: it is a secret)
  const hosePost = new THREE.Group();
  hosePost.position.set(9.92, 0, -19.1);
  add(hosePost, RB(.15, 1.12, .15, .04, 2), stdMat('#6e4b30', { rough: 0.88 }), 0, 0.56, 0);
  add(hosePost, RB(.21, .08, .21, .03, 2), stdMat('#5a3d28', { rough: 0.9 }), 0, 1.14, 0);
  const hoseGreen = stdMat('#3f8b55', { rough: 0.64 });
  const hoseTorusGeo = new THREE.TorusGeometry(0.24, 0.035, 8, 22);
  for (let i = 0; i < 3; i++) {
    const coil = mesh(hoseTorusGeo, hoseGreen, -0.11, 0.63 + i * 0.085, -0.02 - i * 0.012);
    coil.rotation.y = Math.PI / 2;
    coil.scale.set(1 - i * 0.07, 1 - i * 0.07, 1);
    hosePost.add(coil);
  }
  add(hosePost, G.cyl(.035, .035, .32, 8), stdMat('#d4b157', { rough: 0.35, metal: 0.5 }), -0.18, 0.98, 0.02, { rz: Math.PI / 2 });
  add(hosePost, G.cyl(.055, .055, .09, 10), stdMat('#b54a38', { rough: 0.55 }), -0.31, 1.11, 0.02);
  add(hosePost, G.box(.12, .035, .035), stdMat('#b54a38', { rough: 0.55 }), -0.32, 1.17, 0.02, { rz: 0.5 });
  add(hosePost, G.cyl(.035, .035, .42, 8), hoseGreen, 0.12, 0.35, -0.12, { rz: -0.65, rx: 0.25 });
  bakeStatic(hosePost);
  group.add(hosePost);
  world.colliders.push({ type: 'circle', x: 9.92, z: -19.1, r: 0.36 });
  world.interactables.push({
    id: 'sasha-peek',
    kind: 'peek',
    secret: true,
    pos: new THREE.Vector3(9.52, 0, -21.45),
    radius: 2.2,
    icon: '👀',
    title: 'Щёлочка в заборе',
    hint: 'Тихонько подсмотреть, чем занята Саша',
  });
  world.interactables.push({
    id: 'sasha-hose',
    kind: 'hose',
    secret: true,
    pos: new THREE.Vector3(9.4, 0, -19.25),
    radius: 2.15,
    icon: '💦',
    title: 'Шланг у забора',
    hint: 'Устроить Саше освежающий душ',
  });

  // Gopnik company near the House of Culture
  const gopnikRoot = buildGopnikCrew();
  gopnikRoot.position.set(0, 0, -84.2);
  group.add(gopnikRoot);
  const gopnik = {
    root: gopnikRoot,
    members: gopnikRoot.userData.members,
    mode: 'idle',
    stage: new THREE.Vector3(0, 0, .58),
    resetCrew() {
      for (const m of this.members) {
        m.defeated = false;
        m.root.position.set(m.home.x, 0, m.home.z);
        m.root.rotation.set(0, m.homeRotY, 0);
        m.rig.rotation.set(0, 0, 0);
        m.rig.position.y = 0;
        m.rig.scale.set(1, 1, 1);
        m.armL.rotation.set(0, 0, -.1);
        m.armR.rotation.set(0, 0, .1);
        m.head.rotation.set(0, 0, 0);
        m.slipperL.visible = true;
        m.slipperR.visible = true;
        for (const l of m.loose) {
          l.visible = false;
          l.position.copy(l.userData.homePosition);
          l.rotation.set(0, l.userData.homeRotY, 0);
        }
      }
      this.mode = 'idle';
    },
    setDefeated(done) {
      if (!done) {
        this.resetCrew();
        return;
      }
      this.members.forEach((m, i) => {
        m.defeated = true;
        m.root.position.set(m.defeatedPos.x, 0, m.defeatedPos.z);
        m.root.rotation.set(0, m.defeatedRotY, 0);
        m.rig.rotation.set(.14, 0, i === 0 ? -.07 : i === 1 ? .07 : -.03);
        m.rig.position.y = 0;
        m.rig.scale.set(1, 1, 1);
        m.armL.rotation.set(-2.0, 0, -.38);
        m.armR.rotation.set(-1.82, 0, .42);
        m.head.rotation.set(.08, 0, 0);
        m.slipperL.visible = false;
        m.slipperR.visible = false;
        for (const l of m.loose) {
          l.visible = true;
          l.position.copy(l.userData.homePosition);
          l.rotation.set(0, l.userData.homeRotY, 0);
        }
      });
      this.mode = 'defeated';
    },
  };
  world.gopnik = gopnik;
  world.colliders.push({ type: 'circle', x: 0, z: -84.2, r: 1.6 });
world.interactables.push({
  id: 'gopnik',
  kind: 'gopnik',
    pos: new THREE.Vector3(0, 0, -82.15),
    markerPos: new THREE.Vector3(0, 2.65, -84.0),
    radius: 2.8,
    icon: '🥊',
    title: 'Гопники у ДК',
  hint: 'Навалять компании так, чтобы слетели тапки',
});

// ---- Club dancer: a neon 90s homage right outside the House of Culture -----
const dancerRoot = buildClubDancer();
dancerRoot.position.set(8.9, 0, -86.0);
group.add(dancerRoot);
world.dancer = {
  root: dancerRoot,
  ...dancerRoot.userData,
};
world.colliders.push({ type: 'circle', x: 8.9, z: -86.0, r: 1.18 });
world.interactables.push({
  id: 'club-dancer',
  kind: 'dancer',
  pos: new THREE.Vector3(8.9, 0, -84.35),
  markerPos: new THREE.Vector3(8.9, 4.3, -86.0),
  radius: 2.55,
  icon: '💃',
  title: 'Танцовщица из ДК',
  hint: 'Shake it, baby! Отдать жвачку Dunkin за танец',
});

// ---- Uncle Vasya's bottle-recycling point at house #14 ---------------------
  const vasya = buildUncleVasya();
  vasya.position.set(8.55, 0, -68.35);
  vasya.rotation.y = -Math.PI / 2;
  group.add(vasya);
  const vasyaCart = buildBottleCart();
  vasyaCart.position.set(9.45, 0, -69.55);
  vasyaCart.rotation.y = -Math.PI / 2 + 0.04;
  group.add(vasyaCart);
  world.vasya = {
    root: vasya,
    cart: vasyaCart,
    rig: vasya.userData.rig,
    head: vasya.userData.head,
    armL: vasya.userData.armL,
    armR: vasya.userData.armR,
    mode: 'idle',
    handT: 0,
  };
  world.colliders.push({ type: 'circle', x: 8.55, z: -68.35, r: 0.62 });
  world.colliders.push({ type: 'circle', x: 9.08, z: -69.55, r: 0.86 });
  world.interactables.push({
    id: 'vasya',
    kind: 'vasya',
    pos: new THREE.Vector3(7.65, 0, -68.3),
    markerPos: new THREE.Vector3(8.55, 2.68, -68.45),
    radius: 2.75,
    icon: '♻️',
    title: 'Дядя Вася',
    hint: 'Сдать пустые бутылки и получить жвачки Dunkin',
  });

  // ---- empty bottles hidden around the street -------------------------------
  world.bottles = [];
  const bottleSpecs = [
    [7.7, 69.0, '#4f8b55', '#f1d79a', '#b94b39'],
    [-7.6, 30.0, '#8b5a2d', '#e9d5a4', '#3f6b5a'],
    [6.9, 11.8, '#6c9ca0', '#f2e6c8', '#c05c48'],
    [-8.4, -5.0, '#4f8b55', '#f1d79a', '#b94b39'],
    [8.3, -36.2, '#8b5a2d', '#e9d5a4', '#3f6b5a'],
    [-7.9, -77.2, '#6c9ca0', '#f2e6c8', '#c05c48'],
  ];
  bottleSpecs.forEach(([x, z, color, label, stripe], index) => {
    const root = new THREE.Group();
    const baseY = 0.035;
    root.position.set(x, baseY, z);
    group.add(root);
    const model = makeEmptyBottle(color, label, stripe);
    model.scale.setScalar(0.95);
    root.add(model);
    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: TX.softDotTexture(), color: '#ffe6a1', transparent: true, opacity: 0.5, depthWrite: false }),
    );
    glow.scale.set(1.3, 1.3, 1);
    glow.position.set(0, 0.34, 0);
    root.add(glow);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.25, 0.31, 26),
      new THREE.MeshBasicMaterial({ color: '#ffe3a0', transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, 0.03, z);
    group.add(ring);
    const bottle = {
      id: `bottle-${index}`,
      index,
      kind: 'bottle',
      isPickup: true,
      isBottle: true,
      def: { name: 'Пустая бутылка', accent: '#ffe6a1' },
      x,
      z,
      root,
      ring,
      glow,
      baseY,
      phase: index * 1.3,
      collected: false,
      pos: new THREE.Vector3(x, 0, z),
      markerPos: new THREE.Vector3(x, 0.78, z),
      radius: 1.85,
      icon: '🍾',
      title: 'Пустая бутылка',
      hint: 'Сдать дяде Васе',
    };
    world.bottles.push(bottle);
    world.interactables.push(bottle);
  });
  world.setBottleCollected = (id, value = true) => {
    const b = world.bottles.find((q) => q.id === id);
    if (!b) return;
    b.collected = value;
    b.root.visible = !value;
    b.ring.visible = !value;
  };

  // ---- old stump with a magnifying-glass bug hunt ---------------------------
  const bugStump = buildBugStump();
  bugStump.position.set(-8.65, 0, -41.6);
  group.add(bugStump);
  world.bugStump = { root: bugStump, topY: 0.878, radius: 0.84, centerX: -8.65, centerZ: -41.6 };
  world.colliders.push({ type: 'circle', x: -8.65, z: -41.6, r: 1.05 });
  world.interactables.push({
    id: 'bugs',
    kind: 'bugs',
    pos: new THREE.Vector3(-7.3, 0, -41.6),
    markerPos: new THREE.Vector3(-8.65, 1.85, -41.6),
    radius: 2.75,
    icon: '🔍',
    title: 'Старый пень',
    hint: 'Солнечная охота: выжечь лупой 10 жуков',
  });

  // ---- Дядя Сережа, его сейф и детали самогонного аппарата ----------------
  const seryozha = buildSeryozha();
  seryozha.position.set(-8.15, 0, 20.15);
  seryozha.rotation.y = Math.PI / 2;
  group.add(seryozha);
  world.seryozha = {
    root: seryozha,
    rig: seryozha.userData.rig,
    torso: seryozha.userData.torso,
    head: seryozha.userData.head,
    armL: seryozha.userData.armL,
    armR: seryozha.userData.armR,
    mode: 'idle',
  };
  world.colliders.push({ type: 'circle', x: -8.15, z: 20.15, r: 0.52 });
  world.interactables.push({
    id: 'seryozha',
    kind: 'seryozha',
    pos: new THREE.Vector3(-6.75, 0, 20.2),
    markerPos: new THREE.Vector3(-8.1, 2.5, 20.15),
    radius: 2.85,
    icon: '🍶',
    title: 'Дядя Сережа',
    hint: 'Поговорить с дядей Сережей',
  });

  const safe = buildSafe();
  safe.position.set(8.9, 0, 58.6);
  safe.rotation.y = -Math.PI / 2;
  group.add(safe);
  world.safe = {
    root: safe,
    door: safe.userData.door,
    keyGroup: safe.userData.key,
    x: 8.9,
    z: 58.6,
    open: false,
    setOpen(value) {
      this.open = Boolean(value);
      this.door.rotation.y = this.open ? -1.95 : 0;
      this.keyGroup.visible = this.open;
    },
  };
  world.colliders.push({ type: 'circle', x: 8.9, z: 58.6, r: 0.78 });
  world.interactables.push({
    id: 'safe',
    kind: 'safe',
    pos: new THREE.Vector3(7.55, 0, 58.6),
    markerPos: new THREE.Vector3(8.85, 1.95, 58.6),
    radius: 2.45,
    icon: '🔐',
    title: 'Сейф дяди Сережи',
    hint: 'Заперт на кодовый замок',
  });

  // the car that has always been parked at house #1 is now Seryozha's
  world.interactables.push({
    id: 'car',
    kind: 'car',
    pos: new THREE.Vector3(-5.5, 0, 61.8),
    markerPos: new THREE.Vector3(-8.05, 2.75, 61.8),
    radius: 3.15,
    icon: '🚗',
    title: 'Машина дяди Сережи',
    hint: 'Заперта · ключи лежат в сейфе',
  });

  // four lost parts of the moonshine still — hidden until Seryozha asks
  const partSpecs = [
    { type: 'lid', name: 'Крышка с трубочкой', x: -7.55, z: 50.9 },
    { type: 'tank', name: 'Бак от бидона', x: 7.45, z: 38.7 },
    { type: 'burner', name: 'Горелка', x: -7.85, z: 0.7 },
    { type: 'coil', name: 'Медный змеевик', x: 7.9, z: -73.7 },
  ];
  world.parts = [];
  partSpecs.forEach((spec, index) => {
    const root = new THREE.Group();
    const baseY = 0.04;
    root.position.set(spec.x, baseY, spec.z);
    group.add(root);
    const model = makeStillPart(spec.type);
    model.scale.setScalar(0.92);
    root.add(model);
    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: TX.softDotTexture(), color: '#ffd98c', transparent: true, opacity: 0.5, depthWrite: false }),
    );
    glow.scale.set(1.4, 1.4, 1);
    glow.position.set(0, 0.36, 0);
    root.add(glow);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.27, 0.33, 26),
      new THREE.MeshBasicMaterial({ color: '#ffd98c', transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(spec.x, 0.03, spec.z);
    group.add(ring);
    root.visible = false;
    ring.visible = false;
    const part = {
      id: `part-${index}`,
      index,
      kind: 'part',
      isPickup: true,
      isPart: true,
      active: false,
      collected: false,
      def: { name: spec.name, color: '#ffd98c' },
      x: spec.x,
      z: spec.z,
      root,
      ring,
      glow,
      baseY,
      phase: index * 1.4,
      pos: new THREE.Vector3(spec.x, 0, spec.z),
      markerPos: new THREE.Vector3(spec.x, 0.9, spec.z),
      radius: 1.95,
      icon: '⚙️',
      title: spec.name,
      hint: 'Деталь самогонного аппарата',
    };
    world.parts.push(part);
    world.interactables.push(part);
  });
  world.refreshParts = (met, owned = []) => {
    for (const part of world.parts) {
      const show = Boolean(met) && !owned.includes(part.id);
      part.active = show;
      part.collected = Boolean(met) && owned.includes(part.id);
      part.root.visible = show;
      part.ring.visible = show;
    }
  };
  world.collectPart = (id) => {
    const part = world.parts.find((q) => q.id === id);
    if (!part) return;
    part.active = false;
    part.collected = true;
    part.root.visible = false;
    part.ring.visible = false;
  };

  // ---- Дерби Луговой: футбольное поле слева от ДК ---------------------------
  const derbyPitch = buildDerbyPitch();
  derbyPitch.position.set(DERBY.centerX, 0, DERBY.centerZ);
  group.add(derbyPitch);
  world.derbyPitch = derbyPitch;
  world.pitchArea = { ...DERBY.pocket };
  world.interactables.push({
    id: 'derby',
    kind: 'derby',
    pos: new THREE.Vector3(DERBY.centerX + DERBY.halfL + 0.65, 0, DERBY.centerZ),
    markerPos: new THREE.Vector3(DERBY.centerX, 2.5, DERBY.centerZ),
    radius: 3.15,
    icon: '🔥',
    title: 'Дерби: Горы — Бабурино',
    hint: 'Матч 4 на 4 до 5 голов',
  });

  // LEGO yard
  const legoRoot = new THREE.Group();
  legoRoot.name = 'lego-station';
  const legoTable = buildLegoStation();
  bakeStatic(legoTable);
  legoRoot.add(legoTable);
  legoRoot.position.set(8.2, 0, -2.65);
  legoRoot.rotation.y = -Math.PI / 2;
  group.add(legoRoot);
  world.colliders.push({ type: 'circle', x: 8.2, z: -2.65, r: 1.42 });
  add(group, G.box(0.08, 1.12, 2.6), stdMat('#704b31', { rough: 0.88 }), 10.8, 1.86, -2.65);
  const legoSign = new THREE.Mesh(
    G.plane(2.5, 1.04),
    new THREE.MeshStandardMaterial({ map: TX.legoSignTexture(), roughness: 0.72 }),
  );
  legoSign.position.set(10.745, 1.86, -2.65);
  legoSign.rotation.y = -Math.PI / 2;
  group.add(legoSign);
  const legoInteract = {
    id: 'lego',
    kind: 'lego',
    pos: new THREE.Vector3(8.2, 0, -2.65),
    markerPos: new THREE.Vector3(8.2, 2.62, -2.65),
    radius: 3.25,
    icon: '🧱',
    title: 'Лего-двор у дома №8',
    hint: 'Собрать лего-домик из шести деталей',
  };
  world.interactables.push(legoInteract);
  world.legoStation = { interactable: legoInteract };

  // Turtle HQ
  const hqRoot = new THREE.Group();
  hqRoot.name = 'hq-station';
  const hqBuild = buildHq();
  bakeStatic(hqBuild);
  hqRoot.add(hqBuild);
  hqRoot.position.set(9.55, 0, 26.5);
  hqRoot.rotation.y = -Math.PI / 2;
  group.add(hqRoot);
  world.hqRoot = hqRoot;
  world.colliders.push({ type: 'circle', x: 9.4, z: 26.5, r: 1.65 });
  const hqInteract = {
    id: 'hq',
    kind: 'hq',
    pos: new THREE.Vector3(7.55, 0, 26.5),
    markerPos: new THREE.Vector3(8.25, 3.38, 26.5),
    radius: 2.5,
    icon: '🐢',
    title: 'Штаб черепашек',
    hint: 'Заглянуть в штаб и узнать, где искать банданы',
  };
  world.interactables.push(hqInteract);

  // The yard of house #9 hides three magic beans, a beanstalk to the sky and a
  // floating octagonal temple — the «Бобовое древо» adventure.
  world.interactables.push({
    id: 'bean-yard',
    kind: 'bean-yard',
    pos: new THREE.Vector3(-7.25, 0, -15.4),
    markerPos: new THREE.Vector3(-8.25, 3.05, -15.9),
    radius: 2.65,
    icon: '🌱',
  title: 'Огород за домом №9 · Бобовая грядка',
  hint: 'Волшебные бобы, древо до неба, храм Восьми Ветров, красные богатырские доспехи и конь-качалка',
  });

  // ---- collectibles: dinosaurs and bandanas ----------------------------
  const glowTex = TX.softDotTexture();
  const pickupRng = mulberry32(6161);
  const makePickup = (kind, def, x, z, baseY) => {
    const root = new THREE.Group();
    root.position.set(x, baseY, z);
    group.add(root);
    const model = kind === 'dino' ? makeDino(def.type, def.color, def.accent) : makeBandana(def.color);
    model.scale.setScalar(kind === 'dino' ? 1.16 : 1.08);
    bakeStatic(model);
    root.add(model);
    const glowColor = kind === 'dino' ? def.accent : def.color;
    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: glowTex, color: glowColor, transparent: true, opacity: 0.56, depthWrite: false }),
    );
    const gs = kind === 'dino' ? 1.55 : 1.75;
    glow.scale.set(gs, gs, 1);
    glow.position.set(0, kind === 'dino' ? 0.32 : 0.02, 0);
    root.add(glow);
    const ringR = kind === 'dino' ? 0.42 : 0.52;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(ringR, ringR + 0.065, 30),
      new THREE.MeshBasicMaterial({ color: glowColor, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, 0.028, z);
    group.add(ring);
    const p = {
      id: `${kind}-${def.id}`,
      kind,
      def,
      root,
      model,
      glow,
      ring,
      baseY,
      x,
      z,
      phase: pickupRng() * Math.PI * 2,
      collected: false,
      radius: kind === 'dino' ? 1.85 : 2.0,
      markerPos: new THREE.Vector3(x, baseY + (kind === 'dino' ? 0.82 : 0.48), z),
      pos: new THREE.Vector3(x, 0, z),
      icon: kind === 'dino' ? '🦕' : '🎭',
      isPickup: true,
    };
    world.pickups.push(p);
    world.interactables.push(p);
    return p;
  };
  const dinoPositions = {
    rex: [6.1, 73.4],
    trike: [-6.8, 39.4],
    stego: [6.25, 23.0],
    diplo: [-7.0, 15.0],
    ptero: [7.8, -7.8],
    ankylo: [-7.0, -24.5],
    raptor: [6.4, -32.7],
    spino: [-6.8, -70.2],
  };
  for (const def of DINO_DEFS) {
    const pos = dinoPositions[def.id];
    makePickup('dino', def, pos[0], pos[1], 0.03);
  }
  const bandanaPositions = {
    leo: [-9.0, 42.1],
    raph: [8.75, 43.3],
    don: [-7.4, -9.3],
    mikey: [6.8, -78.8],
  };
  for (const def of BANDANA_DEFS) {
    const pos = bandanaPositions[def.id];
    makePickup('bandana', def, pos[0], pos[1], 1.38);
  }
  world.setPickupCollected = (id, value = true) => {
    const p = world.pickups.find((q) => q.id === id);
    if (!p) return;
    p.collected = value;
    p.root.visible = !value;
    p.ring.visible = !value;
  };

  // ---- nettles (крапива) — small organic health hazards ----------------
  const nettleMats = [
    stdMat('#4e803b', { rough: 0.94, flat: true }),
    stdMat('#669b48', { rough: 0.94, flat: true }),
    stdMat('#7fb156', { rough: 0.94, flat: true }),
  ];
  const nettleFlowerMat = stdMat('#f0cf59', { rough: 0.85, flat: true });
  const nettleDefs = [
    [5.7, 67.2],
    [-5.7, 26.0],
    [5.8, 6.6],
    [-5.9, -3.3],
    [5.9, -25.8],
    [-5.8, -49.0],
  ];
  nettleDefs.forEach(([x, z], idx) => {
    const ng = new THREE.Group();
    ng.position.set(x, 0, z);
    group.add(ng);
    const nrng = mulberry32(700 + idx * 97);
    const buckets = [[], [], []];
    const yAxis = new THREE.Vector3(0, 1, 0);
    const up = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    for (let i = 0; i < 17; i++) {
      const a = (i / 17) * Math.PI * 2 + range(nrng, -0.45, 0.45);
      const rad = range(nrng, 0.06, 0.58);
      const lean = range(nrng, 0.25, 0.88);
      const h = range(nrng, 0.42, 0.78);
      const dir = new THREE.Vector3(Math.cos(a) * Math.sin(lean), Math.cos(lean), Math.sin(a) * Math.sin(lean)).normalize();
      const base = new THREE.Vector3(Math.cos(a) * rad, 0.01, Math.sin(a) * rad);
      const pos = base.clone().addScaledVector(dir, h / 2);
      quat.setFromUnitVectors(yAxis, dir);
      const matrix = new THREE.Matrix4().compose(pos, quat, new THREE.Vector3(1, 1, 1));
      buckets[i % 3].push({ geo: G.cone(range(nrng, 0.065, 0.105), h, 5), matrix });
    }
    buckets.forEach((parts, bi) => ng.add(mergedMesh(parts, nettleMats[bi])));
    for (let k = 0; k < 2; k++) {
      const fx = range(nrng, -0.34, 0.34);
      const fz = range(nrng, -0.3, 0.3);
      const fh = range(nrng, 0.52, 0.72);
      add(ng, G.cyl(0.011, 0.016, fh, 5), nettleMats[0], fx, fh / 2, fz);
      add(ng, G.sphere(0.055, 8, 6), nettleFlowerMat, fx, fh + 0.01, fz, { scale: [1, 0.65, 1] });
    }
    setShadow(ng);
    world.nettles.push({ x, z, r: 0.8, group: ng, phase: idx * 1.2 });
  });

  // ---- clouds ----------------------------------------------------------
  const cloudGeo = G.sphere(1, 12, 8);
  const cloudMatA = new THREE.MeshBasicMaterial({ color: '#fff8ec', transparent: true, opacity: 0.8, depthWrite: false, fog: false });
  const cloudMatB = new THREE.MeshBasicMaterial({ color: '#f3eadb', transparent: true, opacity: 0.78, depthWrite: false, fog: false });
  const cloudRng = mulberry32(8181);
  for (let i = 0; i < 18; i++) {
    const cg = new THREE.Group();
    cg.position.set(range(cloudRng, -150, 150), range(cloudRng, 30, 56), range(cloudRng, -175, 145));
    const n = 3 + Math.floor(cloudRng() * 3);
    for (let k = 0; k < n; k++) {
      const b = new THREE.Mesh(cloudGeo, k % 2 ? cloudMatA : cloudMatB);
      b.position.set((k - (n - 1) / 2) * range(cloudRng, 8, 13) + range(cloudRng, -3, 3), range(cloudRng, -1.6, 1.8), range(cloudRng, -4, 4));
      b.scale.set(range(cloudRng, 8, 15), range(cloudRng, 3.2, 5.2), range(cloudRng, 5.5, 9.5));
      b.renderOrder = -10;
      cg.add(b);
    }
    bakeStatic(cg);
    group.add(cg);
    world.clouds.push({ group: cg, speed: range(cloudRng, 0.35, 0.95) });
  }

  // ---- floating poplar seeds / dust in the sunlight --------------------
  const SEED_COUNT = 240;
  const seedArr = new Float32Array(SEED_COUNT * 3);
  const seedRng = mulberry32(918);
  for (let i = 0; i < SEED_COUNT; i++) {
    seedArr[i * 3] = range(seedRng, -10, 10);
    seedArr[i * 3 + 1] = range(seedRng, 0.25, 4.2);
    seedArr[i * 3 + 2] = range(seedRng, -86, 82);
  }
  const seedGeo = new THREE.BufferGeometry();
  seedGeo.setAttribute('position', new THREE.BufferAttribute(seedArr, 3));
  const seedPoints = new THREE.Points(
    seedGeo,
    new THREE.PointsMaterial({
      map: glowTex,
      color: '#fff1cf',
      size: 0.105,
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
      sizeAttenuation: true,
      alphaTest: 0.015,
    }),
  );
  seedPoints.frustumCulled = false;
  group.add(seedPoints);
  world.seedParticles = { positions: seedArr, attr: seedGeo.attributes.position, count: SEED_COUNT };

  // ---- update loop -----------------------------------------------------
  world.musicPlaying = false;
  world.musicSpeakerIndex = null;
  world.update = (dt, time, playerPos = null) => {
    world.time = time;
    // the sun's shadow frustum follows the hero
    const px = playerPos ? playerPos.x : 0;
    const pz = playerPos ? playerPos.z : 78;
    sun.target.position.set(px, 0, pz);
    sun.position.copy(sun.target.position).addScaledVector(SUN_DIR, 72);
    sun.target.updateMatrixWorld();

    // speakers
    for (const sp of world.speakers) {
      sp.playing = Boolean(world.musicPlaying && sp.activated && world.musicSpeakerIndex === sp.index);
      sp.healAvailable = time >= sp.healReadyAt;
      const live = sp.playing;
      for (const c of sp.cones) {
        c.mesh.position.z = c.baseZ + (live ? Math.sin(time * 13 + c.phase) * c.amp + 0.008 * Math.sin(time * 3.1 + c.phase) : 0);
      }
      for (const led of sp.leds) {
        const mat = led.material;
        if (live) {
          mat.emissive.set(sp.index === 1 ? '#ffae4d' : '#ff6d45');
          mat.emissiveIntensity = 0.6 + Math.sin(time * 8 + sp.index) * 0.35;
        } else if (sp.activated) {
          mat.emissive.set('#f3a056');
          mat.emissiveIntensity = 0.35;
        } else {
          mat.emissive.set('#000000');
          mat.emissiveIntensity = 0;
        }
      }
      sp.plusSign.visible = sp.healAvailable;
      if (sp.plusSign.visible) {
        sp.plusSign.position.y = 2.68 + Math.sin(time * 2 + sp.index) * 0.06;
        sp.plusSign.rotation.y = Math.sin(time * 0.7 + sp.index) * 0.35;
        sp.plusRing.rotation.z = time * 0.5;
        sp.glow.material.opacity = 0.58 + Math.sin(time * 3) * 0.15;
      }
      for (const n of sp.notes) {
        n.sprite.visible = live;
        if (live) {
          const cycle = (time * n.speed + n.phase) % 1;
          n.sprite.position.set(n.baseX + Math.sin(time * 1.3 + n.phase) * 0.18 + cycle * n.drift, 2.12 + cycle * 1.3, 0.2);
          n.sprite.material.opacity = Math.sin(cycle * Math.PI) * 0.92;
          const ns = 0.27 + cycle * 0.14;
          n.sprite.scale.set(ns, ns, 1);
        }
      }
    }

    // keeper idle (the football minigame sets busy=true)
    if (!keeper.userData.busy) {
      keeper.position.x = goalX + Math.sin(time * 0.55) * 0.42;
      keeper.position.y = Math.abs(Math.sin(time * 1.4)) * 0.025;
      keeper.rotation.y = Math.sin(time * 0.4) * 0.12;
      keeper.rotation.z = 0;
      keeper.rotation.x = 0;
      keeper.userData.armL.rotation.set(0, 0, -0.26 + Math.sin(time * 1.3) * 0.05);
      keeper.userData.armR.rotation.set(0, 0, 0.26 - Math.sin(time * 1.3) * 0.05);
      keeper.userData.foreL.rotation.x = -0.24;
      keeper.userData.foreR.rotation.x = -0.24;
      keeper.userData.body.position.y = Math.sin(time * 1.5) * 0.012;
    }

    // Zorka the cow — grazing, tail swishes, and gets visibly nervous before a shot
    if (world.cow) {
      const cow = world.cow;
      cow.happy = Math.max(0, cow.happy - dt);
      const happy = cow.happy > 0;
      const mode = cow.mode;
      const bob = Math.sin(time * 2.1) * 0.012 + (happy ? Math.abs(Math.sin(time * 12)) * 0.055 : 0);
      const shake =
        mode === 'poop'
          ? Math.sin(time * 34) * 0.04
          : mode === 'armed'
            ? Math.sin(time * 23) * 0.017
            : happy
              ? Math.sin(time * 18) * 0.03
              : 0;
      cow.body.position.y = bob;
      cow.body.rotation.z = shake;
      let headX;
      let headY;
      if (mode === 'warn') {
        headX = -0.13 + Math.sin(time * 10) * 0.03;
        headY = Math.sin(time * 3.2) * 0.1;
      } else if (mode === 'armed') {
        headX = -0.2 + Math.sin(time * 24) * 0.026;
        headY = Math.sin(time * 4) * 0.08;
      } else if (mode === 'poop') {
        headX = -0.08 + Math.sin(time * 16) * 0.045;
        headY = 0;
      } else if (happy) {
        headX = -0.12 + Math.sin(time * 9) * 0.05;
        headY = Math.sin(time * 6) * 0.13;
      } else {
        const graze = Math.sin(time * 0.72 + 0.4);
        headX = graze > 0.1 ? 0.31 + Math.sin(time * 7) * 0.022 : -0.02 + Math.sin(time * 1.1) * 0.04;
        headY = Math.sin(time * 0.37) * 0.16;
      }
      cow.head.rotation.x = damp(cow.head.rotation.x, headX, 5.5, dt);
      cow.head.rotation.y = damp(cow.head.rotation.y, headY, 5.5, dt);
      let tailX;
      let tailZ;
      if (mode === 'warn') {
        tailX = 0.86;
        tailZ = Math.sin(time * 15) * 0.24;
      } else if (mode === 'armed') {
        tailX = 1.12;
        tailZ = Math.sin(time * 22) * 0.28;
      } else if (mode === 'poop') {
        tailX = 1.3;
        tailZ = Math.sin(time * 35) * 0.16;
      } else if (happy) {
        tailX = 0.5 + Math.sin(time * 12) * 0.24;
        tailZ = Math.sin(time * 7) * 0.35;
      } else {
        tailX = -0.16 + Math.sin(time * 1.6) * 0.07;
        tailZ = Math.sin(time * 2.2) * 0.34;
      }
      cow.tail.rotation.x = damp(cow.tail.rotation.x, tailX, 8, dt);
      cow.tail.rotation.z = tailZ;
    }

    // Sasha sunbathing (and shaking off the garden hose)
    if (world.sasha) {
      const s = world.sasha;
      s.react = Math.max(0, s.react - dt);
      const wetShiver = s.mode === 'soaked' && s.react > 0;
      s.sasha.rotation.x = -0.70 + Math.sin(time * 0.85) * 0.012 + (wetShiver ? Math.sin(time * 22) * 0.028 : 0);
      s.sasha.rotation.z = wetShiver ? Math.sin(time * 31) * 0.035 : 0;
      s.legs.position.y = wetShiver ? Math.abs(Math.sin(time * 14)) * 0.04 : 0;
      s.mag.rotation.z = wetShiver ? Math.sin(time * 20) * 0.1 : Math.sin(time * 0.65) * 0.025;
      s.parasol.rotation.z = Math.sin(time * 0.55) * 0.008;
      if (!wetShiver && s.mode === 'soaked' && s.react <= 0) s.mode = 'idle';
    }

    // Gopnik crew idles by the club (the brawl controller animates them while fighting)
if (world.gopnik && world.gopnik.mode !== 'fight') {
  const g = world.gopnik;
  g.members.forEach((m, i) => {
        m.rig.position.y = Math.abs(Math.sin(time * 1.3 + i * 1.7)) * 0.008;
        m.head.rotation.y = Math.sin(time * 0.5 + i * 2.1) * (g.mode === 'defeated' ? 0.14 : 0.06);
        if (g.mode === 'idle') m.head.rotation.x = Math.sin(time * 0.75 + i) * 0.015;
  });
}

// Club dancer — idle shimmy, and a full retro spin after a Dunkin gum
if (world.dancer) {
  const d = world.dancer;
  d.react = Math.max(0, d.react - dt);
  const hot = d.react > 0;
  const superHot = hot && d.super;
  const beat = time * (hot ? 8.6 : 3.7);
  const sw = Math.sin(beat);
  const bob = Math.abs(Math.sin(beat));
  const spin = hot ? (1 - d.react / d.reactMax) * Math.PI * 2 * (superHot ? 2 : 1) : 0;
  d.rig.position.y = 0.175 + bob * (hot ? (superHot ? 0.12 : 0.085) : 0.028) + Math.sin(time * 1.1) * 0.006;
  d.rig.rotation.set(hot ? Math.sin(beat * 0.5) * 0.045 : 0, spin + Math.sin(time * 0.6) * 0.17, sw * (hot ? 0.085 : 0.03));
  d.head.rotation.set(hot ? Math.sin(beat) * 0.035 : Math.sin(time * 0.7) * 0.018, Math.sin(time * 0.9 + 1) * 0.13 + sw * 0.05, -sw * (hot ? 0.08 : 0.035));
  d.armL.rotation.set(hot ? sw * 0.25 : -0.18 + sw * 0.1, 0, hot ? -2.15 - sw * 0.28 - (superHot ? 0.25 : 0) : -0.28 + sw * 0.16);
  d.armR.rotation.set(hot ? -sw * 0.25 : -0.18 - sw * 0.1, 0, hot ? 2.15 - sw * 0.28 + (superHot ? 0.25 : 0) : 0.28 + sw * 0.16);
  d.elbowL.rotation.set(hot ? -0.35 + sw * 0.22 : -0.4 + sw * 0.08, 0, 0);
  d.elbowR.rotation.set(hot ? -0.35 - sw * 0.22 : -0.4 - sw * 0.08, 0, 0);
  d.legL.rotation.set(sw * (hot ? 0.22 : 0.035), 0, sw * (hot ? 0.08 : 0.02));
  d.legR.rotation.set(-sw * (hot ? 0.22 : 0.035), 0, sw * (hot ? 0.08 : 0.02));
  d.kneeL.rotation.x = Math.max(0, sw) * (hot ? 0.55 : 0.15);
  d.kneeR.rotation.x = Math.max(0, -sw) * (hot ? 0.55 : 0.15);
  d.ponytail.rotation.set(sw * (hot ? 0.4 : 0.12), 0, sw * (hot ? 0.25 : 0.08));
  d.signMat.color.setScalar(1 + Math.sin(time * (hot ? 9 : 2.6)) * (hot ? (superHot ? 0.32 : 0.2) : 0.07));
  d.pinkLight.intensity = 9 + Math.sin(time * (hot ? 7 : 2.2)) * (hot ? (superHot ? 6 : 4) : 1.2);
  d.cyanLight.intensity = 6 + Math.cos(time * (hot ? 6 : 1.9)) * (hot ? (superHot ? 3.8 : 2.5) : 0.8);
}

// hidden empty bottles glinting in the grass
if (world.bottles) {
      for (const b of world.bottles) {
        if (b.collected) continue;
        b.root.rotation.y += dt * 0.9;
        b.root.position.y = b.baseY + Math.sin(time * 2.1 + b.phase) * 0.04;
        b.ring.material.opacity = 0.38 + Math.sin(time * 2.3 + b.phase) * 0.15;
        b.glow.material.opacity = 0.36 + Math.sin(time * 2.7 + b.phase) * 0.13;
      }
    }

    // Uncle Vasya at his glass-recycling cart
    if (world.vasya) {
      const v = world.vasya;
      v.rig.position.y = Math.sin(time * 1.1) * 0.006;
      v.head.rotation.y = Math.sin(time * 0.55) * (v.mode === 'trade' ? 0.05 : 0.11);
      v.head.rotation.x = v.mode === 'trade' ? 0.02 : Math.sin(time * 0.7) * 0.02;
      if (v.handT > 0) {
        v.handT = Math.max(0, v.handT - dt);
        const p = 1 - clamp(v.handT / 0.55, 0, 1);
        v.armR.rotation.x = -0.12 - Math.sin(p * Math.PI) * 1.45;
        v.armR.rotation.z = 0.2;
      } else {
        v.armR.rotation.x = Math.sin(time * 0.9) * 0.04;
        v.armR.rotation.z = 0.12;
      }
    }

    // Uncle Seryozha — swaying peacefully by the bench, waving while talking
    if (world.seryozha) {
      const s = world.seryozha;
      s.rig.position.y = Math.sin(time * 1.3) * 0.007;
      s.rig.rotation.z = Math.sin(time * 0.7) * 0.022;
      s.head.rotation.y = Math.sin(time * 0.55) * 0.11;
      s.head.rotation.x = Math.sin(time * 0.8) * 0.035;
      if (s.mode === 'talk') {
        s.armR.rotation.x = -0.8 + Math.sin(time * 3.0) * 0.3;
        s.armR.rotation.z = 0.3 + Math.sin(time * 1.7) * 0.16;
      } else {
        s.armR.rotation.x = Math.sin(time * 1.0) * 0.05;
        s.armR.rotation.z = 0.12;
      }
    }

    // the four lost moonshine-still parts (visible only once Seryozha asks)
    if (world.parts) {
      for (const part of world.parts) {
        if (!part.active) continue;
        part.root.rotation.y += dt * 0.85;
        part.root.position.y = part.baseY + Math.sin(time * 2.2 + part.phase) * 0.045;
        part.ring.material.opacity = 0.38 + Math.sin(time * 2.3 + part.phase) * 0.15;
        part.glow.material.opacity = 0.36 + Math.sin(time * 2.7 + part.phase) * 0.13;
      }
    }

    // pickups
    for (const p of world.pickups) {
      if (p.collected) continue;
      const bob = Math.sin(time * 1.8 + p.phase);
      p.root.position.y = p.baseY + bob * 0.055;
      p.model.rotation.y += dt * (p.kind === 'dino' ? 0.62 : 0.8);
      if (p.kind === 'bandana') p.model.rotation.z = Math.sin(time * 1.5 + p.phase) * 0.07;
      const pulse = 0.5 + Math.sin(time * 2.3 + p.phase) * 0.5;
      p.ring.material.opacity = 0.36 + pulse * 0.25;
      const sc = 1 + pulse * 0.07;
      p.ring.scale.set(sc, sc, 1);
      p.glow.material.opacity = 0.42 + pulse * 0.18;
    }

    // clouds
    for (const c of world.clouds) {
      c.group.position.x += c.speed * dt;
      if (c.group.position.x > 172) c.group.position.x = -172;
    }

    // dandelion fluff
    const sp = world.seedParticles;
    const arr = sp.positions;
    for (let i = 0; i < sp.count; i++) {
      const j = i * 3;
      arr[j] += Math.sin(time * 0.4 + i * 1.7) * dt * 0.14;
      arr[j + 1] += Math.sin(time * 0.7 + i * 0.8) * dt * 0.065;
      arr[j + 2] -= dt * 0.16;
      if (arr[j + 2] < -88) arr[j + 2] += 170;
      if (arr[j] < -11.5) arr[j] += 23;
      if (arr[j] > 11.5) arr[j] -= 23;
    }
    sp.attr.needsUpdate = true;
  };

  return world;
}
