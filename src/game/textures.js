import * as THREE from 'three';
import { mulberry32, range, roundedRect } from './utils.js';

export function makeCanvas(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  draw(ctx, w, h);
  return c;
}

export function tex(canvas, { repeatX = 1, repeatY = 1, anisotropy = 4, srgb = true } = {}) {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.anisotropy = anisotropy;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

function shade(hex, amount) {
  const c = new THREE.Color(hex);
  const hsl = {};
  c.getHSL(hsl);
  c.setHSL(hsl.h, hsl.s, Math.max(0, Math.min(1, hsl.l + amount)));
  return `#${c.getHexString()}`;
}

// ---------------------------------------------------------------------------
// Tiling surface textures
// ---------------------------------------------------------------------------
export function woodTexture(base, { seed = 7, rows = 6, contrast = 0.07, repeatX = 2, repeatY = 1.5, anisotropy = 4 } = {}) {
  const canvas = makeCanvas(512, 512, (ctx, w, h) => {
    const rng = mulberry32(seed);
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    const rowH = h / rows;
    for (let r = 0; r < rows; r++) {
      const y = r * rowH;
      // Subtle per-board tone variation
      ctx.fillStyle = shade(base, range(rng, -contrast, contrast));
      ctx.fillRect(0, y, w, rowH);
      // Grain streaks
      for (let i = 0; i < 22; i++) {
        const yy = y + range(rng, 2, rowH - 2);
        ctx.strokeStyle = rng() > 0.5 ? `rgba(255,235,200,${range(rng, 0.025, 0.09)})` : `rgba(45,25,10,${range(rng, 0.03, 0.1)})`;
        ctx.lineWidth = range(rng, 0.6, 1.8);
        ctx.beginPath();
        let py = yy;
        ctx.moveTo(0, py);
        for (let x = 0; x <= w; x += 32) {
          py = yy + Math.sin(x * 0.03 + i) * range(rng, 0.3, 1.8);
          ctx.lineTo(x, py);
        }
        ctx.stroke();
      }
      // A knot now and then
      if (rng() < 0.45) {
        const kx = range(rng, 30, w - 30);
        const ky = y + range(rng, rowH * 0.3, rowH * 0.7);
        ctx.strokeStyle = 'rgba(50,28,12,0.17)';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.ellipse(kx, ky, range(rng, 7, 14), range(rng, 3, 6), 0.1, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(kx, ky, 3, 2, 0.1, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(45,24,10,0.2)';
        ctx.fill();
      }
      // Board seam
      ctx.fillStyle = 'rgba(30,18,10,0.36)';
      ctx.fillRect(0, y, w, 2.2);
      ctx.fillStyle = 'rgba(255,238,205,0.14)';
      ctx.fillRect(0, y + 2.4, w, 1.2);
      // Random butt joints
      const jx = range(rng, w * 0.15, w * 0.85);
      ctx.fillStyle = 'rgba(30,18,10,0.25)';
      ctx.fillRect(jx, y, 1.8, rowH);
    }
    // Noise speckle overlay
    for (let i = 0; i < 2600; i++) {
      ctx.fillStyle = rng() > 0.5 ? 'rgba(255,240,210,0.035)' : 'rgba(30,20,10,0.04)';
      ctx.fillRect(rng() * w, rng() * h, 1, range(rng, 1, 4));
    }
  });
  return tex(canvas, { repeatX, repeatY, anisotropy });
}

export function roofTexture(base = '#7c6a5d', { seed = 3, type = 'shingle', repeatX = 3, repeatY = 2, anisotropy = 4 } = {}) {
  const canvas = makeCanvas(512, 512, (ctx, w, h) => {
    const rng = mulberry32(seed);
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    if (type === 'corrugated') {
      for (let x = 0; x < w; x += 16) {
        const g = ctx.createLinearGradient(x, 0, x + 16, 0);
        g.addColorStop(0, 'rgba(255,255,255,0.08)');
        g.addColorStop(0.45, 'rgba(0,0,0,0.27)');
        g.addColorStop(0.65, 'rgba(0,0,0,0.1)');
        g.addColorStop(1, 'rgba(255,255,255,0.12)');
        ctx.fillStyle = g;
        ctx.fillRect(x, 0, 16, h);
      }
      for (let i = 0; i < 30; i++) {
        ctx.fillStyle = `rgba(90,50,25,${range(rng, 0.04, 0.15)})`;
        ctx.beginPath();
        ctx.ellipse(rng() * w, rng() * h, range(rng, 5, 25), range(rng, 10, 50), 0, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      const rowH = 42;
      for (let row = 0; row < Math.ceil(h / rowH); row++) {
        const y = row * rowH;
        const offset = row % 2 ? 35 : 0;
        for (let x = -offset; x < w; x += 70) {
          ctx.fillStyle = shade(base, range(rng, -0.07, 0.07));
          roundedRect(ctx, x + 2, y + 2, 66, rowH - 2, 5);
          ctx.fill();
          ctx.strokeStyle = 'rgba(25,16,8,0.25)';
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.fillStyle = 'rgba(255,230,195,0.09)';
          ctx.fillRect(x + 5, y + 4, 60, 2);
        }
        ctx.fillStyle = 'rgba(20,12,6,0.25)';
        ctx.fillRect(0, y, w, 3);
      }
      for (let i = 0; i < 26; i++) {
        ctx.fillStyle = `rgba(95,95,55,${range(rng, 0.03, 0.11)})`;
        ctx.beginPath();
        ctx.ellipse(rng() * w, rng() * h, range(rng, 4, 18), range(rng, 4, 16), 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  });
  return tex(canvas, { repeatX, repeatY, anisotropy });
}

export function grassTexture(anisotropy = 8) {
  const canvas = makeCanvas(512, 512, (ctx, w, h) => {
    const rng = mulberry32(194);
    ctx.fillStyle = '#758f46';
    ctx.fillRect(0, 0, w, h);
    // Soft patches
    for (let i = 0; i < 90; i++) {
      ctx.fillStyle = rng() > 0.5 ? `rgba(95,125,55,${range(rng, 0.15, 0.35)})` : `rgba(150,161,83,${range(rng, 0.1, 0.26)})`;
      ctx.beginPath();
      ctx.ellipse(rng() * w, rng() * h, range(rng, 15, 70), range(rng, 10, 40), rng() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    // Blades
    for (let i = 0; i < 5200; i++) {
      const x = rng() * w;
      const y = rng() * h;
      const l = range(rng, 3, 10);
      ctx.strokeStyle = rng() > 0.48 ? `rgba(49,86,35,${range(rng, 0.25, 0.55)})` : `rgba(173,186,99,${range(rng, 0.2, 0.5)})`;
      ctx.lineWidth = range(rng, 0.7, 1.6);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + range(rng, -3, 3), y - l);
      ctx.stroke();
    }
    // Tiny wildflowers
    for (let i = 0; i < 28; i++) {
      ctx.fillStyle = rng() > 0.35 ? 'rgba(250,240,200,0.65)' : 'rgba(249,204,89,0.7)';
      ctx.beginPath();
      ctx.arc(rng() * w, rng() * h, range(rng, 1, 2), 0, Math.PI * 2);
      ctx.fill();
    }
  });
  return tex(canvas, { repeatX: 18, repeatY: 46, anisotropy });
}

export function roadTexture(anisotropy = 8) {
  const canvas = makeCanvas(512, 1024, (ctx, w, h) => {
    const rng = mulberry32(88);
    ctx.fillStyle = '#b4a087';
    ctx.fillRect(0, 0, w, h);
    // Longitudinal tonal bands
    for (let i = 0; i < 9; i++) {
      ctx.fillStyle = i % 2 ? `rgba(92,77,61,${range(rng, 0.04, 0.11)})` : `rgba(231,216,188,${range(rng, 0.05, 0.13)})`;
      ctx.fillRect(range(rng, 0, w * 0.8), 0, range(rng, 30, 130), h);
    }
    // Two compacted wheel ruts
    for (const cx of [w * 0.3, w * 0.7]) {
      for (let k = 0; k < 3; k++) {
        ctx.strokeStyle = k === 1 ? 'rgba(81,65,48,0.2)' : 'rgba(233,216,185,0.18)';
        ctx.lineWidth = k === 1 ? 28 : 18;
        ctx.beginPath();
        ctx.moveTo(cx + range(rng, -12, 12), 0);
        for (let y = 0; y <= h; y += 32) {
          ctx.lineTo(cx + Math.sin(y * 0.018 + k * 1.7) * 13 + range(rng, -3, 3), y);
        }
        ctx.stroke();
      }
    }
    // Dirt speckles and pebbles
    for (let i = 0; i < 6500; i++) {
      const c = rng() > 0.55 ? 'rgba(70,56,43,' : 'rgba(246,231,204,';
      ctx.fillStyle = c + range(rng, 0.05, 0.32) + ')';
      const r = range(rng, 0.5, 2.6);
      ctx.beginPath();
      ctx.ellipse(rng() * w, rng() * h, r, r * range(rng, 0.5, 1.2), 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Some larger pale stones
    for (let i = 0; i < 70; i++) {
      ctx.fillStyle = `rgba(218,204,182,${range(rng, 0.25, 0.55)})`;
      ctx.beginPath();
      ctx.ellipse(rng() * w, rng() * h, range(rng, 1.5, 4), range(rng, 1, 2.5), rng() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    // Faint dry cracks
    ctx.strokeStyle = 'rgba(68,53,40,0.2)';
    for (let i = 0; i < 12; i++) {
      let x = rng() * w;
      let y = rng() * h;
      ctx.lineWidth = range(rng, 0.7, 1.6);
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let s = 0; s < 5; s++) {
        x += range(rng, -28, 28);
        y += range(rng, 8, 34);
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  });
  return tex(canvas, { repeatX: 1, repeatY: 8, anisotropy });
}

export function dirtPatchTexture() {
  const canvas = makeCanvas(256, 256, (ctx, w, h) => {
    const rng = mulberry32(52);
    const g = ctx.createRadialGradient(w / 2, h / 2, 20, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(180,158,126,0.92)');
    g.addColorStop(0.55, 'rgba(180,158,126,0.56)');
    g.addColorStop(1, 'rgba(180,158,126,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 500; i++) {
      const a = rng() * Math.PI * 2;
      const r = Math.sqrt(rng()) * 92;
      ctx.fillStyle = rng() > 0.5 ? 'rgba(91,76,55,0.15)' : 'rgba(235,218,184,0.16)';
      ctx.beginPath();
      ctx.arc(w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r * 0.82, range(rng, 0.6, 2.4), 0, Math.PI * 2);
      ctx.fill();
    }
  });
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function windowTexture(seed = 1) {
  const canvas = makeCanvas(256, 300, (ctx, w, h) => {
    const rng = mulberry32(seed * 71 + 11);
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#9abbd2');
    g.addColorStop(0.45, '#6f8fa7');
    g.addColorStop(1, '#3b4e5c');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    // Sky reflection diagonals
    ctx.save();
    ctx.globalAlpha = 0.17;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(20, 0);
    ctx.lineTo(92, 0);
    ctx.lineTo(170, h);
    ctx.lineTo(105, h);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(112, 0);
    ctx.lineTo(132, 0);
    ctx.lineTo(210, h);
    ctx.lineTo(190, h);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    // Lace curtains at the edges
    const curtain = (side) => {
      ctx.save();
      if (side === 'right') {
        ctx.translate(w, 0);
        ctx.scale(-1, 1);
      }
      const cg = ctx.createLinearGradient(0, 0, 82, 0);
      cg.addColorStop(0, 'rgba(250,245,230,0.94)');
      cg.addColorStop(0.62, 'rgba(250,245,230,0.7)');
      cg.addColorStop(1, 'rgba(250,245,230,0)');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(86, 0);
      ctx.quadraticCurveTo(66, h * 0.35, 44, h * 0.62);
      ctx.quadraticCurveTo(34, h * 0.86, 72, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(180,160,130,0.3)';
      ctx.lineWidth = 1;
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.moveTo(8 + i * 8, 0);
        ctx.quadraticCurveTo(40 + i * 5, h * 0.4, 22 + i * 5, h);
        ctx.stroke();
      }
      ctx.restore();
    };
    curtain('left');
    curtain('right');
    // Lace bottom strip
    ctx.fillStyle = 'rgba(247,241,226,0.75)';
    ctx.fillRect(0, h - 52, w, 52);
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    for (let x = 0; x < w; x += 16) {
      ctx.beginPath();
      ctx.arc(x + 8, h - 52, 8, 0, Math.PI * 2);
      ctx.fill();
    }
    // A potted geranium silhouette on some windows
    if (rng() > 0.45) {
      ctx.fillStyle = 'rgba(40,58,36,0.8)';
      ctx.beginPath();
      ctx.ellipse(146, h - 58, 16, 24, 0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(200,55,45,0.9)';
      for (let i = 0; i < 6; i++) {
        ctx.beginPath();
        ctx.arc(134 + rng() * 26, h - 80 + rng() * 26, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Glass grime & highlight
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    ctx.fillRect(0, 0, w, 16);
  });
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---------------------------------------------------------------------------
// Painted signs
// ---------------------------------------------------------------------------
const FONT_DISPLAY = '"Unbounded Variable", "Arial Black", sans-serif';
const FONT_BODY = '"Manrope Variable", "Arial", sans-serif';

export function drawFittedText(ctx, text, cx, y, maxWidth, startSize, weight = 800, font = FONT_DISPLAY, color = '#fff') {
  let size = startSize;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  do {
    ctx.font = `${weight} ${size}px ${font}`;
    if (ctx.measureText(text).width <= maxWidth) break;
    size -= 2;
  } while (size > 10);
  ctx.fillText(text, cx, y);
  return size;
}

export function streetSignTexture() {
  const c = makeCanvas(1024, 400, (ctx, w, h) => {
    ctx.fillStyle = '#1c5ca8';
    ctx.fillRect(0, 0, w, h);
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(255,255,255,0.16)');
    g.addColorStop(0.5, 'rgba(255,255,255,0)');
    g.addColorStop(1, 'rgba(0,10,40,0.2)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#f7f2e5';
    ctx.lineWidth = 16;
    roundedRect(ctx, 22, 22, w - 44, h - 44, 28);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(247,242,229,0.9)';
    ctx.lineWidth = 4;
    roundedRect(ctx, 44, 44, w - 88, h - 88, 18);
    ctx.stroke();
    drawFittedText(ctx, 'УЛ. ЛУГОВАЯ', w / 2, h / 2 - 26, w - 150, 150, 800, FONT_DISPLAY, '#fff9eb');
    drawFittedText(ctx, 'LUGOVAYA  ·  STREET', w / 2, h - 92, w - 230, 42, 700, FONT_BODY, 'rgba(244,238,225,0.78)');
    // tiny little house silhouette accents
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(0, 0, w, 10);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function houseNumberTexture(num) {
  const c = makeCanvas(256, 192, (ctx, w, h) => {
    ctx.fillStyle = '#f2ecdf';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#1e2b25';
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    drawFittedText(ctx, String(num), w / 2, h / 2 + 2, w - 50, 138, 900, FONT_DISPLAY, '#1e2b25');
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function clubSignTexture() {
  const c = makeCanvas(1024, 256, (ctx, w, h) => {
    ctx.fillStyle = '#7a2a20';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#edc675';
    ctx.lineWidth = 10;
    roundedRect(ctx, 12, 12, w - 24, h - 24, 16);
    ctx.stroke();
    drawFittedText(ctx, 'ДОМ КУЛЬТУРЫ', w / 2, h / 2 - 18, w - 100, 120, 800, FONT_DISPLAY, '#f6dfb2');
    drawFittedText(ctx, 'улица Луговая  ·  с 1964 года', w / 2, h - 58, w - 200, 36, 600, FONT_BODY, 'rgba(246,223,178,0.8)');
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function bannerTexture() {
  const c = makeCanvas(1024, 256, (ctx, w, h) => {
    ctx.fillStyle = '#2f6144';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 12; i++) {
      ctx.fillStyle = i % 2 ? '#f1e5c8' : '#c8452e';
      ctx.beginPath();
      ctx.moveTo(i * (w / 12), 0);
      ctx.lineTo((i + 1) * (w / 12), 0);
      ctx.lineTo(i * (w / 12) + 22, 28);
      ctx.lineTo(i * (w / 12) - 22, 28);
      ctx.closePath();
      ctx.fill();
    }
    drawFittedText(ctx, 'ФУТБОЛ НА ЛУГОВОЙ', w / 2, h / 2 + 18, w - 100, 108, 800, FONT_DISPLAY, '#f8e9c8');
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function posterTexture() {
  const c = makeCanvas(512, 640, (ctx, w, h) => {
    ctx.fillStyle = '#152b25';
    ctx.fillRect(0, 0, w, h);
    // grungy border
    ctx.strokeStyle = '#e6dc97';
    ctx.lineWidth = 10;
    ctx.strokeRect(16, 16, w - 32, h - 32);
    ctx.strokeStyle = 'rgba(230,220,151,0.3)';
    ctx.lineWidth = 3;
    ctx.strokeRect(30, 30, w - 60, h - 60);
    // Four bandana masks
    const cols = ['#2e73c4', '#d44734', '#8a53b6', '#e39534'];
    for (let i = 0; i < 4; i++) {
      const cx = 150 + (i % 2) * 212;
      const cy = 190 + Math.floor(i / 2) * 175;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate((i - 1.5) * 0.06);
      // mask silhouette
      ctx.fillStyle = cols[i];
      ctx.beginPath();
      ctx.moveTo(-86, -36);
      ctx.quadraticCurveTo(0, -68, 86, -36);
      ctx.quadraticCurveTo(96, 4, 52, 42);
      ctx.quadraticCurveTo(0, 66, -52, 42);
      ctx.quadraticCurveTo(-96, 4, -86, -36);
      ctx.closePath();
      ctx.fill();
      // eye holes
      ctx.fillStyle = '#f4eedb';
      ctx.beginPath();
      ctx.ellipse(-34, 0, 23, 12, -0.18, 0, Math.PI * 2);
      ctx.ellipse(34, 0, 23, 12, 0.18, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#152b25';
      ctx.beginPath();
      ctx.ellipse(-32, 1, 7, 9, 0, 0, Math.PI * 2);
      ctx.ellipse(32, 1, 7, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      // tie ribbons
      ctx.strokeStyle = cols[i];
      ctx.lineWidth = 12;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-84, -24);
      ctx.lineTo(-128, -44);
      ctx.moveTo(-84, -8);
      ctx.lineTo(-130, 2);
      ctx.moveTo(84, -24);
      ctx.lineTo(128, -44);
      ctx.moveTo(84, -8);
      ctx.lineTo(130, 2);
      ctx.stroke();
      ctx.restore();
    }
    drawFittedText(ctx, 'ШТАБ 4', w / 2, 480, w - 100, 108, 900, FONT_DISPLAY, '#f1e5ae');
    drawFittedText(ctx, 'ЧЕТЫРЕ БАНДАНЫ — ОДНА КОМАНДА', w / 2, 565, w - 80, 27, 700, FONT_BODY, '#c5d591');
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function chalkboardTexture() {
  const c = makeCanvas(768, 512, (ctx, w, h) => {
    const rng = mulberry32(39);
    ctx.fillStyle = '#1f3028';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) {
      ctx.fillStyle = `rgba(235,235,215,${range(rng, 0.02, 0.06)})`;
      ctx.beginPath();
      ctx.ellipse(rng() * w, rng() * h, range(rng, 20, 90), range(rng, 4, 20), rng() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#b88552';
    ctx.lineWidth = 24;
    ctx.strokeRect(12, 12, w - 24, h - 24);
    drawFittedText(ctx, 'ШАХМАТЫ', w / 2, 142, w - 120, 92, 700, '"Caveat", cursive', '#f5ecd3');
    drawFittedText(ctx, 'и', w / 2, 234, 160, 62, 600, '"Caveat", cursive', '#f5ecd3');
    drawFittedText(ctx, 'ДОМИНО', w / 2, 332, w - 140, 98, 700, '"Caveat", cursive', '#f5ecd3');
    drawFittedText(ctx, 'садись — партия найдётся', w / 2, 434, w - 140, 37, 500, '"Caveat", cursive', '#e2b369');
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function legoSignTexture() {
  const c = makeCanvas(768, 320, (ctx, w, h) => {
    ctx.fillStyle = '#f0c43a';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#d6402d';
    roundedRect(ctx, 24, 24, w - 48, h - 48, 34);
    ctx.fill();
    ctx.fillStyle = '#fcf3dd';
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.arc(108 + i * 184, 68, 22, 0, Math.PI * 2);
      ctx.fill();
    }
    drawFittedText(ctx, 'ЛЕГО-ДВОР', w / 2, 156, w - 130, 108, 900, FONT_DISPLAY, '#fff5df');
    drawFittedText(ctx, 'собираем лето по кирпичикам', w / 2, 246, w - 170, 35, 700, FONT_BODY, '#f7d77a');
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function birchTexture(anisotropy = 4) {
  const c = makeCanvas(128, 512, (ctx, w, h) => {
    const rng = mulberry32(31);
    ctx.fillStyle = '#e5dfd2';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 54; i++) {
      ctx.fillStyle = `rgba(30,30,26,${range(rng, 0.4, 0.9)})`;
      const y = rng() * h;
      const x = rng() * w;
      ctx.fillRect(x, y, range(rng, 8, 42), range(rng, 1, 4));
    }
    for (let i = 0; i < 220; i++) {
      ctx.fillStyle = rng() > 0.5 ? 'rgba(255,255,245,0.2)' : 'rgba(70,68,56,0.12)';
      ctx.fillRect(rng() * w, rng() * h, 1, range(rng, 2, 8));
    }
  });
  return tex(c, { repeatX: 1, repeatY: 2, anisotropy });
}

export function softDotTexture() {
  const c = makeCanvas(128, 128, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.7)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function skyDomeMaterial(sunDir) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      topColor: { value: new THREE.Color('#4a8fc9') },
      midColor: { value: new THREE.Color('#a9d0e8') },
      horizonColor: { value: new THREE.Color('#ffe6c4') },
      sunColor: { value: new THREE.Color('#fff2d5') },
      sunDir: { value: sunDir.clone().normalize() },
    },
    vertexShader: [
      'varying vec3 vWorldDir;',
      'void main() {',
      '  vec4 wp = modelMatrix * vec4(position, 1.0);',
      '  vWorldDir = normalize(wp.xyz - cameraPosition);',
      '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
      '}',
    ].join('\n'),
    fragmentShader: [
      'uniform vec3 topColor; uniform vec3 midColor; uniform vec3 horizonColor; uniform vec3 sunColor; uniform vec3 sunDir;',
      'varying vec3 vWorldDir;',
      'void main() {',
      '  vec3 d = normalize(vWorldDir);',
      '  float h = clamp(d.y, 0.0, 1.0);',
      '  vec3 col = mix(horizonColor, midColor, smoothstep(0.0, 0.22, h));',
      '  col = mix(col, topColor, smoothstep(0.18, 0.8, h));',
      '  float sd = max(dot(d, normalize(sunDir)), 0.0);',
      '  col += sunColor * (pow(sd, 9.0) * 0.22 + pow(sd, 90.0) * 0.45 + pow(sd, 900.0) * 0.9);',
      '  float haze = 1.0 - smoothstep(0.0, 0.16, abs(d.y));',
      '  col = mix(col, horizonColor * 1.04, haze * 0.35);',
      '  gl_FragColor = vec4(col, 1.0);',
      '}',
    ].join('\n'),
  });
}
