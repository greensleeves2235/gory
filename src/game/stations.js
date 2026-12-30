import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { G, mesh, mergedMesh, piece, mergeParts, mulberry32, range } from './utils.js';
import { makeCanvas, bannerTexture } from './textures.js';
import { stdMat, makeBike } from './characters.js';
import { DERBY } from './derbyData.js';

// ---------------------------------------------------------------------------
// Shared helpers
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

function cvTex(c, { repeat = null } = {}) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
  }
  return t;
}

function woodMat(color, rough = 0.86) {
  return stdMat(color, { rough });
}

function labelPlane(text, { w = 0.35, h = 0.11, bg = '#f1e5c8', fg = '#24322b', size = [384, 128], font = '"Unbounded Variable", Arial, sans-serif', weight = 800 } = {}) {
  const c = makeCanvas(size[0], size[1], (ctx, cw, ch) => {
    if (bg) {
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, cw, ch);
    } else {
      ctx.clearRect(0, 0, cw, ch);
    }
    ctx.fillStyle = fg;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `${weight} ${ch * 0.42}px ${font}`;
    ctx.fillText(text, cw / 2, ch / 2 + 2);
  });
  const m = new THREE.Mesh(
    G.plane(w, h),
    new THREE.MeshStandardMaterial({ map: cvTex(c), roughness: 0.8, transparent: !bg, depthWrite: !!bg }),
  );
  return m;
}

// ---------------------------------------------------------------------------
// КОЛОНКА — a chunky village hi-fi that heals and starts the cassette
// ---------------------------------------------------------------------------
export function buildSpeakerStation({ accent = '#e07a43', accentDark = '#9e4b29', index = 0 } = {}) {
  const g = new THREE.Group();
  g.name = `speaker-station-${index}`;
  const wood = woodMat('#62432e');
  const woodLight = woodMat('#8b6242');
  const black = stdMat('#232829', { rough: 0.62 });
  const baffle = stdMat('#2e3435', { rough: 0.82 });
  const rubber = stdMat('#161a1b', { rough: 0.9 });
  const metal = stdMat('#c9c4b4', { rough: 0.32, metal: 0.65 });
  const accentMat = stdMat(accent, { rough: 0.5 });
  const accentDarkMat = stdMat(accentDark, { rough: 0.55 });
  const cream = stdMat('#efe4c9', { rough: 0.75 });

  // sturdy wooden crate underneath
  add(g, RB(2.42, 0.42, 0.9, 0.04), wood, 0, 0.25, 0);
  for (const zz of [0.455, -0.455]) {
    for (let i = 0; i < 3; i++) add(g, G.box(2.35, 0.075, 0.035), woodLight, 0, 0.13 + i * 0.13, zz);
  }
  for (const xx of [-1.215, 1.215]) {
    add(g, G.box(0.035, 0.09, 0.86), woodLight, xx, 0.42, 0);
    add(g, G.box(0.035, 0.09, 0.86), woodLight, xx, 0.1, 0);
  }
  add(g, RB(2.56, 0.075, 1.02, 0.025), woodLight, 0, 0.5, 0);

  const cones = [];
  const leds = [];

  const makeDriver = (parent, x, y, big, isAccent = false) => {
    const r = big ? 0.205 : 0.085;
    add(parent, new THREE.TorusGeometry(r, big ? 0.028 : 0.016, 8, 22), rubber, x, y, 0.338);
    if (big) add(parent, new THREE.TorusGeometry(r + 0.045, 0.012, 6, 24), isAccent ? accentMat : metal, x, y, 0.335);
    const cone = add(
      parent,
      G.cyl(big ? 0.06 : 0.028, r * 0.93, 0.06, 20),
      big ? stdMat('#4d5656', { rough: 0.75 }) : accentDarkMat,
      x,
      y,
      0.33,
      { rx: Math.PI / 2 },
    );
    cone.userData.noBake = true;
    add(parent, G.sphere(big ? 0.068 : 0.03, 12, 8), big ? black : accentMat, x, y, 0.366, { scale: [1, 1, 0.42] });
    cones.push({ mesh: cone, baseZ: 0.33, amp: big ? 0.016 : 0.007, phase: index * 1.3 + (big ? 0 : 1.4) });
  };

  const makeCabinet = (cx, mirror = false) => {
    const cab = new THREE.Group();
    cab.position.x = cx;
    g.add(cab);
    add(cab, RB(0.72, 1.48, 0.64, 0.035), wood, 0, 1.27, 0);
    add(cab, RB(0.76, 0.075, 0.68, 0.02), woodLight, 0, 2.02, 0);
    add(cab, RB(0.76, 0.075, 0.68, 0.02), woodLight, 0, 0.56, 0);
    add(cab, G.box(0.64, 1.38, 0.025), baffle, 0, 1.27, 0.325);
    // side vents / decorative strips
    for (const s of [-1, 1]) add(cab, G.box(0.03, 1.32, 0.66), accentDarkMat, s * 0.352, 1.27, 0);
    makeDriver(cab, 0, 1.03, true, true);
    makeDriver(cab, 0, 1.55, false, false);
    // small name plate + LED power dot
    add(cab, G.box(0.22, 0.045, 0.014), cream, 0, 1.86, 0.342);
    add(cab, G.box(0.12, 0.012, 0.016), black, 0, 1.86, 0.352);
    const led = add(cab, G.sphere(0.022, 8, 6), stdMat('#3a2520', { rough: 0.4, emissive: '#000000' }), mirror ? -0.24 : 0.24, 1.89, 0.345);
    led.material = led.material.clone();
    leds.push(led);
  };
  makeCabinet(-0.78, false);
  makeCabinet(0.78, true);

  // central cassette deck
  const deck = new THREE.Group();
  deck.position.set(0, 0, 0.02);
  g.add(deck);
  add(deck, RB(0.66, 0.7, 0.5, 0.04), wood, 0, 1.09, 0);
  add(deck, G.box(0.58, 0.6, 0.035), stdMat('#22292a', { rough: 0.55 }), 0, 1.1, 0.26);
  add(deck, RB(0.42, 0.22, 0.045, 0.025), stdMat('#151d20', { rough: 0.25, metal: 0.2 }), 0, 1.25, 0.285);
  // cassette reels
  for (const s of [-1, 1]) {
    add(deck, G.cyl(0.052, 0.052, 0.022, 14), cream, s * 0.1, 1.25, 0.312, { rx: Math.PI / 2 });
    add(deck, G.cyl(0.022, 0.022, 0.03, 10), black, s * 0.1, 1.25, 0.317, { rx: Math.PI / 2 });
    for (let k = 0; k < 3; k++) {
      add(deck, G.box(0.055, 0.008, 0.008), black, s * 0.1, 1.25, 0.332, { rz: (k * Math.PI) / 3 });
    }
  }
  // knobs + VU meters
  for (const s of [-1, 1]) {
    add(deck, G.cyl(0.034, 0.034, 0.035, 14), metal, s * 0.22, 1.0, 0.29, { rx: Math.PI / 2 });
    add(deck, G.box(0.012, 0.03, 0.012), black, s * 0.22, 1.0, 0.312);
    add(deck, RB(0.13, 0.065, 0.02, 0.012), stdMat('#c9d9ad', { rough: 0.4 }), s * 0.15, 0.9, 0.282);
    add(deck, G.box(0.006, 0.048, 0.01), stdMat('#b0422f', { rough: 0.4 }), s * 0.15 + 0.03, 0.9, 0.295, { rz: -0.25 });
  }
  add(deck, G.box(0.22, 0.024, 0.02), accentMat, 0, 0.8, 0.29);
  for (let i = 0; i < 4; i++) add(deck, G.box(0.035, 0.024, 0.022), i < 2 ? accentMat : black, -0.14 + i * 0.065, 0.8, 0.296);
  // handle
  add(deck, G.cyl(0.022, 0.022, 0.44, 8), metal, 0, 1.58, -0.14, { rz: Math.PI / 2 });
  add(deck, G.cyl(0.016, 0.016, 0.15, 8), metal, -0.22, 1.52, -0.14);
  add(deck, G.cyl(0.016, 0.016, 0.15, 8), metal, 0.22, 1.52, -0.14);
  // antenna
  add(deck, G.cyl(0.008, 0.013, 0.95, 6), metal, 0.33, 1.68, -0.16, { rz: -0.23 });
  add(deck, G.sphere(0.03, 8, 6), accentMat, 0.445, 2.13, -0.16);
  const lname = labelPlane('ЛУГОВАЯ · СТЕРЕО', { w: 0.41, h: 0.075, bg: '#e8dcc0', fg: '#2d332d', size: [512, 96] });
  lname.position.set(0, 1.08, 0.288);
  deck.add(lname);

  // little LED strip on the deck
  const deckLed = add(deck, G.sphere(0.02, 8, 6), stdMat('#3a2520', { rough: 0.4 }), -0.26, 1.4, 0.288);
  deckLed.material = deckLed.material.clone();
  leds.push(deckLed);

  // healing plus sign & glow (toggled/animated by the game)
  const plusSign = new THREE.Group();
  plusSign.position.set(0, 2.68, 0.02);
  g.add(plusSign);
  const plusMat = new THREE.MeshStandardMaterial({
    color: '#eaffdd',
    emissive: '#76e080',
    emissiveIntensity: 1.2,
    roughness: 0.4,
  });
  add(plusSign, RB(0.34, 0.11, 0.09, 0.025), plusMat);
  add(plusSign, RB(0.11, 0.34, 0.09, 0.025), plusMat);
  const ringMat = new THREE.MeshBasicMaterial({ color: '#b7f6b0', transparent: true, opacity: 0.75, depthWrite: false });
  const plusRing = add(plusSign, new THREE.TorusGeometry(0.3, 0.015, 6, 26), ringMat, 0, 0, 0);
  const glowTex = (() => {
    const c = makeCanvas(128, 128, (ctx, w, h) => {
      const gr = ctx.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
      gr.addColorStop(0, 'rgba(190,255,190,0.85)');
      gr.addColorStop(0.45, 'rgba(150,240,160,0.35)');
      gr.addColorStop(1, 'rgba(150,240,160,0)');
      ctx.fillStyle = gr;
      ctx.fillRect(0, 0, w, h);
    });
    return new THREE.CanvasTexture(c);
  })();
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, opacity: 0.85 }));
  glow.scale.set(1.7, 1.7, 1);
  glow.position.set(0, -0.05, -0.05);
  plusSign.add(glow);
  plusSign.traverse((o) => {
    o.userData.noBake = true;
  });

  // floating music notes (only visible while this station is playing)
  const noteDefs = [
    { ch: '♪', x: -0.7, col: '#fff4d6' },
    { ch: '♫', x: 0.55, col: accent },
    { ch: '♪', x: 0.05, col: '#fff4d6' },
    { ch: '♫', x: -0.25, col: '#9ed6c5' },
  ];
  const notes = [];
  noteDefs.forEach((d, i) => {
    const c = makeCanvas(128, 128, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = d.col;
      ctx.font = '700 100px "Segoe UI Symbol", "Arial Unicode MS", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(d.ch, w / 2, h / 2 + 6);
    });
    const mat = new THREE.SpriteMaterial({ map: cvTex(c), transparent: true, depthWrite: false, opacity: 0.92 });
    const sp = new THREE.Sprite(mat);
    sp.scale.set(0.32, 0.32, 1);
    sp.position.set(d.x, 2.2, 0.2);
    sp.visible = false;
    g.add(sp);
    notes.push({ sprite: sp, baseX: d.x, phase: i * 0.9, speed: 0.36 + i * 0.07, drift: (i % 2 ? 1 : -1) * 0.13 });
  });

  // coiled cable on the ground, for flavour
  for (let i = 0; i < 3; i++) {
    add(g, new THREE.TorusGeometry(0.2 + i * 0.035, 0.014, 5, 20), black, 1.4, 0.04 + i * 0.02, 0.1, {
      rx: Math.PI / 2,
      ry: i * 0.3,
      sx: 1.25,
      sz: 0.8,
    });
  }

  g.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  // do not cast shadows from sprites / heal marker
  plusSign.traverse((o) => {
    if (o.isMesh) o.castShadow = false;
  });
  notes.forEach((n) => (n.sprite.castShadow = false));
  return { group: g, cones, leds, notes, plusSign, plusRing, glow, ringMat, plusMat, accent };
}

// ---------------------------------------------------------------------------
// Football: goal, net, ball, keeper
// ---------------------------------------------------------------------------
export function makeFootballTexture() {
  const c = makeCanvas(512, 256, (ctx, w, h) => {
    ctx.fillStyle = '#f3eee2';
    ctx.fillRect(0, 0, w, h);
    const drawPatch = (cx, cy, r, rot = 0) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(rot);
      ctx.fillStyle = '#22292b';
      ctx.beginPath();
      for (let i = 0; i < 5; i++) {
        const a = -Math.PI / 2 + (i * Math.PI * 2) / 5;
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 5; col++) {
        const off = row % 2 ? 50 : 0;
        drawPatch(30 + col * 102 + off, 42 + row * 86, 26, row * 0.4 + col * 0.2);
      }
    }
    for (let i = 0; i < 4; i++) {
      ctx.strokeStyle = '#bfb9aa';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(70 + i * 126, 130, 80, 0, Math.PI * 2);
      ctx.stroke();
    }
  });
  return cvTex(c);
}

export function buildFootballGoal() {
  const g = new THREE.Group();
  g.name = 'football-goal';
  const white = stdMat('#f2efe6', { rough: 0.38, metal: 0.2 });
  const postR = 0.065;
  const W = 4.5;
  const H = 2.32;
  const D = 1.35;
  for (const s of [-1, 1]) {
    add(g, G.cyl(postR, postR, H, 10), white, (s * W) / 2, H / 2, 0);
    // back support & bottom rail
    add(g, G.cyl(0.042, 0.042, Math.hypot(H, D), 8), white, (s * W) / 2, H / 2 + 0.03, -D / 2, { rx: Math.atan2(D, H) });
    add(g, G.cyl(0.042, 0.042, D, 8), white, (s * W) / 2, 0.045, -D / 2, { rx: Math.PI / 2 });
    add(g, G.sphere(0.07, 8, 6), white, (s * W) / 2, 0.06, 0);
  }
  add(g, G.cyl(postR, postR, W + 0.14, 10), white, 0, H, 0, { rz: Math.PI / 2 });
  add(g, G.cyl(0.04, 0.04, W, 8), white, 0, 0.045, -D, { rz: Math.PI / 2 });
  add(g, G.cyl(0.04, 0.04, W, 8), white, 0, H, -D, { rz: Math.PI / 2 });
  // net lines
  const pts = [];
  const pushLine = (a, b) => pts.push(a.x, a.y, a.z, b.x, b.y, b.z);
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const nx = 15;
  for (let i = 0; i <= nx; i++) {
    const x = -W / 2 + (i / nx) * W;
    // back net
    pushLine(V(x, 0.04, -D), V(x, H, -D));
    // roof net from crossbar to back top
    pushLine(V(x, H, 0), V(x, H, -D));
  }
  for (let i = 0; i <= 7; i++) {
    const y = (i / 7) * H;
    pushLine(V(-W / 2, Math.max(y, 0.04), -D), V(W / 2, Math.max(y, 0.04), -D));
  }
  for (let i = 0; i <= 5; i++) {
    const t = i / 5;
    const z = -t * D;
    pushLine(V(-W / 2, H, z), V(W / 2, H, z));
  }
  // side nets
  for (const s of [-1, 1]) {
    for (let i = 0; i <= 5; i++) {
      const z = -(i / 5) * D;
      pushLine(V((s * W) / 2, 0.04, z), V((s * W) / 2, H, z));
    }
    for (let i = 0; i <= 7; i++) {
      const y = (i / 7) * H;
      const zBack = -((y / H) * D);
      pushLine(V((s * W) / 2, y, 0), V((s * W) / 2, y, zBack));
      pushLine(V((s * W) / 2, y, zBack), V((s * W) / 2, y, -D));
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const net = new THREE.LineSegments(
    geo,
    new THREE.LineBasicMaterial({ color: '#f5f1e7', transparent: true, opacity: 0.5, depthWrite: false }),
  );
  g.add(net);
  g.userData.width = W;
  g.userData.height = H;
  g.userData.depth = D;
  return g;
}

export function buildKeeper() {
  const g = new THREE.Group();
  g.name = 'keeper';
  const jersey = stdMat('#d8d950', { rough: 0.86 });
  const jerseyDark = stdMat('#a4a73b', { rough: 0.86 });
  const skin = stdMat('#dfaa83', { rough: 0.76 });
  const shorts = stdMat('#28323a', { rough: 0.9 });
  const sock = stdMat('#e8e4d6', { rough: 0.86 });
  const glove = stdMat('#f4efe0', { rough: 0.72 });
  const hair = stdMat('#4d3b2e', { rough: 0.9 });
  const dark = stdMat('#1f2426', { rough: 0.6 });
  const body = new THREE.Group();
  g.add(body);
  add(body, RB(0.52, 0.56, 0.3, 0.1), jersey, 0, 1.22, 0);
  add(body, RB(0.47, 0.22, 0.3, 0.08), shorts, 0, 0.87, 0);
  for (const s of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(s * 0.14, 0.84, 0);
    body.add(leg);
    add(leg, RB(0.19, 0.42, 0.22, 0.07), shorts, 0, -0.16, 0);
    add(leg, RB(0.165, 0.41, 0.19, 0.065), sock, 0, -0.55, 0);
    add(leg, G.box(0.17, 0.06, 0.2), jerseyDark, 0, -0.72, 0);
    add(leg, RB(0.22, 0.13, 0.38, 0.055), dark, 0, -0.815, 0.07);
    add(leg, RB(0.23, 0.04, 0.39, 0.02), stdMat('#d7d2c4', { rough: 0.85 }), 0, -0.89, 0.07);
    g.userData[`leg${s < 0 ? 'L' : 'R'}`] = leg;
  }
  add(body, G.cyl(0.075, 0.08, 0.12, 12), skin, 0, 1.55, 0);
  const head = new THREE.Group();
  head.position.set(0, 1.72, 0.01);
  body.add(head);
  add(head, G.sphere(0.2, 18, 12), skin, 0, 0, 0, { scale: [0.95, 1.08, 0.95] });
  add(head, G.sphere(0.21, 16, 10), hair, 0, 0.075, -0.04, { scale: [1.0, 0.86, 0.98] });
  for (const s of [-1, 1]) {
    add(head, G.sphere(0.045, 10, 8), stdMat('#f6f0e4', { rough: 0.4 }), s * 0.07, 0.025, 0.17, { scale: [1, 0.95, 0.35] });
    add(head, G.sphere(0.022, 8, 6), dark, s * 0.07, 0.025, 0.192);
    add(head, RB(0.078, 0.018, 0.02, 0.008), hair, s * 0.07, 0.096, 0.176, { rz: s * -0.09 });
  }
  add(head, G.sphere(0.032, 8, 6), stdMat('#cf9c77', { rough: 0.8 }), 0, -0.02, 0.195);
  const mouth = add(head, new THREE.TorusGeometry(0.05, 0.011, 6, 12, Math.PI), stdMat('#7b3d36', { rough: 0.7 }), 0, -0.085, 0.185, { rz: Math.PI });
  mouth.scale.set(1.05, 0.5, 1);
  // arms (pivot at shoulders)
  for (const s of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(s * 0.325, 1.43, 0);
    body.add(arm);
    add(arm, RB(0.17, 0.3, 0.19, 0.075), jersey, 0, -0.15, 0);
    const fore = new THREE.Group();
    fore.position.set(0, -0.3, 0);
    arm.add(fore);
    add(fore, RB(0.14, 0.28, 0.16, 0.06), jerseyDark, 0, -0.13, 0);
    add(fore, RB(0.145, 0.065, 0.165, 0.025), glove, 0, -0.275, 0);
    add(fore, RB(0.18, 0.19, 0.15, 0.06), glove, 0, -0.39, 0.015);
    arm.rotation.z = s * 0.2;
    if (s < 0) {
      g.userData.armL = arm;
      g.userData.foreL = fore;
    } else {
      g.userData.armR = arm;
      g.userData.foreR = fore;
    }
  }
  g.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  g.userData.body = body;
  g.userData.head = head;
  return g;
}

export function buildFootballBall() {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ map: makeFootballTexture(), roughness: 0.6, metalness: 0.02 });
  const ball = new THREE.Mesh(G.sphere(0.17, 24, 16), mat);
  ball.castShadow = true;
  ball.receiveShadow = true;
  g.add(ball);
  g.userData.ball = ball;
  return g;
}

// ---------------------------------------------------------------------------
// Bike rack
// ---------------------------------------------------------------------------
export function buildBikeRack() {
  const g = new THREE.Group();
  g.name = 'bike-rack';
  const wood = woodMat('#6f5037');
  const woodLight = woodMat('#9a7350');
  const metal = stdMat('#8d9492', { rough: 0.38, metal: 0.58 });
  // sign post & plank sign
  add(g, G.cyl(0.055, 0.07, 2.05, 8), wood, -0.86, 1.025, -0.25);
  const board = add(g, RB(0.95, 0.27, 0.06, 0.03), woodLight, -0.86, 1.95, -0.22, { ry: 0.04 });
  const sign = labelPlane('ВЕЛИКИ', { w: 0.79, h: 0.19, bg: '#f1e4c4', fg: '#324b3b', size: [512, 140] });
  sign.position.set(-0.86, 1.95, -0.183);
  sign.rotation.y = 0.04;
  g.add(sign);
  // low parking rail
  for (let i = 0; i < 3; i++) {
    add(g, G.cyl(0.045, 0.05, 0.9, 8), metal, -0.35 + i * 0.72, 0.45, -0.28);
    add(g, G.sphere(0.06, 8, 6), metal, -0.35 + i * 0.72, 0.92, -0.28);
  }
  add(g, G.cyl(0.035, 0.035, 1.7, 8), metal, 0.37, 0.78, -0.28, { rz: Math.PI / 2 });

  const bikeA = makeBike('#e18a3f');
  bikeA.position.set(-0.42, 0, 0.12);
  bikeA.rotation.set(0, 0.14, 0.11);
  g.add(bikeA);
  const bikeB = makeBike('#3c9b98');
  bikeB.position.set(0.52, 0, 0.16);
  bikeB.rotation.set(0, -0.16, -0.1);
  g.add(bikeB);
  // little toolbox on the ground
  add(g, RB(0.36, 0.23, 0.22, 0.03), stdMat('#b84c33', { rough: 0.7 }), -0.88, 0.12, 0.42);
  add(g, G.box(0.22, 0.025, 0.03), metal, -0.88, 0.25, 0.42);
  g.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return g;
}

// ---------------------------------------------------------------------------
// Board games table (chess + dominoes)
// ---------------------------------------------------------------------------
function checkerTexture() {
  const c = makeCanvas(512, 512, (ctx, w, h) => {
    const n = 8;
    const cell = w / n;
    ctx.fillStyle = '#e9d5ab';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        if ((x + y) % 2 === 0) {
          ctx.fillStyle = '#6d8a63';
        } else {
          ctx.fillStyle = '#efdfbd';
        }
        ctx.fillRect(x * cell, y * cell, cell, cell);
      }
    }
    ctx.strokeStyle = '#47362a';
    ctx.lineWidth = 18;
    ctx.strokeRect(9, 9, w - 18, h - 18);
    ctx.strokeStyle = '#c9a56a';
    ctx.lineWidth = 4;
    ctx.strokeRect(24, 24, w - 48, h - 48);
  });
  return cvTex(c);
}

export function buildBoardTable() {
  const g = new THREE.Group();
  g.name = 'board-table';
  const wood = woodMat('#785437');
  const woodDark = woodMat('#5e3f2c');
  const woodLight = woodMat('#a07a55');
  const ivory = stdMat('#f0e6cf', { rough: 0.5 });
  const dark = stdMat('#282726', { rough: 0.5 });

  // table
  add(g, RB(2.0, 0.085, 1.02, 0.025), wood, 0, 0.86, 0);
  add(g, RB(1.86, 0.12, 0.88, 0.025), woodDark, 0, 0.79, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(g, G.box(0.1, 0.77, 0.1), woodDark, sx * 0.8, 0.385, sz * 0.35);
  // benches
  for (const sz of [-1, 1]) {
    add(g, RB(1.82, 0.075, 0.32, 0.025), woodLight, 0, 0.48, sz * 0.86);
    for (const sx of [-1, 1]) add(g, G.box(0.09, 0.46, 0.27), woodDark, sx * 0.68, 0.23, sz * 0.86);
  }
  // chessboard top
  const boardMat = new THREE.MeshStandardMaterial({ map: checkerTexture(), roughness: 0.55 });
  const board = new THREE.Mesh(G.box(0.6, 0.035, 0.6), boardMat);
  board.position.set(-0.42, 0.92, 0.03);
  board.castShadow = true;
  board.receiveShadow = true;
  g.add(board);
  // chess pieces
  const pieceAt = (x, z, white = true, tall = 0.14) => {
    const m = white ? ivory : dark;
    const grp = new THREE.Group();
    grp.position.set(x, 0.94, z);
    g.add(grp);
    add(grp, G.cyl(0.035, 0.042, 0.025, 12), m, 0, 0.012, 0);
    add(grp, G.cyl(0.022, 0.034, tall * 0.55, 12), m, 0, 0.03 + tall * 0.27, 0);
    add(grp, G.cyl(0.034, 0.022, 0.03, 12), m, 0, 0.04 + tall * 0.55, 0);
    add(grp, G.sphere(0.032, 10, 8), m, 0, 0.06 + tall * 0.62, 0);
  };
  pieceAt(-0.57, -0.08, true, 0.16);
  pieceAt(-0.42, 0.03, true, 0.12);
  pieceAt(-0.27, -0.09, false, 0.17);
  pieceAt(-0.27, 0.17, false, 0.12);
  pieceAt(-0.57, 0.17, true, 0.09);

  // domino tiles
  const tiles = [
    [0.25, -0.16, 0],
    [0.42, -0.1, 0.35],
    [0.57, 0.04, 1.0],
    [0.47, 0.2, 1.36],
    [0.28, 0.24, 1.72],
  ];
  for (const [x, z, r] of tiles) {
    const tile = new THREE.Group();
    tile.position.set(x, 0.945, z);
    tile.rotation.y = r;
    g.add(tile);
    add(tile, RB(0.085, 0.034, 0.17, 0.018), ivory, 0, 0, 0);
    add(tile, G.box(0.088, 0.036, 0.008), dark, 0, 0, 0);
    for (let k = 0; k < 3; k++) {
      add(tile, G.cyl(0.014, 0.014, 0.011, 8), dark, -0.02, 0.019, -0.065 + k * 0.027);
      add(tile, G.cyl(0.014, 0.014, 0.011, 8), dark, 0.022, 0.019, 0.035 + k * 0.018);
    }
  }
  // enamel mug + teapot/lantern
  add(g, G.cyl(0.065, 0.055, 0.12, 14), stdMat('#e9e1cf', { rough: 0.5 }), 0.74, 0.96, -0.26);
  add(g, G.cyl(0.056, 0.056, 0.012, 14), stdMat('#5b3824', { rough: 0.3 }), 0.74, 1.024, -0.26);
  add(g, new THREE.TorusGeometry(0.045, 0.012, 6, 14), stdMat('#e9e1cf', { rough: 0.5 }), 0.83, 0.96, -0.26);
  // little warm lantern
  add(g, G.cyl(0.045, 0.05, 0.035, 10), stdMat('#2a2e2c', { rough: 0.5, metal: 0.4 }), 0.76, 0.93, 0.3);
  add(g, G.sphere(0.06, 12, 8), stdMat('#ffcf6e', { rough: 0.3, emissive: '#e69a3c', emissiveIntensity: 0.9 }), 0.76, 1.03, 0.3, { scale: [0.8, 1.25, 0.8] });
  add(g, G.cone(0.07, 0.05, 10), stdMat('#2a2e2c', { rough: 0.5, metal: 0.4 }), 0.76, 1.13, 0.3);
  add(g, new THREE.TorusGeometry(0.045, 0.009, 6, 14), stdMat('#2a2e2c', { rough: 0.5, metal: 0.4 }), 0.76, 1.19, 0.3);

  // striped awning with posts above the table
  const postMat = woodMat('#62452f');
  for (const sx of [-1, 1]) {
    add(g, G.cyl(0.045, 0.06, 2.5, 8), postMat, sx * 1.13, 1.25, 0.62);
    add(g, G.sphere(0.07, 8, 6), woodLight, sx * 1.13, 2.53, 0.62);
  }
  add(g, G.cyl(0.038, 0.038, 2.5, 8), woodDark, 0, 2.4, 0.62, { rz: Math.PI / 2 });
  const stripeCanvas = makeCanvas(512, 256, (ctx, w, h) => {
    const colors = ['#b94b36', '#f0e6cf', '#3f7765', '#f0e6cf'];
    for (let i = 0; i < 16; i++) {
      ctx.fillStyle = colors[i % colors.length];
      ctx.fillRect((i * w) / 16, 0, w / 16 + 1, h);
    }
    ctx.fillStyle = 'rgba(0,0,0,0.08)';
    for (let i = 0; i < 6; i++) ctx.fillRect(0, (i * h) / 6, w, 4);
  });
  const awningMat = new THREE.MeshStandardMaterial({ map: cvTex(stripeCanvas), roughness: 0.95, side: THREE.DoubleSide });
  const awning = new THREE.Mesh(G.box(2.56, 0.035, 1.65), awningMat);
  awning.position.set(0, 2.62, 0.04);
  awning.rotation.x = 0.25;
  awning.castShadow = true;
  awning.receiveShadow = true;
  g.add(awning);
  // scalloped valance at the front
  const valance = new THREE.Mesh(G.box(2.56, 0.2, 0.025), awningMat);
  valance.position.set(0, 2.4, 0.82);
  g.add(valance);
  // string lights along the front beam
  const bulbMat = new THREE.MeshStandardMaterial({ color: '#ffe2a0', emissive: '#f1b34d', emissiveIntensity: 1.2, roughness: 0.4 });
  for (let i = 0; i < 7; i++) {
    const x = -1.0 + i * 0.333;
    add(g, G.sphere(0.036, 10, 8), bulbMat, x, 2.3 - Math.sin((i / 6) * Math.PI) * 0.04, 0.68);
    add(g, G.cyl(0.012, 0.012, 0.05, 6), stdMat('#2b2b29', { rough: 0.6 }), x, 2.34, 0.68);
  }
  g.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return g;
}

// ---------------------------------------------------------------------------
// LEGO yard
// ---------------------------------------------------------------------------
export function makeLegoBrick(w, h, d, color, studsX = 2, studsZ = 2) {
  const g = new THREE.Group();
  const mat = stdMat(color, { rough: 0.32, metal: 0.02 });
  const matDark = stdMat(new THREE.Color(color).multiplyScalar(0.86), { rough: 0.36 });
  add(g, RB(w, h, d, 0.028, 2), mat, 0, 0, 0);
  add(g, G.box(w * 0.985, h * 0.16, d * 0.985), matDark, 0, -h * 0.42, 0);
  for (let ix = 0; ix < studsX; ix++) {
    for (let iz = 0; iz < studsZ; iz++) {
      const sx = studsX === 1 ? 0 : -w * 0.25 + (ix / (studsX - 1)) * w * 0.5;
      const sz = studsZ === 1 ? 0 : -d * 0.25 + (iz / (studsZ - 1)) * d * 0.5;
      add(g, G.cyl(w * 0.085 / Math.max(1, studsX * 0.65), w * 0.085 / Math.max(1, studsX * 0.65), 0.055, 12), mat, sx, h / 2 + 0.026, sz);
    }
  }
  return g;
}

export function buildLegoStation() {
  const g = new THREE.Group();
  g.name = 'lego-yard';
  const wood = woodMat('#87603f');
  const woodLight = woodMat('#b38a5d');
  const woodDark = woodMat('#64452f');
  // low play table
  add(g, RB(1.55, 0.075, 0.95, 0.025), wood, 0, 0.66, 0);
  add(g, RB(1.4, 0.1, 0.8, 0.025), woodDark, 0, 0.59, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(g, G.box(0.11, 0.56, 0.11), woodDark, sx * 0.62, 0.28, sz * 0.34);
  // yellow studded baseplate
  const plate = new THREE.Mesh(RB(1.25, 0.045, 0.74, 0.015), stdMat('#d9b33e', { rough: 0.32 }));
  plate.position.set(0, 0.705, 0);
  plate.castShadow = true;
  plate.receiveShadow = true;
  g.add(plate);
  const studGeo = G.cyl(0.034, 0.034, 0.032, 10);
  const studMat = stdMat('#e3be48', { rough: 0.32 });
  const studs = new THREE.InstancedMesh(studGeo, studMat, 10 * 6);
  const m4 = new THREE.Matrix4();
  let si = 0;
  for (let iz = 0; iz < 6; iz++) for (let ix = 0; ix < 10; ix++) {
    m4.makeTranslation(-0.54 + ix * 0.12, 0.743, -0.3 + iz * 0.12);
    studs.setMatrixAt(si++, m4);
  }
  studs.castShadow = true;
  g.add(studs);

  // a small brick-built dinosaur / tower
  const towerY = 0.75;
  const redBrick = makeLegoBrick(0.46, 0.16, 0.24, '#c83f32', 2, 2);
  redBrick.position.set(-0.22, towerY + 0.085, 0.02);
  g.add(redBrick);
  const blueBrick = makeLegoBrick(0.46, 0.16, 0.24, '#346da5', 2, 2);
  blueBrick.position.set(-0.22, towerY + 0.25, 0.02);
  blueBrick.rotation.y = 0.06;
  g.add(blueBrick);
  const yellowBrick = makeLegoBrick(0.3, 0.15, 0.24, '#e4b232', 2, 2);
  yellowBrick.position.set(-0.22, towerY + 0.41, 0.02);
  g.add(yellowBrick);
  const greenBrick = makeLegoBrick(0.28, 0.13, 0.2, '#529a55', 2, 2);
  greenBrick.position.set(0.28, towerY + 0.07, -0.14);
  greenBrick.rotation.y = -0.25;
  g.add(greenBrick);
  const orangeBrick = makeLegoBrick(0.3, 0.12, 0.18, '#df7e35', 2, 2);
  orangeBrick.position.set(0.2, towerY + 0.07, 0.17);
  orangeBrick.rotation.y = 0.45;
  g.add(orangeBrick);
  // a curious dino made of bricks (body, head, tail, legs)
  const dino = new THREE.Group();
  dino.position.set(0.22, towerY + 0.01, 0.0);
  g.add(dino);
  const b1 = makeLegoBrick(0.38, 0.13, 0.22, '#d84630', 2, 1);
  b1.position.set(0, 0.15, 0);
  dino.add(b1);
  const b2 = makeLegoBrick(0.25, 0.12, 0.21, '#f0c43e', 1, 1);
  b2.position.set(0.18, 0.29, 0);
  dino.add(b2);
  const b3 = makeLegoBrick(0.2, 0.11, 0.19, '#4c9655', 1, 1);
  b3.position.set(-0.2, 0.24, 0);
  b3.rotation.z = 0.3;
  dino.add(b3);
  for (const [x, z, col] of [[0.1, 0.11, '#346da5'], [0.1, -0.11, '#346da5'], [-0.12, 0.11, '#346da5'], [-0.12, -0.11, '#346da5']]) {
    const leg = makeLegoBrick(0.11, 0.1, 0.11, col, 1, 1);
    leg.position.set(x, 0.045, z);
    dino.add(leg);
  }
  // toy chest with bricks
  add(g, RB(0.6, 0.48, 0.5, 0.04), stdMat('#3f7c7b', { rough: 0.72 }), 1.24, 0.26, -0.08);
  add(g, RB(0.66, 0.08, 0.56, 0.03), stdMat('#2f5e5e', { rough: 0.72 }), 1.24, 0.54, -0.12, { rx: -0.3 });
  for (let i = 0; i < 5; i++) {
    const br = makeLegoBrick(0.22, 0.13, 0.18, ['#c83f32', '#e4b232', '#346da5', '#529a55', '#dc7b36'][i], 1, 1);
    br.position.set(1.07 + (i % 2) * 0.24, 0.58 + Math.floor(i / 2) * 0.1, -0.14 + (i % 3) * 0.1);
    br.rotation.y = i * 0.6;
    g.add(br);
  }
  g.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return g;
}

// ---------------------------------------------------------------------------
// Черепаший штаб
// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------
// ОКНО У ДОМА №7 — a six-pane window for the racket-launched stone game
// ---------------------------------------------------------------------------
export function buildWindowTarget() {
  const root = new THREE.Group();
  root.name = 'window-target';
  const frame = new THREE.Group();
  root.add(frame);

  const wallMat = stdMat('#8c5d3d', { rough: 0.88 });
  const wallDark = stdMat('#68442b', { rough: 0.9 });
  const trimMat = stdMat('#f2e7cd', { rough: 0.82 });
  const roofMat = stdMat('#4e6a65', { rough: 0.82 });
  const insideMat = stdMat('#1e2c2f', { rough: 0.95 });
  const stoneMat = stdMat('#999588', { rough: 0.95 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#a5d7e3',
    roughness: 0.16,
    metalness: 0.18,
    emissive: '#3e7e8b',
    emissiveIntensity: 0.22,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
  });
  const shineMat = new THREE.MeshBasicMaterial({
    color: '#f0fbff',
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
    toneMapped: false,
  });

  // the wooden wall section the window lives in
  add(frame, RB(2.86, 1.18, 0.24, 0.05, 3), wallMat, 0, 0.59, 0);
  add(frame, RB(0.5, 1.5, 0.24, 0.05, 3), wallMat, -1.175, 1.93, 0);
  add(frame, RB(0.5, 1.5, 0.24, 0.05, 3), wallMat, 1.175, 1.93, 0);
  add(frame, RB(2.86, 0.34, 0.24, 0.05, 3), wallMat, 0, 2.92, 0);
  for (const y of [0.23, 0.53, 0.83]) add(frame, G.box(2.74, 0.025, 0.012), wallDark, 0, y, 0.126);
  for (const x of [-1.31, -1.06, 1.06, 1.31]) add(frame, G.box(0.025, 1.4, 0.012), wallDark, x, 1.93, 0.126);
  add(frame, RB(3.05, 0.2, 0.36, 0.05, 2), stoneMat, 0, 0.1, 0.03);
  // dark interior behind the panes
  add(frame, G.box(1.9, 1.58, 0.08), insideMat, 0, 1.86, -0.07);
  add(frame, G.box(1.6, 0.055, 0.035), wallDark, 0, 1.55, -0.025);
  // carved white casing and sill
  add(frame, RB(2.26, 0.16, 0.26, 0.05, 2), trimMat, 0, 2.74, 0.13);
  add(frame, RB(2.44, 0.15, 0.38, 0.055, 2), trimMat, 0, 1.02, 0.18);
  add(frame, RB(0.16, 1.66, 0.26, 0.045, 2), trimMat, -1.05, 1.86, 0.13);
  add(frame, RB(0.16, 1.66, 0.26, 0.045, 2), trimMat, 1.05, 1.86, 0.13);
  // little rounded rosettes on the casing corners
  for (const sx of [-1, 1]) {
    add(frame, G.sphere(0.062, 12, 8), trimMat, sx * 1.05, 2.74, 0.265, { scale: [1, 1, 0.55] });
    add(frame, G.sphere(0.032, 10, 7), wallDark, sx * 1.05, 2.74, 0.297, { scale: [1, 1, 0.45] });
  }
  // muntins over the glass: one vertical bar, two horizontal bars
  add(frame, RB(0.075, 1.58, 0.12, 0.025, 2), trimMat, 0, 1.86, 0.14);
  add(frame, RB(1.88, 0.075, 0.12, 0.025, 2), trimMat, 0, 1.5875, 0.14);
  add(frame, RB(1.88, 0.075, 0.12, 0.025, 2), trimMat, 0, 2.1325, 0.14);
  // roof eave and ridge trim
  add(frame, RB(3.18, 0.085, 0.62, 0.035, 2), roofMat, 0, 3.16, 0.14, { rx: 0.22 });
  add(frame, RB(3.22, 0.07, 0.22, 0.025, 2), roofMat, 0, 3.09, 0.015);

  const titlePlate = labelPlane('ОКНО № 7', { w: 1.36, h: 0.31, bg: '#f6ebcf', fg: '#8e3c2d', size: [640, 150], weight: 900 });
  titlePlate.position.set(0, 2.95, 0.128);
  frame.add(titlePlate);
  const goalPlate = labelPlane('ЦЕЛЬ · 6 СТЁКОЛ', { w: 1.56, h: 0.26, bg: '#e9c860', fg: '#36452f', size: [700, 120], weight: 800 });
  goalPlate.position.set(0, 0.62, 0.128);
  frame.add(goalPlate);

  // six independent glass panes — each can be knocked out on its own
  const paneW = 0.8745;
  const paneH = 0.45;
  const paneGeo = RB(paneW, paneH, 0.02, 0.012, 2);
  const shineGeo = G.plane(0.46, 0.04);
  const paneDefs = [];
  const rows = [1.315, 1.86, 2.405];
  const cols = [-0.48375, 0.48375];
  let index = 0;
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 2; col++) {
      const x = cols[col];
      const y = rows[row];
      const pane = new THREE.Mesh(paneGeo, glassMat);
      pane.position.set(x, y, 0.095);
      pane.renderOrder = 2;
      pane.castShadow = false;
      pane.receiveShadow = false;
      const shine = new THREE.Mesh(shineGeo, shineMat);
      shine.position.set(-0.08, 0.06, 0.014);
      shine.rotation.z = 0.62;
      pane.add(shine);
      root.add(pane);
      paneDefs.push({ index, row, col, x, y, w: paneW, h: paneH, z: 0.095, mesh: pane, intact: true });
      index++;
    }
  }

  root.userData = { frame, panes: paneDefs, glassMat, paneGeo };
  return root;
}

// ---------------------------------------------------------------------------
// Саша загорает — an adult neighbour sunbathing in the garden of house #10
// ---------------------------------------------------------------------------
export function buildSashaScene() {
  const g = new THREE.Group();
  g.name = 'sasha-lounger';
  const woodMat = stdMat('#9b6b43', { rough: 0.88 });
  const woodDark = stdMat('#6d482d', { rough: 0.9 });
  const clothCream = stdMat('#f1e4c9', { rough: 0.92 });
  const clothTeal = stdMat('#3b8b82', { rough: 0.9 });
  const clothCoral = stdMat('#d96a50', { rough: 0.92 });
  const skin = stdMat('#d59b74', { rough: 0.86 });
  const skinShade = stdMat('#c58963', { rough: 0.88 });
  const suit = stdMat('#236f6c', { rough: 0.8 });
  const suitLight = stdMat('#f3e6cb', { rough: 0.82 });
  const hairMat = stdMat('#8c5a33', { rough: 0.9 });
  const straw = stdMat('#e5c16f', { rough: 0.88 });
  const ribbon = stdMat('#d6523b', { rough: 0.8 });
  const ink = stdMat('#262321', { rough: 0.65 });
  const lensMat = stdMat('#2b3638', { rough: 0.22, metal: 0.15 });
  const frameWhite = stdMat('#f6eedc', { rough: 0.55 });
  const paper = stdMat('#f5ecd8', { rough: 0.9 });
  const coverCoral = stdMat('#d96549', { rough: 0.86 });
  const coverTeal = stdMat('#2d7b78', { rough: 0.86 });
  const lemon = new THREE.MeshStandardMaterial({ color: '#f5d56f', roughness: 0.28, transparent: true, opacity: 0.82 });
  const parasolCream = stdMat('#f3e9d1', { rough: 0.9 });
  const parasolCoral = stdMat('#d76a4d', { rough: 0.88 });
  const greenHose = stdMat('#3f8b55', { rough: 0.66 });
  const brass = stdMat('#d7b45c', { rough: 0.35, metal: 0.55 });

  // ---- wooden sun lounger ------------------------------------------------
  add(g, RB(.74, .065, .96, .035, 2), clothCream, 0, .455, .44);
  for (const x of [-.27, -.09, .09, .27]) add(g, RB(.11, .012, .92, .012, 2), clothTeal, x, .495, .44);
  const backG = new THREE.Group();
  backG.position.set(0, .80, -.65);
  backG.rotation.x = .86;
  g.add(backG);
  add(backG, RB(.74, .065, 1.06, .035, 2), clothCream, 0, 0, 0);
  for (const x of [-.27, -.09, .09, .27]) add(backG, RB(.11, .012, 1.0, .012, 2), clothTeal, x, .039, 0);
  // wooden frame and legs
  for (const x of [-.4, .4]) {
    add(g, RB(.06, .075, 2.1, .025, 2), woodMat, x, .35, -.06);
    add(g, RB(.06, .06, .08, .02, 2), woodMat, x, .54, -1.14);
    add(g, RB(.06, .06, .08, .02, 2), woodMat, x, .54, -.54);
    add(g, RB(.06, .06, .08, .02, 2), woodMat, x, .54, .82);
    add(g, RB(.06, .06, .08, .02, 2), woodMat, x, .54, 1.33);
    add(g, RB(.065, .065, 1.12, .02, 2), woodMat, x, .80, -.65, { rx: .86 });
  }
  for (const z of [-.84, -.08, .86, 1.3]) {
    for (const x of [-.34, .34]) add(g, RB(.07, .32, .07, .025, 2), woodDark, x, .17, z);
  }
  add(g, RB(.88, .06, .06, .025, 2), woodDark, 0, .39, -.86);
  add(g, RB(.88, .06, .06, .025, 2), woodDark, 0, .39, 1.32);
  // a rolled towel at the foot end
  add(g, G.cyl(.075, .075, .62, 16), clothCoral, 0, .55, 1.22, { rz: Math.PI / 2 });

  // ---- Sasha, reclining on the backrest, reading a magazine ---------------
  const sasha = new THREE.Group();
  sasha.name = 'sasha';
  sasha.position.set(0, .63, -.38);
  sasha.rotation.x = -.70;
  g.add(sasha);
  const Y = new THREE.Vector3(0, 1, 0);
  const limb = (parent, mat, a, b, r = .075, seg = 10) => {
    const va = new THREE.Vector3(...a);
    const vb = new THREE.Vector3(...b);
    const dir = vb.clone().sub(va);
    const len = dir.length();
    const m = new THREE.Mesh(G.cyl(r * .9, r, len, seg), mat);
    m.position.copy(va).add(vb).multiplyScalar(.5);
    m.quaternion.setFromUnitVectors(Y, dir.normalize());
    parent.add(m);
    return m;
  };
  // torso in a modest retro one-piece swimsuit
  add(sasha, RB(.42, .58, .275, .135, 3), suit, 0, .27, 0);
  add(sasha, RB(.428, .055, .285, .027, 2), suitLight, 0, .035, 0);
  add(sasha, RB(.045, .52, .285, .02, 2), suitLight, -.145, .27, .006);
  add(sasha, RB(.045, .52, .285, .02, 2), suitLight, .145, .27, .006);
  add(sasha, G.sphere(.3, 16, 10), suit, 0, .53, 0, { scale: [1.05, .5, .72] });
  add(sasha, G.cyl(.075, .09, .15, 12), skin, 0, .61, .0);
  // head
  add(sasha, G.sphere(.19, 20, 14), skin, 0, .81, .005, { scale: [1, 1.12, 1] });
  add(sasha, G.sphere(.212, 20, 14), hairMat, 0, .848, -.035, { scale: [1.0, .9, 1.0] });
  add(sasha, G.sphere(.17, 16, 10), hairMat, 0, .66, -.09, { scale: [1.25, .8, .62] });
  add(sasha, G.sphere(.06, 10, 8), hairMat, .15, .68, .03, { scale: [.7, 1.4, .8] });
  add(sasha, G.sphere(.06, 10, 8), hairMat, -.15, .68, .03, { scale: [.7, 1.4, .8] });
  // sun hat with a coral ribbon
  const hat = new THREE.Group();
  hat.position.set(0, .95, .005);
  hat.rotation.x = .12;
  sasha.add(hat);
  add(hat, G.cyl(.39, .41, .035, 28), straw, 0, 0, 0);
  add(hat, G.cyl(.19, .225, .17, 22), straw, 0, .095, 0);
  add(hat, G.cyl(.229, .23, .045, 22), ribbon, 0, .035, 0);
  add(hat, G.sphere(.04, 10, 8), ribbon, .17, .03, .16);
  // sunglasses and a small smile
  for (const sx of [-1, 1]) {
    add(sasha, RB(.112, .07, .03, .028, 2), lensMat, sx * .074, .825, .182);
    add(sasha, RB(.126, .08, .022, .03, 2), frameWhite, sx * .074, .825, .172);
    add(sasha, RB(.13, .023, .025, .01, 2), frameWhite, sx * .075, .867, .176);
  }
  add(sasha, RB(.055, .018, .025, .008, 2), frameWhite, 0, .835, .18);
  add(sasha, G.sphere(.03, 10, 8), skinShade, 0, .765, .18, { scale: [.8, 1, .8] });
  add(sasha, RB(.085, .016, .02, .007, 2), stdMat('#9d4b41', { rough: 0.8 }), 0, .727, .175);
  // arms holding the magazine
  limb(sasha, skin, [-.235, .47, 0], [-.34, .23, .07], .075);
  limb(sasha, skin, [-.34, .23, .07], [-.19, .15, .22], .062);
  limb(sasha, skin, [.235, .47, 0], [.34, .23, .07], .075);
  limb(sasha, skin, [.34, .23, .07], [.19, .15, .22], .062);
  for (const sx of [-1, 1]) add(sasha, G.sphere(.07, 10, 8), skin, sx * .18, .14, .235, { scale: [1.0, .7, 1.05] });
  // magazine with a colourful cover
  const mag = new THREE.Group();
  mag.position.set(0, .3, .2);
  mag.rotation.x = .24;
  sasha.add(mag);
  add(mag, RB(.35, .44, .022, .012, 2), paper, 0, 0, 0);
  add(mag, RB(.29, .115, .012, .01, 2), coverCoral, 0, .135, .017);
  add(mag, RB(.29, .15, .012, .01, 2), coverTeal, 0, -.045, .017);
  add(mag, G.sphere(.065, 12, 8), stdMat('#f0c55a', { rough: .8 }), -.065, .135, .026, { scale: [1, 1, .2] });
  add(mag, RB(.19, .03, .012, .01, 2), paper, 0, .025, .025);
  add(mag, RB(.15, .025, .012, .01, 2), paper, -.02, -.02, .025);
  // pelvis, swimsuit bottom and bare legs stretched along the seat
  add(sasha, RB(.43, .26, .3, .125, 3), suit, 0, .02, -.02);
  const legs = new THREE.Group();
  g.add(legs);
  // one leg straight along the lounger, the other with a relaxed bent knee
  limb(legs, skin, [-.13, .64, -.23], [-.15, .59, .26], .098);
  limb(legs, skin, [-.15, .59, .26], [-.165, .57, .78], .076);
  add(legs, RB(.145, .09, .24, .045, 3), skin, -.165, .565, .87);
  limb(legs, skin, [.13, .65, -.24], [.18, .64, .18], .098);
  limb(legs, skin, [.18, .64, .18], [.24, .76, .62], .076);
  add(legs, RB(.145, .095, .23, .045, 3), skin, .25, .77, .71);
  add(legs, RB(.46, .24, .3, .12, 3), suit, 0, .625, -.25);
  // a bright pareo edge tucked under her, purely as a beach accessory
  add(g, RB(.5, .02, .55, .01, 2), clothCoral, .02, .61, .27, { rz: .04 });

  // ---- parasol and little garden table ------------------------------------
  const parasol = new THREE.Group();
  parasol.position.set(.95, 0, -.55);
  g.add(parasol);
  add(parasol, G.cyl(.035, .045, 2.55, 10), woodDark, 0, 1.275, 0);
  const canopy = new THREE.Group();
  canopy.position.set(0, 2.48, 0);
  canopy.rotation.z = -.12;
  parasol.add(canopy);
  add(canopy, G.cone(1.1, .32, 16), parasolCoral, 0, .08, 0);
  add(canopy, G.cone(1.115, .028, 16), parasolCream, 0, -.047, 0);
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    add(canopy, RB(.06, .028, 1.06, .018, 1), parasolCream, Math.cos(a) * .55, -.105, Math.sin(a) * .55, { ry: -a + Math.PI / 2, rx: .2 });
  }
  add(canopy, G.sphere(.06, 10, 8), woodDark, 0, .27, 0);
  // little round table with lemonade and sunscreen
  add(parasol, RB(.5, .055, .5, .05, 3), woodMat, -.22, .42, -.56);
  add(parasol, G.cyl(.045, .06, .42, 10), woodDark, -.22, .21, -.56);
  add(parasol, G.cyl(.065, .075, .018, 16), woodDark, -.22, .04, -.56);
  add(parasol, G.cyl(.045, .038, .12, 16), lemon, -.12, .51, -.55);
  add(parasol, G.cyl(.038, .04, .012, 16), suitLight, -.12, .572, -.55);
  add(parasol, G.cyl(.012, .012, .14, 6), ribbon, -.10, .64, -.55, { rz: -.2 });
  add(parasol, G.cyl(.032, .04, .11, 12), stdMat('#e98b3a', { rough: .55 }), -.31, .50, -.65);
  add(parasol, G.cyl(.022, .024, .035, 12), suitLight, -.31, .57, -.65);
  // flip-flops and a green garden hose resting at the frame
  for (const sx of [-1, 1]) {
    add(g, RB(.105, .025, .25, .035, 3), ribbon, sx * .13, .03, 1.48, { ry: sx * .08 });
    add(g, RB(.025, .035, .16, .012, 2), suitLight, sx * .13, .055, 1.45, { ry: sx * .08 });
  }
  const hose = new THREE.Mesh(new THREE.TorusGeometry(.22, .024, 7, 24), greenHose);
  hose.position.set(.62, .035, 1.25);
  hose.rotation.x = Math.PI / 2;
  g.add(hose);
  add(g, G.cyl(.024, .024, .7, 7), greenHose, .82, .035, 1.41, { rz: Math.PI / 2, ry: .12 });
  add(g, G.cyl(.028, .028, .18, 8), brass, .5, .18, 1.42);

  g.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  sasha.userData.isSasha = true;
  // things that need to be animated
  g.userData = { sasha, legs, mag, hat, parasol, canopy, sofaBack: backG, skin, suit };
  return g;
}

// ---------------------------------------------------------------------------
// Гопники у Дома культуры — a tracksuit crew with removable slippers
// ---------------------------------------------------------------------------
function makeGopnikSlipper(def) {
  const g = new THREE.Group();
  const base = stdMat(def.slipper, { rough: 0.62 });
  const soleMat = stdMat('#262421', { rough: 0.8 });
  const strap = stdMat(def.slipperStrap || '#f3e7cd', { rough: 0.7 });
  add(g, RB(.265, .065, .43, .05, 2), base, 0, .062, .075);
  add(g, RB(.272, .025, .44, .02, 2), soleMat, 0, .026, .075);
  add(g, RB(.055, .046, .2, .024, 2), strap, .07, .112, .01, { ry: -.42 });
  add(g, RB(.055, .046, .2, .024, 2), strap, -.07, .112, .01, { ry: .42 });
  add(g, G.sphere(.035, 8, 6), strap, 0, .12, .115, { scale: [1, .6, 1.4] });
  return g;
}

function makeGopnikModel(def) {
  const g = new THREE.Group();
  g.name = `gopnik-${def.id}`;
  const rig = new THREE.Group();
  g.add(rig);
  const suit = stdMat(def.suit, { rough: 0.86 });
  const suitDark = stdMat(def.suitDark, { rough: 0.9 });
  const stripe = stdMat('#f0e9d8', { rough: 0.8 });
  const skin = stdMat(def.skin || '#d3a17c', { rough: 0.78 });
  const skinDark = stdMat('#b68563', { rough: 0.82 });
  const hair = stdMat(def.hair || '#30241d', { rough: 0.92 });
  const dark = stdMat('#1e2021', { rough: 0.68 });
  const white = stdMat('#f4eedf', { rough: 0.66 });
  const gold = stdMat('#dfb64e', { rough: 0.32, metal: 0.5 });
  const capMat = stdMat(def.cap || '#2b2c2d', { rough: 0.86 });

  // trousers with the obligatory white side stripes
  add(rig, RB(.5, .25, .31, .1), suit, 0, .89, 0);
  for (const s of [-1, 1]) {
    add(rig, RB(.215, .7, .245, .08), suit, s * .135, .53, 0);
    add(rig, RB(.026, .64, .025, .01), stripe, s * .247, .53, .01);
    add(rig, RB(.22, .075, .25, .03), suitDark, s * .135, .2, 0);
    add(rig, RB(.18, .14, .25, .055), white, s * .135, .095, .025);
  }

  // torso, jacket details and arms
  const torso = new THREE.Group();
  torso.position.y = .9;
  rig.add(torso);
  add(torso, RB(.53, .64, .32, .13, 3), suit, 0, .32, 0);
  add(torso, RB(.54, .075, .335, .035, 2), suitDark, 0, .035, 0);
  add(torso, RB(.3, .085, .29, .04), suitDark, 0, .655, 0);
  add(torso, G.box(.028, .58, .016), stripe, 0, .32, .168);
  add(torso, RB(.028, .58, .03, .01), stripe, -.25, .32, .02);
  add(torso, RB(.028, .58, .03, .01), stripe, .25, .32, .02);
  if (def.chain) add(torso, G.torus(.155, .016, 6, 22), gold, 0, .565, .135, { scale: [1, .72, 1] });
  const armGroup = (s) => {
    const grp = new THREE.Group();
    grp.position.set(s * .335, .585, 0);
    torso.add(grp);
    add(grp, RB(.17, .56, .21, .08), suit, 0, -.26, 0);
    add(grp, RB(.026, .45, .035, .01), stripe, s * .09, -.26, .055);
    add(grp, RB(.175, .075, .22, .03), suitDark, 0, -.55, 0);
    add(grp, G.sphere(.09, 12, 9), skin, 0, -.62, 0, { scale: [.92, 1.05, 1.0] });
    return grp;
  };
  const armL = armGroup(-1);
  const armR = armGroup(1);
  armL.rotation.z = -.1;
  armR.rotation.z = .1;

  // head, face and headwear
  const head = new THREE.Group();
  head.position.set(0, .68, 0);
  torso.add(head);
  add(head, G.cyl(.08, .09, .14, 12), skin, 0, .07, 0);
  add(head, G.sphere(.195, 20, 14), skin, 0, .28, 0, { scale: [.95, 1.08, 1] });
  for (const s of [-1, 1]) {
    add(head, G.sphere(.055, 10, 8), skin, s * .185, .275, 0, { scale: [.55, 1, .8] });
    add(head, G.sphere(.022, 8, 6), dark, s * .073, .315, .178, { scale: [1, 1.15, .6] });
    add(head, RB(.09, .022, .03, .01), hair, s * .075, .36, .178, { rz: -s * .13 });
    add(head, G.sphere(.07, 10, 8), hair, s * .177, .335, -.03, { scale: [.42, 1.2, .9] });
  }
  add(head, G.sphere(.05, 10, 8), skinDark, 0, .245, .185, { scale: [.85, .95, 1] });
  add(head, RB(.11, .018, .028, .008), stdMat('#673c31', { rough: 0.8 }), 0, .188, .18);
  if (def.mustache) add(head, RB(.165, .036, .036, .012), hair, 0, .225, .188);
  if (def.goldTooth) add(head, RB(.028, .028, .02, .008), gold, .03, .188, .201);
  if (def.hat === 'flat') {
    add(head, RB(.43, .15, .42, .1, 3), capMat, 0, .435, -.01);
    add(head, RB(.41, .04, .34, .03, 2), capMat, 0, .458, .145, { rx: .09 });
    add(head, G.sphere(.032, 8, 6), dark, 0, .513, -.01);
  } else if (def.hat === 'cap') {
    add(head, G.sphere(.21, 18, 10), capMat, 0, .36, -.01, { scale: [1, .74, 1.04] });
    add(head, RB(.36, .035, .26, .03, 2), capMat, 0, .385, .19, { rx: .1 });
    add(head, G.sphere(.028, 8, 6), dark, 0, .49, -.01);
  } else {
    add(head, G.sphere(.212, 18, 12), hair, 0, .355, -.02, { scale: [.98, .8, 1.0] });
  }

  g.scale.set(def.width || 1, def.height || 1, def.width || 1);
  g.userData = { rig, torso, head, armL, armR };
  return g;
}

export function buildGopnikCrew() {
  const crew = new THREE.Group();
  crew.name = 'gopnik-crew';
  const defs = [
    {
      id: 'vitek', name: 'Витёк', suit: '#28576a', suitDark: '#1c3f4e', cap: '#1c252b', hat: 'cap',
      hair: '#3a2a21', slipper: '#2d5b75', slipperStrap: '#e7dbbf', height: 1.06, width: .92,
      home: new THREE.Vector3(-1.22, 0, .08), homeRotY: .08, defeated: new THREE.Vector3(-1.72, 0, -.6), defeatedRotY: .38,
    },
    {
      id: 'lyokha', name: 'Лёха', suit: '#2c2e33', suitDark: '#1f2024', cap: '#2a3c35', hat: 'flat',
      hair: '#593a25', slipper: '#333538', slipperStrap: '#f0e4cc', height: .94, width: 1.08,
      home: new THREE.Vector3(1.22, 0, .04), homeRotY: -.07, defeated: new THREE.Vector3(1.68, 0, -.52), defeatedRotY: -.34,
    },
    {
      id: 'tolyan', name: 'Толян', suit: '#7c2d3f', suitDark: '#5a1f2c', cap: '#282627', hat: 'flat',
      hair: '#2f221b', slipper: '#b33f34', slipperStrap: '#f1e2c8', height: 1.0, width: 1.03,
      mustache: true, goldTooth: true, chain: true,
      home: new THREE.Vector3(.08, 0, -.38), homeRotY: 0, defeated: new THREE.Vector3(.06, 0, -.72), defeatedRotY: 0,
    },
  ];
  const members = [];
  const slipperRest = [
    [[-1.13, .07, .95], .62], [[-.73, .07, 1.18], -.3],
    [[.97, .07, 1.02], .4], [[1.35, .07, .84], 1.0],
    [[-.24, .07, 1.28], -.2], [[.38, .07, 1.02], .5],
  ];
  defs.forEach((def, i) => {
    const root = makeGopnikModel(def);
    root.position.copy(def.home);
    root.rotation.y = def.homeRotY;
    crew.add(root);
    const slipperL = makeGopnikSlipper(def);
    slipperL.position.set(-.135, 0, .045);
    root.add(slipperL);
    const slipperR = makeGopnikSlipper(def);
    slipperR.position.set(.135, 0, .045);
    root.add(slipperR);
    const loose = [];
    for (let s = 0; s < 2; s++) {
      const l = makeGopnikSlipper(def);
      l.scale.copy(root.scale);
      l.position.set(slipperRest[i * 2 + s][0][0], slipperRest[i * 2 + s][0][1], slipperRest[i * 2 + s][0][2]);
      l.rotation.y = slipperRest[i * 2 + s][1];
      l.visible = false;
      crew.add(l);
      loose.push(l);
    }
    const member = {
      def, name: def.name, index: i, root, rig: root.userData.rig, head: root.userData.head,
      armL: root.userData.armL, armR: root.userData.armR, slipperL, slipperR, loose,
      home: def.home.clone(), homeRotY: def.homeRotY,
      defeatedPos: def.defeated.clone(), defeatedRotY: def.defeatedRotY, defeated: false,
    };
    loose.forEach((l, s) => {
      l.userData.homePosition = l.position.clone();
      l.userData.homeRotY = l.rotation.y;
    });
    members.push(member);
  });

  // sunflower-seed shells and a portable radio complete the picture
  const seedParts = [];
  const seedRng = mulberry32(9292);
  for (let i = 0; i < 30; i++) {
    seedParts.push(piece(G.sphere(.032, 6, 4), range(seedRng, -1.5, 1.5), .029, range(seedRng, .55, 1.55), 0, range(seedRng, 0, 3.1), 0, 1.35, .25, .55));
  }
  crew.add(mergedMesh(seedParts, stdMat('#4e4135', { rough: 0.95 }), { cast: false, receive: false }));
  const radio = new THREE.Group();
  radio.position.set(1.95, 0, -1.05);
  radio.rotation.y = -.35;
  crew.add(radio);
  add(radio, RB(.48, .22, .24, .045, 2), stdMat('#31383a', { rough: 0.58 }), 0, .19, 0);
  add(radio, G.cyl(.085, .085, .035, 16), stdMat('#161a1b', { rough: 0.5 }), -.12, .19, .13, { rx: Math.PI / 2 });
  add(radio, G.cyl(.05, .05, .035, 14), stdMat('#b9b9ab', { rough: 0.45 }), .12, .19, .13, { rx: Math.PI / 2 });
  add(radio, RB(.06, .035, .03, .01, 2), stdMat('#d3b256', { rough: 0.5 }), .11, .26, .13);
  add(radio, G.box(.35, .025, .045), stdMat('#3b3e40', { rough: 0.5, metal: 0.4 }), 0, .32, 0);
  add(radio, G.cyl(.014, .014, .38, 6), stdMat('#a9b0a9', { rough: 0.42, metal: 0.5 }), .17, .45, -.04, { rz: -.45 });
  radio.add(add(radio, G.cyl(.016, .016, .032, 8), stdMat('#302e2b', { rough: 0.8 }), 0, .33, .05));
  radio.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });

  crew.userData = { members };
  return crew;
}

// ---------------------------------------------------------------------------
// Дядя Вася — the neighbourhood glass-recycling man and his cart
// ---------------------------------------------------------------------------
export function buildUncleVasya() {
  const g = new THREE.Group();
  g.name = 'uncle-vasya';
  const rig = new THREE.Group();
  g.add(rig);
  const shirt = stdMat('#6e865b', { rough: 0.88 });
  const shirtDark = stdMat('#506643', { rough: 0.9 });
  const vest = stdMat('#4d4a41', { rough: 0.9 });
  const vestDark = stdMat('#39372f', { rough: 0.92 });
  const pants = stdMat('#4c5356', { rough: 0.9 });
  const boot = stdMat('#2c2b28', { rough: 0.82 });
  const skin = stdMat('#d3a07c', { rough: 0.8 });
  const skinDark = stdMat('#b78361', { rough: 0.84 });
  const hair = stdMat('#b9b4a7', { rough: 0.94 });
  const cap = stdMat('#6c6b62', { rough: 0.9 });
  const white = stdMat('#f1e8d3', { rough: 0.72 });
  const brass = stdMat('#d2ae58', { rough: 0.4, metal: 0.45 });
  const ink = stdMat('#272320', { rough: 0.68 });

  add(rig, RB(.56, .27, .36, .12), pants, 0, .86, 0);
  for (const s of [-1, 1]) {
    add(rig, RB(.245, .61, .27, .09), pants, s * .15, .5, 0);
    add(rig, RB(.27, .22, .38, .08, 3), boot, s * .15, .115, .045);
    add(rig, RB(.275, .055, .39, .025, 2), stdMat('#1f1e1c', { rough: 0.86 }), s * .15, .025, .045);
  }

  // plaid shirt, waistcoat and a comfortable belly
  const torso = new THREE.Group();
  torso.position.y = .87;
  rig.add(torso);
  add(torso, G.sphere(.27, 16, 11), shirt, 0, .27, .035, { scale: [1.06, .92, .62] });
  add(torso, RB(.64, .67, .4, .16, 3), shirt, 0, .31, 0);
  for (const x of [-.2, 0, .2]) add(torso, RB(.028, .6, .02, .01), shirtDark, x, .32, .201);
  for (const y of [.15, .36, .57]) add(torso, G.box(.6, .025, .018), shirtDark, 0, y, .202);
  add(torso, RB(.235, .61, .065, .045, 2), vest, -.19, .32, .197);
  add(torso, RB(.235, .61, .065, .045, 2), vest, .19, .32, .197);
  add(torso, RB(.65, .09, .41, .04, 2), vestDark, 0, .035, 0);
  add(torso, RB(.3, .09, .31, .04, 2), shirtDark, 0, .66, 0);
  for (const y of [.16, .28, .4, .52]) add(torso, G.sphere(.025, 8, 6), brass, .045, y, .233);
  add(torso, RB(.17, .11, .035, .02, 2), vestDark, .16, .23, .233);
  add(torso, RB(.17, .11, .035, .02, 2), vestDark, -.18, .44, .233);

  const armGroup = (s) => {
    const grp = new THREE.Group();
    grp.position.set(s * .385, .58, 0);
    torso.add(grp);
    add(grp, RB(.21, .56, .25, .09), shirt, 0, -.26, 0);
    add(grp, RB(.215, .07, .255, .03), shirtDark, 0, -.53, 0);
    add(grp, G.sphere(.095, 12, 9), skin, 0, -.615, 0, { scale: [.92, 1.04, 1.0] });
    return grp;
  };
  const armL = armGroup(-1);
  const armR = armGroup(1);
  armL.rotation.z = -.12;
  armR.rotation.z = .12;

  const head = new THREE.Group();
  head.position.set(0, .68, 0);
  torso.add(head);
  add(head, G.cyl(.09, .105, .15, 12), skin, 0, .06, 0);
  add(head, G.sphere(.205, 20, 14), skin, 0, .295, 0, { scale: [1, 1.05, 1] });
  for (const s of [-1, 1]) {
    add(head, G.sphere(.06, 10, 8), skin, s * .196, .29, 0, { scale: [.5, 1, .8] });
    add(head, G.sphere(.07, 12, 9), hair, s * .175, .37, -.03, { scale: [.6, .9, 1.05] });
    add(head, G.sphere(.025, 8, 6), ink, s * .078, .325, .186, { scale: [1, 1.15, .6] });
    add(head, RB(.11, .03, .035, .012), hair, s * .083, .38, .185, { rz: -s * .18 });
  }
  add(head, G.sphere(.058, 12, 9), skinDark, 0, .275, .195, { scale: [.9, 1, 1.0] });
  // the famous grey moustache
  add(head, RB(.19, .055, .065, .025, 2), hair, -.065, .222, .19, { rz: .16 });
  add(head, RB(.19, .055, .065, .025, 2), hair, .065, .222, .19, { rz: -.16 });
  add(head, RB(.12, .02, .03, .009), stdMat('#7d4d41', { rough: 0.8 }), 0, .165, .188);
  add(head, G.sphere(.035, 8, 6), white, .05, .168, .2);
  // grey flat cap
  add(head, RB(.455, .155, .44, .105, 3), cap, 0, .45, -.01);
  add(head, RB(.43, .04, .35, .03, 2), cap, 0, .476, .15, { rx: .09 });
  add(head, G.sphere(.032, 8, 6), ink, 0, .532, -.01);
  for (const y of [.495, .515]) add(head, RB(.34, .012, .012, .005), stdMat('#4e4d46', { rough: .9 }), 0, y, .175);

  g.scale.set(1.02, .97, 1.02);
  g.userData = { rig, torso, head, armL, armR };
  return g;
}

export function buildBottleCart() {
  const g = new THREE.Group();
  g.name = 'bottle-cart';
  const wood = stdMat('#8e633e', { rough: 0.88 });
  const woodDark = stdMat('#65452d', { rough: 0.9 });
  const iron = stdMat('#3c4242', { rough: 0.55, metal: 0.45 });
  const tire = stdMat('#242728', { rough: 0.9 });
  const brass = stdMat('#d3ad58', { rough: 0.36, metal: 0.5 });
  const burlap = stdMat('#c4ae83', { rough: 0.95 });
  const glassGreen = stdMat('#4d8a54', { rough: 0.17, transparent: true, opacity: 0.86 });
  const glassBrown = stdMat('#8b5a2d', { rough: 0.17, transparent: true, opacity: 0.86 });
  const glassBlue = stdMat('#7ba6a8', { rough: 0.15, transparent: true, opacity: 0.78 });
  const pink = stdMat('#efa5b5', { rough: 0.65 });
  const dark = stdMat('#2b2723', { rough: 0.8 });

  // cart body on two big wheels
  add(g, RB(1.08, .37, .68, .055, 3), wood, 0, .62, 0);
  for (const y of [.58, .66]) add(g, G.box(1.04, .025, .69), woodDark, 0, y, .002);
  for (const s of [-1, 1]) {
    const wheel = new THREE.Group();
    wheel.position.set(s * .6, .36, .04);
    g.add(wheel);
    add(wheel, G.cyl(.36, .36, .095, 22), tire, 0, 0, 0, { rz: Math.PI / 2 });
    add(wheel, G.cyl(.26, .26, .105, 18), woodDark, 0, 0, 0, { rz: Math.PI / 2 });
    add(wheel, G.cyl(.07, .07, .12, 12), brass, 0, 0, 0, { rz: Math.PI / 2 });
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI;
      add(wheel, G.box(.02, .5, .025), woodDark, -s * .06, 0, 0, { rx: a });
    }
  }
  add(g, RB(.06, .5, .06, .025), woodDark, -.5, .32, -.26, { rx: -.15 });
  add(g, RB(.06, .5, .06, .025), woodDark, .5, .32, -.26, { rx: -.15 });
  add(g, RB(.95, .05, .06, .025), iron, 0, .16, 0);
  // handle at the rear (away from the street)
  for (const x of [-.4, .4]) add(g, RB(.055, .7, .055, .02), woodDark, x, 1.0, -.37, { rx: -.35 });
  add(g, RB(.88, .055, .055, .02), woodDark, 0, 1.33, -.48);

  // crates full of empty bottles on the cart
  const crate = (cx, cy, cz, w, d) => {
    add(g, RB(w, .045, d, .02, 2), wood, cx, cy, cz);
    for (const s of [-1, 1]) {
      add(g, RB(w, .22, .035, .015, 2), woodDark, cx, cy + .11, cz + s * (d / 2));
      add(g, RB(.035, .22, d, .015, 2), woodDark, cx + s * (w / 2), cy + .11, cz);
    }
    for (let i = 0; i < 4; i++) {
      const bx = cx + (i - 1.5) * (w / 5.2);
      const mat = [glassGreen, glassBrown, glassGreen, glassBlue][i % 4];
      add(g, G.cyl(.045, .05, .27, 8), mat, bx, cy + .24, cz + (i % 2 ? .055 : -.045), { rz: (i - 1.5) * .045 });
      add(g, G.cyl(.025, .045, .09, 8), mat, bx + (i - 1.5) * .006, cy + .415, cz + (i % 2 ? .055 : -.045), { rz: (i - 1.5) * .045 });
    }
  };
  crate(-.25, .84, .08, .5, .42);
  crate(.31, .84, -.04, .47, .4);
  // big burlap sack behind the crates
  add(g, G.sphere(.36, 16, 11), burlap, -.16, 1.2, -.25, { scale: [.82, 1.15, .86] });
  add(g, G.cone(.14, .25, 10), burlap, -.16, 1.58, -.25, { rz: .08 });
  add(g, G.torus(.11, .025, 6, 14), dark, -.16, 1.48, -.25, { rx: Math.PI / 2 });
  // box of chewing gum waiting for good bottle hunters
  add(g, RB(.42, .21, .3, .045, 2), pink, .1, .92, -.4);
  add(g, RB(.44, .045, .3, .02, 2), stdMat('#f7e6df', { rough: .7 }), .1, 1.04, -.4);
  add(g, G.box(.27, .055, .02), stdMat('#7b2540', { rough: .7 }), .1, .985, -.252);
  add(g, G.box(.16, .022, .02), stdMat('#7b2540', { rough: .7 }), .1, .945, -.252);
  // sign with the two main attractions
  for (const x of [-.7, .7]) add(g, RB(.065, 1.0, .065, .025), woodDark, x, 1.55, -.05);
  add(g, RB(1.68, .64, .075, .035, 2), woodDark, 0, 1.99, -.03);
  const t1 = labelPlane('ПРИЁМ СТЕКЛОТАРЫ', { w: 1.52, h: .25, bg: '#f4e9cc', fg: '#713a26', size: [760, 120], weight: 900 });
  t1.position.set(0, 2.115, .012);
  g.add(t1);
  const t2 = labelPlane('ЖВАЧКИ DUNKIN', { w: 1.38, h: .22, bg: '#ef9eb3', fg: '#641d35', size: [720, 120], weight: 900 });
  t2.position.set(0, 1.845, .012);
  g.add(t2);
  add(g, RB(1.7, .05, .07, .02), wood, 0, 2.34, -.03);
  return g;
}

// ---------------------------------------------------------------------------
// Старый пень — a sunny stump for the magnifying-glass bug hunt
// ---------------------------------------------------------------------------
export function buildBugStump() {
  const g = new THREE.Group();
  g.name = 'bug-stump';
  const bark = stdMat('#72583c', { rough: 0.96 });
  const barkDark = stdMat('#4e3a29', { rough: 0.95 });
  const topWood = stdMat('#c8a069', { rough: 0.82 });
  const topDark = stdMat('#9a7649', { rough: 0.86 });
  const moss = stdMat('#6b8f52', { rough: 0.96 });
  const mossDark = stdMat('#4e6e41', { rough: 0.96 });
  const cream = stdMat('#eadcc0', { rough: 0.88 });
  const redCap = stdMat('#c2553e', { rough: 0.8 });
  const stem = stdMat('#e4d5b6', { rough: 0.9 });
  const grassMat = stdMat('#6a9a58', { rough: 0.95 });

  add(g, G.cyl(.9, 1.08, .8, 20), bark, 0, .4, 0);
  add(g, G.cyl(.93, .93, .08, 24), topWood, 0, .835, 0);
  add(g, G.torus(.92, .055, 8, 26), barkDark, 0, .855, 0, { rx: Math.PI / 2 });
  // bark ridges
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + 0.13;
    const h = 0.44 + (i % 3) * 0.05;
    add(g, RB(.075, h, .08, .025, 2), i % 2 ? barkDark : bark, Math.cos(a) * 1.0, .39, Math.sin(a) * 1.0, { ry: -a });
  }
  // growth rings and cracks on the cut
  for (const r of [.23, .43, .62, .79]) add(g, G.torus(r, .011, 5, 30), topDark, 0, .878, 0, { rx: Math.PI / 2 });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.35;
    add(g, G.box(.018, .008, .28 + (i % 2) * .1), topDark, Math.cos(a) * .47, .877, Math.sin(a) * .47, { ry: -a + Math.PI / 2 });
    add(g, G.box(.018, .008, .17), topDark, Math.cos(a + .18) * .2, .877, Math.sin(a + .18) * .2, { ry: -a - 0.7 });
  }
  // moss patches creeping over the edge
  for (const [a, r, s] of [[.6, .73, .2], [2.1, .75, .17], [3.4, .7, .22], [4.9, .78, .18], [5.6, .32, .11]]) {
    add(g, G.sphere(.24, 9, 6), moss, Math.cos(a) * r, .878, Math.sin(a) * r, { scale: [s / .24, .2, s / .24 * .8], ry: a });
  }
  for (const [a, y, s] of [[.4, .64, .22], [1.9, .48, .18], [3.6, .7, .25], [5.1, .4, .16]]) {
    add(g, G.sphere(.2, 9, 6), mossDark, Math.cos(a) * 1.0, y, Math.sin(a) * 1.0, { scale: [s / .2, 1.4, .35], ry: -a });
  }
  // a couple of mushrooms and grass tufts around the roots
  for (const [x, z, sc] of [[-1.12, -.45, 1], [-1.0, .55, .75], [.95, .86, .85]]) {
    add(g, G.cyl(.035 * sc, .05 * sc, .16 * sc, 9), stem, x, .08 * sc, z);
    add(g, G.cone(.12 * sc, .075 * sc, 12), cream, x, .19 * sc, z);
  }
  add(g, G.cyl(.04, .05, .12, 9), stem, -.56, .07, 1.06);
  add(g, G.sphere(.115, 10, 6), redCap, -.56, .14, 1.06, { scale: [1, .42, 1] });
  for (let i = 0; i < 7; i++) {
    const a = i * 1.37;
    add(g, G.cone(.035, .2 + (i % 3) * .07, 4), grassMat, Math.cos(a) * 1.1, .1, Math.sin(a) * 1.1, { rz: Math.sin(a) * .25 });
  }
  g.userData = { topY: 0.878, radius: 0.84 };
  return g;
}

// ---------------------------------------------------------------------------
// Дядя Сережа — the kindly neighbourhood moonshine connoisseur
// ---------------------------------------------------------------------------
export function buildSeryozha() {
  const g = new THREE.Group();
  g.name = 'uncle-seryozha';
  const rig = new THREE.Group();
  g.add(rig);
  const shirt = stdMat('#e3e1d3', { rough: 0.88 });
  const stripe = stdMat('#4c6c84', { rough: 0.86 });
  const vest = stdMat('#735b40', { rough: 0.9 });
  const vestDark = stdMat('#55422f', { rough: 0.92 });
  const pants = stdMat('#484d4e', { rough: 0.9 });
  const boot = stdMat('#2d2a26', { rough: 0.8 });
  const skin = stdMat('#d4a17e', { rough: 0.8 });
  const skinDark = stdMat('#b88362', { rough: 0.84 });
  const rosy = stdMat('#c87663', { rough: 0.8 });
  const hair = stdMat('#948a7c', { rough: 0.94 });
  const hairDark = stdMat('#6f665b', { rough: 0.94 });
  const capMat = stdMat('#526b54', { rough: 0.9 });
  const capPatch = stdMat('#87734e', { rough: 0.94 });
  const ink = stdMat('#272320', { rough: 0.68 });
  const brass = stdMat('#cfaa57', { rough: 0.35, metal: 0.5 });
  const white = stdMat('#f1ead7', { rough: 0.7 });
  const glass = stdMat('#b6d7d4', { rough: 0.12, transparent: true, opacity: 0.55 });
  const hooch = stdMat('#e7dcae', { rough: 0.25, transparent: true, opacity: 0.82 });

  add(rig, RB(.52, .25, .34, .11), pants, 0, .86, 0);
  for (const s of [-1, 1]) {
    add(rig, RB(.235, .62, .26, .085), pants, s * .135, .5, 0);
    add(rig, RB(.25, .2, .37, .07, 3), boot, s * .135, .105, .045, { ry: s * .08 });
    add(rig, RB(.26, .055, .38, .025, 2), stdMat('#1e1d1a', { rough: 0.86 }), s * .135, .02, .045);
  }

  const torso = new THREE.Group();
  torso.position.y = .87;
  rig.add(torso);
  add(torso, RB(.59, .65, .36, .15, 3), shirt, 0, .31, 0);
  add(torso, G.sphere(.265, 16, 11), shirt, 0, .26, .06, { scale: [1.04, .9, .67] });
  for (const y of [.09, .22, .35, .48, .6]) {
    add(torso, RB(.596, .035, .365, .02, 2), stripe, 0, y, 0);
  }
  // unbuttoned brown waistcoat
  add(torso, RB(.17, .58, .055, .04, 2), vest, -.215, .32, .193);
  add(torso, RB(.17, .58, .055, .04, 2), vest, .215, .32, .193);
  add(torso, RB(.04, .02, .42, .01, 2), vestDark, 0, .6, 0);
  add(torso, RB(.25, .1, .03, .02, 2), vestDark, -.21, .24, .225);
  add(torso, RB(.25, .1, .035, .02, 2), vestDark, .18, .43, .225);
  for (const y of [.16, .3, .44]) add(torso, G.sphere(.023, 8, 6), brass, 0, y, .183);
  add(torso, RB(.29, .085, .28, .04, 2), stripe, 0, .662, 0);

  const armGroup = (s) => {
    const grp = new THREE.Group();
    grp.position.set(s * .365, .575, 0);
    torso.add(grp);
    add(grp, RB(.195, .55, .23, .085), shirt, 0, -.255, 0);
    for (const y of [-.12, -.26, -.4]) add(grp, RB(.2, .034, .235, .016, 2), stripe, 0, y, 0);
    add(grp, RB(.2, .07, .235, .03), stripe, 0, -.53, 0);
    add(grp, G.sphere(.09, 12, 9), skin, 0, -.61, 0, { scale: [.92, 1.04, 1.0] });
    return grp;
  };
  const armR = armGroup(1);
  armR.rotation.z = .12;
  const armL = armGroup(-1);
  armL.rotation.x = -.58;
  armL.rotation.z = -.16;
  // a small glass jar of "medicine" in his left hand
  const jar = new THREE.Group();
  jar.position.set(0, -.665, .04);
  jar.rotation.x = .58;
  armL.add(jar);
  add(jar, G.cyl(.082, .09, .23, 12), glass, 0, .11, 0);
  add(jar, G.cyl(.072, .078, .16, 12), hooch, 0, .085, 0);
  add(jar, G.cyl(.06, .085, .055, 12), stdMat('#8e8c79', { rough: .45, metal: .4 }), 0, .245, 0);
  add(jar, G.torus(.06, .012, 6, 14), stdMat('#b89945', { rough: .4, metal: .45 }), 0, .277, 0, { rx: Math.PI / 2 });
  add(jar, RB(.085, .07, .008, .005, 2), white, 0, .11, .086);
  add(jar, G.box(.065, .018, .009), stripe, 0, .12, .092);
  add(jar, G.box(.04, .012, .009), stripe, 0, .095, .092);

  const head = new THREE.Group();
  head.position.set(0, .68, 0);
  torso.add(head);
  add(head, G.cyl(.085, .1, .14, 12), skin, 0, .06, 0);
  add(head, G.sphere(.2, 20, 14), skin, 0, .29, 0, { scale: [1, 1.05, 1.0] });
  for (const s of [-1, 1]) {
    add(head, G.sphere(.057, 10, 8), skin, s * .192, .285, 0, { scale: [.52, 1, .8] });
    add(head, G.sphere(.055, 12, 9), hair, s * .178, .365, -.03, { scale: [.6, .9, 1.05] });
    add(head, G.sphere(.023, 8, 6), ink, s * .073, .322, .183, { scale: [1, 1.15, .6] });
    add(head, RB(.105, .032, .036, .012), hairDark, s * .08, .375, .18, { rz: -s * .14 });
    add(head, G.sphere(.05, 10, 8), rosy, s * .12, .235, .135, { scale: [1, .72, .44] });
  }
  add(head, G.sphere(.062, 12, 9), rosy, 0, .272, .196, { scale: [.9, 1, 1.05] });
  add(head, G.sphere(.043, 10, 8), skinDark, -.025, .262, .225, { scale: [.85, .95, 1] });
  // friendly stubble and a lopsided smile
  for (const y of [.245, .22, .195]) {
    for (const x of [-.085, -.045, 0, .045, .085]) {
      if (y === .195 && Math.abs(x) < .04) continue;
      add(head, G.sphere(.012, 6, 5), hairDark, x, y, .172 + (Math.abs(x) > .06 ? -.014 : 0));
    }
  }
  add(head, RB(.125, .022, .032, .009), stdMat('#7e4c3f', { rough: 0.8 }), .01, .18, .186, { rz: .12 });
  add(head, RB(.045, .026, .025, .008), white, .028, .182, .195);
  // old green flat cap with a stitched patch
  add(head, RB(.445, .15, .43, .1, 3), capMat, 0, .438, -.01);
  add(head, RB(.425, .04, .33, .03, 2), capMat, 0, .462, .148, { rx: .09 });
  add(head, G.sphere(.031, 8, 6), hairDark, 0, .517, -.01);
  add(head, RB(.105, .075, .018, .015, 2), capPatch, .105, .445, .187, { rz: .12 });
  add(head, RB(.095, .012, .02, .005), hairDark, .105, .46, .196, { rz: .12 });

  g.scale.set(1.02, .97, 1.02);
  g.userData = { rig, torso, head, armL, armR };
  return g;
}

export function buildSafe() {
  const g = new THREE.Group();
  g.name = 'safe';
  const bodyMat = stdMat('#4f5a52', { rough: 0.56, metal: 0.45 });
  const bodyDark = stdMat('#333d37', { rough: 0.62, metal: 0.4 });
  const steel = stdMat('#9da29b', { rough: 0.32, metal: 0.62 });
  const brass = stdMat('#cfa955', { rough: 0.32, metal: 0.6 });
  const red = stdMat('#9f3f32', { rough: 0.58, metal: 0.2 });
  const ink = stdMat('#1f2321', { rough: 0.5 });
  const concrete = stdMat('#9b978d', { rough: 0.96 });
  const white = stdMat('#eee7d5', { rough: 0.7 });
  add(g, RB(1.14, .14, .86, .04, 2), concrete, 0, .07, 0);
  add(g, RB(.9, 1.02, .68, .08, 3), bodyMat, 0, .65, 0);
  add(g, RB(.97, .09, .74, .04, 2), bodyDark, 0, 1.2, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(g, RB(.14, .07, .14, .025), bodyDark, sx * .35, .025, sz * .25);
  for (const x of [-.38, .38]) for (const y of [.23, 1.08]) add(g, G.sphere(.028, 8, 6), steel, x, y, .345);
  const door = new THREE.Group();
  door.position.set(-.34, .65, .345);
  g.add(door);
  add(door, RB(.7, .92, .09, .055, 3), bodyMat, .35, 0, .035);
  add(door, RB(.62, .84, .022, .04, 2), stdMat('#5a6a5e', { rough: 0.5, metal: 0.45 }), .35, 0, .087);
  add(door, RB(.27, .36, .035, .025, 2), ink, .53, .05, .112);
  add(door, RB(.2, .07, .014, .012, 2), stdMat('#c6d6b3', { rough: .3, emissive: '#66775c', emissiveIntensity: .25 }), .53, .18, .133);
  for (let row = 0; row < 4; row++) for (let col = 0; col < 3; col++) add(door, G.box(.038, .038, .02), steel, .45 + col * .085, .035 - row * .06, .136);
  add(door, RB(.06, .33, .055, .025, 2), steel, .1, -.08, .13);
  add(door, RB(.1, .05, .08, .02, 2), steel, .1, .075, .13);
  add(door, RB(.1, .05, .08, .02, 2), steel, .1, -.235, .13);
  for (const y of [-.31, .31]) add(door, G.cyl(.035, .035, .13, 10), bodyDark, 0, y, .07);
  add(door, RB(.2, .07, .015, .01, 2), red, .51, -.35, .102);
  add(door, RB(.12, .017, .017, .006, 2), white, .51, -.35, .112);
  const namePlate = labelPlane('СЕЙФ', { w: .24, h: .085, bg: '#d5c9a8', fg: '#4b4033', size: [300, 110], weight: 900 });
  namePlate.position.set(.36, .34, .103);
  door.add(namePlate);
  const key = new THREE.Group();
  key.position.set(.06, .74, .18);
  key.visible = false;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(.075, .019, 7, 18), brass);
  ring.rotation.y = Math.PI / 2;
  ring.castShadow = true;
  key.add(ring);
  const shaft = new THREE.Mesh(G.cyl(.018, .018, .27, 8), brass);
  shaft.rotation.z = Math.PI / 2;
  shaft.position.set(.15, 0, 0);
  shaft.castShadow = true;
  key.add(shaft);
  for (const x of [.24, .28]) {
    const tooth = new THREE.Mesh(G.box(.025, .08, .025), brass);
    tooth.position.set(x, -.045, 0);
    key.add(tooth);
  }
  g.add(key);
  g.userData = { door, key };
  return g;
}

// ---------------------------------------------------------------------------
// Дерби Луговой: футбольное поле слева от Дома культуры
// ---------------------------------------------------------------------------
export function buildDerbyPitch() {
  const g = new THREE.Group();
  g.name = 'derby-pitch';
  const turfBase = stdMat('#4c8740', { rough: 0.96 });
  const stripeA = stdMat('#5a9748', { rough: 0.95 });
  const stripeB = stdMat('#4f8d40', { rough: 0.95 });
  const lineMat = stdMat('#f2eddf', { rough: 0.88 });
  const postMat = stdMat('#eeeade', { rough: 0.45, metal: 0.25 });
  const netMat = new THREE.MeshBasicMaterial({ color: '#f8f2df', transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false });
  const mudMat = new THREE.MeshBasicMaterial({ color: '#8f7c57', transparent: true, opacity: 0.36, depthWrite: false });
  const blue = stdMat('#2f6291', { rough: 0.9 });
  const blueLight = stdMat('#4b88b5', { rough: 0.9 });
  const yellow = stdMat('#e2b24b', { rough: 0.86 });
  const red = stdMat('#ad382d', { rough: 0.9 });
  const redDark = stdMat('#7e2720', { rough: 0.92 });
  const cream = stdMat('#eee4d1', { rough: 0.88 });
  const skinMats = [stdMat('#d8a67e', { rough: 0.84 }), stdMat('#c9956e', { rough: 0.84 }), stdMat('#e1b894', { rough: 0.84 })];
  const hairMats = [stdMat('#49382b', { rough: 0.94 }), stdMat('#8e7b63', { rough: 0.94 }), stdMat('#2e2a26', { rough: 0.94 }), stdMat('#c2a56e', { rough: 0.94 }), stdMat('#bd7b42', { rough: 0.94 })];
  const line = (w, d, x, z) => add(g, G.box(w, .012, d), lineMat, x, .052, z);
  const flat = (radius, x, z, mat, y = .0583) => add(g, new THREE.CircleGeometry(radius, 24), mat, x, y, z, { rx: -Math.PI / 2 });

  // turf with mown stripes
  add(g, G.box(21.5, .035, 9.45), turfBase, 0, .018, 0);
  for (let i = 0; i < 10; i++) {
    add(g, G.plane(2.02, 8.08), i % 2 ? stripeA : stripeB, -9.1 + i * 2.02, .04, 0, { rx: -Math.PI / 2 });
  }
  // touch lines, halfway line, centre circle
  line(20.5, .075, 0, -4.03);
  line(20.5, .075, 0, 4.03);
  line(.075, 8.1, -10.0, 0);
  line(.075, 8.1, 10.0, 0);
  line(.06, 8.08, 0, 0);
  add(g, G.torus(1.65, .04, 6, 34), lineMat, 0, .046, 0, { rx: Math.PI / 2 });
  flat(.1, 0, 0, lineMat);
  for (const s of [-1, 1]) {
    // penalty area
    line(.06, 4.0, s * 7.4, 0);
    line(2.66, .06, s * 8.73, -1.97);
    line(2.66, .06, s * 8.73, 1.97);
    // goal area
    line(.06, 2.54, s * 8.82, 0);
    line(1.22, .06, s * 9.4, -1.25);
    line(1.22, .06, s * 9.4, 1.25);
    flat(.085, s * 8.02, 0, lineMat);
    // goal posts, crossbar and a simple net
    for (const z of [-1.5, 1.5]) {
      add(g, G.cyl(.075, .075, 1.05, 10), postMat, s * 10.06, .54, z);
      add(g, G.cyl(.024, .024, .9, 8), postMat, s * 11.1, .48, z);
      add(g, G.box(1.1, .046, .046), postMat, s * 10.58, 1.065, z);
    }
    add(g, G.box(.06, .06, 3.1), postMat, s * 10.06, 1.07, 0);
    add(g, new THREE.PlaneGeometry(3.06, 1.0), netMat, s * 11.1, .53, 0, { ry: Math.PI / 2 });
    add(g, new THREE.PlaneGeometry(1.08, 1.0), netMat, s * 10.58, .53, -1.5);
    add(g, new THREE.PlaneGeometry(1.08, 1.0), netMat, s * 10.58, .53, 1.5);
    add(g, new THREE.PlaneGeometry(1.08, 3.06), netMat, s * 10.58, 1.065, 0, { rx: -Math.PI / 2 });
    // corner flags: blue at the west corners, red at the east ones
    for (const z of [-1, 1]) {
      add(g, G.cyl(.018, .018, .7, 6), postMat, s * 10.2, .35, z * 4.16);
      add(g, G.box(.3, .18, .024), s < 0 ? blueLight : red, s * 10.2 + (s < 0 ? -.17 : .17), .6, z * 4.16);
    }
    // trampled patches in front of the goals
    flat(.42, s * 8.2, -.6, mudMat, .057);
    flat(.26, s * 8.8, .7, mudMat, .057);
  }
  // banners painted along the touchlines
  const banN = labelPlane('ДЕРБИ ЛУГОВОЙ · СЕЛО ГОРЫ', { w: 11.6, h: .43, bg: '#1e3d62', fg: '#f7e8c5', size: [1400, 104], weight: 900 });
  banN.rotation.x = -Math.PI / 2;
  banN.position.set(0, .066, -4.42);
  g.add(banN);
  const banS = labelPlane('ДЕРЕВНЯ БАБУРИНО · ДО 5 ГОЛОВ', { w: 11.6, h: .43, bg: '#74231f', fg: '#ffe9b5', size: [1400, 104], weight: 900 });
  banS.rotation.x = -Math.PI / 2;
  banS.position.set(0, .066, 4.42);
  g.add(banS);
  // two noisy banks of supporters: Gory on the north side, Baburino on the south
  for (let i = 0; i < 8; i++) {
    const x = -7.7 + i * 2.2 + (i % 2 ? .12 : -.08);
    // Gory fans
    const gn = -1;
    const zN = gn * 5.15 + (i % 2 ? .05 : -.05);
    add(g, G.cyl(.14, .17, .48, 8), [blue, blueLight, cream, yellow][i % 4], x + .1, .3, zN);
    add(g, G.sphere(.115, 9, 6), skinMats[i % 3], x + .1, .66, zN);
    add(g, G.sphere(.125, 9, 5), hairMats[i % hairMats.length], x + .1, .735, zN, { scale: [1, .55, 1] });
    if (i % 2 === 0) {
      add(g, G.box(.07, .34, .07), blueLight, x - .14, .64, zN, { rz: .38 });
      add(g, G.box(.07, .08, .07), skinMats[i % 3], x - .21, .82, zN);
    }
    // Baburino fans
    const zS = -gn * 5.15 + (i % 2 ? -.05 : .05);
    add(g, G.cyl(.14, .17, .48, 8), [red, redDark, cream, yellow][i % 4], -x - .1, .3, zS);
    add(g, G.sphere(.115, 9, 6), skinMats[(i + 1) % 3], -x - .1, .66, zS);
    add(g, G.sphere(.125, 9, 5), hairMats[(i + 2) % hairMats.length], -x - .1, .735, zS, { scale: [1, .55, 1] });
    if (i % 2 === 1) {
      add(g, G.box(.07, .34, .07), red, -x + .04, .64, zS, { rz: -.38 });
      add(g, G.box(.07, .08, .07), skinMats[(i + 1) % 3], -x + .11, .82, zS);
    }
  }
  g.traverse((o) => {
    if (o.isMesh) {
      o.receiveShadow = true;
      if (!o.material?.transparent) o.castShadow = true;
    }
  });
  return g;
}

// ---------------------------------------------------------------------------
// Лесная тропа у самого начала деревни (вход в мини-игру «Контра в лесу»)
// ---------------------------------------------------------------------------
export function buildForestGate() {
  const g = new THREE.Group();
  g.name = 'forest-gate';
  const wood = stdMat('#3f2a1d', { rough: 0.95 });
  const woodLight = stdMat('#6a462e', { rough: 0.9 });
  const woodCut = stdMat('#9a6b3e', { rough: 0.86 });
  const leafDark = stdMat('#17392c', { rough: 0.98 });
  const leafMid = stdMat('#285640', { rough: 0.97 });
  const leafLight = stdMat('#3f7450', { rough: 0.96 });
  const moss = stdMat('#4e7645', { rough: 0.98 });
  const capRed = stdMat('#a8322b', { rough: 0.84 });
  const capCream = stdMat('#f1dfb6', { rough: 0.86 });
  const trailMat = stdMat('#5d5436', { rough: 1 });
  // a mossy path running from the end of the road straight into the thicket
  add(g, G.plane(4.5, 4.0), trailMat, 0, .026, .35, { rx: -Math.PI / 2 });
  for (let i = 0; i < 7; i++) {
    add(g, G.cyl(.24 - (i % 2) * .05, .3, .014, 9), stdMat(i % 2 ? '#77704b' : '#4d4d33', { rough: 1 }), (i % 3 - 1) * 1.15, .034, -1.2 + i * .55);
  }
  // two crooked gate posts and a crossbeam with boards
  for (const s of [-1, 1]) {
    add(g, G.cyl(.17, .23, 3.25, 9), wood, s * 3.25, 1.62, 0, { rz: s * .025 });
    add(g, G.cyl(.075, .09, .75, 8), wood, s * 3.52, 3.3, 0, { rz: s * .55 });
    add(g, G.cyl(.24, .23, .2, 10), woodLight, s * 3.22, .1, 0);
  }
  add(g, G.cyl(.14, .16, 6.9, 9), wood, 0, 3.08, 0, { rz: Math.PI / 2 });
  add(g, G.box(5.15, 1.08, .14), wood, 0, 2.56, 0);
  add(g, G.box(5.15, .08, .22), woodLight, 0, 3.08, 0);
  add(g, G.box(5.15, .08, .18), woodLight, 0, 2.03, 0);
  for (const x of [-2.35, -1.17, 0, 1.17, 2.35]) add(g, G.cyl(.045, .045, .055, 9), woodCut, x, 2.6, -.08, { rx: Math.PI / 2 });
  const title = labelPlane('ЛЕСНАЯ ТРОПА', { w: 4.25, h: .56, bg: '#1d3d2c', fg: '#f8e7b3', size: [960, 126], weight: 900 });
  title.rotation.y = Math.PI;
  title.position.set(0, 2.82, -.095);
  g.add(title);
  const sub = labelPlane('КОНТРА · ГРИБЫ · ПНИ · КРАПИВА', { w: 4.4, h: .34, bg: '#7a2f27', fg: '#ffe7b0', size: [1100, 84], weight: 900 });
  sub.rotation.y = Math.PI;
  sub.position.set(0, 2.38, -.095);
  g.add(sub);
  // arrows on the posts pointing down the trail
  for (const s of [-1, 1]) {
    const arrow = labelPlane('→', { w: .32, h: .32, bg: '#e2b24b', fg: '#24331f', size: [128, 128], weight: 900 });
    arrow.rotation.y = Math.PI;
    arrow.position.set(s * 3.24, 1.82, -.21);
    g.add(arrow);
  }
  // huge, slightly ominous trees framing the entrance
  for (const s of [-1, 1]) {
    const tx = s * 6.1, tz = 1.8;
    add(g, G.cyl(.46, .72, 5.4, 10), wood, tx, 2.7, tz);
    add(g, G.cyl(.14, .2, 1.7, 8), woodLight, tx - s * .45, 2.2, tz, { rz: s * .55 });
    for (let k = 0; k < 8; k++) {
      const a = k * 1.15 + (s > 0 ? .7 : 1.3);
      add(g, G.sphere(k % 2 ? 1.25 : 1.6, 9, 7), k % 3 ? leafDark : leafMid, tx + Math.cos(a) * 1.25, 4.95 + Math.sin(k * 1.7) * .42 + (k % 2) * .2, tz + Math.sin(a) * .85, { scale: [1.35, .82, 1.08], ry: k * .7 });
    }
    add(g, G.sphere(1.0, 9, 7), leafLight, tx - s * .9, 5.5, tz - .3, { scale: [1.3, .7, 1.1] });
    add(g, G.sphere(.55, 8, 6), moss, tx - s * .35, .62, tz - .28, { scale: [1.3, .55, 1] });
    for (let k = 0; k < 2; k++) {
      const mx = s * 4.45 + k * .4 - s * .15, mz = -.55 - k * .32;
      add(g, G.cyl(.055, .075, .2, 7), capCream, mx, .11, mz);
      add(g, G.sphere(.18, 9, 6), capRed, mx, .27, mz, { scale: [1.2, .6, 1] });
      add(g, G.sphere(.035, 5, 4), capCream, mx - .05, .32, mz - .08);
      add(g, G.sphere(.03, 5, 4), capCream, mx + .07, .31, mz - .05);
    }
    // ferns beside the path
    for (let k = 0; k < 4; k++) add(g, G.box(.06, .62, .36), leafMid, s * (4.0 + k * .28), .31, -.9 + k * .27, { rz: s * (k - 1.5) * .2, ry: k * .6 });
  }
  // a bit of moss and leaf litter on the crossbeam
  add(g, G.sphere(.4, 8, 5), moss, -1.9, 3.14, .03, { scale: [1.4, .35, .65] });
  add(g, G.sphere(.28, 8, 5), moss, 1.62, 3.13, -.02, { scale: [1.5, .32, .65] });
  g.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return g;
}

export function buildHq() {
  const g = new THREE.Group();
  g.name = 'turtle-hq';
  const wood = stdMat('#365a45', { rough: 0.9 });
  const woodDark = stdMat('#254033', { rough: 0.92 });
  const woodLight = stdMat('#597f63', { rough: 0.88 });
  const roofMat = stdMat('#3f514a', { rough: 0.85 });
  const cream = stdMat('#eee2c5', { rough: 0.8 });
  const metal = stdMat('#7a817d', { rough: 0.45, metal: 0.45 });

  // posts & frame
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    add(g, G.cyl(0.055, 0.07, 2.48, 8), woodDark, sx * 1.32, 1.24, sz * 0.82);
  }
  add(g, G.box(2.9, 0.12, 0.12), woodDark, 0, 2.45, 0.82);
  add(g, G.box(2.9, 0.12, 0.12), woodDark, 0, 2.45, -0.82);
  // back & side plank walls
  add(g, RB(2.74, 2.2, 0.11, 0.025), wood, 0, 1.32, -0.84);
  for (const sx of [-1, 1]) {
    add(g, RB(0.1, 1.25, 1.62, 0.025), wood, sx * 1.36, 0.9, 0);
    add(g, G.box(0.12, 0.1, 1.7), woodLight, sx * 1.36, 1.56, 0);
  }
  // corrugated roof
  add(g, G.box(3.15, 0.085, 2.15), roofMat, 0, 2.6, 0.02, { rx: 0.11 });
  for (let i = 0; i < 9; i++) add(g, G.box(3.2, 0.025, 0.045), woodLight, 0, 2.66 - i * 0.005, -0.9 + i * 0.24, { rx: 0.11 });
  // poster inside
  const posterCanvas = (() => {
    const c = makeCanvas(512, 640, (ctx, w, h) => {
      ctx.fillStyle = '#152b25';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#e6dc97';
      ctx.lineWidth = 10;
      ctx.strokeRect(16, 16, w - 32, h - 32);
      const cols = ['#2e73c4', '#d44734', '#8a53b6', '#e39534'];
      for (let i = 0; i < 4; i++) {
        const cx = 150 + (i % 2) * 212;
        const cy = 180 + Math.floor(i / 2) * 170;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate((i - 1.5) * 0.06);
        ctx.fillStyle = cols[i];
        ctx.beginPath();
        ctx.ellipse(0, 0, 86, 48, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f4eedb';
        ctx.beginPath();
        ctx.ellipse(-32, 2, 19, 11, -0.2, 0, Math.PI * 2);
        ctx.ellipse(32, 2, 19, 11, 0.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#152b25';
        ctx.beginPath();
        ctx.ellipse(-30, 3, 6, 8, 0, 0, Math.PI * 2);
        ctx.ellipse(30, 3, 6, 8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.textAlign = 'center';
      ctx.fillStyle = '#f1e5ae';
      ctx.font = '900 96px "Unbounded Variable", Arial Black, sans-serif';
      ctx.fillText('ШТАБ 4', w / 2, 490);
      ctx.fillStyle = '#c5d591';
      ctx.font = '700 25px "Manrope Variable", Arial, sans-serif';
      ctx.fillText('ЧЕТЫРЕ БАНДАНЫ — ОДНА КОМАНДА', w / 2, 566);
    });
    return cvTex(c);
  })();
  const poster = new THREE.Mesh(G.plane(0.98, 1.22), new THREE.MeshStandardMaterial({ map: posterCanvas, roughness: 0.85 }));
  poster.position.set(0, 1.62, -0.775);
  g.add(poster);
  add(g, G.box(1.05, 0.045, 0.035), woodLight, 0, 2.27, -0.76);
  add(g, G.box(1.05, 0.045, 0.035), woodLight, 0, 0.97, -0.76);
  // bench/crate inside
  add(g, RB(1.5, 0.1, 0.48, 0.025), woodLight, 0, 0.5, -0.42);
  for (const sx of [-1, 1]) add(g, G.box(0.09, 0.45, 0.4), woodDark, sx * 0.6, 0.25, -0.42);
  add(g, RB(0.42, 0.26, 0.34, 0.03), stdMat('#8c6a45', { rough: 0.82 }), -0.48, 0.68, -0.42);
  // pizza box — a classic HQ snack
  add(g, RB(0.34, 0.055, 0.34, 0.015), stdMat('#d8b27f', { rough: 0.8 }), 0.15, 0.58, -0.4, { ry: 0.15 });
  add(g, G.cyl(0.07, 0.07, 0.06, 14), stdMat('#c7503c', { rough: 0.75 }), 0.15, 0.64, -0.4);
  // hanging bandana strips on the front beam
  ['#2e73c4', '#d44734', '#8a53b6', '#e39534'].forEach((c, i) => {
    add(g, RB(0.24, 0.14, 0.025, 0.02), stdMat(c, { rough: 0.9 }), -0.78 + i * 0.52, 2.32, 0.88);
    add(g, RB(0.06, 0.2, 0.025, 0.02), stdMat(c, { rough: 0.9 }), -0.87 + i * 0.52, 2.22, 0.88, { rz: 0.3 });
  });
  // glowing lantern
  add(g, G.sphere(0.075, 12, 8), stdMat('#ffd887', { rough: 0.3, emissive: '#f0a84b', emissiveIntensity: 1.1 }), 1.12, 2.16, 0.5);
  add(g, G.cyl(0.085, 0.085, 0.035, 10), darkMetal(), 1.12, 2.26, 0.5);
  add(g, G.cyl(0.085, 0.085, 0.035, 10), darkMetal(), 1.12, 2.07, 0.5);
  add(g, G.cyl(0.008, 0.008, 0.3, 5), metal, 1.12, 2.41, 0.5);
  // manhole cover in front
  const cover = new THREE.Group();
  cover.position.set(0.05, 0.012, 1.52);
  g.add(cover);
  add(cover, G.cyl(0.5, 0.5, 0.035, 28), stdMat('#444c4c', { rough: 0.55, metal: 0.45 }), 0, 0, 0);
  add(cover, G.torus(0.4, 0.022, 6, 24), stdMat('#2d3434', { rough: 0.55, metal: 0.4 }), 0, 0.025, 0, { rx: Math.PI / 2 });
  add(cover, G.torus(0.22, 0.018, 6, 20), stdMat('#2d3434', { rough: 0.55, metal: 0.4 }), 0, 0.025, 0, { rx: Math.PI / 2 });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    add(cover, G.box(0.14, 0.025, 0.04), stdMat('#2d3434', { rough: 0.55, metal: 0.4 }), Math.cos(a) * 0.3, 0.025, Math.sin(a) * 0.3, { ry: -a });
  }
  g.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return g;
}

function darkMetal() {
  return stdMat('#343b3a', { rough: 0.45, metal: 0.5 });
}

// ---------------------------------------------------------------------------
// Large club at the far end of Lugovaya
// ---------------------------------------------------------------------------
export function buildClubHouse({ woodMat, roofMat, trimMat, accentMat, glassMat, signTexture }) {
  const g = new THREE.Group();
  g.name = 'dom-kultury';
  const w = 18;
  const d = 9;
  const wallH = 6.0;
  const baseH = 0.75;
  const ridgeAdd = 2.5;
  // plinth
  add(g, RB(w + 0.6, baseH, d + 0.6, 0.06), stdMat('#8c887c', { rough: 0.95 }), 0, baseH / 2, 0);
  // main walls
  const wall = add(g, G.box(w, wallH, d), woodMat, 0, baseH + wallH / 2, 0);
  wall.castShadow = true;
  wall.receiveShadow = true;
  // horizontal floor band + corner boards
  add(g, G.box(w + 0.2, 0.24, d + 0.2), trimMat, 0, baseH + 3.02, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    add(g, G.box(0.28, wallH, 0.28), trimMat, sx * (w / 2), baseH + wallH / 2, sz * (d / 2));
  }
  // roof (gable-front)
  const half = w / 2 + 0.6;
  const sl = Math.hypot(half, ridgeAdd);
  const ang = Math.atan2(ridgeAdd, half);
  for (const s of [-1, 1]) {
    add(g, G.box(sl, 0.17, d + 1.4), roofMat, (s * half) / 2, baseH + wallH + ridgeAdd / 2, 0, { rz: -s * ang });
  }
  // gable triangles front and back
  const triShape = new THREE.Shape();
  triShape.moveTo(-w / 2, 0);
  triShape.lineTo(w / 2, 0);
  triShape.lineTo(0, ridgeAdd);
  triShape.closePath();
  const triGeo = new THREE.ShapeGeometry(triShape);
  const frontTri = new THREE.Mesh(triGeo, woodMat);
  frontTri.material = woodMat;
  frontTri.position.set(0, baseH + wallH, d / 2 + 0.01);
  frontTri.castShadow = true;
  g.add(frontTri);
  const backTri = new THREE.Mesh(triGeo, woodMat);
  backTri.rotation.y = Math.PI;
  backTri.position.set(0, baseH + wallH, -d / 2 - 0.01);
  g.add(backTri);
  // attic round window
  add(g, new THREE.TorusGeometry(0.55, 0.12, 10, 28), trimMat, 0, baseH + wallH + 1.15, d / 2 + 0.08);
  add(g, G.cyl(0.5, 0.5, 0.08, 24), glassMat, 0, baseH + wallH + 1.15, d / 2 + 0.05, { rx: Math.PI / 2 });
  add(g, G.box(0.07, 0.95, 0.1), trimMat, 0, baseH + wallH + 1.15, d / 2 + 0.1);
  add(g, G.box(0.95, 0.07, 0.1), trimMat, 0, baseH + wallH + 1.15, d / 2 + 0.1);

  // pilasters / porch columns: white painted wood columns, 4 of them
  const colPts = [-8.1, -3.1, 3.1, 8.1];
  for (const x of colPts) {
    for (let i = 0; i < 3; i++) add(g, G.cyl(0.25, 0.29, 0.35, 14), trimMat, x, baseH + 0.18 + i * 0.35, d / 2 + 1.1);
    add(g, G.cyl(0.2, 0.22, 3.35, 14), trimMat, x, baseH + 1.85, d / 2 + 1.1);
    add(g, G.box(0.55, 0.18, 0.6), trimMat, x, baseH + 3.62, d / 2 + 1.1);
    add(g, G.box(0.65, 0.16, 0.7), trimMat, x, baseH + 3.84, d / 2 + 1.1);
  }
  // porch roof / pediment
  add(g, G.box(w + 0.9, 0.24, 2.5), trimMat, 0, baseH + 4.0, d / 2 + 1.05);
  const ped = new THREE.Shape();
  ped.moveTo(-w / 2 - 0.5, 0);
  ped.lineTo(w / 2 + 0.5, 0);
  ped.lineTo(0, 1.45);
  ped.closePath();
  const pedMesh = new THREE.Mesh(new THREE.ShapeGeometry(ped), trimMat);
  pedMesh.position.set(0, baseH + 4.12, d / 2 + 2.3);
  pedMesh.castShadow = true;
  g.add(pedMesh);

  // tall windows with simplified carved frames
  const winW = 1.35;
  const winH = 2.35;
  for (const x of [-6.0, -2.6, 2.6, 6.0]) {
    const win = new THREE.Group();
    win.position.set(x, baseH + 2.05, d / 2 + 0.07);
    g.add(win);
    const glass = new THREE.Mesh(G.plane(winW, winH), glassMat);
    glass.position.z = 0.01;
    win.add(glass);
    const parts = [];
    for (const s of [-1, 1]) {
      parts.push(piece(G.box(0.13, winH + 0.26, 0.12), s * (winW / 2 + 0.07), 0, 0.05));
      parts.push(piece(G.box(0.26, winH + 0.36, 0.12), s * (winW / 2 + 0.25), 0, 0.04));
      parts.push(piece(G.cyl(0.13, 0.13, 0.12, 12), s * (winW / 2 + 0.25), 0.72, 0.09, Math.PI / 2));
      parts.push(piece(G.box(0.34, 0.11, 0.12), s * (winW / 2 + 0.25), -0.72, 0.07));
    }
    parts.push(piece(G.box(winW + 0.62, 0.15, 0.13), 0, winH / 2 + 0.12, 0.05));
    parts.push(piece(G.box(winW + 0.4, 0.14, 0.13), 0, winH / 2 + 0.27, 0.05));
    parts.push(piece(G.box(winW + 0.24, 0.13, 0.13), 0, winH / 2 + 0.42, 0.05));
    parts.push(piece(G.box(winW + 0.8, 0.16, 0.15), 0, -winH / 2 - 0.14, 0.07));
    for (let k = -2; k <= 2; k++) parts.push(piece(G.box(0.13, 0.23, 0.13), k * 0.27, -winH / 2 - 0.3, 0.06));
    parts.push(piece(G.box(winW, 0.065, 0.07), 0, 0, 0.08));
    parts.push(piece(G.box(0.065, winH, 0.07), 0, 0, 0.08));
    const frame = mergedMesh(parts, trimMat);
    win.add(frame);
    // rosette on top
    const ros = new THREE.Mesh(G.cyl(0.25, 0.25, 0.12, 16), accentMat);
    ros.rotation.x = Math.PI / 2;
    ros.position.set(0, winH / 2 + 0.62, 0.06);
    ros.castShadow = true;
    win.add(ros);
    const inner = new THREE.Mesh(G.cyl(0.12, 0.12, 0.14, 14), trimMat);
    inner.rotation.x = Math.PI / 2;
    inner.position.set(0, winH / 2 + 0.62, 0.08);
    win.add(inner);
  }

  // double front door with a bright transom
  add(g, G.box(2.3, 2.95, 0.12), trimMat, 0, baseH + 1.55, d / 2 + 0.05);
  for (const s of [-1, 1]) {
    add(g, G.box(0.94, 2.6, 0.09), stdMat('#7a4c31', { rough: 0.8 }), s * 0.5, baseH + 1.42, d / 2 + 0.13);
    add(g, G.box(0.7, 0.9, 0.03), trimMat, s * 0.5, baseH + 2.05, d / 2 + 0.185);
  }
  add(g, G.box(0.035, 0.3, 0.05), stdMat('#d7b55a', { rough: 0.4, metal: 0.55 }), -0.13, baseH + 1.35, d / 2 + 0.2);
  add(g, G.box(0.035, 0.3, 0.05), stdMat('#d7b55a', { rough: 0.4, metal: 0.55 }), 0.13, baseH + 1.35, d / 2 + 0.2);
  // steps
  for (let i = 0; i < 3; i++) {
    add(g, G.box(3.6 - i * 0.35, 0.25, 0.55), stdMat('#969084', { rough: 0.95 }), 0, baseH - 0.12 - i * 0.25, d / 2 + 1.45 + i * 0.5);
  }
  // big sign board
  const signBoard = add(g, RB(9.6, 1.55, 0.18, 0.06), stdMat('#5a2019', { rough: 0.85 }), 0, baseH + 4.95, d / 2 + 2.46);
  const signMesh = new THREE.Mesh(G.plane(9.2, 1.25), new THREE.MeshStandardMaterial({ map: signTexture, roughness: 0.75 }));
  signMesh.position.set(0, baseH + 4.95, d / 2 + 2.56);
  g.add(signMesh);
  // flag / weather vane on top
  add(g, G.cyl(0.035, 0.045, 1.5, 6), stdMat('#4c4f4b', { rough: 0.5, metal: 0.4 }), 0, baseH + wallH + ridgeAdd + 0.7, 0);
  add(g, G.box(0.62, 0.34, 0.025), stdMat('#b64a35', { rough: 0.8 }), 0.34, baseH + wallH + ridgeAdd + 1.02, 0, { rz: -0.08 });
  // warm window glow inside
  g.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = o.castShadow ?? true;
      o.receiveShadow = true;
    }
  });
  return g;
}

// ---------------------------------------------------------------------------
// Club dancer — a fully-clothed, original 90s action-game showgirl at the ДК.
// The neon "SHAKE IT, BABY!" stage is an unmistakable homage to Duke Nukem 3D
// (1996) and its iconic line, but the character herself is our own design.
// ---------------------------------------------------------------------------
export function buildClubDancer() {
  const g = new THREE.Group();
  g.name = 'club-dancer';

  const skin = stdMat('#e3ad8a', { rough: 0.76 });
  const skinDark = stdMat('#c58b70', { rough: 0.8 });
  const hair = stdMat('#7c2b4c', { rough: 0.9 });
  const hairDark = stdMat('#53203c', { rough: 0.92 });
  // The showgirl outfit is now a retro blue one-piece swimsuit (original design,
  // fully covered), with the same gold stage jewellery, gloves and boots.
  const dress = stdMat('#2b63b6', { rough: 0.56, metal: 0.06 });
  const dressDark = stdMat('#1b427e', { rough: 0.76 });
  const suitLight = stdMat('#6fb4ee', { rough: 0.62 });
  const tights = stdMat('#e0ab87', { rough: 0.78 });
  const glove = stdMat('#2b2034', { rough: 0.78 });
  const boot = stdMat('#211a29', { rough: 0.68 });
  const gold = stdMat('#f0bd58', { rough: 0.38, metal: 0.5 });
  const dark = stdMat('#2c1d38', { rough: 0.8 });
  const white = stdMat('#f8f1e6', { rough: 0.42 });
  const iris = stdMat('#4b2d34', { rough: 0.45 });
  const lips = stdMat('#a82c45', { rough: 0.55 });

  const neonPink = new THREE.MeshBasicMaterial({ color: '#ff5aa5', toneMapped: false });
  const neonCyan = new THREE.MeshBasicMaterial({ color: '#62e0ef', toneMapped: false });
  const neonGold = new THREE.MeshBasicMaterial({ color: '#ffd06b', toneMapped: false });

  // ---- little corner stage with a dance-floor ring -----------------------
  add(g, G.cyl(1.08, 1.16, 0.16, 28), stdMat('#2a1d3f', { rough: 0.82 }), 0, 0.08, 0);
  add(g, G.cyl(1.0, 1.0, 0.035, 28), stdMat('#422b5d', { rough: 0.62 }), 0, 0.168, 0);
  add(g, G.torus(1.068, 0.038, 6, 36), neonPink, 0, 0.175, 0, { rx: Math.PI / 2, cast: false, receive: false });
  add(g, G.torus(0.84, 0.018, 5, 28), neonCyan, 0, 0.19, 0, { rx: Math.PI / 2, cast: false, receive: false });
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    add(
      g,
      G.box(0.24, 0.014, 0.15),
      stdMat(i % 2 ? '#f3c95e' : '#c93875', { rough: 0.5 }),
      Math.sin(a) * 0.93,
      0.192,
      Math.cos(a) * 0.93,
      { ry: a, cast: false },
    );
  }
  // a few step-lights at the front edge
  for (const x of [-0.55, -0.18, 0.18, 0.55]) {
    add(g, G.sphere(0.06, 10, 6), neonGold, x, 0.13, 1.02, { cast: false, receive: false });
  }

  // ---- colour-changing "SHAKE IT, BABY!" sign -----------------------------
  const signCanvas = makeCanvas(1024, 420, (ctx, w, h) => {
    ctx.fillStyle = '#1a0e2a';
    ctx.fillRect(0, 0, w, h);
    const bloom = ctx.createRadialGradient(w / 2, h * 0.46, 30, w / 2, h * 0.48, w * 0.64);
    bloom.addColorStop(0, 'rgba(142, 44, 150, 0.95)');
    bloom.addColorStop(0.55, 'rgba(74, 27, 105, 0.55)');
    bloom.addColorStop(1, 'rgba(14, 8, 28, 0)');
    ctx.fillStyle = bloom;
    ctx.fillRect(0, 0, w, h);
    // retro sunburst rays
    ctx.save();
    ctx.translate(w / 2, h * 0.46);
    ctx.strokeStyle = 'rgba(255, 116, 169, 0.23)';
    ctx.lineWidth = 5;
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 120, Math.sin(a) * 70);
      ctx.lineTo(Math.cos(a) * 740, Math.sin(a) * 440);
      ctx.stroke();
    }
    ctx.restore();
    // neon frame
    ctx.strokeStyle = '#ff5aa5';
    ctx.lineWidth = 11;
    ctx.strokeRect(14, 14, w - 28, h - 28);
    ctx.strokeStyle = '#62e0ef';
    ctx.lineWidth = 3;
    ctx.strokeRect(29, 29, w - 58, h - 58);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // headline
    ctx.font = '900 106px Impact, "Arial Black", Arial, sans-serif';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 18;
    ctx.strokeStyle = '#175f73';
    ctx.strokeText('SHAKE IT, BABY!', w / 2, 166);
    ctx.shadowColor = '#ff5aa5';
    ctx.shadowBlur = 26;
    ctx.fillStyle = '#ffe6a2';
    ctx.fillText('SHAKE IT, BABY!', w / 2, 166);
    ctx.shadowBlur = 0;
    // subtitle — the homage is meant to be recognised
    ctx.font = '800 35px "Arial Black", Arial, sans-serif';
    ctx.fillStyle = '#ff9bc8';
    ctx.fillText('В ДУХЕ DUKE NUKEM 3D · 1996', w / 2, 284);
    ctx.font = '700 26px Arial, sans-serif';
    ctx.fillStyle = '#98eaf2';
    ctx.fillText('ДОМ КУЛЬТУРЫ · РЕТРО-ШОУ 90-Х', w / 2, 340);
    // little stars
    ctx.fillStyle = '#ffd16d';
    for (const [sx, sy, sr] of [[92, 80, 12], [928, 86, 10], [70, 330, 8], [950, 330, 12]]) {
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const rr = i % 2 ? sr * 0.42 : sr;
        const px = sx + Math.cos(a) * rr;
        const py = sy + Math.sin(a) * rr;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    }
  });
  const signTex = cvTex(signCanvas);
  const signMat = new THREE.MeshBasicMaterial({ map: signTex, toneMapped: false });

  for (const s of [-1, 1]) {
    add(g, G.cyl(0.065, 0.09, 3.72, 8), dark, s * 1.54, 1.86, -0.74);
    add(g, G.sphere(0.13, 10, 7), gold, s * 1.54, 3.73, -0.74);
    add(g, G.torus(0.15, 0.035, 6, 14), s < 0 ? neonPink : neonCyan, s * 1.54, 4.02, -0.74, { rx: Math.PI / 2, cast: false, receive: false });
  }
  add(g, G.box(3.25, 0.14, 0.16), dark, 0, 4.02, -0.74);
  add(g, G.box(3.12, 0.075, 0.1), neonPink, 0, 4.1, -0.69, { cast: false, receive: false });
  add(g, RB(3.12, 1.37, 0.1, 0.035), dark, 0, 3.02, -0.74);
  const sign = add(g, G.plane(2.97, 1.22), signMat, 0, 3.02, -0.68, { cast: false, receive: false });
  sign.renderOrder = 2;
  // marquee bulbs along the top
  for (let i = 0; i < 9; i++) {
    add(g, G.sphere(0.07, 8, 6), i % 2 ? neonCyan : neonGold, -1.36 + i * 0.34, 3.74, -0.64, { cast: false, receive: false });
  }

  // hanging mirror ball
  add(g, G.cyl(0.012, 0.012, 0.8, 5), dark, 0, 4.65, -0.36, { cast: false });
  add(g, G.sphere(0.31, 18, 12), stdMat('#9c95ba', { rough: 0.14, metal: 0.8, emissive: '#34244f', emissiveIntensity: 0.32 }), 0, 4.2, -0.36, { ry: 0.3 });
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    add(g, G.box(0.1, 0.035, 0.03), i % 2 ? neonPink : neonCyan, Math.sin(a) * 0.27, 4.05 + (i % 3) * 0.12, -0.36 + Math.cos(a) * 0.2, { ry: a, rz: 0.4, cast: false, receive: false });
  }

  // little cassette boombox at the left of the stage
  const box = new THREE.Group();
  box.position.set(-0.95, 0.38, 0.06);
  box.rotation.y = 0.25;
  g.add(box);
  add(box, RB(0.62, 0.32, 0.24, 0.055), dark, 0, 0, 0);
  add(box, RB(0.5, 0.075, 0.04, 0.02), stdMat('#d9bf93', { rough: 0.7 }), 0, 0.11, 0.125);
  add(box, G.torus(0.24, 0.025, 5, 12, Math.PI), gold, 0, 0.16, -0.08, { rx: 0, rz: Math.PI });
  for (const s of [-1, 1]) {
    add(box, G.cyl(0.115, 0.115, 0.035, 16), stdMat('#17141e', { rough: 0.6 }), s * 0.2, -0.02, 0.125, { rx: Math.PI / 2 });
    add(box, G.cyl(0.065, 0.065, 0.04, 14), gold, s * 0.2, -0.02, 0.138, { rx: Math.PI / 2 });
    add(box, G.sphere(0.035, 8, 6), s < 0 ? neonPink : neonCyan, s * 0.265, 0.095, 0.14, { cast: false, receive: false });
  }
  add(box, RB(0.17, 0.085, 0.025, 0.015), stdMat('#3b2a53', { rough: 0.45 }), 0, -0.035, 0.13);

  // menu board: the tongue-in-cheek "price" of the dance
  const menu = new THREE.Group();
  menu.position.set(1.22, 0, 0.27);
  menu.rotation.y = -0.32;
  g.add(menu);
  add(menu, RB(0.055, 0.82, 0.055, 0.02), dark, 0, 0.41, 0);
  add(menu, RB(1.7, 0.46, 0.065, 0.04), dark, 0, 1.05, 0);
  const menuLabel = labelPlane('1 ЖВАЧКА DUNKIN = ТАНЕЦ', { w: 1.56, h: 0.33, bg: '#f8eedb', fg: '#2c203b', size: [1792, 180] });
  menuLabel.position.set(0, 1.05, 0.037);
  menu.add(menuLabel);
  add(menu, G.sphere(0.075, 9, 6), neonGold, 0, 1.34, 0, { cast: false, receive: false });

  // soft neon glow lights
  const pinkLight = new THREE.PointLight('#ff4fa3', 9, 4.5, 2);
  pinkLight.position.set(0, 2.7, 0.9);
  g.add(pinkLight);
  const cyanLight = new THREE.PointLight('#56dbea', 6, 4, 2);
  cyanLight.position.set(-0.9, 2.3, 0.55);
  g.add(cyanLight);

  // ---- the dancer ---------------------------------------------------------
  const rig = new THREE.Group();
  rig.position.set(0, 0.175, 0.06);
  rig.scale.setScalar(0.94);
  g.add(rig);

  const makeLeg = (side) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.105, 0.89, 0);
    rig.add(hip);
    add(hip, RB(0.155, 0.4, 0.17, 0.065), tights, 0, -0.2, 0);
    const knee = new THREE.Group();
    knee.position.set(0, -0.41, 0);
    hip.add(knee);
    add(knee, RB(0.13, 0.33, 0.145, 0.055), tights, 0, -0.16, 0);
    add(knee, RB(0.16, 0.34, 0.19, 0.06), boot, 0, -0.29, 0.005);
    add(knee, RB(0.175, 0.14, 0.29, 0.06), boot, 0, -0.42, 0.045);
    add(knee, RB(0.18, 0.045, 0.3, 0.02), stdMat('#4a3956', { rough: 0.7 }), 0, -0.505, 0.045);
    add(knee, G.box(0.11, 0.09, 0.09), boot, 0, -0.51, -0.085);
    add(knee, RB(0.165, 0.065, 0.2, 0.025), gold, 0, -0.135, 0.005);
    return { hip, knee };
  };
  const legL = makeLeg(-1);
  const legR = makeLeg(1);

  // retro blue one-piece swimsuit with a light-blue belt & side piping
  add(rig, RB(0.43, 0.3, 0.295, 0.13), dress, 0, 0.955, 0);
  for (const s of [-1, 1]) {
    add(rig, RB(0.07, 0.255, 0.255, 0.035), suitLight, s * 0.195, 0.955, 0.012);
  }
  add(rig, G.cyl(0.245, 0.245, 0.075, 16), suitLight, 0, 1.115, 0);
  add(rig, RB(0.11, 0.09, 0.045, 0.02), gold, 0, 1.115, 0.235);

  // fitted top
  add(rig, RB(0.37, 0.44, 0.235, 0.115), dress, 0, 1.29, 0);
  add(rig, RB(0.385, 0.08, 0.25, 0.035), suitLight, 0, 1.13, 0);
  for (const s of [-1, 1]) {
    add(rig, G.box(0.035, 0.3, 0.02), gold, s * 0.105, 1.38, 0.128, { rz: s * -0.3 });
    add(rig, G.sphere(0.04, 8, 6), gold, s * 0.2, 1.44, 0.03);
  }
  add(rig, G.sphere(0.045, 9, 6), gold, 0, 1.5, 0.13);
  // collar & neck
  add(rig, G.cyl(0.065, 0.075, 0.12, 12), skin, 0, 1.515, 0);
  add(rig, G.torus(0.091, 0.018, 6, 16), gold, 0, 1.51, 0, { rx: Math.PI / 2 });

  const makeArm = (side) => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.25, 1.44, 0);
    rig.add(arm);
    add(arm, RB(0.115, 0.28, 0.125, 0.05), skin, 0, -0.14, 0);
    const elbow = new THREE.Group();
    elbow.position.set(0, -0.28, 0);
    arm.add(elbow);
    add(elbow, RB(0.098, 0.26, 0.108, 0.045), glove, 0, -0.13, 0);
    add(elbow, G.torus(0.075, 0.018, 6, 14), gold, 0, -0.02, 0, { rx: Math.PI / 2 });
    add(elbow, G.sphere(0.072, 10, 8), glove, 0, -0.29, 0.01);
    return { arm, elbow };
  };
  const armL = makeArm(-1);
  const armR = makeArm(1);

  const head = new THREE.Group();
  head.position.set(0, 1.635, 0.012);
  rig.add(head);
  add(head, G.sphere(0.185, 20, 14), skin, 0, 0, 0, { scale: [0.95, 1.06, 0.96] });
  add(head, G.sphere(0.13, 16, 10), skin, 0, -0.085, 0.055, { scale: [1.02, 0.82, 0.8] });
  add(head, G.sphere(0.032, 9, 7), skinDark, 0, -0.035, 0.183, { scale: [0.8, 1, 1.15] });

  // eyes, lashes and brows
  for (const s of [-1, 1]) {
    add(head, G.sphere(0.05, 14, 10), white, s * 0.068, 0.027, 0.158, { scale: [1, 0.92, 0.34] });
    add(head, G.sphere(0.023, 12, 8), iris, s * 0.068, 0.027, 0.181, { scale: [1, 1.04, 0.42] });
    add(head, G.sphere(0.009, 8, 6), stdMat('#ffffff', { rough: 0.25 }), s * 0.075, 0.038, 0.195, { scale: [1, 1, 0.5] });
    add(head, G.box(0.07, 0.014, 0.02), hairDark, s * 0.067, 0.086, 0.172, { rz: s * -0.15, ry: s * 0.15 });
    add(head, G.box(0.055, 0.013, 0.02), hairDark, s * 0.06, 0.061, 0.17, { rz: s * 0.22 });
    add(head, G.box(0.03, 0.025, 0.02), hairDark, s * 0.11, 0.047, 0.158, { rz: s * 0.5 });
    add(head, G.sphere(0.045, 10, 8), skin, s * 0.18, -0.005, 0, { scale: [0.45, 1, 0.7] });
    add(head, G.torus(0.05, 0.013, 6, 14), gold, s * 0.195, -0.075, 0.01);
  }
  // red lips
  add(head, G.sphere(0.05, 12, 8), lips, 0, -0.07, 0.172, { scale: [1.12, 0.34, 0.5] });
  add(head, G.sphere(0.035, 10, 6), lips, 0, -0.083, 0.178, { scale: [0.85, 0.23, 0.42] });

  // glossy side-parted hair with a high ponytail
  add(head, G.sphere(0.2, 18, 12), hair, 0, 0.075, -0.035, { scale: [1.02, 0.9, 1.02] });
  add(head, G.sphere(0.115, 12, 8), hair, -0.15, 0.015, -0.005, { scale: [0.56, 1.08, 0.86] });
  add(head, G.sphere(0.115, 12, 8), hair, 0.15, 0.015, -0.005, { scale: [0.56, 1.08, 0.86] });
  add(head, G.sphere(0.125, 12, 8), hair, 0.035, 0.135, 0.095, { scale: [1.2, 0.52, 0.48], rz: -0.28 });
  add(head, G.sphere(0.105, 12, 8), hairDark, -0.125, 0.1, 0.105, { scale: [0.75, 0.45, 0.55], rz: 0.4 });
  const ponytail = new THREE.Group();
  ponytail.position.set(0, 0.17, -0.15);
  head.add(ponytail);
  add(ponytail, G.torus(0.06, 0.018, 6, 14), gold, 0, 0.01, -0.01, { rx: Math.PI / 2 });
  add(ponytail, G.sphere(0.12, 12, 8), hair, 0, -0.08, -0.075, { scale: [0.86, 1.1, 0.84] });
  add(ponytail, G.cyl(0.07, 0.105, 0.48, 9), hair, 0, -0.37, -0.115, { rx: 0.18 });
  add(ponytail, G.sphere(0.095, 11, 8), hairDark, 0, -0.62, -0.16, { scale: [0.86, 1.15, 0.8] });

  g.traverse((o) => {
    if (o.isMesh) {
      o.receiveShadow = o.receiveShadow ?? true;
    }
  });
  g.userData = {
    rig,
    armL: armL.arm,
    armR: armR.arm,
    elbowL: armL.elbow,
    elbowR: armR.elbow,
    legL: legL.hip,
    legR: legR.hip,
    kneeL: legL.knee,
    kneeR: legR.knee,
    head,
    ponytail,
    signMat,
    pinkLight,
    cyanLight,
    react: 0,
    reactMax: 1,
    dances: 0,
    super: false,
    signText: 'SHAKE IT, BABY!',
    homage: 'В ДУХЕ DUKE NUKEM 3D · 1996',
    menuText: '1 ЖВАЧКА DUNKIN = ТАНЕЦ',
    outfit: 'Синий ретро-купальник',
    outfitColor: '#2b63b6',
  };
  return g;
}
